# M3-S8 Renewal and secrets

Milestone: M3 agent
Sprint: M3-S8
Depends on: M3-S7
Requirements: LGN 29-39, 41; PRJ 31-33, 35-40, 60-62, 64-66; CLI 33-35
Specifications: docs/specs/agents/logins.md, docs/specs/controller/projects.md, docs/specs/interfaces/command-line.md
Tasks: 19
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

- D1: The controller renews a login and sends the new copy to each workspace that uses it. A failed renewal tells the person one time (M3-S8-T01, M3-S8-T02, M3-S8-T03, M3-S8-T04, M3-S8-T05).
- D2: A project secret is stored apart from the records, is never in a log or an answer, and an empty secret is refused (M3-S8-T06, M3-S8-T07, M3-S8-T08).
- D3: Each workspace gets exactly the secrets of its project and its harness, also with the login policy off (M3-S8-T09, M3-S8-T09b, M3-S8-T10, M3-S8-T10b, M3-S8-T11).
- D4: `mindhead` manages logins, provider definitions and secrets (M3-S8-T12, M3-S8-T13, M3-S8-T14, M3-S8-T14b, M3-S8-T14c).
- D5: The stand-in `account-server` answers the renewal in the tests (M3-S8-T01).

## Tasks

### M3-S8-T01 Renew one login in a room

- Size: medium
- Depends on: none
- Implements: LGN-32, LGN-35, LGN-36
- Read: docs/specs/agents/logins.md section 4 "Renewal"
- Files: create `src/controller/logins/renew-login.ts`; change `src/controller/logins/room.ts`; change `src/shared/harness-definition.ts`; change `src/controller/harnesses/claude-definition.ts`; change `src/testing/scripted-harness/definition.ts`; create `src/controller/logins/renew-login.test.ts`; create `tests/e2e/login-renewal.test.ts`
- Gives:
  - `AccountElement` in `src/shared/harness-definition.ts`: `type AccountElement = { variable?: string; file?: { path: string; entry?: string; fields: AccountFields }; needsRefresh: boolean; keyVariable?: string; renew?: { command: string[]; variables?: { refresh: string; scopes?: string }; refreshReusable: boolean } }`
  - `AccountFields` in `src/shared/harness-definition.ts`: `type AccountFields = { access: string; refresh?: string; expires?: string; account?: string; scopes?: string }`
  - `Rooms.waitForEnd` in `src/controller/logins/room.ts`: `waitForEnd(id: string, limitMs: number): Promise<Outcome<number>>`
  - `runRenewal` in `src/controller/logins/renew-login.ts`: `runRenewal(controller: Controller, login: StoredLogin, hostId: string): Promise<{ room?: string; result: Outcome<RenewedAccount, "refused" | "bad_file" | "no_refresh_token" | RoomRefusal> }>`
  - `RenewedAccount` in `src/controller/logins/renew-login.ts`: `type RenewedAccount = { values: LoginValues; account?: string; expiresAt?: number }`
- Uses:
  - `Rooms` in `src/controller/logins/room.ts`: `interface Rooms { open(input: RoomInput): Promise<Outcome<Room, RoomRefusal>>; get(id: string): Found<Room>; link(id: string): Found<WorkspaceLink>; exec(id: string, argv: string[], stdin?: Uint8Array): Promise<Outcome<CommandOutput>>; close(id: string): Promise<Outcome<true>> }` (M3-S7-T04b)
  - `RoomInput` in `src/controller/logins/room.ts`: `type RoomInput = { hostId: string; harness: KnownHarness; providerId: string; purpose: "sign-in" | "renewal"; command: string[]; env?: Record<string, Secret>; files?: Record<string, Secret> }` (M3-S7-T04b)
  - `Controller.rooms` in `src/controller/components/start-controller.ts`: `controller.rooms: Rooms` (M3-S7-T04b)
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }` (M3-S7-T02)
  - `readAccountFile` in `src/controller/logins/sign-in.ts`: `readAccountFile(element: AccountElement, text: string): Outcome<{ values: LoginValues; account?: string; expiresAt?: number }, "bad_file">` (M3-S7-T04c)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `claudeHarness` in `src/controller/harnesses/claude-definition.ts`: `const claudeHarness: BuiltInHarness` (M3-S6-T13)
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T` (M3-S6-T01)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)

**Goal.** One function runs the renewal command of a harness in a separate room and gives back the new credential values.

**Steps**
1. In `harness-definition.ts`, extend `AccountElement` with `renew`, and move `fields` into the type `AccountFields` with `scopes` (addition to the specification). `refreshReusable` tells if the old refresh token stays usable after a renewal.
2. In `room.ts`, add `waitForEnd`. It reads `term.state` of the terminal `sign-in` with `requestRead` each second on the `Clock`, and gives the exit code after the end of the program. At the limit it gives `unknown("timeout", ...)`.
3. In `renew-login.ts`, export `runRenewal`. A login without a refresh token, or a provider without `renew`, gives `no_refresh_token` and opens no room. Else it calls `rooms.open` with the purpose `renewal`, the command of `renew`, and the original account file with the refresh token in `files`. `open` writes the files before it starts the command (LGN-36).
4. With `variables`, give the refresh token and the scopes in `env` under these names. They go through the link, and never into an argument or an engine command.
5. Wait with `waitForEnd` and `RENEWAL_LIMIT_MS = 120_000` (addition to the specification). An exit code other than 0 gives `failure("refused", ...)` with the last 20 lines of the terminal in `externalText`, after `redact` of the registry of secret values. An `unknown` stays `unknown`.
6. Read the account file with `exec` `cat` and `readAccountFile`. Return the values and the room identifier. Store nothing and do not close the room: the caller does.
7. In the definition `SCRIPTED`, add `renew` with a script that reads `refresh_token` from the file with `bun -e`, sends it to `http://accounts.test/token` with `curl -s -f`, and writes the new file; `refreshReusable` is `false`. In `claude-definition.ts`, use the facts `renewCommand` and `renewVariables`, with `false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-32 LGN-35: the renewal runs in a separate room in memory` | `tests/e2e/login-renewal.test.ts` | In the mode `hang` of the account destination, `inspect` of the container with the label `mindhead.renews=scripted` shows the type `tmpfs` for `/home/agent` and `/workspace`, no volume, and no label `mindhead.workspace`. |
| `LGN-36: the refresh token is in the room before the command` | same | A definition whose `renew.command` is `["sh", "-c", "sha256sum .scripted/account.json; exit 1"]` gives `failure` `refused`. `externalText` has the SHA-256 of the original file. |
| `LGN-32: a login without a refresh token opens no room` | `src/controller/logins/renew-login.test.ts` | The result is `failure` `no_refresh_token`, and a stand-in for `Rooms` got no `open`. |
| `LGN-36: no engine command has the refresh token` | same | With `makeFakeEngine` and a random refresh token, no `argv` of `calls()` contains it. |

**Acceptance**

```sh
bun test src/controller/logins/renew-login.test.ts
bun test tests/e2e/login-renewal.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The answer of the command reaches the log only without the text of a token.

**Common mistakes.** A refresh token can operate only one time. Do not repeat a renewal whose result is not known without a read of the room file.

### M3-S8-T02 Refuse incorrect renewal files

- Size: small
- Depends on: M3-S8-T01
- Implements: LGN-37, LGN-41
- Read: docs/specs/agents/logins.md section 4 "Renewal"
- Files: create `src/controller/logins/check-renewal.ts`; create `src/controller/logins/check-renewal.test.ts`
- Gives:
  - `checkRenewal` in `src/controller/logins/check-renewal.ts`: `checkRenewal(current: { login: StoredLogin; values: LoginValues }, next: RenewedAccount, refreshReusable: boolean): Outcome<RenewedAccount, "other_account" | "earlier_expiry" | "bad_file">`
- Uses:
  - `RenewedAccount` in `src/controller/logins/renew-login.ts`: `type RenewedAccount = { values: LoginValues; account?: string; expiresAt?: number }` (M3-S8-T01)
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }` (M3-S7-T02)
  - `startAccountServer` in `src/testing/account-server.ts`: `startAccountServer(options?: { port?: number; mode?: AccountMode }): Promise<AccountServer>` (M3-S7-T04)
  - `runRenewal` in `src/controller/logins/renew-login.ts`: `runRenewal(controller: Controller, login: StoredLogin, hostId: string): Promise<{ room?: string; result: Outcome<RenewedAccount, "refused" | "bad_file" | "no_refresh_token" | RoomRefusal> }>` (M3-S8-T01)

**Goal.** New credentials replace the original only if they belong to the same account and do not end earlier.

**Steps**
1. Export the pure function `checkRenewal`. If the record of the current login has `account`, the new one must be the same text. A different or absent account gives `failure("other_account", "The renewal gave the account <new or \"not known\">, expected <current>.")` (LGN-37).
2. If the new `expiresAt` is before the current one, give `failure("earlier_expiry", "The new access ends at <ISO time>, before the present end <ISO time>.")` (LGN-41). The same time is accepted.
3. An absent `expiresAt` in the new values gives `bad_file` if the current login has one. An empty access token gives `bad_file`.
4. For new values without a refresh token, or with an empty one: with `refreshReusable` `true`, take the current refresh token into the result, else give `bad_file`.
5. A current login without an account accepts the new values, and the result has the new account.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-37: files of a different account are refused` | `src/controller/logins/check-renewal.test.ts` | The current account is `person@example.test`. The answer of `startAccountServer` in the mode `other-account` gives `failure` with `other_account` and a text that starts with `The renewal gave the account `, ends with `, expected person@example.test.` and contains no token. New values without an account give the same failure. |
| `LGN-41: a token that ends 30 seconds earlier is refused` | same | An `expiresAt` 30000 ms before the current one gives `earlier_expiry`. The same time and a time 1 ms later give `success`. |
| `LGN-37: a login without an account accepts the files` | same | The result is `success` with `account` `person@example.test`. |
| `LGN-41: an incomplete answer is refused` | same | An absent `expiresAt`, an empty access token, and an absent refresh token with `refreshReusable` `false` each give `bad_file`. With `true`, the result has the current refresh token. |

**Acceptance**

```sh
bun test src/controller/logins/check-renewal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function has no default for an absent time.

### M3-S8-T03 Store the renewed login and then send it

- Size: medium
- Depends on: M3-S8-T02
- Implements: LGN-38, LGN-39
- Read: docs/build/conventions.md section 5.4
- Files: change `src/controller/logins/renew-login.ts`; change `src/shared/records/credentials.ts`; change `src/controller/logins/login-view.ts`; change `src/controller/logins/renew-login.test.ts`; change `tests/e2e/login-renewal.test.ts`
- Gives:
  - `renewLogin` in `src/controller/logins/renew-login.ts`: `renewLogin(controller: Controller, loginId: string, hostId: string): Promise<Outcome<{ expiresAt?: number }, string>>`
  - `LoginRecord` in `src/shared/records/credentials.ts`: `type LoginRecord = { id: string; provider: string; name: string; account?: string; expiresAt?: number; at: number; revision: number; renewedAt?: number; problem?: { cause: string; at: number }; toSend?: boolean } // also group, projects, harnesses, without, gitOnly, git, valueRef of M3-S7-T02`
- Uses:
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `Rooms.removeOld` in `src/controller/logins/room.ts`: `removeOld(): Promise<Outcome<true>>` (M3-S7-T04b)
  - `runRenewal` in `src/controller/logins/renew-login.ts`: `runRenewal(controller: Controller, login: StoredLogin, hostId: string): Promise<{ room?: string; result: Outcome<RenewedAccount, "refused" | "bad_file" | "no_refresh_token" | RoomRefusal> }>` (M3-S8-T01)
  - `checkRenewal` in `src/controller/logins/check-renewal.ts`: `checkRenewal(current: { login: StoredLogin; values: LoginValues }, next: RenewedAccount, refreshReusable: boolean): Outcome<RenewedAccount, "other_account" | "earlier_expiry" | "bad_file">` (M3-S8-T02)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `Controller.loginChanges` in `src/controller/components/start-controller.ts`: `controller.loginChanges: LoginChanges` (M3-S7-T08b)
  - `Controller.rooms` in `src/controller/components/start-controller.ts`: `controller.rooms: Rooms` (M3-S7-T04b)
  - `Controller.problems` in `src/controller/components/start-controller.ts`: `problems: Problems` (M0-S4-T08)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `loginViews` in `src/controller/logins/login-view.ts`: `loginViews(controller: Controller): Promise<Login[]>` (M3-S7-T03)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `credentialCopyKind` in `src/shared/records/credentials.ts`: `const credentialCopyKind: RecordKind<CredentialCopyRecord>` (M0-S3-T07)

**Goal.** The new original is on the disk before a workspace gets a copy, the room goes away after each try, and the person learns of a failure one time.

**Steps**
1. In `credentials.ts` of the records, add `renewedAt`, `problem` and `toSend` to the login record (addition to the specification).
2. Export `renewLogin`. It runs through `runOperation` with a new identifier, the method `login.renew` and the login as the object. Two calls for one login at the same time get the same promise.
3. The sequence is: `runRenewal`, `checkRenewal`, `save` of the store of credentials with the new values, the account, `expiresAt`, `renewedAt` and `toSend: true`, then `sendToAll` for the workspaces with a record of `credentialCopyKind` for this login, then `toSend: false` (LGN-38). A failed `save` sends no copy.
4. If the result of the command is `unknown` and the room still answers, read its account file one time. A correct new file counts as the result. After each try, also after a `Bug`, call `rooms.close` (LGN-39). An `unknown` of `close` leaves the room to `removeOld`.
5. After a failed try, store `problem` in the record and keep all other fields. Raise the problem `login-renewal:<login id>:<cause>` with the name, the cause, the time at which the access ends and the next step `mindhead login <provider>`. The same key gives no second message. A success ends the problem and removes `problem`.
6. In `login-view.ts`, fill `renewedAt` and `problem`. At a start of the controller, `LoginChanges` sends the present list to each workspace; set `toSend` to `false` after it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-38: the original is stored before the copies go out` | `src/controller/logins/renew-login.test.ts` | A stand-in for `LoginChanges` reads the login file when `sendToAll` is called: it has the new access token. With a stand-in that throws, the record still has `toSend` `true`. |
| `LGN-38: a failed renewal changes no login` | same | `runRenewal` with `refused`: the bytes of the login file are the same, `sendToAll` has no call, and `problem.cause` is `refused`. |
| `LGN-39: a failure tells the person one time` | same | Three tries with `refused` give one entry in `controller.problems.present()`. A try with `other_account` gives a second one. |
| `LGN-39: the room is removed after each try` | `tests/e2e/login-renewal.test.ts` | After a renewal in the mode `ok` and one in the mode `refuse`, `ps -a --filter label=mindhead.renews` prints nothing. |

**Acceptance**

```sh
bun test src/controller/logins/renew-login.test.ts
bun test tests/e2e/login-renewal.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The original login stays in use after a failed renewal until its end.

### M3-S8-T04 Schedule renewals before the expiration

- Size: small
- Depends on: M3-S8-T03
- Implements: LGN-29, LGN-30, LGN-31
- Read: nothing more
- Files: create `src/controller/logins/renewal-schedule.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/logins/renewal-schedule.test.ts`
- Gives:
  - `RenewalSchedule` in `src/controller/logins/renewal-schedule.ts`: `class RenewalSchedule { constructor(deps: { clock: Clock; logins: () => StoredLogin[]; renew: (loginId: string) => Promise<Outcome<unknown, string>> }); start(): void; stop(): void }`
  - `renewalTime` in `src/controller/logins/renewal-schedule.ts`: `renewalTime(issuedAt: number, expiresAt: number): number`
- Uses:
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `renewLogin` in `src/controller/logins/renew-login.ts`: `renewLogin(controller: Controller, loginId: string, hostId: string): Promise<Outcome<{ expiresAt?: number }, string>>` (M3-S8-T03)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)

**Goal.** The controller examines all accounts each minute and starts a renewal at the correct time.

**Steps**
1. Export `RENEWAL_CHECK_MS = 60_000 // LGN-29`, `RENEWAL_LEAD_MAX_MS = 3 * 86_400_000 // LGN-30` and `RENEWAL_RETRY_MS = 60 * 60_000 // LGN-31`.
2. Export the pure function `renewalTime`: `expiresAt` minus the lesser of `RENEWAL_LEAD_MAX_MS` and half of `expiresAt - issuedAt`. `issuedAt` is the field `at` of the login record, which the store sets at each save of new values.
3. Export `RenewalSchedule`. `start` does the first check at once and each next one 60 seconds after the last one on the given `Clock`.
4. A check calls `renew` for each login of the group `models` with an `expiresAt` whose renewal time is not after the present time. Skip a login that a renewal uses now, or whose last scheduled try was less than `RENEWAL_RETRY_MS` before. Keep these times in memory (LGN-31).
5. A throw or a `failure` for one login does not stop the check of the others. A login without `expiresAt` gets no renewal.
6. In `start-controller.ts`, start it with `renewLogin` and the host `local`, and stop it with the controller. M3-S8-T05 selects the host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-30: a renewal comes before the expiration by the smaller lead` | `src/controller/logins/renewal-schedule.test.ts` | `renewalTime(0, 2 * 86_400_000)` is `86_400_000`, and `renewalTime(0, 10 * 86_400_000)` is `7 * 86_400_000`. |
| `LGN-29: the check runs every 60 seconds` | same | After `start`, `logins` has 1 call. After five times `advance(60_000)` it has 6 calls, and after `advance(59_999)` still 6. |
| `LGN-31: a failed try waits 60 minutes` | same | `renew` gives `failure`. It has 1 call after 59 minutes and 2 calls after 60 minutes. |
| `LGN-29: one bad login does not stop the check` | same | `renew` throws for the first of two logins. It has a call for the second one in the same check. |

**Acceptance**

```sh
bun test src/controller/logins/renewal-schedule.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The schedule uses no `setInterval` and no real time in the tests.
- [ ] A login with only a long token causes no renewal and no message.

### M3-S8-T05 Select the host for a renewal

- Size: medium
- Depends on: M3-S8-T04
- Implements: LGN-33, LGN-34
- Read: docs/specs/agents/logins.md section 3, the term "eligible host"
- Files: create `src/controller/logins/renewal-host.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/api/logins.ts`; change `src/controller/logins/calls.ts`; create `src/controller/logins/renewal-host.test.ts`
- Gives:
  - `selectRenewalHost` in `src/controller/logins/renewal-host.ts`: `selectRenewalHost(hosts: readonly { id: string; name: string; state: string; logins: boolean }[]): Outcome<string, "no_eligible_host">`
  - `renewOnSelectedHost` in `src/controller/logins/renewal-host.ts`: `renewOnSelectedHost(controller: Controller, loginId: string): Promise<Outcome<{ expiresAt?: number }, string>>`
  - `login.renew` in `src/shared/api/logins.ts`: `login.renew({ id: string }): null`
- Uses:
  - `renewLogin` in `src/controller/logins/renew-login.ts`: `renewLogin(controller: Controller, loginId: string, hostId: string): Promise<Outcome<{ expiresAt?: number }, string>>` (M3-S8-T03)
  - `RenewalSchedule` in `src/controller/logins/renewal-schedule.ts`: `class RenewalSchedule { constructor(deps: { clock: Clock; logins: () => StoredLogin[]; renew: (loginId: string) => Promise<Outcome<unknown, string>> }); start(): void; stop(): void }` (M3-S8-T04)
  - `hostPermitsLogins` in `src/controller/logins/select-credentials.ts`: `hostPermitsLogins(store: Store, hostId: string): boolean` (M3-S7-T12)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `Controller.hosts` in `src/controller/components/start-controller.ts`: `hosts: HostService` (M1-S2-T15b)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>` (M3-S7-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `Controller.problems` in `src/controller/components/start-controller.ts`: `problems: Problems` (M0-S4-T08)

**Goal.** A renewal runs on the local host if it is eligible, else on the first other host that permits logins.

**Steps**
1. Export the pure function `selectRenewalHost`. A host is eligible if its state is `online` and `logins` is `true`. It gives `local` if that host is eligible (LGN-33), else the first eligible host in the sequence of the list (LGN-34).
2. Without an eligible host, give `failure("no_eligible_host", "No host can renew the login: <name> is <state>, account logins <on or off>; ...")` with each host.
3. Export `renewOnSelectedHost`. It makes the list from the records of `hostKind`, `Controller.hosts` and `hostPermitsLogins`. An unknown state is not `online`. After a selection it calls `renewLogin`. A `no_eligible_host` raises the same problem as a failed renewal and opens no room.
4. Do not try a second host for the same refresh token after a room on the first host started its command.
5. In `start-controller.ts`, give `RenewalSchedule` this function. Define `login.renew` with the class `external`; its handler waits for the result. A `failure` gives `provider-refused` with the message, and an unknown login gives `object-not-known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-33: the local host is first` | `src/controller/logins/renewal-host.test.ts` | With the eligible hosts `a`, `b` and `local` in this sequence, the result is `local`. |
| `LGN-34: the first eligible remote host is next` | same | With `local` `offline`, `a` `online` with `logins` `false`, and `b` and `c` eligible, the result is `b`. The same comes with `local` `online` and `logins` `false`. |
| `LGN-34: a host with an unknown state is not selected` | same | With `local` in the state `not_known` alone, the result is `failure` `no_eligible_host`, and the message is `No host can renew the login: local is not_known, account logins on`. |

**Acceptance**

```sh
bun test src/controller/logins/renewal-host.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function does not read the load of the hosts.

### M3-S8-T06 Keep secrets with their range

- Size: medium
- Depends on: none
- Implements: PRJ-31, PRJ-32, PRJ-33
- Secondary: PRJ-19
- Read: docs/specs/controller/projects.md section 4.6 with table 4; docs/specs/interfaces/server-interface.md table 25, the rows `secret.set` and `secret.delete`
- Files: create `src/controller/projects/secrets.ts`; create `src/shared/api/secrets.ts`; create `src/controller/projects/secret-calls.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/logins/credential-store.ts`; create `src/controller/projects/secrets.test.ts`; create `src/controller/projects/secret-calls.test.ts`
- Gives:
  - `SecretScope` in `src/shared/api/secrets.ts`: `type SecretScope = string // a project identifier, or "*" for all projects`
  - `StoredSecret` in `src/controller/projects/secrets.ts`: `type StoredSecret = { scope: SecretScope; name: string; value: Secret; changedAt: number }`
  - `checkSecretName` in `src/controller/projects/secrets.ts`: `checkSecretName(name: string): Outcome<true, "bad_name" | "reserved_name">`
  - `Secrets` in `src/controller/projects/secrets.ts`: `interface Secrets { all(): Promise<Outcome<StoredSecret[], "not_readable">>; set(by: ActionCaller, scope: SecretScope, name: string, value: string): Promise<Outcome<{ at: number }, SecretRefusal>>; delete(by: ActionCaller, scope: SecretScope, name: string): Promise<Outcome<true, SecretRefusal>> }`
  - `SecretRefusal` in `src/controller/projects/secrets.ts`: `type SecretRefusal = "person_only" | "bad_name" | "reserved_name" | "empty" | "no_project" | "absent" | CredentialRefusal`
  - `KeyStore.secretKeys` in `src/controller/logins/credential-store.ts`: `secretKeys(): Promise<Outcome<string[], "not_readable">>`
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets`
  - `secret.set` in `src/shared/api/secrets.ts`: `secret.set({ scope: SecretScope; name: string; value: string }): { name: string; scope: SecretScope; at: number }`
  - `secret.delete` in `src/shared/api/secrets.ts`: `secret.delete({ scope: SecretScope; name: string }): { workspaces: string[] }`
  - `secretHandlers` in `src/controller/projects/secret-calls.ts`: `secretHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }` (M3-S7-T02)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `CredentialRefusal` in `src/controller/logins/credential-store.ts`: `type CredentialRefusal = "not_readable" | "not_writable" | "store_refused"` (M3-S7-T02)
  - `secretKind` in `src/shared/records/credentials.ts`: `const secretKind: RecordKind<SecretRecord>` (M0-S3-T07)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService` (M1-S5-T15)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)

**Goal.** A person can store a secret with a permitted name for one project or for all projects, and no client gets the value back.

**Steps**
1. In `secrets.ts`, export `checkSecretName`. A name that does not match `^[A-Za-z_][A-Za-z0-9_]*$` gives `bad_name`. Reserved are `PATH`, `HOME`, `USER`, `SHELL`, `TERM`, `BASH_ENV`, `ENV`, `DOCKER_HOST`, `CONTAINER_HOST`, `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`, each name that starts with `LD_` or `MINDHEAD_`, and `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and `ALL_PROXY` in capital or small letters.
2. Export `openSecrets`. `set` calls `onlyPerson(by, "secret.set")` first (PRJ-19), then `checkSecretName`, then `parseSecret` for the value: an empty one gives `empty` (PRJ-32). A project that does not exist gives `no_project`.
3. The value goes into the key file under the key `secret <scope> <name>`. A scope and a name have no space, thus the key has one meaning. In `credential-store.ts`, `keys.names()` leaves out each key with a space, and `secretKeys` gives the keys that start with `secret `. Write the file first, then the record of `secretKind` with the change time; its `range` is the scope, and `all` for `*`.
4. `all` gives the value of each key of `secretKeys`. A value without a record has `changedAt` 0.
5. `delete` removes the record and then the value. A secret that is not there gives `absent`.
6. In `src/shared/api/secrets.ts`, define `secret.set` and `secret.delete` with the class `record`. In `secret-calls.ts`, export `secretHandlers` and add it to `productHandlers`. The caller of a handler is `{ kind: "person" }`. `workspaces` is `[]` until M3-S8-T11.
7. Map `bad_name`, `reserved_name` and `empty` to `parameter-not-valid`, `no_project` and `absent` to `object-not-known`, `not_readable` to `file-not-readable` and `not_writable` to `file-not-writable`. The message has the name and never the value. In `state.ts`, add the list `secret` with `name`, `scope` and `at` only (PRJ-33).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-31 PRJ-32: bad names and an empty value are refused` | `src/controller/projects/secrets.test.ts` | `1A` and `A-B` give `bad_name`; `PATH`, `LD_PRELOAD`, `MINDHEAD_X` and `https_proxy` give `reserved_name`; `A` with an empty value gives `empty`. The key file is not there. |
| `PRJ-31: two scopes with one name are separate` | same | Set `KEY` for two projects and for `*`. `all()` has three values. After `delete` for the first project it has the other two. |
| `PRJ-19: a secret from an agent is refused` | same | `set` and `delete` with `{ kind: "agent", workspaceId: "0123456789" }` give `failure` `person_only`, and the bytes of the key file stay the same. |
| `PRJ-33: no answer of the server has the value` | `src/controller/projects/secret-calls.test.ts` | Set a secret with a random text through `serveController` and `fetch`, and set one with a bad name. The bodies of the two answers and of `state` do not contain the text. `state` has the name, the scope and `at`. |

**Acceptance**

```sh
bun test src/controller/projects/secrets.test.ts src/controller/projects/secret-calls.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A validation error of the server does not quote the parameter `value`.

**Out of scope.** The limits (M3-S8-T07). The damaged file (M3-S8-T08). The request of a real agent for a change of a setting: the agent command has no such request (M5-S1).

### M3-S8-T07 Apply the limits for secrets

- Size: small
- Depends on: M3-S8-T06
- Implements: PRJ-64, PRJ-65, PRJ-66
- Read: docs/specs/controller/projects.md sections 4.6 and 5 "Secrets", also the text below PRJ-65
- Files: create `src/controller/projects/secret-limits.ts`; change `src/controller/projects/secrets.ts`; create `src/controller/projects/secret-limits.test.ts`
- Gives:
  - `checkSecretLimits` in `src/controller/projects/secret-limits.ts`: `checkSecretLimits(all: readonly StoredSecret[], change: StoredSecret, projects: readonly { id: string; name: string }[], harnesses: readonly KnownHarness[]): Outcome<true, "too_many" | "too_large" | "total_too_large">`
  - `usedNames` in `src/controller/projects/secret-limits.ts`: `usedNames(harness: KnownHarness): Set<string>`
- Uses:
  - `StoredSecret` in `src/controller/projects/secrets.ts`: `type StoredSecret = { scope: SecretScope; name: string; value: Secret; changedAt: number }` (M3-S8-T06)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService` (M1-S5-T15)

**Goal.** A secret that breaks a limit is refused when the person sets it, and the message has the limit.

**Steps**
1. In `secret-limits.ts`, export `MAX_SECRETS_PER_PROJECT = 100 // PRJ-64`, `MAX_SECRET_BYTES = 65_536 // PRJ-64` and `MAX_WORKSPACE_SECRET_BYTES = 1_048_576 // PRJ-66`. The size of a secret is the number of bytes of its name and its value in UTF-8.
2. Export `usedNames`: the names of `secrets` of the definition, and `keyVariable` and `variable` of each entry of `accounts`.
3. Export the pure function `checkSecretLimits`. It puts the change in the place of the secret with the same scope and name. Above 100 secrets of the project, the message is `A project can have at most 100 secrets. <project> has 100.` A secret above the size gives `A secret can have at most 64 KiB, with its name. <name> has <n> bytes.`
4. For the total, calculate each pair of a project and a harness: the secrets of the project, and those of all projects with a name in `usedNames`. For one name in the two, count only that of the project (PRJ-37). Above the limit, the message is `The secrets of one workspace can have at most 1 MiB. <project> with <harness> has <n> bytes.`
5. A change for all projects examines each project, also a project without a secret. A change to a smaller size of a secret that is there is always accepted.
6. In `secrets.ts`, call it in `set` before the write. A refusal gives `failure` with its reason, and the server maps the three reasons to `parameter-not-valid`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-64 PRJ-65: 100 secrets are accepted and one more is refused` | `src/controller/projects/secret-limits.test.ts` | Through `set`, 100 secrets are accepted, one of them with exactly 65536 bytes with its name. The secret 101 gives `too_many`, and a value with 1 more byte gives `too_large`. The bytes of the key file are the same after the two. |
| `PRJ-65 PRJ-66: the total of 1 MiB is examined for each project and harness` | same | Secrets of 1024000 bytes for a project and one of 24576 bytes for `*` with the name `SCRIPTED_KEY` are accepted. The same with 24577 bytes gives `total_too_large` with `The secrets of one workspace can have at most 1 MiB. <project name> with scripted has 1048577 bytes.` |
| `PRJ-66: a secret of all projects that no harness uses does not count` | same | A secret of 65536 bytes for `*` with the name `UNUSED` does not refuse a secret of the project at the limit. |
| `PRJ-65: a smaller value is accepted above the limit` | same | With 101 secrets in the list `all`, a smaller value for one of them gives `success`. |

**Acceptance**

```sh
bun test src/controller/projects/secret-limits.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each of the three limits is one named constant.

### M3-S8-T08 Refuse to work with a damaged secret file

- Size: small
- Depends on: M3-S8-T06
- Implements: PRJ-39, PRJ-40
- Read: docs/build/conventions.md section 5.1
- Files: change `src/controller/projects/secrets.ts`; change `src/controller/logins/harness-environment.ts`; change `src/controller/logins/credential-store.ts`; create `src/controller/projects/secrets-damaged.test.ts`; create `tests/e2e/secrets.test.ts`
- Gives: none
- Uses:
  - `checkSecretName` in `src/controller/projects/secrets.ts`: `checkSecretName(name: string): Outcome<true, "bad_name" | "reserved_name">` (M3-S8-T06)
  - `Secrets` in `src/controller/projects/secrets.ts`: `interface Secrets { all(): Promise<Outcome<StoredSecret[], "not_readable">>; set(by: ActionCaller, scope: SecretScope, name: string, value: string): Promise<Outcome<{ at: number }, SecretRefusal>>; delete(by: ActionCaller, scope: SecretScope, name: string): Promise<Outcome<true, SecretRefusal>> }` (M3-S8-T06)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `buildHarnessEnvironment` in `src/controller/logins/harness-environment.ts`: `buildHarnessEnvironment(controller: Controller, harness: KnownHarness, workspace: WorkspaceRecord): Promise<Outcome<{ variables: Record<string, Secret>; hasAccountToken: boolean }, "not_readable" | "no_credential">>` (M3-S7-T03b)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }` (M3-S7-T02)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)

**Goal.** A key file that the controller cannot read stops the start of a harness and is never overwritten.

**Steps**
1. In `credential-store.ts`, each function of `KeyStore` reads the keys of the file first. A key that starts with `secret ` and does not have a scope and a name that `checkSecretName` permits, or that has an empty value, makes the full file `not_readable`. Do not drop this secret in silence. The message is `The key file <path> is not readable: <cause>.` and has no part of its contents.
2. In `harness-environment.ts`, call `all` for each harness, also for one that uses no key. A `failure` refuses the start (PRJ-39) with the message of `all` and the next step `Correct the file or put back a backup, then start the agent again.`
3. In `secrets.ts`, `set` and `delete` call `all` first, give the same `failure` and write nothing, also no record. `set` and `delete` of `KeyStore` do the same through step 1 (PRJ-40).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-39: no harness starts with a damaged file` | `tests/e2e/secrets.test.ts` | Start a workspace. Write `{"a":` into the key file and run `mindhead launch`. The exit code is 1, the output has the path of the key file, and the workspace has no new agent run. |
| `PRJ-40: a damaged file stays the same` | `src/controller/projects/secrets-damaged.test.ts` | With the text `{"a":`, with a key `secret * 1A`, and with a directory in the place of the file, `set`, `delete` and `keys.set` give `failure` `not_readable`. The SHA-256 of the two files stays the same. |
| `PRJ-39: a corrected file has its effect at the next start` | same | After the correction of the file, `buildHarnessEnvironment` of the same controller gives `success`. |

**Acceptance**

```sh
bun test src/controller/projects/secrets-damaged.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path gives an empty list for an unreadable file.

### M3-S8-T09 Give each workspace its secrets

- Size: medium
- Depends on: M3-S8-T08, M3-S8-T07, M3-S8-T05
- Implements: PRJ-35, PRJ-36, PRJ-37
- Secondary: PRJ-66, PRJ-19
- Read: docs/specs/controller/projects.md section 4.6
- Files: create `src/controller/projects/select-secrets.ts`; change `src/controller/logins/harness-environment.ts`; change `src/controller/lifecycle/calls.ts`; change `src/shared/records/projects.ts`; create `src/controller/projects/select-secrets.test.ts`; change `tests/e2e/secrets.test.ts`
- Gives:
  - `selectSecrets` in `src/controller/projects/select-secrets.ts`: `selectSecrets(input: { secrets: readonly StoredSecret[]; projectId: string; harness: KnownHarness }): { environment: Record<string, Secret>; leftOut: string[] }`
  - `workspaceSecrets` in `src/controller/projects/select-secrets.ts`: `workspaceSecrets(controller: Controller, workspaceId: string, terminal: string): Promise<Outcome<Record<string, Secret>, "not_readable">>`
  - `WorkspaceRecord.secretsGiven` in `src/shared/records/projects.ts`: `secretsGiven?: { terminal: string; name: string; scope: SecretScope; changedAt: number }[]`
- Uses:
  - `StoredSecret` in `src/controller/projects/secrets.ts`: `type StoredSecret = { scope: SecretScope; name: string; value: Secret; changedAt: number }` (M3-S8-T06)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `usedNames` in `src/controller/projects/secret-limits.ts`: `usedNames(harness: KnownHarness): Set<string>` (M3-S8-T07)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `buildHarnessEnvironment` in `src/controller/logins/harness-environment.ts`: `buildHarnessEnvironment(controller: Controller, harness: KnownHarness, workspace: WorkspaceRecord): Promise<Outcome<{ variables: Record<string, Secret>; hasAccountToken: boolean }, "not_readable" | "no_credential">>` (M3-S7-T03b)
  - `terminal.shell` in `src/shared/api/terminals.ts`: `terminal.shell({ id: string }): TerminalInfo` (M3-S2-T13)
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T08)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A harness and a shell get the secrets of their project, and a secret for all projects only if the harness uses its name.

**Steps**
1. In `select-secrets.ts`, export the pure function `selectSecrets`. Take each secret with the scope of this project (PRJ-35). Add a secret of `*` only if its name is in `usedNames` (PRJ-36). If the two have the name, the value of the project counts (PRJ-37). `leftOut` is `[]` until M3-S8-T10.
2. Export `workspaceSecrets`. It calls `all` and `selectSecrets` for the project and the harness of the workspace. It then writes `secretsGiven` for this terminal into the workspace record: the names, the scopes and the change times, never a value or a hash of a value.
3. In `projects.ts` of the records, add `secretsGiven` (addition to the specification).
4. In `harness-environment.ts`, add the result for the terminal `agent`. If a secret and a selected credential have the same name, the secret has priority: first that of the project, then that of all projects, then the login or the key.
5. In the handler of `terminal.shell` in `calls.ts`, give the result for the terminal as `env` of `term.open`. A `failure` opens no shell and gives `file-not-readable` with the message of `all`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-35 PRJ-36 PRJ-37: each harness gets its values` | `tests/e2e/secrets.test.ts` | Set `SCRIPTED_KEY` for project A and for `*`, `ONLY_A` for A and `UNUSED` for `*`. The prompt `$ echo "[$SCRIPTED_KEY][$ONLY_A][$UNUSED]"` prints `[a][only][]` in A and `[all][][]` in B. |
| `PRJ-66: a harness starts with 1 MiB of secrets` | same | With 16 secrets whose sizes have the sum 1048576 bytes, the prompt `$ env \| wc -c` prints a number above 1048576. |
| `PRJ-19: a real agent cannot set a secret` | same | The prompt `$ echo x \| mindhead secret set FROM_AGENT; echo "code=$?"` prints a `code=` that is not `code=0`, and `all()` has no `FROM_AGENT`. |
| `PRJ-37: the project value has priority` | `src/controller/projects/select-secrets.test.ts` | For a name only in the project, only in `*` with a used name, and in the two, `environment` has the value of the project, of `*` and of the project. |
| `PRJ-35: a project that is not known gives no secret` | same | With the project `absent` and a secret of a different project, `environment` is `{}`. |

**Acceptance**

```sh
bun test src/controller/projects/select-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The container configuration of the workspace has none of the names or values.

### M3-S8-T09b Give the setup command the secrets

- Size: small
- Depends on: M3-S8-T09
- Implements: none
- Secondary: PRJ-35, PRJ-39
- Read: docs/specs/controller/projects.md section 4.6
- Files: change `src/controller/lifecycle/setup-command.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/lifecycle/setup-secrets.test.ts`; change `tests/e2e/secrets.test.ts`
- Gives:
  - `StartExtras` in `src/controller/lifecycle/start-steps.ts`: `type StartExtras = { ruleSources?(workspaceId: string): Promise<Outcome<RuleSources, string>>; secrets?(workspaceId: string, terminal: string): Promise<Outcome<Record<string, Secret>, string>> }`
  - `runSetupCommand` in `src/controller/lifecycle/setup-command.ts`: `runSetupCommand(context: StartContext, secrets?: StartExtras["secrets"]): Promise<Outcome<true>>`
- Uses:
  - `StartExtras` in `src/controller/lifecycle/start-steps.ts`: `type StartExtras = { ruleSources?(workspaceId: string): Promise<Outcome<RuleSources, string>> }` (M3-S7-T14)
  - `runSetupCommand` in `src/controller/lifecycle/setup-command.ts`: `runSetupCommand(context: StartContext): Promise<Outcome<true>>` (M2-S7-T10)
  - `workspaceSecrets` in `src/controller/projects/select-secrets.ts`: `workspaceSecrets(controller: Controller, workspaceId: string, terminal: string): Promise<Outcome<Record<string, Secret>, "not_readable">>` (M3-S8-T09)
  - `setupCommandStart` in `src/shared/setup-command.ts`: `setupCommandStart(command: string): { argv: string[]; directory: string; terminal: string }` (M1-S5-T14b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The setup command of a project gets the secrets of this project through the workspace link.

**Steps**
1. In `start-steps.ts`, add the optional function `secrets` to `StartExtras`. The step `setup` gives it to `runSetupCommand`.
2. In `setup-command.ts`, call it with the terminal of `setupCommandStart` before `term.open`, and give the values as `env` of the request. Without the function, `env` stays as it is. Only this place calls `reveal()` for them.
3. A `failure` ends the start with its message, and sends no `term.open`. Then the mark in `lifecycle.setup` stays absent: call the function before the mark `started` is stored.
4. In `start-controller.ts`, `secrets` of the part `extras` calls `workspaceSecrets`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-35: the setup command gets the secrets of the project` | `tests/e2e/secrets.test.ts` | The setup command `printf %s "$ONLY_A" > /workspace/x` gives a file with the text `only`. |
| `PRJ-39: no setup command runs without its secrets` | `src/controller/lifecycle/setup-secrets.test.ts` | `makeLifecycleBench` gets one step `setup` in `steps`. It calls `runSetupCommand` for a project with a setup command and a function that gives `failure("not_readable", "x")`. The start fails with the message `x`, `received()` has no `term.open`, and `lifecycle.setup` is absent. |

**Acceptance**

```sh
bun test src/controller/lifecycle/setup-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No value of a secret is in the workspace record or in an engine command.

### M3-S8-T10 Omit project secrets on a host with the policy off

- Size: medium
- Depends on: M3-S8-T09b
- Implements: PRJ-60, PRJ-62
- Read: docs/specs/controller/projects.md section 4.6
- Files: change `src/controller/projects/select-secrets.ts`; change `src/shared/api/workspaces.ts`; change `src/shared/api/secrets.ts`; change `src/controller/projects/secret-calls.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/projects/select-secrets.test.ts`; change `tests/e2e/secrets.test.ts`
- Gives:
  - `selectSecrets` in `src/controller/projects/select-secrets.ts`: `selectSecrets(input: { secrets: readonly StoredSecret[]; projectId: string; harness: KnownHarness; hostLogins: boolean }): { environment: Record<string, Secret>; leftOut: string[] }`
  - `secretsNotSent` in `src/controller/projects/select-secrets.ts`: `secretsNotSent(controller: Controller, projectId: string, harnessId: string, hostId: string): Promise<Outcome<string[], "not_readable">>`
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace & { secretsNotSent?: string[] }`
  - `secret.left` in `src/shared/api/secrets.ts`: `secret.left({ projectId: string; harness?: string; hostId?: string }): { host: string; names: string[] }`
- Uses:
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `usedNames` in `src/controller/projects/secret-limits.ts`: `usedNames(harness: KnownHarness): Set<string>` (M3-S8-T07)
  - `hostPermitsLogins` in `src/controller/logins/select-credentials.ts`: `hostPermitsLogins(store: Store, hostId: string): boolean` (M3-S7-T12)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `secretHandlers` in `src/controller/projects/secret-calls.ts`: `secretHandlers(controller: Controller): Map<string, Handler>` (M3-S8-T06)
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T08)
  - `workspaceSecrets` in `src/controller/projects/select-secrets.ts`: `workspaceSecrets(controller: Controller, workspaceId: string, terminal: string): Promise<Outcome<Record<string, Secret>, "not_readable">>` (M3-S8-T09)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `StoredSecret` in `src/controller/projects/secrets.ts`: `type StoredSecret = { scope: SecretScope; name: string; value: Secret; changedAt: number }` (M3-S8-T06)

**Goal.** A host that the person does not trust gets only the secrets that the harness needs, and the answer has the names of the others.

**Steps**
1. In `selectSecrets`, with `hostLogins: false`, take from the secrets of the project only those whose names are in `usedNames` (PRJ-60). Each other name of the project goes into `leftOut`, in alphabetical sequence. `workspaceSecrets` gives `hostPermitsLogins` of the host of the workspace. This is thus also the rule for the setup command and a shell.
2. Export `secretsNotSent`: `leftOut` for a project, a harness and a host.
3. Give the result of `workspace.create` the field `secretsNotSent` (PRJ-62, addition to the specification). It is absent if the list is empty. The function behind the handler gives the same field to an agent request; M5-S1 uses it.
4. If the secrets are not readable, `workspace.create` gives `file-not-readable` and makes no record.
5. Define `secret.left` with the class `read`, for a client that shows the names before a start (addition to the specification). Without `harness` or `hostId`, use the defaults of the project. `host` is the name of the host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-60: with the policy off only the key of the harness goes to the host` | `tests/e2e/secrets.test.ts` | Set the policy of `local` to off. The project has `SCRIPTED_KEY` and `ONLY_A`. The prompt `$ echo "[$SCRIPTED_KEY][$ONLY_A]"` prints `[a][]`. |
| `PRJ-62: a start returns the omitted names` | `src/controller/projects/select-secrets.test.ts` | On `benchController` with the policy off, the result of the handler of `workspace.create` has `secretsNotSent` `["ONLY_A"]`, and its JSON text does not contain the value. With the policy on, the field is absent. |
| `PRJ-60: a policy that is not known counts as off` | same | With a host that has no record, `secretsNotSent` gives `["ONLY_A"]`. |

**Acceptance**

```sh
bun test src/controller/projects/select-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The answers contain names only.

**Out of scope.** The agent command that prints this answer (M5-S1).

### M3-S8-T10b Show the omitted secrets before a start

- Size: small
- Depends on: M3-S8-T10
- Implements: PRJ-61
- Read: docs/specs/controller/projects.md section 4.6
- Files: change `src/cli/commands/workspaces.ts`; create `src/cli/commands/omitted-secrets.test.ts`
- Gives:
  - `printOmittedSecrets` in `src/cli/commands/workspaces.ts`: `printOmittedSecrets(client: ApiClient, params: { projectId: string; harness?: string; hostId?: string }, context: CliContext): Promise<Outcome<true, ErrorCode>>`
- Uses:
  - `secret.left` in `src/shared/api/secrets.ts`: `secret.left({ projectId: string; harness?: string; hostId?: string }): { host: string; names: string[] }` (M3-S8-T10)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace & { secretsNotSent?: string[] }` (M3-S8-T10)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)

**Goal.** The person knows which secrets are absent before a workspace starts on a host with the policy off.

**Steps**
1. In `workspaces.ts`, export `printOmittedSecrets`. It calls `secret.left` and prints on standard error `These secrets do not go to <host>, because its login policy is off: <names with commas>`. An empty list prints nothing.
2. `mindhead new` calls it immediately before `workspace.create` (PRJ-61). `mindhead start`, `mindhead restart` and `mindhead launch` call it before their change, with the project, the harness and the host of the workspace from `state`.
3. If the call gives a `failure` or an `unknown`, print its error, send no change, and exit with 1, or with 2 for `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-61: the client shows the omitted secrets before the start` | `src/cli/commands/omitted-secrets.test.ts` | `RecordingTarget` answers `secret.left` with `{ host: "build", names: ["ONLY_A", "Z"] }`. Standard error of `new "x" --project p` has `These secrets do not go to build, because its login policy is off: ONLY_A, Z`, and the calls are `secret.left` and then `workspace.create`. |
| `PRJ-61: an empty list prints nothing` | same | With `names` `[]`, standard error is empty, and `workspace.create` is sent. |
| `PRJ-61: no start without the names` | same | With `failure("file-not-readable", ...)`, the exit code is 1, and `workspace.create` is not sent. The same holds for `launch` and its change. |

**Acceptance**

```sh
bun test src/cli/commands/omitted-secrets.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The notice contains names only.

### M3-S8-T11 List the workspaces with an old secret value

- Size: medium
- Depends on: M3-S8-T10
- Implements: PRJ-38
- Read: nothing more
- Files: create `src/controller/projects/old-secrets.ts`; change `src/controller/projects/secret-calls.ts`; change `src/shared/api/secrets.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/projects/old-secrets.test.ts`; change `tests/e2e/secrets.test.ts`
- Gives:
  - `workspacesWithOldValue` in `src/controller/projects/old-secrets.ts`: `workspacesWithOldValue(controller: Controller, scope: SecretScope, name: string): { workspaceId: string; terminals: string[] | "not_known" }[]`
  - `secret.set` in `src/shared/api/secrets.ts`: `secret.set({ scope: SecretScope; name: string; value: string }): { name: string; scope: SecretScope; at: number; old: OldValue[] }`
  - `secret.delete` in `src/shared/api/secrets.ts`: `secret.delete({ scope: SecretScope; name: string }): { workspaces: string[]; old: OldValue[] }`
  - `OldValue` in `src/shared/api/secrets.ts`: `type OldValue = { workspaceId: string; name: string; terminals: string[] | "not_known" }`
- Uses:
  - `isAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `isAgentTerminal(terminal: string): boolean` (M3-S3-T02c)
  - `secretKind` in `src/shared/records/credentials.ts`: `const secretKind: RecordKind<SecretRecord>` (M0-S3-T07)
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `WorkspaceRecord.secretsGiven` in `src/shared/records/projects.ts`: `secretsGiven?: { terminal: string; name: string; scope: SecretScope; changedAt: number }[]` (M3-S8-T09)
  - `SecretScope` in `src/shared/api/secrets.ts`: `type SecretScope = string // a project identifier, or "*" for all projects` (M3-S8-T06)
  - `secretHandlers` in `src/controller/projects/secret-calls.ts`: `secretHandlers(controller: Controller): Map<string, Handler>` (M3-S8-T06)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `restartWorkspace` in `src/controller/lifecycle/restart.ts`: `restartWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "running" }, string>>` (M2-S8-T02)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** After a change of a secret, the person sees which running workspaces still have the old value.

**Steps**
1. In `old-secrets.ts`, export `workspacesWithOldValue`. For each workspace with the state `running`, compare the entries of `secretsGiven` for this scope and name with the present record of `secretKind`. No value is read. An entry with an earlier `changedAt`, or without a present secret, is an old value.
2. Count only an entry whose terminal still runs in `terminals()` of `statusOf`. An entry with the terminal `agent` counts for each terminal for which `isAgentTerminal` is `true`, and is shown as `agent`. Without an open link, the terminals are `not_known`, and the workspace is in the list. It is never omitted.
3. A new secret that no process has is not an old value.
4. In `secret-calls.ts`, give the answers of the two methods the field `old` with the name of each workspace (addition to the specification), and fill `workspaces` of `secret.delete` with the same identifiers.
5. In `state.ts`, give each workspace the field `oldSecrets` with the names of its old values. It is absent if there is none.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-38: a changed secret shows the workspace until its restart` | `tests/e2e/secrets.test.ts` | Start a workspace of a project with the secret `ONLY_A` and set a new value. `old` has the workspace with `terminals` `["agent"]`, and `oldSecrets` is `["ONLY_A"]`. After `restartWorkspace`, the field is absent. |
| `PRJ-38: a deleted secret also shows the workspace` | `src/controller/projects/old-secrets.test.ts` | After `secret.delete`, `old` has the workspace that got the value. |
| `PRJ-38: an unknown process list is shown as not known` | same | On `benchController`, after `close` of `links` for the workspace, the entry has `terminals` `not_known`. |
| `PRJ-38: a shell with the old value counts` | same | With an entry for the terminal `shell-1` that still runs and a new agent run, `terminals` is `["shell-1"]`. |

**Acceptance**

```sh
bun test src/controller/projects/old-secrets.test.ts
bun test tests/e2e/secrets.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The comparison uses times and names, and no value.

### M3-S8-T12 Set and delete secrets from the command line

- Size: small
- Depends on: M3-S8-T11
- Implements: CLI-35
- Secondary: CLI-49
- Read: docs/specs/interfaces/command-line.md section 4 "Secret values and text from outside" and table 6
- Files: create `src/cli/commands/secret.ts`; change `src/cli/command.ts`; create `src/cli/commands/secret.test.ts`; create `tests/e2e/cli-secret.test.ts`
- Gives:
  - `SECRET_COMMANDS` in `src/cli/commands/secret.ts`: `const SECRET_COMMANDS: CommandSpec[]`
- Uses:
  - `secret.set` in `src/shared/api/secrets.ts`: `secret.set({ scope: SecretScope; name: string; value: string }): { name: string; scope: SecretScope; at: number; old: OldValue[] }` (M3-S8-T11)
  - `secret.delete` in `src/shared/api/secrets.ts`: `secret.delete({ scope: SecretScope; name: string }): { workspaces: string[]; old: OldValue[] }` (M3-S8-T11)
  - `OldValue` in `src/shared/api/secrets.ts`: `type OldValue = { workspaceId: string; name: string; terminals: string[] | "not_known" }` (M3-S8-T11)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>` (M3-S2-T12)
  - `refuseSecretArgument` in `src/cli/secret-input.ts`: `refuseSecretArgument(input: CommandInput, count: number): string | undefined` (M3-S2-T12)
  - `selectProject` in `src/cli/select.ts`: `selectProject(name: string, projects: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A person changes a secret only in the range that the command names, and never types the value as an argument.

**Steps**
1. In `secret.ts`, export `SECRET_COMMANDS` and add them to `COMMANDS`: `secret set <name> [--project <project>]`, `secret rm <name> [--project <project>]` and `secret`, which lists `NAME`, `RANGE` and `CHANGED` from the list `secret` of `state` (addition to the specification).
2. Without `--project`, the scope is `*`, and the command prints `Range: all projects`. With it, it prints `Range: project <name>`. There is no search for the project of the present directory.
3. `secret set` reads the value with `readSecretValue`. The function shows no characters, and without a terminal it reads all of standard input and removes one line feed at its end. `refuseSecretArgument` refuses an additional argument before any call, and the output does not contain this argument (CLI-49).
4. After a change, print for each entry of `old`: `<workspace> still has the old value. Restart it with: mindhead restart <workspace>`. For `not_known`, print `It is not known if <workspace> has the old value.`
5. `secret rm` for a range that has no such secret exits with 1, prints `<name> is not a secret of <range>. It is a secret of: <ranges>`, and deletes nothing.
6. The help of `secret set` has the example `mindhead secret set TOKEN --project web < token.txt`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-35: the deletion for one project keeps the other values` | `tests/e2e/cli-secret.test.ts` | Set `KEY` for two projects and for all projects with `runCli` and `stdin`. After `secret rm KEY --project a`, `secret --json` has the two other ranges. |
| `CLI-49: secret set uses the secret input` | `src/cli/commands/secret.test.ts` | `secret set KEY` with a random text and a line feed on standard input sends `secret.set` with the text without the line feed. In a pseudo terminal, the typed text is not in the output. |
| `CLI-49: a value in the arguments is refused` | same | `secret set KEY s3cr3t` exits with 1, the `RecordingTarget` got no call, and the output does not contain `s3cr3t`. |
| `CLI-35: the command prints its range` | same | Without `--project`, standard output has `Range: all projects`, also in a directory that is a repository of a known project. |
| `CLI-35: a range without the secret changes nothing` | same | `secret rm KEY --project a` with `KEY` only for all projects exits with 1, prints `It is a secret of: all projects`, and sends no `secret.delete`. |

**Acceptance**

```sh
bun test src/cli/commands/secret.test.ts
bun test tests/e2e/cli-secret.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The output never has the value or its length.

### M3-S8-T13 List logins and end access

- Size: small
- Depends on: M3-S8-T12
- Implements: CLI-33
- Read: docs/specs/interfaces/command-line.md section 4 table 6
- Files: change `src/cli/commands/login.ts`; change `src/cli/commands/login.test.ts`; create `tests/e2e/cli-login.test.ts`
- Gives:
  - `findLogin` in `src/cli/commands/login.ts`: `findLogin(name: string, logins: Login[]): Outcome<Login, "absent" | "ambiguous">`
- Uses:
  - `LOGIN_COMMANDS` in `src/cli/commands/login.ts`: `const LOGIN_COMMANDS: CommandSpec[]` (M3-S7-T13)
  - `Login` in `src/shared/api/logins.ts`: `type Login = { id: string; name: string; group: "models" | "git" | "other"; signedIn: boolean; account?: string; at?: number; expiresAt?: number; renewedAt?: number; problem?: string; use: "login" | "key"; harnesses: string[]; projects?: string[] | "all"; copies: CredentialPlace[] }` (M3-S7-T03)
  - `login.out` in `src/shared/api/logins.ts`: `login.out({ id: string }): { workspaces: string[] }` (M3-S7-T08b)
  - `login.renew` in `src/shared/api/logins.ts`: `login.renew({ id: string }): null` (M3-S8-T05)
  - `login.token` in `src/shared/api/logins.ts`: `login.token({ provider: string; token: string }): Login` (M3-S7-T03)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)

**Goal.** `mindhead login` tells what each credential is for, and `mindhead logout` ends its use.

**Steps**
1. In `login.ts`, `mindhead login` prints for each login: `NAME`, `GROUP`, `ACCOUNT`, `EXPIRES`, `RENEWED`, `PROJECTS`, `HARNESSES` and `COPIES`. An absent expiration time is `no known end`. A login with a `problem` has a second line with the cause and `Sign in again with: mindhead login <provider>`.
2. Below the table, print `The logins and the keys are in private files without encryption in <configuration directory>.` with the directory of the CLI settings.
3. Export `findLogin`: the login with this identifier or name. Two matches give `ambiguous` with each match, and the command then changes nothing (CLI-2).
4. `mindhead logout <name>` asks `End the access of <name>? [y/N]` on standard error; the option `--yes` omits the question. It sends `login.out` and prints `<workspace> had a copy.` for each workspace of the answer, and `It is not known if the copy is gone.` for a workspace whose route in `state` is not `ok`.
5. For each workspace that runs, print `A process of <workspace> can still have the value. Restart it with: mindhead restart <workspace>`.
6. `mindhead login renew <name>` sends `login.renew`, reads the state again and prints `The login <name> ends at <ISO time>.` or the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-33: login lists a login without its value and logout ends it` | `tests/e2e/cli-login.test.ts` | `login scripted --key` with a random value on standard input exits with 0. `login` lists `SCRIPTED_KEY` and not the value. After `logout SCRIPTED_KEY --yes`, the list does not have it, and in a new workspace the prompt `$ echo "[$SCRIPTED_KEY]"` prints `[]`. |
| `CLI-33: logout shows the workspaces that had a copy` | same | A running workspace has the file `.tool/a` of a login `tool`. The output of `logout tool --yes` has `<workspace> had a copy.`, and the file is absent in less than 30 seconds. |
| `CLI-33: a failed renewal is visible in the list` | `src/cli/commands/login.test.ts` | A login with the `problem` `refused` gives a line with `refused` and `Sign in again with: mindhead login scripted`. |
| `CLI-33: login renew prints the new end` | same | With `expiresAt` 0 in the second `state`, the output has `The login scripted ends at 1970-01-01T00:00:00.000Z.` |

**Acceptance**

```sh
bun test src/cli/commands/login.test.ts
bun test tests/e2e/cli-login.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `logout` does not claim a removal in a workspace that did not answer.
- [ ] The JSON output has no field with a private value.

### M3-S8-T14 Keep provider definitions

- Size: medium
- Depends on: M3-S8-T13
- Implements: none
- Secondary: CLI-34
- Read: docs/specs/interfaces/data-model.md section 4 table 5, the row "Provider definition"; docs/specs/interfaces/server-interface.md table 25, the rows `service.put` and `service.delete`
- Files: create `src/controller/logins/provider-definitions.ts`; change `src/shared/api/logins.ts`; change `src/controller/logins/calls.ts`; change `src/controller/logins/login-view.ts`; change `src/shared/records/credentials.ts`; create `src/controller/logins/provider-definitions.test.ts`
- Gives:
  - `putProvider` in `src/controller/logins/provider-definitions.ts`: `putProvider(controller: Controller, input: ProviderInput): Promise<Outcome<{ id: string }, "bad_address" | "bad_name" | CredentialRefusal>>`
  - `deleteProvider` in `src/controller/logins/provider-definitions.ts`: `deleteProvider(controller: Controller, id: string): Promise<Outcome<{ workspaces: string[] }, "absent" | CredentialRefusal>>`
  - `providerModels` in `src/controller/logins/provider-definitions.ts`: `providerModels(controller: Controller, projectId: string, harnessId: string): { id: string; provider: string }[]`
  - `ProviderDefinitionRecord` in `src/shared/records/credentials.ts`: `type ProviderDefinitionRecord = { id: string; name: string; protocol: string; address: string; models: string[]; projects: string[] | "all"; harnesses: string[] | "all" }`
  - `ProviderInput` in `src/shared/api/logins.ts`: `type ProviderInput = { id?: string; name: string; speaks: "chat" | "responses" | "anthropic"; url: string; models: string[]; key?: string }`
  - `service.put` in `src/shared/api/logins.ts`: `service.put(ProviderInput): { id: string; name: string; speaks: string; url: string; models: string[] }`
  - `service.delete` in `src/shared/api/logins.ts`: `service.delete({ id: string }): null`
- Uses:
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `providerDefinitionKind` in `src/shared/records/credentials.ts`: `const providerDefinitionKind: RecordKind<ProviderDefinitionRecord>` (M0-S3-T07)
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }` (M3-S7-T02)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `CredentialRefusal` in `src/controller/logins/credential-store.ts`: `type CredentialRefusal = "not_readable" | "not_writable" | "store_refused"` (M3-S7-T02)
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>` (M3-S7-T03)
  - `loginViews` in `src/controller/logins/login-view.ts`: `loginViews(controller: Controller): Promise<Login[]>` (M3-S7-T03)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)

**Goal.** The controller keeps a model service that a person added, and gives its models only to selected projects and harnesses.

**Steps**
1. In `credentials.ts` of the records, give the record of `providerDefinitionKind` the fields `projects` (a list or `all`) and `harnesses` (a list or `all`) (addition to the specification). A new provider has `all` for the two.
2. In `provider-definitions.ts`, export `putProvider`. The identifier is the given one, or the name in small letters. It must match `^[a-z0-9-]{1,31}$`; else give `bad_name`. The address must be `https` without a user name and a password. `http` is accepted only for `127.0.0.1`, `::1` and `localhost`. Else give `bad_address`.
3. The key goes into the key file with the name `provider <identifier>`: a name with a space is in no answer of `keys.names()`. `speaks` goes into `protocol`, `url` into `address`, and the other values into the record. `deleteProvider` removes the record and the key, and gives the running workspaces of its projects.
4. Export `providerModels`: the models of each provider whose `projects` has the project and whose `harnesses` has the harness.
5. Define the two methods with the class `record` and add their handlers. `loginViews` has one entry for each provider with the group `models` and `use` `key`. `login.update` with its identifier changes `projects` and `harnesses` by `projects` and `without`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-34: a provider belongs only to the shared project` | `src/controller/logins/provider-definitions.test.ts` | After `putProvider` with two models and `login.update` with `projects` `["a"]`, `providerModels` gives the two models for `a` and `[]` for `b`. |
| `CLI-34: a bad address changes nothing` | same | `http://example.test/`, `https://u:p@example.test/` and `ftp://127.0.0.1/` give `bad_address`, and the store has no provider. `http://127.0.0.1:9/` is accepted. |
| `CLI-34: the deletion removes the definition and its key` | same | After `deleteProvider`, the record is absent, and `keys.get("provider own")` is not found. |

**Acceptance**

```sh
bun test src/controller/logins/provider-definitions.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The address of a provider is in the record without a credential.

**Out of scope.** The questions to a provider about its models and prices, and the use of the key by a harness definition (M5-S7).

### M3-S8-T14b Add providers and share logins from the command line

- Size: small
- Depends on: M3-S8-T14
- Implements: CLI-34
- Read: docs/specs/interfaces/command-line.md section 4 table 6
- Files: create `src/cli/commands/login-provider.ts`; change `src/cli/command.ts`; create `src/cli/commands/login-provider.test.ts`; change `tests/e2e/cli-login.test.ts`
- Gives:
  - `LOGIN_PROVIDER_COMMANDS` in `src/cli/commands/login-provider.ts`: `const LOGIN_PROVIDER_COMMANDS: CommandSpec[]`
- Uses:
  - `service.put` in `src/shared/api/logins.ts`: `service.put(ProviderInput): { id: string; name: string; speaks: string; url: string; models: string[] }` (M3-S8-T14)
  - `service.delete` in `src/shared/api/logins.ts`: `service.delete({ id: string }): null` (M3-S8-T14)
  - `login.update` in `src/shared/api/logins.ts`: `login.update({ id: string; name?: string; use?: "login" | "key"; projects?: string[] | "all"; without?: string[]; gitOnly?: boolean }): Login` (M3-S7-T08b)
  - `findLogin` in `src/cli/commands/login.ts`: `findLogin(name: string, logins: Login[]): Outcome<Login, "absent" | "ambiguous">` (M3-S8-T13)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>` (M3-S2-T12)
  - `selectProject` in `src/cli/select.ts`: `selectProject(name: string, projects: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `Login` in `src/shared/api/logins.ts`: `type Login = { id: string; name: string; group: "models" | "git" | "other"; signedIn: boolean; account?: string; at?: number; expiresAt?: number; renewedAt?: number; problem?: string; use: "login" | "key"; harnesses: string[]; projects?: string[] | "all"; copies: CredentialPlace[] }` (M3-S7-T03)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult` (M3-S2-T04)

**Goal.** A person adds a model service of their own, removes it, and decides which projects and harnesses use it.

**Steps**
1. In `login-provider.ts`, export `LOGIN_PROVIDER_COMMANDS` and add them to `COMMANDS` before the command `login <provider>`, so that the words `add`, `remove` and `share` win.
2. `login add <name> --url <address> --models <a,b> [--speaks chat|responses|anthropic] [--key]` sends `service.put`. `--speaks` has the default `chat`. With `--key`, it reads the value with `readSecretValue`. A different value of `--speaks` is a usage error with the three permitted words.
3. `login remove <name>` asks `Delete the provider <name> and its key? [y/N]`, or takes `--yes`, and sends `service.delete`.
4. `login share <name> [--project <project>] [--for <harnesses with commas>] [--models on|off] [--off]` sends `login.update`. `--project` gives `projects` with this project added to a list, or only this project if the value was `all`. `--off` with `--project` removes it, and `--off` alone gives `[]`. `--for` gives `without` with each other harness. `--models off` gives `gitOnly: true`.
5. `login share <name>` without an option prints `Projects: <names or all>` and `Harnesses: <names or all>`, and changes nothing. For a login of the group `git`, a change prints `Each agent of <project> can use the full token.` (THR-38).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-34: login add, share and remove change a provider` | `tests/e2e/cli-login.test.ts` | `login add own --url http://127.0.0.1:9/ --models m1,m2` and `login share own --project a` exit with 0. The list `login` of `state` has `own` with `projects` `[<id of a>]`. After `login remove own --yes` it does not have `own`. |
| `CLI-34: a bad protocol sends nothing` | `src/cli/commands/login-provider.test.ts` | `--speaks other` exits with 1, the output has `chat, responses, anthropic`, and the `RecordingTarget` got no call. |
| `CLI-34: share without an option changes nothing` | same | The output has `Projects: all` and `Harnesses: all`, and no `login.update` was sent. |
| `CLI-34: a git login shows who can use it` | same | For the group `git`, `login share g --project a` prints `Each agent of a can use the full token.` |

**Acceptance**

```sh
bun test src/cli/commands/login-provider.test.ts
bun test tests/e2e/cli-login.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command takes the key as an argument.

### M3-S8-T14c Give the key of a provider to a harness

- Size: small
- Depends on: M3-S8-T14b
- Implements: none
- Secondary: CLI-34
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: change `src/controller/logins/select-credentials.ts`; change `src/controller/logins/harness-environment.ts`; create `src/controller/logins/provider-key.test.ts`
- Gives:
  - `SelectionInput` in `src/controller/logins/select-credentials.ts`: `type SelectionInput = { harness: KnownHarness; projectId: string; logins: StoredLogin[]; keyNames: string[]; hostLogins: boolean; hasModels: (loginId: string) => boolean | "not_known"; providers?: ProviderDefinitionRecord[] }`
- Uses:
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }` (M3-S7-T02)
  - `ProviderDefinitionRecord` in `src/shared/records/credentials.ts`: `type ProviderDefinitionRecord = { id: string; name: string; protocol: string; address: string; models: string[]; projects: string[] | "all"; harnesses: string[] | "all" }` (M3-S8-T14)
  - `providerDefinitionKind` in `src/shared/records/credentials.ts`: `const providerDefinitionKind: RecordKind<ProviderDefinitionRecord>` (M0-S3-T07)
  - `SelectionInput` in `src/controller/logins/select-credentials.ts`: `type SelectionInput = { harness: KnownHarness; projectId: string; logins: StoredLogin[]; keyNames: string[]; hostLogins: boolean; hasModels: (loginId: string) => boolean | "not_known" }` (M3-S7-T12)
  - `selectCredentials` in `src/controller/logins/select-credentials.ts`: `selectCredentials(input: SelectionInput): CredentialSelection` (M3-S7-T05)
  - `buildHarnessEnvironment` in `src/controller/logins/harness-environment.ts`: `buildHarnessEnvironment(controller: Controller, harness: KnownHarness, workspace: WorkspaceRecord): Promise<Outcome<{ variables: Record<string, Secret>; hasAccountToken: boolean }, "not_readable" | "no_credential">>` (M3-S7-T03b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** The key of a provider that a person added goes only to the projects and the harnesses that the person selected.

**Steps**
1. In `select-credentials.ts`, add the optional field `providers` to `SelectionInput`. For each provider whose `projects` has the project and whose `harnesses` has the harness, `selectCredentials` adds `{ name, from: { key: "provider <identifier>" } }` to `environment`.
2. The name is `MINDHEAD_PROVIDER_<IDENTIFIER>_KEY`, in capital letters and with `_` for `-` (addition to the specification). The value `all` has each project or each harness.
3. In `harness-environment.ts`, give the records of `providerDefinitionKind` as `providers`. A provider without a stored key gives no variable: it can be a service that needs none.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-34: only the shared project gets the key of a provider` | `src/controller/logins/provider-key.test.ts` | A provider `my-own` has `projects` `["a"]`. `selectCredentials` for `a` has the name `MINDHEAD_PROVIDER_MY_OWN_KEY`, and for `b` no name that starts with `MINDHEAD_PROVIDER_`. |
| `CLI-34: a provider without a key gives no variable` | same | On `startTestController`, `buildHarnessEnvironment` with a provider without a stored key gives `success` without this name. After `keys.set("provider my-own", ...)`, it has the value. |

**Acceptance**

```sh
bun test src/controller/logins/provider-key.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No answer of the server has the key.

### M3-S8-T15 Show renewal and secrets in one script

- Size: small
- Depends on: M3-S8-T14c, M3-S8-T10b
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s8.ts`; create `scripts/dev/demo-m3-s8.test.ts`
- Gives: none
- Uses:
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>` (M3-S3-T02b)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** One script shows the deliveries of the sprint with the `mindhead` command and the account server.

**Steps**
1. Make a temporary `MINDHEAD_HOME`, a controller with the scripted harness, its server, and `startAccountDestination`. Attach each new gate to it. Each step prints `STEP <n> OK: <text>`. The script exits with 1 at the first step that fails.
2. Step 1: sign in to `scripted`, start a workspace with the scripted harness, and print the expiration time. Step 2: run `mindhead login renew scripted`, print the new expiration time, and compare the SHA-256 of the access token in the login file with that in the workspace.
3. Step 3: set the mode `refuse` and renew two times. Print the number of the messages for the person (1) and the line of `mindhead login` with the cause.
4. Step 4: set `SCRIPTED_KEY` for the project and for all projects from standard input, start a workspace with the prompt `$ printf %s "$SCRIPTED_KEY" | wc -c`, and print the length. Step 5: change the secret and print the line with `still has the old value`.
5. Step 6: set the login policy off and print the line of `mindhead new` with the omitted secrets. Step 7: run `mindhead logout scripted --yes` and print that the login file has no entry `scripted`.
6. At the end, also after a failure, remove all objects of the demonstration, and print `M3-S8 DEMO PASSED` as the last line only after seven steps.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the demonstration prints no secret value` | `scripts/dev/demo-m3-s8.test.ts` | The text of the script has no `reveal()` inside a call of `console.log`, and no text that matches `sk-[A-Za-z0-9]`. |

**Acceptance**

```sh
bun test scripts/dev/demo-m3-s8.test.ts
bun scripts/dev/demo-m3-s8.ts
bun run check
```

Expected: `1 pass`, `0 fail`; seven lines that start with `STEP`, and the last line `M3-S8 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume or network of its controller.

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
