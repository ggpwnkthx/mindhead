# M1-S5 Projects, settings and mirror

Milestone: M1 hosts
Sprint: M1-S5
Depends on: M1-S4
Requirements: PRJ 1-28, 51-56, 63; GIT 1-9, 51-53
Specifications: docs/specs/controller/projects.md, docs/specs/workspaces/git-flow.md
Tasks: 15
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
grep -rn "^export" src/controller/store src/shared/records | head -40
```

Expected: exit code 0 for each command; the third one ends with `M1-S4 DEMO PASSED`; git has the version 2.43 or higher; the last command prints the schema of the project record.

## Deliveries

- D1: A project is stored only after its mirror has all branches of the origin; a failed first copy leaves no mirror, PRJ-1 to PRJ-8 and PRJ-56 (M1-S5-T02, M1-S5-T03, M1-S5-T04).
- D2: Each project setting is checked against its rule before the store gets it, PRJ-9 to PRJ-19 (M1-S5-T05, M1-S5-T06, M1-S5-T07, M1-S5-T08).
- D3: Each global setting is checked, and a person sees each error in the file, PRJ-22 to PRJ-28 (M1-S5-T11, M1-S5-T12).
- D4: No program from a repository runs on the controller machine during a mirror operation, GIT-7 to GIT-9 and GIT-53 (M1-S5-T01, M1-S5-T02, M1-S5-T10, M1-S5-T15).
- D5: The mirror gets new commits before a start and every 2 minutes, and keeps the base commits, GIT-1 to GIT-6 (M1-S5-T09, M1-S5-T10, M1-S5-T13).
- D6: The clients have the texts for the addition of a project and for its settings, GIT-51, GIT-52, PRJ-51 and PRJ-63 (M1-S5-T14).
- D7: `bun scripts/demo/m1.ts` passes (M1-S5-T15).

## Tasks

### M1-S5-T01 Run git without programs of others

- Size: medium
- Depends on: none
- Implements: GIT-8, GIT-53
- Read: docs/specs/workspaces/git-flow.md section 4.5; docs/specs/hosts/engine-results.md section 4 "The three results"
- Files: change `src/controller/transport/host-command.ts`; create `src/controller/git/run-git.ts`; create `src/controller/git/run-git.test.ts`

**Goal.** One function starts git for the controller, with an environment in which no hook starts, no question waits, and only known protocols work.

**Steps**
1. In `host-command.ts`, add `withoutEnv?: readonly string[]` to the two members of `HostRoute`. `runHostCommand` removes these names from the environment before it adds `route.env`.
2. In `run-git.ts`, export `type GitRefusal = "git_refused" | "git_absent"` and `runGit(clock: Clock, call: { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean }): Promise<HostOutcome<CommandOutput, GitRefusal>>`. It starts `git -C <directory> <args>` through `runHostCommand` with the route `local`.
3. Remove the variables that `git rev-parse --local-env-vars` lists. Write the list as a constant.
4. Set `GIT_CONFIG_COUNT` with these settings: `core.hooksPath=/dev/null`, `core.fsmonitor=false`, `fetch.fsckObjects=true`, `fetch.fsck.badTimezone=ignore`, `fetch.fsck.missingSpaceBeforeDate=ignore`, `fetch.fsck.zeroPaddedFilemode=ignore`, `fetch.recurseSubmodules=false`, `gc.autoDetach=false` and `maintenance.autoDetach=false`.
5. Set `GIT_TERMINAL_PROMPT=0`, `GIT_ALLOW_PROTOCOL=file:git:http:https:ssh`, `GIT_NO_LAZY_FETCH=1` and `GIT_SSH_COMMAND`: the value of the environment, else that of `git config core.sshCommand`, else `ssh`, each with ` -o BatchMode=yes` at its end.
6. A call with `transfer` has the time limit `null` and `idleLimitMs: GIT_TRANSFER_IDLE_LIMIT_MS`. All other calls have the time limit 60000 ms.
7. Exit code 0 is `success`. An absent program is `failure` with `git_absent`. For each other exit code, first look for `Authentication failed`, `Permission denied`, `could not read Username`, `not found`, `does not appear to be a git repository`, `fsck error`, `returned error: 4` and `not allowed`: these give `failure` with `git_refused`.
8. Then look for `Could not resolve`, `Connection refused`, `timed out`, `unable to access`, `early EOF`, `hung up` and `RPC failed`: these give `hostUnknown("no_connection_to_host", <text>)`. All other texts give `hostUnknown("error_text_not_known", <text>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-53: a hook of the person does not start` | `src/controller/git/run-git.test.ts` | `GIT_CONFIG_GLOBAL` names a file with `core.hooksPath` and a hook `reference-transaction` that writes a file. `update-ref` through `runGit` makes no file. The same command with plain git makes it. |
| `GIT-8: git gets no variable that leads to a different repository` | same | With `GIT_DIR` and `GIT_CONFIG_PARAMETERS` in the environment, `rev-parse --git-dir` gives the directory of the call. |
| `GIT-8: a protocol that starts a program is refused` | same | `ls-remote ext::sh -c id` gives `failure` with `git_refused`. |
| `ENG-1: a git command has one of three results` | same | A good repository gives `success`, an absent one gives `failure`, and a closed port of this machine gives `unknown`. |
| `GIT-8: git does not wait for an answer of a person` | same | A server on this machine that answers 401 gives a `failure` without input, in less than 5 seconds. |

**Acceptance**

```sh
bun test src/controller/git/run-git.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `run-git.ts` is the only file of `src/controller/` that starts `git`.
- [ ] The tests pass with each git configuration of the developer: `isolation.ts` sets `GIT_CONFIG_GLOBAL`, and only the first test replaces it.

**Common mistakes.** Do not set `GIT_CONFIG_GLOBAL`. The person needs their own credential program and their SSH settings for the origin.

### M1-S5-T02 Copy a repository into a mirror

- Size: medium
- Depends on: M1-S5-T01
- Implements: GIT-6, GIT-7
- Read: docs/specs/workspaces/git-flow.md sections 4.2, 4.4 and 4.5
- Files: create `src/controller/git/mirror.ts`; create `src/controller/git/mirror.test.ts`; create `src/testing/git-server.ts`; create `src/testing/git-server.test.ts`

**Goal.** The controller makes a bare copy of all branches and tags of an origin, or leaves nothing.

**Steps**
1. Export `mirrorPath(directories, projectId: string): string`: `<data directory>/mirrors/<project id>.git`. The directories come from `resolveDirectories` of `src/controller/installation/directories.ts`.
2. Export `readOrigin(clock, source: string): Promise<HostOutcome<{ branches: string[]; defaultBranch: Found<string> }, GitRefusal>>`. It runs `ls-remote --symref -- <source>` and reads the lines `ref: refs/heads/<name>` for `HEAD` and all lines with `refs/heads/`.
3. Export `makeMirror(clock, path: string, source: string, signal?: AbortSignal): Promise<HostOutcome<true, GitRefusal>>`. It works in `<path>.new`: delete an old one, run `init --bare --quiet`, fetch, and then rename it to `<path>`. After each result that is not `success`, delete `<path>.new`.
4. Export `FETCH_REFS = ["+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"]` and `fetchOrigin(clock, path, source, signal?)`. It runs `fetch --prune --no-write-fetch-head --no-recurse-submodules -- <source>` and the two names, as a call with `transfer`.
5. Export `listBranches(clock, path): Promise<HostOutcome<{ name: string; commit: string }[], GitRefusal>>` with `for-each-ref refs/heads/`.
6. Create the stand-in `startGitServer(root: string)` with `Bun.serve` on `127.0.0.1` and a free port. `GET /<name>/info/refs` gives the line `# service=git-upload-pack` in the packet form and the output of `git upload-pack --stateless-rpc --advertise-refs <directory>`. `POST /<name>/git-upload-pack` gives the body (after `gzip`) to `git upload-pack --stateless-rpc <directory>`. The header `Git-Protocol` goes into `GIT_PROTOCOL`.
7. The stand-in has `url(name)`, `requests()`, `stop()` and `setMode("normal" | "cut" | "hang" | "refuse")`. `cut` closes the connection after 1000 bytes of the answer to the `POST`. `refuse` answers 401.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-7: a mirror has no working tree` | `src/controller/git/mirror.test.ts` | The mirror of a directory with two branches and one tag has the three names. `rev-parse --is-bare-repository` is `true`, and no file of the commit is on the disk. |
| `GIT-6: an incorrect object stops the copy` | same | A tree with the name `.git`, made with `hash-object --literally`, gives a `failure`, and neither `<path>` nor `<path>.new` is there. |
| `GIT-6: a repository with the three permitted errors is usable` | same | Three commits: a bad time zone, no space before the date, and a mode `040000` with a zero at its start. The copy is a `success`, and each commit is in the mirror. |
| `GIT-7: a cut connection leaves no mirror` | same | In the mode `cut` the result is `unknown`, and the directory `mirrors` is empty. |
| `TST-9: the git server serves a real client` | `src/testing/git-server.test.ts` | Plain `git clone` from `url(name)` gives the head of the repository. In the mode `refuse`, it fails. |

**Acceptance**

```sh
bun test src/controller/git/mirror.test.ts src/testing/git-server.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command of `mirror.ts` is `checkout`, `clone`, `worktree` or `switch`.
- [ ] The settings file of the mirror has only the values that `git init` writes. The mirror has no remote.

### M1-S5-T03 Check a source address and find a name

- Size: small
- Depends on: M1-S5-T01
- Implements: PRJ-1, PRJ-2, PRJ-3, PRJ-7, PRJ-8
- Read: docs/specs/controller/projects.md sections 4.1 and 5 "Addition of a project"; docs/specs/controller/components.md section 4, the list "The project source has one of these forms"
- Files: create `src/controller/projects/source-address.ts`; create `src/controller/projects/source-address.test.ts`; create `src/controller/projects/project-name.ts`; create `src/controller/projects/project-name.test.ts`

**Goal.** The controller refuses a bad source address and a name in use before it starts a program or writes a record.

**Steps**
1. Export `type SourceAddress = { kind: "directory"; path: string } | { kind: "git"; address: string }` and `parseSource(text: string): Outcome<SourceAddress, "source_not_valid" | "source_has_login">`. It is pure.
2. A directory is an absolute path without a null character and without a line end. A git address has the scheme `http`, `https`, `ssh` or `git` and a part after `://` without white space, or the form `user@host:path` without white space.
3. Refuse a user, host or path that starts with `-`. Refuse each other text, also `file://x`, `ext::...` and a relative path.
4. An `http` or `https` address with a user name or a password gives `source_has_login`. The message has the scheme and the server name, and not the text of the address.
5. Export `checkDirectory(clock, path: string): Promise<HostOutcome<true, "no_directory" | "no_repository" | GitRefusal>>`. It examines the directory and then runs `ls-remote -- <path>`. A directory below the top of a repository is not a repository: the message then names the top directory if `rev-parse --show-toplevel` gives one.
6. In `project-name.ts`, export `nameFromSource(source: SourceAddress): string`: the last part of the path without `.git` and without control characters, in the limit of 100 characters.
7. Export `chooseName(input: { fromPerson?: string; source: SourceAddress }, used: readonly string[]): Outcome<string, "name_in_use" | "name_not_valid">`. A name of a person that is in use is refused. A name from the source address gets `-2`, `-3` and so on. Compare names exactly.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-1: a text that is not a source address is refused` | `src/controller/projects/source-address.test.ts` | `ext::sh -c id`, `-u`, `shop`, `file://x`, `./shop`, `ssh://-oProxyCommand=x/y` and an empty text give `source_not_valid`. The function has no way to start a program. |
| `PRJ-1: each permitted form is accepted` | same | `/srv/shop`, `https://git.example/shop.git`, `ssh://git@git.example/shop.git`, `git://git.example/shop` and `git@git.example:shop/shop.git`. |
| `PRJ-2: an address with a login is refused` | same | `https://a:b@git.example/x.git` and `https://token@git.example/x.git` give `source_has_login`. The message has neither `a:b` nor `token`. |
| `PRJ-3: a directory without a repository is refused` | same | An empty directory gives `no_repository`, an absent one `no_directory`, and a directory below a repository names the top directory. |
| `PRJ-7: a name of a person that is in use is refused` | `src/controller/projects/project-name.test.ts` | `shop` with `shop` in use gives `name_in_use`. |
| `PRJ-8: a name from the source address gets a number` | same | `shop` and `shop-2` in use give `shop-3`. `https://git.example/a/shop.git` gives `shop`. |

**Acceptance**

```sh
bun test src/controller/projects/source-address.test.ts src/controller/projects/project-name.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `parseSource` runs before each other step for a source address from a person.

### M1-S5-T04 Add a project

- Size: medium
- Depends on: M1-S5-T02, M1-S5-T03
- Implements: PRJ-4, PRJ-5, PRJ-6, PRJ-56
- Read: docs/specs/controller/projects.md section 4.1; docs/specs/interfaces/data-model.md table 3 row "Project"
- Files: create `src/controller/projects/project-records.ts`; create `src/controller/projects/project-service.ts`; create `src/controller/projects/project-service.test.ts`

**Goal.** A project gets its record only after its mirror is complete, and each failure tells the cause and leaves nothing.

**Steps**
1. Run `grep -rn "^export" src/controller/store src/shared/records`. In `project-records.ts`, export `type ProjectRecord` from the schema of the store and `openProjectRecords(store): ProjectRecords` with `list`, `get`, `add`, `update` and `remove`, in the form of `src/controller/hosts/host-records.ts`. It is the only file of `src/controller/projects/` that imports the store functions for projects.
2. The cards of this sprint use the names of the type `Project` in docs/specs/interfaces/server-interface.md, and also `refreshedAt?: number` and `refreshFailure?: string`. Map a different name of the schema in this file only.
3. In `project-service.ts`, export `createProjectService(deps: { records: ProjectRecords; clock: Clock; ids: IdSource; directories }): ProjectService` with `add(input: { source: string; name?: string; mainBranch?: string }, signal?: AbortSignal): Promise<HostOutcome<ProjectRecord, AddRefusal>>`.
4. Do these steps in sequence: `parseSource`; `checkDirectory` for a directory; `chooseName`; `readOrigin`; `makeMirror`; `chooseName` again, because a different request can have taken the name; then `records.add`.
5. An origin without a branch gives `failure("no_commit", ...)`. The next step in the message is: make the first commit, then add the project again.
6. Without a default branch and without `mainBranch`, give `failure("main_branch_needed", ...)` with the names of the branches, before the copy. A client then asks the person and sends the request again with `mainBranch`. A `mainBranch` that the origin does not have gives `main_branch_absent`.
7. If `records.add` fails, delete the mirror. At the start of the controller, delete each directory `mirrors/*.git.new`: a copy did not end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-4: the record comes after the mirror` | `src/controller/projects/project-service.test.ts` | The project is absent in the store while the server hangs. After the addition, the mirror has each branch of the origin, and the record has `refreshedAt`. |
| `PRJ-5: a failed first copy leaves nothing` | same | With the mode `cut`, the store has no project, the directory `mirrors` is empty, and the result has the text of git. |
| `PRJ-6: an absent default branch gives a question` | same | The origin has a detached `HEAD` and the branches `main` and `dev`. The result is `main_branch_needed` with the two names. With `mainBranch: "dev"`, the project is stored with this branch. |
| `PRJ-56: an origin without a commit is refused` | same | A new empty repository gives `no_commit`, the message asks for a first commit, and the store has no project. |
| `PRJ-7 PRJ-8: two additions at the same time get two names` | same | Two additions of repositories with the same last part give `shop` and `shop-2`. The same with a name of the person gives one `name_in_use`, and no second mirror stays. |

**Acceptance**

```sh
bun test src/controller/projects/project-service.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After each test with a failure, no file is below `mirrors`.
- [ ] A cancelled addition gives `unknown` with `cancelled` and leaves nothing.

### M1-S5-T05 Check project settings

- Size: medium
- Depends on: M1-S5-T04
- Implements: PRJ-9, PRJ-10, PRJ-11, PRJ-12, PRJ-16
- Read: docs/specs/controller/projects.md section 4.2 with table 1, section 5 "Values and their checks"
- Files: create `src/shared/project-settings.ts`; create `src/shared/project-settings.test.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`

**Goal.** One table has each project setting with its rule, its permitted values as text and its default, and one bad value refuses the full command.

**Steps**
1. Export `PROJECT_SETTINGS`, one entry for each row of table 1: `{ key, option, label, permitted: string, check(value: unknown, known: KnownValues): Outcome<unknown, "not_permitted">, default }`. Take the texts, the limits and the defaults from table 1. The source address is not in this table: M1-S5-T13 changes it.
2. Export `type KnownValues = { hosts: ReadonlySet<string>; branches: ReadonlySet<string>; harnesses: ReadonlySet<string>; modelPermitted(harness: string, model: string): boolean }`. The host, the main branch, the harness and the model use it. M3-S3 gives the harnesses, and M5-S7 the models. Until then the product permits the default harness of table 1 and each model text of 1 to 200 characters without control characters.
3. The custom image uses `^[a-z0-9][A-Za-z0-9._:/@-]{0,250}$`. A list is an array without double entries. A name of the allowlist is a server name, with an optional `*.` at its start and an optional port from 1 to 65535 at its end.
4. Numbers are numbers: refuse a text such as `4g` and `NaN`. The memory is an integer from 1024, the processes an integer from 256, the test time from 1 to 60.
5. Export `checkSettings(values: Record<string, unknown>, known: KnownValues): Outcome<Record<string, unknown>, "not_permitted">`. The value `""`, `null` and an empty list mean the default: the result has the mark `useDefault` for this key. An unknown key is refused.
6. For a refusal, the message has one entry for each bad value: the label, the option, the value in a maximum of 100 characters, and the permitted values.
7. Add `set(projectId, values)` to `ProjectService`. It calls `checkSettings` with the present hosts and branches, and writes all values in one transaction, or nothing. For `useDefault`, it removes the stored value. The main branch then becomes the default branch of the origin.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-9: each row of table 1 has a good and a bad value` | `src/shared/project-settings.test.ts` | A table with one good and one bad value for each entry of `PROJECT_SETTINGS`, with 1023 MiB, 255 processes, 61 minutes and the port 65536 as bad values. The test fails for an entry without values. |
| `PRJ-12: a custom image name has its form` | same | `-x`, `a b`, `A/b` and a name of 252 characters are refused. A name of 251 characters is accepted. |
| `PRJ-10 PRJ-11: one bad value refuses the command` | `src/controller/projects/project-service.test.ts` | `cpus` 2 with `memory` `4g` changes nothing in the store. The message has the memory limit, `4g`, and the rule with `1024`. |
| `PRJ-16: an empty value gives the default` | same | Set a memory limit, an image and a setup command, then set each one to an empty value. The record has none of the three. |
| `PRJ-9: an absent host and an absent branch are refused` | same | A host that is not in the store and a branch that is not in the mirror give `not_permitted`. |

**Acceptance**

```sh
bun test src/shared/project-settings.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each limit is in `PROJECT_SETTINGS` and at no other place.
- [ ] `src/shared/project-settings.ts` imports only from `src/shared/`.

### M1-S5-T06 Find the values of a workspace

- Size: small
- Depends on: M1-S5-T05
- Implements: PRJ-13, PRJ-14, PRJ-15, PRJ-52
- Read: docs/specs/controller/projects.md section 4.2, the text after table 1
- Files: create `src/controller/projects/workspace-values.ts`; create `src/controller/projects/workspace-values.test.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`

**Goal.** A new workspace gets its own values first, then those of the project, then the defaults, and keeps them.

**Steps**
1. Export `type WorkspaceValues = { host: string; harness: string; model: string; nested: boolean; networkMode: "open" | "public" | "allowlist"; allow: string[]; memoryMiB: Found<number>; cpus: Found<number>; pids: number }`.
2. Export the pure function `valuesForWorkspace(request: Partial<WorkspaceValues>, project: ProjectRecord): WorkspaceValues`. For each field, take the value of the request, else that of the project, else the default of `PROJECT_SETTINGS`.
3. If the request has a harness that is different from that of the project and no model, the model is `default`.
4. The network mode is `open` only if the request or the project has exactly the value `open`. A stored value that is none of the three modes throws a `Bug`: M1-S5-T07 refuses the start before this call.
5. The result is a copy with no connection to the project record. M2-S7 stores it with the workspace, and a restart reads it from there and not from the project.
6. In `ProjectService.set`: if the values contain a harness that is different from the stored one and no model, set the model to `default`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-13: the value of the workspace comes before that of the project` | `src/controller/projects/workspace-values.test.ts` | For each field: with the two values, the request has priority; with only the project value, this one; with none, the default of table 1. |
| `PRJ-14: a change of the project does not change stored values` | same | Make the values, change the host and the network mode of the project, and compare. The values are the same. |
| `PRJ-15: a new harness sets the model to its default` | `src/controller/projects/project-service.test.ts` | A project with a harness and a model gets a second harness of `KnownValues`. The model is `default`. With a model in the same command, the model is this one. |
| `PRJ-52: the mode open needs a selection` | `src/controller/projects/workspace-values.test.ts` | Without a value, the mode is `public`. No combination of absent, `public` and `allowlist` gives `open`. |

**Acceptance**

```sh
bun test src/controller/projects/workspace-values.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function has no parameter for the store.
- [ ] Each default comes from `PROJECT_SETTINGS`.

### M1-S5-T07 Refuse a bad stored setting and a change by an agent

- Size: small
- Depends on: M1-S5-T06
- Implements: PRJ-17, PRJ-18, PRJ-19
- Read: docs/specs/controller/projects.md section 4.5
- Files: create `src/controller/projects/setting-problems.ts`; create `src/controller/projects/setting-problems.test.ts`; create `src/controller/caller.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`

**Goal.** A setting that became bad stays visible and stops a start, and only a person changes settings.

**Steps**
1. Export `type SettingProblem = { key: string; label: string; value: string; cause: string }` and `findSettingProblems(project: ProjectRecord, known: KnownValues): SettingProblem[]`. It uses the function `check` of each entry of `PROJECT_SETTINGS` for each stored value. It changes no record.
2. Export `mayStartProject(project, request: Partial<WorkspaceValues>, known): Outcome<true, "setting_not_correct">`. Only a setting that the start needs refuses it: a value that the request replaces does not count, and the test command, the test time limit and the public-skill setting never count.
3. The message names each bad setting, its value, the cause and the command `mindhead project set <project> <option> <value>`.
4. In `caller.ts`, export `type Caller = { kind: "person" } | { kind: "agent"; workspaceId: string }` and `onlyPerson(caller: Caller, action: string): Outcome<true, "person_only">`. Search the tree for a type with this function first (`grep -rn "workspaceId" src/controller`) and use it if it is there.
5. Give each function of `ProjectService` that changes data a first parameter `caller`. Each one calls `onlyPerson` before each other step. M1-S5-T12 does the same for a global setting, and M3-S8 for a secret.
6. Add `problems(projectId)` to `ProjectService`. M3-S2 and M4-S3 show them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-17: a value that is no longer correct stays and is shown` | `src/controller/projects/setting-problems.test.ts` | Remove the harness from `KnownValues`. The record is the same, and one problem has the harness and its name. The same for an absent host and an absent main branch. |
| `PRJ-18: a start with a bad setting is refused` | same | `mayStartProject` gives `setting_not_correct` with the cause. With a good harness in the request, it gives `success`. A bad test command does not refuse it. |
| `PRJ-19: an agent changes no setting` | `src/controller/projects/project-service.test.ts` | Each function of the service that changes data gives `person_only` for an agent. The store and the directory `mirrors` stay the same. |

**Acceptance**

```sh
bun test src/controller/projects/setting-problems.test.ts src/controller/projects/project-service.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function replaces a bad stored value by a default.
- [ ] The list of the tested functions comes from the type of the service, so that a new function without a caller fails the type check.

### M1-S5-T08 Get the custom image of a project

- Size: small
- Depends on: M1-S5-T07
- Implements: none
- Read: docs/specs/hosts/images.md section 4.3
- Files: create `src/controller/projects/project-image.ts`; create `src/controller/projects/project-image.test.ts`; change `src/controller/projects/project-service.ts`

**Goal.** A person who sets or updates a custom image gets its digest into the project, and nothing else changes it. This is the part of IMG-14 that M1-S4 carried to this sprint.

**Steps**
1. In `ProjectService.set`, if the values contain a custom image, first call `requestCustomImage(engine, name, clock, signal)` of `src/controller/images/custom-image.ts` with the engine of the default host of the project.
2. Only its `success` writes `image`, `imageDigest` and `imageAt`, in the same transaction as the other values. Each other result refuses all values of the command, with the cause.
3. An empty value removes the three fields.
4. Add `updateImage(caller, projectId, signal?)`. It calls `requestCustomImage` again with the stored name and writes the new digest and the new time. A project without a custom image gives `failure("no_custom_image", ...)`.
5. Give the service a dependency `engineOf(hostId): Outcome<EngineAccess, "host_not_online">`. The product takes it from the host service.
6. The refresh of the mirror, the start of a workspace and the start of the controller do not call `requestCustomImage`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-14: the update request of a person changes the digest` | `src/controller/projects/project-image.test.ts` | The fake engine gives a second digest after the first one. The record has the first digest until `updateImage`, and then the second one with the new time. |
| `IMG-14: an image that is not available changes nothing` | same | `pull` is refused. `set` with an image and a memory limit writes neither, and the message has the text of the engine. |
| `IMG-13: the digest is in the project with its time` | same | After `set`, the record has `imageDigest` and `imageAt` from the `TestClock`. |

**Acceptance**

```sh
bun test src/controller/projects/project-image.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `requestCustomImage` has two call places, the two of this card.

### M1-S5-T09 Refresh the mirror

- Size: medium
- Depends on: M1-S5-T04
- Implements: GIT-1, GIT-2, GIT-3, GIT-4
- Read: docs/specs/workspaces/git-flow.md section 4.2 and table 2
- Files: create `src/controller/git/refresh.ts`; create `src/controller/git/refresh.test.ts`; create `src/shared/refresh-view.ts`; create `src/shared/refresh-view.test.ts`; change `src/controller/projects/project-service.ts`

**Goal.** The mirror gets the commits of the origin before a start and every 2 minutes, and an origin that does not answer does not stop the work.

**Steps**
1. Export `REFRESH_INTERVAL_MS = 120000 // GIT-2` and `createRefresher(deps: { clock; records: ProjectRecords; directories; countRunning(projectId: string): number }): Refresher`.
2. `refresh(projectId): Promise<HostOutcome<true, GitRefusal>>` calls `fetchOrigin` of `src/controller/git/mirror.ts`. A success writes `refreshedAt` and removes `refreshFailure`. Each other result writes the cause into `refreshFailure` and keeps `refreshedAt`.
3. For one mirror, only one fetch runs at a time. A request during a fetch waits for its end and then starts a new one, because the running one can have read the origin before the new commit. All requests that wait share the new one.
4. `baseForStart(projectId, branch): Promise<Outcome<{ commit: string; stale?: { cause: string; at: number } }, "no_base_commit">>` does a refresh and then reads the commit of the branch in the mirror. If the refresh failed and the commit is there, the result is `success` with `stale`. If the branch is absent, the result is `no_base_commit` with the cause of the refresh. M2-S7 calls it before it makes an object.
5. `start()` begins a loop for the projects. A refresh of a project with `countRunning` above 0 starts a maximum of 120000 ms after the start of the one before. A project without a running workspace gets no fetch from the loop. `stop()` ends all timers and cancels the fetches.
6. In `refresh-view.ts`, export `refreshLines(view: { refreshedAt: number; failure?: string }, now: number): string[]`: `commits of the origin: read <age> ago`, and after a failure `last refresh failed: <cause>` and `last successful refresh: <time in UTC>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-1: a start gets the new commit of the origin` | `src/controller/git/refresh.test.ts` | Add a commit to the origin, then call `baseForStart`. The commit is the new one. The same for a commit that comes during a running fetch. |
| `GIT-2: a project with a running workspace is refreshed every 2 minutes` | same | A new commit is in the mirror after `advance(120000)`. With `countRunning` 0, the git server gets no request. |
| `GIT-3: a start continues with the mirror` | same | Stop the git server. `baseForStart` gives `success` with the old commit and `stale`. For a branch that the mirror does not have, it gives `no_base_commit`. |
| `GIT-4: a failed refresh keeps the time of the last good one` | same | The record has the old `refreshedAt` and the cause. After the next good refresh, the cause is absent. |
| `GIT-4: the lines show the cause and the time` | `src/shared/refresh-view.test.ts` | A view with a failure gives three lines with the cause and the time in UTC. |

**Acceptance**

```sh
bun test src/controller/git/refresh.test.ts src/shared/refresh-view.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A slow origin of one project does not delay the refresh of a different project.
- [ ] No failed refresh deletes a branch from the mirror.

### M1-S5-T10 Keep base commits and take commits from a workspace

- Size: medium
- Depends on: M1-S5-T09
- Implements: GIT-5, GIT-9
- Read: docs/specs/workspaces/git-flow.md sections 4.4 and 4.5
- Files: create `src/controller/git/workspace-refs.ts`; create `src/controller/git/workspace-refs.test.ts`

**Goal.** The mirror keeps the base commit of each workspace for all time, and gets only checked objects from a workspace.

**Steps**
1. Export `workspaceRef(workspaceId: string, name: "base" | "head"): string`: `refs/mindhead/<workspace identifier>/<name>`. An identifier that does not match `^[a-z0-9]{6,32}$` throws a `Bug`.
2. Export `keepBase(clock, mirror: string, workspaceId, commit: string): Promise<HostOutcome<true, GitRefusal | "base_is_different">>`. It runs `update-ref <ref> <commit> <zeros>`, which works only if the reference is absent. If it is there with the same commit, the result is `success`.
3. Export `readRef(clock, mirror, ref): Promise<HostOutcome<Found<string>, GitRefusal>>` with `for-each-ref`. No output is absent.
4. Export `type CommitSource = { kind: "directory"; path: string }`. In this sprint, a directory is the stand-in for the repository of a workspace. M3-S9 adds the way through `<engine> exec -i`.
5. Export `takeCommits(clock, mirror, workspaceId, source: CommitSource, branch: string): Promise<HostOutcome<{ commit: string }, GitRefusal>>`. It runs `fetch --no-tags --no-write-fetch-head --no-recurse-submodules -- <path> +refs/heads/<branch>:<head reference>`, as a call with `transfer`. Then it reads the reference from the mirror.
6. Do not add a remote to the mirror. Do not read a settings file, an attributes file or a hook of the source.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-5: a base commit stays after the branch was replaced` | `src/controller/git/workspace-refs.test.ts` | `keepBase`, then replace the branch at the origin with `commit --amend`, refresh, `reflog expire --expire=now --all` and `gc --prune=now`. `cat-file -t` still gives `commit`. |
| `GIT-5: a base commit is not replaced` | same | A second `keepBase` with a different commit gives `base_is_different`, and the reference stays. |
| `GIT-9: only objects and references come from a workspace` | same | The source has `core.hooksPath`, a second remote, a tag and a hook. After `takeCommits`, the settings file of the mirror has the same bytes, the mirror has no new tag, and only the head reference is new. |
| `GIT-6: an incorrect object does not come from a workspace` | same | A commit whose tree has the name `.git` gives a `failure`. The mirror has neither the reference nor the object. |
| `GIT-9: a source that ends leaves the old reference` | same | The source directory goes away before the second call. The result is not `success`, and the head reference has the first commit. |

**Acceptance**

```sh
bun test src/controller/git/workspace-refs.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The refresh of M1-S5-T09 never changes a name below `refs/mindhead/`.
- [ ] The commit of the result comes from the mirror.

### M1-S5-T11 Read and check the global settings

- Size: medium
- Depends on: M1-S5-T05
- Implements: PRJ-22, PRJ-23, PRJ-26
- Read: docs/specs/controller/projects.md section 4.4 with tables 2 and 3; docs/specs/hosts/images.md section 4.4
- Files: create `src/shared/global-settings.ts`; create `src/shared/global-settings.test.ts`; change `src/testing/test-configuration.ts`; change `src/testing/helpers.test.ts`; change `src/testing/e2e-target.ts`

**Goal.** One function reads the text of the global settings file and gives the values, or each error with the name of its setting.

**Steps**
1. Export `type GlobalSettings` with each row of table 2. The JSON file has the object `build` with `network`, `registry` and `caFile`. All other settings are at the top.
2. Export `DEFAULT_GLOBAL_SETTINGS` from tables 2 and 3. The default of `baseImage` is `undefined`: the controller uses `DEFAULT_OS_IMAGE` of `src/controller/images/pins.ts`. The default of `defaultSkillRepos` is `undefined`, and M5-S8 gives its meaning.
3. Export `parseGlobalSettings(text: string): { settings: Found<GlobalSettings>; errors: { setting: string; cause: string }[]; unknownNames: string[] }`. Text that is not a JSON object gives one error with the setting `file`.
4. Rules: `baseImage` is an image name; `build.network` is text without white space that does not start with `-`; `build.registry` uses `parseRegistryAddress` of `src/shared/registry-address.ts`; `build.caFile` is an absolute path; `allow` uses the rule for the allowlist of `src/shared/project-settings.ts`; `modelCatalog` is an `http` or `https` address or `off`; `automaticMoves`, `releaseCheck` and `defaultSkillRepos` are `true` or `false`; `keptTextDays` is an integer from 0 to 3650; `usageBias` is an object, and M5-S6 gives its fields.
5. One error makes `settings` absent, because PRJ-24 needs the full last correct values. An unknown name, also one in `build` as `build.<name>`, is not an error: it is in `unknownNames`, and the other values apply.
6. Change `testConfiguration` to the names of table 2: `modelCatalog: "off"`, `defaultSkillRepos: false`, `build: { registry: "http://127.0.0.1:9" }`. Change its test in `helpers.test.ts` to read values in objects also. In `e2e-target.ts`, use `modelCatalog` and `defaultSkillRepos` from it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-22: each setting has a good and a bad value` | `src/shared/global-settings.test.ts` | A table with one good and one bad value for each name of `GlobalSettings`. A bad value gives an error with this name, and `settings` is absent. |
| `PRJ-23: an error has the setting and the cause` | same | `{"allow": 443}` gives the setting `allow` and a cause that names a list. Text that ends too early gives the setting `file`. |
| `PRJ-26: an unknown name is told` | same | `{"alow": []}` gives `alow` in `unknownNames`, and `allow` has the names of table 3. |
| `IMG-7: a registry with a login is refused in the file` | same | `https://a:b@registry.example` gives an error for `build.registry`, and the cause does not have `a:b`. |
| `TST-4: the test configuration is a correct settings file` | same | `parseGlobalSettings(JSON.stringify(testConfiguration))` has no error and no unknown name. |

**Acceptance**

```sh
bun test src/shared/global-settings.test.ts
bun test src/testing/helpers.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `0 fail`; exit code 0.

**Done when**
- [ ] The function reads no file, and imports only from `src/shared/`.
- [ ] An empty object gives exactly `DEFAULT_GLOBAL_SETTINGS`.

### M1-S5-T12 Watch and write the global settings file

- Size: medium
- Depends on: M1-S5-T07, M1-S5-T11
- Implements: PRJ-24, PRJ-25, PRJ-27, PRJ-28
- Read: docs/specs/controller/projects.md section 5 "Global settings"
- Files: create `src/controller/settings/settings-file.ts`; create `src/controller/settings/settings-file.test.ts`; create `scripts/dev/write-setting.ts`; change the start function of the controller in `src/controller/`

**Goal.** A bad file never changes the operation, and a write never leaves an incomplete file.

**Steps**
1. Export `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` with `state()`, `set(caller, setting: string, value: unknown)` and `close()`.
2. `type SettingsState = { settings: GlobalSettings; errors; unknownNames; mayMakeWorkspace: Outcome<true, "settings_not_correct"> }`. An absent file has the defaults and no error. A file that is not readable has one error with the setting `file`.
3. A bad file at the start: `settings` are the defaults, and `mayMakeWorkspace` is a `failure` with the path of the file, each setting and its cause. The controller still starts. The first correct contents make it a `success`.
4. A bad file later: keep the last correct `settings` and a `mayMakeWorkspace` that is `success`, and give the new `errors`. M2-S7 calls `mayMakeWorkspace`.
5. Watch the directory of the file with `fs.watch`, because a rename ends the watch of a file. After an event for its name, wait 100 ms with `clock.after`, then read the file and call `onChange` if the state changed.
6. `set` first calls `onlyPerson` of `src/controller/caller.ts`. It then reads the file again, refuses to write if the file has an error, changes only the one value in the parsed object, checks the new text with `parseGlobalSettings`, and writes it. All calls of `set` run one after the other.
7. To write: make a temporary file in the same directory with the mode of the old file, or `0600` for a new one, write the full text, call `fsync`, close it and rename it over the file that `realpath` gives. Delete the temporary file after an error.
8. Create `scripts/dev/write-setting.ts <path>`, which calls `set` for `keptTextDays` without an end. Connect `onChange` in the start function: write each error and each unknown name to the log and to the problems of the person.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-24: a bad file during operation keeps the last values` | `src/controller/settings/settings-file.test.ts` | Write correct contents, then incomplete JSON. The state gets an error without a restart, `settings` stays the same, and `mayMakeWorkspace` is `success`. |
| `PRJ-25: a bad file at the start refuses new workspaces` | same | `mayMakeWorkspace` is a `failure` with the path. After a correction of the file, it is `success`. |
| `PRJ-22: a change of the file is read without a restart` | same | An editor writes a new file and renames it over the old one, two times. Each time `onChange` has the new value. |
| `PRJ-27: a write keeps all other contents` | same | The file has the unknown name `alow` and two other settings. After `set`, only the one value is different. For an agent and for a file with incomplete JSON, `set` is refused and the bytes stay the same. |
| `PRJ-28: the file is complete after each stop` | same | Start `write-setting.ts` and end it with `SIGKILL` after a random time of 20 to 100 ms, 30 times. Each time the file is correct JSON with the name `alow`. |

**Acceptance**

```sh
bun test src/controller/settings/settings-file.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test for PRJ-28 takes less than 10 seconds and prints its random seed on a failure.
- [ ] A symbolic link at the path of the file is still a link after `set`.

### M1-S5-T13 Change the source address of a project

- Size: medium
- Depends on: M1-S5-T07, M1-S5-T10
- Implements: PRJ-53, PRJ-54, PRJ-55
- Read: docs/specs/controller/projects.md section 4.1, the paragraph about a move to a different address
- Files: create `src/controller/projects/change-source.ts`; create `src/controller/projects/change-source.test.ts`; change `src/controller/projects/project-service.ts`

**Goal.** A project can move to a new address only if the repository there is the same one, and it keeps all that the controller has.

**Steps**
1. Add `setSource(caller, projectId, text, signal?)` to `ProjectService`. An empty text gives `failure("source_not_valid", ...)`: this setting has no default. Then use `parseSource` and `checkDirectory` of M1-S5-T03.
2. Read the base commit of each workspace of the project from the workspace records of the store, with the archived ones. If a record is not readable, refuse the change and name the workspace.
3. Make a separate bare repository in `<data directory>/mirrors/<project id>.git.new` with `fetchOrigin` from the new address. It must not share objects with the mirror, because the check then finds each old commit.
4. Run `cat-file -e <commit>^{commit}` for each base commit in the separate repository. An absent one gives `failure("base_commit_absent", ...)` with the names of the workspaces and their commits.
5. If the new address does not answer or refuses, return this result with its cause. The old source address stays.
6. After a success, write the new source address to the record, delete the separate repository, and call `refresh` of M1-S5-T09. In all cases, delete the separate repository.
7. The mirror stays at its path. The new branches replace the old ones, and all names below `refs/mindhead/` stay. If the stored main branch is absent there, M1-S5-T07 shows it as a problem.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-53: a repository without the base commit is refused` | `src/controller/projects/change-source.test.ts` | One workspace record with a base commit. A different repository gives `base_commit_absent` with the name of the workspace, and the source address stays. |
| `PRJ-53: a full copy of the origin is accepted` | same | `git clone --mirror` of the origin at a new path is accepted, and the next refresh reads from there. |
| `PRJ-54: an address without an answer changes nothing` | same | The git server hangs and the `TestClock` moves 180000 ms. The result is `unknown` with its cause. The record and the references of the mirror stay the same. |
| `PRJ-55: the mirror and the saved work stay` | same | With a reference `refs/mindhead/<workspace id>/snapshot` in the mirror, the change keeps this reference, the base reference, the path of the mirror and the workspace record. |
| `PRJ-16: an empty source address is refused` | same | The empty text gives `source_not_valid`, and the record stays the same. |

**Acceptance**

```sh
bun test src/controller/projects/change-source.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file `*.git.new` stays after a test.
- [ ] `ProjectService.set` refuses the key `source` and names `setSource`.

### M1-S5-T14 Write the texts for projects and the setup command

- Size: medium
- Depends on: M1-S5-T04, M1-S5-T05
- Implements: GIT-51, GIT-52, PRJ-20, PRJ-21, PRJ-51, PRJ-63
- Read: docs/specs/controller/projects.md sections 4.2 and 4.3; docs/specs/workspaces/git-flow.md section 4.3, the last two paragraphs
- Files: create `src/shared/project-view.ts`; create `src/shared/project-view.test.ts`; create `src/shared/setup-command.ts`; create `src/shared/setup-command.test.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/projects/project-service.test.ts`

**Goal.** The two clients get the same offers and warnings, and the start of a workspace gets one definition of the setup command.

**Steps**
1. Add `preview(source: string)` to `ProjectService`: `Promise<HostOutcome<{ name: string; branches: string[]; fromDirectory: boolean; allowlist: string[] }, AddRefusal>>`. It uses `parseSource`, `checkDirectory` and `readOrigin`, and writes nothing. `allowlist` has the destinations of the harness, then those of table 3 without double names. M3-S6 gives the destinations of the harness; until then the list is empty.
2. In `project-view.ts`, export `directoryLines(branches: readonly string[]): string[]`: one line for each branch, then `Each agent of this project can read all these branches, also those that you never published.`
3. Export `networkOffer(allowlist: readonly string[]): { mode: "public" | "allowlist"; text: string; destinations: string[]; selected: boolean }[]`. `public` is selected. `allowlist` has the destinations. The mode `open` is not in the offer: its text is a separate constant `OPEN_NETWORK_TEXT`, which tells that an agent then reaches the network of the host.
4. Export `publishWarning(setting: "ask" | "allow" | "deny"): Found<string>`. Only `allow` has a text: `Agents of this project then publish without a further approval.`
5. In `setup-command.ts`, export `setupCommandStart(command: string): { argv: string[]; directory: string; terminal: string }` with `["bash", "-c", command]`, `/workspace` and the terminal name `setup`. M2-S7 sends it to the supervisor.
6. Export `setupResultText(exitCode: number): Found<{ person: string; agent: string }>`. Exit code 0 has no text. The two texts have the exit code. The text for the agent says that the preparation of the workspace is not complete and names the terminal `setup`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51 GIT-52: a directory shows its branches before the addition` | `src/controller/projects/project-service.test.ts` | `preview` of a directory with three branches gives three names and `fromDirectory` `true`. The store has no project and `mirrors` is empty. |
| `GIT-51 GIT-52: the lines name each branch and the agents` | `src/shared/project-view.test.ts` | Three names give four lines, and the last one tells that each agent can read them. |
| `PRJ-51: the offer has the allowlist with its destinations` | same | `networkOffer` has `allowlist` with the names of table 3 and those of the harness. `public` is the selected one, and `open` is absent. |
| `PRJ-63: the setting allow has its warning` | same | `allow` gives the text. `ask` and `deny` give none. |
| `PRJ-20: the setup command runs with bash in its own terminal` | `src/shared/setup-command.test.ts` | Run the `argv` for `pwd; echo $BASH_VERSION` in a temporary directory: the output has a version. `directory` is `/workspace`, and `terminal` is `setup`. |
| `PRJ-21: a failed setup command is told to the person and the agent` | same | Exit code 3 gives two texts with `3`. Exit code 0 gives none. |

**Acceptance**

```sh
bun test src/controller/projects/project-service.test.ts src/shared/project-view.test.ts src/shared/setup-command.test.ts
bun run check
```

Expected: `16 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller never runs a setup command: only the test runs `argv`.
- [ ] The files in `src/shared/` import only from `src/shared/`.

**Out of scope.** The run in a workspace (M2-S7) and the two clients (M3-S2, M4-S3).

### M1-S5-T15 Show milestone M1

- Size: medium
- Depends on: M1-S5-T08, M1-S5-T12, M1-S5-T13, M1-S5-T14
- Implements: none
- Read: docs/build/roadmap.md section "M1 hosts"; docs/build/conventions.md section 8
- Files: create `tests/e2e/projects.test.ts`; create `scripts/dev/demo-m1-s5.ts`; create `scripts/demo/m1.ts`; change the start function of the controller in `src/controller/`

**Goal.** The controller has hosts, images and projects together, and one command shows the milestone.

**Steps**
1. In the start function: open the project records, delete old `*.git.new`, create the refresher and the project service, start the refresher, and stop it when the controller ends. `countRunning` gives 0 until M2-S7.
2. In `projects.test.ts`, make a repository with a hook for each hook name of git, a filter in `.gitattributes`, `core.fsmonitor`, `uploadpack.packObjectsHook` and `diff.external`. Each one writes a file into one directory. Do an addition, a refresh, `keepBase`, `takeCommits` and `setSource` with it.
3. Create `scripts/dev/demo-m1-s5.ts`. Step 1 prints the lines of a directory with three branches. Step 2 adds the project and prints the branches of the mirror. Step 3 sets a processor limit and a bad memory limit, and prints the refusal. Step 4 stops the origin, refreshes and prints `refreshLines`. Step 5 writes `alow` into the global settings file and prints the unknown name.
4. Create `scripts/demo/m1.ts` with the four steps of the exit demonstration in `roadmap.md`. It needs `podman` and takes a temporary `MINDHEAD_HOME`.
5. Step 1 uses the host service and prints the engine kind, the version, the mode and the state. Step 2 uses `ensureWorkspaceImages` two times and prints names, labels, digests and `reused`. Step 3 makes a git repository with two branches and adds it.
6. Step 4 calls `checkHost` with an engine program that never answers and a `TestClock` that the script moves. It prints `not known: time limit` and compares the host record before and after.
7. Each script prints `STEP <n> OK: <text>` after each step and its last line, `M1-S5 DEMO PASSED` or `M1 DEMO PASSED`. It exits with 1 at the first step that fails, and removes its processes and directories in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-7 GIT-8: no program of a repository runs on this machine` | `tests/e2e/projects.test.ts` | After the five operations, the directory for the files of the programs is empty, and the origin directory has the same checksum as before. |
| `PRJ-4: a project is there after a new start of the controller` | same | Add a project, end the controller process, start it again. The project has the same name, source address and mirror. |
| `PRJ-5: a controller that ends during the first copy leaves nothing` | same | End the controller process with `SIGKILL` while the git server hangs. After a new start, the store has no project and `mirrors` is empty. |

**Acceptance**

```sh
bun test tests/e2e/projects.test.ts
bun scripts/dev/demo-m1-s5.ts
bun scripts/demo/m1.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `M1-S5 DEMO PASSED` and `M1 DEMO PASSED` as the last lines of the two scripts; exit code 0.

**Done when**
- [ ] `podman images --filter label=mindhead.managed=1` lists the images after `m1.ts`.
- [ ] A second run of the two scripts also passes.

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
| PRJ-6 | M1-S5-T04 | M3-S2, M4-S3 |
| PRJ-7 to PRJ-8 | M1-S5-T03 | none |
| PRJ-9 to PRJ-10 | M1-S5-T05 | none |
| PRJ-11 | M1-S5-T05 | M3-S2 |
| PRJ-12 | M1-S5-T05 | none |
| PRJ-13 | M1-S5-T06 | M2-S7 |
| PRJ-14 | M1-S5-T06 | M2-S8 |
| PRJ-15 | M1-S5-T06 | none |
| PRJ-16 | M1-S5-T05 | none |
| PRJ-17 | M1-S5-T07 | M4-S3 |
| PRJ-18 | M1-S5-T07 | M2-S7 |
| PRJ-19 | M1-S5-T07 | M3-S8 |
| PRJ-20 | M1-S5-T14 | M2-S7 |
| PRJ-21 | M1-S5-T14 | M2-S7, M3-S3 |
| PRJ-22 | M1-S5-T11 | none |
| PRJ-23 | M1-S5-T11 | M3-S2 |
| PRJ-24 to PRJ-25 | M1-S5-T12 | M2-S7 |
| PRJ-26 | M1-S5-T11 | M3-S2 |
| PRJ-27 to PRJ-28 | M1-S5-T12 | none |
| PRJ-51 | M1-S5-T14 | M3-S2, M4-S3 |
| PRJ-52 | M1-S5-T06 | none |
| PRJ-53 to PRJ-55 | M1-S5-T13 | none |
| PRJ-56 | M1-S5-T04 | none |
| PRJ-63 | M1-S5-T14 | M3-S2, M4-S3 |
| GIT-1 to GIT-3 | M1-S5-T09 | M2-S7 |
| GIT-4 | M1-S5-T09 | M3-S2, M4-S3 |
| GIT-5 | M1-S5-T10 | none |
| GIT-6 | M1-S5-T02 | M3-S9 |
| GIT-7 | M1-S5-T02 | none |
| GIT-8 | M1-S5-T01 | M3-S9 |
| GIT-9 | M1-S5-T10 | M3-S9 |
| GIT-51 | M1-S5-T14 | M3-S2, M4-S3 |
| GIT-52 | M1-S5-T14 | M4-S3 |
| GIT-53 | M1-S5-T01 | M3-S9 |
