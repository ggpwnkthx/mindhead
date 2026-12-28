# M3-S7 Logins

Milestone: M3 agent
Sprint: M3-S7
Depends on: M3-S6
Requirements: LGN 1-5, 8-28, 40, 42-46; HST 39-40, 54-55; LNK 30
Specifications: docs/specs/agents/logins.md, docs/specs/hosts/hosts.md, docs/specs/interfaces/link-messages.md
Tasks: 13
New dependencies: none

## Goal

The controller keeps the original logins and keys in private files and gives each workspace only the copy that it needs, without the renewal secret.
A person signs in in a room, imports a sign-in from a workspace, or stores a key.
A host has a login policy, and the policy decides which credentials go there.

## Prerequisites

M3-S6 is done. T01 reads the package of Claude Code from the public package registry through commands of the executor, not through a test.

```sh
bun run check
bun run test:e2e
python3 -c 'import json;print(json.load(open("src/controller/harnesses/claude-facts.json"))["version"])'
```

Expected: exit code 0; exit code 0; one exact version number.

## Deliveries

- D1: The original credentials stay on the machine of the person in two files with the mode `0600` (M3-S7-T02, M3-S7-T04).
- D2: A workspace gets a credential copy without the refresh token (M3-S7-T05, M3-S7-T06, M3-S7-T10).
- D3: The transfer to a workspace goes through the link, replaces complete files, and removes what is no longer selected (M3-S7-T03, M3-S7-T07, M3-S7-T08, M3-S7-T09).
- D4: A host has a login policy, a new remote host has the policy off, and a change to off stops the harness processes with account tokens (M3-S7-T11, M3-S7-T12).
- D5: The stand-in `account-server` gives the sign-in in the tests (M3-S7-T04).

## Tasks

### M3-S7-T01 Read the account facts of Claude Code

- Size: small
- Depends on: none
- Implements: none
- Read: docs/specs/agents/logins.md section 4 "Account sign-in and keys"
- Files: change `src/controller/harnesses/claude-facts.json`; change `src/controller/harnesses/claude-facts.ts`; change `scripts/dev/read-claude-facts.sh`; create `src/controller/harnesses/claude-facts.test.ts`

**Goal.** The one facts file of Claude Code also has the values for sign-in, the credential file and the renewal, each with its source.

**Steps**
1. Add an object `account` to `claude-facts.json`, with the form `{ "value": ..., "source": "help" | "run" | "documentation" }` for each value. Use the version that the file names, and change no other value.
2. Write these known values: `signInCommand` `["claude", "auth", "login"]`; `statusCommand` `["claude", "auth", "status"]`; `longTokenCommand` `["claude", "setup-token"]`; `file` `.claude/.credentials.json` with the mode `0600`; `variable` `CLAUDE_CODE_OAUTH_TOKEN`; `needsRefreshInWorkspace` `false`.
3. Write these known values for the renewal: `renewCommand` `["claude", "auth", "login"]` with the variables `CLAUDE_CODE_OAUTH_REFRESH_TOKEN` and `CLAUDE_CODE_OAUTH_SCOPES`. The documentation of Claude Code says that this exchanges the refresh token without a browser and that a refresh token operates one time.
4. Find the names in the credential file. In the container of `scripts/dev/read-claude-facts.sh`, search the installed program with `grep -a -o` for `claudeAiOauth` with the 300 characters after it. Write `fields`: the object name, and the names for the access token, the refresh token, the expiration time and the scopes. The candidates are `claudeAiOauth`, `accessToken`, `refreshToken`, `expiresAt` and `scopes`.
5. Show that the names are correct: write a file with random values and an expiration time one hour ahead into an empty home directory, and run `claude auth status`. It must print that a person is signed in. Write the unit of the expiration time (milliseconds).
6. Read which field gives the account identity from the JSON of `claude auth status` or from the first settings file. If it is not there without a real account, write a question, and set `identity` to `null`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the account facts are complete` | `src/controller/harnesses/claude-facts.test.ts` | The schema accepts the file; each name of steps 2 to 5 has a value and a source; `identity` is a text or `null`. |

**Acceptance**

```sh
bun test src/controller/harnesses/claude-facts.test.ts
grep -c '"source"' src/controller/harnesses/claude-facts.json
bun run check
```

Expected: the test of the table passes, with `0 fail`; a count that is larger than in the commit before; exit code 0.

**Done when**
- [ ] The file has no token, no address of an account and no value of a real sign-in.
- [ ] Each name that step 4 could not find is a question in `docs/build/questions.md`.

**Common mistakes.** Do not sign in with a real account. The random values are sufficient for the form of the file.

### M3-S7-T02 Keep logins and keys in private files

- Size: medium
- Depends on: M3-S7-T01
- Implements: LGN-1, LGN-2
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person" table 9; docs/build/conventions.md section 5.2
- Files: create `src/controller/logins/credential-files.ts`; change `src/shared/records/login.ts`; create `src/controller/logins/credential-files.test.ts`

**Goal.** One module reads and writes the login file and the key file, and no other code opens them.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `resolveDirectories` and `pathInside` (M0-S1, `src/controller/installation/directories.ts`); the file modules of the controller files (M0-S3, `src/controller/`).
2. The login file is `logins.json` and the key file is `keys.json`, both in the configuration directory. If M0-S3 gave them other names, keep those names.
3. Export `readLoginValues(): Promise<Outcome<Map<string, LoginValues>, "unreadable">>` with `LoginValues = { files: Map<string, Secret>; accessToken?: Secret; refreshToken?: Secret }`, and `readKeys(): Promise<Outcome<Map<string, Secret>, "unreadable">>`.
4. An absent file is `success` with an empty map. A file with incorrect JSON, with a wrong form or without read permission is `failure("unreadable", ...)` and never an empty map.
5. Export `writeLoginValues` and `writeKeys`. Each one writes a temporary file in the same directory with the mode `0600`, calls `fsync`, and renames it. If the present file is unreadable, it refuses with `failure("unreadable", ...)` and changes nothing.
6. Put changes in sequence, so that two changes at the same time lose nothing.
7. The login record in the store has the name, the provider, the projects, the harnesses, the expiration time, the credential revision and a reference. It has no private value. The credential revision is the SHA-256 of the values with a random salt of the installation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-1 LGN-2: logins and keys are in two files with the mode 0600` | `src/controller/logins/credential-files.test.ts` | Save an account login and a key. The configuration directory has two files with the mode `0600`, each with only its own value, also if a file with the mode `0644` was there before. |
| `LGN-1: an unreadable login file is not an empty file` | same | With incomplete JSON, a read gives `failure` `unreadable`, a write gives the same, and the bytes of the file stay the same. |
| `LGN-1: the store has no private value` | same | After a save, the store file and the log files do not contain the access token or the refresh token. |
| `LGN-2: two changes at the same time are both kept` | same | Two calls of `writeKeys` through the change function leave both keys in the file. |

**Acceptance**

```sh
bun test src/controller/logins/credential-files.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] Each private value has the type `Secret` outside this module.
- [ ] No other file below `src/` contains the names of the two files.

**Out of scope.** The limits and the secret ranges of project secrets (M3-S8).

### M3-S7-T03 Send a key to the harness through the link

- Size: medium
- Depends on: M3-S7-T02
- Implements: LGN-22, LGN-23
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/harness-environment.ts`; create `src/server/calls/login.ts`; change `src/controller/harnesses/start-agent.ts`; create `tests/e2e/login-keys.test.ts`; create `src/controller/logins/harness-environment.test.ts`

**Goal.** A stored key reaches the process of the harness through the workspace link, and the engine never sees it.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the agent start with `term.open` (M3-S3, `src/controller/harnesses/`); the container configuration (M2-S1, `src/controller/containers/`); the call table (M3-S1, `src/server/calls/`).
2. Add the call `login.token` with `provider` and `token` to `src/server/calls/login.ts`. For a provider that uses keys, it stores the value with `writeKeys` and returns the login without its value.
3. Export `buildHarnessEnvironment(definition, project, host): Promise<Outcome<Record<string, Secret>, "unreadable">>`. In this card it returns each stored key whose name is in the element `secrets` of the definition.
4. In the agent start, call it before `term.open` and put the values into the parameter for the environment. This is the only place that calls `reveal()` for them.
5. If it gives `failure`, refuse the start with the cause. Do not start the harness without the key.
6. Do not write a key into the configuration of a container, a label, a build argument, the stored settings of the workspace or a log line. The log of the link shows the names of the variables only.
7. Give the definition `scripted` the name `SCRIPTED_KEY` in its element `secrets`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-22: a key goes to the harness process through the link` | `tests/e2e/login-keys.test.ts` | Store a random value for `SCRIPTED_KEY`. Start a workspace with the prompt `$ printenv SCRIPTED_KEY`. The terminal shows the value. |
| `LGN-23: the container configuration has no key` | same | `podman inspect` of each container of the workspace does not contain the value, and its environment does not contain the name. |
| `LGN-22: an unreadable key file refuses the start` | `src/controller/logins/harness-environment.test.ts` | With a damaged key file, the result is `failure` `unreadable`, and the fake link gets no `term.open`. |
| `LGN-23: the log shows no key` | same | After a start with a debug log level, no log file contains the value. |

**Acceptance**

```sh
bun test src/controller/logins/harness-environment.test.ts
bun test tests/e2e/login-keys.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] `reveal()` is in `harness-environment.ts` or `start-agent.ts` only for this path.
- [ ] An absent key is an absent variable and not an empty one.

### M3-S7-T04 Sign in to an account in a room

- Size: medium
- Depends on: M3-S7-T03
- Implements: LGN-3
- Read: docs/specs/agents/logins.md section 4; docs/specs/interfaces/server-interface.md section 4 table row `Room` and the calls `login.open` to `login.close`
- Files: create `src/testing/account-server.ts`; create `src/controller/logins/room.ts`; create `src/controller/logins/sign-in.ts`; change `src/server/calls/login.ts`; create `tests/e2e/login-room.test.ts`; create `src/controller/logins/sign-in.test.ts`

**Goal.** A person signs in in a temporary container, and the controller keeps the account under the identifier of its provider.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `startTestContainer` (M3-S6, `src/controller/harnesses/test-container.ts`) as the example for a temporary container; the gate for a network (M2-S3, `src/controller/network-access/`); the terminal of the link (M2-S5).
2. `account-server` is a server on `127.0.0.1`: `POST /token` with `code` or `refresh_token` gives `access_token`, `refresh_token`, `expires_in` and `account`. It has the modes `ok`, `refuse`, `hang`, `other-account` and `earlier-expiry`, makes random tokens, and refuses a refresh token that was used one time.
3. The definition `scripted` gets the elements `accounts` (one provider `scripted`, with the file `.scripted/account.json`, the variable `SCRIPTED_TOKEN` and `needsRefresh: false`) and `signIn` (a shell command that asks for a code, calls `POST /token` with `curl` and writes the file).
4. Export `openRoom(host, definition, purpose: "sign-in" | "renewal"): Promise<Outcome<Room, string>>`. The room has the security options of a main container, `tmpfs` at `/home/agent` and `/workspace`, no volume, a network with a gate for the destinations of the definition, and the labels of table 11 of Data model for a room.
5. Add the calls `login.open`, `login.send`, `login.found`, `login.save` and `login.close` with the parameters of table 10 of Server interface. `login.found` gives paths and sizes, never contents.
6. `login.save` reads the credential files of the definition from the room, checks their form, writes the values with `writeLoginValues`, and stores the record under the provider identifier (LGN-3). Then it removes the room.
7. Remove a room after `login.close`, after `login.save`, after 30 minutes without input, and at the start of the controller. Remove only a room whose label and stored identifier are known.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-3: a sign-in is stored under its provider` | `tests/e2e/login-room.test.ts` | Open a room for `scripted`, send a code, save. The login has the provider identifier `scripted`, its account name and its expiration time. No container of the room stays. |
| `LGN-3: a refused sign-in stores nothing` | same | In the mode `refuse`, `login.save` gives `failure`, and the login file is unchanged. |
| `LGN-3: the answers of the calls have no contents` | `src/controller/logins/sign-in.test.ts` | `login.found` and `login.save` contain neither the access token nor the refresh token. |

**Acceptance**

```sh
bun test src/controller/logins/sign-in.test.ts
bun test tests/e2e/login-room.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] `openRoom` has no parameter for a directory of the machine of the person.
- [ ] The room of a sign-in has no key and no other login in it.

**Out of scope.** The renewal in a room (M3-S8). The sign-in page in the window (M4-S3).

### M3-S7-T05 Select the credentials for a harness

- Size: medium
- Depends on: M3-S7-T04
- Implements: LGN-10, LGN-11, LGN-12, LGN-14, LGN-15, LGN-44
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/select-credentials.ts`; change `src/controller/harnesses/claude-definition.ts`; change `src/controller/logins/harness-environment.ts`; create `src/controller/logins/select-credentials.test.ts`

**Goal.** One pure function decides which logins and keys a harness gets, and its answer tells why a login is absent.

**Steps**
1. Export `selectCredentials(input: SelectionInput): CredentialSelection`. The input has the definition, the logins with their `gitOnly` mark, the names of the keys, the login policy and the known models of an account. The result has `environment: { name, from }[]`, `files: { path, loginId }[]` and `leftOut: { loginId, cause }[]`.
2. An account with `needsRefresh: true` is never selected. The cause is `needs_refresh_token`, and only a key can serve this harness (LGN-44).
3. If an account has a key variable that is configured, select the key and not the account (LGN-11). For Copilot CLI the variable is `COPILOT_GITHUB_TOKEN`.
4. A login with `gitOnly` is never a model login (LGN-15). If the account of GitHub reports that it has no models, do not select it for another harness (LGN-12). If this answer is not known, do not select it and give the cause `models_not_known`.
5. For the account of GitHub, give the full token (LGN-14): no part, no change.
6. In `claudeDefinition`, add `accounts` with the provider `claude`, the variable `claudeFacts.account.variable` and `needsRefresh: false`, and `signIn` from `claudeFacts.account.signInCommand`. The access token goes into `CLAUDE_CODE_OAUTH_TOKEN` (LGN-10).
7. Use the function in `buildHarnessEnvironment` in the place of the selection by name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-10: Claude Code gets the account token in its variable` | `src/controller/logins/select-credentials.test.ts` | With `claudeDefinition` and a stored account, `CLAUDE_CODE_OAUTH_TOKEN` has the access token, and no file is selected. |
| `LGN-11 LGN-14: the key comes before the account of GitHub` | same | A test definition `copilot` with the two sources gets the key. Without the key, it gets the full token of the account. |
| `LGN-12: an account without models serves no other harness` | same | With the answer "no models", a second test definition that accepts GitHub gets no login. With an unknown answer it also gets none, with the cause `models_not_known`. |
| `LGN-15: a login for Git only is no model login` | same | With the mark, no definition gets the login in its environment. |
| `LGN-44: a harness that needs the refresh token gets only a key` | same | A test definition with `needsRefresh: true` gets the key. Without a key, the result has no credential and the cause `needs_refresh_token`. |

**Acceptance**

```sh
bun test src/controller/logins/select-credentials.test.ts
bun run check
```

Expected: the 5 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The function reads no file and no network.
- [ ] The test definitions are in the test file. The built-in list has only `claude`, `scripted` and the shell.

**Common mistakes.** Do not write built-in definitions for other harnesses. They are outside the first complete case.

### M3-S7-T06 Convert an account to a copy without the refresh token

- Size: small
- Depends on: M3-S7-T05
- Implements: LGN-8, LGN-9, LGN-43
- Read: docs/specs/agents/logins.md section 4 "Account sign-in and keys"
- Files: create `src/controller/logins/workspace-copy.ts`; create `src/controller/logins/workspace-copy.test.ts`

**Goal.** Each credential file for a workspace comes from one function that cannot give a refresh token.

**Steps**
1. Export `makeWorkspaceCopy(definition, values: LoginValues): Outcome<LoginCopy, "bad_file">` with `LoginCopy = { path: string; entry?: string; content: Secret; revision: string }[]`.
2. The element `accounts` can have a file route: `path`, an optional `entry` (the key of one entry in a JSON object) and `fields` (the names for the access token, the refresh token, the expiration time and the account).
3. Write the access token in its field (LGN-8). Write an empty text in the field of the refresh token (LGN-9). Write only the fields that the definition names: a field of the original file that the definition does not name is absent.
4. After the conversion, search each copy and each environment value for the refresh token. If one contains it, throw a `Bug`: the start then fails and nothing is sent.
5. A login with a refresh token that is empty or absent is correct: a long token has none.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-8 LGN-9: a converted login has the access token and an empty refresh field` | `src/controller/logins/workspace-copy.test.ts` | Three test definitions with different paths, entries and field names stand for OpenCode, Pi and Crush. Each copy has the original access token and an empty refresh field. |
| `LGN-43: no copy of any definition has the refresh token` | same | For each built-in definition and each test definition, with a random refresh token, no file, no environment value and no text of a `login.put` message contains it. |
| `LGN-43: an unknown field with a secret is not copied` | same | An original file with one more field that repeats the refresh token gives a copy without this field. |

**Acceptance**

```sh
bun test src/controller/logins/workspace-copy.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `makeWorkspaceCopy` is the only function that makes the content of a login file for a workspace.

**Out of scope.** The literal paths and field names of the three harnesses: they need definitions that are outside the first complete case.

### M3-S7-T07 Install login copies in the workspace

- Size: medium
- Depends on: M3-S7-T06
- Implements: LGN-24, LGN-25, LGN-26, LGN-27
- Read: docs/specs/interfaces/link-messages.md section 4 "Logins and skills" and "The five repeat classes"
- Files: create `src/supervisor/logins/login-put.ts`; create `src/supervisor/logins/copy-record.ts`; create `src/shared/messages/login-put.ts`; create `src/supervisor/logins/login-put.test.ts`

**Goal.** The supervisor makes the login files of the workspace equal to the list of the controller, and changes nothing else.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the table of link methods with the operation identifier (M2-S5 and M2-S6, `src/supervisor/`).
2. Add the method `login.put` with `{ controller, copies: { path, entry?, content, mode, revision }[] }`. The list is complete: a copy that is not in it must go away. The time limit is 30 seconds for a workspace and 60 seconds for a room.
3. Keep the record in the home volume at `.mindhead/login-copies.json`: controller, path, entry, revision and the SHA-256 of what the supervisor wrote.
4. Refuse a path that leads out of `/home/agent`, also through a link, before the first write. If the scope or the form of a credential is not known, refuse the request (LNK-30).
5. For a complete file: write a temporary file in the same directory with the mode `0600`, call `fsync`, and rename it (LGN-24).
6. For an entry: read the present JSON object, replace only this entry, and write it with the same rename (LGN-25). If the present file is not a JSON object, change nothing and give `failure("bad_target", path)`.
7. If the record has the same revision and the data on the disk still has the recorded hash, do no write (LGN-26). If the data is different, write it again.
8. Remove a copy that this controller installed and that is not in the new list: the file, or only the entry (LGN-27). Do not remove a file that the record does not name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-24: a login file appears complete and private` | `src/supervisor/logins/login-put.test.ts` | Watch the directory during a transfer. Only a temporary file and a rename are visible, each with the mode `0600`, and a reader never sees a part of the contents. |
| `LGN-25: other entries in the file stay` | same | A JSON file with an unrelated entry keeps it after a transfer and after the removal of the login. |
| `LGN-26: the same revision causes no write` | same | A repeat of the transfer leaves the inode and the time of the file the same. After a change of the data by the agent, the repeat writes it again. |
| `LGN-27: an omitted login is removed` | same | A second list without the login removes its file, and a file of the agent in the same directory stays. |

**Acceptance**

```sh
bun test src/supervisor/logins/login-put.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor logs paths and revisions, never contents.
- [ ] A target file that is not readable is a `failure`, not an empty object.

### M3-S7-T08 Send the login list before the harness and after a change

- Size: medium
- Depends on: M3-S7-T07
- Implements: LGN-13, LGN-16, LGN-20, LGN-21
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/send-logins.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/server/calls/login.ts`; create `tests/e2e/login-transfer.test.ts`; create `src/controller/logins/send-logins.test.ts`

**Goal.** Each workspace has the present login list before its harness starts and after each change of a login.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the list of the running workspaces with their links (M2-S7 and M2-S8, `src/controller/lifecycle/`).
2. Export `sendLogins(workspaceId): Promise<Outcome<true, string>>`. It calls `selectCredentials`, `makeWorkspaceCopy` and `login.put`, and stores a credential copy record (host, revision, time) for each copy.
3. In the agent start, call it before `term.open` (LGN-20). A `failure` or `unknown` does not stop the start. It gives a problem in the workspace status with the cause and the next step.
4. Add the calls `login.put` (credential files for a project), `login.update` (name, `projects`, `without`, `gitOnly`) and `login.out`. After each one, call `sendLogins` for each `running` workspace (LGN-21).
5. If a link is down, mark the workspace. Send the list again when the link is open. Do not read the last sent list as the present list.
6. A project login goes only to workspaces of the projects in its list. An empty list means no project (LGN-13).
7. For a shared Git login, make the file `.git-credentials` with one line `https://<user>:<token>@<git host>` in percent encoding, and set `credential.helper` to `store` in the global git configuration of the agent (LGN-16). Send it as an entry of the login list, so that LGN-27 removes it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-13 LGN-16: only the selected project gets the Git credential file` | `tests/e2e/login-transfer.test.ts` | Share a Git login with one of two projects and start a workspace in each. Only the first has the file, with the user name and the full token. |
| `LGN-20: the login list goes before the terminal of the harness` | same | The recorded link requests of a start have `login.put` before the `term.open` of the harness. |
| `LGN-21: a change goes to each running workspace` | same | Start two workspaces, then change a login. Each link gets a `login.put` with the new list, and each home directory has the new file. |
| `LGN-21: a change during a lost link is sent later` | `src/controller/logins/send-logins.test.ts` | With the first link closed, the other workspace gets the change. After the link opens, the first one gets it also. |

**Acceptance**

```sh
bun test src/controller/logins/send-logins.test.ts
bun test tests/e2e/login-transfer.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 3 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] `sendLogins` always sends the complete list.
- [ ] The start does not wait longer than 30 seconds for `login.put`.

### M3-S7-T09 Remove the copies at a normal stop

- Size: small
- Depends on: M3-S7-T08
- Implements: LGN-28
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: change `src/supervisor/logins/copy-record.ts`; change `src/supervisor/main.ts`; create `tests/e2e/login-stop.test.ts`; create `src/supervisor/logins/copy-record.test.ts`

**Goal.** A stopped workspace has no login copy in its home volume.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the stop sequence of the supervisor after `SIGTERM` (M2-S5 and M2-S8, `src/supervisor/`).
2. Export `removeInstalledCopies(home: string): Promise<Outcome<{ removed: string[]; left: { path: string; cause: string }[] }>>`. It removes each file and each entry of the record, then the record.
3. Call it in the stop sequence after the processes of the terminals ended and before the supervisor exits, so that no harness writes the file again.
4. Remove also a copy that the harness changed: the path and the entry in the record decide, not the hash.
5. If one removal fails, continue with the others and write the path and the cause to the supervisor log. Keep these items in the record, so that the next `login.put` or stop removes them.
6. Do not remove a file that the record does not name, for example a sign-in of the person in the workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-28: a normal stop leaves no login copy` | `tests/e2e/login-stop.test.ts` | Start a workspace with a login file and an entry in a file with an unrelated entry. Stop it. In the home volume, the login file and the entry are absent and the unrelated entry is there. |
| `LGN-28: one removal that fails does not stop the others` | `src/supervisor/logins/copy-record.test.ts` | With one directory without write permission, the other copies are removed, and the result names the path and the cause. |
| `LGN-28: a start after the stop installs the copies again` | `tests/e2e/login-stop.test.ts` | Start the same workspace again. The login file is there with its content. |

**Acceptance**

```sh
bun test src/supervisor/logins/copy-record.test.ts
bun test tests/e2e/login-stop.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The removal has a limit of 5 seconds, so that the container stops inside its limit.

**Out of scope.** A container that ends without a normal stop (accepted in decision D-281).

### M3-S7-T10 Import a sign-in from a workspace

- Size: medium
- Depends on: M3-S7-T09
- Implements: LGN-4, LGN-5, LGN-46
- Read: docs/specs/agents/logins.md section 4 "Account sign-in and keys"
- Files: create `src/supervisor/logins/login-look.ts`; create `src/controller/logins/import-login.ts`; change `src/server/calls/login.ts`; create `tests/e2e/login-import.test.ts`; create `src/controller/logins/import-login.test.ts`

**Goal.** A person can take a sign-in out of a workspace, and only an explicit import changes the original login.

**Steps**
1. Add the link method `login.look` to the supervisor. It gives the contents of the credential files that the request names, each at most 1 MiB, below `/home/agent` only. Add `login.changed`: the paths of the copies whose hash is different from the record.
2. Export `importLogin(workspaceId, actor)`. Only a person can call it. It reads the files of `credentials` and `accounts` of the definition through `login.look` and checks their form.
3. Store the values with `writeLoginValues` under the provider identifier. A `failure` or `unknown` of the read changes no stored login.
4. After the store, call `sendLogins` for this workspace (LGN-46). The file of the account then has an empty refresh field, or is absent if the harness gets the account in its environment. Replace the file that the harness wrote, although the record does not name it.
5. If the account needs the refresh token in the workspace, remove the account file and send no account login.
6. No timer and no event writes a value of `login.changed` into the login file (LGN-4). The state for the clients only tells that the copy is different.
7. Add the call `login.adopt` with `workspaceId` to `src/server/calls/login.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-4: a change in the workspace changes no original` | `tests/e2e/login-import.test.ts` | The scripted agent overwrites its login copy. After a restart of the controller and a second start of the harness, the login file of the controller is the same. |
| `LGN-5: an import reads the sign-in of the workspace` | same | The scripted agent signs in with the `account-server` by a command in its prompt. `login.adopt` stores the login under the provider `scripted` with the new tokens. |
| `LGN-46: after the import the workspace has no refresh token` | same | Search all files of `/home/agent` for the refresh token. It is absent, and the access token is there. |
| `LGN-46: a harness that needs the refresh token keeps no account login` | `src/controller/logins/import-login.test.ts` | With `needsRefresh: true`, the login list of the workspace has no account copy after the import. |

**Acceptance**

```sh
bun test src/controller/logins/import-login.test.ts
bun test tests/e2e/login-import.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 3 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The import has the actor in its log line, and no value.
- [ ] A file that `login.look` could not read never deletes a stored login.

### M3-S7-T11 Ask for the login policy of a remote host

- Size: small
- Depends on: M3-S7-T02
- Implements: HST-39, HST-40, HST-54, HST-55
- Read: docs/specs/hosts/hosts.md section 4.8
- Files: change `src/controller/hosts/add-host.ts`; change `src/cli/commands/host.ts`; create `src/controller/hosts/add-host-policy.test.ts`; create `src/cli/commands/host-policy.test.ts`

**Goal.** Account logins go to a new remote host only after a person permits it, and the person always sees the policy.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the host record with `logins` and the calls `host.add` and `host.update` (M0-S3, M1-S2 and M3-S1); the command `host` (M3-S2, `src/cli/`).
2. In `host.add`, an absent `logins` gives `false` for a host with an SSH target (HST-54). The local host has `true`.
3. In `mindhead host add` without `--logins`, ask in a terminal: `Can your account logins go to this host? An administrator of the host can read them. [y/N]`. Only `y` or `yes` sends `logins: true`. An empty answer, a closed input and a command without a terminal send `logins: false` (HST-55).
4. After the addition, print `Account logins: on` or `Account logins: off`, and for `off` the command `mindhead host set <name> --logins on` (HST-39).
5. `mindhead host set <host> --logins off` prints that keys still go to the host, with the names of the stored keys and without their values (HST-40). The server gives this text data in the answer of `host.update`.
6. `mindhead status` shows the policy of each host in the column `LOGINS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-54: a new remote host has the policy off` | `src/controller/hosts/add-host-policy.test.ts` | `host.add` with an SSH target and no `logins` stores `false`. The local host has `true`. A stored host without the value reads as `false`. |
| `HST-55: host add asks, and no answer means off` | `src/cli/commands/host-policy.test.ts` | With a pseudo terminal, the question appears; `y` sends `true`; an empty line sends `false`. Without a terminal there is no question and `false` is sent. |
| `HST-39: the answer shows the policy` | same | The output of `host add` has the line `Account logins: off`, and with `--logins on` the line with `on`. |
| `HST-40: the policy off names the keys` | same | With two stored keys, the output of `host set --logins off` has their names and tells that they still go to the host. |

**Acceptance**

```sh
bun test src/controller/hosts/add-host-policy.test.ts src/cli/commands/host-policy.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] No code path sets `logins: true` without a value from a person.

**Out of scope.** The addition of a real remote host (M3-S13). These tests use the `fake-engine` and a scripted `ssh` program.

### M3-S7-T12 Apply the login policy to workspaces

- Size: medium
- Depends on: M3-S7-T08, M3-S7-T11
- Implements: LGN-17, LGN-18, LGN-19, LGN-40, LGN-42
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"; docs/specs/hosts/hosts.md section 4.8
- Files: change `src/controller/logins/select-credentials.ts`; create `src/controller/logins/policy-change.ts`; change `src/controller/logins/send-logins.ts`; create `tests/e2e/login-policy.test.ts`; create `src/controller/logins/policy-change.test.ts`

**Goal.** A host with the policy off gets keys but no account login and no project login, also if the policy changes during the work.

**Steps**
1. In `selectCredentials`, a host with `logins: false` gives no account variable (LGN-17), no account file and no project login file (LGN-18). The keys that the harness uses stay (LGN-19). Each omitted login is in `leftOut` with the cause `host_policy`.
2. If the policy of the host cannot be read, treat it as off.
3. Record for each agent run if it got an account token: `hasAccountToken` in the agent run record.
4. Export `applyPolicyChange(hostId)`. `host.update` calls it after the new value is in the store. It calls `sendLogins` for each `running` workspace on the host (LGN-42).
5. For a change to off, end each harness process on the host with `hasAccountToken` through `term.close`, also if `sendLogins` failed (LGN-40). A run with an unknown value counts as a run with a token.
6. Tell the person one time for each workspace: the cause is the login policy, and the next step is `mindhead launch <workspace>`. A `term.close` without an answer is `unknown`: repeat it when the link is open again, before other requests.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-17 LGN-18 LGN-19: a host with the policy off gets only keys` | `tests/e2e/login-policy.test.ts` | Set an account, a project login and a key, and the policy off for the local host. The new harness has the key in its environment, no account variable, and `login.put` has an empty list. |
| `LGN-40: a change to off stops a harness with an account token` | same | Two workspaces have an account token. After the change, the two harness processes ended, and a workspace whose harness has only a key continues. |
| `LGN-42: a change sends the new list to each running workspace` | same | After the change to off, each link got a `login.put`, and the login copies are absent in the two home directories. |
| `LGN-40: a stop without an answer is done again` | `src/controller/logins/policy-change.test.ts` | With a link that breaks during `term.close`, the workspace stays marked, and the first request after the new `hello` is `term.close`. |

**Acceptance**

```sh
bun test src/controller/logins/policy-change.test.ts
bun test tests/e2e/login-policy.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 3 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The policy is read at each transfer, not from the settings that the workspace got at its start.
- [ ] A shell of the person in the workspace does not end.

### M3-S7-T13 Sign in and store a key from the command line

- Size: medium
- Depends on: M3-S7-T04, M3-S7-T10, M3-S7-T12
- Implements: LGN-45
- Read: docs/specs/interfaces/command-line.md section 4 table 6 and "Secret values and text from outside"
- Files: create `src/cli/commands/login.ts`; change `src/server/calls/login.ts`; create `scripts/dev/demo-m3-s7.ts`; create `src/cli/commands/login.test.ts`

**Goal.** A person signs in, imports and lists logins with `mindhead login`, and learns before a sign-in if only a key operates with a harness.

**Steps**
1. `mindhead login` prints the logins: name, provider, account, expiration time, projects and number of copies. It prints no value.
2. `mindhead login <provider>` opens a room, connects the terminal of the person to it, and saves after the sign-in. `--key` and `--token` ask for the value without a display of the characters, or read it from standard input. A value in the arguments is refused (CLI-49).
3. Before `login.open`, compare the provider with the definitions. If each harness of this provider has `needsRefresh: true`, print the cause: `<harness> needs the refresh token of the account in the workspace, and Mindhead does not send it. Use an API key: mindhead login <provider> --key`. Open no room and end with the code 1 (LGN-45).
4. If only some harnesses of the provider have this property, print the names and continue.
5. `mindhead login import <workspace>` sends `login.adopt` and tells which login it replaced.
6. Create `scripts/dev/demo-m3-s7.ts` with the `account-server`: sign in through a room, show the two files with their modes, start a workspace, show the login copy without a refresh token, set the policy off, and show the empty copy and the stopped harness.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-45: the client tells the cause before a sign-in` | `src/cli/commands/login.test.ts` | For a test definition with `needsRefresh: true`, the command prints that only a key operates and the cause, ends with the code 1, and the server gets no `login.open`. |
| `LGN-45: a key from standard input is stored without an output` | same | `login <provider> --key` with the value on standard input stores it. The output and the arguments of all processes do not contain it. |
| `LGN-45: a provider with a normal account opens a room` | same | For the provider `scripted`, the server gets `login.open`, and no cause is printed. |

**Acceptance**

```sh
bun test src/cli/commands/login.test.ts
bun scripts/dev/demo-m3-s7.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the last line is `M3-S7 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The command `login` has no option that takes a secret value.
- [ ] The demonstration makes random tokens and prints only their length.

**Out of scope.** `logout`, `login add`, `login remove` and `login share` (M3-S8). `login renew` (M3-S8).

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HST-39 | The window shows the login policy when a person adds a remote host. | M4-S12 |
| HST-40 | The window tells that keys still go to the host. | M4-S12 |
| HST-54 | Start one workspace on a real remote host before and after the permission. | M3-S16 |
| HST-55 | The window asks if account logins can go to the host. | M4-S12 |
| LGN-45 | The window tells before a sign-in that only a key operates. | M4-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S7
```

Expected: each command exits with 0; the last line of the trace is `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s7.ts
```

Expected: `STEP <n> OK` for each step. The two files show the mode `0600`. The copy in the workspace has an empty refresh field. After the policy change, the workspace has no login copy.
The last line is `M3-S7 DEMO PASSED`.
