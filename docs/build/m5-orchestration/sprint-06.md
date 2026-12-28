# M5-S6 Usage

Milestone: M5 orchestration
Sprint: M5-S6
Depends on: M5-S5
Requirements: USG 1-49; CLI 32
Specifications: docs/specs/agents/usage.md, docs/specs/interfaces/command-line.md
Tasks: 24
New dependencies: none

## Goal

A person sees how much of each plan and key is used, with the source and the age of each figure.
A usage limit holds the tasks of that provider, tells each reader one time, and the work continues by itself when the limit ends.
One documented provider interface is complete, and all other cases run against a stand-in.

## Prerequisites

Each earlier sprint is checked off.

```sh
python3 docs/build/tools/plan.py status | grep M5-S5
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: `M5-S5` with `done`; exit code 0; `true`.

## Deliveries

- D1: The controller keeps usage figures from the providers and from the harness (M5-S6-T01, M5-S6-T02, M5-S6-T04, M5-S6-T04b, M5-S6-T05, M5-S6-T05b, M5-S6-T06, M5-S6-T06b).
- D2: A refusal or a limit of a provider changes the provider status and tells the person one time (M5-S6-T07, M5-S6-T07b, M5-S6-T07c, M5-S6-T11).
- D3: Tasks wait for a limit to end and then continue, also without a known end time (M5-S6-T08, M5-S6-T09, M5-S6-T09b, M5-S6-T10, M5-S6-T13c).
- D4: Preferences and amounts of money obey USG-36 to USG-41 and USG-49, and `mindhead usage` shows the figures (M5-S6-T03, M5-S6-T03b, M5-S6-T12, M5-S6-T12b, M5-S6-T13, M5-S6-T13b).
- D5: The stand-in `provider-server` answers the usage questions in the tests (M5-S6-T01).

## Tasks

### M5-S6-T01 Ask one provider for its usage

- Size: medium
- Depends on: none
- Implements: USG-14, USG-18
- Read: docs/specs/agents/usage.md sections 4.1 and 4.2; docs/build/conventions.md section 6.5
- Files: create `src/testing/provider-server.ts`; create `src/shared/usage.ts`; create `src/controller/usage/provider-interfaces.ts`; create `src/controller/usage/ask-provider.ts`; create `src/controller/usage/ask-provider.test.ts`
- Gives:
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>`
  - `ProviderServer` in `src/testing/provider-server.ts`: `interface ProviderServer { url: string; requests: { method: string; path: string; headers: Record<string, string> }[]; setMode(mode: ProviderMode): void; setUsage(answer: unknown): void; close(): Promise<void> }`
  - `UsageSource` in `src/shared/usage.ts`: `type UsageSource = "provider" | "provider_undocumented" | "harness" | "refusal"`
  - `UsageFigure` in `src/shared/usage.ts`: `type UsageFigure = { provider: string; account: string; period: string; periodMs: number | null; usedPercent: number | null; used: number | null; limit: number | null; left: number | null; unit: string | null; endsAt: number | null; source: UsageSource; at: number }`
  - `ProviderInterface` in `src/controller/usage/provider-interfaces.ts`: `interface ProviderInterface { provider: string; documented: boolean; url: string; headers(credential: Secret): Record<string, string>; read(answer: unknown): Outcome<ProviderFigure[]> }`
  - `PROVIDER_INTERFACES` in `src/controller/usage/provider-interfaces.ts`: `const PROVIDER_INTERFACES: ProviderInterface[]`
  - `askProvider` in `src/controller/usage/ask-provider.ts`: `askProvider(entry: ProviderInterface, account: string, credential: Secret, clock: Clock): Promise<Outcome<UsageFigure[], "refused_credential" | "provider_error">>`
  - `ProviderMode` in `src/testing/provider-server.ts`: `type ProviderMode = "ok" | "silent" | "error" | "damaged" | "unauthorized"`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller gets usage figures from one provider behind one interface, and a later provider needs only a new table entry.

**Steps**
1. In `provider-server.ts`, export `startProviderServer`. It listens on `127.0.0.1` and a free port with `Bun.serve`. `type ProviderMode = "ok" | "silent" | "error" | "damaged" | "unauthorized"`, and `ok` is the default. `requests` has each request in the sequence of its arrival.
2. `GET /api/v1/key` answers in the mode `ok` with `{ "data": { "limit": 500, "limit_reset": "weekly", "limit_remaining": 400, "usage": 420 } }`, or with the value of `setUsage`. `silent` never answers, `error` gives the status 500, `damaged` gives the first 20 characters of the JSON with the status 200, and `unauthorized` gives 401. `close` also ends the connections that wait.
3. In `usage.ts`, export `UsageSource` and `UsageFigure`. `null` means that the value is not known. `account` is the account that the figure is about. `period` is the name of the limit period, for example `5h`, and `periodMs` its length.
4. In `provider-interfaces.ts`, export `ProviderInterface`, `type ProviderFigure = Omit<UsageFigure, "account" | "source" | "at">` and `PROVIDER_INTERFACES` with one entry: the provider `openrouter`, `documented: true`, the address `https://openrouter.ai/api/v1/key` and the header `Authorization: Bearer <key>`. A comment names its public description `https://openrouter.ai/docs/api-reference/limits`.
5. The `read` of `openrouter` reads `limit`, `limit_reset`, `limit_remaining` and `usage` of `data` with a `zod` schema, in which each value can be `null`. `period` is `limit_reset`, or `all` for `null`. `periodMs` is 86400000 for `daily`, 604800000 for `weekly`, 2592000000 for `monthly`, else `null`. `unit` is `USD`, `left` is `limit_remaining`, `used` is `usage`, and `endsAt` is `null`.
6. For a `limit` above 0, `usedPercent` is `100 * (limit - limit_remaining) / limit`. Else it is `null`. Data that the schema refuses gives `unknown("bad_answer", "The answer of <provider> is not readable.")`.
7. In `ask-provider.ts`, export `askProvider`. It sends one `GET` with `fetch` and gives each figure the source `provider`, or `provider_undocumented` for `documented: false`, and `at: clock.now()`. The status 401 or 403 gives `failure("refused_credential", "<provider> refused the credential.")`, each other status above 299 `failure("provider_error", "<provider> answered with the status <n>.")`.
8. At `USAGE_QUESTION_LIMIT_MS = 10000 // USG-14` of `clock.after`, abort the request and give `unknown("timeout", "<provider> did not answer in 10 seconds.")`. A connection that breaks gives `unknown("connection_lost", "The connection to <provider> ended.")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-14: a provider without an answer in 10 seconds gives not known` | `src/controller/usage/ask-provider.test.ts` | The entry is `{ ...PROVIDER_INTERFACES[0], url: server.url + "/api/v1/key" }`, and the server is `silent`. After `TestClock.advance(9999)` the promise of `askProvider` is open. After `advance(1)` more it is `unknown` with the cause `timeout`. |
| `USG-14 USG-18: each bad answer has its own result` | same | The modes `error` and `unauthorized` give a `failure` with `provider_error` and `refused_credential`. The mode `damaged` gives `unknown` with the cause `bad_answer`. A server that was closed before the call gives `unknown` with `connection_lost`. |
| `USG-18: one damaged answer does not stop the other providers` | same | Two servers, the first one `damaged`. `Promise.all` of two calls of `askProvider` gives `unknown` for the first one, and for the second one a `success` with 1 figure. |
| `USG-18: the documented answer gives one figure` | same | The answer of the mode `ok` gives 1 figure with `usedPercent: 20`, `left: 400`, `unit: "USD"`, `period: "weekly"` and `source: "provider"`. `setUsage({ data: { limit: null, limit_reset: null, limit_remaining: null, usage: 3 } })` gives `usedPercent: null` and `period: "all"`. |

**Acceptance**

```sh
bun test src/controller/usage/ask-provider.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ask-provider.ts` does not contain the text `openrouter`.
- [ ] The credential has the type `Secret`, and no message of an `Outcome` contains it.

**Out of scope.** Times between questions (M5-S6-T04). Interfaces that are not documented (M5-S6-T05).

**Common mistakes.** Do not read `limit: null` as a used-up or a free plan. It means that there is no share to show.

### M5-S6-T02 Keep the figures and select one

- Size: medium
- Depends on: M5-S6-T01
- Implements: USG-6, USG-7, USG-8, USG-9
- Read: docs/specs/agents/usage.md section 4.2 table 1 and section 4.3; docs/specs/interfaces/data-model.md table 5 row "Usage"
- Files: create `src/controller/usage/figures.ts`; change `src/shared/usage.ts`; change `src/shared/records/credentials.ts`; change `src/controller/data-model/credential-records.test.ts`; create `src/controller/usage/figures.test.ts`
- Gives:
  - `UsageView` in `src/shared/usage.ts`: `type UsageView = ProviderUsage & { nextTryAt?: number; interface?: "none" | "off" | "on" }`
  - `usageKind` in `src/shared/records/credentials.ts`: `const usageKind: RecordKind<{ provider: string; period: string; account: string; figures: UsageFigure[] }> // key: [provider, period]; at most one figure for each source`
  - `recordFigures` in `src/controller/usage/figures.ts`: `recordFigures(store: Store, figures: UsageFigure[]): Promise<Outcome<true, string>>`
  - `selectFigure` in `src/controller/usage/figures.ts`: `selectFigure(figures: UsageFigure[], now: number): Found<UsageFigure>`
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]`
- Uses:
  - `UsageFigure` in `src/shared/usage.ts`: `type UsageFigure = { provider: string; account: string; period: string; periodMs: number | null; usedPercent: number | null; used: number | null; limit: number | null; left: number | null; unit: string | null; endsAt: number | null; source: UsageSource; at: number }` (M5-S6-T01)
  - `ProviderUsage` in `src/shared/api/types.ts`: `type ProviderUsage = z.infer<typeof providerUsageSchema>` (M4-S1-T06b)
  - `loginKind` in `src/shared/records/credentials.ts`: `const loginKind: RecordKind<LoginRecord>` (M0-S3-T07)
  - `providerDefinitionKind` in `src/shared/records/credentials.ts`: `const providerDefinitionKind: RecordKind<ProviderDefinitionRecord>` (M0-S3-T07)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** The store keeps the newest figure of each source, and one function gives the figure that is in effect now.

**Steps**
1. In `credentials.ts`, change the value of `usageKind` to `{ provider, period, account, figures }` with a `zod` schema for `UsageFigure` of `src/shared/usage.ts`. In `credential-records.test.ts`, change the sample value of the kind `usage` to this form.
2. In `src/shared/usage.ts`, export `UsageView`: the type `ProviderUsage` of table 16 with two optional fields that M5-S6-T10 and M5-S6-T13b fill (addition to the specification). Do not change `providerUsageSchema`: a test compares it with table 16, and it keeps unknown fields.
3. In `figures.ts`, export `recordFigures`. In one `store.transact`, it replaces the figure of the same provider, period and source if the new `at` is later. If the `account` of the record is different, it first removes all figures of the record.
4. Export the pure function `selectFigure` with `FIGURE_GOOD_MS = 3600000 // USG-6`. It first drops each figure whose `endsAt` is `now` or earlier (USG-8).
5. From the others, it takes the first source in the sequence `provider`, `provider_undocumented`, `harness`, `refusal` whose figure is not older than `FIGURE_GOOD_MS`. If there is none, it takes the figure with the latest `at` (USG-7). Without a figure it gives `ABSENT`.
6. Export the pure `providerStatus(figures: UsageFigure[], limited: boolean): "limited" | "near" | "ok" | "unknown"`. `limited` or a `usedPercent` of 100 or more gives `limited`, `NEAR_PERCENT = 80` or more gives `near`, each other figure gives `ok`, and an empty list gives `unknown`.
7. Export `readUsage`. It gives one `UsageView` for each provider that has a record of `loginKind`, `providerDefinitionKind` or `usageKind`, in the sequence of the names. `figures` has the result of `selectFigure` for each period, with `label` = the period and `resetsAt` = `endsAt`. A value `null` is an absent field.
8. In `readUsage`, `bias` is `none` (M5-S6-T12 reads the preference), `problem` is the text of `problems` for this provider, and `limitedUntil` is the `endsAt` of the figure of 100 percent, if there is one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-6: a good figure of the provider wins over a newer one of the harness` | `src/controller/usage/figures.test.ts` | A `provider` figure of 20 percent at time 0 and a `harness` figure of 30 percent at 60000: at 120000, `selectFigure` gives 20. At 3660000 with a new `harness` figure of 40 percent, it gives 40. |
| `USG-7: without a good figure the newest one is in effect` | same | Two figures with `at` 0 and 1000 and `now` 7200000: the result has `at: 1000` and its own `source`. |
| `USG-8: the figure of an ended limit period is not shown` | same | A figure of 90 percent with `endsAt: 60000`: at 0, `readUsage` gives `status: "near"`. At 120000 it gives `status: "unknown"` and `figures: []`. |
| `USG-9: a restart keeps the correct age` | same | Store a figure with `at: 0` in a store of `openStore`, close it, advance the `TestClock` by 600000 and open the same directory again. `readUsage(store, clock.now())` has a figure with `at: 0`, thus its age is 600000. |

**Acceptance**

```sh
bun test src/controller/usage/figures.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `selectFigure` reads no store and no clock.
- [ ] `providerStatus` is the only function that gives a status.

**Out of scope.** The status `limited` because of a refusal (M5-S6-T07b). The preference (M5-S6-T12).

**Common mistakes.** An absent figure is `null` and the status `unknown`. Never write 0 percent for it.

### M5-S6-T03 Give the usage in the state

- Size: medium
- Depends on: M5-S6-T02
- Implements: USG-1, USG-2, USG-3, USG-4
- Read: docs/specs/interfaces/command-line.md table 6 rows of `usage` and section "Output"; docs/specs/interfaces/server-interface.md table 4 row "Usage" and table 25 rows of `usage`
- Files: create `src/shared/usage-text.ts`; create `src/controller/usage/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/shared/usage-text.test.ts`; create `src/controller/usage/calls.test.ts`
- Gives:
  - `sourceText` in `src/shared/usage-text.ts`: `sourceText(source: string): string`
  - `ageText` in `src/shared/usage-text.ts`: `ageText(ageMs: number): string`
  - `usageLines` in `src/shared/usage-text.ts`: `usageLines(usage: UsageView, now: number): string[]`
  - `usageObjects` in `src/controller/usage/calls.ts`: `usageObjects(controller: Controller): ({ id: string } & UsageView)[]`
  - `usageHandlers` in `src/controller/usage/calls.ts`: `usageHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `usage.refresh` in `src/shared/api/accounts.ts`: `usage.refresh({ provider?: string }): { usage: ProviderUsage[] }` (M4-S1-T08b)
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]` (M5-S6-T02)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `CredentialStore` in `src/controller/logins/credential-store.ts`: `interface CredentialStore { logins(): StoredLogin[]; values(id: string): LoginRead; save(login: NewLogin, values?: LoginValues): Promise<Outcome<StoredLogin, CredentialRefusal>>; removeLogin(id: string): Promise<Outcome<true, CredentialRefusal>>; keys: KeyStore }` (M3-S7-T02)

**Goal.** The server state has the usage of each provider, and one shared file has the words that all clients show for it.

**Steps**
1. In `usage-text.ts`, export `sourceText`: `provider` gives `Measured by the provider`, `provider_undocumented` gives `Measured by the provider, not documented`, `harness` gives `Told by the harness`, `refusal` gives `Seen in a refusal`. Each other text gives `Source not known`.
2. Export `ageText`. It rounds down and gives `<n> min` below 60 minutes, `<n> h` below 48 hours, and `<n> d` above.
3. Export `usageLines`. Each figure gives one line with these parts, joined by `, `: `<label>: <usedPercent>% used` (or `<label>` without a share), `<left> <unit> left` if `left` is there, the text of `sourceText`, and `<age> old`.
4. Without a figure, `usageLines` gives the one line `usage not known`. If `problem` is there, the last line is `problem: <text>`.
5. In `calls.ts`, export `usageObjects`: each item of `readUsage(controller.store, controller.clock.now())`, with `id` = the provider. Export `usageHandlers` with the handler `usage.refresh`. It gives `{ usage: usageObjects(controller) }`. M5-S6-T04b adds the question. Add `usageHandlers(controller)` to `productHandlers` in `state.ts`.
6. In `state.ts`, let the reader `usage` of `STATE_READERS` call `usageObjects`. Later cards of this sprint change only `usageObjects`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-1: each source has its name` | `src/shared/usage-text.test.ts` | `sourceText` of the four sources gives the four texts of step 1. |
| `USG-2: the age is in the line` | same | A figure `{ label: "5h", usedPercent: 20, source: "provider", at: 0 }` and `now` 10800000 give `5h: 20% used, Measured by the provider, 3 h old`. |
| `USG-3: an interface that is not documented has a mark` | same | Of four figures with the four sources, only the line of `provider_undocumented` contains `not documented`. |
| `USG-4: an unknown usage has no number` | same | `figures: []` gives exactly `["usage not known"]`. |
| `USG-1 USG-2 USG-4: the state has each provider with its figures` | `src/controller/usage/calls.test.ts` | A server of `startTestServer` with two logins of `controller.credentials.save` and one stored figure: the `body` of `call("state")` has two objects in `result.objects.usage`. One has 1 figure with `source` and `at`, the other has `figures: []` and `status: "unknown"`. |

**Acceptance**

```sh
bun test src/shared/usage-text.test.ts src/controller/usage/calls.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/usage-text.ts` is the only file with the names of the sources.
- [ ] No object of the kind `usage` has a field for an account or a credential.

**Out of scope.** The command (M5-S6-T03b). The page of the window (M5-S6-T13).

**Common mistakes.** A `null` or absent share is not 0 percent. Omit the part of the line.

### M5-S6-T03b Print the usage in the CLI

- Size: small
- Depends on: M5-S6-T02, M5-S6-T03
- Implements: none
- Secondary: USG-1, USG-2, USG-3, USG-4, USG-17
- Read: docs/specs/interfaces/command-line.md table 6 rows of `usage`
- Files: create `src/cli/commands/usage.ts`; change `src/cli/command.ts`; create `src/cli/commands/usage.test.ts`
- Gives:
  - `USAGE_COMMANDS` in `src/cli/commands/usage.ts`: `const USAGE_COMMANDS: CommandSpec[]`
  - `mindhead usage` in `src/cli/commands/usage.ts`: `mindhead usage [--now]`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `usage.refresh` in `src/shared/api/accounts.ts`: `usage.refresh({ provider?: string }): { usage: ProviderUsage[] }` (M4-S1-T08b)
  - `usageLines` in `src/shared/usage-text.ts`: `usageLines(usage: UsageView, now: number): string[]` (M5-S6-T03)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `UsageView` in `src/shared/usage.ts`: `type UsageView = ProviderUsage & { nextTryAt?: number; interface?: "none" | "off" | "on" }` (M5-S6-T02)
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `CliBench` in `src/testing/cli-bench.ts`: `type CliBench = { client: ApiClient; run(argv: string[], options?: { answers?: string[]; terminal?: boolean; stdin?: string; cwd?: string }): Promise<{ exitCode: number; stdout: string; stderr: string }>; stop(): Promise<void> }` (M3-S2-T04)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)

**Goal.** `mindhead usage` prints each provider with its status, its figures, their source and their age, from the server state.

**Steps**
1. In `src/cli/commands/usage.ts`, export `USAGE_COMMANDS` with the command `usage` and its option `--now`. Add the list to `COMMANDS`.
2. Without `--now`, get the client with `context.connect()` of the `CliContext`, call `state` and take `objects.usage`. With `--now`, call `usage.refresh` with `{}` and take `usage`.
3. For each provider, print the line `<provider>: <status>`, then each line of `usageLines` with two spaces before it. Take the present time from `systemClock`. `data` of the result is the list of `UsageView`, thus `--json` prints it.
4. Without a provider, print `No provider is in use.` An answer that is `failure` or `unknown` goes through `resultOf` with the text `The usage was not read.` as `what`, and never prints this line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-1 USG-2 USG-3 USG-4: mindhead usage prints the same facts` | `src/cli/commands/usage.test.ts` | A `RecordingTarget` answers `state` with four objects of the kind `usage`, of which three have a figure of the sources `provider`, `provider_undocumented` and `harness` with `at` = `systemClock.now()`. `run(["usage"])` of `makeCliBench(target)`: The output contains `Measured by the provider`, one time `not documented`, `Told by the harness`, `0 min old` and one time `usage not known`. The exit code is 0. |
| `USG-17: --now asks before it prints` | same | On `makeCliBench(new RecordingTarget())`, whose answer to `usage.refresh` is `{ usage: [] }`, `run(["usage", "--now"])` records exactly one call `usage.refresh` with `{}` and no call `state`. |

**Acceptance**

```sh
bun test src/cli/commands/usage.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usage.ts` contains no name of a source and no text for an age.

**Out of scope.** `usage bias` (M5-S6-T12b) and `usage interface` (M5-S6-T05b).

### M5-S6-T04 Ask at intervals and after failures

- Size: small
- Depends on: M5-S6-T01
- Implements: USG-13, USG-15, USG-16, USG-17
- Read: docs/specs/agents/usage.md section 4.2; docs/build/conventions.md section 5.5
- Files: create `src/controller/usage/question-timer.ts`; create `src/controller/usage/question-timer.test.ts`
- Gives:
  - `QuestionTimer` in `src/controller/usage/question-timer.ts`: `class QuestionTimer { constructor(deps: QuestionDeps); start(): void; stop(): void; askNow(provider?: string): Promise<{ provider: string; waitMs: number }[]>; signedIn(provider: string): void; problems(): ReadonlyMap<string, string> }`
  - `QuestionDeps` in `src/controller/usage/question-timer.ts`: `type QuestionDeps = { clock: Clock; ask(provider: string): Promise<Outcome<UsageFigure[], string>>; providersInUse(): string[]; save(figures: UsageFigure[]): Promise<Outcome<true, string>> }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each provider in use gets a usage question every 5 minutes, and less frequently after failures.

**Steps**
1. In `question-timer.ts`, export `QuestionTimer`. With `clock.after`, ask each provider of `providersInUse()` at the start and then each `QUESTION_INTERVAL_MS = 300000 // USG-13`. A `success` goes to `save`.
2. After `unknown` or each `failure` other than `refused_credential`, double the interval of that provider up to `QUESTION_INTERVAL_MAX_MS = 3600000 // USG-15`. A `success` sets it back to 5 minutes. Keep the `message` of the last bad result for `problems()`, and delete it at a `success`.
3. After `refused_credential`, wait `REFUSED_WAIT_MS = 3600000 // USG-16`. `signedIn` asks this provider immediately.
4. `askNow` asks each provider in use, or the named one, if its last question started `ASK_NOW_MIN_MS = 30000 // USG-17` ago or earlier. It gives `{ provider, waitMs }` for each other one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-13: only a provider in use gets a question each 5 minutes` | `src/controller/usage/question-timer.test.ts` | `providersInUse` gives `["a"]`, and `ask` counts its calls. After `start()` and `TestClock.advance` of 6 times 300000 ms, `ask` has 7 calls for `a` (the first one at the start) and 0 for `b`. |
| `USG-15: failures double the interval up to 60 minutes` | same | `ask` gives `failure("provider_error", "x")`. The times between its calls are 10, 20, 40, 60 and 60 minutes. After a `success` the next call comes after 5 minutes. |
| `USG-16: a refused credential waits 60 minutes or for a sign-in` | same | `ask` gives `failure("refused_credential", "x")`. There is no second call after 3599999 ms and one after 3600000 ms. In a new timer, `signedIn("a")` gives the second call without an advance. |
| `USG-17: a second request in 30 seconds asks nobody` | same | `askNow()`, an advance of 10000 ms and `askNow()` again give 1 call of `ask`. The second result is `[{ provider: "a", waitMs: 20000 }]`. |

**Acceptance**

```sh
bun test src/controller/usage/question-timer.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] All times come from the `Clock`, and no test waits for real time.
- [ ] The four limits are constants with their requirement in a comment.

**Out of scope.** The credentials and the start with the controller (M5-S6-T04b).

### M5-S6-T04b Ask with the credential of the provider

- Size: medium
- Depends on: M5-S6-T01, M5-S6-T02, M5-S6-T03, M5-S6-T04
- Implements: USG-10, USG-12
- Secondary: USG-16, USG-17
- Read: docs/specs/agents/usage.md section 4.2
- Files: create `src/controller/usage/agent-provider.ts`; change `src/controller/usage/calls.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/usage/agent-provider.test.ts`
- Gives:
  - `providerOf` in `src/controller/usage/agent-provider.ts`: `providerOf(definition: HarnessDefinition, model: string | undefined): string`
  - `presentAccount` in `src/controller/usage/agent-provider.ts`: `presentAccount(store: Store, provider: string): string`
  - `usageCredential` in `src/controller/usage/agent-provider.ts`: `usageCredential(controller: Controller, provider: string): Promise<Outcome<Found<Secret>, "not_readable">>`
  - `Controller.usageQuestions` in `src/controller/components/start-controller.ts`: `controller.usageQuestions: QuestionTimer`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>`
- Uses:
  - `loginKind` in `src/shared/records/credentials.ts`: `const loginKind: RecordKind<LoginRecord>` (M0-S3-T07)
  - `usage.refresh` in `src/shared/api/accounts.ts`: `usage.refresh({ provider?: string }): { usage: ProviderUsage[] }` (M4-S1-T08b)
  - `askProvider` in `src/controller/usage/ask-provider.ts`: `askProvider(entry: ProviderInterface, account: string, credential: Secret, clock: Clock): Promise<Outcome<UsageFigure[], "refused_credential" | "provider_error">>` (M5-S6-T01)
  - `recordFigures` in `src/controller/usage/figures.ts`: `recordFigures(store: Store, figures: UsageFigure[]): Promise<Outcome<true, string>>` (M5-S6-T02)
  - `PROVIDER_INTERFACES` in `src/controller/usage/provider-interfaces.ts`: `const PROVIDER_INTERFACES: ProviderInterface[]` (M5-S6-T01)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `keyNameOf` in `src/controller/logins/login-view.ts`: `keyNameOf(harnesses: KnownHarness[], provider: string): Found<string>` (M3-S7-T03)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `onCommit` in `src/controller/store/store.ts`: `onCommit(store: Store, run: () => void): () => void` (M4-S1-T01b)
  - `usageObjects` in `src/controller/usage/calls.ts`: `usageObjects(controller: Controller): ({ id: string } & UsageView)[]` (M5-S6-T03)
  - `QuestionTimer` in `src/controller/usage/question-timer.ts`: `class QuestionTimer { constructor(deps: QuestionDeps); start(): void; stop(): void; askNow(provider?: string): Promise<{ provider: string; waitMs: number }[]>; signedIn(provider: string): void; problems(): ReadonlyMap<string, string> }` (M5-S6-T04)

**Goal.** The controller asks the providers in use, and never sends a credential of a different provider.

**Steps**
1. In `agent-provider.ts`, export `providerOf`. It gives the text before the first `/` of the model, else the first key of `accounts` of the definition, else its `id`.
2. Export `presentAccount`. It gives the `account` of the record of `loginKind` for this provider, or its login identifier if it has none. Without a login record it gives `key`, because the provider is then used with a key (addition to the specification).
3. Export `usageCredential`. It takes the name of `keyNameOf(controller.harnesses.list(), provider)` and gives the answer of `await controller.credentials.keys.get(<name>)`. Without a name or a key, it gives the `accessToken` of `await controller.credentials.values(provider)`, else `ABSENT`. A `failure` of a read stays a `failure`. It uses no other entry (USG-10).
4. In `start-controller.ts`, add the option `providerInterfaces` with the default `PROVIDER_INTERFACES`. All options of the earlier form stay, also those that the signature in Gives does not show. 
5. Make the field `usageQuestions`, a `QuestionTimer`. Its `ask` calls `askProvider` with `presentAccount` and `usageCredential`, and its `save` calls `recordFigures`. If `usageCredential` gives `ABSENT`, `ask` gives `failure("no_credential", "There is no credential for <provider>.")` and sends nothing. A `failure` of `usageCredential` goes back unchanged. Start and stop it with the controller.
6. `providersInUse` gives each provider of `providerInterfaces` that `providerOf` gives for the harness and the model of a workspace record in the state `running`.
7. In a function of `onCommit`, compare the `revision` of each record of `loginKind` with the earlier one, and call `signedIn` for each provider with a higher or a new one. No function of this card renews or writes a login (USG-12).
8. In `calls.ts`, let `usage.refresh` call `controller.usageQuestions.askNow`, and give `problem: "Asked less than 30 seconds ago. Ask again in <n> seconds."` for each provider of its result, with `waitMs` rounded up to seconds. `usageObjects` now also uses the map `controller.usageQuestions.problems()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-10: each credential goes only to its provider` | `src/controller/usage/agent-provider.test.ts` | `startController` gets in `builtInHarnesses` two harnesses `a` and `b` with the `secrets` `A_KEY` and `B_KEY`. `controller.credentials.keys.set` stores a key for each. `askProvider` with the credential of `usageCredential` asks one server of `startProviderServer` for each one. Each `requests[0].headers.authorization` is `Bearer <the key of this provider>`. |
| `USG-12: a usage question does not change a login` | same | A login `a` of `controller.credentials.save`, and a server in the mode `unauthorized`. After `askNow("a")`, `values("a")` and the `revision` in `logins()` are equal to those before it. |
| `USG-16: a new sign-in asks again` | same | After the test above, a second `save` for `a` gives one more request without an advance of the `TestClock`. |
| `USG-17: a second request tells the time to wait` | same | Two calls of the handler `usage.refresh`, with an advance of 10000 ms between them: the server has 1 request, and the second result has `Ask again in 20 seconds.` in `problem`. |

**Acceptance**

```sh
bun test src/controller/usage/agent-provider.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No name of a harness or of a provider is in `agent-provider.ts`.

**Common mistakes.** The credential of a workspace copy is not the original. Take the original on the controller machine and do not send a question through a workspace.


### M5-S6-T05 Ask an undocumented interface only after permission

- Size: medium
- Depends on: M5-S6-T01, M5-S6-T03, M5-S6-T04b
- Implements: USG-42
- Read: docs/specs/agents/usage.md section 4.2 "Documented interfaces"
- Files: create `src/controller/usage/interface-permission.ts`; change `src/controller/usage/question-timer.ts`; change `src/controller/usage/calls.ts`; change `src/controller/components/start-controller.ts`; create `src/testing/fixtures/usage/plan-interface.json`; create `src/controller/usage/interface-permission.test.ts`
- Gives:
  - `setInterfacePermission` in `src/controller/usage/interface-permission.ts`: `setInterfacePermission(store: Store, interfaces: ProviderInterface[], provider: string, on: boolean, actor: ActionCaller): Promise<Outcome<boolean, "not_a_person" | "unknown_provider">>`
  - `interfacePermitted` in `src/controller/usage/interface-permission.ts`: `interfacePermitted(store: Store, provider: string): boolean`
- Uses:
  - `usageInterfaceKind` in `src/shared/records/credentials.ts`: `const usageInterfaceKind: RecordKind<{ provider: string; permitted: boolean }>` (M0-S3-T07)
  - `QuestionDeps` in `src/controller/usage/question-timer.ts`: `type QuestionDeps = { clock: Clock; ask(provider: string): Promise<Outcome<UsageFigure[], string>>; providersInUse(): string[]; save(figures: UsageFigure[]): Promise<Outcome<true, string>> }` (M5-S6-T04)
  - `usage.interface` in `src/shared/api/accounts.ts`: `usage.interface({ provider: string; on: boolean }): { provider: string; on: boolean }` (M4-S1-T08b)
  - `PROVIDER_INTERFACES` in `src/controller/usage/provider-interfaces.ts`: `const PROVIDER_INTERFACES: ProviderInterface[]` (M5-S6-T01)
  - `QuestionTimer` in `src/controller/usage/question-timer.ts`: `class QuestionTimer { constructor(deps: QuestionDeps); start(): void; stop(): void; askNow(provider?: string): Promise<{ provider: string; waitMs: number }[]>; signedIn(provider: string): void; problems(): ReadonlyMap<string, string> }` (M5-S6-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `usageObjects` in `src/controller/usage/calls.ts`: `usageObjects(controller: Controller): ({ id: string } & UsageView)[]` (M5-S6-T03)

**Goal.** The controller asks an undocumented interface only for a provider for which a person switched the questions on. The default is off.

**Steps**
1. In `interface-permission.ts`, export `setInterfacePermission`, which writes the record of `usageInterfaceKind`. An `actor.kind` other than `person` gives `failure("not_a_person", "Only a person can change this.")`. A provider that no entry with `documented: false` has gives `failure("unknown_provider", "<provider> has no interface of this type.")`.
2. Export `interfacePermitted`. Without a record, it gives `false`.
3. In `question-timer.ts`, add `permitted(provider: string): boolean` to `QuestionDeps`, and ask no provider for which it gives `false`, also in `askNow`. In `start-controller.ts`, it gives `true` for an entry with `documented: true`, and else `interfacePermitted`.
4. In `calls.ts`, add the handler `usage.interface`. It calls `setInterfacePermission` with `{ kind: "person" }` and gives `{ provider, on }`. Both reasons become the error `parameter-not-valid`. Let `usageObjects` fill the field `interface`: `none` without an entry with `documented: false`, else `on` or `off` of `interfacePermitted`.
5. Write the fixture `plan-interface.json`: `{ "periods": [{ "name": "5h", "ms": 18000000, "percent": 35, "endsAt": 18000000 }, { "name": "7d", "ms": 604800000, "percent": 60, "endsAt": 604800000 }] }`. The test makes the entry `plan-standin` with `documented: false`, whose `read` reads this form. The entry is not in `PROVIDER_INTERFACES`.
6. Add one entry to `docs/build/questions.md`: ask for the address, the headers and one real answer of the usage interface for the plan of the harness of the first complete case (table 5 of `docs/specs/product/definition.md`), because no specification has them. This question does not block the card: continue and record the card as done.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-42: without the permission there is no question` | `src/controller/usage/interface-permission.test.ts` | A `QuestionTimer` with `plan-standin` in use, and a server of `startProviderServer` with `setUsage` of the parsed file `plan-interface.json`. After 1800000 ms on the `TestClock`, `requests` is empty. After `setInterfacePermission(..., true, { kind: "person" })` and 300000 ms more, `requests` has 1 entry, and the stored figures have the source `provider_undocumented`. |
| `USG-42: an agent cannot give the permission` | same | The call with `{ kind: "agent", workspaceId: "w1" }` gives `failure` with `not_a_person`, and `interfacePermitted` gives `false`. |
| `USG-42: the call changes only an undocumented interface` | same | `setInterfacePermission` for `openrouter` gives `failure` with `unknown_provider`, and the store has no record of `usageInterfaceKind`. |

**Acceptance**

```sh
bun test src/controller/usage/interface-permission.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `PROVIDER_INTERFACES` has no entry with an address that a person did not give.
- [ ] `docs/build/questions.md` has the question with the status `open`.

**Out of scope.** The text about the risk in the command (M5-S6-T05b) and in the window (M5-S6-T13b).

**Common mistakes.** Do not write an address of a provider from memory. A wrong address sends a credential to a wrong server.

### M5-S6-T05b Tell the risk before the permission

- Size: medium
- Depends on: M5-S6-T03, M5-S6-T03b, M5-S6-T05
- Implements: USG-43
- Read: docs/specs/agents/usage.md section 4.2 "Documented interfaces"; docs/specs/interfaces/command-line.md section "Confirmation and force"
- Files: change `src/cli/commands/usage.ts`; change `src/shared/usage-text.ts`; change `src/cli/commands/usage.test.ts`
- Gives:
  - `INTERFACE_RISK` in `src/shared/usage-text.ts`: `const INTERFACE_RISK: readonly string[]`
  - `mindhead usage interface` in `src/cli/commands/usage.ts`: `mindhead usage interface <provider> <on/off>`
- Uses:
  - `usage.interface` in `src/shared/api/accounts.ts`: `usage.interface({ provider: string; on: boolean }): { provider: string; on: boolean }` (M4-S1-T08b)
  - `confirmation.add` in `src/shared/api/effects.ts`: `confirmation.add({ method: string; params: object; effect: string }): { id: string; expiresAt: number }` (M3-S2-T09)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `CliBench` in `src/testing/cli-bench.ts`: `type CliBench = { client: ApiClient; run(argv: string[], options?: { answers?: string[]; terminal?: boolean; stdin?: string; cwd?: string }): Promise<{ exitCode: number; stdout: string; stderr: string }>; stop(): Promise<void> }` (M3-S2-T04)

**Goal.** A person reads the risk of an undocumented interface before `mindhead usage interface` switches it on.

**Steps**
1. In `usage-text.ts`, export `INTERFACE_RISK` with these three texts: `The provider does not document this interface.`, `The provider can change or remove it without a notice.` and `The terms of the provider possibly prohibit the question. The risk is on your account.`
2. In `src/cli/commands/usage.ts`, add the command `usage interface` with two positionals. A second word other than `on` and `off` is a usage failure with the text `Write on or off.`
3. For `on`, print the three texts of `INTERFACE_RISK` on standard error, then ask there `Ask <provider> through this interface? [y/N]`. Only `y` or `yes` sends `usage.interface` with `on: true`. Each other answer prints `Nothing changed.` and ends with the exit code 1.
4. If standard input is not a terminal, print the three texts on standard error, send `confirmation.add` with `method: "usage.interface"`, its parameters and `effect: ""`, print `The Inbox has the confirmation request.`, and end with the exit code 3 (CLI-53).
5. For `off`, send `usage.interface` with `on: false` without a question. A success prints `Questions to <provider>: on` or `Questions to <provider>: off`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-43: the command tells the risk before the change` | `src/cli/commands/usage.test.ts` | `run(["usage", "interface", "plan-standin", "on"], { terminal: true, answers: ["n"] })` of `makeCliBench(new RecordingTarget())`: `stderr` contains `The provider does not document this interface.` before `[y/N]`, the exit code is 1, and no call `usage.interface` is recorded. With the answer `y`, exactly one call is recorded. |
| `USG-43: without a terminal nothing changes` | same | The same `run` with `terminal: false` has the exit code 3, its `stderr` contains the three texts, and the only recorded call is `confirmation.add`. |

**Acceptance**

```sh
bun test src/cli/commands/usage.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The three texts are in `INTERFACE_RISK` only.

**Common mistakes.** Do not send the call first and ask later. The text comes before the change.

### M5-S6-T06 Take figures from the harness

- Size: medium
- Depends on: M5-S6-T01, M5-S6-T02
- Implements: USG-5
- Read: docs/specs/agents/usage.md section 4.2 "Figures from a harness"; docs/build/conventions.md section 7
- Files: change `src/testing/scripted-harness/main.ts`; change `src/shared/link/catalog.ts`; change `src/shared/usage.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/agent-status/usage-report.test.ts`; change `src/testing/scripted-harness/main.test.ts`
- Gives:
  - `UsageReport` in `src/shared/usage.ts`: `type UsageReport = { runId: string; provider: string; period: string; periodMs: number; usedPercent: unknown; leftMs: unknown }`
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; statusTested: boolean; onChange(status: AgentStatus): void; onUsage?(report: UsageReport): void; screen(): string[]; lastInputAt(): number | undefined }`
  - `usageReportSchema` in `src/shared/usage.ts`: `const usageReportSchema: z.ZodType<UsageReport>`
- Uses:
  - `readGenericEvent` in `src/supervisor/agent-status/generic.ts`: `readGenericEvent(body: string, at: number): StatusSignal` (M3-S3-T07)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `StateEventData` in `src/shared/link/state-event.ts`: `type StateEventData = { instance: string; revision: number; changes: StateChanges }` (M2-S6-T08)
  - `stateEventSchema` in `src/shared/link/state-event.ts`: `const stateEventSchema: z.ZodType<StateEventData>` (M2-S6-T08)
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; statusTested: boolean; onChange(status: AgentStatus): void; screen(): string[]; lastInputAt(): number | undefined }` (M3-S4-T05c)

**Goal.** A figure that a harness reports in its structured source leaves the workspace as one link event. Words on the screen do not.

**Steps**
1. In `main.ts` of the scripted harness, add the directive `$ !usage <percent> <minutes>`. It starts no shell. It runs `mindhead hook` with `{ "event": "usage", "at": <ms>, "provider": "scripted", "period": "5h", "periodMs": 18000000, "usedPercent": <the number, or the text as it is>, "leftMs": <minutes * 60000> }`.
2. In `src/shared/usage.ts`, export `UsageReport` and `usageReportSchema`. `usedPercent` and `leftMs` can have each JSON value, because the controller examines them (M5-S6-T06b). `leftMs` is the time to the end of the limit period, because a supervisor sends no absolute time.
3. In the same file, export the pure function `readUsageReport(body: string, runId: string): Found<UsageReport>`. A body that is not JSON, or whose `event` is not `usage`, or that the schema refuses, gives `ABSENT`. In `catalog.ts`, give the event `limits` the schema `stateEventSchema`.
4. In `agent-run.ts`, add the option `onUsage` to `AgentRunOptions`, and let `hook` call `readUsageReport` before `readGenericEvent`. If it gives a report, call `onUsage` and do not call `readGenericEvent` for this body.
5. In `supervisor.ts`, give each `AgentRun` an `onUsage` that calls `StateEvents.announce("limits", { "<provider>/<period>": report })`. Do not use `publish`: an equal figure that comes later is a new one.
6. In `main.ts` of the scripted harness, add the directive `$ !refuse [<minutes>]`. It sends `mindhead hook` with `{ "event": "turn-error", "at": <ms>, "reason": "limited", "text": "usage limit", "limitLeftMs": <minutes * 60000> }` and ends the turn without a marker line. Without the number, the field `limitLeftMs` is absent.
7. Add the directive `$ !retry-ok`. It sends the hook `{ "event": "retry", "at": <ms> }`, prints `retry: ok` and continues the turn. M5-S6-T07 reads the two events.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-5: words on the screen change nothing` | `src/supervisor/agent-status/usage-report.test.ts` | An `AgentRun` whose `screen` gives the line `429 usage limit reached, try again in 4 hours` gets `output()` and the hooks `turn-start` and `turn-end`. `onUsage` got no call, and the state is `idle`. |
| `USG-5: a structured usage event becomes one report` | same | The hook body `{"event":"usage","provider":"scripted","period":"5h","periodMs":18000000,"usedPercent":35,"leftMs":60000}` gives one call of `onUsage` with `period: "5h"`, `usedPercent: 35` and the run identifier. The state of the agent does not change. On a `StateEvents` with a recording `send`, the function of step 5 sends one event `limits` with the key `scripted/5h` in `set`. |
| `USG-5: the scripted harness writes a usage event` | `src/testing/scripted-harness/main.test.ts` | With a stand-in `mindhead` first in `PATH` that writes its input to a file, the prompt `$ !usage 35 60` gives one hook input with `"event":"usage"`, `"usedPercent":35` and `"leftMs":3600000`. |
| `USG-5: the scripted harness writes a refusal and a retry` | same | With the same stand-in, `$ !refuse 60` gives one hook with `"limitLeftMs":3600000`, `$ !refuse` one hook without this name, and `$ !retry-ok` one hook with `"event":"retry"` and then the marker line. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/usage-report.test.ts src/testing/scripted-harness/main.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readUsageReport` gets only the body of a hook and never terminal text.
- [ ] An unknown event name still gives `not-readable` through `readGenericEvent`.

**Common mistakes.** Do not clean the percent in the supervisor. A wrong value must reach the check of the controller, or nobody sees the fault.

### M5-S6-T06b Check the figures of a harness

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T04b, M5-S6-T06
- Implements: USG-19, USG-20, USG-21
- Read: docs/specs/agents/usage.md section 4.2 "Figures from a harness"
- Files: create `src/controller/usage/harness-figures.ts`; change `src/shared/records/runs.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/usage/harness-figures.test.ts`
- Gives:
  - `agentRunKind` in `src/shared/records/runs.ts`: `const agentRunKind: RecordKind<{ workspaceId: string; runId: string; harness: string; harnessVersion: string; model?: string; provider?: string; account?: string; startedAt: number; endedAt?: number; hasAccountToken?: boolean }> // key: [workspaceId, runId]`
  - `checkHarnessFigure` in `src/controller/usage/harness-figures.ts`: `checkHarnessFigure(raw: unknown, runAccount: string | undefined, present: string, now: number): Outcome<UsageFigure, "bad_form" | "bad_percent" | "bad_end_time" | "other_account">`
- Uses:
  - `providerOf` in `src/controller/usage/agent-provider.ts`: `providerOf(definition: HarnessDefinition, model: string | undefined): string` (M5-S6-T04b)
  - `presentAccount` in `src/controller/usage/agent-provider.ts`: `presentAccount(store: Store, provider: string): string` (M5-S6-T04b)
  - `usageReportSchema` in `src/shared/usage.ts`: `const usageReportSchema: z.ZodType<UsageReport>` (M5-S6-T06)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `recordFigures` in `src/controller/usage/figures.ts`: `recordFigures(store: Store, figures: UsageFigure[]): Promise<Outcome<true, string>>` (M5-S6-T02)
  - `loginKind` in `src/shared/records/credentials.ts`: `const loginKind: RecordKind<LoginRecord>` (M0-S3-T07)
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]` (M5-S6-T02)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `StateChanges` in `src/shared/link/state-event.ts`: `type StateChanges = { set: Record<string, unknown>; removed: string[] }` (M2-S6-T08)

**Goal.** A correct figure of a harness reaches the store. An impossible figure and a figure of an old account do not.

**Steps**
1. In `runs.ts`, add the optional fields `provider` and `account` to `agentRunKind`. Give its value also the fields `workspaceId`, `runId` and `harness`. In `start-agent.ts`, `startAgent` writes the five fields at the place where it writes `harnessVersion`, with `providerOf` for the harness and the model, and with `presentAccount`.
2. In `harness-figures.ts`, export the pure function `checkHarnessFigure`. Read `raw` with `usageReportSchema`; a refusal gives `failure("bad_form", ...)`. A `usedPercent` that is not a finite number from 0 to 100 gives `bad_percent` (USG-19).
3. A `leftMs` that is not a finite number above 0, or that is above `periodMs`, gives `bad_end_time` (USG-20). A `runAccount` that is absent or that is not `present` gives `other_account` (USG-21).
4. A `success` has the source `harness`, `at: now`, `endsAt: now + leftMs`, the present account, and `null` for `used`, `limit`, `left` and `unit`.
5. In the same file, export `receiveUsageReport(controller: Controller, workspaceId: string, raw: unknown): Promise<void>`. It takes the agent run of `agentRunKind` with the `runId` of the report, and gives a `success` of the check to `recordFigures`.
6. A `failure` goes to the log with the level `warn`, one time for each agent run and reason, and changes nothing. In `start-controller.ts`, call `onStateEvent(controller, "limits", ...)` and give each value of `changes.set` to `receiveUsageReport`. The workspace is that of the link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-19: an impossible share is refused` | `src/controller/usage/harness-figures.test.ts` | `-5`, `140`, `NaN` and the text `"50"` as `usedPercent` give `failure` with `bad_percent`. `0` and `100` give `success`. |
| `USG-20: an end time after one limit period is refused` | same | `periodMs: 18000000` with `leftMs: 2592000000` gives `failure` with `bad_end_time`. `leftMs: 18000000` gives `success` with `endsAt: now + 18000000`. |
| `USG-21: a figure of the earlier account is refused` | same | The agent run has the account `one`, and the record of `loginKind` now has `two`. `receiveUsageReport` leaves `readUsage` equal to its value before the call, and the log has one entry, also after a second report. |
| `USG-19: a correct report is in the usage` | same | The same run with the present account `one` and `usedPercent: 35`: `readUsage` gives one figure with `usedPercent: 35` and `source: "harness"`. |

**Acceptance**

```sh
bun test src/controller/usage/harness-figures.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code in `src/controller/usage/` reads terminal text.
- [ ] The check runs in the controller, also for a report that the supervisor formed.

### M5-S6-T07 Report the end time of a refusal

- Size: medium
- Depends on: M5-S6-T06b
- Implements: USG-26
- Read: docs/specs/agents/usage.md sections 4.3 and 4.4; docs/specs/agents/agent-status.md table 1 row `limited`; docs/build/conventions.md section 7
- Files: change `src/shared/agent-status.ts`; change `src/supervisor/agent-status/signals.ts`; change `src/supervisor/agent-status/generic.ts`; change `src/supervisor/agent-status/machine.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `src/supervisor/agent-status/machine.test.ts`; change `src/supervisor/agent-status/agent-run.test.ts`
- Gives:
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus // the fields of agentStatusSchema: runId, state, source, ageMs, message?, cause?, background?, exitCode?, signal?, stopped?, limitLeftMs?`
  - `StatusSignal` in `src/supervisor/agent-status/signals.ts`: `type StatusSignal // the ten types of step 1 of M3-S3-T07, each with source and at; turn-error also has limitLeftMs?: number`
- Uses:
  - `agentStatusSchema` in `src/shared/agent-status.ts`: `const agentStatusSchema: z.ZodType<AgentStatus>` (M3-S3-T05)
  - `readGenericEvent` in `src/supervisor/agent-status/generic.ts`: `readGenericEvent(body: string, at: number): StatusSignal` (M3-S3-T07)
  - `MachineState` in `src/supervisor/agent-status/machine.ts`: `type MachineState = { state: AgentState; source: StatusSource; since: number; prompts: string[]; background: number; message?: string; cause?: string; event?: StatusSignal; record?: StatusSignal; activeSince?: number; lastOutput?: number }` (M3-S4-T03)
  - `step` in `src/supervisor/agent-status/machine.ts`: `step(state: MachineState, signal: StatusSignal): MachineState` (M3-S3-T07)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `AgentRunOptions` in `src/supervisor/agent-status/agent-run.ts`: `type AgentRunOptions = { runId: string; terminal: string; clock: Clock; statusInterface?: string; statusTested: boolean; onChange(status: AgentStatus): void; onUsage?(report: UsageReport): void; screen(): string[]; lastInputAt(): number | undefined }` (M5-S6-T06)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The agent status `limited` carries the time to the end of the usage limit, if the provider gave one. A refusal inside a turn that continues changes no state.

**Steps**
1. In `src/shared/agent-status.ts`, add the optional number `limitLeftMs` to `agentStatusSchema`: the time to the end of the limit at the moment of the sending (addition to the specification).
2. In `signals.ts`, add `limitLeftMs?: number` to the type `turn-error` of `StatusSignal`. In `generic.ts`, let `readGenericEvent` fill it, and give the signal `helper-end`, which changes no state, for the event `retry`.
3. In `machine.ts`, add `limitEndsAt?: number` to `MachineState`. `step` sets it to `at + limitLeftMs` for a `turn-error` with the reason `limited`, and removes it at each other signal that changes the state. In `agent-run.ts`, `status()` gives `limitLeftMs` = `limitEndsAt` minus the present time, and at least 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-26: a harness that continues by itself does not become limited` | `src/supervisor/agent-status/machine.test.ts` | `step` with the signals of `readGenericEvent` for the events `turn-start`, `retry` and `turn-end`: the states are `working`, `working` and `idle`, and `limitEndsAt` is absent in each one. |
| `USG-26: a turn that the limit ended is limited with its end` | same | `turn-start` at 0 and `turn-error` with `reason: "limited"` and `limitLeftMs: 3600000` at 1000 give the state `limited` and `limitEndsAt: 3601000`. Without `limitLeftMs`, `limitEndsAt` is absent. The next `turn-start` removes it. |
| `USG-26: the status has the time to the end` | `src/supervisor/agent-status/agent-run.test.ts` | An `AgentRun` gets the hooks `turn-start` and `{"event":"turn-error","reason":"limited","limitLeftMs":3600000}`. After `advance(600000)` of the `TestClock`, `status()` has the state `limited` and `limitLeftMs: 3000000`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/machine.test.ts src/supervisor/agent-status/agent-run.test.ts
bun run check
```

Expected: `28 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `limitEndsAt` is in the supervisor only. The status on the link has `limitLeftMs`.

**Out of scope.** The provider status (M5-S6-T07b).

### M5-S6-T07b Set and end a usage limit

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T03, M5-S6-T04b, M5-S6-T07
- Implements: USG-22, USG-23, USG-24, USG-25
- Read: docs/specs/agents/usage.md sections 4.3 and 4.4
- Files: create `src/controller/usage/limits.ts`; change `src/controller/usage/figures.ts`; change `src/controller/agent-status/receive.ts`; change `src/shared/records/credentials.ts`; change `src/shared/usage-text.ts`; create `src/controller/usage/limits.test.ts`; change `src/shared/usage-text.test.ts`
- Gives:
  - `LimitState` in `src/shared/records/credentials.ts`: `type LimitState = { account: string; since: number; endsAt: number | null; tries: number; nextTryAt: number | null }`
  - `usageLimitKind` in `src/shared/records/credentials.ts`: `const usageLimitKind: RecordKind<LimitState> // key: [provider]`
  - `usageProbeKind` in `src/shared/records/credentials.ts`: `const usageProbeKind: RecordKind<{ workspaceId?: string; taskId?: string; since: number; at: number }> // key: [provider]`
  - `UsageLimits` in `src/controller/usage/limits.ts`: `class UsageLimits implements LimitSource { constructor(deps: { store: Store; clock: Clock }); start(): Promise<void>; onRefusal(provider: string, account: string, leftMs?: number): Promise<void>; onAnswer(provider: string, account: string): Promise<void> }`
  - `limitText` in `src/shared/usage-text.ts`: `limitText(limit: { limitedUntil?: number; nextTryAt?: number }, zone: string): string`
- Uses:
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `presentAccount` in `src/controller/usage/agent-provider.ts`: `presentAccount(store: Store, provider: string): string` (M5-S6-T04b)
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]` (M5-S6-T02)
  - `usageLines` in `src/shared/usage-text.ts`: `usageLines(usage: UsageView, now: number): string[]` (M5-S6-T03)
  - `receiveStatus` in `src/controller/agent-status/receive.ts`: `receiveStatus(linkWorkspaceId: string, raw: unknown, now: number): ReceivedStatus` (M3-S4-T07)
  - `LimitSource` in `src/controller/supervision/usage-limits.ts`: `interface LimitSource { subscribe(listener: (event: LimitEvent) => void): () => void; current(provider: string): { endsAt?: number } | undefined }` (M5-S3-T06)
  - `LimitEvent` in `src/controller/supervision/usage-limits.ts`: `type LimitEvent = { kind: "started" | "time_changed" | "ended"; provider: string; endsAt?: number }` (M5-S3-T06)

**Goal.** A refusal gives the provider the status `limited` in the store, and an answer of the provider or the end time takes it away.

**Steps**
1. In `credentials.ts`, export `LimitState`, `usageLimitKind` and `usageProbeKind`, and add the two kinds to `ALL_RECORD_KINDS`. They are the parts "provider status" and "limit try" of the row Usage of Data model. M5-S6-T09 uses `usageProbeKind`.
2. In `limits.ts`, export `UsageLimits`. `onRefusal` writes the record of `usageLimitKind` with `endsAt = clock.now() + leftMs`, or `null` without `leftMs`. For an existing record, `since` stays. An account that is not the one of `presentAccount` changes nothing.
3. If `leftMs` is above the longest `periodMs` of the figures of this provider, or above `LIMIT_PERIOD_MAX_MS = 604800000` without a figure, store `null` for `endsAt` (USG-20). The default of 7 days is an addition to the specification.
4. `onAnswer` deletes the record if the account is the same (USG-24). `start` reads the records, ends each limit whose `endsAt` is `clock.now()` or earlier, and sets one `clock.after` for the earliest later `endsAt`. At that time it ends the limit (USG-25).
5. `UsageLimits` is a `LimitSource`: each new limit calls the listeners of its own method `subscribe` with `{ kind: "started" }`, a different `endsAt` with `time_changed`, and an end with `ended`, always after the commit of the record. `current(provider)` gives the present `endsAt`.
6. In `figures.ts`, `readUsage` gives `status: "limited"` and `limitedUntil` from the record of `usageLimitKind`, and adds the figure `{ label: "usage limit", source: "refusal", at: since }`.
7. In `usage-text.ts`, export `limitText`: `ends at <time>`, `end time not known, next try at <time>` or `end time not known`. `<time>` is `YYYY-MM-DD HH:MM` in the time zone `zone`. `usageLines` gives the line `limit: <limitText>` for the status `limited`, with an optional third parameter `zone`, default `UTC`.
8. In `receive.ts`, `receiveStatus` accepts `limitLeftMs` from 0 to 31536000000 and omits each other value.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-22: a refusal with an end time sets limited` | `src/controller/usage/limits.test.ts` | At time 0, `onRefusal("scripted", "one", 3600000)`: `readUsage` gives `status: "limited"` and `limitedUntil: 3600000` for `scripted`, and the listener got one event `started` with `endsAt: 3600000`. |
| `USG-23: a refusal without a time shows no end time` | same | `onRefusal("scripted", "one", undefined)`: `limitedUntil` is absent, and `usageLines` contains the line `limit: end time not known`. |
| `USG-22: an end time after the longest limit period is not used` | same | `leftMs: 604800001` without a figure gives a record with `endsAt: null`. |
| `USG-24: an answer ends the limit early` | same | A limit of 7200000 ms. `onAnswer("scripted", "two")` keeps the status `limited`. `onAnswer("scripted", "one")` gives the status `unknown` and one event `ended`. |
| `USG-25: the end time ends the limit` | same | A limit of 600000 ms is there at 540000 and absent at 660000. The same result if a new `UsageLimits` on the same store calls `start()` at 540000, and one event `ended` if `start()` comes at 660000. |
| `USG-23: the text gives the end time only if it is known` | `src/shared/usage-text.test.ts` | `limitText({ limitedUntil: 0 }, "UTC")` gives `ends at 1970-01-01 00:00`, and `limitText({}, "UTC")` gives `end time not known`. |

**Acceptance**

```sh
bun test src/controller/usage/limits.test.ts src/shared/usage-text.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `UsageLimits` is the only writer of `usageLimitKind`.

**Out of scope.** The connection with the agent status and the notices (M5-S6-T07c). The limit tries (M5-S6-T10).

### M5-S6-T07c Connect the agents with the provider status

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T06b, M5-S6-T07, M5-S6-T07b
- Implements: none
- Secondary: SUP-29, SUP-30, USG-22, USG-24, USG-26
- Read: docs/specs/orchestration/supervision.md requirements SUP-29 and SUP-30
- Files: create `src/controller/usage/agent-turns.ts`; change `src/controller/supervision/usage-limits.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/controller/components/start-controller.ts`; change `src/testing/agent-bench.ts`; create `src/controller/usage/agent-turns.test.ts`
- Gives:
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog; person: PersonNotices; limits: UsageLimits }`
  - `LimitEvent` in `src/controller/supervision/usage-limits.ts`: `type LimitEvent = { kind: "started" | "time_changed" | "ended"; provider: string; endsAt?: number; nextTryAt?: number }`
  - `watchAgentTurns` in `src/controller/usage/agent-turns.ts`: `watchAgentTurns(ctx: AgentCommandContext): () => void`
- Uses:
  - `subscribe` in `src/controller/agent-status/receive.ts`: `subscribe(listener: (workspaceId: string, status: ReceivedStatus) => void): () => void` (M3-S4-T07)
  - `agentRunKind` in `src/shared/records/runs.ts`: `const agentRunKind: RecordKind<{ workspaceId: string; runId: string; harness: string; harnessVersion: string; model?: string; provider?: string; account?: string; startedAt: number; endedAt?: number; hasAccountToken?: boolean }> // key: [workspaceId, runId]` (M5-S6-T06b)
  - `UsageLimits` in `src/controller/usage/limits.ts`: `class UsageLimits implements LimitSource { constructor(deps: { store: Store; clock: Clock }); start(): Promise<void>; onRefusal(provider: string, account: string, leftMs?: number): Promise<void>; onAnswer(provider: string, account: string): Promise<void> }` (M5-S6-T07b)
  - `agentStatusLimits` in `src/controller/supervision/usage-limits.ts`: `agentStatusLimits(ctx: AgentCommandContext): LimitSource` (M5-S3-T06)
  - `LimitSource` in `src/controller/supervision/usage-limits.ts`: `interface LimitSource { subscribe(listener: (event: LimitEvent) => void): () => void; current(provider: string): { endsAt?: number } | undefined }` (M5-S3-T06)
  - `onLimitEvent` in `src/controller/supervision/usage-limits.ts`: `onLimitEvent(ctx: AgentCommandContext, event: LimitEvent): Promise<void>` (M5-S3-T06)
  - `limitAgent` in `src/testing/agent-bench.ts`: `limitAgent(workspace: string, endsAt?: number): Promise<void> // a member of AgentBench; endsAt is a time in milliseconds` (M5-S3-T06)
  - `usageLimitKind` in `src/shared/records/credentials.ts`: `const usageLimitKind: RecordKind<LimitState> // key: [provider]` (M5-S6-T07b)
  - `deliverNews` in `src/testing/agent-bench.ts`: `deliverNews(workspace: string): Promise<string | undefined> // a member of AgentBench; the text of the next batch, whose messages then are gone` (M5-S3-T01)
  - `receiveStatus` in `src/controller/agent-status/receive.ts`: `receiveStatus(linkWorkspaceId: string, raw: unknown, now: number): ReceivedStatus` (M3-S4-T07)
  - `workspaceProvider` in `src/controller/supervision/usage-limits.ts`: `workspaceProvider(ctx: AgentCommandContext, workspaceId: string): string // the identifier of its harness until M5-S6` (M5-S3-T06)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)

**Goal.** The provider status comes from the structured status of all agents, and an orchestrator gets its notices from the provider status.

**Steps**
1. In `agent-turns.ts`, export `watchAgentTurns`. It listens with `subscribe` of `src/controller/agent-status/receive.ts`, and takes the provider and the account from the newest record of `agentRunKind` of the workspace. The returned function ends it.
2. A change into the state `limited` with the source `event` or `record` calls `ctx.limits.onRefusal` with `limitLeftMs` of the status. No other state calls it (USG-26).
3. A change from `working` to `idle` with the source `event` or `record` is a turn that got its answer: call `ctx.limits.onAnswer`.
4. In `dispatch.ts`, add `limits` to `AgentCommandContext`. In `start-controller.ts`, make one `UsageLimits`, put it into the context, and call `start()` and `watchAgentTurns` after the store is open. The functions of the bench use the same start.
5. In `agent-bench.ts`, seed for each running workspace one record of `agentRunKind` with the harness and provider `scripted` and the account `key`. `setLive` with an `agent` also gives this status to `receiveStatus`, with the source `event`, the run identifier of the record, and `limitLeftMs` = `limitEndsAt` minus the time of the bench. `limitAgent` uses `setLive`.
6. In `usage-limits.ts`, add `nextTryAt` to `LimitEvent`, delete `agentStatusLimits`, and use `ctx.limits` as the `LimitSource` of `onLimitEvent`. `workspaceProvider` gives the provider of the newest record of `agentRunKind`, else the identifier of the harness as before.
7. In `onLimitEvent`, add the sentence `Next try: <time>.` to the text of `started` and `time_changed` if the event has `nextTryAt`. The time has the form of the other times of this text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-22 SUP-29: the notice has the end time of the provider status` | `src/controller/usage/agent-turns.test.ts` | `limitAgent("api-1", <now + 3600000>)` of the bench: the record of `usageLimitKind` has this `endsAt`, and `deliverNews("lead-shop")` has one time `refuses requests because of a usage limit`, with the date and time of this end. |
| `SUP-30: the end of the provider status gives one notice` | same | After it, `ctx.limits.onAnswer` for the provider and the account of `api-1`: the next `deliverNews("lead-shop")` has one time `ended.`, and one more call has no text about the limit. |
| `USG-24: a turn of a second agent ends the limit` | same | `limitAgent("api-1")`, then `solo` with the same account goes from `working` to `idle`: the record of `usageLimitKind` is absent. With a different account in its agent run, the record stays. |
| `USG-26: no other state sets a limit` | same | The statuses `working`, `failed`, `idle` and `unknown` of `api-1` one after the other: the store has no record of `usageLimitKind`. |

**Acceptance**

```sh
bun test src/controller/usage/agent-turns.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A text search for `agentStatusLimits` in `src/` finds nothing.
- [ ] `watchAgentTurns` is the only caller of `onRefusal` in the product.
- [ ] All earlier tests of `src/controller/supervision/usage-limits.test.ts` pass unchanged.

### M5-S6-T08 Hold the tasks of a limited provider

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T03, M5-S6-T04b, M5-S6-T07b, M5-S6-T07c
- Implements: USG-30, USG-31, USG-32, USG-33, USG-35
- Read: docs/specs/agents/usage.md section 4.4; docs/specs/orchestration/supervision.md requirements SUP-10 and SUP-15
- Files: create `src/controller/usage/held-tasks.ts`; change `src/controller/supervision/task-queue.ts`; change `src/controller/supervision/plan.ts`; change `src/controller/supervision/board.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/usage/held-tasks.test.ts`
- Gives:
  - `holdReason` in `src/controller/usage/held-tasks.ts`: `holdReason(task: { id: string; provider: string }, usage: UsageView[]): Found<UsageView>`
  - `taskProvider` in `src/controller/usage/held-tasks.ts`: `taskProvider(ctx: AgentCommandContext, projectId: string, taskId: string): Outcome<string, "task_not_known">`
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string; usage?: string[] }>>`
- Uses:
  - `readCrew` in `src/controller/supervision/crew.ts`: `readCrew(ctx: AgentCommandContext, projectId: string): Crew` (M5-S2-T04)
  - `providerOf` in `src/controller/usage/agent-provider.ts`: `providerOf(definition: HarnessDefinition, model: string | undefined): string` (M5-S6-T04b)
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]` (M5-S6-T02)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `readBoard` in `src/controller/supervision/board.ts`: `readBoard(ctx: AgentCommandContext, projectId: string): Outcome<BoardRow[]>` (M5-S2-T10)
  - `limitText` in `src/shared/usage-text.ts`: `limitText(limit: { limitedUntil?: number; nextTryAt?: number }, zone: string): string` (M5-S6-T07b)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string }>>` (M5-S2-T02b)
  - `usageLines` in `src/shared/usage-text.ts`: `usageLines(usage: UsageView, now: number): string[]` (M5-S6-T03)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)

**Goal.** A task of a limited provider waits in the task queue without an attempt, and the other tasks start.

**Steps**
1. In `held-tasks.ts`, export the pure function `holdReason`. It gives the item of `usage` for the provider of the task if its `status` is `limited`. Each other status, also `unknown`, gives `ABSENT`.
2. Export `taskProvider`. It takes the harness and the model of the task record, or those of `readCrew` for an absent value, and gives the result of `providerOf` for the definition of this harness.
3. In `runTaskQueue`, call `holdReason` with `readUsage(ctx.store, ctx.clock.now())` immediately before it begins an attempt. A held task gets no attempt and takes no place (USG-31).
4. After a held task, `runTaskQueue` continues with the next task of the queue in the same run (USG-33). Subscribe one time to `ctx.limits` and call `onSupervisionEvent` for each project after the event `ended`.
5. In `readBoard`, set `hold` of a held task to `<provider> is at its usage limit, <limitText>`. The time zone is `Intl.DateTimeFormat().resolvedOptions().timeZone`.
6. In `state.ts`, the reader `task` of `STATE_READERS` calls `taskProvider` with `agentCommandContext(controller)` and adds `waitsFor: { provider: string; limitedUntil?: number; nextTryAt?: number }` to a held task (addition to the specification).
7. In `planTask`, if the provider of the new task is `limited` or `near`, add the optional field `usage: string[]` to the answer: `<provider>: <status>` and the lines of `usageLines`. For `ok` and `unknown`, omit the field. `mindhead spawn` prints each line of an answer that it gets, so it needs no change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-30: a task of a limited provider stays in the queue` | `src/controller/usage/held-tasks.test.ts` | On the bench, `ctx.limits.onRefusal("scripted", "key", 3600000)`, then `mindhead spawn` of `lead-shop` for a task `t1` with a free place: after `runTaskQueue`, the status of `t1` is `planned`. The same with `undefined` in the place of 3600000. |
| `USG-31: a held task has no attempt` | same | After 10 calls of `runTaskQueue` during the limit, the store has no record of `attemptKind` for `t1`, and `used` of the start limit is the same as before. |
| `USG-32: the board and the state name the provider and the end time` | same | With the limit to 1970-01-01 01:00 UTC and `TZ=UTC`, `hold` of `t1` is `scripted is at its usage limit, ends at 1970-01-01 01:00`. The object `task` of the state has `waitsFor: { provider: "scripted", limitedUntil: 3600000 }`. |
| `USG-33: a task of a different provider starts` | same | `t1` is held. `t2` with `--model other/m1` has the status `started` after the same `runTaskQueue`. |
| `USG-35: the answer to spawn has the usage figure` | same | With a stored figure of 85 percent, the output of `mindhead spawn` contains `85% used`, `Measured by the provider` and `old`. With 40 percent it contains no `% used`. |

**Acceptance**

```sh
bun test src/controller/usage/held-tasks.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The provider of a task is found by one function, which later cards also use.
- [ ] The status `unknown` holds no task.

**Out of scope.** The window part of USG-32 (M5-S6-T13b). The continuation after the limit (M5-S6-T09).

### M5-S6-T09 Continue the work after a limit

- Size: medium
- Depends on: M5-S6-T07b, M5-S6-T07c, M5-S6-T08
- Implements: USG-29, USG-34, USG-44
- Secondary: DLV-45, SUP-31, SUP-58
- Read: docs/specs/agents/usage.md section 4.4; docs/specs/agents/delivery.md requirements DLV-32 and DLV-45; docs/specs/orchestration/supervision.md requirements SUP-31, SUP-48 and SUP-58
- Files: create `src/controller/usage/continue-work.ts`; change `src/controller/usage/held-tasks.ts`; change `src/controller/usage/agent-turns.ts`; change `src/controller/supervision/continue-after-limit.ts`; create `src/controller/usage/continue-work.test.ts`
- Gives:
  - `firstWork` in `src/controller/usage/continue-work.ts`: `firstWork(interrupted: { workspaceId: string; since: number }[], held: { taskId: string; at: number }[]): Found<{ workspaceId: string } | { taskId: string }>`
  - `continueFirst` in `src/controller/usage/continue-work.ts`: `continueFirst(ctx: AgentCommandContext, provider: string, since: number): Promise<void>`
  - `limitEnded` in `src/controller/usage/continue-work.ts`: `limitEnded(store: Store, provider: string, workspaceId: string): boolean`
  - `holdReason` in `src/controller/usage/held-tasks.ts`: `holdReason(task: { id: string; provider: string }, usage: UsageView[], probe?: { workspaceId?: string; taskId?: string }): Found<UsageView | { provider: string }>`
  - `continueAgent` in `src/controller/supervision/continue-after-limit.ts`: `continueAgent(ctx: AgentCommandContext, workspaceId: string, since: number): Promise<Outcome<true>>`
- Uses:
  - `continueAfterLimit` in `src/controller/supervision/continue-after-limit.ts`: `continueAfterLimit(ctx: AgentCommandContext, provider: string, number: number): Promise<void>` (M5-S3-T07)
  - `usageProbeKind` in `src/shared/records/credentials.ts`: `const usageProbeKind: RecordKind<{ workspaceId?: string; taskId?: string; since: number; at: number }> // key: [provider]` (M5-S6-T07b)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `usageLimitKind` in `src/shared/records/credentials.ts`: `const usageLimitKind: RecordKind<LimitState> // key: [provider]` (M5-S6-T07b)
  - `LimitInfo` in `src/controller/delivery/scheduler.ts`: `interface LimitInfo { ended(workspaceId: string): boolean }` (M3-S5-T08)
  - `watchAgentTurns` in `src/controller/usage/agent-turns.ts`: `watchAgentTurns(ctx: AgentCommandContext): () => void` (M5-S6-T07c)
  - `setLimitInfo` in `src/controller/delivery/scheduler.ts`: `setLimitInfo(controller: Controller, info: LimitInfo): void` (M5-S3-T07)
  - `deliverNews` in `src/testing/agent-bench.ts`: `deliverNews(workspace: string): Promise<string | undefined> // a member of AgentBench; the text of the next batch, whose messages then are gone` (M5-S3-T01)
  - `limitAgent` in `src/testing/agent-bench.ts`: `limitAgent(workspace: string, endsAt?: number): Promise<void> // a member of AgentBench; endsAt is a time in milliseconds` (M5-S3-T06)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)
  - `restartController` in `src/testing/agent-bench.ts`: `restartController(): Promise<void> // a member of AgentBench; opens the same store and new links` (M5-S1-T04)
  - `stopController` in `src/testing/agent-bench.ts`: `stopController(): Promise<void> // a member of AgentBench; ends the links and closes the store` (M5-S1-T04)

**Goal.** When a limit ends, one interrupted agent or held task goes first, and the others follow only after it gets an answer.

**Steps**
1. In `continue-work.ts`, export the pure function `firstWork`. It gives the interrupted agent with the lowest `since`, else the held task with the lowest `at`, else `ABSENT`.
2. In `continue-after-limit.ts`, move the text for one agent into `continueAgent`, with the delivery key `continue:<workspace>:<since>`. `continueAfterLimit` now only calls `continueFirst`.
3. In `continue-work.ts`, export `continueFirst`. In one transaction it selects the work with `firstWork` from the newest agent run records and the task records, and writes the record of `usageProbeKind`. Then it calls `continueAgent` for an agent, or `onSupervisionEvent` for a task. An existing record of `usageProbeKind` stays, thus a restart selects no second one.
4. Export `limitEnded`. If a record of `usageProbeKind` exists, it gives `true` only for its `workspaceId`. Else it gives `true` if no record of `usageLimitKind` exists. `watchAgentTurns` gives `setLimitInfo` a `LimitInfo` whose `ended` calls it with the provider of the newest agent run (DLV-45, USG-29). It takes the place of the earlier `LimitInfo`.
5. `holdReason` gets the parameter `probe`: a task with the `taskId` of the probe is not held, and each other task of this provider is held as long as a probe exists.
6. In `agent-turns.ts`, when the agent of the probe gets its answer, delete the record, then call `continueAgent` for each other interrupted agent and `onSupervisionEvent` for each project (USG-44).
7. When the agent of the probe is `limited` again, delete the record before `onRefusal`. If its agent run ends, or its state is `unknown` for `PROBE_UNKNOWN_LIMIT_MS = 900000` (addition to the specification), delete the record and call `continueFirst` again.
8. At the start of the controller, `watchAgentTurns` reads the records of `usageProbeKind` and waits for their answers. It sends no text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-34 USG-44: one continues first and the others follow after its answer` | `src/controller/usage/continue-work.test.ts` | On the bench, `limitAgent("api-1")`, and two tasks are held. After the end of the limit, `deliverNews("api-1")` has `Continue your task.`, and the two tasks are `planned`. After `setLive` for `api-1` with `working` and then `idle`, the two tasks are `started`. |
| `USG-34: a restart does not select a second first work` | same | After the selection, `stopController()` and `restartController()`: the first `deliverNews("api-1")` has the text one time, the next one gives `undefined`, and `usageProbeKind` has one record. |
| `USG-29: an agent gets no text during the limit` | same | A limit of 3600000 ms and two news messages for `lead-shop`, which is `limited`. After 3599999 ms, `limitEnded(store, "scripted", id("lead-shop"))` is `false`. After 1 ms more, it is `true`. |
| `DLV-45 SUP-31: the first work gets one delivery in the state limited` | same | `limitEnded` gives `false` for `api-1` during the limit. After the end it gives `true` for `api-1` and `false` for a second interrupted agent. The task `api` still has only its attempt 1. |
| `SUP-58: an orchestrator continues after a limit without an end time` | same | `lead-shop` is `limited` without an end time and no news waits. `ctx.limits.onAnswer` of a different agent ends the limit. `deliverNews("lead-shop")` has `The usage limit ended. Continue your work.` one time, and the next one gives `undefined`. |
| `USG-44: a second refusal of the first work holds the others` | same | The probe `api-1` becomes `limited` again: the record of `usageProbeKind` is absent, `usageLimitKind` has a record, and the two held tasks are `planned`. |

**Acceptance**

```sh
bun test src/controller/usage/continue-work.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first work is in the store before its text goes out.
- [ ] An interrupted agent keeps its workspace, its files and its place.

**Out of scope.** The end-to-end test (M5-S6-T09b). A limit without an end time (M5-S6-T10).

### M5-S6-T09b Continue two real agents after a limit

- Size: medium
- Depends on: M5-S6-T04b, M5-S6-T09
- Implements: none
- Secondary: USG-29, USG-34, USG-44
- Read: docs/build/conventions.md sections 5.5 and 6.4
- Files: create `src/testing/jump-clock.ts`; change `src/testing/e2e-target.ts`; create `src/testing/jump-clock.test.ts`; create `tests/e2e/usage-limit.test.ts`
- Gives:
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }`
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>`
  - `restartTarget` in `src/testing/e2e-target.ts`: `E2eTarget.restartTarget(options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<void>`
- Uses:
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `agentView` in `src/controller/agent-status/view.ts`: `agentView(controller: Controller, workspaceId: string): AgentView | undefined` (M3-S4-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `startAndServe` in `src/server/serve.ts`: `startAndServe(start: () => Promise<Outcome<Controller, string>>, options: ServeOptions): Promise<Outcome<{ controller: Controller; server: RunningServer }, string>>` (M3-S1-T10c)
  - `realEnvironment` in `src/testing/isolation.ts`: `const realEnvironment: Readonly<Record<string, string>>` (M1-S1-T12)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** An end-to-end test moves the time of the controller over a usage limit, and shows the careful sequence with two real agents.

**Steps**
1. In `jump-clock.ts`, export `JumpClock`. `now()` is the time of `base` plus the sum of all jumps. `after(ms, run)` waits on `base`. `jump(ms)` adds to the sum and runs each waiting timer whose time has come, in the sequence of their times. The operations of a real workspace thus continue in real time.
2. In `e2e-target.ts`, export `targetController`. It calls `startAndServe` with `startController` and the port 0, in the test process. `env` is `process.env`, then `realEnvironment`, then `MINDHEAD_HOME` = `target.home`. The default of `clock` is `systemClock`. The harness `scripted` comes from the file of the target. A start that fails throws an error.
3. Keep the running controller in a map with `target.home` as its key. A second call for the same target gives the same controller and does not read its options. `runCli` and `startScriptedWorkspace` reach the server through the contact file in `target.home`, thus such a test starts no `mindhead serve`.
4. `cleanup` of `openE2eTarget` first stops the server and the controller of its `home`, and then removes the objects.
5. Add `restartTarget` to `E2eTarget`. It stops the server and the controller of `target.home` with `stop()`, removes them from the map, and calls `targetController` again with the same `home`. An option that is absent keeps its value of the start before. A target without a controller of `targetController` throws the error `This target has no controller of targetController.`
6. In the test, call `targetController(target, { clock })` with `clock = new JumpClock(systemClock)`. Start two workspaces with `startScriptedWorkspace` and the prompt `$ !refuse 60`, and wait until `agentView` gives `limited` for each one.
7. Read the two terminals for 5 seconds of real time: a comment gives the reason for the wait. Then call `clock.jump(3660000)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-34: a jump runs the timers in their sequence` | `src/testing/jump-clock.test.ts` | A `JumpClock` on a `TestClock` with `after(2000)` and `after(1000)`: `jump(1500)` runs only the second one, `jump(500)` the first one, and `now()` is higher by 2000. |
| `USG-29 USG-34 USG-44: the scripted harness continues after a limit` | `tests/e2e/usage-limit.test.ts` | Before the jump, no terminal contains `The usage limit ended`. After it, `waitForText(first, "The usage limit ended")` for the first of the two workspaces gives `success`, and then the same for the second one. The time of the first text in `/home/agent/.scripted/record.jsonl` is lower than that of the second one. |
| `USG-34: a target has one controller, and its cleanup ends it` | same | For a target of `openE2eTarget(target.name)`, two calls of `targetController` give the same object, and `runCli(["status"], { home })` has the exit code 0. After `restartTarget()`, a third call gives a different object, and `runCli(["status"], { home })` has the exit code 0 again. After `cleanup()`, a `fetch` of the address that `status` printed fails. |

**Acceptance**

```sh
bun test src/testing/jump-clock.test.ts
bun test tests/e2e/usage-limit.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The product has no option, variable or command that sets its clock. Only `startController` takes a `Clock`.

### M5-S6-T10 Do limit tries without an end time

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T03, M5-S6-T07b, M5-S6-T07c, M5-S6-T09, M5-S6-T09b
- Implements: USG-45, USG-46, USG-47, USG-48
- Secondary: SUP-30
- Read: docs/specs/agents/usage.md section 4.4
- Files: create `src/controller/usage/limit-try.ts`; change `src/controller/usage/limits.ts`; change `src/controller/usage/figures.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/usage-text.test.ts`; create `src/controller/usage/limit-try.test.ts`
- Gives:
  - `nextTryAt` in `src/controller/usage/limit-try.ts`: `nextTryAt(refusedAt: number, tries: number): number`
- Uses:
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog; person: PersonNotices; limits: UsageLimits }` (M5-S6-T07c)
  - `continueFirst` in `src/controller/usage/continue-work.ts`: `continueFirst(ctx: AgentCommandContext, provider: string, since: number): Promise<void>` (M5-S6-T09)
  - `watchAgentTurns` in `src/controller/usage/agent-turns.ts`: `watchAgentTurns(ctx: AgentCommandContext): () => void` (M5-S6-T07c)
  - `UsageView` in `src/shared/usage.ts`: `type UsageView = ProviderUsage & { nextTryAt?: number; interface?: "none" | "off" | "on" }` (M5-S6-T02)
  - `usageLimitKind` in `src/shared/records/credentials.ts`: `const usageLimitKind: RecordKind<LimitState> // key: [provider]` (M5-S6-T07b)
  - `limitText` in `src/shared/usage-text.ts`: `limitText(limit: { limitedUntil?: number; nextTryAt?: number }, zone: string): string` (M5-S6-T07b)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `deliverNews` in `src/testing/agent-bench.ts`: `deliverNews(workspace: string): Promise<string | undefined> // a member of AgentBench; the text of the next batch, whose messages then are gone` (M5-S3-T01)
  - `limitAgent` in `src/testing/agent-bench.ts`: `limitAgent(workspace: string, endsAt?: number): Promise<void> // a member of AgentBench; endsAt is a time in milliseconds` (M5-S3-T06)
  - `stopController` in `src/testing/agent-bench.ts`: `stopController(): Promise<void> // a member of AgentBench; ends the links and closes the store` (M5-S1-T04)
  - `restartController` in `src/testing/agent-bench.ts`: `restartController(): Promise<void> // a member of AgentBench; opens the same store and new links` (M5-S1-T04)

**Goal.** If the provider gives no end time, the controller sends one careful request at growing intervals and shows its time as a plan.

**Steps**
1. In `limit-try.ts`, export the pure function `nextTryAt` with `FIRST_TRY_MS = 900000 // USG-45` and `TRY_MAX_MS = 3600000 // USG-46`. For `tries` 0, 1, 2 and 3, the wait after `refusedAt` is 15, 30, 60 and 60 minutes.
2. In `limits.ts`, `onRefusal` sets `nextTryAt` only if `endsAt` is `null`. If the refusal comes after a limit try of this limit, add 1 to `tries`. A changed `nextTryAt` gives the event `time_changed` with `nextTryAt`.
3. In `limit-try.ts`, export `watchLimitTries(ctx: AgentCommandContext): () => void`. At `nextTryAt` of each limit, on `ctx.clock`, it calls `continueFirst`. Thus an interrupted agent goes before a held task (USG-47). It sets `nextTryAt` to `null` before the call.
4. `continueFirst` finds no work: `watchLimitTries` sets `nextTryAt` to the present time plus 60 minutes, and the limit stays until an answer comes.
5. At the start of the controller, a `nextTryAt` in the past gives one try immediately, also if more than one time passed. In `start-controller.ts`, start `watchLimitTries` after `watchAgentTurns`.
6. In `figures.ts`, fill `nextTryAt` of `UsageView` from the record of `usageLimitKind`. `limitText` already shows it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-45 USG-46: tries come after 15, 30, 60 and 60 minutes` | `src/controller/usage/limit-try.test.ts` | `api-1` is `limited` without an end time, and each text makes it `limited` again. The clock of the bench advances minute by minute, with `deliverNews("api-1")` after each one. It gives a text at 15, 45, 105 and 165 minutes after the first refusal, and `undefined` at all other times. |
| `USG-45: a missed try occurs one time after a restart` | same | After the first refusal, `stopController()`, an advance of 180 minutes and `restartController()`. `deliverNews("api-1")` gives a text, and the next one `undefined`. |
| `USG-47: an interrupted agent gets the try` | same | `api-1` is `limited` and one task is held. After 15 minutes `deliverNews("api-1")` gives a text, the task is `planned`, and the number of records of `attemptKind` is the same as before. |
| `SUP-30: the notice has the time of the next try` | same | `deliverNews("lead-shop")` contains `Next try: ` with the time 15 minutes after the refusal, and the words `End: not known.` |
| `USG-48: the next try is not an end time` | `src/shared/usage-text.test.ts` | `limitText({ nextTryAt: 0 }, "UTC")` gives `end time not known, next try at 1970-01-01 00:00`, which does not contain `ends at`. |

**Acceptance**

```sh
bun test src/controller/usage/limit-try.test.ts src/shared/usage-text.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `nextTryAt` is `null` for each limit with an end time.
- [ ] The CLI, the board and the notices of the needs list use `limitText`.

**Common mistakes.** Do not store `nextTryAt` as `endsAt`. A reader then takes a guess for a statement of the provider.

### M5-S6-T11 Show a usage limit in the needs list

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T07b, M5-S6-T10
- Implements: USG-27, USG-28
- Secondary: NAV-10
- Read: docs/specs/window/navigation.md section 4.3 table 2 group 4; docs/specs/interfaces/server-interface.md table 4 row "Usage"
- Files: create `src/controller/usage/limit-entries.ts`; change `src/controller/usage/calls.ts`; change `src/controller/navigation/failure-entries.ts`; change `src/window/navigation/failure-entries.tsx`; create `src/controller/usage/limit-entries.test.ts`; change `src/window/navigation/failure-entries.test.tsx`
- Gives:
  - `limitEntries` in `src/controller/usage/limit-entries.ts`: `limitEntries(facts: InboxFacts): InboxEntry[]`
- Uses:
  - `failureEntries` in `src/controller/navigation/failure-entries.ts`: `failureEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T03)
  - `agentView` in `src/controller/agent-status/view.ts`: `agentView(controller: Controller, workspaceId: string): AgentView | undefined` (M3-S4-T08)
  - `limitText` in `src/shared/usage-text.ts`: `limitText(limit: { limitedUntil?: number; nextTryAt?: number }, zone: string): string` (M5-S6-T07b)
  - `InboxFacts` in `src/controller/navigation/inbox-entries.ts`: `type InboxFacts = { now: number; objects: StateObjects; confirmations: { id: string }[]; questions: QuestionFact[]; addresses: AddressFact[]; files: ReadonlyMap<string, Outcome<ChangedFile[], string>>; since: ReadonlyMap<string, number> }` (M4-S4-T01)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `agentRunKind` in `src/shared/records/runs.ts`: `const agentRunKind: RecordKind<{ workspaceId: string; runId: string; harness: string; harnessVersion: string; model?: string; provider?: string; account?: string; startedAt: number; endedAt?: number; hasAccountToken?: boolean }> // key: [workspaceId, runId]` (M5-S6-T06b)
  - `usageObjects` in `src/controller/usage/calls.ts`: `usageObjects(controller: Controller): ({ id: string } & UsageView)[]` (M5-S6-T03)
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>` (M4-S1-T01)
  - `nextTryAt` in `src/controller/usage/limit-try.ts`: `nextTryAt(refusedAt: number, tries: number): number` (M5-S6-T10)

**Goal.** A person sees one entry for each independent agent and each orchestrator that a usage limit stopped.

**Steps**
1. In `calls.ts`, let `usageObjects` add the field `limitedWorkspaces: string[]` to each object: the workspaces whose `agentView` has the state `limited` and whose newest record of `agentRunKind` has this provider (addition to the specification).
2. In `limit-entries.ts`, export the pure function `limitEntries`. Each workspace object with the agent state `limited` that no task object names gives an entry of the kind `usage-limit`, group 4, with the workspace in `workspaceIds`. An agent of a task gives none, because its orchestrator gets the notice of SUP-29.
3. The object of `facts.objects.usage` whose `limitedWorkspaces` has the workspace gives the additional fields `provider`, `limitedUntil` and `nextTryAt` of `UsageView`, and `at` = the `at` of its figure with the source `refusal`. Without such an object, `at` comes from `facts.since` as before, and the fields are absent.
4. A workspace with the role `orchestrator` gives the same entry with the additional field `openTasks`: the number of the task objects of its project with the status `planned` or `started` (USG-28).
5. The `id` is `usage-limit:<workspace identifier>:<at>`. Thus a second refusal of the same limit gives no second entry and no second notification. In `failureEntries` of the controller, replace the code of the kind `usage-limit` by `limitEntries(facts)`.
6. In `src/window/navigation/failure-entries.tsx`, let the component of `usage-limit` show the provider and the text of `limitText` with the time zone of the browser in the place of its present text about the end, and `<n> tasks wait for this agent.` if `openTasks` is there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-27 NAV-10: an independent agent is on the needs list with the end time` | `src/controller/usage/limit-entries.test.ts` | One workspace object without a role and with the agent state `limited`, and a usage object `scripted` with it in `limitedWorkspaces`, `limitedUntil: 3600000` and a figure of the source `refusal` with `at: 0`: the result has one entry with the identifier `usage-limit:<workspace>:0`, `provider: "scripted"` and `limitedUntil: 3600000`. Without an end time, `limitedUntil` is absent. |
| `USG-28: an orchestrator is on the list with its waiting tasks` | same | A workspace with the role `orchestrator` and two open task objects gives one entry with `openTasks: 2`. A workspace that a task object names gives none. |
| `USG-27: one limit gives one entry` | same | Two calls with the same facts and a different `now` give the same `id`. With the state `idle`, the result is `[]`. |
| `USG-28: the window shows the number and the end` | `src/window/navigation/failure-entries.test.tsx` | An entry with `openTasks: 2` and without `limitedUntil` shows `2 tasks wait for this agent.` and `end time not known`. |

**Acceptance**

```sh
bun test src/controller/usage/limit-entries.test.ts src/window/navigation/failure-entries.test.tsx
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead inbox` prints the entry without new code for this kind.
- [ ] `failure-entries.ts` makes no second entry of the kind `usage-limit`.

### M5-S6-T12 Keep the preferences of a person

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T03, M5-S6-T04b
- Implements: USG-36, USG-37, USG-38, USG-39
- Read: docs/specs/agents/usage.md section 4.5; docs/specs/controller/projects.md table 2 row `usageBias`
- Files: create `src/controller/usage/preferences.ts`; change `src/controller/usage/calls.ts`; change `src/controller/usage/figures.ts`; change `src/controller/supervision/news.ts`; change `src/shared/global-settings.ts`; create `src/controller/usage/preferences.test.ts`
- Gives:
  - `setPreference` in `src/controller/usage/preferences.ts`: `setPreference(settings: SettingsFile, provider: string, value: "more" | "less" | "none", actor: ActionCaller): Promise<Outcome<true, "not_a_person" | "not_saved">>`
  - `readPreferences` in `src/controller/usage/preferences.ts`: `readPreferences(settings: SettingsFile): Record<string, "more" | "less">`
- Uses:
  - `parseGlobalSettings` in `src/shared/global-settings.ts`: `parseGlobalSettings(text: string): ParsedSettings` (M1-S5-T11)
  - `SettingsFile` in `src/controller/settings/settings-file.ts`: `interface SettingsFile { state(): SettingsState; set(caller: ActionCaller, setting: string, value: unknown): Promise<Outcome<true, "person_only" | "settings_not_correct" | "not_permitted" | "not_writable">>; close(): void }` (M1-S5-T12b)
  - `usage.bias` in `src/shared/api/accounts.ts`: `usage.bias({ provider: string; bias: "more" | "less" | "none" }): { provider: string; bias: string }` (M4-S1-T08b)
  - `usage.resetBias` in `src/shared/api/accounts.ts`: `usage.resetBias({}): null` (M4-S1-T08b)
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]` (M5-S6-T02)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `boardForBatch` in `src/controller/supervision/news.ts`: `boardForBatch(ctx: AgentCommandContext, workspaceId: string): string | undefined` (M5-S3-T01)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `usageObjects` in `src/controller/usage/calls.ts`: `usageObjects(controller: Controller): ({ id: string } & UsageView)[]` (M5-S6-T03)

**Goal.** A person sets a preference for each provider, each orchestrator gets it as advice, and it changes no selection.

**Steps**
1. In `global-settings.ts`, let `parseGlobalSettings` accept for `usageBias` only an object whose names are provider identifiers of 1 to 31 characters from `a-z`, `0-9` and `-`, and whose values are `more` or `less`.
2. In `preferences.ts`, export `setPreference`. An `actor.kind` other than `person` gives `failure("not_a_person", "Only a person can change a preference.")`. Else it writes the changed object with `SettingsFile.set` for the setting `usageBias`. `none` removes the name. Each `failure` of `set` gives `not_saved` with its message, and an `unknown` stays.
3. Export `resetPreferences(settings: SettingsFile, actor: ActionCaller)` with the same result type, which writes `{}`, and `readPreferences`, which gives the present object.
4. In `calls.ts`, add the handlers `usage.bias` and `usage.resetBias` with `controller.settings` and the actor `{ kind: "person" }`. A provider without a login, a definition or a figure gives the error `parameter-not-valid`. In `figures.ts`, `readUsage` takes the preferences as a fourth optional parameter for `bias`, and `usageObjects` gives it `readPreferences`.
5. In `boardForBatch` of `news.ts`, add below the board of an orchestrator one line for each preference: `The person prefers to use <provider> more.` or `The person prefers to use <provider> less.`
6. Do not read a preference in code that selects a harness, a model or a host (USG-38).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-36: a preference stays after a restart in all projects` | `src/controller/usage/preferences.test.ts` | On the bench, set `more` for `scripted`, and open the settings file again. `boardForBatch` for `lead-shop` and for `lead-blog` contains `The person prefers to use scripted more.` |
| `USG-37: the reset sets each preference to none` | same | Two preferences and one reset: the file has `"usageBias": {}`, and its other setting `keptTextDays` has the same value as before. |
| `USG-38: a preference does not change a selection` | same | With `less` for `scripted`, `mindhead spawn --harness scripted` of `lead-shop` makes an attempt with `harness: "scripted"`. |
| `USG-39: an agent cannot change a preference` | same | `setPreference` with `{ kind: "agent", workspaceId: "api-1" }` and with `{ kind: "orchestrator", workspaceId: "lead-shop" }` gives `failure` with `not_a_person`, and `readPreferences` gives `{}`. `dispatchAgentRequest` with the method `agent.usage.bias` gives a `failure`. |

**Acceptance**

```sh
bun test src/controller/usage/preferences.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usageBias` is the only location of the preferences.
- [ ] A text search for `readPreferences` in `src/` finds only `calls.ts` and `news.ts` besides its own file and test.

### M5-S6-T12b Set a preference in the CLI

- Size: small
- Depends on: M5-S6-T01, M5-S6-T03b, M5-S6-T12
- Implements: CLI-32
- Read: docs/specs/interfaces/command-line.md table 6 rows of `usage`
- Files: change `src/cli/commands/usage.ts`; change `src/cli/commands/usage.test.ts`
- Gives:
  - `mindhead usage bias` in `src/cli/commands/usage.ts`: `mindhead usage bias <provider> <more/less/none> | mindhead usage bias --reset`
- Uses:
  - `usage.bias` in `src/shared/api/accounts.ts`: `usage.bias({ provider: string; bias: "more" | "less" | "none" }): { provider: string; bias: string }` (M4-S1-T08b)
  - `usage.resetBias` in `src/shared/api/accounts.ts`: `usage.resetBias({}): null` (M4-S1-T08b)
  - `mindhead usage` in `src/cli/commands/usage.ts`: `mindhead usage [--now]` (M5-S6-T03b)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `CredentialStore` in `src/controller/logins/credential-store.ts`: `interface CredentialStore { logins(): StoredLogin[]; values(id: string): LoginRead; save(login: NewLogin, values?: LoginValues): Promise<Outcome<StoredLogin, CredentialRefusal>>; removeLogin(id: string): Promise<Outcome<true, CredentialRefusal>>; keys: KeyStore }` (M3-S7-T02)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** A person sets one preference, or removes all, with `mindhead usage bias`, and reads the preferences in `mindhead usage`.

**Steps**
1. In `src/cli/commands/usage.ts`, add the command `usage bias` with 0 or 2 positionals and the option `--reset`. `--reset` together with positionals, and neither of the two, are usage failures with the text `Give a provider and a value, or --reset.`
2. With positionals, send `usage.bias` and print `<provider>: Use more`, `<provider>: Use less` or `<provider>: No preference`. A value other than `more`, `less` and `none` is a usage failure.
3. With `--reset`, send `usage.resetBias` and print `No provider has a preference.`
4. In `mindhead usage`, add `, Use more` or `, Use less` to the line `<provider>: <status>` if `bias` is `more` or `less`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-32: usage bias changes only the named provider` | `src/cli/commands/usage.test.ts` | `startTestServer({ clock: "system" })` with the logins `a` and `b` of `controller.credentials.save` and a stored figure of 20 percent for each. The test calls `runCli([...], { home })` with the parent directory of `controller.directories.config` as `home`. After `usage bias a more`, `usage` contains `a: ok, Use more` and `b: ok` without a preference. After `usage bias --reset`, it contains no `Use `. |
| `CLI-32: a wrong value changes nothing` | same | On `makeCliBench(new RecordingTarget())`, `run(["usage", "bias", "a", "most"])` has the exit code 1, its `stderr` contains `most`, and `calls` of the target is empty. |

**Acceptance**

```sh
bun test src/cli/commands/usage.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command sends one call and does not read the settings file.

### M5-S6-T13 Show the usage page

- Size: medium
- Depends on: M5-S6-T03, M5-S6-T03b, M5-S6-T10, M5-S6-T12b
- Implements: USG-40, USG-41, USG-49
- Secondary: USG-1, USG-3
- Read: docs/specs/agents/usage.md section 4.6; docs/specs/window/navigation.md section 4.1 row "Usage"
- Files: create `src/window/usage/usage-page.tsx`; create `src/shared/money-text.ts`; change `src/window/navigation/shell.tsx`; create `src/window/usage/usage-page.test.tsx`; create `src/shared/money-text.test.ts`
- Gives:
  - `UsagePage` in `src/window/usage/usage-page.tsx`: `UsagePage(): ReactElement`
  - `priceText` in `src/shared/money-text.ts`: `priceText(price: number | null, access: "plan" | "key"): Found<string>`
- Uses:
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `usageLines` in `src/shared/usage-text.ts`: `usageLines(usage: UsageView, now: number): string[]` (M5-S6-T03)
  - `mindhead usage` in `src/cli/commands/usage.ts`: `mindhead usage [--now]` (M5-S6-T03b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `sourceText` in `src/shared/usage-text.ts`: `sourceText(source: string): string` (M5-S6-T03)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)

**Goal.** The Usage section of the window shows the same facts as the CLI, and no amount without its source.

**Steps**
1. In `money-text.ts`, export `balanceText(figure: { left: number; unit: string; source: string }): string`. The source `provider` or `provider_undocumented` gives `<left> <unit> left, from the provider`.
2. Export `priceText`. `plan` gives `ABSENT` (USG-41). For `key`, `null` gives the text `price not known`, and a number gives `<price> USD for one million tokens, from the model catalog`.
3. In `usage-page.tsx`, export `UsagePage`. It takes the objects of `useObjects("usage")` and shows for each provider a heading with its name, its status word and the lines of `usageLines`. A figure with `left` also shows `balanceText`. It writes no text of its own for a source, an age or a limit.
4. Take the present time from `env.clock` of `useWindow()`, and draw again each 60 seconds with `clock.after`, so that the ages are correct.
5. Without an object, show `No provider is in use.` In `shell.tsx`, show `UsagePage` for the address `#/usage`.
6. Give no answer of the server and no state object a field for the tokens or the cost of an agent or a task (USG-49). `mindhead usage`, this page and the board show amounts only through `balanceText`, `priceText` and `usageLines`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-1 USG-3: the page shows the source and the mark` | `src/window/usage/usage-page.test.tsx` | `renderInPage(<UsagePage />, ...)` on a `StandInServer`, whose `sendFull` gives four objects of the kind `usage`, one for each source: the page contains the four texts of `sourceText` and one time `not documented`. |
| `USG-49: no page shows an amount from a token count` | same | The state has a workspace whose `agent` has the additional field `tokens: 1000000`, and a provider without a figure. The page contains `usage not known`, and its text has no `1000000`, no `USD` and no `$`. |
| `USG-40: each amount has its source` | `src/shared/money-text.test.ts` | `balanceText({ left: 400, unit: "USD", source: "provider" })` gives `400 USD left, from the provider`. `priceText(3, "key")` gives the text with `from the model catalog`. |
| `USG-41: a plan has no catalog price` | same | `priceText(3, "plan")` gives `found: false`, and `priceText(null, "key")` gives `price not known`. |

**Acceptance**

```sh
bun test src/window/usage/usage-page.test.tsx src/shared/money-text.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A text search for `estimate` and `cost` below `src/window/usage/` finds nothing.

**Out of scope.** The controls of the page (M5-S6-T13b). A text for the charts of the page (M5-S12).

### M5-S6-T13b Change preferences and permissions in the window

- Size: medium
- Depends on: M5-S6-T02, M5-S6-T05, M5-S6-T05b, M5-S6-T07b, M5-S6-T10, M5-S6-T13
- Implements: none
- Secondary: USG-32, USG-36, USG-43, USG-48
- Read: docs/specs/agents/usage.md sections 4.2 and 4.5
- Files: create `src/window/usage/usage-controls.tsx`; change `src/window/usage/usage-page.tsx`; change `src/window/navigation/board-view.tsx`; change `src/window/navigation/setting-places.ts`; create `src/window/usage/usage-controls.test.tsx`; change `src/window/navigation/board.test.tsx`
- Gives:
  - `UsageControls` in `src/window/usage/usage-controls.tsx`: `UsageControls(props: { usage: UsageView; undocumented: boolean; permitted: boolean }): ReactNode`
- Uses:
  - `usage.bias` in `src/shared/api/accounts.ts`: `usage.bias({ provider: string; bias: "more" | "less" | "none" }): { provider: string; bias: string }` (M4-S1-T08b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `INTERFACE_RISK` in `src/shared/usage-text.ts`: `const INTERFACE_RISK: readonly string[]` (M5-S6-T05b)
  - `usage.interface` in `src/shared/api/accounts.ts`: `usage.interface({ provider: string; on: boolean }): { provider: string; on: boolean }` (M4-S1-T08b)
  - `UsageView` in `src/shared/usage.ts`: `type UsageView = ProviderUsage & { nextTryAt?: number; interface?: "none" | "off" | "on" }` (M5-S6-T02)
  - `limitText` in `src/shared/usage-text.ts`: `limitText(limit: { limitedUntil?: number; nextTryAt?: number }, zone: string): string` (M5-S6-T07b)
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person sets a preference and permits an undocumented interface on the Usage page, and the board tells for what a held task waits.

**Steps**
1. In `usage-controls.tsx`, export `UsageControls` with a `<select>` named `Preference for <provider>` and the choices `Use more`, `Use less` and `No preference`. A change sends `usage.bias` with `useAction`, and `ActionResult` shows the result.
2. If `undocumented` is `true`, show a `<button>` with the name `Permit questions` or `Stop questions`. `Permit questions` opens a `Dialog` with the three texts of `INTERFACE_RISK` and the buttons `Permit` and `Cancel`. Only `Permit` sends `usage.interface` with `on: true`.
3. In `usage-page.tsx`, show `UsageControls` for each provider. `undocumented` and `permitted` come from the fields `interface: "none" | "off" | "on"` of the `UsageView` in the state (M5-S6-T05).
4. In `board-view.tsx`, show below a held task `Waits for <provider>: ` and `limitText` of the field `waitsFor` of the task.
5. In `setting-places.ts`, let the row `usageBias` of `SETTING_PLACES` have the address `#/usage` and the method `usage.bias`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-43: the text comes before the switch changes` | `src/window/usage/usage-controls.test.tsx` | On `renderInPage` with a `StandInServer`, a click on `Permit questions` shows the three texts of `INTERFACE_RISK`, and `StandInServer.requests` has no `usage.interface`. A click on `Permit` gives exactly one, with `on: true`. `Cancel` gives none. |
| `USG-36: a selection sends the preference` | same | The choice `Use less` gives one request `usage.bias` with `{ provider: "scripted", bias: "less" }`. |
| `USG-32 USG-48: the board view shows the provider and the next try` | `src/window/navigation/board.test.tsx` | A task with `waitsFor: { provider: "scripted", limitedUntil: 0 }` shows `Waits for scripted: ends at`. One with `waitsFor: { provider: "scripted", nextTryAt: 0 }` shows `next try at` and not `ends at`. |

**Acceptance**

```sh
bun test src/window/usage/usage-controls.test.tsx src/window/navigation/board.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usage-controls.tsx` contains no text of `INTERFACE_RISK`.

### M5-S6-T13c Test a limit from a real workspace

- Size: medium
- Depends on: M5-S6-T04b, M5-S6-T08, M5-S6-T09b
- Implements: USG-11
- Secondary: USG-22, USG-30
- Read: docs/build/conventions.md section 6.4
- Files: change `tests/e2e/usage-limit.test.ts`
- Gives: none
- Uses:
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }` (M5-S6-T09b)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `beginGoal` in `src/controller/supervision/orchestrator.ts`: `beginGoal(ctx: AgentCommandContext, projectId: string, text?: string, hostId?: string): Promise<Outcome<{ workspaceId: string; started: boolean }>>` (M5-S2-T01)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string; usage?: string[] }>>` (M5-S6-T08)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `readUsage` in `src/controller/usage/figures.ts`: `readUsage(store: Store, now: number, problems?: ReadonlyMap<string, string>): UsageView[]` (M5-S6-T02)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `login.token` in `src/shared/api/logins.ts`: `login.token({ provider: string; token: string }): Login` (M3-S7-T03)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)

**Goal.** End-to-end tests show that a usage question never goes through a workspace, and that a refusal in a workspace holds a task.

**Steps**
1. In the first test, call `targetController(target, { clock, providerInterfaces })` with a `JumpClock` and the entry of `openrouter`, changed to `provider: "scripted"` and the address of a server of `startProviderServer`. Store a key for `scripted` with `login.token`.
2. Start one workspace with `startScriptedWorkspace`. Its network mode is `public`, the default. Then call `clock.jump(360000)`, and wait until the server has 2 requests.
3. Read the log of the gate container with `readEngine(target.engine, { args: ["logs", workspaceNames(id).gate] })`. The text is `stdout` and `stderr` of the found output.
4. In the second test, call `beginGoal(ctx, projectId, "$ !refuse 60")` for the project of the first workspace, with `ctx = agentCommandContext(controller)`. Wait until the agent of the orchestrator is `limited`.
5. Count the items of `listContainers`, and then plan a task with `planTask`. The caller has the workspace of the orchestrator and the role `orchestrator`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-11: no gate has a connection for a usage question` | `tests/e2e/usage-limit.test.ts` | `ProviderServer.requests` has 2 entries or more. The log of the gate has no line with the port of this server. |
| `USG-22 USG-30: a refusal in a workspace holds the next task` | same | `readUsage` gives `limited` for `scripted`. The planned task has the status `planned`, and `listContainers` has no more containers than before `planTask`. |

**Acceptance**

```sh
bun test tests/e2e/usage-limit.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the test, `podman ps -a --filter label=mindhead.managed=1` lists nothing of the target.

### M5-S6-T14 Show the sprint from a real workspace

- Size: medium
- Depends on: M5-S6-T01, M5-S6-T03b, M5-S6-T04b, M5-S6-T09b, M5-S6-T11, M5-S6-T12b, M5-S6-T13b, M5-S6-T13c
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m5-s6.ts`
- Gives: none
- Uses:
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }` (M5-S6-T09b)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `mindhead usage` in `src/cli/commands/usage.ts`: `mindhead usage [--now]` (M5-S6-T03b)
  - `mindhead usage bias` in `src/cli/commands/usage.ts`: `mindhead usage bias <provider> <more/less/none> | mindhead usage bias --reset` (M5-S6-T12b)

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. `demo-m5-s6.ts` starts a controller with `startController` and `serveController` in its own process, on a temporary `MINDHEAD_HOME`, with a `JumpClock` and a server of `startProviderServer`. All other steps use the `mindhead` command in a child process.
2. Step 1 prints `mindhead usage` with a figure of 20 percent. Step 2 lets an agent run `$ !refuse 60` and prints the status `limited`. Step 3 plans a task and prints `mindhead tasks` with the hold.
3. Step 4 calls `jump(3660000)` and prints the time of the text for the first agent and then the time of the start of the held task. Step 5 sets and resets a preference with `mindhead usage bias`.
4. The script removes its workspaces and its directory, prints `STEP <n> OK: <text>` for each step and ends with `M5-S6 DEMO PASSED`. It exits with 1 at the first step that fails.

**Tests**

(none)

**Acceptance**

```sh
bun scripts/dev/demo-m5-s6.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK` and the last line `M5-S6 DEMO PASSED`; exit code 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists nothing of the demonstration.
- [ ] The product has no option that sets its clock.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S6
```

Expected: each command exits with 0; `0 fail`; `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s6.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 shows 20 percent with its source and age, step 2 shows `limited` with an end time, step 3 shows the held task, step 4 shows one continuation before the other. The last line is `M5-S6 DEMO PASSED`.
