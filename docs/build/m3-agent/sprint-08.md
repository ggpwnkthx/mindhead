# M3-S8 Renewal and secrets

Milestone: M3 agent
Sprint: M3-S8
Depends on: M3-S7
Requirements: LGN 29-39, 41; PRJ 31-33, 35-40, 60-62, 64-66; CLI 33-35
Specifications: docs/specs/agents/logins.md, docs/specs/controller/projects.md, docs/specs/interfaces/command-line.md
Tasks: 15
New dependencies: none

## Goal

The controller renews an account login in a separate room before it ends, and sends the new copy to the workspaces.
A person keeps secrets for one project or for all projects, and each workspace gets only its own.
The commands `login`, `logout` and `secret` manage all of this.

## Prerequisites

M3-S7 is done.

```sh
bun run check
bun scripts/dev/demo-m3-s7.ts
```

Expected: exit code 0; the last line is `M3-S7 DEMO PASSED`.

## Deliveries

- D1: The controller renews a login and sends the new copy to each workspace that uses it. A failed renewal tells the person one time (M3-S8-T01 to M3-S8-T05).
- D2: A project secret is stored apart from the records, is never in a log or an answer, and an empty secret is refused (M3-S8-T06, M3-S8-T07, M3-S8-T08).
- D3: Each workspace gets exactly the secrets of its project and its harness, also with the login policy off (M3-S8-T09, M3-S8-T10, M3-S8-T11).
- D4: `mindhead` manages logins, provider definitions and secrets (M3-S8-T12, M3-S8-T13, M3-S8-T14).
- D5: The stand-in `account-server` answers the renewal in the tests (M3-S8-T01).

## Tasks

### M3-S8-T01 Renew one login in a room

- Size: medium
- Depends on: none
- Implements: LGN-32, LGN-35, LGN-36
- Read: docs/specs/agents/logins.md section 4 "Renewal"
- Files: create `src/controller/logins/renew-login.ts`; change `src/controller/logins/room.ts`; change `src/controller/harnesses/claude-definition.ts`; create `tests/e2e/login-renewal.test.ts`; create `src/controller/logins/renew-login.test.ts`

**Goal.** One function runs the renewal command of a harness in a separate room and gives back the new credential files.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `openRoom` (M3-S7, `src/controller/logins/room.ts`); `readLoginValues` (M3-S7, `src/controller/logins/credential-files.ts`); the stand-in `account-server` (M3-S7, `src/testing/account-server.ts`).
2. Export `runRenewal(loginId, host): Promise<Outcome<LoginValues, "refused" | "bad_file" | "no_refresh_token">>`. A login without a refresh token gives `no_refresh_token` and opens no room.
3. Open a room with the purpose `renewal`, the labels `mindhead.role=room` and `mindhead.renews=<provider>`, and `tmpfs` at `/home/agent` and `/workspace` (LGN-32, LGN-35). The room has no volume and no other login.
4. Send the original login file with the refresh token with `login.put` and the time limit of 60 seconds. Start the renewal command only after the answer `success` (LGN-36).
5. Add an element `renew` to the internal form of `accounts`: a shell command. For `scripted`, it sends the refresh token of the file to the `account-server` with `curl` and writes the new file. For Claude Code, it reads the refresh token and the scopes from the file with `jq` into the variables of `claudeFacts.account.renewCommand` and runs this command.
6. The command has a limit of 120 seconds. An exit code other than 0 gives `failure("refused", ...)` with the last 20 lines as `OutsideText`. No answer gives `unknown`.
7. Read the new file with `login.look`. Check its form. Return its values and store nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-32 LGN-35: the renewal runs in a separate room in memory` | `tests/e2e/login-renewal.test.ts` | During the renewal, the room is a container that is not a workspace. Its mounts at the two directories have the type `tmpfs`, and it has no volume. |
| `LGN-36: the refresh token is in the room before the command` | same | The renewal command first copies the file to its output. The output has the hash of the original refresh token. |
| `LGN-32: a login without a refresh token opens no room` | `src/controller/logins/renew-login.test.ts` | The result is `failure` `no_refresh_token`, and the fake engine got no command. |

**Acceptance**

```sh
bun test src/controller/logins/renew-login.test.ts
bun test tests/e2e/login-renewal.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The refresh token is in no argument of a process on the host and in no engine command.
- [ ] The answer of the command reaches the log only without the text of a token.

**Common mistakes.** A refresh token can operate only one time. Do not repeat a renewal whose result is not known in the same run without a read of the room file.

### M3-S8-T02 Refuse incorrect renewal files

- Size: small
- Depends on: M3-S8-T01
- Implements: LGN-37, LGN-41
- Read: docs/specs/agents/logins.md section 4 "Renewal"
- Files: create `src/controller/logins/check-renewal.ts`; create `src/controller/logins/check-renewal.test.ts`

**Goal.** New credentials replace the original only if they belong to the same account and do not end earlier.

**Steps**
1. Export `checkRenewal(current: LoginRecord, currentValues: LoginValues, next: LoginValues): Outcome<true, "other_account" | "earlier_expiry" | "bad_file">`. The function is pure.
2. If the current login has an account identity, the new files must have the same one. A different or absent identity gives `other_account` (LGN-37).
3. If the new expiration time is before the current one, give `earlier_expiry` (LGN-41). The same time is correct.
4. An absent or unreadable expiration time in the new file gives `bad_file`. An empty access token gives `bad_file`.
5. A new file without a refresh token: keep the original refresh token in the result only if the definition says that it can be used again. Else give `bad_file`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-37: files of a different account are refused` | `src/controller/logins/check-renewal.test.ts` | With the mode `other-account` of the `account-server`, the result is `other_account`. A new file without an identity gives the same. |
| `LGN-41: a token that ends 30 seconds earlier is refused` | same | The result is `earlier_expiry`. A token with the same time and a later one are accepted. |
| `LGN-37: a login without an identity accepts the files` | same | If the current login has no identity, the files are accepted and the new identity is stored. |

**Acceptance**

```sh
bun test src/controller/logins/check-renewal.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The error text names the two accounts by their display names and no token.
- [ ] The function has no default for an absent time.

### M3-S8-T03 Store the renewed login and then send it

- Size: medium
- Depends on: M3-S8-T02
- Implements: LGN-38, LGN-39
- Read: docs/build/conventions.md section 5.4
- Files: change `src/controller/logins/renew-login.ts`; change `src/shared/records/login.ts`; change `src/controller/logins/renew-login.test.ts`; change `tests/e2e/login-renewal.test.ts`

**Goal.** The new original is on the disk before a workspace gets a copy, the room goes away after each try, and the person learns of a failure one time.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `runOperation` (M0-S2, `src/controller/store/`); `sendLogins` (M3-S7, `src/controller/logins/send-logins.ts`).
2. Export `renewLogin(loginId, cause: "schedule" | "person"): Promise<Outcome<true, string>>`. Run it through `runOperation`. Two calls for one login at the same time use the same run.
3. The sequence is: `runRenewal`, `checkRenewal`, `writeLoginValues`, the record with the new expiration time and revision, then `sendLogins` for each `running` workspace with a copy of this login (LGN-38).
4. After each try, also after a `failure`, an `unknown` or a `Bug`, request the removal of the room (LGN-39). If the removal gives no answer, add the room to the host cleanup.
5. If the result of the command is `unknown` and the link answers again, read the room file one time before the removal. A correct new file counts as the result.
6. Store a failed try as `problem: { cause, at }` in the login record. Tell the person one time for the same cause. A success clears `problem`.
7. The text for the person has the name of the login, the cause, the time at which the access ends, and the command `mindhead login <provider>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-38: the original is stored before the copies go out` | `src/controller/logins/renew-login.test.ts` | Record the sequence of the file rename and the `login.put` requests. The rename is first. A controller that ends between the two sends the copies after its restart. |
| `LGN-39: the room is removed after each try` | `tests/e2e/login-renewal.test.ts` | After a renewal in the mode `ok` and one in the mode `refuse`, no container with the label `mindhead.renews` stays. |
| `LGN-38: a failed renewal changes no login` | `src/controller/logins/renew-login.test.ts` | In the mode `refuse`, the login file is the same, no `login.put` goes out, and `problem` has the cause. |
| `LGN-39: a failure tells the person one time` | same | Three tries with the same cause give one message. A different cause gives a second one. |

**Acceptance**

```sh
bun test src/controller/logins/renew-login.test.ts
bun test tests/e2e/login-renewal.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] A failed write of the login file sends no copy.
- [ ] The original login stays in use after a failed renewal until its end.

### M3-S8-T04 Schedule renewals before the expiration

- Size: small
- Depends on: M3-S8-T03
- Implements: LGN-29, LGN-30, LGN-31
- Read: nothing more
- Files: create `src/controller/logins/renewal-schedule.ts`; change `src/controller/start-controller.ts`; create `src/controller/logins/renewal-schedule.test.ts`

**Goal.** The controller examines all accounts each minute and starts a renewal at the correct time.

**Steps**
1. Export `RENEWAL_CHECK_MS = 60_000 // LGN-29`, `RENEWAL_LEAD_MAX_MS = 3 * 86_400_000 // LGN-30` and `RENEWAL_RETRY_MS = 60 * 60_000 // LGN-31`.
2. Export `renewalTime(issuedAt: number, expiresAt: number): number`. It is `expiresAt` minus the lesser of `RENEWAL_LEAD_MAX_MS` and half of `expiresAt - issuedAt`. Store `issuedAt` with each new login: the time at which the controller got it, if the file has no such time.
3. Export `class RenewalSchedule` with `start()` and `stop()`. It uses the timer of the given `Clock`, starts at the controller start, and does its next check 60 seconds after the last one.
4. Start `renewLogin(id, "schedule")` for each login with a refresh token whose renewal time is not after the present time. Skip a login that a renewal uses now.
5. Keep the time of the last scheduled try in memory. Start the next one for the same login only after `RENEWAL_RETRY_MS` in this controller run (LGN-31). A renewal of a person has no such limit.
6. One login that fails does not stop the check of the others. A login without an expiration time gets no renewal, and its record tells this.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-30: a renewal comes before the expiration by the smaller lead` | `src/controller/logins/renewal-schedule.test.ts` | A token with a lifetime of 2 days gets the renewal 1 day before its end, and one with 10 days gets it 3 days before its end. |
| `LGN-29: the check runs every 60 seconds` | same | With the `TestClock`, 5 minutes give 5 checks after the first one. |
| `LGN-31: a failed try waits 60 minutes` | same | After a failed try there is no second one at 59 minutes, and there is one at 60 minutes. A person can start one in between. |
| `LGN-29: one bad login does not stop the check` | same | With a login whose record is damaged and one that needs a renewal, the second one is renewed. |

**Acceptance**

```sh
bun test src/controller/logins/renewal-schedule.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The schedule uses no `setInterval` and no real time in the tests.
- [ ] A login with only a long token causes no renewal and no message of a failed renewal.

### M3-S8-T05 Select the host for a renewal

- Size: medium
- Depends on: M3-S8-T04
- Implements: LGN-33, LGN-34
- Read: docs/specs/agents/logins.md section 3, the term "eligible host"
- Files: create `src/controller/logins/renewal-host.ts`; change `src/controller/logins/renew-login.ts`; change `src/server/calls/login.ts`; change `src/cli/commands/login.ts`; create `src/controller/logins/renewal-host.test.ts`

**Goal.** A renewal runs on the local host if it is eligible, else on the first other host that permits logins.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the host list with states and login policies in the sequence of the store (M1-S2, `src/controller/hosts/`).
2. Export `selectRenewalHost(hosts: HostView[]): Outcome<HostView, "no_eligible_host">`. The function is pure. A host is eligible if its state is `online` and `logins` is `true`.
3. Take the local host if it is eligible (LGN-33). Else take the first eligible host in the sequence of the host list (LGN-34).
4. A host whose state or policy is not known is not eligible.
5. Without an eligible host, `renewLogin` gives `failure("no_eligible_host", ...)`, opens no room, and the message names each host with its state and its policy.
6. Do not try a second host for the same refresh token after a room on the first host started its command.
7. Add the call `login.renew` and the command `mindhead login renew <name>`. It starts `renewLogin(id, "person")`, waits for the result and prints the new expiration time or the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-33: the local host is first` | `src/controller/logins/renewal-host.test.ts` | With an eligible local host and two eligible remote hosts, the local host is selected, also if it is last in the list. |
| `LGN-34: the first eligible remote host is next` | same | With the local host `offline` or with its policy off, the first eligible remote host is selected. A host with the policy off before it is skipped. |
| `LGN-34: a host with an unknown state is not selected` | same | With only hosts in an unknown state, the result is `failure` `no_eligible_host`. |

**Acceptance**

```sh
bun test src/controller/logins/renewal-host.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The function does not read the load of the hosts.
- [ ] `login renew` prints no token.

### M3-S8-T06 Keep secrets with their range

- Size: medium
- Depends on: none
- Implements: PRJ-31, PRJ-32, PRJ-33
- Read: docs/specs/controller/projects.md section 4.6 with table 4
- Files: create `src/controller/projects/secrets.ts`; create `src/server/calls/secret.ts`; create `src/controller/projects/secrets.test.ts`; create `src/server/calls/secret.test.ts`

**Goal.** A person can store a secret with a permitted name for one project or for all projects, and no client gets the value back.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `readKeys` and `writeKeys` of the key file (M3-S7, `src/controller/logins/credential-files.ts`); the secret record (M0-S3, `src/shared/records/`).
2. Export `type SecretScope = { projectId: string } | "*"` and `checkSecretName(name: string): Outcome<true, "bad_name" | "reserved_name">` with the pattern of PRJ-31 and the names of table 4.
3. The reserved proxy variables are those of Network access: `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY`, each in capital letters and in small letters. Compare all other names of table 4 exactly.
4. Export `setSecret(scope, name, value: Secret, actor)` and `deleteSecret(scope, name, actor)`. Only a person can call them (PRJ-19). A project that does not exist gives `failure("no_project", ...)`.
5. Keep the values in the key file below `secrets`, with the scope and the name as separate keys. Do not join them into one text. Keep the record in the store with the change time. Write the file first, then the record; at a start, a value without a record gets one.
6. Add the calls `secret.set` and `secret.delete` to `src/server/calls/secret.ts` with `scope`, `name` and `value`. The answers have `name`, `scope` and `at`, or the list of workspaces. The state object has only the name, the scope and the change time (PRJ-33).
7. An empty value gives `failure("empty", ...)` through `parseSecret` (PRJ-32). Remove one newline at the end only in the command line, not here.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-31 PRJ-32: bad names and an empty value are refused` | `src/controller/projects/secrets.test.ts` | `1A`, `A-B`, `PATH`, `LD_PRELOAD`, `MINDHEAD_X`, `https_proxy` and an empty value are refused, and the key file stays the same. |
| `PRJ-33: no answer of the server has the value` | `src/server/calls/secret.test.ts` | Set a secret with a random text. Record all HTTP answers and all state messages of a client. The text is absent, and the name, the scope and the time are there. |
| `PRJ-31: two scopes with one name are separate` | `src/controller/projects/secrets.test.ts` | Set `KEY` for two projects and for all projects. Each has its own value, and the deletion of one keeps the others. |

**Acceptance**

```sh
bun test src/controller/projects/secrets.test.ts src/server/calls/secret.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The error of a refused call contains the name and never the value.
- [ ] A validation error of the server does not quote the parameter `value`.

**Out of scope.** The limits (M3-S8-T07). The damaged file (M3-S8-T08).

### M3-S8-T07 Apply the limits for secrets

- Size: small
- Depends on: M3-S8-T06
- Implements: PRJ-64, PRJ-65, PRJ-66
- Read: docs/specs/controller/projects.md sections 4.6 and 5 "Secrets", also the text below PRJ-65
- Files: change `src/controller/projects/secrets.ts`; create `src/controller/projects/secret-limits.ts`; create `src/controller/projects/secret-limits.test.ts`; create `tests/e2e/secrets.test.ts`

**Goal.** A secret that breaks a limit is refused when the person sets it, and the message names the limit.

**Steps**
1. Export `MAX_SECRETS_PER_PROJECT = 100`, `MAX_SECRET_BYTES = 65_536` and `MAX_WORKSPACE_SECRET_BYTES = 1_048_576`, each with its requirement in a comment.
2. The size of a secret is the number of bytes of its name plus its value in UTF-8.
3. Export `checkSecretLimits(all: StoredSecret[], change: StoredSecret, definitions: HarnessDefinition[]): Outcome<true, "too_many" | "too_large" | "total_too_large">`. The function is pure.
4. For the total, calculate each pair of a project and a harness: the secrets of the project, and the secrets of all projects whose names the harness uses. For the same name, count only the value of the project (PRJ-37).
5. A change of a secret for all projects examines each project, also a project without a secret. A replacement counts the new size and not the two sizes.
6. Call it in `setSecret` before the write. After a refusal, the file and the records are the same. The message has the limit with its unit, the present total, and for the total the name of the project and the harness.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-64 PRJ-65: 100 secrets of up to 64 KiB are accepted and one more is refused` | `src/controller/projects/secret-limits.test.ts` | Set 100 secrets, one with exactly 65536 bytes with its name. All are there. The secret 101 and the large one with 1 more byte are refused, the message names the limit, and the earlier values stay. |
| `PRJ-65 PRJ-66: the total of 1 MiB is examined for each project and harness` | same | Secrets of 1000 KiB for a project and one of 24 KiB for all projects that the harness uses are accepted. One more byte in the second one, and a small secret for the project, are refused with `1 MiB` in each message. |
| `PRJ-66: a harness starts with 1 MiB of secrets` | `tests/e2e/secrets.test.ts` | Start a workspace with the secrets of the row above. The scripted agent prints the length of each value, and the sum is correct. |
| `PRJ-66: a secret of all projects that no harness uses does not count` | `src/controller/projects/secret-limits.test.ts` | A large secret for all projects with an unused name does not refuse a secret of a project. |

**Acceptance**

```sh
bun test src/controller/projects/secret-limits.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] A replacement of a value by a smaller one is always permitted.
- [ ] Each of the three limits is one named constant.

### M3-S8-T08 Refuse to work with a damaged secret file

- Size: small
- Depends on: M3-S8-T06
- Implements: PRJ-39, PRJ-40
- Read: docs/build/conventions.md section 5.1
- Files: change `src/controller/projects/secrets.ts`; change `src/controller/logins/harness-environment.ts`; change `tests/e2e/secrets.test.ts`; create `src/controller/projects/secrets-damaged.test.ts`

**Goal.** A key file that the controller cannot read stops the start of a harness and is never overwritten.

**Steps**
1. Export `readSecrets(): Promise<Outcome<StoredSecret[], "unreadable">>`. It uses `readKeys`. A `failure` goes to the caller with the path of the file and the cause, without a part of its contents.
2. In `buildHarnessEnvironment`, a `failure` refuses the start of each harness, also of a harness that uses no key (PRJ-39). The explanation of the workspace has the path, the cause and the next step: correct the file or put back a backup.
3. `setSecret`, `deleteSecret` and each write of a key give the same `failure` and do not write (PRJ-40).
4. One secret with a wrong form in a correct JSON file makes the file unreadable. Do not drop this secret in silence.
5. Read the file again at each start of a harness, so that a correction by the person has its effect without a restart of the controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-39: no harness starts with a damaged file` | `tests/e2e/secrets.test.ts` | Write incomplete JSON into the key file and start a workspace. No harness process starts, and the workspace shows the path and the cause. |
| `PRJ-40: a damaged file stays the same` | `src/controller/projects/secrets-damaged.test.ts` | With incomplete JSON, with one bad secret and with the mode `0000`, each write gives `failure` `unreadable`, and the checksum of the file is the same. |
| `PRJ-39: a corrected file has its effect at the next start` | same | After the correction, `buildHarnessEnvironment` gives the values without a new controller. |

**Acceptance**

```sh
bun test src/controller/projects/secrets-damaged.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] No code path gives an empty list for an unreadable file.
- [ ] The error and the log contain no part of the file.

### M3-S8-T09 Give each workspace its secrets

- Size: medium
- Depends on: M3-S8-T07, M3-S8-T08
- Implements: PRJ-35, PRJ-36, PRJ-37
- Read: docs/specs/controller/projects.md section 4.6
- Files: create `src/controller/projects/select-secrets.ts`; change `src/controller/logins/harness-environment.ts`; change `src/controller/harnesses/start-agent.ts`; change `tests/e2e/secrets.test.ts`; create `src/controller/projects/select-secrets.test.ts`

**Goal.** A harness, a shell and the setup command get the secrets of their project, and a secret for all projects only if the harness uses its name.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the setup command and the shell terminal of a workspace (M2-S7, `src/controller/lifecycle/`).
2. Export `selectSecrets(input: { secrets: StoredSecret[]; projectId: string; definition: HarnessDefinition; loginPolicy: "on" | "off" }): { environment: Map<string, Secret>; leftOut: string[] }`. The function is pure.
3. Take each secret with the scope of this project (PRJ-35). Add a secret for all projects only if its name is in `secrets` or in the key variables of the definition (PRJ-36).
4. If the two scopes have the name, use the value of the project (PRJ-37).
5. In `buildHarnessEnvironment`, add the result to the credentials. If a secret and a selected credential have the same name, the secret of the project has priority, then the secret of all projects, then the login.
6. Use the same function for the environment of the setup command and of a new shell, through the parameters of `term.open`.
7. Write the names and the change times that each process got into the workspace record as `secretsGiven`. Do not write a value or a hash of a value.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-35 PRJ-36 PRJ-37: each harness gets the correct value` | `tests/e2e/secrets.test.ts` | Set `SCRIPTED_KEY` for project A and for all projects, `ONLY_A` for project A, and `UNUSED` for all projects. The harness in A has the value of A and `ONLY_A`. The harness in B has the value for all projects and not `ONLY_A`. No harness has `UNUSED`. |
| `PRJ-35: the setup command gets the secrets of the project` | same | A setup command that writes the length of `ONLY_A` to a file gives the correct length. |
| `PRJ-37: the project value has priority` | `src/controller/projects/select-secrets.test.ts` | For the three cases (project only, all only, both), the function gives the expected value. |

**Acceptance**

```sh
bun test src/controller/projects/select-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The container configuration of the workspace has none of the names or values.
- [ ] A project that is not known gives no secret.

### M3-S8-T10 Omit project secrets on a host with the policy off

- Size: medium
- Depends on: M3-S8-T09
- Implements: PRJ-60, PRJ-61, PRJ-62
- Read: docs/specs/controller/projects.md section 4.6
- Files: change `src/controller/projects/select-secrets.ts`; change `src/cli/commands/new.ts`; change `src/server/calls/workspace.ts`; change `tests/e2e/secrets.test.ts`; create `src/cli/commands/new-secrets.test.ts`; change `src/controller/projects/select-secrets.test.ts`

**Goal.** A host that the person does not trust gets only the secrets that the harness needs, and the person knows which ones are absent.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the command `new` and the call `workspace.create` (M3-S2 and M3-S1).
2. With the login policy `off`, take from the secrets of the project only those whose names the harness uses (PRJ-60). Put each other name into `leftOut`. A policy that is not known counts as `off`.
3. In the same file, export `secretsNotSent(projectId, harness, hostId): Promise<Outcome<string[], "unreadable">>`. It returns the names in alphabetical sequence.
4. Before `workspace.create` and before a start on such a host, `mindhead new` and `mindhead start` print: `These secrets do not go to <host>, because its login policy is off: <names>` (PRJ-61). They print it before they send the change. An empty list prints nothing.
5. The answer of `workspace.create` has the field `secretsNotSent: Text[]`. The function that starts a workspace for an agent returns the same field (PRJ-62), so that the answer to the agent can name them.
6. If the names cannot be read, print the cause and do not start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-60: with the policy off only the key of the harness goes to the host` | `tests/e2e/secrets.test.ts` | The local host has the policy off. The project has `SCRIPTED_KEY` and `ONLY_A`. The harness has the first and not the second. |
| `PRJ-61: the client names the omitted secrets before the start` | `src/cli/commands/new-secrets.test.ts` | The output has `ONLY_A` and the host. The recorded calls show that the text came before `workspace.create`. |
| `PRJ-62: a start by an agent returns the omitted names` | `src/controller/projects/select-secrets.test.ts` | A start with an actor of the kind agent gives a result with `secretsNotSent: ["ONLY_A"]` and no value. |

**Acceptance**

```sh
bun test src/cli/commands/new-secrets.test.ts src/controller/projects/select-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The notice contains names only.
- [ ] The setup command and a shell on this host also do not get the omitted secrets.

**Out of scope.** The agent command that prints this answer (M5-S1).

### M3-S8-T11 List the workspaces with an old secret value

- Size: small
- Depends on: M3-S8-T09
- Implements: PRJ-38
- Read: nothing more
- Files: create `src/controller/projects/old-secrets.ts`; change `src/server/calls/secret.ts`; change `tests/e2e/secrets.test.ts`; create `src/controller/projects/old-secrets.test.ts`

**Goal.** After a change of a secret, the person sees which running workspaces still have the old value.

**Steps**
1. Export `workspacesWithOldValue(scope, name): Promise<{ workspaceId: string; processes: string[] }[]>`. It compares the change time in `secretsGiven` of each `running` workspace with the change time of the secret now.
2. A workspace is in the list if a process that still runs got the name with an earlier change time, also after a deletion of the secret.
3. A workspace whose process list is not known is in the list with the mark `not known`. It is never omitted.
4. A new secret that no process has is not an old value. A secret of all projects that a project value replaces is also none.
5. `secret.set` and `secret.delete` return this list. The state object of a workspace has `oldSecrets: Text[]`, which goes away when the last such process ended.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-38: a changed secret names the workspace until its restart` | `tests/e2e/secrets.test.ts` | Start a workspace with a secret and change the secret. The answer names the workspace. After a restart, `oldSecrets` is empty. |
| `PRJ-38: a deleted secret also names the workspace` | `src/controller/projects/old-secrets.test.ts` | After `secret.delete`, the workspace with the value is in the list. |
| `PRJ-38: an unknown process list is shown as not known` | same | With a workspace without a link, the answer has the workspace with the mark `not known`. |

**Acceptance**

```sh
bun test src/controller/projects/old-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The comparison uses times and names, and no value.
- [ ] A shell of the person with the old value also counts as a process.

### M3-S8-T12 Set and delete secrets from the command line

- Size: small
- Depends on: M3-S8-T11
- Implements: CLI-35
- Read: docs/specs/interfaces/command-line.md section 4 "Secret values and text from outside" and table 6
- Files: create `src/cli/commands/secret.ts`; create `src/cli/commands/secret.test.ts`

**Goal.** A person changes a secret only in the range that the command names, and never types the value as an argument.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the terminal input without a display of the characters (M3-S7, `src/cli/commands/login.ts`).
2. Add `secret set <name> [--project]` and `secret rm <name> [--project]`. Without `--project`, the range is all projects, and the command prints `Range: all projects`. With it, it prints the name of the project. There is no search for the project of the present directory.
3. Ask for the value without a display of the characters. Without a terminal, read all of standard input and remove one newline at its end.
4. An additional argument after the name is refused before any call with the text that a value cannot be an argument. The text does not repeat the argument (CLI-49).
5. After a change, list the workspaces with the old value and the command `mindhead restart <workspace>`.
6. `secret rm` for a range that has no such secret ends with the code 1 and names the ranges that have the name. It deletes nothing.
7. `mindhead secret` without a word lists the names, the ranges and the change times.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-35: the deletion for one project keeps the other values` | `src/cli/commands/secret.test.ts` | Set one name for two projects and for all projects against a real server. Run `secret rm --project` for the first. The other two values are in the key file. |
| `CLI-35: a value in the arguments is refused` | same | `secret set KEY value` ends with the code 1 before a call, and the output does not contain `value` as a quote of the argument. |
| `CLI-35: the command names its range` | same | Without `--project`, the output has `all projects`, also inside a repository of a known project. |

**Acceptance**

```sh
bun test src/cli/commands/secret.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The help of the command shows how to give a value on standard input.
- [ ] The output never has the value or its length.

### M3-S8-T13 List logins and end access

- Size: medium
- Depends on: M3-S8-T05, M3-S8-T09
- Implements: CLI-33
- Read: docs/specs/interfaces/command-line.md section 4 table 6
- Files: change `src/cli/commands/login.ts`; create `src/cli/commands/logout.ts`; change `src/server/calls/login.ts`; create `tests/e2e/cli-login.test.ts`; create `src/cli/commands/login-list.test.ts`

**Goal.** `mindhead login` tells what each credential is for, and `mindhead logout` ends its use.

**Steps**
1. `mindhead login` shows for each login: name, group (models, git, other), account, expiration time, last renewal, projects, harnesses, and the hosts with a copy. A login with a `problem` has a second line with the cause and the next step.
2. Show a login without an expiration time as `no known end`, not as valid for ever.
3. Print one line that the files with the logins and keys are private files without encryption, with their directory.
4. `mindhead logout <name>` asks for a confirmation, sends `login.out`, and prints each workspace that had a copy.
5. `login.out` deletes the values with `writeLoginValues` or `writeKeys`, then the record, then calls `sendLogins` for each `running` workspace. A workspace without a link gets the new list later and is printed with the words `not known`.
6. A harness process that has the account token or the key in its environment still has it. Print these workspaces with the command `mindhead restart <workspace>`.
7. If a login name is not unique, change nothing and name the matches (CLI-2).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-33: login lists a login without its value and logout ends it` | `tests/e2e/cli-login.test.ts` | Run `login scripted --key` with a value on standard input. `login` lists it without the value. After `logout`, it is absent in the list and in the key file, and a new agent does not have the variable. |
| `CLI-33: logout names the workspaces that had a copy` | same | With one running workspace that has a login file, the output names it, and the file is absent in its home directory. |
| `CLI-33: a failed renewal is visible in the list` | `src/cli/commands/login-list.test.ts` | A login with `problem` shows the cause and the command for a new sign-in. |

**Acceptance**

```sh
bun test src/cli/commands/login-list.test.ts
bun test tests/e2e/cli-login.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] `logout` does not claim a removal in a workspace that did not answer.
- [ ] The JSON output has no field with a private value.

### M3-S8-T14 Add providers and share logins

- Size: medium
- Depends on: M3-S8-T13
- Implements: CLI-34
- Read: docs/specs/interfaces/command-line.md section 4 table 6; docs/specs/interfaces/data-model.md section 4 table 5
- Files: create `src/controller/logins/provider-definitions.ts`; create `src/cli/commands/login-provider.ts`; change `src/server/calls/login.ts`; change `src/controller/logins/select-credentials.ts`; create `src/cli/commands/login-provider.test.ts`

**Goal.** A person adds a model service of their own, removes it, and decides which projects and harnesses use it.

**Steps**
1. Export `putProvider({ id?, name, speaks, url, models, key? })` and `deleteProvider(id)`. The identifier obeys table 1 of Data model: 1 to 31 characters from `a-z`, `0-9` and `-`.
2. Accept only an `https` address without a user name or a password. Accept `http` only for a loopback address. `speaks` is `chat`, `responses` or `anthropic`, and `chat` is the default of `--speaks`.
3. Add the calls `service.put` and `service.delete`. The key goes to the key file, the other values into the record.
4. `login add <name> --url <address> --models <a,b> [--speaks protocol]` asks if a key is necessary and reads it like `login --key`. `login remove <name>` deletes the definition and its key after a confirmation, and names the running workspaces that use it.
5. `login share <name> [--project] [--for harnesses] [--models on/off] [--off]` sends `login.update`. For a Git login, print that each agent of the project can use the full token (THR-38).
6. In `selectCredentials`, a provider definition gives its key and its models only to the projects and harnesses in its list. A new provider has all projects and all harnesses that speak its protocol. Export `providerModels(projectId, harness): { id: string; provider: string }[]` for the model selection.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-34: a provider belongs only to the shared project` | `src/cli/commands/login-provider.test.ts` | Run `login add` with an address of the loopback interface and two models, then `login share --project A`. `providerModels` gives the two models for A and none for B, and an agent start in B has no key of it. |
| `CLI-34: login remove deletes the definition and its key` | same | After `login remove`, the record and the key are absent, and the list of logins does not have the name. |
| `CLI-34: a bad address or protocol changes nothing` | same | An `http` address of another machine, an address with a password and `--speaks other` are refused, and the store stays the same. |

**Acceptance**

```sh
bun test src/cli/commands/login-provider.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The address of a provider is in the record without a credential.
- [ ] `login share` without an option shows the present projects and harnesses and changes nothing.

**Out of scope.** The questions to a provider about its models and prices (M5-S7).

### M3-S8-T15 Show renewal and secrets in one script

- Size: small
- Depends on: M3-S8-T05, M3-S8-T10, M3-S8-T12, M3-S8-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s8.ts`; create `scripts/dev/demo-m3-s8.test.ts`

**Goal.** One script shows the deliveries of the sprint with the `mindhead` command and the stand-in `account-server`.

**Steps**
1. Step 1: sign in to the provider `scripted` with an access token of 2 hours, start a workspace, and print the expiration time.
2. Step 2: run `mindhead login renew scripted`. Print the new expiration time and show that the workspace has the new copy by the hash of the access token.
3. Step 3: set the `account-server` to `refuse` and renew two times. Print the one message for the person and the line of `mindhead login` with the cause.
4. Step 4: set a secret for the project and one with the same name for all projects from standard input. Start a workspace that prints the length of the value.
5. Step 5: change the secret and print the workspaces with the old value. Step 6: set the login policy off and print the names of the secrets that do not go to the host.
6. Step 7: run `mindhead logout scripted` and show that the login file has no entry. Then remove all objects of the demonstration.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the demonstration prints no secret value` | `scripts/dev/demo-m3-s8.test.ts` | Read the script as text: each random value is made with the `IdSource`, and only lengths and hashes are printed. |

**Acceptance**

```sh
bun test scripts/dev/demo-m3-s8.test.ts
bun scripts/dev/demo-m3-s8.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; seven lines `STEP <n> OK` and the last line `M3-S8 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume or network of its controller.
- [ ] The script exits with 1 at the first step that fails.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| LGN-34 | A renewal in a room on a real remote host. | M3-S16 |
| PRJ-38 | The window lists the workspaces with the old value after a change of a secret. | M4-S12 |
| PRJ-61 | The window names the secrets that do not go to the host before a start. | M4-S12 |
| PRJ-62 | The answer of the agent command `spawn` names these secrets. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S8
```

Expected: each command exits with 0; the last line of the trace is `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s8.ts
```

Expected: `STEP 1 OK` to `STEP 7 OK`. Step 2 shows a later expiration time. Step 3 shows one message for two failed tries. Step 6 names the secret that does not go to the host.
The last line is `M3-S8 DEMO PASSED`.
