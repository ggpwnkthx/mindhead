# M5-S6 Usage

Milestone: M5 orchestration
Sprint: M5-S6
Depends on: M5-S5
Requirements: USG 1-49; CLI 32
Specifications: docs/specs/agents/usage.md, docs/specs/interfaces/command-line.md
Tasks: 14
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

- D1: The controller keeps usage figures from the providers and from the harness (M5-S6-T01, M5-S6-T02, M5-S6-T04, M5-S6-T05, M5-S6-T06).
- D2: A refusal or a limit of a provider changes the provider status and tells the person one time (M5-S6-T07, M5-S6-T11).
- D3: Tasks wait for a limit to end and then continue, also without a known end time (M5-S6-T08, M5-S6-T09, M5-S6-T10).
- D4: Preferences and amounts of money obey USG-36 to USG-41 and USG-49, and `mindhead usage` shows the figures (M5-S6-T03, M5-S6-T12, M5-S6-T13).
- D5: The stand-in `provider-server` answers the usage questions in the tests (M5-S6-T01).

## Tasks

### M5-S6-T01 Ask one provider for its usage

- Size: medium
- Depends on: none
- Implements: USG-14, USG-18
- Read: docs/specs/agents/usage.md sections 4.1 and 4.2; docs/build/conventions.md section 6.5
- Files: create `src/testing/provider-server.ts`; create `src/shared/usage.ts`; create `src/controller/usage/provider-interfaces.ts`; create `src/controller/usage/ask-provider.ts`; create `src/controller/usage/ask-provider.test.ts`

**Goal.** The controller gets usage figures from one provider behind one interface, and a later provider needs only a new table entry.

**Steps**
1. In `src/testing/provider-server.ts`, export `startProviderServer(options?: { mode?: "ok" | "silent" | "error" | "damaged" | "unauthorized" })`. It listens on `127.0.0.1` and a free port, and returns `{ url, requests, setMode(mode), setUsage(answer), close() }`. `requests` has the method, the path, the headers and the time of each request.
2. Its path `/api/v1/key` answers with `{ "data": { "limit": 500, "limit_reset": "weekly", "limit_remaining": 400, "usage": 420 } }`, or the answer of `setUsage`. `silent` never answers, `error` gives status 500, `damaged` gives the first half of the JSON, and `unauthorized` gives 401.
3. In `src/shared/usage.ts`, export `type UsageSource = "provider" | "provider_undocumented" | "harness" | "refusal"` and `type UsageFigure = { provider: string; account: string; period: string; periodMs: number | null; usedPercent: number | null; used: number | null; limit: number | null; left: number | null; unit: string | null; endsAt: number | null; source: UsageSource; at: number }`.
4. In `provider-interfaces.ts`, export `interface ProviderInterface { provider: string; documented: boolean; url: string; headers(credential: Secret): Record<string, string>; read(answer: unknown): Outcome<Omit<UsageFigure, "account" | "source" | "at">[], "not_readable"> }` and the list `PROVIDER_INTERFACES`.
5. Add the one documented entry `openrouter`: `GET https://openrouter.ai/api/v1/key` with `Authorization: Bearer <key>`. The page "Limits" at `https://openrouter.ai/docs/api-reference/limits` documents it. Read `limit`, `limit_reset`, `limit_remaining` and `usage` of `data` with a `zod` schema. The unit is `USD`. The period is `limit_reset`, or `all` for `null`. If `limit` is above 0, `usedPercent` is `100 * (limit - limit_remaining) / limit`. Else it is `null`.
6. In `ask-provider.ts`, export `askProvider(entry: ProviderInterface, account: string, credential: Secret, deps: { clock: Clock; fetch: typeof fetch }): Promise<Outcome<UsageFigure[], "refused_credential" | "provider_error" | "not_readable">>`.
7. Status 401 or 403 gives `failure("refused_credential")`. Another status above 299 gives `failure("provider_error")`. A damaged answer gives `failure("not_readable")`. After `USAGE_QUESTION_LIMIT_MS = 10000 // USG-14` the request stops with `unknown("timeout")`. A lost connection gives `unknown("connection_lost")`.
8. Export `askProviders(list)`, which calls `askProvider` for each entry at the same time and returns one result for each provider. One bad result changes no other one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-14: a provider without an answer in 10 seconds gives not known` | `src/controller/usage/ask-provider.test.ts` | The server is `silent`. At 9999 ms of the test clock the request is open. At 10000 ms the result is `unknown` with `timeout`, and the connection is closed. |
| `USG-14 USG-18: each bad answer has its own result` | same | The modes `error`, `unauthorized` and `damaged` give the reasons `provider_error`, `refused_credential` and `not_readable`. |
| `USG-18: one damaged answer does not stop the other providers` | same | Two servers, one `damaged`. `askProviders` gives the figures of the good one and a cause for the other one. |
| `USG-18: the documented answer gives one figure` | same | The default answer gives 20 percent, 400 left, the unit `USD` and the period `weekly`. `limit: null` gives `usedPercent: null` and not 0. |

**Acceptance**

```sh
bun test src/controller/usage/ask-provider.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `PROVIDER_INTERFACES` has one entry, and `ask-provider.ts` does not contain the name of a provider.
- [ ] The credential has the type `Secret`, and no message of an `Outcome` contains it.

**Out of scope.** Times between questions (M5-S6-T04). Interfaces that are not documented (M5-S6-T05).

**Common mistakes.** Do not read `limit: null` as a used-up or a free plan. It means that there is no share to show.

### M5-S6-T02 Keep the figures and select one

- Size: medium
- Depends on: M5-S6-T01
- Implements: USG-6, USG-7, USG-8, USG-9
- Read: docs/specs/agents/usage.md section 4.2 table 1 and section 4.3; docs/specs/interfaces/data-model.md table 5 row "Usage"
- Files: create `src/controller/usage/figures.ts`; create `src/controller/usage/figures.test.ts`; change `src/shared/usage.ts`; change the schema of the record kind Usage in `src/shared/records/`

**Goal.** The store keeps the newest figure of each source, and one function gives the figure that is in effect now.

**Steps**
1. Use the record kind Usage of `src/shared/records/` and the store of `src/controller/store/`. The tests of the store (`bun run trace STO-6`) show how a transaction is written. Let one record hold one figure for each `UsageSource`, for the key provider, account and period.
2. In `figures.ts`, export `recordFigures(store, figures: UsageFigure[])`. It replaces the figure of the same source only if the new `at` is later. All figures of one call go in one transaction.
3. Export the pure function `selectFigure(figures: UsageFigure[], now: number): UsageFigure | null` with `FIGURE_GOOD_MS = 3600000 // USG-6`.
4. `selectFigure` first drops each figure whose `endsAt` is `now` or earlier (USG-8). It then takes the first source of table 1 whose figure is not older than 60 minutes. If there is none, it takes the newest figure (USG-7).
5. Export `type UsageView = { provider: string; account: string; status: "limited" | "near" | "ok" | "unknown"; figures: { figure: UsageFigure; ageMs: number }[]; problem: string | null }` in `src/shared/usage.ts`, and `readUsage(store, now): UsageView[]` in `figures.ts`.
6. The status follows table 2 of the specification: 100 percent or more gives `limited`, `NEAR_PERCENT = 80` or more gives `near`, each other present figure gives `ok`, and no present figure gives `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-6: a good figure of the provider wins over a newer one of the harness` | `src/controller/usage/figures.test.ts` | A provider figure and a newer harness figure give the provider figure. After 61 minutes, a new harness figure is the selected one. |
| `USG-7: without a good figure the newest one is in effect` | same | Two figures and 2 hours on the test clock give the newest one with its source and an age of 2 hours. |
| `USG-8: the figure of an ended limit period is not shown` | same | A figure of 90 percent that ends in one minute gives the status `unknown` and no figure after two minutes. |
| `USG-9: a restart keeps the correct age` | same | Close the store, move the test clock by 10 minutes, and open the store again. The figure has an age of 10 minutes. |

**Acceptance**

```sh
bun test src/controller/usage/figures.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `selectFigure` reads no store and no clock.
- [ ] The function that gives a status exists one time, and table 2 of the specification is its only source.

**Out of scope.** The status `limited` because of a refusal (M5-S6-T07).

**Common mistakes.** An absent figure is `null` and the status `unknown`. Never write 0 percent for it.

### M5-S6-T03 Print the usage in the CLI

- Size: medium
- Depends on: M5-S6-T02
- Implements: USG-1, USG-2, USG-3, USG-4
- Read: docs/specs/interfaces/command-line.md table 6 rows of `usage` and section "Output"; docs/specs/interfaces/server-interface.md table 4 row "Usage" and table 25 rows of `usage`
- Files: create `src/shared/usage-text.ts`; create `src/shared/usage-text.test.ts`; create `src/cli/commands/usage.ts`; create `src/cli/commands/usage.test.ts`; change the server state and the operation catalog in `src/server/`

**Goal.** `mindhead usage` prints each provider with its status, its figures, their source and their age, from the server state.

**Steps**
1. In `src/shared/usage-text.ts`, export `sourceText(source: UsageSource): string` with the four names of table 1 in section 4.2 of Usage, and `ageText(ageMs: number): string`, for example `3 h`.
2. Export `usageLines(view: UsageView): string[]`. Each line has the period, the share or the amount with its unit, the source and the age. A figure with the source `provider_undocumented` also has the mark `not documented`.
3. If `figures` is empty, the one line is `usage not known`. The function writes no number and no word such as "free" for it.
4. Add the object `ProviderUsage` of table 4 to the server state from `readUsage` of `src/controller/usage/figures.ts`. `bun run trace API-42` names the test of the state.
5. Connect the method `usage.refresh` to `askProviders` of `src/controller/usage/ask-provider.ts` and `recordFigures`. `bun run trace API-40` names the test of the catalog.
6. Create the command file `src/cli/commands/usage.ts` in the form of the other command files. Without an option it prints a table. With `--json` it prints the fields of `ProviderUsage` (CLI-42). `--now` calls `usage.refresh` first.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-1: each source has its name` | `src/shared/usage-text.test.ts` | One figure from each of the four sources gives the four names of table 1. |
| `USG-2: the age is in the line` | same | A figure that is 3 hours old gives `3 h`. |
| `USG-3: an interface that is not documented has a mark` | same | Only the figure of `provider_undocumented` has the text `not documented`. |
| `USG-4: an unknown usage has no number` | same | A view without a figure gives `usage not known`, and no digit is in the text. |
| `USG-1 USG-2 USG-3 USG-4: mindhead usage prints the same facts` | `src/cli/commands/usage.test.ts` | A real CLI process against a server with a temporary `MINDHEAD_HOME` prints the source, the age, the mark and `usage not known` for four providers. |

**Acceptance**

```sh
bun test src/shared/usage-text.test.ts src/cli/commands/usage.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/usage-text.ts` is the only place with the names of the sources.
- [ ] `ProviderUsage` in the state has the fields of the type table of Server interface, and no credential.

**Out of scope.** `usage bias` (M5-S6-T12), `usage interface` (M5-S6-T05), the page of the window (M5-S6-T13).

### M5-S6-T04 Ask at intervals and after failures

- Size: medium
- Depends on: M5-S6-T03
- Implements: USG-10, USG-12, USG-13, USG-15, USG-16, USG-17
- Read: docs/specs/agents/usage.md section 4.2; docs/build/conventions.md section 5.5
- Files: create `src/controller/usage/question-timer.ts`; create `src/controller/usage/question-timer.test.ts`; change `src/cli/commands/usage.ts`; change the start of the controller in `src/controller/components/`

**Goal.** Each provider in use gets a usage question every 5 minutes, less frequently after failures, and never a credential of a different provider.

**Steps**
1. Export `class QuestionTimer` with the constructor argument `{ clock: Clock; ask(provider: string): Promise<Outcome<UsageFigure[], string>>; providersInUse(): { provider: string; account: string }[]; save(figures: UsageFigure[]): void }` and the methods `start()`, `stop()`, `askNow(): Promise<AskNowResult[]>` and `signedIn(provider: string)`.
2. A provider is in use if an agent with one of its logins or keys is in the state `running`. Ask it each `QUESTION_INTERVAL_MS = 300000 // USG-13`.
3. After `unknown`, `provider_error` or `not_readable`, double the interval of that provider up to `QUESTION_INTERVAL_MAX_MS = 3600000 // USG-15`. A `success` sets it back to 5 minutes.
4. After `refused_credential`, wait `REFUSED_WAIT_MS = 3600000 // USG-16`, or until `signedIn` for this provider. Do not call a function that renews or writes a login.
5. `askNow` asks each provider whose last question is 30 seconds old or older (`ASK_NOW_MIN_MS = 30000 // USG-17`). For each other one it returns `{ provider, waitMs }`. The CLI prints this time.
6. Get the credential by the provider identifier of the `ProviderInterface` entry from the module of the logins (`bun run trace LGN-3` names its test). If the login has a different provider identifier, return `failure` and send nothing.
7. Start the timer with the controller and stop it with the controller. Keep the last cause for each provider as `problem` of `UsageView`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-13: only a provider in use gets a question each 5 minutes` | `src/controller/usage/question-timer.test.ts` | Two providers, one with an agent. 30 minutes on the test clock give 6 questions for the first and none for the second. |
| `USG-15: failures double the interval up to 60 minutes` | same | With errors, the times between the questions are 10, 20, 40, 60 and 60 minutes. After a success the next one is 5 minutes. |
| `USG-16: a refused credential waits 60 minutes or for a sign-in` | same | After status 401 there is no question for 59 minutes and one at 60 minutes. A repeat with `signedIn` gives one immediately. |
| `USG-17: a second request in 30 seconds asks nobody` | same | Two calls of `askNow` in 10 seconds give one question for each provider, and the second result has `waitMs: 20000`. |
| `USG-10: each credential goes only to its provider` | same | Two stand-in servers for two providers record all headers. Each one has only its own key. |
| `USG-12: a usage question does not change a login` | same | After status 401, the bytes and the time of the login file and the key file are the same as before. |

**Acceptance**

```sh
bun test src/controller/usage/question-timer.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] All times come from the `Clock`, and no test waits for real time.
- [ ] The four limits are constants with their requirement in a comment.

**Common mistakes.** The credential of a workspace copy is not the original. Take the original on the controller machine and do not send a question through a workspace.

### M5-S6-T05 Ask an undocumented interface only after permission

- Size: medium
- Depends on: M5-S6-T04
- Implements: USG-42, USG-43
- Read: docs/specs/agents/usage.md section 4.2 "Documented interfaces"; docs/specs/interfaces/data-model.md table 5 row "Usage interface"
- Files: create `src/controller/usage/interface-permission.ts`; create `src/controller/usage/interface-permission.test.ts`; create `src/testing/fixtures/usage/plan-interface.json`; change `src/controller/usage/question-timer.ts`; change `src/cli/commands/usage.ts`; change the operation catalog in `src/server/`

**Goal.** A person switches the questions to an undocumented interface on for one provider, after a text that gives the risk. The default is off.

**Steps**
1. Export `setInterfacePermission(store, provider: string, on: boolean, actor: Actor): Outcome<boolean, "not_a_person" | "unknown_provider">` and `interfacePermitted(store, provider: string): boolean`. No record means `false`.
2. In `question-timer.ts`, omit an entry with `documented: false` if `interfacePermitted` gives `false`. The figures of such an entry have the source `provider_undocumented`.
3. Add a test-only interface entry `plan-standin` with `documented: false` in the test, not in `PROVIDER_INTERFACES`. Its answer is the fixture `plan-interface.json` with two limit periods of 5 hours and 7 days, a share and an end time for each one.
4. Connect the method `usage.interface` and the command `usage interface <provider> <on/off>`. For `on`, the CLI first prints that the provider does not document this interface, that it can change without a notice, and that the terms of the provider possibly prohibit the question. Then it asks for a confirmation (CLI-47).
5. Without a terminal, the CLI obeys CLI-53. `off` needs no confirmation.
6. Add one entry to `docs/build/questions.md`: ask for the address, the headers and one real answer of the usage interface for the plan of the harness of the first complete case (table 5 of `docs/specs/product/definition.md`). No specification has them. This question does not block the card: continue and record the card as done.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-42: without the permission there is no question` | `src/controller/usage/interface-permission.test.ts` | 30 minutes with an agent on `plan-standin` give no request. After the permission, requests arrive. |
| `USG-42: an agent cannot give the permission` | same | The call with an agent as the actor gives `failure` with `not_a_person`, and the value stays off. |
| `USG-43: the client tells the risk before the change` | same | A real CLI process prints that the interface is not documented before the confirmation. The answer no changes nothing. |

**Acceptance**

```sh
bun test src/controller/usage/interface-permission.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `PROVIDER_INTERFACES` has no entry with an address that a person did not give.
- [ ] `docs/build/questions.md` has the question with the status `open`.

**Common mistakes.** Do not write an address of a provider from memory. A wrong address sends a credential to a wrong server.

### M5-S6-T06 Take figures from the harness

- Size: medium
- Depends on: M5-S6-T02
- Implements: USG-5, USG-19, USG-20, USG-21
- Read: docs/specs/agents/usage.md section 4.2 "Figures from a harness"; docs/specs/interfaces/link-messages.md section "Status" row `limits`; docs/build/conventions.md section 7
- Files: create `src/controller/usage/harness-figures.ts`; create `src/controller/usage/harness-figures.test.ts`; change `src/testing/scripted-harness/main.ts` and its test; change the reader of the structured source in `src/supervisor/`; change the handler of link events in `src/controller/` (`bun run trace AST-39` names its test)

**Goal.** A figure that a harness reports in its structured source reaches the store, and an impossible figure or a figure of an old account does not.

**Steps**
1. Add the line `$ !usage <percent> <minutes>` to the scripted harness. It writes one structured event with the provider `scripted`, the period `5h`, the percent text as it is, and the end time in that number of minutes. It starts no shell.
2. The supervisor sends such an event as the link event `limits` with the run identifier of the agent run. It does not read the terminal for it.
3. In `harness-figures.ts`, export `checkHarnessFigure(raw: unknown, run: { account: string }, present: { account: string }, now: number): Outcome<UsageFigure, "bad_form" | "bad_percent" | "bad_end_time" | "other_account">`.
4. Refuse a percent that is not a finite number from 0 to 100 (USG-19). Refuse an end time later than `now + periodMs` (USG-20). Refuse if the two accounts differ, or if one is not known (USG-21).
5. Record the account identity with the agent run at its start. `bun run trace HRN-29` names the test of the agent run record. An agent run that has a key uses the login identifier of the key as the account.
6. The event handler stores a `success` with `recordFigures` of `src/controller/usage/figures.ts`. It writes a `failure` to the log one time for each agent run and reason, and continues.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-19: an impossible share is refused` | `src/controller/usage/harness-figures.test.ts` | `-5`, `140`, `NaN` and the text `"50"` give `bad_percent` or `bad_form`. `0` and `100` pass. |
| `USG-20: an end time after one limit period is refused` | same | An end time in 30 days for a period of 5 hours gives `bad_end_time`. An end time in 5 hours passes. |
| `USG-21: a figure of the earlier account is refused` | same | An agent run with the first account sends a figure after a sign-in to a second one. The figures of the second account do not change. |
| `USG-5: words on the screen change nothing` | same | A supervisor with the scripted harness that prints `429 usage limit reached, try again in 4 hours` sends no `limits` event, and the provider status stays `unknown`. |

**Acceptance**

```sh
bun test src/controller/usage/harness-figures.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code in `src/controller/usage/` reads terminal text.
- [ ] The scripted harness has a test for the new line in its own test file.

**Common mistakes.** The figures come from a workspace, thus they are data of the agent. Check them in the controller also if the supervisor checked them.

### M5-S6-T07 Set and end a usage limit

- Size: medium
- Depends on: M5-S6-T06
- Implements: USG-22, USG-23, USG-24, USG-25, USG-26
- Read: docs/specs/agents/usage.md sections 4.3 and 4.4; docs/specs/agents/agent-status.md table 1 row `limited`; docs/build/conventions.md section 7
- Files: create `src/controller/usage/limits.ts`; create `src/controller/usage/limits.test.ts`; change `src/controller/usage/figures.ts`; change `src/shared/usage.ts` and `src/shared/usage-text.ts`; change `src/testing/scripted-harness/main.ts` and its test; change the handler of link events in `src/controller/` (`bun run trace AST-39` names its test)

**Goal.** A refusal in a structured source gives the provider the status `limited`, and an answer or the end time takes it away.

**Steps**
1. Add two lines to the scripted harness. `$ !refuse [<minutes>]` writes the structured event of a turn that a usage limit ended, with an end time if the number is there. `$ !retry-ok` writes a refusal and then an answer in the same turn.
2. In `limits.ts`, export `type LimitState = { provider: string; account: string; since: number; endsAt: number | null; tries: number; nextTryAt: number | null }`. Keep it in the record kind Usage.
3. Export `onRefusal(store, provider, account, endsAt: number | null, now)`. Call it only when the agent state becomes `limited` at the end of a turn. A refusal inside a turn that continues is not a limit (USG-26).
4. Export `onAnswer(store, provider, account, now)`. A turn of any agent with this account that gets an answer deletes the `LimitState` (USG-24).
5. Export `endDueLimits(store, now): LimitState[]`. It deletes each limit with an `endsAt` of `now` or earlier and returns it (USG-25). Call it from a timer of the `Clock` for the earliest `endsAt`, and at the start of the controller.
6. Check an end time from a workspace with the rule of USG-20: if it is later than one limit period, store `null`.
7. In `figures.ts`, `readUsage` gives `limited` if there is a `LimitState`. Add `limit: { endsAt: number | null; nextTryAt: number | null } | null` to `UsageView`.
8. The text for `endsAt: null` is `end time not known` in `src/shared/usage-text.ts`. Call the notice of the orchestrator for each change (`bun run trace SUP-29` and `bun run trace SUP-30` name the tests).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-22: a refusal with an end time sets limited` | `src/controller/usage/limits.test.ts` | The event of `$ !refuse 60` gives the status `limited` and an end time in 60 minutes. |
| `USG-23: a refusal without a time shows no end time` | same | The event of `$ !refuse` gives `limited`. The CLI text and the notice contain `not known` and no time. |
| `USG-24: an answer ends the limit early` | same | A limit of 2 hours ends when a turn of a second agent with the same account gets an answer. A turn with a different account does not end it. |
| `USG-25: the end time ends the limit` | same | A limit of 10 minutes is present at 9 minutes and absent at 11 minutes, also if the controller started again between the two. |
| `USG-26: a harness that continues by itself sets no limit` | same | The events of `$ !retry-ok` leave the provider status unchanged. |

**Acceptance**

```sh
bun test src/controller/usage/limits.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `onRefusal` has one caller, and that caller gets a structured agent status.
- [ ] A limit belongs to a provider and an account, not to a workspace.

**Out of scope.** What occurs with tasks and agents when a limit ends (M5-S6-T08, M5-S6-T09, M5-S6-T10).

### M5-S6-T08 Hold the tasks of a limited provider

- Size: medium
- Depends on: M5-S6-T07
- Implements: USG-30, USG-31, USG-32, USG-33, USG-35
- Read: docs/specs/agents/usage.md section 4.4; docs/specs/orchestration/supervision.md requirements SUP-10 and SUP-15
- Files: create `src/controller/usage/held-tasks.ts`; create `src/controller/usage/held-tasks.test.ts`; change the start of tasks and the board in `src/controller/supervision/`; change the answer of `agent.spawn` in `src/controller/agent-command/`

**Goal.** A task of a limited provider waits in the task queue without an attempt, and the other tasks start.

**Steps**
1. Export the pure function `holdReason(task: { provider: string; account: string }, views: UsageView[]): { provider: string; endsAt: number | null; nextTryAt: number | null } | null`. `UsageView` is in `src/shared/usage.ts`. Only the status `limited` holds a task. The end time comes from `limit` of the view, or from the figure of 100 percent.
2. Call it in the function that selects the next task to start (`bun run trace SUP-10` names its test), before the attempt record is written (`bun run trace SUP-11`). A held task gets no attempt and takes no place.
3. The selection then continues with the next task of the queue. A held task does not block a task of a different provider.
4. Put the provider and `endsAt`, or `end time not known`, on the board line of the held task, and into the task object of the server state as the cause of the wait.
5. If the provider of a new task is `limited` or `near`, add the lines of `usageLines` of `src/shared/usage-text.ts` for this provider to the answer of `agent.spawn`. For `ok` and `unknown`, add nothing.
6. Get the provider of a task from its harness and model: the part of the model before `/`, or the provider of the harness definition if there is none.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-30: a task of a limited provider stays in the queue` | `src/controller/usage/held-tasks.test.ts` | With a free place and a limit with an end time, the task does not start. The same holds for a limit without an end time. |
| `USG-31: a held task has no attempt` | same | After 10 selections during the limit, the number of attempts and the count of the start limit are the same as before. |
| `USG-32: the board and the state name the provider and the end time` | same | The board text and the task object of the state have the two values. |
| `USG-33: a task of a different provider starts` | same | The first task is held. The second one, of a provider with the status `ok`, starts. |
| `USG-35: the answer to spawn has the usage figure` | same | At 85 percent, the answer has the figure, its source and its age. At 40 percent, it has none. |

**Acceptance**

```sh
bun test src/controller/usage/held-tasks.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The provider of a task is found by one function, which later cards also use.
- [ ] The status `unknown` holds no task.

**Out of scope.** The window part of USG-32 is a test of M5-S6-T13. The continuation after the limit is M5-S6-T09.

### M5-S6-T09 Continue the work after a limit

- Size: medium
- Depends on: M5-S6-T08
- Implements: USG-29, USG-34, USG-44
- Read: docs/specs/agents/usage.md section 4.4; docs/specs/agents/delivery.md requirements DLV-32 and DLV-45; docs/specs/orchestration/supervision.md requirements SUP-31, SUP-48 and SUP-58
- Files: create `src/controller/usage/continue-work.ts`; create `src/controller/usage/continue-work.test.ts`; create `tests/e2e/usage-limit.test.ts`; change `src/controller/usage/limits.ts` and `src/controller/usage/held-tasks.ts`

**Goal.** When a limit ends, one interrupted agent or held task goes first, and the others follow only after it gets an answer.

**Steps**
1. Export the pure function `firstWork(interrupted: { workspaceId: string; since: number }[], held: { taskId: string; at: number }[])`. It returns the oldest interrupted agent, or the oldest held task if there is no interrupted agent, or `null`.
2. Export `class LimitRecovery` with `limitEnded(provider, account)`. It selects the first work, stores it in the Usage record as `probe`, and continues it. All other work of this provider and account stays held as long as `probe` exists.
3. To continue an agent, use the continuation of SUP-31 and SUP-58 (`bun run trace SUP-31` names its test): one delivery with a stored delivery identifier, in the same workspace. To start a held task, release it to the usual selection.
4. When the turn of the probe gets an answer, delete `probe`, continue all other interrupted agents, and release all held tasks to the usual limits of parallel tasks (USG-44).
5. If the probe gets a refusal, delete `probe` and call `onRefusal` of `limits.ts`. If the agent of the probe ends or its state is `unknown` for 15 minutes, select the next work as the probe.
6. During a limit, refuse each automatic delivery to an agent in the state `limited`, except the one of `LimitRecovery` (USG-29).
7. After a restart of the controller, read `probe` from the store and wait for its answer. Do not send the text again with a new delivery identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-34 USG-44: one continues first and the others follow after its answer` | `src/controller/usage/continue-work.test.ts` | One interrupted agent and two held tasks. After the end, only the agent gets a text. After its answer, the two tasks start. |
| `USG-34: a restart does not select a second first work` | same | Stop the controller after the selection. After the restart there is one delivery with the same identifier. |
| `USG-29: an agent gets no text during the limit` | same | With an end time in 1 hour and two waiting messages, the supervisor gets no `agent.tell` before the end. |
| `USG-29 USG-34 USG-44: the scripted harness continues after a limit` | `tests/e2e/usage-limit.test.ts` | Two agents run `$ !refuse 60`. The terminals stay without input. After the test clock passes the end, the first gets one text, then the second one after the answer. |

**Acceptance**

```sh
bun test src/controller/usage/continue-work.test.ts
bun test tests/e2e/usage-limit.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The first work is in the store before its text goes out.
- [ ] An interrupted agent keeps its workspace, its files and its place.

**Out of scope.** A limit without an end time (M5-S6-T10).

### M5-S6-T10 Do limit tries without an end time

- Size: medium
- Depends on: M5-S6-T09
- Implements: USG-45, USG-46, USG-47, USG-48
- Read: docs/specs/agents/usage.md section 4.4
- Files: create `src/controller/usage/limit-try.ts`; create `src/controller/usage/limit-try.test.ts`; change `src/controller/usage/limits.ts` and `src/controller/usage/continue-work.ts`; change `src/shared/usage-text.ts` and `src/shared/usage-text.test.ts`; change the board in `src/controller/supervision/`

**Goal.** If the provider gives no end time, the controller sends one careful request at growing intervals and shows its time as a plan.

**Steps**
1. Export the pure function `nextTryAt(refusedAt: number, tries: number): number` with `FIRST_TRY_MS = 900000 // USG-45` and `TRY_MAX_MS = 3600000 // USG-46`. The waits are 15, 30, 60 and 60 minutes.
2. `onRefusal` of `limits.ts` sets `nextTryAt` only if `endsAt` is `null`. A refused try adds 1 to `tries`. An answer deletes the limit and thus the count.
3. A timer of the `Clock` starts the try at `nextTryAt`, also after a restart of the controller. If the time passed during a stop, do one try immediately.
4. The try uses `LimitRecovery` of `continue-work.ts` with the same selection: an interrupted agent first, then a held task (USG-47). A continued agent makes no attempt record.
5. If neither an interrupted agent nor a held task exists, do no try and keep the limit until one exists or an answer arrives.
6. In `usage-text.ts`, export `limitText(limit)`. It gives `ends at <time>` for an end time, and `end time not known, next try at <time>` for a try. Use it in the CLI, on the board and in the notices.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-45 USG-46: tries come after 15, 30, 60 and 60 minutes` | `src/controller/usage/limit-try.test.ts` | Each try gets a refusal without a time. The test clock shows the four times after each other. |
| `USG-45: a missed try occurs one time after a restart` | same | Stop the controller for 3 hours. After the start there is one try. |
| `USG-47: an interrupted agent gets the try` | same | With one interrupted agent and one held task, the agent gets the text. The number of attempts stays the same. |
| `USG-48: the next try is not an end time` | `src/shared/usage-text.test.ts` | The text contains `next try` and `not known`, and does not contain `ends at`. |

**Acceptance**

```sh
bun test src/controller/usage/limit-try.test.ts src/shared/usage-text.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `nextTryAt` is `null` for each limit with an end time.
- [ ] The CLI, the board and the notices use `limitText`.

**Common mistakes.** Do not store `nextTryAt` as `endsAt`. A reader then takes a guess for a statement of the provider.

### M5-S6-T11 Show a usage limit in the needs list

- Size: small
- Depends on: M5-S6-T10
- Implements: USG-27, USG-28
- Read: docs/specs/window/navigation.md section 4.3 table 2 group 4; docs/specs/interfaces/server-interface.md table 4 row "Usage"
- Files: create `src/controller/usage/limit-entries.ts`; create `src/controller/usage/limit-entries.test.ts`; change the needs list in `src/controller/` or `src/shared/` (`bun run trace NAV-10` names its test)

**Goal.** A person sees one entry for each independent agent and each orchestrator that a usage limit stopped.

**Steps**
1. Export the pure function `limitEntries(agents: { workspaceId: string; name: string; role: "independent" | "orchestrator" | "task"; provider: string; state: string; openTasks: number }[], limits: LimitState[]): LimitEntry[]`.
2. An independent agent in the state `limited` gives an entry with its name, the provider and the text of `limitText` of `src/shared/usage-text.ts`.
3. An orchestrator in the state `limited` gives the same, and the number of its open tasks. An agent of a task gives no entry, because the orchestrator gets the notice of SUP-29.
4. The identifier of an entry is `limit:<workspace identifier>:<since>`. Thus a second refusal of the same limit gives no second entry and no second notification.
5. Add the entries to the needs list as the kind for a usage limit of group 4. The entry goes away when the state is not `limited`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-27: an independent agent is on the needs list with the end time` | `src/controller/usage/limit-entries.test.ts` | The entry has the agent, the provider and the end time. Without a time it has `not known`. |
| `USG-28: an orchestrator is on the list with its waiting tasks` | same | An orchestrator with two open tasks gives an entry with the number 2. |
| `USG-27: one limit gives one entry` | same | Two refusals of the same agent in one limit give one entry with the same identifier. The end of the limit removes it. |

**Acceptance**

```sh
bun test src/controller/usage/limit-entries.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead inbox` and the Inbox of the window show the entry without new code for this kind in the two clients.

### M5-S6-T12 Keep the preferences of a person

- Size: medium
- Depends on: M5-S6-T03
- Implements: USG-36, USG-37, USG-38, USG-39, CLI-32
- Read: docs/specs/agents/usage.md section 4.5; docs/specs/controller/projects.md table 2 row `usageBias`; docs/specs/interfaces/command-line.md table 6 rows of `usage`
- Files: create `src/controller/usage/preferences.ts`; create `src/controller/usage/preferences.test.ts`; change `src/cli/commands/usage.ts` and `src/cli/commands/usage.test.ts`; change the operation catalog in `src/server/`; change the board text in `src/controller/supervision/`

**Goal.** A person sets a preference for each provider, each orchestrator gets it as advice, and it changes no selection.

**Steps**
1. Export `setPreference(provider: string, value: "more" | "less" | "none", actor: Actor): Outcome<void, "not_a_person" | "unknown_provider">`, `resetPreferences(actor)` and `readPreferences(): Record<string, "more" | "less">`.
2. Keep the values in the global setting `usageBias` through the module that changes one global setting (`bun run trace PRJ-27` names its test). `none` removes the name from the object.
3. Refuse each actor that is not a person with `not_a_person`. An agent request has no method for a preference (USG-39).
4. Connect the methods `usage.bias` and `usage.resetBias`, and the commands `usage bias <provider> <more/less/none>` and `usage bias --reset`. Print each provider that changed. `mindhead usage` prints the preference in the row of the provider.
5. Add one line for each preference to the board that an orchestrator gets with its news: `The person prefers to use <provider> more.` or `... less.` (`bun run trace SUP-20` names the test).
6. Do not read a preference in the code that selects a harness, a model or a host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-36: a preference stays after a restart in all projects` | `src/controller/usage/preferences.test.ts` | Set `more` and start the controller again. The boards for the orchestrators of two projects have the line. |
| `USG-37: the reset sets each preference to none` | same | Two preferences and one reset give an empty object, and all other contents of the settings file stay. |
| `USG-38: a preference does not change a selection` | same | An agent with a selected provider and the preference `less` starts with the selected harness and model. |
| `USG-39: an agent cannot change a preference` | same | The call with an agent and with an orchestrator as the actor gives `failure`, and the value stays. |
| `CLI-32: usage bias changes only the named provider` | `src/cli/commands/usage.test.ts` | Two providers. `usage --now` gives new times for each figure. `usage bias` changes one. `usage bias --reset` gives the two `none`. |

**Acceptance**

```sh
bun test src/controller/usage/preferences.test.ts src/cli/commands/usage.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usageBias` is the only location of the preferences.
- [ ] A text search for `readPreferences` finds only the CLI state, the server state and the board text.

### M5-S6-T13 Show usage and money in the window

- Size: medium
- Depends on: M5-S6-T10, M5-S6-T12
- Implements: USG-1, USG-3, USG-32, USG-40, USG-41, USG-43, USG-48, USG-49
- Read: docs/specs/agents/usage.md section 4.6; docs/specs/window/navigation.md section 4.1 row "Usage"
- Files: create `src/window/usage/usage-page.tsx`; create `src/window/usage/usage-page.test.tsx`; create `src/shared/money-text.ts`; create `src/shared/money-text.test.ts`; change the page table and the project page in `src/window/navigation/`

**Goal.** The Usage section of the window shows the same facts as the CLI, and no amount without its source.

**Steps**
1. In `money-text.ts`, export `balanceText(figure: UsageFigure): string`, for example `400 USD left, from the provider`, and `priceText(price: number | null, access: "plan" | "key"): string | null`.
2. `priceText` gives `null` for a plan (USG-41), `price not known` for `null`, and `<price> USD for one million tokens, from the model catalog` for a key.
3. Create the component `UsagePage` with the `ProviderUsage` objects of the client store. It uses `usageLines`, `limitText` and `sourceText` of `src/shared/usage-text.ts` and writes no text of its own for a source, an age or a limit.
4. Give each provider a selection with `Use more`, `Use less` and `No preference`, which calls `usage.bias`. Give each provider with an undocumented interface a switch, which shows the same three facts as the CLI before it calls `usage.interface`.
5. Show the hold cause of a task with `limitText` in the board view of the project page.
6. Connect the page to the Usage section of the navigation (`bun run trace NAV-39` names the test of the page table).
7. Drop each token count of a harness record in the reader of the record: no object of the server state gets a field for the cost or the tokens of an agent or a task (USG-49).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-1 USG-3: the page shows the source and the mark` | `src/window/usage/usage-page.test.tsx` | Four figures from the four sources give the four names and one mark. |
| `USG-32 USG-48: the board view shows the provider and the next try` | same | A held task with an end time shows `ends at`. One without shows `next try`. |
| `USG-43: the text comes before the switch changes` | same | A click on the switch shows the three facts and sends no call. The confirmation sends one. |
| `USG-40: each amount has its source` | `src/shared/money-text.test.ts` | A balance names the provider and a price names the model catalog. |
| `USG-41: a plan has no catalog price` | same | `priceText(3, "plan")` gives `null`, and `priceText(3, "key")` gives the price. |
| `USG-49: no client shows an amount from a token count` | `src/window/usage/usage-page.test.tsx` | An agent record with 1000000 tokens gives no amount and no token count in the state, in the page and in `mindhead usage`. |

**Acceptance**

```sh
bun test src/window/usage/usage-page.test.tsx src/shared/money-text.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A text search for `estimate` and `cost` below `src/window/usage/` finds nothing.
- [ ] The page works with the keyboard: each control is a native element with a name.

### M5-S6-T14 Show the sprint from a real workspace

- Size: medium
- Depends on: M5-S6-T11, M5-S6-T13
- Implements: USG-11, USG-22, USG-30
- Read: docs/build/conventions.md sections 6.4 and 8
- Files: change `tests/e2e/usage-limit.test.ts`; create `scripts/dev/demo-m5-s6.ts`

**Goal.** An end-to-end test shows that usage questions never go through a workspace, and one script shows the deliveries.

**Steps**
1. In the end-to-end test, start one workspace in the mode `public` with the scripted harness and a key for a provider entry that points to `provider-server`. Advance the test clock by 6 minutes and read the log of the gate.
2. Add a test in which an orchestrator plans a second task during a limit. The second task must have no container on the engine.
3. The script starts a server on a temporary `MINDHEAD_HOME` with the test clock of `src/testing/test-clock.ts` and the stand-in `provider-server`. All other steps use the `mindhead` command.
4. Step 1 prints `mindhead usage` with a figure of 20 percent. Step 2 lets an agent run `$ !refuse 60` and prints the status `limited`. Step 3 plans a task and prints the board with the hold cause.
5. Step 4 moves the test clock by 61 minutes and prints that the first agent continues, then the held task. Step 5 sets and resets a preference.
6. The script removes its workspaces and its directory, prints `STEP <n> OK: <text>` for each step and ends with `M5-S6 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `USG-11: no gate has a connection for a usage question` | `tests/e2e/usage-limit.test.ts` | `provider-server` has one question from the controller. The gate log of the workspace has no entry for its address. |
| `USG-22 USG-30: a refusal in a workspace holds the next task` | same | After `$ !refuse 60` the provider is `limited`, and the planned task has no container. |

**Acceptance**

```sh
bun test tests/e2e/usage-limit.test.ts
bun scripts/dev/demo-m5-s6.ts
bun run check
```

Expected: `3 pass`, `0 fail` for each test target; `STEP 1 OK` to `STEP 5 OK` and the last line `M5-S6 DEMO PASSED`; exit code 0.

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
