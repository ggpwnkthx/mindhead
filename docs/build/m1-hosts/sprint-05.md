# M1-S5 Projects, settings and mirror

Milestone: M1 hosts
Sprint: M1-S5
Depends on: M1-S4
Requirements: PRJ 1-28, 51-56, 63; GIT 1-9, 51-53
Specifications: docs/specs/controller/projects.md, docs/specs/workspaces/git-flow.md
Tasks: 24
New dependencies: none

## Goal

A person can add a project from a directory or a git address, and the controller keeps a mirror with all its branches.
Each project setting and each global setting is checked before it has an effect.
No program that a repository names runs on the machine of the person.

## Prerequisites

```sh
bun run check
bun run test:e2e
bun scripts/dev/demo-m1-s4.ts
git --version
```

Expected: exit code 0 for each command; the third one ends with `M1-S4 DEMO PASSED`; git has the version 2.43 or higher.

## Deliveries

- D1: A project is stored only after its mirror has all branches of the origin; a failed first copy leaves no mirror, PRJ-1 to PRJ-8 and PRJ-56 (M1-S5-T02, M1-S5-T03, M1-S5-T03b, M1-S5-T04).
- D2: Each project setting is checked against its rule before the store gets it, PRJ-9 to PRJ-19 (M1-S5-T05, M1-S5-T05b, M1-S5-T06, M1-S5-T07, M1-S5-T08).
- D3: Each global setting is checked, and a person sees each error in the file, PRJ-22 to PRJ-28 (M1-S5-T11, M1-S5-T11b, M1-S5-T12, M1-S5-T12b, M1-S5-T12c).
- D4: No program from a repository runs on the controller machine during a mirror operation, GIT-7 to GIT-9 and GIT-53 (M1-S5-T01, M1-S5-T02, M1-S5-T10, M1-S5-T15).
- D5: The mirror gets new commits before a start and every 2 minutes, and keeps the base commits, GIT-1 to GIT-6 (M1-S5-T09, M1-S5-T10, M1-S5-T13).
- D6: The clients have the texts for the addition of a project and for its settings, GIT-51, GIT-52, PRJ-20, PRJ-21, PRJ-51 and PRJ-63 (M1-S5-T14, M1-S5-T14b, M1-S5-T14c).
- D7: `bun scripts/demo/m1.ts` passes (M1-S5-T15, M1-S5-T15b, M1-S5-T15c).

## Tasks

### M1-S5-T01 Run git without programs of others

- Size: medium
- Depends on: none
- Implements: GIT-8, GIT-53
- Secondary: ENG-1
- Read: docs/specs/workspaces/git-flow.md section 4.5; docs/specs/hosts/engine-results.md section 4 "The three results"
- Files: change `src/controller/transport/host-command.ts`; create `src/controller/git-flow/run-git.ts`; create `src/controller/git-flow/run-git.test.ts`
- Gives:
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = ({ kind: "local" } | { kind: "shell"; prefix: readonly string[] }) & { env?: Readonly<Record<string, string>>; withoutEnv?: readonly string[] }`
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"`
  - `GitCall` in `src/controller/git-flow/run-git.ts`: `type GitCall = { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean }`
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>`
- Uses:
  - `CommandOutput` in `src/controller/transport/host-command.ts`: `type CommandOutput = { exitCode: number; stdout: Uint8Array; stderr: string }` (M1-S1-T01)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `GIT_TRANSFER_IDLE_LIMIT_MS` in `src/controller/transport/host-command.ts`: `const GIT_TRANSFER_IDLE_LIMIT_MS = 180000` (M1-S1-T03)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One function starts git for the controller, with an environment in which no hook starts, no question waits, and only known protocols work.

**Steps**
1. In `host-command.ts`, add the optional field `withoutEnv` to the two members of `HostRoute`. `runHostCommand` removes these names from the environment before it adds `LC_ALL` and `route.env`.
2. In `run-git.ts`, export `runGit`. It starts `git`, then `-C <directory>` if the call has one, then `args`, through `runHostCommand` with a route of the kind `local`. `withoutEnv` is a constant with the 15 names that `git rev-parse --local-env-vars` prints, for example `GIT_DIR`, `GIT_CONFIG_PARAMETERS` and `GIT_CONFIG_COUNT`.
3. Give the settings through `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>` and `GIT_CONFIG_VALUE_<n>`: `core.hooksPath=/dev/null`, `core.fsmonitor=false`, `fetch.fsckObjects=true`, `fetch.fsck.badTimezone=ignore`, `fetch.fsck.missingSpaceBeforeDate=ignore`, `fetch.fsck.zeroPaddedFilemode=ignore`, `fetch.recurseSubmodules=false`, `gc.autoDetach=false` and `maintenance.autoDetach=false`.
4. Set `GIT_TERMINAL_PROMPT=0`, `GIT_ALLOW_PROTOCOL=file:git:http:https:ssh` and `GIT_NO_LAZY_FETCH=1`. Set `GIT_SSH_COMMAND` to `process.env.GIT_SSH_COMMAND`, else to the output of `git config core.sshCommand`, else to `ssh`, each with ` -o BatchMode=yes` at its end. Do this read one time for each process.
5. A call with `transfer` has `timeLimitMs: null` and `idleLimitMs: GIT_TRANSFER_IDLE_LIMIT_MS`. All other calls have `timeLimitMs: 60000` (addition to the specification).
6. Exit code 0 is `success`. `unknown` with `no_engine_program` becomes `failure("git_absent", "The program git is not on this machine.")`. Each other `unknown` goes back unchanged. For each other exit code, look at standard error in the sequence of the steps 7 and 8, and give it as `externalText`.
7. `Authentication failed`, `Permission denied`, `could not read Username`, `not found`, `does not appear to be a git repository`, `fsck error`, `returned error: 4` or `not allowed` gives `failure("git_refused", "git refused the command.", <text>)`.
8. `Could not resolve`, `Connection refused`, `Could not connect`, `timed out`, `unable to access`, `early EOF`, `hung up` or `RPC failed` gives `unknown("connection_lost", ...)`. Each other text gives `unknown("error_text_not_known", ...)`. The message is the text of `CAUSE_TEXT`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-53: a hook of the person does not start` | `src/controller/git-flow/run-git.test.ts` | `GIT_CONFIG_GLOBAL` names a file with `core.hooksPath`, and that directory has an executable hook `reference-transaction` that makes the file `ran`. `runGit` with `update-ref refs/heads/q HEAD` does not make `ran`. The same command with `runProgram` makes it. |
| `GIT-8: git gets no variable that leads to a different repository` | same | With `GIT_DIR=/nonexistent` in `process.env`, `runGit` with `rev-parse --absolute-git-dir` and the directory of a repository prints `<directory>/.git`. |
| `GIT-8: a protocol that starts a program is refused` | same | `runGit` with `ls-remote` and `ext::sh -c id` gives `failure` with `git_refused`, and `externalText` contains `transport 'ext' not allowed`. |
| `ENG-1: a git command has one of three results` | same | `ls-remote` gives `success` for a repository, `failure` with `git_refused` for an empty directory, and `unknown` with `connection_lost` for `http://127.0.0.1:9/x`. |
| `GIT-8: git does not wait for an answer of a person` | same | A `Bun.serve` server answers each request with 401 and `WWW-Authenticate: Basic realm="x"`. `ls-remote` for it gives `git_refused` in less than 5000 ms of real time. |

**Acceptance**

```sh
bun test src/controller/git-flow/run-git.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `run-git.ts` is the only file of `src/controller/` that starts `git`.
- [ ] Each test that sets a variable of `process.env` sets it back at its end.

**Common mistakes.** Do not set `GIT_CONFIG_GLOBAL` or `GIT_CONFIG_SYSTEM` in `runGit`. The person needs their own credential program and their SSH settings for the origin.

### M1-S5-T02 Copy a repository into a mirror

- Size: medium
- Depends on: M1-S5-T01
- Implements: GIT-6, GIT-7
- Secondary: TST-9
- Read: docs/specs/workspaces/git-flow.md sections 4.2, 4.4 and 4.5
- Files: create `src/testing/git-server.ts`; create `src/testing/git-server.test.ts`; create `src/controller/git-flow/mirror.ts`; create `src/controller/git-flow/mirror.test.ts`
- Gives:
  - `GitServer` in `src/testing/git-server.ts`: `type GitServer = { url(name: string): string; requests(): string[]; hanging(): number; setMode(mode: "normal" | "cut" | "hang" | "refuse"): void; stop(): Promise<void> }`
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string): Promise<GitServer>`
  - `Origin` in `src/controller/git-flow/mirror.ts`: `type Origin = { branches: string[]; defaultBranch: Found<string> }`
  - `readOrigin` in `src/controller/git-flow/mirror.ts`: `readOrigin(clock: Clock, source: string, signal?: AbortSignal): Promise<Outcome<Origin, GitRefusal>>`
  - `fetchOrigin` in `src/controller/git-flow/mirror.ts`: `fetchOrigin(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>`
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>`
  - `listBranches` in `src/controller/git-flow/mirror.ts`: `listBranches(clock: Clock, mirror: string): Promise<Outcome<{ name: string; commit: string }[], GitRefusal>>`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The controller makes a bare copy of all branches and tags of an origin, or leaves nothing.

**Steps**
1. In `git-server.ts`, export `startGitServer` with `Bun.serve` on `127.0.0.1`, the port 0 and `idleTimeout: 0`. `root` has one repository in each directory. `GET /<name>/info/refs` answers with the packet line `001e# service=git-upload-pack`, a line end, `0000`, and the output of `git upload-pack --stateless-rpc --advertise-refs <root>/<name>`, as `application/x-git-upload-pack-advertisement`.
2. `POST /<name>/git-upload-pack` gives the body, after `Bun.gunzipSync` for `Content-Encoding: gzip`, to `git upload-pack --stateless-rpc <root>/<name>`, and answers with its output as `application/x-git-upload-pack-result`. For the two requests, the header `Git-Protocol` goes into the variable `GIT_PROTOCOL`.
3. `requests()` has `<method> <path>` of each request. `refuse` answers 401 with `WWW-Authenticate: Basic realm="test"`. `cut` and `hang` have an effect only on a `POST` whose body contains `command=fetch`: `cut` sends the first half of the answer and breaks the connection, `hang` sends this half and then nothing. `hanging()` is the number of such open answers.
4. In `mirror.ts`, export `readOrigin`. It runs `ls-remote --symref -- <source>`. The line `ref: refs/heads/<name>`, a tab and `HEAD` gives `defaultBranch`. Each line with `refs/heads/<name>` gives a branch.
5. Export `fetchOrigin`. It runs `fetch --prune --no-write-fetch-head --no-recurse-submodules -- <source> +refs/heads/*:refs/heads/* +refs/tags/*:refs/tags/*` in the mirror, as a call with `transfer`.
6. Export `makeMirror`. It deletes an old `<mirror>.new`, runs `init --bare --quiet <mirror>.new`, calls `fetchOrigin` for it, and then renames it to `<mirror>`. After each result that is not `success`, it deletes `<mirror>.new`.
7. Export `listBranches`. It runs `for-each-ref --format=%(refname:lstrip=2)%09%(objectname) refs/heads/`.
8. For the tests of git objects, write a tree or a commit with `git hash-object -t <type> --literally -w --stdin` and set a branch to it with `git update-ref`, both with `runProgram`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-7: a mirror has no working tree` | `src/controller/git-flow/mirror.test.ts` | The origin has the branches `main` and `dev`, the tag `v1` and the file `a.txt`. `for-each-ref` in the mirror gives the three names, `rev-parse --is-bare-repository` prints `true`, and no file with the name `a.txt` is below the mirror. |
| `GIT-6: an incorrect object stops the copy` | same | The branch `bad` leads to a commit whose tree has an entry with the name `.git`. The result is `failure` with `git_refused`, and neither `<mirror>` nor `<mirror>.new` is there. |
| `GIT-6: a repository with the three permitted errors is usable` | same | Three branches lead to a commit with the time zone `+051800`, a commit with `<a@b>1700000000` without a space, and a commit whose tree has the mode `040000`. The result is `success`, and `cat-file -t` prints `commit` for each one in the mirror. |
| `GIT-7: a cut connection leaves no mirror` | same | In the mode `cut`, the result is `unknown` with `connection_lost`, and the parent directory of the mirror is empty. |
| `TST-9: the git server serves a real client` | `src/testing/git-server.test.ts` | `git clone <url>` exits with 0, and the head of the clone is `head` of the repository. In the mode `refuse` with `GIT_TERMINAL_PROMPT=0`, it exits with 128. In the mode `hang`, `hanging()` becomes 1, and `stop()` ends. |

**Acceptance**

```sh
bun test src/controller/git-flow/mirror.test.ts src/testing/git-server.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command of `mirror.ts` is `checkout`, `clone`, `worktree` or `switch`.
- [ ] The file `config` of the mirror has only the values that `git init` writes. The mirror has no remote.

### M1-S5-T03 Check a source address and find a name

- Size: medium
- Depends on: M1-S5-T01
- Implements: PRJ-1, PRJ-2, PRJ-3, PRJ-7, PRJ-8
- Read: docs/specs/controller/projects.md sections 4.1 and 5 "Addition of a project"; docs/specs/controller/components.md section 4, the list "The project source has one of these forms"
- Files: create `src/controller/projects/source-address.ts`; create `src/controller/projects/source-address.test.ts`; create `src/controller/projects/project-name.ts`; create `src/controller/projects/project-name.test.ts`
- Gives:
  - `SourceAddress` in `src/controller/projects/source-address.ts`: `type SourceAddress = { kind: "directory"; path: string } | { kind: "git"; address: string }`
  - `parseSource` in `src/controller/projects/source-address.ts`: `parseSource(text: string): Outcome<SourceAddress, "source_not_valid" | "source_has_login">`
  - `checkDirectory` in `src/controller/projects/source-address.ts`: `checkDirectory(clock: Clock, path: string): Promise<Outcome<true, "no_directory" | "no_repository" | GitRefusal>>`
  - `chooseName` in `src/controller/projects/project-name.ts`: `chooseName(input: { fromPerson?: string; source: SourceAddress }, used: readonly string[]): Outcome<string, "name_in_use" | "name_not_valid">`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The controller refuses a bad source address and a name in use before it starts a program or writes a record.

**Steps**
1. In `source-address.ts`, export `parseSource`. It is pure. A directory is an absolute path without a null character and without a line end.
2. A git address has the scheme `http`, `https`, `ssh` or `git` and a part after `://` without white space, or the form `user@host:path` without white space. A user, a host or a path that starts with `-` is not permitted.
3. Each other text gives `failure("source_not_valid", "The source address must be a git address or the absolute path of a directory.")`.
4. An `http` or `https` address with a user name or a password gives `failure("source_has_login", "The address of <scheme>://<server name> has a user name or a password. Remove it.")`.
5. Export `checkDirectory`. A path that is absent or not a directory gives `failure("no_directory", "There is no directory <path>.")`. Then it runs `ls-remote -- <path>`. For `git_refused`, it runs `rev-parse --show-toplevel` in the directory. An `unknown` goes back unchanged.
6. If `rev-parse` gives a directory, the result is `failure("no_repository", "<path> is a part of the repository <directory>. Use that path.")`. Else it is `failure("no_repository", "<path> has no git repository.")`.
7. In `project-name.ts`, export `chooseName`. The name from the source is the last part of the path without `/` and `.git` at its end, without control characters, and not longer than 96 characters. If it is in use, add `-2`, `-3` and so on.
8. A name of a person that is in `used` gives `failure("name_in_use", "A different project has the name <name>.")`. One that is empty, longer than 100 characters or has a control character gives `failure("name_not_valid", "A project name has 1 to 100 characters without control characters.")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-1: a text that is not a source address is refused` | `src/controller/projects/source-address.test.ts` | `ext::sh -c id`, `-u`, `shop`, `file://x`, `./shop`, `ssh://-oProxyCommand=x/y` and the empty text each give `source_not_valid`. |
| `PRJ-1: each permitted form is accepted` | same | `/srv/shop` gives the kind `directory`. `https://git.example/shop.git`, `ssh://git@git.example/shop.git`, `git://git.example/shop` and `git@git.example:shop/shop.git` give the kind `git` with the same text. |
| `PRJ-2: an address with a login is refused` | same | `https://a:b@git.example/x.git` and `https://token@git.example/x.git` give `source_has_login`. `message` contains `https://git.example`, and neither `a:b` nor `token`. |
| `PRJ-3: a directory without a repository is refused` | same | An empty directory gives `no_repository`, and an absent one gives `no_directory`. The directory `sub` of a repository gives `no_repository`, and `message` contains the path of the repository. |
| `PRJ-7: a name of a person that is in use is refused` | `src/controller/projects/project-name.test.ts` | `fromPerson` `shop` with `used` `["shop"]` gives `name_in_use`. |
| `PRJ-8: a name from the source address gets a number` | same | `https://git.example/a/shop.git` gives `shop`, and with `used` `["shop", "shop-2"]` it gives `shop-3`. |

**Acceptance**

```sh
bun test src/controller/projects/source-address.test.ts src/controller/projects/project-name.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `parseSource` and `chooseName` start no program and read no file.

### M1-S5-T03b Keep the project records

- Size: small
- Depends on: M1-S5-T03
- Implements: none
- Secondary: PRJ-7, PRJ-19
- Read: docs/specs/interfaces/data-model.md table 3 row "Project"; docs/specs/controller/projects.md section 5 "Values and their checks"
- Files: create `src/controller/caller.ts`; create `src/controller/projects/project-records.ts`; create `src/controller/projects/project-records.test.ts`
- Gives:
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }`
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">`
  - `StoredProject` in `src/controller/projects/project-records.ts`: `type StoredProject = ProjectRecord & { id: string }`
  - `ProjectChange` in `src/controller/projects/project-records.ts`: `type ProjectChange = (old: ProjectRecord, otherNames: string[]) => Outcome<ProjectRecord, string>`
  - `ProjectRecords` in `src/controller/projects/project-records.ts`: `interface ProjectRecords { list(): StoredProject[]; get(id: string): Found<StoredProject>; add(id: string, make: (names: string[]) => Outcome<ProjectInput, string>): Promise<Outcome<StoredProject, string>>; update(id: string, change: ProjectChange): Promise<Outcome<StoredProject, string>> }`
  - `openProjectRecords` in `src/controller/projects/project-records.ts`: `openProjectRecords(store: Store): ProjectRecords`
  - `ProjectInput` in `src/controller/projects/project-records.ts`: `type ProjectInput = Omit<ProjectRecord, "id">`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `isIdentifierUsed` in `src/controller/data-model/reserve.ts`: `isIdentifierUsed(tx: Transaction, kind: RecordKind<unknown>, id: string, kinds: readonly RecordKind<unknown>[]): boolean` (M0-S3-T03)
  - `exampleProject` in `src/testing/record-examples.ts`: `exampleProject(change?: Partial<ProjectRecord>): ProjectRecord` (M1-S4-T09)

**Goal.** One file writes the project records, and two changes at the same time cannot give the same name to two projects.

**Steps**
1. In `caller.ts`, export `ActionCaller` and `onlyPerson`. A person gives `success(true)`. An agent gives `failure("person_only", "Only a person can <action>.")`.
2. In `project-records.ts`, export `openProjectRecords`. `list` and `get` read the records, whose identifier is `id`. Keep no copy of a record between two calls.
3. `add` calls `make` inside `store.transact` with the names of all projects, and writes its value with the supplied `id`. If `isIdentifierUsed(tx, projectKind, id, ALL_RECORD_KINDS)` is `true`, it gives `failure("key_in_use", "The identifier <id> is in use.")`.
4. `update` calls `change` inside `store.transact` with the present record and the names of all other projects, and writes its value with the existing `id`. An absent project gives `failure("not_found", "There is no project <id>.")`.
5. A `failure` of `make` or `change` writes nothing and goes back to the caller with its reason and its message. A `failure` or an `unknown` of the store also goes back unchanged.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-7: a change sees the names at the time of its write` | `src/controller/projects/project-records.test.ts` | Two calls of `add` with `Promise.all`; each `make` refuses with `name_in_use` if the list has `shop`, else gives `exampleProject({ name: "shop" })`. One result is `success`, the other has the reason `name_in_use`, and `list()` has one project whose `id` equals the supplied ID of the successful call. |
| `PRJ-7: a refused change writes nothing` | same | `update` with a `change` that gives `failure("x", "y")` has this reason and this message, and `get` gives the old record. `update` of an absent identifier has the reason `not_found`. |
| `PRJ-19: only a person passes` | same | `onlyPerson({ kind: "agent", workspaceId: "aaaaaaaaaa" }, "add a project")` has the reason `person_only` and the message `Only a person can add a project.`. For `{ kind: "person" }`, it is `success`. |

**Acceptance**

```sh
bun test src/controller/projects/project-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `project-records.ts` is the only file of `src/controller/projects/` that writes project records.

### M1-S5-T04 Add a project

- Size: medium
- Depends on: M1-S5-T02, M1-S5-T03b
- Implements: PRJ-4, PRJ-5, PRJ-6, PRJ-56
- Secondary: PRJ-7, PRJ-8
- Read: docs/specs/controller/projects.md section 4.1; docs/specs/interfaces/data-model.md table 3 row "Project"
- Files: create `src/testing/project-deps.ts`; create `src/controller/projects/project-service.ts`; create `src/controller/projects/project-service.test.ts`
- Gives:
  - `ProjectServiceDeps` in `src/controller/projects/project-service.ts`: `type ProjectServiceDeps = { records: ProjectRecords; directories: MindheadDirectories; clock: Clock; ids: IdSource }`
  - `AddRefusal` in `src/controller/projects/project-service.ts`: `type AddRefusal = GitRefusal | "person_only" | "source_not_valid" | "source_has_login" | "no_directory" | "no_repository" | "name_in_use" | "name_not_valid" | "no_commit" | "main_branch_needed" | "main_branch_absent" | "not_saved"`
  - `ProjectService.add` in `src/controller/projects/project-service.ts`: `add(caller: ActionCaller, input: { source: string; name?: string; mainBranch?: string }, signal?: AbortSignal): Promise<Outcome<StoredProject, AddRefusal>>`
  - `createProjectService` in `src/controller/projects/project-service.ts`: `createProjectService(deps: ProjectServiceDeps): ProjectService`
  - `testProjectDeps` in `src/testing/project-deps.ts`: `testProjectDeps(home: string, change?: Partial<ProjectServiceDeps>): Promise<ProjectServiceDeps>`
  - `removeUnfinishedMirrors` in `src/controller/projects/project-service.ts`: `removeUnfinishedMirrors(directories: MindheadDirectories): Promise<void>`
  - `ProjectService` in `src/controller/projects/project-service.ts`: `interface ProjectService { add(caller: ActionCaller, input: { source: string; name?: string; mainBranch?: string }, signal?: AbortSignal): Promise<Outcome<StoredProject, AddRefusal>> }`
- Uses:
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `StoredProject` in `src/controller/projects/project-records.ts`: `type StoredProject = ProjectRecord & { id: string }` (M1-S5-T03b)
  - `ProjectRecords` in `src/controller/projects/project-records.ts`: `interface ProjectRecords { list(): StoredProject[]; get(id: string): Found<StoredProject>; add(id: string, make: (names: string[]) => Outcome<ProjectInput, string>): Promise<Outcome<StoredProject, string>>; update(id: string, change: ProjectChange): Promise<Outcome<StoredProject, string>> }` (M1-S5-T03b)
  - `openProjectRecords` in `src/controller/projects/project-records.ts`: `openProjectRecords(store: Store): ProjectRecords` (M1-S5-T03b)
  - `newShortId` in `src/shared/records/identifiers.ts`: `newShortId(ids: IdSource): string` (M0-S3-T01)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `parseSource` in `src/controller/projects/source-address.ts`: `parseSource(text: string): Outcome<SourceAddress, "source_not_valid" | "source_has_login">` (M1-S5-T03)
  - `checkDirectory` in `src/controller/projects/source-address.ts`: `checkDirectory(clock: Clock, path: string): Promise<Outcome<true, "no_directory" | "no_repository" | GitRefusal>>` (M1-S5-T03)
  - `chooseName` in `src/controller/projects/project-name.ts`: `chooseName(input: { fromPerson?: string; source: SourceAddress }, used: readonly string[]): Outcome<string, "name_in_use" | "name_not_valid">` (M1-S5-T03)
  - `readOrigin` in `src/controller/git-flow/mirror.ts`: `readOrigin(clock: Clock, source: string, signal?: AbortSignal): Promise<Outcome<Origin, GitRefusal>>` (M1-S5-T02)
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)

**Goal.** A project gets its record only after its mirror is complete, and each failure tells the cause and leaves nothing.

**Steps**
1. In `project-service.ts`, export `ProjectService` and `createProjectService`. `add` does these steps in sequence: `onlyPerson` with the action `add a project`; `parseSource`; `checkDirectory` for a directory; `chooseName` with the present names; `readOrigin`; the checks of step 2 and step 3; `makeMirror`; `records.add` with a second `chooseName`.
2. The texts of the steps 2 and 3 are an addition to the specification. An origin without a branch gives `failure("no_commit", "The repository has no commit. Make the first commit, then add the project again.")`.
3. Without a default branch and without `mainBranch`, give `failure("main_branch_needed", "The origin has no default branch. Select the main branch: <the branch names with a comma and a space between them>.")`. A `mainBranch` that the origin does not have gives `failure("main_branch_absent", "The origin has no branch <name>. Its branches: <the same list>.")`.
4. The identifier is `newShortId(ids)`, and the mirror is at `controllerFiles(directories).mirror(id)`. Make its parent directory with the mode 0700. The record has the name, `source` (the text of the person), `settings: { mainBranch }`, `approvedAddresses: []` and `refreshedAt` with the time before the copy.
5. If `records.add` fails, delete the mirror. Give its reason and message if the reason is `name_in_use`, else `failure("not_saved", <its message>)`.
6. Export `removeUnfinishedMirrors`. It deletes each entry of the parent directory of the mirrors that ends with `.new` or `.check`: a copy did not end. An absent directory is not an error.
7. In `project-deps.ts`, export `testProjectDeps` for the tests: all directories are below `home`, which it makes if it is absent, the records are in a store there, the clock is a `TestClock`, and the fields of `change` replace the others. A later card that adds a field to `ProjectServiceDeps` adds its value here.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-4: the record comes after the mirror` | `src/controller/projects/project-service.test.ts` | In the mode `hang`, `records.list()` is `[]` when `hanging()` is 1; the test then aborts this addition. After an addition in the mode `normal`, the mirror has each branch of the origin, and the record has `refreshedAt` of the `TestClock`. |
| `PRJ-5: a failed first copy leaves nothing` | same | In the mode `cut`, the result is `unknown`, `externalText` contains `RPC failed`, `records.list()` is `[]`, and the parent directory of the mirrors is empty. |
| `PRJ-6: an absent default branch gives a question` | same | The origin has a detached `HEAD` and the branches `main` and `dev`. The reason is `main_branch_needed`, and `message` contains `dev, main`. With `mainBranch: "dev"`, `settings.mainBranch` of the record is `dev`. |
| `PRJ-56: an origin without a commit is refused` | same | A repository after `git init` gives `no_commit`, `message` contains `Make the first commit`, and `records.list()` is `[]`. |
| `PRJ-7 PRJ-8: two additions at the same time get two names` | same | Two additions of repositories `a/shop` and `b/shop` with `Promise.all` give the names `shop` and `shop-2`. The same with `name: "x"` for the two gives one `success` and one `name_in_use`, and one new mirror. |

**Acceptance**

```sh
bun test src/controller/projects/project-service.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An addition with an aborted `signal` gives `unknown` with `interrupted`, and no file is below the directory of the mirrors.

### M1-S5-T05 Check project settings

- Size: medium
- Depends on: M1-S5-T04
- Implements: PRJ-9, PRJ-11, PRJ-12
- Read: docs/specs/controller/projects.md section 4.2 with table 1, section 5 "Values and their checks"
- Files: create `src/shared/project-settings.ts`; create `src/shared/project-settings.test.ts`
- Gives:
  - `KnownValues` in `src/shared/project-settings.ts`: `type KnownValues = { harness: string; hosts: ReadonlySet<string>; branches: ReadonlySet<string>; harnesses: ReadonlySet<string>; modelPermitted(harness: string, model: string): boolean }`
  - `ProjectSettingKey` in `src/shared/project-settings.ts`: `type ProjectSettingKey = "name" | "mainBranch" | "host" | "harness" | "model" | "nested" | "networkMode" | "allow" | "memoryMb" | "cpus" | "pids" | "image" | "newerImages" | "setup" | "testCommand" | "testMinutes" | "ports" | "publish" | "publicSkills"`
  - `ProjectSetting` in `src/shared/project-settings.ts`: `type ProjectSetting = { key: ProjectSettingKey; option: string; label: string; permitted: string; defaultValue: unknown; check(value: unknown, known: KnownValues): Outcome<unknown, "not_permitted"> }`
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]`
  - `CheckedSettings` in `src/shared/project-settings.ts`: `type CheckedSettings = { set: Partial<Record<ProjectSettingKey, unknown>>; useDefault: ProjectSettingKey[] }`
  - `checkSettings` in `src/shared/project-settings.ts`: `checkSettings(values: Record<string, unknown>, known: KnownValues): Outcome<CheckedSettings, "not_permitted">`
  - `isAllowlistName` in `src/shared/project-settings.ts`: `isAllowlistName(text: string): boolean`
- Uses: none

**Goal.** One table has each project setting with its rule, its permitted values as text and its default, and one bad value refuses the full command.

**Steps**
1. Export the types of `Gives` and `PROJECT_SETTINGS` with one entry for each row of table 1 in its sequence, without the row "Source address" (M1-S5-T13 changes it). `label` is the text of the column "Setting", `option` that of the second column, and `permitted` that of "Permitted values", without a period at its end. Write no backticks into these texts.
2. `defaultValue`: `name`, `mainBranch`, `memoryMb`, `cpus`, `image`, `setup` and `testCommand` have `undefined`; `host` `local`; `harness` `claude`; `model` `default`; `nested` `false`; `networkMode` `public`; `allow` and `ports` `[]`; `pids` 4096; `newerImages` `true`; `testMinutes` 10; `publish` and `publicSkills` `ask`.
3. `name` has 1 to 100 characters without control characters. `host`, `mainBranch` and `harness` must be in the sets of `KnownValues`. `model` must be `default` or a text of 1 to 200 characters (addition to the specification) for which `modelPermitted` is `true`. `harness` of `KnownValues` is the present harness of the project. `nested` and `newerImages` are Boolean values.
4. `memoryMb` is an integer from 1024, `pids` one from 256, `testMinutes` one from 1 to 60, and `cpus` a finite number above 0. A text such as `4g` is refused. `setup` and `testCommand` have a maximum of 4096 characters. `image` matches the pattern of PRJ-12.
5. `allow` and `ports` are lists without double entries. Export `isAllowlistName`: an optional `*.`, a server name of letters, digits, `-` and `.` that starts and ends with a letter or a digit, and an optional `:` with a port from 1 to 65535.
6. Export `checkSettings`. The values `""`, `null` and `[]` put the key into `useDefault`, except for `name`, which has no default and is refused. All other values go through `check`. If the command has a harness, `check` of `model` gets it as `known.harness`.
7. If one value is refused, give `failure("not_permitted", ...)`. `message` has one line for each bad value: `<label> (<option>): <value> is not permitted. Permitted: <permitted>.`. `<value>` is the JSON text of the value, not longer than 100 characters. An unknown key gives the line `<key>: there is no such setting.`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-9: each row of table 1 has a good and a bad value` | `src/shared/project-settings.test.ts` | A table in the test has one good and one bad value for each key of `PROJECT_SETTINGS`, with the bad values 1023 for `memoryMb`, 255 for `pids`, 61 for `testMinutes` and `[65536]` for `ports`. The type of the table is `Record<ProjectSettingKey, ...>`. |
| `PRJ-12: a custom image name has its form` | same | `-x`, `a b`, `A/b` and a text of 252 times `a` are refused. A text of 251 times `a` and `docker.io/espressif/idf:v6.0` are accepted. |
| `PRJ-11: a refusal has the setting, the value and the permitted values` | same | `{ cpus: 2, memoryMb: "4g" }` gives `not_permitted`, and `message` is `Memory limit (--memory): "4g" is not permitted. Permitted: An integer of 1024 or more, in MiB.`. |
| `PRJ-9: a name of the allowlist has its form` | same | `isAllowlistName` is `true` for `example.com`, `*.example.com` and `example.com:443`, and `false` for `*`, `https://example.com`, `a.*.com`, `example.com:0` and `example.com:65536`. |

**Acceptance**

```sh
bun test src/shared/project-settings.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each limit is in `PROJECT_SETTINGS` and at no other place.
- [ ] `src/shared/project-settings.ts` imports only from `src/shared/`.

**Common mistakes.** The harness `claude` is a value of table 1 of the specification. M3-S3 gives the real list of the harnesses through `KnownValues`.

### M1-S5-T05b Store project settings

- Size: small
- Depends on: M1-S5-T05
- Implements: PRJ-10, PRJ-16
- Secondary: PRJ-9
- Read: docs/specs/controller/projects.md section 5 "Values and their checks"
- Files: change `src/testing/project-deps.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`
- Gives:
  - `ProjectServiceDeps.hostIds` in `src/controller/projects/project-service.ts`: `hostIds: () => readonly string[]`
  - `SetRefusal` in `src/controller/projects/project-service.ts`: `type SetRefusal = GitRefusal | EngineRefusal | "person_only" | "not_found" | "not_permitted" | "name_in_use" | "main_branch_needed" | "no_digest" | "host_not_online" | "not_saved"`
  - `ProjectService.set` in `src/controller/projects/project-service.ts`: `set(caller: ActionCaller, projectId: string, values: Record<string, unknown>, signal?: AbortSignal): Promise<Outcome<StoredProject, SetRefusal>>`
  - `ProjectService.knownValues` in `src/controller/projects/project-service.ts`: `knownValues(projectId: string): Promise<Outcome<KnownValues, GitRefusal | "not_found">>`
  - `ProjectService.add` in `src/controller/projects/project-service.ts`: `add(caller: ActionCaller, input: { source: string; name?: string; mainBranch?: string; settings?: Record<string, unknown> }, signal?: AbortSignal): Promise<Outcome<StoredProject, AddRefusal | "not_permitted">>`
- Uses:
  - `testProjectDeps` in `src/testing/project-deps.ts`: `testProjectDeps(home: string, change?: Partial<ProjectServiceDeps>): Promise<ProjectServiceDeps>` (M1-S5-T04)
  - `AddRefusal` in `src/controller/projects/project-service.ts`: `type AddRefusal = GitRefusal | "person_only" | "source_not_valid" | "source_has_login" | "no_directory" | "no_repository" | "name_in_use" | "name_not_valid" | "no_commit" | "main_branch_needed" | "main_branch_absent" | "not_saved"` (M1-S5-T04)
  - `KnownValues` in `src/shared/project-settings.ts`: `type KnownValues = { harness: string; hosts: ReadonlySet<string>; branches: ReadonlySet<string>; harnesses: ReadonlySet<string>; modelPermitted(harness: string, model: string): boolean }` (M1-S5-T05)
  - `checkSettings` in `src/shared/project-settings.ts`: `checkSettings(values: Record<string, unknown>, known: KnownValues): Outcome<CheckedSettings, "not_permitted">` (M1-S5-T05)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `StoredProject` in `src/controller/projects/project-records.ts`: `type StoredProject = ProjectRecord & { id: string }` (M1-S5-T03b)
  - `ProjectServiceDeps` in `src/controller/projects/project-service.ts`: `type ProjectServiceDeps = { records: ProjectRecords; directories: MindheadDirectories; clock: Clock; ids: IdSource }` (M1-S5-T04)
  - `listBranches` in `src/controller/git-flow/mirror.ts`: `listBranches(clock: Clock, mirror: string): Promise<Outcome<{ name: string; commit: string }[], GitRefusal>>` (M1-S5-T02)
  - `readOrigin` in `src/controller/git-flow/mirror.ts`: `readOrigin(clock: Clock, source: string, signal?: AbortSignal): Promise<Outcome<Origin, GitRefusal>>` (M1-S5-T02)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)

**Goal.** A command with project settings writes all its values or nothing.

**Steps**
1. Add `hostIds` to `ProjectServiceDeps`, with `["local"]` in `testProjectDeps`. Add `knownValues` to `ProjectService`: the stored harness or `claude`, the hosts of `hostIds()`, the branches of the mirror from `listBranches`, the one harness `claude`, and a `modelPermitted` that is always `true`. M3-S3 and M5-S7 replace the last two.
2. Add `set`. It calls `onlyPerson` with the action `change project settings` first, then finds the project (`not_found`), then calls `checkSettings` with the known values. A result that is not `success` goes back to the caller.
3. If `useDefault` has `mainBranch`, call `readOrigin` and take its default branch. Without one, give `main_branch_needed` with the message of `add`.
4. Write all values in one call of `records.update`. `name` goes into the field `name`; a name of a different project gives `failure("name_in_use", "A different project has the name <name>.")`. Each other value goes into `settings` below its key.
5. For each key of `useDefault` except `mainBranch`, delete the key from `settings`. A stored project thus has only the values that a person selected, and the main branch.
6. Add `settings` to the input of `add`, for example the host and the network mode that the person selects. After `readOrigin`, check it with `checkSettings` and the branches of the origin. A refusal goes back before the copy starts. Else the values go into `settings` of the new record. The keys `name` and `mainBranch` are not permitted there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-10: one bad value refuses the command` | `src/controller/projects/project-service.test.ts` | `set` with `{ cpus: 2, memoryMb: "4g" }` gives `not_permitted`. `settings` of the record is the same as before, without `cpus`. |
| `PRJ-16: an empty value gives the default` | same | `set` with `{ memoryMb: 2048, setup: "bun install" }`, then with `{ memoryMb: null, setup: "" }`. `settings` has neither `memoryMb` nor `setup`. After `set` with `{ mainBranch: "dev" }` and then `{ mainBranch: "" }`, `settings.mainBranch` is `main`. |
| `PRJ-9: an absent host and an absent branch are refused` | same | `{ host: "aaaaaaaaaa" }` gives `not_permitted`. `{ mainBranch: "nope" }` gives `not_permitted`. `{ host: "local" }` gives `success`. |
| `PRJ-10: an addition with a bad setting copies nothing` | same | `add` with `settings` `{ networkMode: "all" }` gives `not_permitted`, `records.list()` is `[]`, and the directory of the mirrors is empty. With `{ networkMode: "allowlist" }`, the record has this value in `settings`. |

**Acceptance**

```sh
bun test src/controller/projects/project-service.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `set` calls `records.update` one time for each command.

**Out of scope.** The digest of a custom image (M1-S5-T08).

### M1-S5-T06 Find the values of a workspace

- Size: small
- Depends on: M1-S5-T05b
- Implements: PRJ-13, PRJ-14, PRJ-15, PRJ-52
- Read: docs/specs/controller/projects.md section 4.2, the text after table 1
- Files: create `src/controller/projects/workspace-values.ts`; create `src/controller/projects/workspace-values.test.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`
- Gives:
  - `WorkspaceValues` in `src/controller/projects/workspace-values.ts`: `type WorkspaceValues = { host: string; harness: string; model: string; nested: boolean; networkMode: "open" | "public" | "allowlist"; allow: string[]; memoryMb: Found<number>; cpus: Found<number>; pids: number }`
  - `valuesForWorkspace` in `src/controller/projects/workspace-values.ts`: `valuesForWorkspace(request: Partial<WorkspaceValues>, project: ProjectRecord): WorkspaceValues`
- Uses:
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `exampleProject` in `src/testing/record-examples.ts`: `exampleProject(change?: Partial<ProjectRecord>): ProjectRecord` (M1-S4-T09)
  - `KnownValues` in `src/shared/project-settings.ts`: `type KnownValues = { harness: string; hosts: ReadonlySet<string>; branches: ReadonlySet<string>; harnesses: ReadonlySet<string>; modelPermitted(harness: string, model: string): boolean }` (M1-S5-T05)

**Goal.** A new workspace gets its own values first, then those of the project, then the defaults, and keeps them.

**Steps**
1. Export `WorkspaceValues` and the pure function `valuesForWorkspace`. For each field, take the value of the request, else that of `project.settings` with the same key, else `defaultValue` of `PROJECT_SETTINGS`. `memoryMb` and `cpus` without a value are `ABSENT`.
2. If the request has a harness that is different from that of the project, and no model, the model is `default`.
3. The network mode is `open` only if the request or the project has exactly the value `open`. A stored value that is none of the three modes throws a `Bug`: M1-S5-T07 refuses the start before this call.
4. Copy the list `allow`. The result has no connection to the project record. M2-S7 stores it with the workspace, and a restart reads it from there.
5. In `ProjectService.set`: if the values have a harness that is different from the present one (the stored value or the default) and no model, delete `model` from `settings`. Its default is `default`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-13: the value of the workspace comes before that of the project` | `src/controller/projects/workspace-values.test.ts` | For each field of `WorkspaceValues`: with a value in the request and a different one in the project, the result has that of the request; with only the project value, this one; with none, `defaultValue` or `ABSENT`. |
| `PRJ-14: a change of the project does not change stored values` | same | The test makes the values, keeps them as JSON, then changes `settings.host` and `settings.networkMode` and adds a name to `settings.allow` of the same record. The JSON of the values is the same. |
| `PRJ-15: a new harness sets the model to its default` | `src/controller/projects/project-service.test.ts` | The test seeds `harness: "scripted"` and `model: "m1"` through `records.update`. After `set` with `{ harness: "claude" }`, `settings` has no `model`. After `set` with `{ harness: "claude", model: "m2" }`, it is `m2`. |
| `PRJ-52: the mode open needs a selection` | `src/controller/projects/workspace-values.test.ts` | Of the 16 combinations of absent, `public`, `allowlist` and `open` in the request and in the project, the result is `open` only if the request is `open`, or if the request is absent and the project is `open`. For absent and absent it is `public`. |

**Acceptance**

```sh
bun test src/controller/projects/workspace-values.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `valuesForWorkspace` has no parameter for the store.
- [ ] `workspace-values.ts` contains no default value of its own.

### M1-S5-T07 Refuse a bad stored setting and a change by an agent

- Size: small
- Depends on: M1-S5-T06
- Implements: PRJ-17, PRJ-18, PRJ-19
- Read: docs/specs/controller/projects.md section 4.5
- Files: create `src/controller/projects/setting-problems.ts`; create `src/controller/projects/setting-problems.test.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`
- Gives:
  - `SettingProblem` in `src/controller/projects/setting-problems.ts`: `type SettingProblem = { key: ProjectSettingKey; label: string; option: string; value: string; cause: string }`
  - `findSettingProblems` in `src/controller/projects/setting-problems.ts`: `findSettingProblems(project: ProjectRecord, known: KnownValues): SettingProblem[]`
  - `mayStartProject` in `src/controller/projects/setting-problems.ts`: `mayStartProject(project: ProjectRecord, request: Partial<WorkspaceValues>, known: KnownValues): Outcome<true, "setting_not_correct">`
  - `ProjectService.problems` in `src/controller/projects/project-service.ts`: `problems(projectId: string): Promise<Outcome<SettingProblem[], GitRefusal | "not_found">>`
- Uses:
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `ProjectSettingKey` in `src/shared/project-settings.ts`: `type ProjectSettingKey = "name" | "mainBranch" | "host" | "harness" | "model" | "nested" | "networkMode" | "allow" | "memoryMb" | "cpus" | "pids" | "image" | "newerImages" | "setup" | "testCommand" | "testMinutes" | "ports" | "publish" | "publicSkills"` (M1-S5-T05)
  - `KnownValues` in `src/shared/project-settings.ts`: `type KnownValues = { harness: string; hosts: ReadonlySet<string>; branches: ReadonlySet<string>; harnesses: ReadonlySet<string>; modelPermitted(harness: string, model: string): boolean }` (M1-S5-T05)
  - `WorkspaceValues` in `src/controller/projects/workspace-values.ts`: `type WorkspaceValues = { host: string; harness: string; model: string; nested: boolean; networkMode: "open" | "public" | "allowlist"; allow: string[]; memoryMb: Found<number>; cpus: Found<number>; pids: number }` (M1-S5-T06)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `exampleProject` in `src/testing/record-examples.ts`: `exampleProject(change?: Partial<ProjectRecord>): ProjectRecord` (M1-S4-T09)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)

**Goal.** A setting that became bad stays visible and stops a start, and only a person changes settings.

**Steps**
1. In `setting-problems.ts`, export `findSettingProblems`. For each entry of `PROJECT_SETTINGS` with a stored value in `project.settings`, call `check`. A refusal gives a problem with the label, the option, the JSON text of the value and the cause `Permitted: <permitted>.`. It changes no record.
2. Export `mayStartProject`. A problem counts if a start needs its setting: `mainBranch`, `host`, `harness`, `model`, `nested`, `networkMode`, `allow`, `memoryMb`, `cpus`, `pids`, `image` and `newerImages`. One whose key is also in `request` does not count.
3. If a problem counts, give `failure("setting_not_correct", ...)`. `message` has one line for each one: `<label>: <value> is not correct. <cause> Run "mindhead project set <project name> <option> <value>".`, with the word `<value>` at the end as it is.
4. In `project-service.ts`, export the constant `CHANGING_METHODS` with `satisfies Record<keyof ProjectService, boolean>`. It is `true` for each method that changes data. A new method of the service without an entry thus fails the type check.
5. Add `problems` to `ProjectService`. It calls `findSettingProblems` with `knownValues(projectId)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-17: a value that is no longer correct stays and is shown` | `src/controller/projects/setting-problems.test.ts` | `settings` has `harness` `gone`, `host` `aaaaaaaaaa` and `mainBranch` `old`, and `KnownValues` has none of them. `findSettingProblems` gives three problems with these values as JSON text, and the record is the same as before. |
| `PRJ-18: a start with a bad setting is refused` | same | With the invalid harness ID `gone`, the reason is `setting_not_correct`, and `message` contains `Harness: "gone" is not correct.`. With `request` `{ harness: "claude" }`, the result is `success`. With `testMinutes` 99 only, the result is `success`. |
| `PRJ-19: an agent changes no setting` | `src/controller/projects/project-service.test.ts` | For each name with `true` in `CHANGING_METHODS`, a table of the test calls the method with `{ kind: "agent", workspaceId: "aaaaaaaaaa" }`. Each result has the reason `person_only`. The records and the directory of the mirrors are the same as before. |

**Acceptance**

```sh
bun test src/controller/projects/setting-problems.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function replaces a bad stored value by a default.
- [ ] `CHANGING_METHODS` has `add` and `set` with `true`, and `knownValues` and `problems` with `false`. Each later card of this sprint adds its method.

**Out of scope.** The same check for a secret (M3-S8).

### M1-S5-T08 Get the custom image of a project

- Size: small
- Depends on: M1-S5-T07
- Implements: none
- Secondary: IMG-14
- Read: docs/specs/hosts/images.md section 4.3
- Files: change `src/testing/project-deps.ts`; change `src/controller/projects/project-service.ts`; create `src/controller/projects/project-image.test.ts`; change `src/controller/projects/project-service.test.ts`
- Gives:
  - `ProjectServiceDeps.engineOf` in `src/controller/projects/project-service.ts`: `engineOf: (hostId: string) => Outcome<EngineAccess, "host_not_online">`
  - `ProjectService.updateImage` in `src/controller/projects/project-service.ts`: `updateImage(caller: ActionCaller, projectId: string, signal?: AbortSignal): Promise<Outcome<StoredProject, SetRefusal | "no_custom_image">>`
- Uses:
  - `requestCustomImage` in `src/controller/images/custom-image.ts`: `requestCustomImage(engine: EngineAccess, name: string, clock: Clock, signal?: AbortSignal): Promise<Outcome<StoredCustomImage, EngineRefusal | "no_digest">>` (M1-S4-T04)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `testProjectDeps` in `src/testing/project-deps.ts`: `testProjectDeps(home: string, change?: Partial<ProjectServiceDeps>): Promise<ProjectServiceDeps>` (M1-S5-T04)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `StoredProject` in `src/controller/projects/project-records.ts`: `type StoredProject = ProjectRecord & { id: string }` (M1-S5-T03b)
  - `SetRefusal` in `src/controller/projects/project-service.ts`: `type SetRefusal = GitRefusal | EngineRefusal | "person_only" | "not_found" | "not_permitted" | "name_in_use" | "main_branch_needed" | "no_digest" | "host_not_online" | "not_saved"` (M1-S5-T05b)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `FakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `interface FakeEngine { readonly program: string; setRules(rules: FakeRule[]): void; calls(): { argv: string[]; stdin: string }[]; remove(): void }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A person who sets or updates a custom image gets its digest into the project, and nothing else changes it.

**Steps**
1. Add `engineOf` to `ProjectServiceDeps`. In `testProjectDeps`, it gives `failure("host_not_online", "The host is not online.")`.
2. In `set`, if the checked values have an `image`, call `requestCustomImage` with the engine of the default host of the project: the host of the same command, else `settings.host`, else `local`. A result that is not `success` goes back to the caller, and no value of the command is stored.
3. Its `success` writes `settings.image`, `imageDigest` and `imageDigestAt` (`at` of the result) in the same call of `records.update` as the other values. An empty value for `image` deletes the three.
4. Add `updateImage` and set it to `true` in `CHANGING_METHODS`. It calls `onlyPerson` with the action `update the custom image`, then `requestCustomImage` with the stored name, and writes the new `imageDigest` and `imageDigestAt`. A project without a custom image gives `failure("no_custom_image", "The project has no custom image.")`.
5. Add the method to the table of the test for PRJ-19 in `project-service.test.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-14: the update request of a person changes the digest` | `src/controller/projects/project-image.test.ts` | `image inspect` of the fake engine gives `Digest` `sha256:<64 times 1>` and `RepoDigests` with `docker.io/a/b@` and this digest. After a change with `setRules`, the digest is `sha256:<64 times 2>`. The image is `docker.io/a/b:1`. After `set`, `imageDigest` is the first one. After `advance(1000)` and `updateImage`, it is the second one, and `imageDigestAt` is 1000 greater. |
| `IMG-14: an image that is not available changes nothing` | same | `pull` exits with 125 and `invalid reference format`. `set` with `{ image: "x:1", memoryMb: 2048 }` gives `failure`, `externalText` contains `invalid reference format`, and `settings` has neither `image` nor `memoryMb`. |
| `IMG-14: an empty value removes the image` | same | After `set` with `{ image: "" }`, the record has no `settings.image`, `imageDigest` and `imageDigestAt`. `updateImage` then gives `no_custom_image`. |

**Acceptance**

```sh
bun test src/controller/projects/project-image.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `14 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `requestCustomImage` has two call places in `src/`, the two of this card.

### M1-S5-T09 Refresh the mirror

- Size: medium
- Depends on: M1-S5-T04
- Implements: GIT-1, GIT-2, GIT-3, GIT-4
- Read: docs/specs/workspaces/git-flow.md section 4.2 and table 2
- Files: create `src/shared/refresh-view.ts`; create `src/shared/refresh-view.test.ts`; create `src/controller/git-flow/refresh.ts`; create `src/controller/git-flow/refresh.test.ts`
- Gives:
  - `refreshLines` in `src/shared/refresh-view.ts`: `refreshLines(view: { refreshedAt: number; failure?: string }, now: number): string[]`
  - `RefresherDeps` in `src/controller/git-flow/refresh.ts`: `type RefresherDeps = { clock: Clock; records: ProjectRecords; directories: MindheadDirectories; countRunning(projectId: string): number }`
  - `StartBase` in `src/controller/git-flow/refresh.ts`: `type StartBase = { commit: string; stale?: { cause: string; at: number } }`
  - `Refresher` in `src/controller/git-flow/refresh.ts`: `interface Refresher { refresh(projectId: string): Promise<Outcome<true, GitRefusal | "not_found">>; baseForStart(projectId: string, branch: string): Promise<Outcome<StartBase, "no_base_commit" | "not_found">>; start(): void; stop(): Promise<void> }`
  - `createRefresher` in `src/controller/git-flow/refresh.ts`: `createRefresher(deps: RefresherDeps): Refresher`
- Uses:
  - `ProjectRecords` in `src/controller/projects/project-records.ts`: `interface ProjectRecords { list(): StoredProject[]; get(id: string): Found<StoredProject>; add(id: string, make: (names: string[]) => Outcome<ProjectInput, string>): Promise<Outcome<StoredProject, string>>; update(id: string, change: ProjectChange): Promise<Outcome<StoredProject, string>> }` (M1-S5-T03b)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `fetchOrigin` in `src/controller/git-flow/mirror.ts`: `fetchOrigin(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)
  - `listBranches` in `src/controller/git-flow/mirror.ts`: `listBranches(clock: Clock, mirror: string): Promise<Outcome<{ name: string; commit: string }[], GitRefusal>>` (M1-S5-T02)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string): Promise<GitServer>` (M1-S5-T02)
  - `GitServer` in `src/testing/git-server.ts`: `type GitServer = { url(name: string): string; requests(): string[]; hanging(): number; setMode(mode: "normal" | "cut" | "hang" | "refuse"): void; stop(): Promise<void> }` (M1-S5-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)

**Goal.** The mirror gets the commits of the origin before a start and every 2 minutes, and an origin that does not answer does not stop the work.

**Steps**
1. In `refresh.ts`, export `REFRESH_INTERVAL_MS = 120000 // GIT-2` and `createRefresher`. `refresh` calls `fetchOrigin` with the mirror and the `source` of the project. A `success` writes `refreshedAt` (the time before the fetch) and deletes `refreshFailure`. Each other result writes its `message` into `refreshFailure` and keeps `refreshedAt`.
2. For one mirror, only one fetch runs at a time. A request during a fetch waits for its end and then starts a new one, because the running one can have read the origin before the new commit. All requests that wait share the new one.
3. `baseForStart` calls `refresh`, then reads the commit of the branch with `listBranches`. M2-S7 calls it before it makes an object.
4. If the refresh was a `success`, give the commit. If it was not and the branch is there, give `success` with `stale`: the cause and `refreshedAt` of the record. If the branch is absent, give `failure("no_base_commit", "The mirror has no branch <branch>.")`, and after a failed refresh also ` Last refresh: <cause>.` at its end.
5. `start` begins one loop. Each project of `records.list()` with `countRunning` above 0 gets a `refresh` at each interval, measured from the start of the one before. If a refresh takes longer than the interval, the next one starts after its end. A slow origin of one project does not delay a different project.
6. `stop` ends all timers, aborts the fetches with an `AbortController`, and waits for their end. After it, no fetch starts.
7. In `refresh-view.ts`, export `refreshLines`. The first line is `commits of the origin: read <n> s ago`, with `min` from 60 seconds and `h` from 60 minutes, rounded down. With a `failure`, add `last refresh failed: <failure>` and `last successful refresh: <refreshedAt as an ISO text in UTC>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-1: a start gets the new commit of the origin` | `src/controller/git-flow/refresh.test.ts` | The test adds a commit to the origin and calls `baseForStart`. `commit` is the new one, and `stale` is absent. `stale` stays absent for a branch without a new commit. |
| `GIT-2: a project with a running workspace is refreshed every 2 minutes` | same | After `start`, `countRunning` 1 and `advance(120000)`, `requests()` of the git server gets a new `GET` in less than 5000 ms of real time. With `countRunning` 0 it has none after a second `advance(120000)`. |
| `GIT-3: a start continues with the mirror` | same | The test stops the git server. `baseForStart` for `main` gives `success` with the old commit and `stale.at` equal to `refreshedAt`. For the branch `nope`, the reason is `no_base_commit`. |
| `GIT-4: a failed refresh keeps the time of the last good one` | same | In the mode `refuse`, `refreshedAt` stays, and `refreshFailure` is `git refused the command.`. After a refresh in the mode `normal`, `refreshFailure` is absent, and `refreshedAt` is the new time. |
| `GIT-4: the lines show the cause and the time` | `src/shared/refresh-view.test.ts` | `refreshLines({ refreshedAt: 0, failure: "time limit" }, 125000)` is `["commits of the origin: read 2 min ago", "last refresh failed: time limit", "last successful refresh: 1970-01-01T00:00:00.000Z"]`. |
| `GIT-1: a commit that comes during a fetch gets a fetch of its own` | `src/controller/git-flow/refresh.test.ts` | The test adds a commit and calls `refresh` in the mode `hang`. When `hanging()` is 1, it adds a second commit, sets the mode `normal` and calls `refresh` two times. After `advance(180000)`, the first result is `unknown`, the two others are `success`, and the mirror has the second commit. The two calls caused one `GET`. |

**Acceptance**

```sh
bun test src/controller/git-flow/refresh.test.ts src/shared/refresh-view.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A failed refresh deletes no branch from the mirror.
- [ ] After `stop`, the `TestClock` has no timer of the refresher: `advance(240000)` sends no request.

### M1-S5-T10 Keep base commits and take commits from a workspace

- Size: medium
- Depends on: M1-S5-T09
- Implements: GIT-5, GIT-9
- Secondary: GIT-6
- Read: docs/specs/workspaces/git-flow.md sections 4.4 and 4.5
- Files: create `src/controller/git-flow/workspace-refs.ts`; create `src/controller/git-flow/workspace-refs.test.ts`
- Gives:
  - `workspaceRef` in `src/controller/git-flow/workspace-refs.ts`: `workspaceRef(workspaceId: string, name: "base" | "head"): string`
  - `keepBase` in `src/controller/git-flow/workspace-refs.ts`: `keepBase(clock: Clock, mirror: string, workspaceId: string, commit: string): Promise<Outcome<true, GitRefusal | "base_is_different">>`
  - `readRef` in `src/controller/git-flow/workspace-refs.ts`: `readRef(clock: Clock, mirror: string, ref: string): Promise<Outcome<Found<string>, GitRefusal>>`
  - `CommitSource` in `src/controller/git-flow/workspace-refs.ts`: `type CommitSource = { kind: "directory"; path: string }`
  - `takeCommits` in `src/controller/git-flow/workspace-refs.ts`: `takeCommits(clock: Clock, mirror: string, workspaceId: string, source: CommitSource, branch: string): Promise<Outcome<{ commit: string }, GitRefusal>>`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)
  - `fetchOrigin` in `src/controller/git-flow/mirror.ts`: `fetchOrigin(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The mirror keeps the base commit of each workspace for all time, and gets only checked objects from a workspace.

**Steps**
1. Export `workspaceRef`. It gives `refs/mindhead/<workspace identifier>/<name>`. An identifier that does not match `^[a-z0-9]{6,32}$` throws a `Bug`.
2. Export `readRef`. It runs `for-each-ref --format=%(objectname) <ref>` in the mirror. No output is `ABSENT`.
3. Export `keepBase`. It first calls `readRef`. The same commit gives `success(true)`. A different one gives `failure("base_is_different", "The workspace has a different base commit in the mirror.")`.
4. If the reference is absent, `keepBase` runs `update-ref <ref> <commit> <40 zeros>`: git then refuses to replace a reference that came in the meantime. A result that is not `success` goes back to the caller.
5. Export `CommitSource` and `takeCommits`. In this sprint, a directory is the stand-in for the repository of a workspace. M3-S9 adds the way through `<engine> exec -i`.
6. `takeCommits` runs `fetch --no-tags --no-write-fetch-head --no-recurse-submodules -- <path> +refs/heads/<branch>:<head reference>` in the mirror, as a call with `transfer`. Then it gives the commit that `readRef` reads from the mirror. An absent reference after a `success` is `unknown` with `bad_answer`.
7. Do not add a remote to the mirror. Do not read a settings file, an attributes file or a hook of the source.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-5: a base commit stays after the branch was replaced` | `src/controller/git-flow/workspace-refs.test.ts` | The test calls `keepBase`, replaces the commit at the origin with `commit --amend`, calls `fetchOrigin`, then runs `reflog expire --expire=now --all` and `gc --prune=now` in the mirror. `cat-file -t <old commit>` prints `commit`. |
| `GIT-5: a base commit is not replaced` | same | A second `keepBase` with a different commit gives `base_is_different`, and `readRef` gives the first commit. With the same commit, it gives `success`. |
| `GIT-9: only objects and references come from a workspace` | same | The source has `core.hooksPath` in its settings, a remote `x`, a tag `t1` and a hook. After `takeCommits`, the bytes of the file `config` of the mirror are the same, and `for-each-ref` has one new line, the head reference. |
| `GIT-6: an incorrect object does not come from a workspace` | same | The branch leads to a commit whose tree has an entry `.git` (made with `git hash-object -t tree --literally -w --stdin`). The reason is `git_refused`, `readRef` gives `found: false`, and `cat-file -e <commit>` in the mirror exits with 128 or 1. |
| `GIT-9: a source that ends leaves the old reference` | same | The test deletes the source directory before a second call of `takeCommits`. The result is not `success`, and `readRef` gives the first commit. |

**Acceptance**

```sh
bun test src/controller/git-flow/workspace-refs.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `fetchOrigin` never changes a name below `refs/mindhead/`, because its two names are `refs/heads/*` and `refs/tags/*`.
- [ ] The commit of the result comes from the mirror and not from the source.

### M1-S5-T11 Read and check the global settings

- Size: small
- Depends on: M1-S5-T05
- Implements: PRJ-22, PRJ-23, PRJ-26
- Secondary: IMG-7, TST-4
- Read: docs/specs/controller/projects.md section 4.4 with tables 2 and 3; docs/specs/hosts/images.md section 4.4
- Files: create `src/shared/global-settings.ts`; create `src/shared/global-settings.test.ts`
- Gives:
  - `GlobalSettings` in `src/shared/global-settings.ts`: `type GlobalSettings = { baseImage?: string; build: { network?: string; registry: string; caFile?: string }; allow: string[]; modelCatalog: string; usageBias: Record<string, unknown>; automaticMoves: boolean; releaseCheck: boolean; keptTextDays: number; defaultSkillRepos?: boolean }`
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings`
  - `SettingError` in `src/shared/global-settings.ts`: `type SettingError = { setting: string; cause: string }`
  - `ParsedSettings` in `src/shared/global-settings.ts`: `type ParsedSettings = { settings: Found<GlobalSettings>; errors: SettingError[]; unknownNames: string[] }`
  - `parseGlobalSettings` in `src/shared/global-settings.ts`: `parseGlobalSettings(text: string): ParsedSettings`
- Uses:
  - `parseRegistryAddress` in `src/shared/registry-address.ts`: `parseRegistryAddress(text: string): Outcome<string, "address_not_valid" | "address_has_login">` (M1-S3-T13)
  - `isAllowlistName` in `src/shared/project-settings.ts`: `isAllowlistName(text: string): boolean` (M1-S5-T05)
  - `testConfiguration` in `src/testing/test-configuration.ts`: `const testConfiguration: { modelCatalog: "off"; defaultSkillRepos: false; build: { registry: string } }` (M0-S1-T09)

**Goal.** One function reads the text of the global settings file and gives the values, or each error with the name of its setting.

**Steps**
1. Export `GlobalSettings` and `DEFAULT_GLOBAL_SETTINGS`: `build.registry` `https://registry.npmjs.org`, `allow` with the eight names of table 3 in its sequence, `modelCatalog` `https://models.dev/api.json`, `usageBias` `{}`, `automaticMoves` `true`, `releaseCheck` `false` and `keptTextDays` 90. `baseImage`, `build.network`, `build.caFile` and `defaultSkillRepos` are absent.
2. Export `parseGlobalSettings`. Text that is not a JSON object gives one error with the setting `file` and the cause `The file is not a JSON object.`. Else each name of the object replaces the default of its setting.
3. Rules: `baseImage` matches `^[a-z0-9][A-Za-z0-9._:/@-]{0,250}$`. `build.network` has no white space and does not start with `-`. `build.registry` uses `parseRegistryAddress`. `build.caFile` is an absolute path. `allow` is a list, and `isAllowlistName` is `true` for each entry. `modelCatalog` is an `http` or `https` address, or `off`.
4. `automaticMoves`, `releaseCheck` and `defaultSkillRepos` are Boolean values, `keptTextDays` is an integer from 0 to 3650, and `usageBias` and `build` are objects. M5-S6 checks the fields of `usageBias`.
5. A bad value gives an error with the name (`build.registry` for a value in `build`) and the cause `The value must be <what the rule permits>.`, for `allow` `a list of names`. For `build.registry`, the cause is the message of `parseRegistryAddress`. Do not repeat the value in the cause.
6. One error makes `settings` `ABSENT`, because PRJ-24 needs the full last correct values. An unknown name, also `build.<name>`, is not an error: it is in `unknownNames`, and the other values apply.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-22: each setting has a good and a bad value` | `src/shared/global-settings.test.ts` | A table in the test has one good and one bad value for each of the 11 names of table 2. Each good value is in `settings`. Each bad value gives one error whose `setting` is this name, and `settings` has `found: false`. |
| `PRJ-23: an error has the setting and the cause` | same | `{"allow": 443}` gives `[{ setting: "allow", cause: "The value must be a list of names." }]`. `{"allow": [` gives `[{ setting: "file", cause: "The file is not a JSON object." }]`. |
| `PRJ-26: an unknown name is told` | same | `{"alow": [], "build": {"x": 1}}` gives `unknownNames` `["alow", "build.x"]`, no error, and `allow` with the eight names. |
| `IMG-7: a registry with a login is refused in the file` | same | `{"build": {"registry": "https://a:b@registry.example"}}` gives an error for `build.registry`, and its cause does not contain `a:b`. |
| `TST-4: the test configuration is a correct settings file` | same | `parseGlobalSettings(JSON.stringify(testConfiguration))` has `errors` `[]` and `unknownNames` `[]`, and `parseGlobalSettings("{}").settings` has `DEFAULT_GLOBAL_SETTINGS` as its `item`. |

**Acceptance**

```sh
bun test src/shared/global-settings.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function reads no file, and `global-settings.ts` imports only from `src/shared/`.
- [ ] An absent `baseImage` means `DEFAULT_OS_IMAGE` of the release (M1-S5-T11b).

### M1-S5-T11b Make the build settings from the global settings

- Size: small
- Depends on: M1-S5-T11
- Implements: none
- Secondary: IMG-15, IMG-18
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/controller/images/build-settings.ts`; create `src/controller/images/build-settings.test.ts`
- Gives:
  - `buildSettingsOf` in `src/controller/images/build-settings.ts`: `buildSettingsOf(settings: GlobalSettings, processor: "x86_64" | "arm64"): Outcome<BuildSettings, "file_not_readable" | "no_certificate">`
- Uses:
  - `GlobalSettings` in `src/shared/global-settings.ts`: `type GlobalSettings = { baseImage?: string; build: { network?: string; registry: string; caFile?: string }; allow: string[]; modelCatalog: string; usageBias: Record<string, unknown>; automaticMoves: boolean; releaseCheck: boolean; keptTextDays: number; defaultSkillRepos?: boolean }` (M1-S5-T11)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `readCertificateFile` in `src/controller/images/certificates.ts`: `readCertificateFile(path: string): Outcome<string[], "file_not_readable" | "no_certificate">` (M1-S3-T09)
  - `makeTestAuthority` in `src/testing/certificates.ts`: `makeTestAuthority(): Promise<TestAuthority>` (M1-S3-T06)

**Goal.** The global settings of the person go into each image build, and a bad certificate file stops the build before its start.

**Steps**
1. Export `buildSettingsOf`. `osImage` is `settings.baseImage`, else `DEFAULT_OS_IMAGE`. `registry` is `settings.build.registry`. `network` is there only if `settings.build.network` has a value. `processor` is the parameter: the caller takes it from the facts of the host.
2. With `settings.build.caFile`, `certificates` has the texts of `readCertificateFile`. A `failure` of it goes back to the caller. Without `caFile`, `certificates` is `[]`.
3. Read the certificate file at each call. Keep nothing between two calls, so that a corrected file has an effect at the next start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-15: the settings of the person go into the build` | `src/controller/images/build-settings.test.ts` | `baseImage` `r.example/ubuntu@sha256:<64 times 1>`, `build.network` `host` and `build.registry` `https://npm.example` give these three values. `DEFAULT_GLOBAL_SETTINGS` gives `DEFAULT_OS_IMAGE`, no field `network` and `certificates` `[]`. |
| `IMG-18: an absent certificate file gives a failure with its path` | same | `build.caFile` `/nonexistent/ca.pem` gives `file_not_readable`, and `message` contains the path. With a file that has the `certificate` of `makeTestAuthority`, `certificates` has one entry. |

**Acceptance**

```sh
bun test src/controller/images/build-settings.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `buildSettingsOf` is the one way from `GlobalSettings` to `BuildSettings`.

### M1-S5-T12 Watch and write the global settings file

- Size: medium
- Depends on: M1-S5-T07, M1-S5-T11
- Implements: PRJ-24, PRJ-25
- Secondary: PRJ-22
- Read: docs/specs/controller/projects.md section 5 "Global settings"
- Files: create `src/controller/settings/settings-file.ts`; create `src/controller/settings/settings-file.test.ts`
- Gives:
  - `SettingsState` in `src/controller/settings/settings-file.ts`: `type SettingsState = { settings: GlobalSettings; errors: SettingError[]; unknownNames: string[]; mayMakeWorkspace: Outcome<true, "settings_not_correct"> }`
  - `SettingsFile` in `src/controller/settings/settings-file.ts`: `interface SettingsFile { state(): SettingsState; close(): void }`
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile`
- Uses:
  - `GlobalSettings` in `src/shared/global-settings.ts`: `type GlobalSettings = { baseImage?: string; build: { network?: string; registry: string; caFile?: string }; allow: string[]; modelCatalog: string; usageBias: Record<string, unknown>; automaticMoves: boolean; releaseCheck: boolean; keptTextDays: number; defaultSkillRepos?: boolean }` (M1-S5-T11)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `SettingError` in `src/shared/global-settings.ts`: `type SettingError = { setting: string; cause: string }` (M1-S5-T11)
  - `parseGlobalSettings` in `src/shared/global-settings.ts`: `parseGlobalSettings(text: string): ParsedSettings` (M1-S5-T11)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A bad global settings file never changes the operation, and a bad file at the start refuses new workspaces.

**Steps**
1. Export `openSettingsFile`. It reads the file at once, thus `state()` has a value immediately. An absent file has the defaults and no error. A file that is not readable has one error with the setting `file` and the cause `The file is not readable.`.
2. A bad file at the start: `settings` is `DEFAULT_GLOBAL_SETTINGS`, and `mayMakeWorkspace` is `failure("settings_not_correct", ...)`. `message` is `The global settings file <path> is not correct.`, then ` <setting>: <cause>` for each error. The first correct contents make it `success(true)`.
3. A bad file after correct contents: `settings` keeps the last correct values, `mayMakeWorkspace` stays `success(true)`, and `errors` has the new errors. M2-S7 examines `mayMakeWorkspace` before it makes a workspace.
4. Watch the parent directory with `fs.watch`, because a rename ends the watch of a file. Make this directory with the mode 0700 if it is absent.
5. After an event for the name of the file, wait 100 ms (addition to the specification) with `clock.after`, then read the file. A new event starts the wait again. Call `onChange` only if the JSON text of the new state is different from the old one.
6. `close` ends the watch and the timer. After it, `onChange` is not called.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-24: a bad file during operation keeps the last values` | `src/controller/settings/settings-file.test.ts` | The file has `{"keptTextDays": 5}`, then the test writes `{"keptT`. After `onChange`, `errors` has one entry with the setting `file`, `settings.keptTextDays` is 5, and `mayMakeWorkspace` is `success`. |
| `PRJ-25: a bad file at the start refuses new workspaces` | same | With `{"allow": 443}` at the start, `mayMakeWorkspace` is `failure`, and `message` contains the path and `allow: The value must be a list of names.`. After the test writes `{}` and `onChange` came, it is `success`. |
| `PRJ-22: a change of the file is read without a restart` | same | The test writes a new file and renames it over the old one, two times, with `keptTextDays` 6 and then 7. After each one, `onChange` gets the new value. |

**Acceptance**

```sh
bun test src/controller/settings/settings-file.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests use `systemClock` and wait for `onChange` with a limit of 5000 ms, not for a fixed time.

**Out of scope.** The write of the file (M1-S5-T12b) and the connection to the controller (M1-S5-T12c).

### M1-S5-T12b Write one global setting

- Size: small
- Depends on: M1-S5-T12
- Implements: PRJ-27, PRJ-28
- Secondary: PRJ-19
- Read: docs/specs/controller/projects.md section 5 "Global settings"
- Files: change `src/controller/settings/settings-file.ts`; change `src/controller/settings/settings-file.test.ts`; create `scripts/dev/write-setting.ts`
- Gives:
  - `SettingsFile` in `src/controller/settings/settings-file.ts`: `interface SettingsFile { state(): SettingsState; set(caller: ActionCaller, setting: string, value: unknown): Promise<Outcome<true, "person_only" | "settings_not_correct" | "not_permitted" | "not_writable">>; close(): void }`
- Uses:
  - `SettingsState` in `src/controller/settings/settings-file.ts`: `type SettingsState = { settings: GlobalSettings; errors: SettingError[]; unknownNames: string[]; mayMakeWorkspace: Outcome<true, "settings_not_correct"> }` (M1-S5-T12)
  - `parseGlobalSettings` in `src/shared/global-settings.ts`: `parseGlobalSettings(text: string): ParsedSettings` (M1-S5-T11)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` (M1-S5-T12)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A change of one global setting keeps all other contents, and a stop during the write never leaves an incomplete file.

**Steps**
1. Add `set` to `SettingsFile`. It first calls `onlyPerson` with the action `change global settings`. Then it reads the file again. If the file has an error, give `failure("settings_not_correct", <the message of M1-S5-T12>)` and write nothing. All calls of `set` run one after the other.
2. Change only the one value in the parsed object, also a name such as `build.network`; make the object `build` if it is absent. The value `null` deletes the name. Check the new text (`JSON.stringify(object, null, 2)` and a line end) with `parseGlobalSettings`. An error or a new unknown name gives `failure("not_permitted", <setting>: <cause>)`.
3. To write: make a temporary file in the directory of the file that `realpath` gives, with the mode of the old file, or 0600 for a new one. Write the full text, call `fsync`, close it, and rename it over that file. After an error, delete the temporary file and give `failure("not_writable", <the text of the error>)`.
4. After a write, read the file and call `onChange` before `set` ends. The later event of the watch then finds the same state.
5. Create `scripts/dev/write-setting.ts`. It takes a path as its argument, prints `READY` and calls `set` as a person for `keptTextDays` with 1, 2, 3 and so on up to 3650, again and again without an end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-27: a write keeps all other contents` | `src/controller/settings/settings-file.test.ts` | The file has `{"alow": [1], "keptTextDays": 5, "build": {"network": "host"}}`. After `set` for `keptTextDays` with 9, the parsed file is the same object with 9. |
| `PRJ-19: an agent and a bad file change nothing` | same | `set` of an agent gives `person_only`. With `{"keptT` in the file, `set` of a person gives `settings_not_correct`. In the two cases, the bytes of the file are the same. |
| `PRJ-28: the file is complete after each stop` | same | 30 times, the test starts `write-setting.ts` for a file with the name `alow`, waits for `READY` and then for 20 to 100 ms, and ends it with `SIGKILL`. Each time, the file is a JSON object with the name `alow` and an integer for `keptTextDays`. |
| `PRJ-28: a link stays a link` | same | The path is a symbolic link to a file. After `set`, `lstat` of the path says that it is a link, and the file behind it has the new value. |

**Acceptance**

```sh
bun test src/controller/settings/settings-file.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test for the 30 stops takes less than 20 seconds. It prints the waiting time of a run that fails.
- [ ] No temporary file stays after a `set` that ended.

### M1-S5-T12c Tell the errors of the global settings file

- Size: small
- Depends on: M1-S5-T12b
- Implements: none
- Secondary: PRJ-23, PRJ-26
- Read: docs/specs/controller/projects.md section 5 "Global settings"; docs/specs/interfaces/server-interface.md table 28 row `settings-not-valid`
- Files: change `src/controller/components/start-controller.ts`; change `src/controller/diagnostics/events.ts`; create `src/controller/settings/settings-problems.ts`; create `tests/e2e/settings.test.ts`
- Gives:
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; hosts: HostService; settings: SettingsFile; stop(): Promise<void> }`
- Uses:
  - `SettingsFile` in `src/controller/settings/settings-file.ts`: `interface SettingsFile { state(): SettingsState; set(caller: ActionCaller, setting: string, value: unknown): Promise<Outcome<true, "person_only" | "settings_not_correct" | "not_permitted" | "not_writable">>; close(): void }` (M1-S5-T12b)
  - `SettingsState` in `src/controller/settings/settings-file.ts`: `type SettingsState = { settings: GlobalSettings; errors: SettingError[]; unknownNames: string[]; mayMakeWorkspace: Outcome<true, "settings_not_correct"> }` (M1-S5-T12)
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` (M1-S5-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; hosts: HostService; stop(): Promise<void> }` (M1-S2-T15b)
  - `Problems` in `src/controller/diagnostics/problems.ts`: `interface Problems { raise(key: string, error: ErrorBody): void; end(key: string): void; present(): readonly Problem[]; onChange(listener: (event: { kind: "raised" | "changed" | "ended"; problem: Problem }) => void): () => void }` (M0-S4-T08)
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }` (M0-S4-T06)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** The controller opens the global settings file at its start, and each error and each unknown name reaches the person as a problem.

**Steps**
1. In `settings-problems.ts`, export `tellSettings(problems: Problems, state: SettingsState, path: string, ids: IdSource): void`. With an error or an unknown name, it calls `problems.raise("global-settings", <error>)`. Without one, it calls `problems.end("global-settings")`.
2. The error is an `ErrorBody` with the code `settings-not-valid`, the outcome `failure`, `what` `The global settings file is not correct.`, `next` `Correct the file <path>.` and `request` `ids.randomId(32)`.
3. `cause` has `<setting>: <cause>` for each error, then `<name>: unknown name` for each unknown name, with one space between two entries.
4. In `startController`, after the store is open, call `openSettingsFile` with `controllerFiles(directories).globalSettings`. Call `tellSettings` for its state, and again in `onChange`. Put the result into the new field `settings` of `Controller`. `stop` calls `close`. A bad file does not end the start.
5. In `events.ts`, add the event `settings.not_correct` with the level `warn` and the text of `cause`, in the form of the other functions of this file. `onChange` and the start write it to `logger` when they call `problems.raise`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-23: a bad value at the start is a problem with its setting` | `tests/e2e/settings.test.ts` | The test starts the controller with a temporary `MINDHEAD_HOME` whose file has `{"allow": 443}`. The start is a `success`, and `problems.present()` has the key `global-settings` with a `cause` that contains `allow: The value must be a list of names.`. |
| `PRJ-26: an unknown name is a problem and ends after the correction` | same | With `{"alow": []}`, the `cause` is `alow: unknown name`. After the test writes `{}`, `problems.present()` has no key `global-settings` in less than 5000 ms. |

**Acceptance**

```sh
bun test tests/e2e/settings.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each test stops its controller.
- [ ] `src/controller/settings/settings-problems.ts` is the one place that raises the key `global-settings`.

### M1-S5-T13 Change the source address of a project

- Size: medium
- Depends on: M1-S5-T08, M1-S5-T10
- Implements: PRJ-53, PRJ-54, PRJ-55
- Secondary: PRJ-16
- Read: docs/specs/controller/projects.md section 4.1, the paragraph about a move to a different address
- Files: change `src/testing/project-deps.ts`; create `src/controller/projects/change-source.ts`; create `src/controller/projects/change-source.test.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`
- Gives:
  - `ProjectServiceDeps.store` in `src/controller/projects/project-service.ts`: `store: Store`
  - `ProjectServiceDeps.refresher` in `src/controller/projects/project-service.ts`: `refresher: Refresher`
  - `ProjectService.setSource` in `src/controller/projects/project-service.ts`: `setSource(caller: ActionCaller, projectId: string, source: string, signal?: AbortSignal): Promise<Outcome<StoredProject, AddRefusal | "not_found" | "record_not_readable" | "base_commit_absent">>`
- Uses:
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `exampleWorkspace` in `src/testing/record-examples.ts`: `exampleWorkspace(change?: Partial<WorkspaceRecord>): WorkspaceRecord` (M1-S4-T09)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `parseSource` in `src/controller/projects/source-address.ts`: `parseSource(text: string): Outcome<SourceAddress, "source_not_valid" | "source_has_login">` (M1-S5-T03)
  - `checkDirectory` in `src/controller/projects/source-address.ts`: `checkDirectory(clock: Clock, path: string): Promise<Outcome<true, "no_directory" | "no_repository" | GitRefusal>>` (M1-S5-T03)
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `keepBase` in `src/controller/git-flow/workspace-refs.ts`: `keepBase(clock: Clock, mirror: string, workspaceId: string, commit: string): Promise<Outcome<true, GitRefusal | "base_is_different">>` (M1-S5-T10)
  - `createRefresher` in `src/controller/git-flow/refresh.ts`: `createRefresher(deps: RefresherDeps): Refresher` (M1-S5-T09)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `checkSettings` in `src/shared/project-settings.ts`: `checkSettings(values: Record<string, unknown>, known: KnownValues): Outcome<CheckedSettings, "not_permitted">` (M1-S5-T05)
  - `testProjectDeps` in `src/testing/project-deps.ts`: `testProjectDeps(home: string, change?: Partial<ProjectServiceDeps>): Promise<ProjectServiceDeps>` (M1-S5-T04)

**Goal.** A project can move to a new address only if the repository there is the same one, and it keeps all that the controller has.

**Steps**
1. Add `store` and `refresher` to `ProjectServiceDeps`, and their values to `testProjectDeps` (`createRefresher` with a `countRunning` that gives 0). Add `setSource` to `ProjectService`, with `true` in `CHANGING_METHODS` and in the table of the test for PRJ-19. It calls `onlyPerson` with the action `change the source address`, then the function `changeSource` of `change-source.ts`.
2. `changeSource` calls `parseSource`, then `checkDirectory` for a directory. The empty text thus gives `source_not_valid`: this setting has no default.
3. Read the base commits: `baseCommit` of each record of `store.list(workspaceKind)` with this `projectId`, also the archived ones. If `store.badRecords()` has a record of the kind `workspace`, give `failure("record_not_readable", "The record of the workspace <key> is not readable.")`: its base commit is not known.
4. Copy the new address to `<mirror>.check` with `makeMirror`. This repository shares no objects with the mirror, because the check would then find each old commit. A result that is not `success` goes back to the caller, and the old source address stays.
5. Run `cat-file -e <commit>^{commit}` in `<mirror>.check` for each base commit. If some are absent, give `failure("base_commit_absent", "The new repository does not have the base commit of: <name> (<commit>), ...")`.
6. Else write the new `source` with `records.update`, then call `refresher.refresh`. Its result does not change the answer: a failure is in `refreshFailure` of the record. Delete `<mirror>.check` in all cases, in a `finally`.
7. In `set`, refuse the key `source` with `failure("not_permitted", "Source address (--source): use setSource for this value.")` before `checkSettings`. The mirror stays at its path, and nothing changes the names below `refs/mindhead/`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-53: a repository without the base commit is refused` | `src/controller/projects/change-source.test.ts` | The store has the workspace `shop` with a base commit of the origin. A different repository gives `base_commit_absent`, `message` contains `shop (<commit>)`, and `source` of the record is the old one. |
| `PRJ-53: a full copy of the origin is accepted` | same | The new address is a `git clone --mirror` of the origin with one more commit on `main`. The result is `success`, `source` is the new path, and the mirror has the new commit. |
| `PRJ-54: an address without an answer changes nothing` | same | The git server is in the mode `hang`. When `hanging()` is 1, the test calls `advance(180000)`. The result is `unknown` with `timeout`. The record and the output of `for-each-ref` of the mirror are the same as before. |
| `PRJ-55: the mirror and the saved work stay` | same | The mirror has `refs/mindhead/<workspace id>/snapshot` and the base reference of `keepBase`. After an accepted change, the two references have the same commits, the mirror has the same path, and the workspace record is the same. |
| `PRJ-16: an empty source address is refused` | same | `setSource` with the empty text gives `source_not_valid`, and `set` with `{ source: "/x" }` gives `not_permitted`. The record is the same as before. |

**Acceptance**

```sh
bun test src/controller/projects/change-source.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `16 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After each test, the directory of the mirrors has only the mirror.
- [ ] If the new origin does not have the stored main branch, `problems` shows it (M1-S5-T07).

### M1-S5-T14 Write the texts for projects and the setup command

- Size: small
- Depends on: M1-S5-T04, M1-S5-T05
- Implements: GIT-52, PRJ-51, PRJ-63
- Secondary: GIT-51
- Read: docs/specs/controller/projects.md section 4.2; docs/specs/workspaces/git-flow.md section 4.3, the last two paragraphs
- Files: create `src/shared/project-view.ts`; create `src/shared/project-view.test.ts`
- Gives:
  - `directoryLines` in `src/shared/project-view.ts`: `directoryLines(branches: readonly string[]): string[]`
  - `NetworkOffer` in `src/shared/project-view.ts`: `type NetworkOffer = { mode: "public" | "allowlist"; text: string; destinations: string[]; selected: boolean }`
  - `networkOffer` in `src/shared/project-view.ts`: `networkOffer(allowlist: readonly string[]): NetworkOffer[]`
  - `OPEN_NETWORK_TEXT` in `src/shared/project-view.ts`: `const OPEN_NETWORK_TEXT: string`
  - `publishWarning` in `src/shared/project-view.ts`: `publishWarning(setting: "ask" | "allow" | "deny"): Found<string>`
- Uses: none

**Goal.** The two clients get the same offers and warnings for a project.

**Steps**
1. Export `directoryLines`: one line for each branch, then `Each agent of this project can read all these branches, also those that you never published.`.
2. Export `networkOffer`. It gives first `public` with `selected: true`, no destinations and the text `Agents reach the internet, but not the network of the host.`. Then it gives `allowlist` with `selected: false`, the given names as `destinations` and the text `Agents reach only these names.`. The two texts are an addition to the specification.
3. The mode `open` is not in the offer. Export `OPEN_NETWORK_TEXT` for a person who selects it: `Agents then also reach the network of the host.`.
4. Export `publishWarning`. `allow` gives `Agents of this project then publish without a further approval.`. `ask` and `deny` give `ABSENT`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51 GIT-52: the lines name each branch and the agents` | `src/shared/project-view.test.ts` | `directoryLines(["main", "dev", "x"])` is these three texts and then the sentence of step 1. |
| `PRJ-51: the offer has the allowlist with its destinations` | same | `networkOffer(["a.example", "pypi.org"])` has two entries. The second one has `mode` `allowlist`, the two names and `selected` `false`. The first one has `mode` `public` and `selected` `true`. |
| `PRJ-63: the setting allow has its warning` | same | `allow` gives `found: true` with the text of step 4. `ask` and `deny` give `found: false`. |

**Acceptance**

```sh
bun test src/shared/project-view.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `project-view.ts` imports only from `src/shared/`.

**Out of scope.** The setup command (M1-S5-T14b), the data of the offers (M1-S5-T14c) and the two clients (M3-S15, M4-S12).

### M1-S5-T14b Define the setup command

- Size: small
- Depends on: M1-S5-T14
- Implements: PRJ-20, PRJ-21
- Read: docs/specs/controller/projects.md section 4.3
- Files: create `src/shared/setup-command.ts`; create `src/shared/setup-command.test.ts`
- Gives:
  - `setupCommandStart` in `src/shared/setup-command.ts`: `setupCommandStart(command: string): { argv: string[]; directory: string; terminal: string }`
  - `setupResultText` in `src/shared/setup-command.ts`: `setupResultText(exitCode: number): Found<{ person: string; agent: string }>`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The start of a workspace gets one definition of the setup command and of the texts after a failure.

**Steps**
1. Export `setupCommandStart`. It gives `argv` `["bash", "-c", command]`, `directory` `/workspace` and `terminal` `setup`. M2-S7 sends it to the supervisor. The controller never runs it.
2. Export `setupResultText`. The exit code 0 gives `ABSENT`. The texts of the steps 3 and 4 are an addition to the specification.
3. For each other exit code, `person` is `The setup command ended with exit code <n>. Its output is in the terminal "setup".`.
4. `agent` is `The setup command of this project ended with exit code <n>. The preparation of the workspace is not complete. Read the terminal "setup".`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-20: the setup command runs with bash in its own terminal` | `src/shared/setup-command.test.ts` | `runProgram` with `argv` for the command `echo $BASH_VERSION` prints a text that starts with a digit. `directory` is `/workspace`, and `terminal` is `setup`. |
| `PRJ-21: a failed setup command is told to the person and the agent` | same | The exit code 3 gives the two texts of the steps 3 and 4 with `3`. The exit code 0 gives `found: false`. |

**Acceptance**

```sh
bun test src/shared/setup-command.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only the test runs `argv`.

**Out of scope.** The run in a workspace (M2-S7).

### M1-S5-T14c Show a repository before its addition

- Size: small
- Depends on: M1-S5-T11, M1-S5-T13, M1-S5-T14b
- Implements: GIT-51
- Secondary: GIT-52, PRJ-51
- Read: docs/specs/workspaces/git-flow.md section 4.3, the last two paragraphs; docs/specs/controller/projects.md table 3
- Files: change `src/testing/project-deps.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`
- Gives:
  - `ProjectPreview` in `src/controller/projects/project-service.ts`: `type ProjectPreview = { name: string; branches: string[]; fromDirectory: boolean; allowlist: string[] }`
  - `ProjectServiceDeps.harnessDestinations` in `src/controller/projects/project-service.ts`: `harnessDestinations: () => readonly string[]`
  - `ProjectService.preview` in `src/controller/projects/project-service.ts`: `preview(source: string, signal?: AbortSignal): Promise<Outcome<ProjectPreview, AddRefusal>>`
  - `ProjectService` in `src/controller/projects/project-service.ts`: `interface ProjectService // add, knownValues, set, problems, updateImage, setSource and preview have their own member signatures`
- Uses:
  - `parseSource` in `src/controller/projects/source-address.ts`: `parseSource(text: string): Outcome<SourceAddress, "source_not_valid" | "source_has_login">` (M1-S5-T03)
  - `checkDirectory` in `src/controller/projects/source-address.ts`: `checkDirectory(clock: Clock, path: string): Promise<Outcome<true, "no_directory" | "no_repository" | GitRefusal>>` (M1-S5-T03)
  - `chooseName` in `src/controller/projects/project-name.ts`: `chooseName(input: { fromPerson?: string; source: SourceAddress }, used: readonly string[]): Outcome<string, "name_in_use" | "name_not_valid">` (M1-S5-T03)
  - `readOrigin` in `src/controller/git-flow/mirror.ts`: `readOrigin(clock: Clock, source: string, signal?: AbortSignal): Promise<Outcome<Origin, GitRefusal>>` (M1-S5-T02)
  - `AddRefusal` in `src/controller/projects/project-service.ts`: `type AddRefusal = GitRefusal | "person_only" | "source_not_valid" | "source_has_login" | "no_directory" | "no_repository" | "name_in_use" | "name_not_valid" | "no_commit" | "main_branch_needed" | "main_branch_absent" | "not_saved"` (M1-S5-T04)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `directoryLines` in `src/shared/project-view.ts`: `directoryLines(branches: readonly string[]): string[]` (M1-S5-T14)
  - `networkOffer` in `src/shared/project-view.ts`: `networkOffer(allowlist: readonly string[]): NetworkOffer[]` (M1-S5-T14)
  - `testProjectDeps` in `src/testing/project-deps.ts`: `testProjectDeps(home: string, change?: Partial<ProjectServiceDeps>): Promise<ProjectServiceDeps>` (M1-S5-T04)

**Goal.** A client can show the branches of a repository and the destinations of the allowlist before it adds the project.

**Steps**
1. Add `harnessDestinations` to `ProjectServiceDeps`. M3-S6 gives the destinations of the harness. Until then it gives `[]`, also in `testProjectDeps`.
2. Add `preview` to `ProjectService`, with `false` in `CHANGING_METHODS`. It calls `parseSource`, `checkDirectory` for a directory, `readOrigin` and `chooseName`, and writes nothing. A result that is not `success` goes back to the caller. An origin without a branch gives `no_commit` with the message of `add`.
3. `fromDirectory` is `true` for a directory. `allowlist` has the names of `harnessDestinations()`, then those of `DEFAULT_GLOBAL_SETTINGS.allow`, each name one time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51 GIT-52: a directory shows its branches before the addition` | `src/controller/projects/project-service.test.ts` | `preview` of a directory with the branches `dev`, `main` and `x` gives these names and `fromDirectory` `true`. `directoryLines` of them has four lines. `records.list()` is `[]`, and the directory of the mirrors is empty. |
| `PRJ-51: the preview has the destinations of the allowlist` | same | With `harnessDestinations` `["api.example", "pypi.org"]`, `allowlist` starts with these two names, has nine entries, and has `pypi.org` one time. `networkOffer(allowlist)[1].destinations` is the same list. |

**Acceptance**

```sh
bun test src/controller/projects/project-service.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `preview` leaves no file on the machine.

### M1-S5-T15 Show milestone M1

- Size: medium
- Depends on: M1-S5-T11b, M1-S5-T12c, M1-S5-T14c
- Implements: none
- Secondary: GIT-7, GIT-8, PRJ-4, PRJ-5
- Read: docs/specs/workspaces/git-flow.md section 4.5
- Files: change `src/controller/components/start-controller.ts`; create `src/testing/project-child.ts`; create `tests/e2e/projects.test.ts`
- Gives:
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService`
  - `Controller.refresher` in `src/controller/components/start-controller.ts`: `refresher: Refresher`
  - `src/testing/project-child.ts`: `bun src/testing/project-child.ts <source>: starts the controller of MINDHEAD_HOME, adds the project, prints ADDED <id> or REFUSED <reason>, and waits for SIGTERM`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; hosts: HostService; settings: SettingsFile; projects: ProjectService; refresher: Refresher; stop(): Promise<void> }`
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `Controller.hosts` in `src/controller/components/start-controller.ts`: `hosts: HostService` (M1-S2-T15b)
  - `openProjectRecords` in `src/controller/projects/project-records.ts`: `openProjectRecords(store: Store): ProjectRecords` (M1-S5-T03b)
  - `removeUnfinishedMirrors` in `src/controller/projects/project-service.ts`: `removeUnfinishedMirrors(directories: MindheadDirectories): Promise<void>` (M1-S5-T04)
  - `createRefresher` in `src/controller/git-flow/refresh.ts`: `createRefresher(deps: RefresherDeps): Refresher` (M1-S5-T09)
  - `createProjectService` in `src/controller/projects/project-service.ts`: `createProjectService(deps: ProjectServiceDeps): ProjectService` (M1-S5-T04)
  - `keepBase` in `src/controller/git-flow/workspace-refs.ts`: `keepBase(clock: Clock, mirror: string, workspaceId: string, commit: string): Promise<Outcome<true, GitRefusal | "base_is_different">>` (M1-S5-T10)
  - `takeCommits` in `src/controller/git-flow/workspace-refs.ts`: `takeCommits(clock: Clock, mirror: string, workspaceId: string, source: CommitSource, branch: string): Promise<Outcome<{ commit: string }, GitRefusal>>` (M1-S5-T10)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string): Promise<GitServer>` (M1-S5-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)

**Goal.** The controller has hosts, images and projects together, and no program of a repository runs on the machine of the person.

**Steps**
1. In `startController`, after the host service: call `removeUnfinishedMirrors`, then `openProjectRecords(store)`, then `createRefresher` with a `countRunning` that gives 0 until M2-S7. Start the refresher. Put it into the new field `refresher` of `Controller`.
2. Call `createProjectService`. `hostIds` gives the identifiers of the host records. `harnessDestinations` gives `[]`. `engineOf` gives the access of the stored engine for a host with the state `online` in `hosts.status(id)`, else `failure("host_not_online", "The host is not online.")`. Put the result into the new field `projects`.
3. `stop` first stops the refresher, then the host checks, then closes the store.
4. Create `project-child.ts` as its entry in `Gives` says. It prints `READY` before the addition.
5. In `projects.test.ts`, make a repository with one commit (`* filter=x` in `.gitattributes`). Then add the executable hooks `reference-transaction`, `pre-receive`, `update`, `post-update`, `post-checkout`, `pre-auto-gc` and `pre-push`, and the settings `core.fsmonitor`, `uploadpack.packObjectsHook`, `diff.external` and `filter.x.smudge`. Each program makes a file in the directory `ran`.
6. With this repository, do an addition, `refresh`, `keepBase`, `takeCommits` (the repository is the source) and `setSource` (to a `git clone --mirror` of it). Before the addition and at the end, make the SHA-256 of each file of the repository directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-7 GIT-8: no program of a repository runs on this machine` | `tests/e2e/projects.test.ts` | After the five operations, each one with `success`, the directory `ran` is empty, and the list of the SHA-256 values is the same as before. |
| `PRJ-4: a project is there after a new start of the controller` | same | `project-child.ts` prints `ADDED <id>`, and the test ends it with `SIGTERM`. After `startController` with the same `MINDHEAD_HOME`, `store.list(projectKind)` has one record with this `id` and the same `source`, `projects.problems(id)` is `success`, and the mirror has the branch `main`. |
| `PRJ-5: a controller that ends during the first copy leaves nothing` | same | The git server is in the mode `hang`. The source is its `url`. When `hanging()` is 1, the test ends `project-child.ts` with `SIGKILL`. After `startController`, `store.list(projectKind)` is `[]`, and the directory of the mirrors is empty. |

**Acceptance**

```sh
bun test tests/e2e/projects.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each test stops its controllers and removes its directories.

**Common mistakes.** `uploadpack.packObjectsHook` in the settings of a repository has no effect by itself: git takes it only from the settings of the person. The test must keep it so.

### M1-S5-T15b Add the demonstration of the projects

- Size: small
- Depends on: M1-S5-T15
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m1-s5.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService` (M1-S5-T15)
  - `Controller.refresher` in `src/controller/components/start-controller.ts`: `refresher: Refresher` (M1-S5-T15)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `directoryLines` in `src/shared/project-view.ts`: `directoryLines(branches: readonly string[]): string[]` (M1-S5-T14)
  - `refreshLines` in `src/shared/refresh-view.ts`: `refreshLines(view: { refreshedAt: number; failure?: string }, now: number): string[]` (M1-S5-T09)
  - `listBranches` in `src/controller/git-flow/mirror.ts`: `listBranches(clock: Clock, mirror: string): Promise<Outcome<{ name: string; commit: string }[], GitRefusal>>` (M1-S5-T02)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string): Promise<GitServer>` (M1-S5-T02)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** One script shows the addition of a project, its settings and the refresh.

**Steps**
1. The script starts a controller with a temporary `MINDHEAD_HOME`, makes a repository with the branches `dev`, `main` and `x`, and starts a git server for it. Step 1 calls `preview` with the path of the repository and prints `directoryLines`.
2. Step 2 adds the project from the address of the git server and prints the names of `listBranches` for its mirror. Step 3 calls `set` with `{ cpus: 2, memoryMb: "4g" }` and prints the message of the refusal. It fails if `cpus` is stored.
3. Step 4 stops the git server, calls `refresh` and prints `refreshLines` for the record in `store.list(projectKind)`. Step 5 writes `{"alow": []}` into the global settings file, waits at most 5000 ms for `unknownNames`, and prints them.
4. The script prints `STEP <n> OK: <text>` after each step and `M1-S5 DEMO PASSED` as the last line. At the first step that fails, it prints `STEP <n> FAILED: <cause>` and exits with 1. In each case it stops the controller and the server and deletes its directories.

**Tests**

(none)

**Acceptance**

```sh
bun scripts/dev/demo-m1-s5.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK`, then the last line `M1-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] Step 3 prints `Memory limit (--memory): "4g" is not permitted.`.
- [ ] Step 4 prints a line that starts with `last successful refresh: `.

### M1-S5-T15c Add the exit demonstration of milestone M1

- Size: small
- Depends on: M1-S5-T15b
- Implements: none
- Read: docs/build/roadmap.md section "M1 hosts"
- Files: create `scripts/demo/m1.ts`
- Gives: none
- Uses:
  - `enginePrograms` in `src/controller/hosts/select-engine.ts`: `enginePrograms(route: HostRoute, clock: Clock): EnginePrograms` (M1-S2-T04)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `Controller.hosts` in `src/controller/components/start-controller.ts`: `hosts: HostService` (M1-S2-T15b)
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService` (M1-S5-T15)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `checkHost` in `src/controller/hosts/host-check.ts`: `checkHost(deps: CheckDeps, hostId: string, engine: EngineAccess, status: HostStatus): Promise<HostStatus>` (M1-S2-T09)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `buildSettingsOf` in `src/controller/images/build-settings.ts`: `buildSettingsOf(settings: GlobalSettings, processor: "x86_64" | "arm64"): Outcome<BuildSettings, "file_not_readable" | "no_certificate">` (M1-S5-T11b)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One command shows the milestone with `podman` on this machine: a host, its images, a project, and a host whose engine does not answer.

**Steps**
1. The script starts a controller with a temporary `MINDHEAD_HOME`, `systemClock` and `programs: enginePrograms({ kind: "local" }, systemClock)`, and waits at most 60000 ms for the state `online` of the host `local`. Step 1 prints the engine, its version, the mode (`rootless` or `root`) and the state from `facts` of `hosts.status("local")`.
2. Step 2 calls `ensureWorkspaceImages` with `buildSettingsOf(settings.state().settings, <processor of the facts>)` and `productPrograms()`. It prints the name, the labels and the `id` of each image with `inspectObject`. Then it calls it again and prints `reused` if `built` is empty.
3. Step 3 makes a git repository with the branches `main` and `dev`, adds it with `projects.add` as a person, and prints the branches of the mirror.
4. Step 4 writes a shell script `podman` that runs `exec sleep 1000`. Call `checkHost` with the local host ID, an engine using this program and a test clock, and the current status. Give the check the same clock, host records, a no-op reconcile and zero start counts. Advance the clock by 60000 ms after 500 ms.
5. Step 4 prints `containers: not known: <cause>` from `containers` of the new status, and compares the host record in the store before and after. It fails if the record changed or if the cause is not `Time limit`.
6. The script prints `STEP <n> OK: <text>` after each step and `M1 DEMO PASSED` as the last line. At the first step that fails, it prints `STEP <n> FAILED: <cause>` and exits with 1. In each case it ends its processes and deletes its directories.

**Tests**

(none)

**Acceptance**

```sh
bun scripts/demo/m1.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 4 OK`, then the last line `M1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] `podman images --filter label=mindhead.managed=1` lists the images of step 2 after the script.
- [ ] Step 2 prints `reused`.
- [ ] The script does not change the global settings file or the store of the person.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| GIT-1 | A real start of a workspace does the refresh. | M2-S7 |
| GIT-2 | A real `running` workspace starts the interval. | M2-S11 |
| GIT-3 | A real workspace starts while the origin is stopped. | M2-S11 |
| GIT-4 | `mindhead` shows the cause and the time. | M3-S15 |
| GIT-4 | The window shows the cause and the time. | M4-S12 |
| GIT-6 | A commit with an incorrect tree from a real workspace. | M3-S9 |
| GIT-8 | The same test for a publication and for pull requests. | M3-S16 |
| GIT-9 | `takeCommits` from the repository of a real workspace. | M3-S16 |
| GIT-51 | `mindhead project add` shows the branches and asks. | M3-S15 |
| GIT-51 | The window shows the branches before the addition. | M4-S12 |
| GIT-52 | The two clients show the text of `directoryLines`. | M4-S12 |
| GIT-53 | A hook for a push in the git configuration of the person does not start at a publication. | M3-S16 |
| PRJ-6 | `mindhead project add` asks for the main branch. | M3-S15 |
| PRJ-6 | The window asks for the main branch. | M4-S12 |
| PRJ-11 | `mindhead project set` prints the setting, the value and the permitted values. | M3-S15 |
| PRJ-13 | The container of a real workspace has the limit. | M2-S11 |
| PRJ-14 | A restart of a real workspace keeps its values. | M2-S8 |
| PRJ-17 | The clients show the problems of a project. | M4-S12 |
| PRJ-18 | A real start is refused with the cause. | M2-S11 |
| PRJ-19 | Requests of a real agent, also for a secret. | M3-S8 |
| PRJ-20 | The supervisor runs the command in a workspace. | M2-S7 |
| PRJ-21 | The person gets the exit code of a real command. | M2-S7 |
| PRJ-21 | The agent gets the exit code. | M3-S3 |
| PRJ-23 | The clients show the setting and the cause. | M3-S15 |
| PRJ-24 | A workspace that starts with a bad file gets the last values. | M2-S11 |
| PRJ-25 | A request for a workspace gets the error with the path. | M2-S11 |
| PRJ-26 | The clients show the unknown name. | M3-S15 |
| PRJ-51 | `mindhead project add` offers the mode. | M3-S15 |
| PRJ-51 | The window offers the mode. | M4-S12 |
| PRJ-63 | `mindhead project set` shows the text. | M3-S15 |
| PRJ-63 | The window shows the text. | M4-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M1-S5
bun scripts/demo/m1.ts
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`; the last line of the fourth command is `M1 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m1-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 shows three branches and the text about the agents. Step 3 names the memory limit and its permitted values. Step 4 shows the cause and the time of the last successful refresh. Step 5 shows `alow`. The last line is `M1-S5 DEMO PASSED`.

## Coverage

Each requirement of the sprint, with the cards that implement it. `carried` names the sprint that shows the rest.

| Requirement | Task | Carried to |
| --- | --- | --- |
| PRJ-1 to PRJ-3 | M1-S5-T03 | none |
| PRJ-4 to PRJ-5 | M1-S5-T04 | none |
| PRJ-6 | M1-S5-T04 | M3-S15, M4-S12 |
| PRJ-7 to PRJ-8 | M1-S5-T03 | none |
| PRJ-9 | M1-S5-T05 | none |
| PRJ-10 | M1-S5-T05b | none |
| PRJ-11 | M1-S5-T05 | M3-S15 |
| PRJ-12 | M1-S5-T05 | none |
| PRJ-13 | M1-S5-T06 | M2-S11 |
| PRJ-14 | M1-S5-T06 | M2-S8 |
| PRJ-15 | M1-S5-T06 | none |
| PRJ-16 | M1-S5-T05b | none |
| PRJ-17 | M1-S5-T07 | M4-S12 |
| PRJ-18 | M1-S5-T07 | M2-S11 |
| PRJ-19 | M1-S5-T07 | M3-S8 |
| PRJ-20 | M1-S5-T14b | M2-S7 |
| PRJ-21 | M1-S5-T14b | M2-S7, M3-S3 |
| PRJ-22 | M1-S5-T11 | none |
| PRJ-23 | M1-S5-T11 | M3-S15 |
| PRJ-24 to PRJ-25 | M1-S5-T12 | M2-S11 |
| PRJ-26 | M1-S5-T11 | M3-S15 |
| PRJ-27 to PRJ-28 | M1-S5-T12b | none |
| PRJ-51 | M1-S5-T14 | M3-S15, M4-S12 |
| PRJ-52 | M1-S5-T06 | none |
| PRJ-53 to PRJ-55 | M1-S5-T13 | none |
| PRJ-56 | M1-S5-T04 | none |
| PRJ-63 | M1-S5-T14 | M3-S15, M4-S12 |
| GIT-1 | M1-S5-T09 | M2-S7 |
| GIT-2 to GIT-3 | M1-S5-T09 | M2-S11 |
| GIT-4 | M1-S5-T09 | M3-S15, M4-S12 |
| GIT-5 | M1-S5-T10 | none |
| GIT-6 | M1-S5-T02 | M3-S9 |
| GIT-7 | M1-S5-T02 | none |
| GIT-8 | M1-S5-T01 | M3-S16 |
| GIT-9 | M1-S5-T10 | M3-S16 |
| GIT-51 | M1-S5-T14c | M3-S15, M4-S12 |
| GIT-52 | M1-S5-T14 | M4-S12 |
| GIT-53 | M1-S5-T01 | M3-S16 |
