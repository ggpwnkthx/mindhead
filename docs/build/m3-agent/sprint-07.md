# M3-S7 Logins

Milestone: M3 agent
Sprint: M3-S7
Depends on: M3-S6
Requirements: LGN 1-5, 8-28, 40, 42-46; HST 39-40, 54-55; LNK 30
Specifications: docs/specs/agents/logins.md, docs/specs/hosts/hosts.md, docs/specs/interfaces/link-messages.md
Tasks: 21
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

- D1: The original credentials stay on the machine of the person in two files with the mode `0600` (M3-S7-T02, M3-S7-T04c).
- D2: A workspace gets a credential copy without the refresh token (M3-S7-T05, M3-S7-T06, M3-S7-T10b).
- D3: The transfer to a workspace goes through the link, replaces complete files, and removes what is no longer selected (M3-S7-T03b, M3-S7-T07, M3-S7-T08, M3-S7-T08b, M3-S7-T09).
- D4: A host has a login policy, a new remote host has the policy off, and a change to off stops the harness processes with account tokens (M3-S7-T11, M3-S7-T12, M3-S7-T12b).
- D5: The stand-in `account-server` gives the sign-in in the tests (M3-S7-T03c, M3-S7-T04, M3-S7-T04b).
- D6: A person signs in, imports and lists logins with `mindhead login` (M3-S7-T13), and the gate permits the hosts of the harness and its logins (M3-S7-T14).

## Tasks

### M3-S7-T01 Read the account facts of Claude Code

- Size: small
- Depends on: none
- Implements: none
- Read: docs/specs/agents/logins.md section 4 "Account sign-in and keys"; docs/build/conventions.md section 6.7 (this card contacts a public server)
- Files: change `src/controller/harnesses/claude-facts.json`; change `src/controller/harnesses/claude-facts.ts`; change `scripts/dev/read-claude-facts.sh`; change `src/controller/harnesses/claude-facts.test.ts`
- Gives:
  - `ClaudeFactName` in `src/controller/harnesses/claude-facts.ts`: `type ClaudeFactName // also "signInCommand", "statusCommand", "longTokenCommand", "renewCommand", "renewVariables", "credentialFields" and "accountIdentity"`
- Uses:
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T` (M3-S6-T01)
  - `claudeFacts` in `src/controller/harnesses/claude-facts.ts`: `const claudeFacts: { version: string; readAt: string; values: Record<ClaudeFactName, { value: unknown; source: "help" | "run" | "documentation" }> }` (M3-S6-T01)
  - `src/controller/harnesses/claude-facts.json`: `{ "version": "<x.y.z>", "readAt": "<ISO date>", "values": { "<name>": { "value": ..., "source": "help" | "run" | "documentation" } } }` (M3-S6-T01)
  - `scripts/dev/read-claude-facts.sh`: `sh scripts/dev/read-claude-facts.sh <version>` (M3-S6-T01)

**Goal.** The one facts file of Claude Code also has the values for sign-in, the credential file and the renewal, each with its source.

**Steps**
1. Add the names of this card below `values` of `claude-facts.json`, each with `value` and `source`. Use the version that the file has, and change no other value. Add the 7 new names to the list of names in the first test of `claude-facts.test.ts`.
2. Write with the source `documentation`: `signInCommand` `["claude", "auth", "login"]`; `statusCommand` `["claude", "auth", "status"]`; `longTokenCommand` `["claude", "setup-token"]`; `renewCommand` `["claude", "auth", "login"]`; `renewVariables` `{ "refresh": "CLAUDE_CODE_OAUTH_REFRESH_TOKEN", "scopes": "CLAUDE_CODE_OAUTH_SCOPES" }`. Examine each command in the help output.
3. In `read-claude-facts.sh`, add the option `--shell` after the version. After the installation it opens `sh` in the container in place of the prints.
4. In this shell, search the installed program with `grep -a -o 'claudeAiOauth.\{300\}'`. Write `credentialFields` with the source `run`: `{ "entry", "access", "refresh", "expires", "scopes" }`. The candidates are `claudeAiOauth`, `accessToken`, `refreshToken`, `expiresAt` and `scopes`.
5. Show that the names are correct: in an empty home directory, write the file of the fact `credentials` with random values and an expiration time one hour ahead in milliseconds, and run `claude auth status`. It must print that a person is signed in. If not, repeat with seconds. Add `"expiresUnit"` `ms` or `s` to `credentialFields`.
6. Read which field of the JSON of `claude auth status` gives the account identity. Write its name as `accountIdentity` with the source `run`. If it is not there without a real account, write the value `null` and a question into the file "docs/build/questions.md".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the account facts are complete` | `src/controller/harnesses/claude-facts.test.ts` | `claudeFacts.values` has the 7 names of steps 2 to 6. `credentialFields` has six texts, and `expiresUnit` is `ms` or `s`. `accountIdentity` is a text or `null`. |

**Acceptance**

```sh
bun test src/controller/harnesses/claude-facts.test.ts
MINDHEAD_ALLOW_PUBLIC=1 sh scripts/dev/read-claude-facts.sh "$(python3 -c 'import json;print(json.load(open("src/controller/harnesses/claude-facts.json"))["version"])')" | head -1
bun run check
```

Expected: `3 pass`, `0 fail`; a line that starts with the version of the facts file; exit code 0.

**Done when**
- [ ] The file has no token, no address of an account and no value of a real sign-in.
- [ ] Each name that step 4 could not find is a question in the file "docs/build/questions.md".

**Common mistakes.** Do not sign in with a real account. The random values are sufficient for the form of the file.

### M3-S7-T02 Keep logins and keys in private files

- Size: medium
- Depends on: M3-S7-T01
- Implements: LGN-1, LGN-2
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person" table 9; docs/build/conventions.md section 5.2
- Files: create `src/controller/logins/credential-store.ts`; change `src/shared/records/credentials.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/components/private-values.ts`; create `src/controller/logins/credential-store.test.ts`
- Gives:
  - `GitAccount` in `src/shared/records/credentials.ts`: `type GitAccount = { host: string; user: string }`
  - `LoginRead` in `src/controller/logins/credential-store.ts`: `type LoginRead = Promise<Outcome<Found<LoginValues>, "not_readable">>`
  - `LoginRecord` in `src/shared/records/credentials.ts`: `type LoginRecord = { id: string; provider: string; name: string; group: "models" | "git" | "other"; account?: string; projects: string[] | "all"; harnesses: string[]; without: string[]; gitOnly: boolean; git?: GitAccount; expiresAt?: number; at: number; revision: number; valueRef: ValueRef }`
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }`
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }`
  - `CredentialStore` in `src/controller/logins/credential-store.ts`: `interface CredentialStore { logins(): StoredLogin[]; values(id: string): LoginRead; save(login: NewLogin, values?: LoginValues): Promise<Outcome<StoredLogin, CredentialRefusal>>; removeLogin(id: string): Promise<Outcome<true, CredentialRefusal>>; keys: KeyStore }`
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }`
  - `NewLogin` in `src/controller/logins/credential-store.ts`: `type NewLogin = { id: string; providerId: string; record: Omit<LoginRecord, "id" | "provider" | "revision" | "valueRef" | "at"> }`
  - `CredentialRefusal` in `src/controller/logins/credential-store.ts`: `type CredentialRefusal = "not_readable" | "not_writable" | "store_refused"`
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore`
  - `openCredentialStore` in `src/controller/logins/credential-store.ts`: `openCredentialStore(deps: { directories: MindheadDirectories; store: Store; clock: Clock; ids: IdSource; registry: SecretRegistry }): CredentialStore`
  - `PrivateValues.keys` in `src/controller/components/private-values.ts`: `keys(): Promise<Outcome<string[], PrivateValuesRefusal>>`
- Uses:
  - `LoginRecord` in `src/shared/records/credentials.ts`: `type LoginRecord = { id: string; provider: string; name: string; projects: string[] | "all"; harnesses: string[]; expiresAt?: number; revision: number; valueRef: ValueRef }` (M0-S3-T07)
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `openPrivateValues` in `src/controller/components/private-values.ts`: `openPrivateValues(path: string, registry: SecretRegistry): PrivateValues` (M0-S4-T12)
  - `PrivateValues` in `src/controller/components/private-values.ts`: `interface PrivateValues { get(key: string): Promise<Outcome<Found<Secret>, PrivateValuesRefusal>>; set(key: string, value: Secret): Promise<Outcome<true, PrivateValuesRefusal>>; delete(key: string): Promise<Outcome<true, PrivateValuesRefusal>> }` (M0-S4-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `loginKind` in `src/shared/records/credentials.ts`: `const loginKind: RecordKind<LoginRecord>` (M0-S3-T07)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `SecretRegistry` in `src/controller/diagnostics/redact.ts`: `interface SecretRegistry { add(secret: Secret): void; redact(text: string): string }` (M0-S4-T03)
  - `Controller.registry` in `src/controller/components/start-controller.ts`: `registry: SecretRegistry` (M0-S4-T03)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)

**Goal.** One module reads and writes the login file and the key file, and no other code opens them.

**Steps**
1. In `credentials.ts` of the records, extend the schema of `loginKind` to `LoginRecord`. The new fields `group`, `account`, `without`, `gitOnly`, `git` and `at` have no private value. The key stays `[id, provider]`. A model account has the provider identifier as its login identifier.
2. In `credential-store.ts`, export `openCredentialStore`. It opens `controllerFiles(directories).loginFile` and `keyFile` with `openPrivateValues`. In the login file, each key is a login identifier, and its value is the JSON text of the `LoginValues`. In the key file, each key is the name of an environment variable. In `private-values.ts`, add `keys`, the names of the file, for `names`.
3. `values`, `keys.names` and `keys.get` read the file at each call. A file that is `not_readable` or `damaged` gives `failure("not_readable", ...)`, never an empty answer. An absent file has no values. Each write then also gives `not_readable` and changes nothing.
4. `save` writes the values first and then the record. With `values`, `revision` goes up by 1 from 1, and `at` is the present time. Without `values`, only the record changes, and the two stay.
5. `removeLogin` removes the record first and then the values. Give each token and each file text of read `LoginValues` to `registry.add`, so that no log has it.
6. Put the changes in one sequence (a promise chain), so that two changes at the same time lose nothing. In `start-controller.ts`, make `controller.credentials`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-1 LGN-2: logins and keys are in two files with the mode 0600` | `src/controller/logins/credential-store.test.ts` | Save an account login and a key with random values. The two files of `controllerFiles` have the mode `0600`, and each has only its own value, also if a file with the mode `0644` was there before. |
| `LGN-1: an unreadable login file is not an empty file` | same | Write `{"a":` into the login file. `values("a")` and `save` give `failure` `not_readable`, and the bytes of the file stay the same. |
| `LGN-1: the store has no private value` | same | After a save, no file of the state directory and no log line contains the access token or the refresh token. |
| `LGN-2: two changes at the same time are both kept` | same | Two calls of `keys.set` without an `await` between them leave the two names in `keys.names()`. |

**Acceptance**

```sh
bun test src/controller/logins/credential-store.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each private value has the type `Secret` outside this module.
- [ ] No other file below `src/controller/logins/` opens the two files.

**Out of scope.** The limits and the secret ranges of project secrets (M3-S8).

### M3-S7-T03 Store a key by a call

- Size: medium
- Depends on: M3-S7-T02
- Implements: none
- Secondary: LGN-2
- Read: docs/specs/interfaces/server-interface.md table 25, the row `login.token`, and table 16, the row `Login`
- Files: create `src/shared/api/logins.ts`; create `src/controller/logins/calls.ts`; create `src/controller/logins/login-view.ts`; change `src/controller/server-interface/state.ts`; change `src/testing/scripted-harness/definition.ts`; create `src/controller/logins/calls.test.ts`
- Gives:
  - `Login` in `src/shared/api/logins.ts`: `type Login = { id: string; name: string; group: "models" | "git" | "other"; signedIn: boolean; account?: string; at?: number; expiresAt?: number; renewedAt?: number; problem?: string; use: "login" | "key"; harnesses: string[]; projects?: string[] | "all"; copies: CredentialPlace[] }`
  - `CredentialPlace` in `src/shared/api/logins.ts`: `type CredentialPlace = { workspaceId: string; hostId: string }`
  - `login.token` in `src/shared/api/logins.ts`: `login.token({ provider: string; token: string }): Login`
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>`
  - `loginViews` in `src/controller/logins/login-view.ts`: `loginViews(controller: Controller): Promise<Login[]>`
  - `keyNameOf` in `src/controller/logins/login-view.ts`: `keyNameOf(harnesses: KnownHarness[], provider: string): Found<string>`
- Uses:
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }` (M3-S7-T02)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }` (M3-S3-T01)
  - `credentialCopyKind` in `src/shared/records/credentials.ts`: `const credentialCopyKind: RecordKind<CredentialCopyRecord>` (M0-S3-T07)
  - `SCRIPTED` in `src/testing/scripted-harness/definition.ts`: `const SCRIPTED: BuiltInHarness` (M3-S3-T02b)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)

**Goal.** A client stores a key for a provider, and no answer contains its value.

**Steps**
1. In `src/shared/api/logins.ts`, export the schema and the type `Login` of table 16 of Server interface, and define `login.token` with `defineMethod`, the class `record` and the result `Login`.
2. In `login-view.ts`, export `keyNameOf`: the first name of `secrets` of the first harness whose identifier is the provider, or whose `accounts` has the provider. Else it is `ABSENT` (addition to the specification: the parameter `provider` can be a harness identifier).
3. Export `loginViews`: one entry for each stored login, and one for each stored key with the provider as `id`, `group` `models`, `use` `key` and `signedIn` `true`. The `name` of a key is the name of its variable. `copies` comes from the records of `credentialCopyKind`. `problem` is `The key file is not readable.` for a file that is not readable. No entry has a value.
4. In `calls.ts`, export `loginHandlers` with the handler of `login.token`. An empty token or a token with a line feed gives `parameter-not-valid`. An unknown provider gives `object-not-known`. `not_readable` gives `file-not-readable`, and `not_writable` gives `file-not-writable`. Add the handlers to `productHandlers`.
5. In `state.ts`, put `loginViews` into the list `login` of the objects of `state`.
6. In the definition `SCRIPTED`, add `secrets` `["SCRIPTED_KEY"]`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-2: a key is stored under the name of its variable` | `src/controller/logins/calls.test.ts` | `login.token` with the provider `scripted` and a random token gives `success`, and `keys.get("SCRIPTED_KEY")` has the token. |
| `LGN-2: the answers have no key` | same | The JSON text of the result of `login.token` and of the list `login` of `state` does not contain the token. |
| `LGN-2: a provider that is not known is refused` | same | The provider `absent` gives `failure` `object-not-known`, and the key file is not there. |

**Acceptance**

```sh
bun test src/controller/logins/calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The parameter `token` is in no log line: the registry of secret values has it before the first use.

### M3-S7-T03b Send a key to the harness through the link

- Size: small
- Depends on: M3-S7-T03
- Implements: LGN-22, LGN-23
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/harness-environment.ts`; change `src/controller/harnesses/start-agent.ts`; create `src/controller/logins/harness-environment.test.ts`; create `tests/e2e/login-keys.test.ts`
- Gives:
  - `buildHarnessEnvironment` in `src/controller/logins/harness-environment.ts`: `buildHarnessEnvironment(controller: Controller, harness: KnownHarness, workspace: WorkspaceRecord): Promise<Outcome<{ variables: Record<string, Secret>; hasAccountToken: boolean }, "not_readable" | "no_credential">>`
- Uses:
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `KeyStore` in `src/controller/logins/credential-store.ts`: `interface KeyStore { names(): Promise<Outcome<string[], "not_readable">>; get(name: string): Promise<Outcome<Found<Secret>, "not_readable">>; set(name: string, value: Secret): Promise<Outcome<true, CredentialRefusal>>; delete(name: string): Promise<Outcome<true, CredentialRefusal>> }` (M3-S7-T02)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `login.token` in `src/shared/api/logins.ts`: `login.token({ provider: string; token: string }): Login` (M3-S7-T03)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A stored key reaches the process of the harness through the workspace link, and the engine never sees it.

**Steps**
1. In `harness-environment.ts`, export `buildHarnessEnvironment`. In this card it gives each stored key whose name is in `secrets` of the definition, and `hasAccountToken` `false`. An absent key is an absent variable and not an empty one.
2. In `start-agent.ts`, call it before `term.open` and add the values to the field `env` of the request. This is the only place that calls `reveal()` for them.
3. A `failure` refuses the start with `start-refused` and the message `The key file is not readable. Correct or remove it, then start the agent again.` Do not start the harness without the key.
4. Do not write a key into the configuration of a container, a label, a build argument, the stored settings of the workspace or a log line. The log of the link has the names of the variables only.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-22: a key goes to the harness process through the link` | `tests/e2e/login-keys.test.ts` | Store a random value for `SCRIPTED_KEY`. Start a workspace with the prompt `$ printenv SCRIPTED_KEY`. `waitForText` finds the value. |
| `LGN-23: the container configuration has no key` | same | `inspect` of each container of the workspace contains neither the value nor the text `SCRIPTED_KEY`. |
| `LGN-22: an unreadable key file refuses the start` | `src/controller/logins/harness-environment.test.ts` | `startTestController` has a link to a test supervisor, and a copy of its controller has the scripted definition in `harnesses`. With the text `{` in the key file, `startAgent` gives `failure` `start-refused`, and `received()` has no `term.open`. |
| `LGN-23: the log shows no key` | same | After a start with the log level `debug`, no log file contains the value, and one line has the name `SCRIPTED_KEY`. |

**Acceptance**

```sh
bun test src/controller/logins/harness-environment.test.ts
bun test tests/e2e/login-keys.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `reveal()` of a key is in `start-agent.ts` only.

### M3-S7-T03c Find the images of a harness on a host

- Size: small
- Depends on: M3-S7-T03b
- Implements: none
- Secondary: HRN-25
- Read: nothing more
- Files: change `src/controller/harnesses/version-selection.ts`; create `src/controller/harnesses/harness-images.test.ts`
- Gives:
  - `harnessImages` in `src/controller/harnesses/version-selection.ts`: `harnessImages(controller: Controller, harness: KnownHarness, hostId: string): Promise<Outcome<{ workspace: string; helper: string }, "no_image">>`
- Uses:
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>` (M3-S6-T11)
  - `ensureVersionImages` in `src/controller/harnesses/version-image.ts`: `ensureVersionImages(deps: VersionImageDeps, hostId: string, harness: KnownHarness, version: string, custom?: StoredCustomImage): Promise<Outcome<VersionImages, VersionImageRefusal>>` (M3-S6-T05b)
  - `Controller.versionImages` in `src/controller/components/start-controller.ts`: `controller.versionImages: VersionImageDeps` (M3-S6-T09)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A container that belongs to no project, for example a room for a sign-in, gets the images of its harness.

**Steps**
1. In `version-selection.ts`, export `harnessImages`. For a harness with `npm`, it calls `selectVersion`. Its `images` calls `ensureVersionImages` with `controller.versionImages` and without a custom image. The result has `workspace` and `helper` of the selected images.
2. For a harness without `npm`, get the host with `hostOf` and the build values with `images(host)` of `controller.versionImages`. Then call `ensureWorkspaceImages` with `builder` of it, the host identifier, the engine of the host and the two parts of the values.
3. A `failure` of one of these calls gives `failure("no_image", <its message>)`, with its `externalText`. An `unknown` stays `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-25: a harness with a package gets the images of its version` | `src/controller/harnesses/harness-images.test.ts` | On `startTestController`, `controller.versionImages` of a copy of the controller has a stand-in for `builder`. With a current version, the names are those of the images with this version. Without one, the result is `failure` `no_image`. |
| `HRN-25: a harness without a package gets the normal images` | same | For the definition `shell`, the stand-in got no request of the type `harness`, and the two names are those that it gave for `workspace` and `helper`. |
| `HRN-25: an engine without an answer is not an absent image` | same | The stand-in gives `unknown("timeout", ...)`. The result is `unknown`. |

**Acceptance**

```sh
bun test src/controller/harnesses/harness-images.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function starts no container.

### M3-S7-T04 Make the account server and the account elements

- Size: small
- Depends on: M3-S7-T03c
- Implements: none
- Read: docs/specs/agents/harnesses.md table 1, the rows "Credentials" and "Sign-in"; docs/build/conventions.md sections 6.5 and 7
- Files: create `src/testing/account-server.ts`; change `src/shared/harness-definition.ts`; change `src/testing/scripted-harness/definition.ts`; create `src/testing/account-server.test.ts`
- Gives:
  - `AccountElement` in `src/shared/harness-definition.ts`: `type AccountElement = { variable?: string; file?: { path: string; entry?: string; fields: { access: string; refresh?: string; expires?: string; account?: string } }; needsRefresh: boolean; keyVariable?: string }`
  - `SignInElement` in `src/shared/harness-definition.ts`: `type SignInElement = { command: string[] }`
  - `startAccountServer` in `src/testing/account-server.ts`: `startAccountServer(options?: { port?: number; mode?: AccountMode }): Promise<AccountServer>`
  - `AccountServer` in `src/testing/account-server.ts`: `interface AccountServer { url: string; setMode(mode: AccountMode): void; requests(): { grant: "code" | "refresh"; at: number }[]; stop(): Promise<void> }`
  - `AccountMode` in `src/testing/account-server.ts`: `type AccountMode = "ok" | "refuse" | "hang" | "other-account" | "earlier-expiry"`
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>`
- Uses:
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `SCRIPTED` in `src/testing/scripted-harness/definition.ts`: `const SCRIPTED: BuiltInHarness` (M3-S3-T02b)
  - `HarnessDefinition` in `src/shared/harness-definition.ts`: `type HarnessDefinition // z.infer of harnessDefinitionSchema: the names and types of table 10 of docs/specs/interfaces/data-model.md; only id is not optional` (M0-S3-T13)

**Goal.** A test has a sign-in service that gives and renews random tokens, and the scripted harness signs in to it.

**Steps**
1. In `harness-definition.ts`, give the elements a form (addition to the specification: table 10 of Data model has only "object"): `accounts` is a map from a provider identifier to an `AccountElement`, and "signIn" is a map from a provider identifier to a `SignInElement`.
2. In `account-server.ts`, export `startAccountServer` on `127.0.0.1`. `POST /token` with a form body `code=<any text>` or `refresh_token=<token>` gives JSON with `access_token`, `refresh_token`, `expires_in` (3600) and `account` (`person@example.test`). The tokens are random. A refresh token that it did not give or that was used one time gives status 400.
3. The modes: `refuse` gives status 400 with `{ "error": "invalid_grant" }`; `hang` never answers; `other-account` gives the account `other@example.test`; `earlier-expiry` gives `expires_in` 60. `POST /mode` with the name sets the mode, and `GET /requests` gives the list, without a token.
4. The file is also a program: `bun account-server.js --port <n>`. Export `startAccountDestination`, which runs the program, built with `Bun.build`, in a container of the same kind as `startTestDestination`, with the alias `accounts.test` and the port 80. `attach` connects a gate to its network.
5. In the definition `SCRIPTED`, add `accounts` `{ scripted: { variable: "SCRIPTED_TOKEN", file: { path: ".scripted/account.json", fields: { access: "access_token", refresh: "refresh_token", expires: "expires_at", account: "account" } }, needsRefresh: false } }` and `domains` `["accounts.test"]`.
6. Add the element "signIn" with `{ scripted: { command: ["sh", "-c", <script>] } }`. The script prints `code> `, reads one line, sends it with `curl -s -f -d "code=$line" http://accounts.test/token`, and writes the answer, with `expires_at` in milliseconds in place of `expires_in`, to `$HOME/.scripted/account.json`. It prints `signed in` or `sign-in refused`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a refresh token operates one time` | `src/testing/account-server.test.ts` | A code gives a refresh token. Its first use gives status 200 and two new tokens, and its second use gives status 400. |
| `the modes of the account server have their effect` | same | `refuse` gives 400, `other-account` gives the account `other@example.test`, `earlier-expiry` gives `expires_in` 60, and in `hang` a `fetch` with `AbortSignal.timeout(100)` is rejected. |
| `the definition accepts the account elements` | same | `harnessDefinitionSchema` accepts the definition of `SCRIPTED`, and refuses it with `needsRefresh` removed. |

**Acceptance**

```sh
bun test src/testing/account-server.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each token of the server is random, and `requests()` has none.

### M3-S7-T04b Open a room for a sign-in

- Size: medium
- Depends on: M3-S7-T04
- Implements: none
- Secondary: LGN-3
- Read: docs/specs/agents/logins.md section 4; docs/specs/interfaces/data-model.md table 11, the rows of a room
- Files: create `src/controller/logins/room.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/components/workspace-access.ts`; create `tests/e2e/login-room.test.ts`
- Gives:
  - `Rooms` in `src/controller/logins/room.ts`: `interface Rooms { open(input: RoomInput): Promise<Outcome<Room, RoomRefusal>>; get(id: string): Found<Room>; link(id: string): Found<WorkspaceLink>; exec(id: string, argv: string[], stdin?: Uint8Array): Promise<Outcome<CommandOutput>>; close(id: string): Promise<Outcome<true>> }`
  - `Rooms.removeOld` in `src/controller/logins/room.ts`: `removeOld(): Promise<Outcome<true>>`
  - `RoomInput` in `src/controller/logins/room.ts`: `type RoomInput = { hostId: string; harness: KnownHarness; providerId: string; purpose: "sign-in" | "renewal"; command: string[]; env?: Record<string, Secret>; files?: Record<string, Secret> }`
  - `Room` in `src/controller/logins/room.ts`: `type Room = { id: string; provider: string; name: string; hostId: string; state: "making" | "open" | "done" | "failed"; terminal: string; cause?: string; gate: string; container: string; network: string }`
  - `RoomRefusal` in `src/controller/logins/room.ts`: `type RoomRefusal = "host_not_online" | "no_image" | "not_started"`
  - `Controller.rooms` in `src/controller/components/start-controller.ts`: `controller.rooms: Rooms`
  - `openRooms` in `src/controller/logins/room.ts`: `openRooms(controller: Controller): Rooms`
- Uses:
  - `harnessImages` in `src/controller/harnesses/version-selection.ts`: `harnessImages(controller: Controller, harness: KnownHarness, hostId: string): Promise<Outcome<{ workspace: string; helper: string }, "no_image">>` (M3-S7-T03c)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>` (M2-S3-T01b)
  - `createGate` in `src/controller/network-access/gate-container.ts`: `createGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S3-T03)
  - `ensureOutNetwork` in `src/controller/network-access/gate-container.ts`: `ensureOutNetwork(engine: HostEngine, ids: IdSource): Promise<Outcome<true, NetworkReason>>` (M2-S3-T03)
  - `gateRules` in `src/controller/network-access/rule-sources.ts`: `gateRules(mode: "public" | "allowlist", sources: RuleSources): Outcome<GateRules, "bad_rule">` (M2-S3-T09)
  - `proxyVariables` in `src/controller/network-access/workspace-access.ts`: `proxyVariables(gateAddress: string | undefined): Record<string, string>` (M2-S3-T10)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `SUPERVISOR_COMMAND` in `src/controller/containers/main-container.ts`: `const SUPERVISOR_COMMAND: readonly string[] = ["tini", "--", "/opt/mindhead/bin/mindhead", "supervisor"]` (M2-S5-T05b)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** A person signs in in a temporary container that has no data of a project and no other login.

**Steps**
1. In `room.ts`, export `openRooms`, and make `controller.rooms` in `start-controller.ts`. `open` makes a room identifier of 10 random hexadecimal digits and three objects with the name `mindhead-room-<id>`: a network, a gate (with the suffix `-gate`) and a container.
2. The network comes from `createNetwork` with `internal: true`. Call `ensureOutNetwork` before `createGate`. The gate has the helper image and the mode `allowlist` with the `domains` of the harness as the source `harness` and three empty sources. The offset of the gate is 2 and that of the container is 3, as in a workspace; the file of `createNetwork` has the function for an address.
3. The two images come from `harnessImages`. The container has the role `room`, the limits 2048 MiB, 2 processors and 512 processes, `SUPERVISOR_COMMAND` with `--room <controller identifier>`, no volume, `tmpfs` at `/home/agent`, `/workspace`, `/run` and `/tmp`, and `proxyVariables` in its `env`.
4. The labels of the three objects are `mindhead.managed=1`, `mindhead.role=room` (the gate: `egress`) and `mindhead.room=<id>`. A room for a renewal has `mindhead.renews=<provider identifier>` also.
5. Write `files` below `/home/agent` through `exec` with standard input, open the link, and send `term.open` with the terminal `sign-in`, `command` and `env`. In `workspace-access.ts`, let `linkToWorkspace` and `statusOf` use the link of `controller.rooms.link` for the identifier of a room, so that the terminal connection of the server operates with a room.
6. `close` ends the link and removes the container, the gate and the network. A step of `open` that fails does the same. After 30 minutes without a call for the room (`ROOM_LIMIT_MS = 1_800_000`, addition to the specification), close it.
7. The function `removeOld` removes each object with the label `mindhead.room` whose container was started with the present controller identifier, and each network and gate with the same room identifier. The start of the controller calls it. Never remove an object without this proof.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-3: a room has no volume and no data of the person` | `tests/e2e/login-room.test.ts` | Store a key and a project. `inspect` of the container of an open room shows no mount of the types `bind` and `volume`, and `env` in it does not contain the key. |
| `LGN-3: a room reaches only its destinations` | same | After `attach` of the gate, `curl -s -o /dev/null -w '%{http_code}' -d code=x http://accounts.test/token` in the room prints `200`, and the same for `http://unlisted.test/` prints `403`. |
| `LGN-3: no object of a closed room stays` | same | After `close`, and after a room whose controller ended without `close` and a new start of the controller, the lists of the containers and the networks with the label `mindhead.room` are empty. |

**Acceptance**

```sh
bun test tests/e2e/login-room.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `RoomInput` has no parameter for a directory of the machine of the person.
- [ ] An `unknown` of the engine during `close` keeps the room in the list for the next `removeOld`.

### M3-S7-T04c Store a sign-in under its provider

- Size: medium
- Depends on: M3-S7-T04b
- Implements: LGN-3
- Read: docs/specs/interfaces/server-interface.md table 16, the row `Room`, and table 25, the rows `login.open` to `login.close`
- Files: create `src/controller/logins/sign-in.ts`; change `src/shared/api/logins.ts`; change `src/controller/logins/calls.ts`; create `src/controller/logins/sign-in.test.ts`; change `tests/e2e/login-room.test.ts`
- Gives:
  - `readAccountFile` in `src/controller/logins/sign-in.ts`: `readAccountFile(element: AccountElement, text: string): Outcome<{ values: LoginValues; account?: string; expiresAt?: number }, "bad_file">`
  - `saveAccount` in `src/controller/logins/sign-in.ts`: `saveAccount(controller: Controller, providerId: string, account: { values: LoginValues; account?: string; expiresAt?: number }, name?: string): Promise<Outcome<StoredLogin, CredentialRefusal>>`
  - `login.open` in `src/shared/api/logins.ts`: `login.open({ provider?: string; way?: number; server?: string; projectId?: string; hostId?: string }): RoomView`
  - `login.send` in `src/shared/api/logins.ts`: `login.send({ room: string; text: string }): null`
  - `login.found` in `src/shared/api/logins.ts`: `login.found({ room: string }): { files: { path: string; size: number }[] }`
  - `login.save` in `src/shared/api/logins.ts`: `login.save({ room: string; name: string; files: string[]; projects: string[] | "all" }): Login`
  - `login.close` in `src/shared/api/logins.ts`: `login.close({ room: string }): null`
  - `RoomView` in `src/shared/api/logins.ts`: `type RoomView = { id: string; provider?: string; name: string; hostId: string; state: "making" | "open" | "done" | "failed"; terminal?: string; url?: string; code?: string; cause?: string }`
- Uses:
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `Controller.rooms` in `src/controller/components/start-controller.ts`: `controller.rooms: Rooms` (M3-S7-T04b)
  - `Rooms` in `src/controller/logins/room.ts`: `interface Rooms { open(input: RoomInput): Promise<Outcome<Room, RoomRefusal>>; get(id: string): Found<Room>; link(id: string): Found<WorkspaceLink>; exec(id: string, argv: string[], stdin?: Uint8Array): Promise<Outcome<CommandOutput>>; close(id: string): Promise<Outcome<true>> }` (M3-S7-T04b)
  - `AccountElement` in `src/shared/harness-definition.ts`: `type AccountElement = { variable?: string; file?: { path: string; entry?: string; fields: { access: string; refresh?: string; expires?: string; account?: string } }; needsRefresh: boolean; keyVariable?: string }` (M3-S7-T04)
  - `SignInElement` in `src/shared/harness-definition.ts`: `type SignInElement = { command: string[] }` (M3-S7-T04)
  - `CredentialStore` in `src/controller/logins/credential-store.ts`: `interface CredentialStore { logins(): StoredLogin[]; values(id: string): LoginRead; save(login: NewLogin, values?: LoginValues): Promise<Outcome<StoredLogin, CredentialRefusal>>; removeLogin(id: string): Promise<Outcome<true, CredentialRefusal>>; keys: KeyStore }` (M3-S7-T02)
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }` (M3-S7-T02)
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>` (M3-S7-T03)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }` (M3-S3-T01)

**Goal.** The controller keeps the account of a sign-in under the identifier of its provider.

**Steps**
1. In `src/shared/api/logins.ts`, define the five methods with `defineMethod`. `login.open` and `login.save` have the class `external`, `login.send` `delivery`, `login.found` `read` and `login.close` `host`.
2. `login.open` finds the first harness whose element "signIn" has the provider and calls `rooms.open` with its `command`, the host or `local`. An unknown provider gives `object-not-known`. `way`, `server` and `projectId` give `function-not-available` if they are there: they are for a login of a project.
3. `login.send` sends `term.type` with the text and `submit: true` to the terminal of the room, with its `generation` from `terminals()` of `statusOf`. `login.found` lists the files of `accounts[provider].file.path` that are there, with path and size, never with contents.
4. In `sign-in.ts`, export `readAccountFile`. It reads the JSON object, or its `entry`, and takes the fields of `file.fields`. An absent access token, or a value that is not a text, gives `bad_file`. `expires` below 10^11 is a time in seconds. `values.files` has the full text of the file under its path.
5. Export `saveAccount`. It calls `save` of `CredentialStore` with the provider identifier as the login identifier (LGN-3), `group` `models`, `projects` `all` and the harnesses whose `accounts` has the provider.
6. `login.save` reads the account file from the room with `exec` `cat`, calls the two functions and then `rooms.close`. A `bad_file` or an absent file gives `provider-refused` with the message `The room has no complete sign-in.`, stores nothing and keeps the room open.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-3: a sign-in is stored under its provider` | `tests/e2e/login-room.test.ts` | `login.open` for `scripted`, `attach` of the gate, `login.send` with `abc`, then `login.save`. `logins()` has one entry with the identifiers `scripted` and `scripted`, `account` `person@example.test` and an `expiresAt` in the next 3600 s. No container of the room stays. |
| `LGN-3: a refused sign-in stores nothing` | same | In the mode `refuse`, `login.save` gives `failure` `provider-refused`, and the login file is not there. |
| `LGN-3: the answers of the calls have no contents` | `src/controller/logins/sign-in.test.ts` | With a stand-in for `Rooms` whose `exec` gives a file with random tokens, the JSON texts of `login.found` and `login.save` contain neither token. |
| `LGN-3: an incomplete account file is refused` | same | `readAccountFile` gives `bad_file` for `{}`, for `not json` and for `{ "access_token": 5 }`. |

**Acceptance**

```sh
bun test src/controller/logins/sign-in.test.ts
bun test tests/e2e/login-room.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The room of a sign-in has no key and no other login in it.

**Out of scope.** The renewal in a room (M3-S8). The sign-in page in the window (M4-S3).

### M3-S7-T05 Select the credentials for a harness

- Size: medium
- Depends on: M3-S7-T04c
- Implements: LGN-10, LGN-11, LGN-12, LGN-14, LGN-15, LGN-44
- Secondary: LGN-45
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/select-credentials.ts`; change `src/controller/harnesses/claude-definition.ts`; change `src/controller/logins/harness-environment.ts`; change `src/shared/api/harnesses.ts`; change `src/controller/harnesses/harness-view.ts`; create `src/controller/logins/select-credentials.test.ts`
- Gives:
  - `selectCredentials` in `src/controller/logins/select-credentials.ts`: `selectCredentials(input: SelectionInput): CredentialSelection`
  - `SelectionInput` in `src/controller/logins/select-credentials.ts`: `type SelectionInput = { harness: KnownHarness; projectId: string; logins: StoredLogin[]; keyNames: string[]; hasModels: (loginId: string) => boolean | "not_known" }`
  - `CredentialSelection` in `src/controller/logins/select-credentials.ts`: `type CredentialSelection = { environment: { name: string; from: { key: string } | { login: string } }[]; files: { providerId: string; loginId: string }[]; projectLogins: string[]; leftOut: { loginId: string; cause: LeftOutCause }[] }`
  - `LeftOutCause` in `src/controller/logins/select-credentials.ts`: `type LeftOutCause = "needs_refresh_token" | "git_only" | "no_models" | "models_not_known" | "key_selected" | "not_for_harness"`
  - `HarnessView.accounts` in `src/shared/api/harnesses.ts`: `accounts: { provider: string; needsRefresh: boolean }[]`
- Uses:
  - `HarnessView` in `src/shared/api/harnesses.ts`: `type HarnessView = { id: string; name: string; structuredSource: boolean; current?: string; newest?: string; pin?: string; versions: VersionView[]; hosts: { hostId: string; host: string; version: string; cause: string }[]; lastAnswerAt?: number; lastFailure?: { at: number; cause: string } }` (M3-S6-T15)
  - `harnessViews` in `src/controller/harnesses/harness-view.ts`: `harnessViews(controller: Controller): HarnessView[]` (M3-S6-T15)
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `AccountElement` in `src/shared/harness-definition.ts`: `type AccountElement = { variable?: string; file?: { path: string; entry?: string; fields: { access: string; refresh?: string; expires?: string; account?: string } }; needsRefresh: boolean; keyVariable?: string }` (M3-S7-T04)
  - `claudeHarness` in `src/controller/harnesses/claude-definition.ts`: `const claudeHarness: BuiltInHarness` (M3-S6-T13)
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T` (M3-S6-T01)
  - `buildHarnessEnvironment` in `src/controller/logins/harness-environment.ts`: `buildHarnessEnvironment(controller: Controller, harness: KnownHarness, workspace: WorkspaceRecord): Promise<Outcome<{ variables: Record<string, Secret>; hasAccountToken: boolean }, "not_readable" | "no_credential">>` (M3-S7-T03b)
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }` (M3-S7-T02)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)

**Goal.** One pure function decides which logins and keys a harness gets, and its answer tells why a login is absent.

**Steps**
1. Export `selectCredentials`. Each name of `secrets` that is in `keyNames` goes into `environment`. Then each provider of `accounts` is examined with the login that has its provider identifier. A login with the harness in `without` has the cause `not_for_harness`.
2. An account with `needsRefresh: true` is never selected, with the cause `needs_refresh_token` (LGN-44). If `keyVariable` of the element is in `keyNames`, the key is selected and the account has the cause `key_selected` (LGN-11).
3. A login with `gitOnly` has the cause `git_only` (LGN-15). For the provider `github`, if the element of the harness has no `keyVariable`, `hasModels` decides: `false` gives `no_models` (LGN-12), and `not_known` gives `models_not_known`.
4. A selected account with `variable` goes into `environment` with the full access token (LGN-14). A selected account with only `file` goes into `files`. A login with the group `git` or `other` whose `projects` has the project goes into `projectLogins`.
5. In `claude-definition.ts`, add `accounts` with the provider `claude`: `variable` is the fact `accountVariable`, `file` has the path `credentials` and the fields of `credentialFields`, `keyVariable` is the fact `keyVariable`, and `needsRefresh` is `false`. Add the element "signIn" with the fact `signInCommand`.
6. In `buildHarnessEnvironment`, use the function with the names of `keys.names()` in the place of the selection by name. `hasAccountToken` is `true` if one entry comes from a login. If the definition has `accounts` or `secrets`, a login was left out with `needs_refresh_token` and `environment` and `files` are empty, give `failure("no_credential", "<harness> needs an API key.")`.
7. There, `hasModels` is `() => "not_known"`: no part of the product knows the models of an account yet.
8. Give `HarnessView` the field `accounts`, and fill it in `harness-view.ts` from `accounts` of the definition (addition to the specification).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-10: Claude Code gets the account token in its variable` | `src/controller/logins/select-credentials.test.ts` | With `claudeHarness` and a stored account, `environment` is one entry with the name `CLAUDE_CODE_OAUTH_TOKEN` from the login `claude`, and `files` is `[]`. |
| `LGN-11 LGN-14: the key comes before the account of GitHub` | same | A test definition `first` has the provider `github` with `keyVariable` `FIRST_KEY`, and gets the key. Without the key, `buildHarnessEnvironment` gives the full stored token of the account. |
| `LGN-12: an account without models serves no other harness` | same | With `hasModels` `false`, a second definition with the provider `github` and no `keyVariable` gets no login and the cause `no_models`. With `not_known` it gets none and the cause `models_not_known`. |
| `LGN-15: a login for Git only is no model login` | same | With `gitOnly` `true`, the two definitions get no login and the cause `git_only`. |
| `LGN-44: a harness that needs the refresh token gets only a key` | same | A definition with `needsRefresh: true` gets its key. Without the key, the cause is `needs_refresh_token`, and `buildHarnessEnvironment` gives `failure` `no_credential`. |
| `LGN-45: the view of a harness names its providers` | same | `accounts` of the entry `claude` of `harnessViews` is `[{ provider: "claude", needsRefresh: false }]`, and that of `shell` is `[]`. |

**Acceptance**

```sh
bun test src/controller/logins/select-credentials.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `selectCredentials` reads no file and no network.
- [ ] The test definitions are in the test file. The built-in list has only `claude` and `shell`.

**Common mistakes.** Do not write built-in definitions for other harnesses. They are outside the first complete case.

### M3-S7-T06 Convert an account to a copy without the refresh token

- Size: small
- Depends on: M3-S7-T05
- Implements: LGN-8, LGN-9, LGN-43
- Read: docs/specs/agents/logins.md section 4 "Account sign-in and keys"
- Files: create `src/controller/logins/workspace-copy.ts`; create `src/controller/logins/workspace-copy.test.ts`
- Gives:
  - `makeWorkspaceCopy` in `src/controller/logins/workspace-copy.ts`: `makeWorkspaceCopy(element: AccountElement, login: StoredLogin, values: LoginValues): Outcome<LoginCopy[], "bad_file">`
  - `LoginCopy` in `src/controller/logins/workspace-copy.ts`: `type LoginCopy = { path: string; entry?: string; content: Secret; revision: string }`
  - `assertNoRefreshToken` in `src/controller/logins/workspace-copy.ts`: `assertNoRefreshToken(copies: LoginCopy[], variables: Record<string, Secret>, refreshTokens: Secret[]): void`
- Uses:
  - `AccountElement` in `src/shared/harness-definition.ts`: `type AccountElement = { variable?: string; file?: { path: string; entry?: string; fields: { access: string; refresh?: string; expires?: string; account?: string } }; needsRefresh: boolean; keyVariable?: string }` (M3-S7-T04)
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }` (M3-S7-T02)
  - `BUILT_IN_HARNESSES` in `src/controller/harnesses/definitions.ts`: `const BUILT_IN_HARNESSES: BuiltInHarness[]` (M3-S3-T01)

**Goal.** Each credential file for a workspace comes from one function that cannot give a refresh token.

**Steps**
1. Export `makeWorkspaceCopy`. Without `file` in the element, or without an access token in the values, it gives `[]` or `failure("bad_file", ...)`. Else it gives one copy with `path`, `entry` and `revision`, the text `<revision>-<at>` of the login record. A login that was removed and stored again thus has a new text.
2. `content` is a new JSON object with only the fields that `file.fields` names: the access token in its field (LGN-8), an empty text in the field of the refresh token (LGN-9), and the expiration time and the account if they are known. A field of the original file that the definition does not name is absent.
3. With `entry`, `content` is only the value of this entry, not the full file.
4. Export `assertNoRefreshToken`. It searches each content and each variable for each refresh token that is not empty, and throws a `Bug` with the path or the name of the variable, never with the value.
5. A login with an empty or absent refresh token is correct: a long token has none.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-8 LGN-9: a converted login has the access token and an empty refresh field` | `src/controller/logins/workspace-copy.test.ts` | The test has three test definitions with different paths, entries and field names, for harnesses outside the first complete case: (`a.json`, entry `one`, fields `access`, `refresh`), (`b.json`, no entry, `token`, `renew`), (`c.json`, entry `x`, `t1`, `t2`). Each content has the original access token in its field and `""` in the refresh field. |
| `LGN-43: no copy of any definition has the refresh token` | same | For each entry of `accounts` of `BUILT_IN_HARNESSES` and of the three elements, with a random refresh token, `assertNoRefreshToken` does not throw. With a content that has the token it throws, and the message does not contain the token. |
| `LGN-43: an unknown field with a secret is not copied` | same | An original file with a field `backup` that repeats the refresh token gives a content without `backup`. |

**Acceptance**

```sh
bun test src/controller/logins/workspace-copy.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `makeWorkspaceCopy` is the only function that makes the content of an account file for a workspace.

**Out of scope.** The literal paths and field names of the three harnesses: they need definitions that are outside the first complete case.

### M3-S7-T07 Install login copies in the workspace

- Size: medium
- Depends on: M3-S7-T06
- Implements: LGN-24, LGN-25, LGN-26, LGN-27, LNK-30
- Read: docs/specs/interfaces/link-messages.md section 4 "Logins and skills" and "The five repeat classes"
- Files: create `src/supervisor/logins/login-put.ts`; create `src/supervisor/logins/copy-record.ts`; change `src/supervisor/supervisor.ts`; change `src/shared/link/catalog.ts`; create `src/supervisor/logins/login-put.test.ts`
- Gives:
  - `login.put (link)` in `src/shared/link/catalog.ts`: `login.put({ controller: string; copies: { path: string; entry?: string; content: string; revision: string }[]; gitStore: boolean }): { written: string[]; kept: string[]; removed: string[] }`
  - `installLogins` in `src/supervisor/logins/login-put.ts`: `installLogins(home: string, params: LoginPutParams, owner: string): Promise<Outcome<{ written: string[]; kept: string[]; removed: string[] }, "not_permitted" | "bad_target" | "not_writable">>`
  - `LoginPutParams` in `src/shared/link/catalog.ts`: `type LoginPutParams = { controller: string; copies: { path: string; entry?: string; content: string; revision: string }[]; gitStore: boolean }`
  - `CopyRecord` in `src/supervisor/logins/copy-record.ts`: `type CopyRecord = { controller: string; gitStore: boolean; copies: { path: string; entry?: string; revision: string; hash: string }[] }`
  - `readCopyRecord` in `src/supervisor/logins/copy-record.ts`: `readCopyRecord(home: string): Promise<Outcome<Found<CopyRecord>, "not_readable">>`
  - `writeCopyRecord` in `src/supervisor/logins/copy-record.ts`: `writeCopyRecord(home: string, record: CopyRecord): Promise<Outcome<true, "not_writable">>`
  - `removeCopy` in `src/supervisor/logins/copy-record.ts`: `removeCopy(home: string, copy: { path: string; entry?: string }): Promise<Outcome<true, "bad_target" | "not_writable">>`
- Uses:
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>` (M2-S6-T05)
  - `OwnerGate` in `src/supervisor/owner-gate.ts`: `class OwnerGate { constructor(readRecord: () => Promise<Outcome<Found<OwnershipRecord>>>); check(controllerId: string | undefined): Promise<Outcome<true, "not_owner" | "no_record">>; owner(): Promise<Outcome<Found<OwnershipRecord>>> }` (M2-S9-T04)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `openInside` in `src/supervisor/workspace-path.ts`: `openInside(roots: readonly string[], path: string, flags: number): Promise<Outcome<{ handle: FileHandle; realPath: string }, "outside" | "absent" | "not_readable">>` (M2-S6-T10)
  - `OperationRecord` in `src/supervisor/operation-record.ts`: `type OperationRecord = { begin(id: string, method: string, params: unknown): Outcome<Seen, "different_data" | "bad_identifier" | "not_saved">; end(id: string, ended: Ended): Outcome<true, "not_saved">; close(): void }` (M2-S6-T04)

**Goal.** The supervisor makes the login files of the workspace equal to the list of the controller, and changes nothing else.

**Steps**
1. In `LINK_CATALOG`, fill the row `login.put` with `LoginPutParams`, the class `change` and the limit of 30000 ms for a workspace and 60000 ms for a room. The list is complete: a copy that is not in it must go away. `gitStore` tells that the list has a Git credential file (addition to the specification).
2. In `copy-record.ts`, keep the record in `.mindhead/login-copies.json` of the home directory with the mode `0600`, written through a temporary file and a rename. `hash` is the SHA-256 of the content that the supervisor wrote.
3. In `login-put.ts`, export `installLogins`. Check the full list before the first write. An empty `controller`, an empty `revision` or a different controller than `owner` gives `failure("not_permitted", ...)` (LNK-30). A path that `openInside` refuses for the home directory, also through a link, gives the same.
4. For a complete file: write a temporary file in the same directory with the mode `0600`, call `fsync`, and rename it (LGN-24). Make absent directories with the mode `0700`.
5. For an `entry`: read the present file as a JSON object, replace only this entry, and write it in the same way (LGN-25). An absent file is an empty object. If the file is not a JSON object, change nothing and give `failure("bad_target", <path>)`.
6. If the record has the same revision and the data on the disk has the recorded hash, do no write (LGN-26). If the data is different, write it again.
7. Remove each copy of the record that the new list does not have, with `removeCopy`: the file, or only the entry (LGN-27). Write the record after each change. Never remove a file that the record does not have.
8. With `gitStore`, run `git config --global credential.helper store`. If it is `false` and the record has `true`, unset it. In `supervisor.ts`, add the handler of `login.put` with the operation record, in the form of the handler of "fs.write" in "src/supervisor/files.ts", with `runRecordedChange`. `owner` is the `controllerId` that `owner()` of the `OwnerGate` gives.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-24: a login file appears complete and private` | `src/supervisor/logins/login-put.test.ts` | Watch the directory with `fs.watch` during a transfer of a file of 1 MiB, and read the target at each event. Each read gives no file or the full content, and the mode is `0600`. |
| `LGN-25: other entries in the file stay` | same | The file `{"other":1}` with a transfer for the entry `mine` has the two entries. After an empty list it is `{"other":1}`. |
| `LGN-26: the same revision causes no write` | same | A repeat gives the path in `kept`, and the inode and the time of the file are the same. After a change of the file by the test, the repeat gives it in `written`. |
| `LGN-27: an omitted login is removed` | same | A second list without the login gives it in `removed`, and the file is absent. A file of the test in the same directory stays. |
| `LNK-30: a login without its scope is refused` | same | Requests without a controller, without a revision, with a different controller and with the path `../x` each give `failure` `not_permitted`. The home directory has no new file. |

**Acceptance**

```sh
bun test src/supervisor/logins/login-put.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor logs paths and revisions, never contents.
- [ ] A target file that is not readable is a `failure`, not an empty object.

### M3-S7-T08 Send the login list before the harness starts

- Size: small
- Depends on: M3-S7-T07
- Implements: LGN-13, LGN-16, LGN-20
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/send-logins.ts`; change `src/controller/harnesses/start-agent.ts`; create `src/controller/logins/send-logins.test.ts`; create `tests/e2e/login-transfer.test.ts`
- Gives:
  - `sendLogins` in `src/controller/logins/send-logins.ts`: `sendLogins(controller: Controller, workspaceId: string): Promise<Outcome<{ copies: number }, "not_readable" | "no_link" | "refused">>`
  - `loginListOf` in `src/controller/logins/send-logins.ts`: `loginListOf(controller: Controller, workspaceId: string): Promise<Outcome<LoginPutParams, "not_readable" | "bad_file">>`
  - `gitCredentialLine` in `src/controller/logins/send-logins.ts`: `gitCredentialLine(host: string, user: string, token: Secret): Secret`
- Uses:
  - `selectCredentials` in `src/controller/logins/select-credentials.ts`: `selectCredentials(input: SelectionInput): CredentialSelection` (M3-S7-T05)
  - `makeWorkspaceCopy` in `src/controller/logins/workspace-copy.ts`: `makeWorkspaceCopy(element: AccountElement, login: StoredLogin, values: LoginValues): Outcome<LoginCopy[], "bad_file">` (M3-S7-T06)
  - `assertNoRefreshToken` in `src/controller/logins/workspace-copy.ts`: `assertNoRefreshToken(copies: LoginCopy[], variables: Record<string, Secret>, refreshTokens: Secret[]): void` (M3-S7-T06)
  - `LoginPutParams` in `src/shared/link/catalog.ts`: `type LoginPutParams = { controller: string; copies: { path: string; entry?: string; content: string; revision: string }[]; gitStore: boolean }` (M3-S7-T07)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `credentialCopyKind` in `src/shared/records/credentials.ts`: `const credentialCopyKind: RecordKind<CredentialCopyRecord>` (M0-S3-T07)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `Controller.problems` in `src/controller/components/start-controller.ts`: `problems: Problems` (M0-S4-T08)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** Each workspace has the present login list before its harness starts.

**Steps**
1. In `send-logins.ts`, export `loginListOf`. It calls `selectCredentials` for the harness and the project of the workspace, `makeWorkspaceCopy` for each entry of `files`, and takes `values.files` of each entry of `projectLogins` with the paths as they are. It calls `assertNoRefreshToken`.
2. A login with `git` goes into the file `.git-credentials`, one line for each login by `gitCredentialLine`: `https://<user>:<token>@<host>` and a line feed, with `encodeURIComponent` for the user and the token (LGN-16). `gitStore` is `true` if there is such a line. The revision of the file is the SHA-256 of the revisions of its logins.
3. `projects` `[]` means no project, and `all` means each project (LGN-13).
4. Export `sendLogins`. It gets the link with `linkToWorkspace` and sends the list with `requestChange` and the method `login.put`. After `success`, it replaces the records of `credentialCopyKind` of this workspace by one for each login of the list: `credential` is the login identifier, and `revision` is that of the record. Without a link it gives `failure("no_link", ...)`.
5. In `start-agent.ts`, call it before `term.open` (LGN-20). A `failure` or an `unknown` does not stop the start. It raises the problem `login-copies:<workspace id>` with the cause, and the next step `Start the agent again with: mindhead launch <workspace>`. A later `success` ends the problem.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-13 LGN-16: only the selected project gets the Git credential file` | `tests/e2e/login-transfer.test.ts` | A login with `git` `{ host: "git.test", user: "u" }` and the token `t/1` is shared with the first of two projects. In its workspace, `~/.git-credentials` is `https://u:t%2F1@git.test`. In the workspace of the second one the file is absent. |
| `LGN-20: the login list goes before the terminal of the harness` | `src/controller/logins/send-logins.test.ts` | `startTestController` has a link to a test supervisor, and a copy of its controller has the scripted definition in `harnesses`. After `startAgent`, `received()` has `login.put` before the first `term.open`. |
| `LGN-20: a list without an answer does not stop the start` | same | The script of the test supervisor answers `login.put` with `{ error: "x" }`. `term.open` still comes, and `controller.problems.present()` has the key `login-copies:<workspace id>`. |
| `LGN-13: an empty list of projects gives no copy` | same | With `projects` `[]`, `copies` is `[]`. With `all`, it has one entry for each of the two projects. |

**Acceptance**

```sh
bun test src/controller/logins/send-logins.test.ts
bun test tests/e2e/login-transfer.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `sendLogins` always sends the complete list.
- [ ] The start does not wait longer than 30 seconds for `login.put`.

### M3-S7-T08b Send the login list after a change

- Size: medium
- Depends on: M3-S7-T08
- Implements: LGN-21
- Read: docs/specs/interfaces/server-interface.md table 25, the rows `login.put`, `login.update` and `login.out`
- Files: create `src/controller/logins/login-changes.ts`; change `src/controller/logins/calls.ts`; change `src/shared/api/logins.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/logins/login-changes.test.ts`; change `tests/e2e/login-transfer.test.ts`
- Gives:
  - `LoginChanges` in `src/controller/logins/login-changes.ts`: `class LoginChanges { constructor(controller: Controller); sendToAll(filter?: (workspace: WorkspaceRecord) => boolean): Promise<{ sent: string[]; waits: string[] }>; onLinkOpen(workspaceId: string): Promise<void> }`
  - `Controller.loginChanges` in `src/controller/components/start-controller.ts`: `controller.loginChanges: LoginChanges`
  - `login.put` in `src/shared/api/logins.ts`: `login.put({ id?: string; name: string; files: Record<string, string>; projects: string[] | "all" }): Login`
  - `login.update` in `src/shared/api/logins.ts`: `login.update({ id: string; name?: string; use?: "login" | "key"; projects?: string[] | "all"; without?: string[]; gitOnly?: boolean }): Login`
  - `login.out` in `src/shared/api/logins.ts`: `login.out({ id: string }): { workspaces: string[] }`
- Uses:
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `sendLogins` in `src/controller/logins/send-logins.ts`: `sendLogins(controller: Controller, workspaceId: string): Promise<Outcome<{ copies: number }, "not_readable" | "no_link" | "refused">>` (M3-S7-T08)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `onLinkOpen` in `src/controller/lifecycle/control.ts`: `onLinkOpen(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, link: WorkspaceLink) => void): () => void` (M2-S8-T10)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>` (M3-S7-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `Login` in `src/shared/api/logins.ts`: `type Login = { id: string; name: string; group: "models" | "git" | "other"; signedIn: boolean; account?: string; at?: number; expiresAt?: number; renewedAt?: number; problem?: string; use: "login" | "key"; harnesses: string[]; projects?: string[] | "all"; copies: CredentialPlace[] }` (M3-S7-T03)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** After a change of a login, each running workspace gets the new list, also after a lost link.

**Steps**
1. In `login-changes.ts`, export `LoginChanges`. `sendToAll` calls `sendLogins` for each workspace with the state `running`, at most 8 at the same time. A workspace without a link, or with an `unknown`, goes into `waits` and into a set of the class.
2. `onLinkOpen` sends the list again to a workspace of this set, and to each workspace after a start of the controller. It always makes the list again and never repeats an old one. In `start-controller.ts`, connect it with the function `onLinkOpen` of `control.ts`.
3. In `src/shared/api/logins.ts`, define the three methods with `defineMethod` and the class `record`.
4. `login.put` stores a login of the group `other` with a new identifier of 10 hexadecimal digits, or changes the given one. Each path of `files` is below the home directory: an absolute path, `..` or more than 1 MiB for one file gives `parameter-not-valid`.
5. `login.update` changes the given fields of the record. `use` gives `function-not-available` in this sprint. `login.out` calls `removeLogin` for a login, or `keys.delete` for a key, and gives the workspaces that had a copy.
6. After each of the three, and after `login.token` and `login.save`, call `sendToAll` (LGN-21). The answer of the call does not wait for it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-21: a change goes to each running workspace` | `tests/e2e/login-transfer.test.ts` | Start two workspaces, then call `login.put` with the file `.tool/a` and the text `one`, and again with `two`. In the two home directories the file has the text `two` in less than 30 seconds. |
| `LGN-21: a change during a lost link is sent later` | `src/controller/logins/login-changes.test.ts` | On `benchController` with two workspaces, the script of the first link answers `login.put` first with `{ exit: 1 }` and then with a success. `sendToAll` gives the second in `sent` and the first in `waits`. After its link opens again, `received()` has a second `login.put` of it with the new content. |
| `LGN-21: a removed login goes away` | same | `login.out` gives the two workspace identifiers, and the next `login.put` of each link has `copies` `[]`. |

**Acceptance**

```sh
bun test src/controller/logins/login-changes.test.ts
bun test tests/e2e/login-transfer.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code sends a stored old list.

### M3-S7-T09 Remove the copies at a normal stop

- Size: small
- Depends on: M3-S7-T08b
- Implements: LGN-28
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: change `src/supervisor/logins/copy-record.ts`; change `src/supervisor/main.ts`; create `src/supervisor/logins/copy-record.test.ts`; create `tests/e2e/login-stop.test.ts`
- Gives:
  - `removeInstalledCopies` in `src/supervisor/logins/copy-record.ts`: `removeInstalledCopies(home: string): Promise<Outcome<{ removed: string[]; left: { path: string; cause: string }[] }, "not_readable">>`
- Uses:
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }` (M2-S6-T07)
  - `readCopyRecord` in `src/supervisor/logins/copy-record.ts`: `readCopyRecord(home: string): Promise<Outcome<Found<CopyRecord>, "not_readable">>` (M3-S7-T07)
  - `writeCopyRecord` in `src/supervisor/logins/copy-record.ts`: `writeCopyRecord(home: string, record: CopyRecord): Promise<Outcome<true, "not_writable">>` (M3-S7-T07)
  - `removeCopy` in `src/supervisor/logins/copy-record.ts`: `removeCopy(home: string, copy: { path: string; entry?: string }): Promise<Outcome<true, "bad_target" | "not_writable">>` (M3-S7-T07)
  - `login.put` in `src/shared/api/logins.ts`: `login.put({ id?: string; name: string; files: Record<string, string>; projects: string[] | "all" }): Login` (M3-S7-T08b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `installLogins` in `src/supervisor/logins/login-put.ts`: `installLogins(home: string, params: LoginPutParams, owner: string): Promise<Outcome<{ written: string[]; kept: string[]; removed: string[] }, "not_permitted" | "bad_target" | "not_writable">>` (M3-S7-T07)

**Goal.** A stopped workspace has no login copy in its home volume.

**Steps**
1. In `copy-record.ts`, export `removeInstalledCopies`. It calls `removeCopy` for each file and each entry of the record. It also removes a copy that the harness changed: the path and the entry decide, not the hash.
2. If one removal fails, continue with the others, and give the path and the cause in `left`. Keep these items in the record, so that the next `login.put` or stop removes them. If `left` is empty, delete the record.
3. In `main.ts`, call it for `/home/agent` in the end sequence after `SIGTERM`: after `stop()` of `Terminals` and before the program exits, so that no harness writes the file again. It has a limit of 5000 ms.
4. Write each item of `left` as one line to standard error. Do not remove a file that the record does not have, for example a sign-in of the person in the workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-28: a normal stop leaves no login copy` | `tests/e2e/login-stop.test.ts` | Send the file `.tool/a` with `login.put`, and write `.tool/own` with a prompt. After `mindhead stop`, a helper container that lists the home volume shows `.tool/own` and not `.tool/a`. |
| `LGN-28: a start after the stop installs the copies again` | same | After `mindhead start` of the same workspace, `.tool/a` is there with its text. |
| `LGN-28: one removal that fails does not stop the others` | `src/supervisor/logins/copy-record.test.ts` | Install `a/x` and `b/y`, then set the mode of the directory `a` to `0500`. `removed` is `["b/y"]`, and `left` has the path `a/x`. The record still has `a/x`. |

**Acceptance**

```sh
bun test src/supervisor/logins/copy-record.test.ts
bun test tests/e2e/login-stop.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The removal ends in 5 seconds, so that the container stops inside its limit.

**Out of scope.** A container that ends without a normal stop (accepted in decision D-281).

### M3-S7-T10 Read the sign-in files of a workspace

- Size: medium
- Depends on: M3-S7-T09
- Implements: none
- Secondary: LGN-4
- Read: docs/specs/interfaces/link-messages.md section 4 "Logins and skills"
- Files: create `src/supervisor/logins/login-look.ts`; change `src/supervisor/supervisor.ts`; change `src/shared/link/catalog.ts`; create `src/supervisor/logins/login-look.test.ts`
- Gives:
  - `login.look (link)` in `src/shared/link/catalog.ts`: `login.look({ paths: string[] }): { files: { path: string; content?: string; cause?: "absent" | "too_large" | "not_readable" }[] }`
  - `login.changed (link)` in `src/shared/link/catalog.ts`: `login.changed({}): { paths: string[] }`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `openInside` in `src/supervisor/workspace-path.ts`: `openInside(roots: readonly string[], path: string, flags: number): Promise<Outcome<{ handle: FileHandle; realPath: string }, "outside" | "absent" | "not_readable">>` (M2-S6-T10)
  - `readCopyRecord` in `src/supervisor/logins/copy-record.ts`: `readCopyRecord(home: string): Promise<Outcome<Found<CopyRecord>, "not_readable">>` (M3-S7-T07)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `installLogins` in `src/supervisor/logins/login-put.ts`: `installLogins(home: string, params: LoginPutParams, owner: string): Promise<Outcome<{ written: string[]; kept: string[]; removed: string[] }, "not_permitted" | "bad_target" | "not_writable">>` (M3-S7-T07)

**Goal.** The supervisor gives the credential files that the controller names, and tells which copies changed.

**Steps**
1. In `LINK_CATALOG`, fill the rows `login.look` and `login.changed` with the class `read` and the limit of 60000 ms.
2. In `login-look.ts`, export the two functions. `login.look` opens each path with `openInside` for the home directory, at most 16 paths. A file above 1048576 bytes gives `too_large`, and a path that is outside or not readable gives `not_readable`. `content` is the text of the file.
3. `login.changed` gives each path of the record whose present data has a different hash, also an absent file. A record that is not readable gives `failure`.
4. In `supervisor.ts`, add the two handlers. Log the paths and never the contents.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-4: the supervisor tells which copy changed` | `src/supervisor/logins/login-look.test.ts` | Install the files `a` and `b`, then write new text into `a`. `login.changed` gives `["a"]`. The file `b` and the record are unchanged. |
| `LGN-4: only files of the home directory are readable` | same | `login.look` for `a`, `absent`, `../x` and a link to `/etc/passwd` gives the text of `a`, then `absent`, `not_readable` and `not_readable`. |

**Acceptance**

```sh
bun test src/supervisor/logins/login-look.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A file that is not readable has a cause and no content.

### M3-S7-T10b Import a sign-in from a workspace

- Size: medium
- Depends on: M3-S7-T10
- Implements: LGN-4, LGN-5, LGN-46
- Read: docs/specs/agents/logins.md section 4 "Account sign-in and keys"
- Files: create `src/controller/logins/import-login.ts`; change `src/shared/api/logins.ts`; change `src/controller/logins/calls.ts`; change `src/controller/logins/send-logins.ts`; create `src/controller/logins/import-login.test.ts`; create `tests/e2e/login-import.test.ts`
- Gives:
  - `importLogin` in `src/controller/logins/import-login.ts`: `importLogin(controller: Controller, caller: ActionCaller, workspaceId: string): Promise<Outcome<StoredLogin, "person_only" | "no_sign_in" | "bad_file" | "no_link" | CredentialRefusal>>`
  - `login.adopt` in `src/shared/api/logins.ts`: `login.adopt({ workspaceId: string }): Login`
- Uses:
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `readAccountFile` in `src/controller/logins/sign-in.ts`: `readAccountFile(element: AccountElement, text: string): Outcome<{ values: LoginValues; account?: string; expiresAt?: number }, "bad_file">` (M3-S7-T04c)
  - `saveAccount` in `src/controller/logins/sign-in.ts`: `saveAccount(controller: Controller, providerId: string, account: { values: LoginValues; account?: string; expiresAt?: number }, name?: string): Promise<Outcome<StoredLogin, CredentialRefusal>>` (M3-S7-T04c)
  - `sendLogins` in `src/controller/logins/send-logins.ts`: `sendLogins(controller: Controller, workspaceId: string): Promise<Outcome<{ copies: number }, "not_readable" | "no_link" | "refused">>` (M3-S7-T08)
  - `loginListOf` in `src/controller/logins/send-logins.ts`: `loginListOf(controller: Controller, workspaceId: string): Promise<Outcome<LoginPutParams, "not_readable" | "bad_file">>` (M3-S7-T08)
  - `makeWorkspaceCopy` in `src/controller/logins/workspace-copy.ts`: `makeWorkspaceCopy(element: AccountElement, login: StoredLogin, values: LoginValues): Outcome<LoginCopy[], "bad_file">` (M3-S7-T06)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `login.look (link)` in `src/shared/link/catalog.ts`: `login.look({ paths: string[] }): { files: { path: string; content?: string; cause?: "absent" | "too_large" | "not_readable" }[] }` (M3-S7-T10)
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>` (M3-S7-T03)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** A person can take a sign-in out of a workspace, and only an explicit import changes the original login.

**Steps**
1. In `import-login.ts`, export `importLogin`. It calls `onlyPerson(caller, "login.adopt")`, reads the files of `accounts` of the harness of the workspace with `login.look` over `linkToWorkspace`, and calls `readAccountFile` for the first one that is there. No file gives `no_sign_in`. A `failure` or an `unknown` of the read changes no stored login.
2. Store the values with `saveAccount` under the provider identifier. Log the actor, the workspace and the provider, and no value.
3. Then replace the file in this workspace, although the record of the supervisor does not have it (LGN-46): in `send-logins.ts`, give `loginListOf` the optional parameter `also: string[]` with provider identifiers whose `makeWorkspaceCopy` goes into the list, also if the harness gets the account in a variable. The next lists of this workspace keep it.
4. If the element has `needsRefresh: true`, send for this path a copy with the content `{}`, or remove the entry, and select no account (LGN-46).
5. No timer and no event writes a value of a workspace into the login file (LGN-4).
6. Define `login.adopt` with the class `external`, and add its handler: `no_sign_in` and `bad_file` give `login-absent`, `no_link` gives `workspace-no-answer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-4: a change in the workspace changes no original` | `tests/e2e/login-import.test.ts` | A prompt writes `changed` into the installed copy. After a restart of the controller and `mindhead launch`, the bytes of the login file of the controller are the same. |
| `LGN-5: an import reads the sign-in of the workspace` | same | Attach the gate of the workspace to `startAccountDestination`. A prompt runs `curl` with `code=abc` and writes `~/.scripted/account.json`. After `login.adopt`, `values("scripted")` has the access token and the refresh token of this file. |
| `LGN-46: after the import the workspace has no refresh token` | same | `grep -r` for the refresh token in `/home/agent` and in the environment of the processes finds nothing. `~/.scripted/account.json` has the access token and `refresh_token` `""`. |
| `LGN-46: a harness that needs the refresh token keeps no account login` | `src/controller/logins/import-login.test.ts` | With `needsRefresh: true`, the `login.put` after the import has the content `{}` for the path of the account. |
| `LGN-5: a read without an answer stores nothing` | same | `login.look` gives `unknown`. The result is `unknown`, and `logins()` is `[]`. |

**Acceptance**

```sh
bun test src/controller/logins/import-login.test.ts
bun test tests/e2e/login-import.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A file that `login.look` could not read never deletes a stored login.

**Common mistakes.** The conversation record of the scripted harness has the output of each prompt. Write the answer of `curl` to the file and not to the terminal, or the search finds the token in the record.

### M3-S7-T11 Ask for the login policy of a remote host

- Size: medium
- Depends on: M3-S7-T03
- Implements: HST-39, HST-40, HST-54, HST-55
- Read: docs/specs/hosts/hosts.md section 4.8
- Files: change `src/controller/hosts/host-service.ts`; change `src/cli/commands/host.ts`; change `src/cli/commands/status.ts`; create `src/controller/hosts/login-policy.test.ts`; create `src/cli/commands/host-policy.test.ts`
- Gives: none
- Uses:
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks, view and remove have their own member signatures` (M1-S4-T11)
  - `Login` in `src/shared/api/logins.ts`: `type Login = { id: string; name: string; group: "models" | "git" | "other"; signedIn: boolean; account?: string; at?: number; expiresAt?: number; renewedAt?: number; problem?: string; use: "login" | "key"; harnesses: string[]; projects?: string[] | "all"; copies: CredentialPlace[] }` (M3-S7-T03)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]` (M3-S2-T06b)
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)

**Goal.** Account logins go to a new remote host only after a person permits it, and the person always sees the policy.

**Steps**
1. In `host-service.ts`, an absent `logins` in `add` stores `logins: false`, the login policy off, for a host with an SSH target (HST-54). The record of the local host has `true`.
2. In `host.ts`, `host add` without `--logins` asks on standard error if standard input is a terminal: `Can your account logins go to this host? An administrator of the host can read them. [y/N] `. Only `y` or `yes` sends `logins: true`. An empty answer, a closed input and a command without a terminal send `logins: false` (HST-55).
3. After the addition, print `Account logins: on` or `Account logins: off`. For `off`, print also `To permit them: mindhead host set <name> --logins on` (HST-39).
4. `host set <host> --logins off` calls `host.update`. Then it prints `Account logins: off` and `These keys still go to the host: <names with commas>`, or `No key is stored.` The names are those of the entries with `use` `key` in the list `login` of `state` (HST-40). It prints no value.
5. In `status.ts`, the table of the hosts has the column `LOGINS` with `on`, `off` or `not known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-54: a new remote host has the policy off` | `src/controller/hosts/login-policy.test.ts` | `HostService.add` with an SSH target through a `ssh` program of the test in `PATH` and no `logins` stores `logins: false`. The record of the local host has `true`. |
| `HST-55: host add asks, and no answer means off` | `src/cli/commands/host-policy.test.ts` | In a pseudo terminal, standard error has the question. After `y` and Enter, the `RecordingTarget` got `logins: true`; after Enter alone, `false`. Without a terminal there is no question, and it got `false`. |
| `HST-39: the answer shows the policy` | same | The output of `host add` has the line `Account logins: off`, and with `--logins on` the line `Account logins: on`. |
| `HST-40: the policy off shows the keys that stay` | same | With the entries `A_KEY` and `B_KEY` with `use` `key` in the state, the output has `These keys still go to the host: A_KEY, B_KEY`. |

**Acceptance**

```sh
bun test src/controller/hosts/login-policy.test.ts src/cli/commands/host-policy.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path stores the policy `on` for a remote host without a value from a person.

**Out of scope.** The addition of a real remote host (M3-S13).

### M3-S7-T12 Obey the login policy in the selection

- Size: medium
- Depends on: M3-S7-T11, M3-S7-T10b
- Implements: LGN-17, LGN-18, LGN-19
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"; docs/specs/hosts/hosts.md section 4.8
- Files: change `src/controller/logins/select-credentials.ts`; change `src/controller/logins/harness-environment.ts`; change `src/controller/logins/send-logins.ts`; change `src/shared/records/runs.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/logins/select-credentials.test.ts`; create `tests/e2e/login-policy.test.ts`
- Gives:
  - `SelectionInput` in `src/controller/logins/select-credentials.ts`: `type SelectionInput = { harness: KnownHarness; projectId: string; logins: StoredLogin[]; keyNames: string[]; hostLogins: boolean; hasModels: (loginId: string) => boolean | "not_known" }`
  - `LeftOutCause` in `src/controller/logins/select-credentials.ts`: `type LeftOutCause = "needs_refresh_token" | "git_only" | "no_models" | "models_not_known" | "key_selected" | "not_for_harness" | "host_policy"`
  - `AgentRunRecord` in `src/shared/records/runs.ts`: `type AgentRunRecord = { workspaceId: string; runId: string; harness: string; harnessVersion: string; model?: string; startedAt: number; endedAt?: number; hasAccountToken?: boolean }`
  - `hostPermitsLogins` in `src/controller/logins/select-credentials.ts`: `hostPermitsLogins(store: Store, hostId: string): boolean`
- Uses:
  - `selectCredentials` in `src/controller/logins/select-credentials.ts`: `selectCredentials(input: SelectionInput): CredentialSelection` (M3-S7-T05)
  - `buildHarnessEnvironment` in `src/controller/logins/harness-environment.ts`: `buildHarnessEnvironment(controller: Controller, harness: KnownHarness, workspace: WorkspaceRecord): Promise<Outcome<{ variables: Record<string, Secret>; hasAccountToken: boolean }, "not_readable" | "no_credential">>` (M3-S7-T03b)
  - `loginListOf` in `src/controller/logins/send-logins.ts`: `loginListOf(controller: Controller, workspaceId: string): Promise<Outcome<LoginPutParams, "not_readable" | "bad_file">>` (M3-S7-T08)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `CredentialSelection` in `src/controller/logins/select-credentials.ts`: `type CredentialSelection = { environment: { name: string; from: { key: string } | { login: string } }[]; files: { providerId: string; loginId: string }[]; projectLogins: string[]; leftOut: { loginId: string; cause: LeftOutCause }[] }` (M3-S7-T05)

**Goal.** A host with the policy off gets keys but no account login and no project login.

**Steps**
1. Export `hostPermitsLogins`: `true` only if `logins` of the record of the host is `true`. An absent record or an absent value is `false`.
2. In `selectCredentials`, `hostLogins: false` gives no account in `environment` (LGN-17), and empty lists `files` and `projectLogins` (LGN-18). Each omitted login is in `leftOut` with the cause `host_policy`. The keys stay (LGN-19).
3. In `harness-environment.ts` and `send-logins.ts`, give `hostPermitsLogins` of the host of the workspace. Read it at each call and never from the settings that the workspace got at its start.
4. In `runs.ts`, add `hasAccountToken` to the record of an agent run (addition to the specification). In `start-agent.ts`, write it with `harnessVersion`, with the value of `buildHarnessEnvironment`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-17 LGN-18 LGN-19: a host with the policy off gets only keys` | `tests/e2e/login-policy.test.ts` | Store an account for `scripted`, a login of the project with the file `.tool/a`, and a key, and set the policy of `local` to off. A new workspace with the prompt `$ echo "[$SCRIPTED_TOKEN][$SCRIPTED_KEY]"` prints `[][<key>]`, and `.tool/a` is absent. |
| `LGN-17: the policy leaves out each account` | `src/controller/logins/select-credentials.test.ts` | With `hostLogins: false`, one account, one login of the project and one key, `environment` has only the key, `files` and `projectLogins` are `[]`, and `leftOut` has two entries with `host_policy`. |
| `LGN-18: a host without a record gets no login` | same | `hostPermitsLogins` is `false` for an identifier that the store does not have. |

**Acceptance**

```sh
bun test src/controller/logins/select-credentials.test.ts
bun test tests/e2e/login-policy.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The agent run record tells for each new run if it got an account token.

### M3-S7-T12b Apply a change of the login policy

- Size: small
- Depends on: M3-S7-T12
- Implements: LGN-40, LGN-42
- Read: docs/specs/agents/logins.md section 4 "Selection and transfer"
- Files: create `src/controller/logins/policy-change.ts`; change `src/controller/hosts/calls.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/logins/policy-change.test.ts`; change `tests/e2e/login-policy.test.ts`
- Gives:
  - `PolicyChange` in `src/controller/logins/policy-change.ts`: `class PolicyChange { constructor(controller: Controller); apply(hostId: string): Promise<{ stopped: string[]; waits: string[] }>; onLinkOpen(workspaceId: string): Promise<void> }`
- Uses:
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>` (M3-S5-T01b)
  - `AgentRunRecord` in `src/shared/records/runs.ts`: `type AgentRunRecord = { workspaceId: string; runId: string; harness: string; harnessVersion: string; model?: string; startedAt: number; endedAt?: number; hasAccountToken?: boolean }` (M3-S7-T12)
  - `LoginChanges` in `src/controller/logins/login-changes.ts`: `class LoginChanges { constructor(controller: Controller); sendToAll(filter?: (workspace: WorkspaceRecord) => boolean): Promise<{ sent: string[]; waits: string[] }>; onLinkOpen(workspaceId: string): Promise<void> }` (M3-S7-T08b)
  - `hostPermitsLogins` in `src/controller/logins/select-credentials.ts`: `hostPermitsLogins(store: Store, hostId: string): boolean` (M3-S7-T12)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `lastAgentStatus` in `src/controller/agent-status/receive.ts`: `lastAgentStatus(workspaceId: string): Found<AgentStatus & { receivedAt: number }>` (M3-S4-T07)
  - `Controller.problems` in `src/controller/components/start-controller.ts`: `problems: Problems` (M0-S4-T08)
  - `onLinkOpen` in `src/controller/lifecycle/control.ts`: `onLinkOpen(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, link: WorkspaceLink) => void): () => void` (M2-S8-T10)
  - `hostHandlers` in `src/controller/hosts/calls.ts`: `hostHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T06)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** A change of the policy has its effect on the workspaces that run now.

**Steps**
1. In `policy-change.ts`, export `PolicyChange`. `apply` calls `sendToAll` of `LoginChanges` for the workspaces of the host (LGN-42).
2. If the policy is off, it then sends `term.close` with `requestChange` for the terminal of `agentTerminalId` of each running workspace of the host whose newest agent run has not ended and has `hasAccountToken` `true` or no value (LGN-40). It does this also if the list was not sent.
3. After each stop, raise the problem `login-policy:<workspace id>` with the cause `The login policy of the host is off.` and the next step `mindhead launch <workspace>`. The next start of the agent ends it.
4. A workspace without a link, or an `unknown` of `term.close`, goes into `waits` and into a set. `onLinkOpen` sends `term.close` again for it, before other requests of this class.
5. In `calls.ts` of the hosts, the handler of `host.update` calls `apply` after a changed value of `logins` is in the store. Make the object in `start-controller.ts`. After a restart of the controller, `onLinkOpen` compares the policy with the newest agent run, so that a lost set has no effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-40: a change to off stops a harness with an account token` | `tests/e2e/login-policy.test.ts` | Two workspaces have an account token. A third one started after `login.out` and has only a key. After `host.update` with `logins: false`, the agent state of the first two is `exited`, and that of the third is not. |
| `LGN-42: a change sends the new list to each running workspace` | same | With a login of the project in two workspaces, the file `.tool/a` is absent in the two home directories after the change to off, and there again after the change to on. |
| `LGN-40: a stop without an answer is done again` | `src/controller/logins/policy-change.test.ts` | On `benchController`, the script of the link answers `term.close` first with `{ exit: 1 }` and then with a success. The workspace is in `waits`. After the link opens again, `received()` has a second `term.close`. |

**Acceptance**

```sh
bun test src/controller/logins/policy-change.test.ts
bun test tests/e2e/login-policy.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A shell of the person in the workspace does not end.
- [ ] A run without a value of `hasAccountToken` counts as a run with a token.

### M3-S7-T13 Sign in and store a key from the command line

- Size: medium
- Depends on: M3-S7-T12b
- Implements: LGN-45
- Read: docs/specs/interfaces/command-line.md section 4 table 6 and "Secret values and text from outside"
- Files: create `src/cli/commands/login.ts`; change `src/cli/commands/attach.ts`; change `src/cli/command.ts`; create `scripts/dev/demo-m3-s7.ts`; create `src/cli/commands/login.test.ts`
- Gives:
  - `LOGIN_COMMANDS` in `src/cli/commands/login.ts`: `const LOGIN_COMMANDS: CommandSpec[]`
  - `attachTerminal` in `src/cli/commands/attach.ts`: `attachTerminal(context: CliContext, target: { workspace: string; terminal: string }): Promise<Outcome<{ exitCode?: number }, "no_terminal">>`
- Uses:
  - `HarnessView.accounts` in `src/shared/api/harnesses.ts`: `accounts: { provider: string; needsRefresh: boolean }[]` (M3-S7-T05)
  - `Login` in `src/shared/api/logins.ts`: `type Login = { id: string; name: string; group: "models" | "git" | "other"; signedIn: boolean; account?: string; at?: number; expiresAt?: number; renewedAt?: number; problem?: string; use: "login" | "key"; harnesses: string[]; projects?: string[] | "all"; copies: CredentialPlace[] }` (M3-S7-T03)
  - `login.open` in `src/shared/api/logins.ts`: `login.open({ provider?: string; way?: number; server?: string; projectId?: string; hostId?: string }): RoomView` (M3-S7-T04c)
  - `login.save` in `src/shared/api/logins.ts`: `login.save({ room: string; name: string; files: string[]; projects: string[] | "all" }): Login` (M3-S7-T04c)
  - `login.token` in `src/shared/api/logins.ts`: `login.token({ provider: string; token: string }): Login` (M3-S7-T03)
  - `login.adopt` in `src/shared/api/logins.ts`: `login.adopt({ workspaceId: string }): Login` (M3-S7-T10b)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>` (M3-S2-T12)
  - `refuseSecretArgument` in `src/cli/secret-input.ts`: `refuseSecretArgument(input: CommandInput, count: number): string | undefined` (M3-S2-T12)
  - `startAccountDestination` in `src/testing/account-server.ts`: `startAccountDestination(target: E2eTarget): Promise<{ attach(gate: string): Promise<void>; setMode(mode: AccountMode): Promise<void>; requests(): Promise<{ grant: "code" | "refresh"; at: number }[]>; cleanup(): Promise<void> }>` (M3-S7-T04)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** A person signs in, imports and lists logins with `mindhead login`, and learns before a sign-in if only a key operates with a harness.

**Steps**
1. `mindhead login` reads the list `login` of the state and prints `table` with `NAME`, `PROVIDER`, `ACCOUNT`, `EXPIRES`, `PROJECTS` and `COPIES`, and the `problem` of each login below it. It prints no value.
2. In `attach.ts`, export the part that connects a terminal as `attachTerminal`. `mindhead login <provider>` sends `login.open`, attaches the terminal of the room, and sends `login.save` with the name of the provider after the program of the room ended with 0. Else it sends `login.close` and exits with 1.
3. `--key` and `--token` read the value with `readSecretValue` and send `login.token`. `refuseSecretArgument` refuses a value in the arguments (CLI-49).
4. Read `accounts` of each `HarnessView` in the list `harness` of the state. If each harness of the provider has `needsRefresh: true`, print `<harness> needs the refresh token of the account in the workspace, and Mindhead does not send it. Use an API key: mindhead login <provider> --key`. Send no `login.open` and exit with 1 (LGN-45).
5. If only some of them have it, print the same first sentence for each one and continue. `mindhead login import <workspace>` sends `login.adopt` and prints `The login <name> now has the sign-in of <workspace>.`
6. Create `scripts/dev/demo-m3-s7.ts` with `startAccountDestination`. Step 1 signs in through a room. Step 2 prints the two files with their modes. Step 3 starts a workspace and prints its login copy with `refresh_token` `""`. Step 4 sets the policy off and prints the empty copy and the state `exited`. It prints only the length of a token.
7. The script prints `STEP <n> OK` for each step and `M3-S7 DEMO PASSED` as its last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-45: the client tells the cause before a sign-in` | `src/cli/commands/login.test.ts` | With one harness `needy` with `needsRefresh: true` in the state, `login p1` prints the sentence of step 4 with `needy` and `mindhead login p1 --key`, exits with 1, and the `RecordingTarget` got no `login.open`. |
| `LGN-45: a key from standard input is stored without an output` | same | `login p1 --key` with a random value on standard input gives one `login.token` with the value and exits with 0. Standard output and standard error do not contain it. |
| `LGN-45: a provider with a normal account opens a room` | same | For a provider with `needsRefresh: false`, the target gets `login.open`, and the output has no `API key`. |

**Acceptance**

```sh
bun test src/cli/commands/login.test.ts
bun scripts/dev/demo-m3-s7.ts
bun run check
```

Expected: `3 pass`, `0 fail`; the last line is `M3-S7 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The command `login` has no option that takes a secret value.
- [ ] The demonstration makes random tokens and prints only their length.

**Out of scope.** `logout`, `login add`, `login remove`, `login share` and `login renew` (M3-S8).

### M3-S7-T14 Give the gate the domains of the harness and the logins

- Size: medium
- Depends on: M3-S7-T13
- Implements: none
- Secondary: EGR-14
- Read: docs/specs/isolation/network-access.md, the requirement EGR-14 (`python3 docs/build/tools/plan.py req EGR-14`)
- Files: create `src/controller/network-access/workspace-rules.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/network-access/workspace-rules.test.ts`; create `tests/e2e/harness-domains.test.ts`
- Gives:
  - `workspaceRuleSources` in `src/controller/network-access/workspace-rules.ts`: `workspaceRuleSources(controller: Controller, workspaceId: string): Promise<Outcome<RuleSources, "not_readable">>`
  - `StartExtras` in `src/controller/lifecycle/start-steps.ts`: `type StartExtras = { ruleSources?(workspaceId: string): Promise<Outcome<RuleSources, string>> }`
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands | AgentStep, extras?: StartExtras): StartStep[]`
- Uses:
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S11-T01)
  - `RuleSources` in `src/controller/network-access/rule-sources.ts`: `type RuleSources = { workspace: string[]; harness: string[]; logins: string[]; configuration: string[] }` (M2-S3-T09)
  - `gateRules` in `src/controller/network-access/rule-sources.ts`: `gateRules(mode: "public" | "allowlist", sources: RuleSources): Outcome<GateRules, "bad_rule">` (M2-S3-T09)
  - `selectCredentials` in `src/controller/logins/select-credentials.ts`: `selectCredentials(input: SelectionInput): CredentialSelection` (M3-S7-T05)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService` (M1-S5-T15)
  - `claudeHarness` in `src/controller/harnesses/claude-definition.ts`: `const claudeHarness: BuiltInHarness` (M3-S6-T13)
  - `hostPermitsLogins` in `src/controller/logins/select-credentials.ts`: `hostPermitsLogins(store: Store, hostId: string): boolean` (M3-S7-T12)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands | AgentStep): StartStep[]` (M3-S3-T03)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** In the mode `allowlist`, the gate permits the hosts that the harness and its logins need, and no others.

**Steps**
1. In `workspace-rules.ts`, export `workspaceRuleSources`. `workspace` is `startSettings.allow` of the workspace record, `harness` is `domains` of its harness, and `configuration` is `allow` of the global settings.
2. `logins` has the host of `git` of each login that `selectCredentials` gives in `projectLogins`, with the policy of the host. A login that does not go to the workspace adds no host.
3. In `start-steps.ts`, export `StartExtras`, the third parameter of `makeStartSteps`. The step `containers` gives the result of `ruleSources` to `gateRules` in the place of its present sources; without the function, these stay. A `failure` stops the start with the message of the rule.
4. In `open-lifecycle.ts`, add the optional part `extras` to `LifecycleParts`. In `start-controller.ts`, its `ruleSources` calls `workspaceRuleSources`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-14: the rules have the domains of the harness and the host of a login` | `src/controller/network-access/workspace-rules.test.ts` | With `claudeHarness`, a login with `git.host` `git.test`, `allow` `["a.test", "api.anthropic.com"]` of the workspace and `["a.test"]` of the settings, the `allow` of `gateRules("allowlist", ...)` has `a.test`, `git.test` and the 4 domains of the fact `domains`, each one time. |
| `EGR-14: a login of a different project adds no host` | same | With the login shared with the other project, `logins` is `[]`. |
| `EGR-14: the gate of a real workspace has the domain of its harness` | `tests/e2e/harness-domains.test.ts` | A workspace in the mode `allowlist` with the domain `listed.test` in the scripted definition, and its gate attached to `startTestDestination`: `curl -s -o /dev/null -w '%{http_code}'` prints `200` for `http://listed.test/` and `403` for `http://unlisted.test/`. |

**Acceptance**

```sh
bun test src/controller/network-access/workspace-rules.test.ts
bun test tests/e2e/harness-domains.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One function collects the four sources of a workspace.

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
