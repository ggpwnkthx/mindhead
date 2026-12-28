# M5-S10 Templates and saved commands

Milestone: M5 orchestration
Sprint: M5-S10
Depends on: M5-S9
Requirements: TPL 1-26, 60; CLI 22
Specifications: docs/specs/agents/prompts.md, docs/specs/interfaces/command-line.md
Tasks: 19
New dependencies: none

## Goal

A person keeps texts with fields and commands for the shell, and uses them from the command line and in the window.
An agent never gets a text with an empty field, and a value is never read as a field or as a command.
A saved command runs in the workspace with the rights of the agent, and its result is a fact or not known.

## Prerequisites

Each earlier sprint is checked off.

```sh
python3 docs/build/tools/plan.py status | grep M5-S9
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: `M5-S9` with `done`; exit code 0; `true`.

## Deliveries

- D1: A person makes, changes and deletes templates and saved commands (M5-S10-T01, M5-S10-T02, M5-S10-T02b, M5-S10-T02b, M5-S10-T05, M5-S10-T10c).
- D2: The fields of TPL-10 to TPL-17 are filled as data, never as commands (M5-S10-T03, M5-S10-T04, M5-S10-T04c, M5-S10-T04c, M5-S10-T10, M5-S10-T10b, M5-S10-T10c).
- D3: The use of a saved command obeys TPL-18 to TPL-26 and TPL-60 (M5-S10-T06, M5-S10-T06b, M5-S10-T06b, M5-S10-T07, M5-S10-T07b, M5-S10-T07b, M5-S10-T08, M5-S10-T09, M5-S10-T10b, M5-S10-T11).

## Tasks

### M5-S10-T01 Check and store templates and commands

- Size: medium
- Depends on: none
- Implements: TPL-1, TPL-2, TPL-3, TPL-4, TPL-5, TPL-6
- Read: docs/specs/agents/prompts.md sections 4.1 and 4.2; docs/specs/interfaces/data-model.md table 6 rows "Template" and "Saved command"
- Files: create `src/shared/prompt-rules.ts`; create `src/controller/prompts/items.ts`; create `src/shared/prompt-rules.test.ts`; create `src/controller/prompts/items.test.ts`
- Gives:
  - `checkName` in `src/shared/prompt-rules.ts`: `checkName(name: string): Outcome<string, "empty" | "too_long" | "two_lines">`
  - `fieldsOf` in `src/shared/prompt-rules.ts`: `fieldsOf(text: string): Outcome<string[], "bad_field">`
  - `checkTemplate` in `src/shared/prompt-rules.ts`: `checkTemplate(text: string): Outcome<string, "empty" | "too_long" | "bad_field">`
  - `checkCommand` in `src/shared/prompt-rules.ts`: `checkCommand(text: string): Outcome<string, "empty" | "too_long" | "two_lines">`
  - `PromptItem` in `src/controller/prompts/items.ts`: `type PromptItem = { id: string; kind: "template" | "command"; name: string; projects: "all" | string[]; text: string; onStart?: boolean; at: number }`
  - `putItem` in `src/controller/prompts/items.ts`: `putItem(store: Store, item: Omit<PromptItem, "id" | "at"> & { id?: string }, at: number, ids: IdSource): Promise<Outcome<PromptItem, "empty" | "too_long" | "two_lines" | "bad_field" | "name_in_use" | "not_found">>`
  - `deleteItem` in `src/controller/prompts/items.ts`: `deleteItem(store: Store, kind: "template" | "command", id: string): Promise<Outcome<true, "not_found">>`
  - `offered` in `src/controller/prompts/items.ts`: `offered(store: Store, kind: "template" | "command", projectId: string): PromptItem[]`
  - `findOffered` in `src/controller/prompts/items.ts`: `findOffered(store: Store, kind: "template" | "command", id: string, projectId: string): Outcome<PromptItem, "not_found" | "not_in_project">`
- Uses:
  - `templateKind` in `src/shared/records/texts.ts`: `const templateKind: RecordKind<TemplateRecord>` (M0-S3-T07c)
  - `savedCommandKind` in `src/shared/records/texts.ts`: `const savedCommandKind: RecordKind<SavedCommandRecord>` (M0-S3-T07c)
  - `SavedCommandRecord` in `src/shared/records/texts.ts`: `type SavedCommandRecord = { id: string; name: string; projects: string[] | "all"; text: string; atStart: boolean }` (M0-S3-T07c)
  - `TemplateRecord` in `src/shared/records/texts.ts`: `type TemplateRecord = { id: string; name: string; projects: string[] | "all"; text: string }` (M0-S3-T07c)

**Goal.** One module checks and stores templates and saved commands, and offers each one only in its projects.

**Steps**
1. In `prompt-rules.ts`, export `checkName` with `NAME_MAX = 60 // TPL-1`. A name of only white space is `empty`. A name with a line feed or a carriage return is `two_lines`.
2. Export `fieldsOf`. A field is `{{name}}` with a name that matches `^[A-Za-z0-9_-]+$`. Two opening braces with a different content up to two closing braces give `bad_field` with the text of the field in the message (TPL-4). Two opening braces without closing braces are normal text. A repeated name occurs one time in the list.
3. Export `checkTemplate` with `TEMPLATE_MAX = 20000 // TPL-3` characters and `checkCommand` with `COMMAND_MAX = 4000 // TPL-5` characters. A text of only white space is `empty`.
4. In `items.ts`, export `putItem` and `deleteItem` on `templateKind` and `savedCommandKind`. Add the optional field `at`, the time of the last change, to the two records (addition to the specification). With an `id`, `putItem` changes this item. `onStart` of a `PromptItem` is the field `atStart` of the record.
5. Compare names with `toLocaleLowerCase("en")`. A second item of the same kind with the same name gives `failure("name_in_use", "The name <name> is in use.")` (TPL-2). The check and the write are in one transaction.
6. Export `offered`, which gives only the items whose `projects` is `all` or contains the project, in the sequence of their names. `findOffered` gives `not_in_project` for each other one (TPL-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-1: each bad name is refused with its cause` | `src/shared/prompt-rules.test.ts` | `""`, 61 characters and `a\nb` give `empty`, `too_long` and `two_lines`. 60 characters give a `success`. |
| `TPL-3: an empty and a long template are refused` | same | Only spaces give `empty` and 20001 characters `too_long`. 20000 characters give a `success`. |
| `TPL-4: a bad field name is refused with the field` | same | `Fix {{what is bad}}` gives `bad_field`, and its message contains `{{what is bad}}`. `{{what-2_x}}` gives `["what-2_x"]`. |
| `TPL-5: each bad command is refused` | same | `""`, 4001 characters and `a\nb` give `empty`, `too_long` and `two_lines`. |
| `TPL-2: a name with different capital letters is in use` | `src/controller/prompts/items.test.ts` | `Review` and then `review` give `name_in_use`, for templates and for saved commands. A template and a command with the name `Review` give two times `success`. |
| `TPL-6: an item belongs to its projects` | same | A template with `projects: ["shop"]`: `offered` for `blog` is `[]`, and `findOffered` for `blog` gives `not_in_project`. |

**Acceptance**

```sh
bun test src/shared/prompt-rules.test.ts src/controller/prompts/items.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The limits are constants with their requirement, and one function checks all names.

### M5-S10-T02 Manage templates and commands in the controller

- Size: medium
- Depends on: M5-S10-T01
- Implements: TPL-7, TPL-9
- Secondary: TPL-2
- Read: docs/specs/interfaces/server-interface.md table 26 rows `template.put` to `command.delete` and table 28
- Files: create `src/controller/prompts/calls.ts`; change `src/controller/server-interface/state.ts`; change `src/cli/commands/run.ts`; create `src/controller/prompts/calls.test.ts`
- Gives:
  - `promptHandlers` in `src/controller/prompts/calls.ts`: `promptHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `template.put` in `src/shared/api/library.ts`: `template.put({ id?: string; name: string; body: string; projects?: "all" | string[] }): { id: string; name: string; body: string; projects: "all" | string[]; at: number }` (M4-S1-T09b)
  - `command.put` in `src/shared/api/library.ts`: `command.put({ id?: string; name: string; command: string; projects?: "all" | string[]; onStart?: boolean }): { id: string; name: string; command: string; projects: "all" | string[]; onStart: boolean; at: number }` (M4-S1-T09b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `putItem` in `src/controller/prompts/items.ts`: `putItem(store: Store, item: Omit<PromptItem, "id" | "at"> & { id?: string }, at: number, ids: IdSource): Promise<Outcome<PromptItem, "empty" | "too_long" | "two_lines" | "bad_field" | "name_in_use" | "not_found">>` (M5-S10-T01)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `fieldsOf` in `src/shared/prompt-rules.ts`: `fieldsOf(text: string): Outcome<string[], "bad_field">` (M5-S10-T01)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `findOffered` in `src/controller/prompts/items.ts`: `findOffered(store: Store, kind: "template" | "command", id: string, projectId: string): Outcome<PromptItem, "not_found" | "not_in_project">` (M5-S10-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `RUN_COMMANDS` in `src/cli/commands/run.ts`: `const RUN_COMMANDS: CommandSpec[]` (M3-S10-T15)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)

**Goal.** A person makes and deletes the items through the server, an agent cannot, and a damaged record hides no other one.

**Steps**
1. In `calls.ts`, export `promptHandlers` with `template.put`, `template.delete`, `command.put` and `command.delete`, and add it to `productHandlers` in `state.ts`. Without `projects`, a new item gets `[]`, and a change keeps the value.
2. Only a client with the token of the server reaches these handlers, thus the caller is the person. No method of an agent request leads to these functions: the lists of the agent methods and of the link stay without them (TPL-7).
3. Map each reason of `putItem` to the error code `parameter-not-valid` with its message. `not_found` becomes `not-found`.
4. In `state.ts`, add the reader of the kind `template` to `STATE_READERS`, and replace that of `savedCommand`. They omit a damaged record, which `Store.badRecords()` has and the kind `badRecord` shows (TPL-9). A template object has `body` and `fields` from `fieldsOf` (addition to the specification), and an object of a command has `command` and `onStart` in the place of `text` and `atStart`.
5. In `run.ts`, read the field `command` of the objects of the kind `savedCommand`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-7: an agent changes no template and no command` | `src/controller/prompts/calls.test.ts` | On `startAgentBench`, `dispatchAgentRequest` with each of the four methods from `lead-shop` gives 4 times `method_not_known`, and the records of the two kinds are the same as before. |
| `TPL-9: a damaged record leaves the others` | same | On `startTestServer`, of two templates and two commands, one of each has bytes that are not JSON. `state` has one object of the kind `template`, one of `savedCommand` and two of `badRecord`, and `findOffered` finds the good ones. |
| `TPL-2: the refusal has a code and a message` | same | A second `template.put` with the name `REVIEW` gives the code `parameter-not-valid` with the text `The name REVIEW is in use.` |

**Acceptance**

```sh
bun test src/controller/prompts/calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A text search for `templateKind` in `src/controller/` finds only `items.ts` and `state.ts` with their tests.

**Out of scope.** Schedules in TPL-7 and TPL-9: sprint M5-S11 uses the same function for the actor and the same read of records.

### M5-S10-T02b Manage templates and commands in the CLI

- Size: medium
- Depends on: M5-S10-T02
- Implements: none
- Secondary: TPL-9, TPL-6, CLI-47
- Read: docs/specs/interfaces/command-line.md table 4 row `template`, table 10 rows `template put` and `command put`, and requirement CLI-53
- Files: create `src/cli/commands/prompts.ts`; change `src/cli/command.ts`; create `src/cli/commands/prompts.test.ts`
- Gives:
  - `PROMPT_COMMANDS` in `src/cli/commands/prompts.ts`: `const PROMPT_COMMANDS: CommandSpec[]`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmation.add` in `src/shared/api/effects.ts`: `confirmation.add({ method: string; params: object; effect: string }): { id: string; expiresAt: number }` (M3-S2-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** A person lists, stores and deletes templates and saved commands with commands.

**Steps**
1. In `prompts.ts`, export `PROMPT_COMMANDS` and add it to `COMMANDS`. `mindhead template` prints a table with `NAME`, `FIELDS` and `PROJECTS`. Each object `badRecord` of the kind `template` gives a line with its identifier and `not readable: <cause>`.
2. `template put <name> [--project <project>]` reads the text from standard input. `command put <name> "<text>" [--project <project>] [--at-start]` takes it from the argument. The option `--project` can occur more than one time. Without it, `projects` is `all`.
3. If an item with this name exists, send its `id`, so that `put` changes it. Print `Template <name> stored.` or `Command <name> stored.`
4. `template rm <name>` and `command rm <name>` print the name, the projects and the full text, and then ask `Delete it? [y/N]` with `confirmEffect`. Without a terminal, send `confirmation.add` and end with the exit code 3.
5. Print the message of a refusal, which has the rule with its limit, and end with the exit code 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-9: mindhead template lists the good and the bad ones` | `src/cli/commands/prompts.test.ts` | On `startTestServer({ clock: "system" })`, `runCli` puts the templates `one` with `Fix {{what}}` and `two`, and the test damages the record of `two`. `template` prints `one` with `what`, and a line with `not readable`. The exit code is 0. |
| `TPL-6: the option selects the projects` | same | `command put lint "npm run lint" --project shop` gives the object `savedCommand` with `projects` equal to the identifier of `shop`, and `onStart: false`. |
| `CLI-47: a deletion shows the item first` | same | `run(["template", "rm", "one"], { terminal: true, answers: ["n"] })` of `makeCliBench` prints `Fix {{what}}`, has the exit code 1, and `calls` of the `RecordingTarget` has no `template.delete`. With `y` it has one. |

**Acceptance**

```sh
bun test src/cli/commands/prompts.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each refusal prints the rule, for example `The name has more than 60 characters.`

### M5-S10-T03 Fill the fields one time

- Size: medium
- Depends on: M5-S10-T01
- Implements: TPL-10, TPL-11, TPL-12, TPL-13, TPL-14
- Read: docs/specs/agents/prompts.md section 4.1 with table 1
- Files: create `src/shared/fill-template.ts`; create `src/shared/fill-template.test.ts`
- Gives:
  - `KnownFields` in `src/shared/fill-template.ts`: `type KnownFields = Partial<Record<"project" | "base" | "branch" | "workspace", string>>`
  - `fillTemplate` in `src/shared/fill-template.ts`: `fillTemplate(text: string, known: KnownFields, given: Record<string, string>): Outcome<string, "field_without_value" | "blank_value" | "unknown_field" | "bad_field">`
  - `openFields` in `src/shared/fill-template.ts`: `openFields(text: string, known: KnownFields): string[]`
- Uses:
  - `fieldsOf` in `src/shared/prompt-rules.ts`: `fieldsOf(text: string): Outcome<string[], "bad_field">` (M5-S10-T01)

**Goal.** One pure function fills a template, and each problem names its field.

**Steps**
1. In `fill-template.ts`, export `KnownFields` and `fillTemplate`. Its texts are `These fields have no value: <names>.`, `These fields have only white space: <names>.` and `The text has no field with these names: <names>.`, with all names of this problem and `, ` between them.
2. Find the fields with `fieldsOf`. A name in `given` that is not a field of the text gives `unknown_field` (TPL-13).
3. A value of white space only gives `blank_value` (TPL-12). A field with no value in `known` and in `given` gives `field_without_value` (TPL-11). A value in `given` for a known field wins over `known`.
4. Go through the template one time from left to right and join the parts and the values. Do not read the result again and do not use `replace` with a text as the replacement (TPL-14).
5. Export `openFields(text, known): string[]`: the fields that a person must fill.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-10: the four known fields get their values` | `src/shared/fill-template.test.ts` | `{{project}} {{base}} {{branch}} {{workspace}}` gives `shop main mh/api-1 api-1`. |
| `TPL-11: a field without a value is named` | same | `{{what}} {{why}}` without values gives `field_without_value` with `These fields have no value: what, why.` |
| `TPL-12: white space is not a value` | same | `{ what: " " }` gives `blank_value` with `These fields have only white space: what.` |
| `TPL-13: a value for an absent field is refused` | same | `{ waht: "x" }` for `Fix {{what}}` gives `unknown_field` with `The text has no field with these names: waht.` |
| `TPL-14: braces in a value stay` | same | `Fix {{what}}` with the value `{{branch}} $&` and a known `branch` gives `Fix {{branch}} $&`. |

**Acceptance**

```sh
bun test src/shared/fill-template.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function reads the template one time.

**Common mistakes.** `String.replace` treats `$&` and `$1` in the replacement as commands. Join the parts of the text.

### M5-S10-T04 Start an agent with a template

- Size: medium
- Depends on: M5-S10-T01, M5-S10-T02, M5-S10-T03
- Implements: TPL-10, TPL-15, TPL-16
- Read: docs/specs/interfaces/server-interface.md table 14 row `workspace.create` and table 28 row `template-field-empty`; docs/specs/agents/prompts.md table 1
- Files: create `src/controller/prompts/use-template.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/create-workspace.ts`; create `src/controller/prompts/use-template.test.ts`
- Gives:
  - `PromptText` in `src/controller/lifecycle/create-workspace.ts`: `type PromptText = (record: WorkspaceRecord) => string`
  - `resolveTemplate` in `src/controller/prompts/use-template.ts`: `resolveTemplate(store: Store, input: { templateId: string; projectId: string; values: Record<string, string>; known: KnownFields }): Outcome<{ fill(record: { branch: string; name: string }): string }, "template_field_empty" | "unknown_field" | "blank_value" | "not_in_project" | "not_found">`
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { id?: string; projectId: string; hostId: string; name?: string; taskPrompt: string | PromptText; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues; operation?: string }`
- Uses:
  - `findOffered` in `src/controller/prompts/items.ts`: `findOffered(store: Store, kind: "template" | "command", id: string, projectId: string): Outcome<PromptItem, "not_found" | "not_in_project">` (M5-S10-T01)
  - `fillTemplate` in `src/shared/fill-template.ts`: `fillTemplate(text: string, known: KnownFields, given: Record<string, string>): Outcome<string, "field_without_value" | "blank_value" | "unknown_field" | "bad_field">` (M5-S10-T03)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace & { secretsNotSent?: string[] }` (M3-S8-T10)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)

**Goal.** A filled template becomes the task prompt, and the controller checks it for each client.

**Steps**
1. In `use-template.ts`, export `resolveTemplate` with `findOffered` and `fillTemplate`. It checks all fields before an action. For `branch` and `workspace` without a value, it uses a stand-in value only for the check.
2. `fill` gives the full text with the branch and the name of the workspace record. It uses the template text and the values of the check, not a new read of the template.
3. In the handler of `workspace.create` in `src/controller/lifecycle/calls.ts`, call `resolveTemplate` before a record, a branch or an attempt exists (TPL-15, TPL-16). `template_field_empty` gives the status 400 and the code `template-field-empty`. Each other reason gives `parameter-not-valid`. `prompt` and `template` together also give `parameter-not-valid`.
4. In `create-workspace.ts`, export `PromptText` and let `taskPrompt` also be such a function. `makeWorkspaceRecord` calls it when the record has its name and branch, and stores only its text. A restart uses this text. The fields `id`, `base` and `operation` keep their meaning.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-15: the controller checks a request without a client` | `src/controller/prompts/use-template.test.ts` | On `startTestServer`, `workspace.create` with the template `Fix {{what}}` and `values: {}` gives the status 400, the code `template-field-empty` and a message with `what`. |
| `TPL-16: an empty field makes no workspace` | same | After the refusal, `workspaceKind` and `attemptKind` have no record, and `git for-each-ref` of the project has the same lines as before. |
| `TPL-10: a new agent gets the four correct values` | same | The template `{{project}} {{base}} {{branch}} {{workspace}}` gives a record whose task prompt has its own branch and name, for example `shop main mindhead/api-1 api-1`. |
| `TPL-10: a changed template does not change the prompt` | same | A change of the template after `workspace.create` leaves the task prompt of the record the same. |

**Acceptance**

```sh
bun test src/controller/prompts/use-template.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code of `src/controller/` calls `fillTemplate` besides `use-template.ts`.

### M5-S10-T04b Give a goal with a template

- Size: medium
- Depends on: M5-S10-T04
- Implements: TPL-15
- Secondary: TPL-10
- Read: docs/specs/interfaces/server-interface.md table 21 row `orchestrator.begin`; docs/specs/agents/prompts.md table 1
- Files: change `src/controller/supervision/orchestrator.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/controller/supervision/calls.ts`; create `src/controller/supervision/goal-template.test.ts`
- Gives:
  - `beginGoal` in `src/controller/supervision/orchestrator.ts`: `beginGoal(ctx: AgentCommandContext, projectId: string, text?: string | PromptText, hostId?: string): Promise<Outcome<{ workspaceId: string; started: boolean }>>`
  - `StartInput` in `src/controller/agent-command/workspace-operations.ts`: `type StartInput = { projectId: string; prompt: string | PromptText; workspaceId?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; skills: string[]; parentId?: string; role?: "orchestrator" | "task" }`
- Uses:
  - `resolveTemplate` in `src/controller/prompts/use-template.ts`: `resolveTemplate(store: Store, input: { templateId: string; projectId: string; values: Record<string, string>; known: KnownFields }): Outcome<{ fill(record: { branch: string; name: string }): string }, "template_field_empty" | "unknown_field" | "blank_value" | "not_in_project" | "not_found">` (M5-S10-T04)
  - `PromptText` in `src/controller/lifecycle/create-workspace.ts`: `type PromptText = (record: WorkspaceRecord) => string` (M5-S10-T04)
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { id?: string; projectId: string; hostId: string; name?: string; taskPrompt: string | PromptText; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues; operation?: string }` (M5-S10-T04)
  - `goalKind` in `src/shared/records/tasks.ts`: `const goalKind: RecordKind<GoalRecord>` (M0-S3-T06)
  - `orchestrator.begin` in `src/shared/api/tasks.ts`: `orchestrator.begin({ projectId: string; goal?: string; template?: { id: string; values: Record<string, string> }; crew?: Crew; hostId?: string; force?: string }): { workspace: Workspace; delivery?: Delivery }` (M4-S1-T09)
  - `orchestratorPrompt` in `src/controller/supervision/orchestrator.ts`: `orchestratorPrompt(goals: { id: string; record: GoalRecord }[]): string` (M5-S2-T01)
  - `supervisionHandlers` in `src/controller/supervision/calls.ts`: `supervisionHandlers(controller: Controller): Map<string, Handler>` (M5-S2-T01b)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)

**Goal.** A filled template becomes the goal of an orchestrator, and the controller checks it before an action.

**Steps**
1. In `workspace-operations.ts`, let `prompt` of `StartInput` also be a `PromptText`, and give it to `taskPrompt` of `CreateInput`.
2. In `orchestrator.ts`, let `text` of `beginGoal` also be a `PromptText`. If the project has an orchestrator, call it with the record of its workspace. The goal and the message then have the full text.
3. For a new orchestrator, store the goal with the text for a stand-in branch and name. Start with a `prompt` that is a `PromptText`: it makes the full text from the new record and then `orchestratorPrompt` with this text in the goal.
4. After the start, write the full text to the record of `goalKind`. A `failure` of the start deletes this goal, because the person sends the template again.
5. In `calls.ts`, let `orchestrator.begin` call `resolveTemplate` for `template` before `beginGoal`. `template_field_empty` gives the code `template-field-empty`, and each other reason `parameter-not-valid`. `goal` and `template` together give `parameter-not-valid`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-15: a goal with an empty field starts nothing` | `src/controller/supervision/goal-template.test.ts` | On `serveBench`, `call("orchestrator.begin", ...)` with the template `Fix {{what}}` and `values: {}` gives the status 400, the code `template-field-empty` and a message with `what`. `goalKind` has no new record. |
| `TPL-10: a goal gets the values of its orchestrator` | same | The template `{{project}} {{branch}} {{workspace}}` for `shop` gives a goal whose text has the branch and the name `lead-shop`. The same for a project without an orchestrator gives `operations.calls` with a `prompt` that is a function, and its result for a record has the branch of this record. |

**Acceptance**

```sh
bun test src/controller/supervision/goal-template.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `resolveTemplate` is the only function that fills a template in the controller.

**Out of scope.** The commands (M5-S10-T04c).

### M5-S10-T04c Send and start with a template in the CLI

- Size: medium
- Depends on: M5-S10-T03, M5-S10-T04, M5-S10-T04b
- Implements: CLI-22, TPL-11
- Secondary: TPL-10, TPL-13
- Read: docs/specs/interfaces/command-line.md table 3 row `new --template` and table 4 row `send`
- Files: create `src/cli/commands/template-options.ts`; change `src/cli/commands/messages.ts`; change `src/cli/commands/workspaces.ts`; create `src/cli/commands/template-options.test.ts`; change `tests/e2e/delivery.test.ts`
- Gives:
  - `readTemplateOptions` in `src/cli/commands/template-options.ts`: `readTemplateOptions(input: { template?: string; set: string[] }, templates: { id: string; name: string; body: string }[]): Outcome<{ id: string; body: string; values: Record<string, string> } | undefined, "usage" | "no_template">`
- Uses:
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T01b)
  - `fillTemplate` in `src/shared/fill-template.ts`: `fillTemplate(text: string, known: KnownFields, given: Record<string, string>): Outcome<string, "field_without_value" | "blank_value" | "unknown_field" | "bad_field">` (M5-S10-T03)
  - `openFields` in `src/shared/fill-template.ts`: `openFields(text: string, known: KnownFields): string[]` (M5-S10-T03)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace & { secretsNotSent?: string[] }` (M3-S8-T10)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** `mindhead new` and `mindhead send` fill a template with `--set`, and send nothing if a field is empty.

**Steps**
1. In `template-options.ts`, export `readTemplateOptions`. Split each `--set` at its first `=`. A `--set` without `=`, a second one for the same field, and `--set` without `--template` give `usage`. Compare the name of the template without regard to capital letters.
2. In `messages.ts`, add `--template` and `--set` to `send` and `say`. A text and a template together give `usage`. All four known fields come from the workspace object and its project.
3. Fill the text with `fillTemplate` in the CLI process and send it with `agent.say` as a normal text. A failure prints its message, sends nothing and ends with the exit code 1.
4. In `workspaces.ts`, add the two options to `new`. Check `openFields` with `project`, `base`, `branch` and `workspace` as known, and then send `template: { id, values }` with `workspace.create`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-11: an empty field sends nothing` | `src/cli/commands/template-options.test.ts` | `run(["send", "api-1", "--template", "fix"])` of `makeCliBench` with a `RecordingTarget` whose `state` has the template `Fix {{what}}`: the exit code is 1, standard error contains `what`, and `calls` has no `agent.say`. |
| `TPL-13: a wrong field name sends nothing` | same | `--set waht=x` has the exit code 1, and standard error contains `waht`. |
| `CLI-22: new and send get the text of the template` | `tests/e2e/delivery.test.ts` | The template `read {{file}} in {{branch}}`: `template` prints `file`. `new --template read --set file=a.txt` and then `send --template read --set file=a.txt` give two prompts in the conversation record of the scripted harness that contain `read a.txt in ` and the branch of the workspace. |
| `TPL-10: a value keeps each sign after the first one` | `src/cli/commands/template-options.test.ts` | `--set what=a=b` gives `{ what: "a=b" }`. |

**Acceptance**

```sh
bun test src/cli/commands/template-options.test.ts
bun test tests/e2e/delivery.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `send` has no second way to fill a text.

### M5-S10-T05 Add the supplied templates one time

- Size: small
- Depends on: M5-S10-T02b
- Implements: TPL-8
- Read: docs/specs/interfaces/data-model.md table 6 row "Setting"
- Files: create `src/controller/prompts/supplied-templates.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/prompts/supplied-templates.test.ts`
- Gives:
  - `SUPPLIED_TEMPLATES` in `src/controller/prompts/supplied-templates.ts`: `const SUPPLIED_TEMPLATES: { key: string; name: string; text: string }[]`
  - `addSuppliedTemplates` in `src/controller/prompts/supplied-templates.ts`: `addSuppliedTemplates(store: Store, templates: typeof SUPPLIED_TEMPLATES, at: number, ids: IdSource): Promise<Outcome<{ added: string[] }>>`
- Uses:
  - `settingKind` in `src/shared/records/texts.ts`: `const settingKind: RecordKind<{ name: string; value: unknown }>` (M0-S3-T07c)

**Goal.** A new installation has three useful templates, and a deleted one never comes back.

**Steps**
1. In `supplied-templates.ts`, export `SUPPLIED_TEMPLATES` with three entries: `write-tests` with the name `Write tests` and the field `what`, `review-change` with `Review a change` and the field `branch`, and `fix-fault` with `Fix a fault` and the field `fault`. Each text has 5 lines or fewer.
2. Export `addSuppliedTemplates`. `settingKind` has a record with the name `supplied-templates` and the list of the keys that were added at any time.
3. Add each entry whose key is not in the list, with `projects: "all"`, and write the template and the key in one transaction. Do not look for the template of an old key.
4. If the name is in use, add the key and no template. The text of the person has priority.
5. In `start-controller.ts`, call it after the store is open. A new release can add an entry with a new key. A changed text of an old key has no effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-8: a deleted supplied template stays absent` | `src/controller/prompts/supplied-templates.test.ts` | The first call adds 3. The test deletes them. A second call adds none, and a call with one more entry adds only this one. |
| `TPL-8: a name in use is not replaced` | same | A template `write tests` of the person with the text `mine`: after the call its text is `mine`, and `added` has two keys. |

**Acceptance**

```sh
bun test src/controller/prompts/supplied-templates.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The keys do not change when a name or a text changes.

### M5-S10-T06 Refuse a saved command for the agent terminal

- Size: medium
- Depends on: M5-S10-T02b
- Implements: TPL-20
- Read: docs/specs/agents/prompts.md section 4.2; docs/specs/interfaces/link-messages.md row `term.type`
- Files: change `src/shared/link/catalog.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/terminal-input.test.ts`
- Gives:
  - `term.type` in `src/shared/link/catalog.ts`: `term.type({ terminal: string; generation: number; text: string; submit: boolean; savedCommand?: boolean }): InputResult // a method of the link`
- Uses:
  - `typeInput` in `src/supervisor/terminal-input.ts`: `typeInput(terminal: InputTarget, text: string, submit: boolean): Promise<InputResult>` (M2-S6-T07)
  - `SessionGuard` in `src/supervisor/session-guard.ts`: `class SessionGuard { attach(terminal: string, generation: number, channel: number): Outcome<true, SessionRefusal>; detach(terminal: string, generation: number): Outcome<true, SessionRefusal>; check(terminal: string, generation: number): Outcome<true, SessionRefusal> }` (M2-S6-T06)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)

**Goal.** The supervisor itself refuses to type a saved command into the terminal of the agent.

**Steps**
1. In `catalog.ts`, add the optional field `savedCommand: boolean` to the parameters of `term.type` (addition to the specification).
2. In the handler of `term.type` in `supervisor.ts`, after the `check` of the `SessionGuard`, refuse a text with `savedCommand: true` for the terminal of the present agent run with the error response `agent_terminal: <terminal>`, before the first write of `typeInput`. The supervisor decides this from its own data and not from a value of the request.
3. Refuse `savedCommand: true` together with `submit: true` as a wrong parameter.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-20: the agent terminal refuses a typed command` | `src/supervisor/terminal-input.test.ts` | Over `makeLinkPair()`, the terminal `agent` of an agent run runs `cat`: `term.type` with `savedCommand: true` gives `agent_terminal`, and `term.read` shows no character of the text. |
| `TPL-20: a shell accepts a typed command` | same | The same request for the terminal `shell-1` gives `written: "all"` and `submitted: false`, and `term.read` shows the text. |

**Acceptance**

```sh
bun test src/supervisor/terminal-input.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The refusal is in the supervisor, not only in the controller.

**Out of scope.** `mindhead run` with an output (M5-S10-T07).

### M5-S10-T06b Run a saved command in a shell

- Size: medium
- Depends on: M5-S10-T01, M5-S10-T02, M5-S10-T06
- Implements: TPL-18, TPL-19
- Read: docs/specs/agents/prompts.md section 4.2; docs/specs/interfaces/link-messages.md rows `term.open` and `term.type`; docs/specs/interfaces/server-interface.md table 16 row `command.run`
- Files: create `src/controller/prompts/run-command.ts`; change `src/controller/projects/saved-commands.ts`; change `src/controller/transport/terminal-input.ts`; change `src/testing/test-controller.ts`; create `src/controller/prompts/run-command.test.ts`; create `tests/e2e/saved-command.test.ts`
- Gives:
  - `connectRealSupervisor` in `src/testing/test-controller.ts`: `connectRealSupervisor(test: TestController, workspaceId: string): Promise<{ directory: string; requests: { method: string; params: unknown }[]; setLink(on: boolean): void; stop(): Promise<void> }>`
  - `typeIntoTerminal` in `src/controller/transport/terminal-input.ts`: `typeIntoTerminal(link: WorkspaceLink, input: { terminal: string; generation: number; text: string; submit: boolean; savedCommand?: boolean }): Promise<Outcome<InputResult, "refused">>`
  - `openCommand` in `src/controller/prompts/run-command.ts`: `openCommand(controller: Controller, input: { workspaceId: string; commandId: string; op: string; cols?: number; waitForInput?: boolean }): Promise<Outcome<{ terminal: string; generation: number }, "not_found" | "not_in_project" | "not_running">>`
  - `typeCommand` in `src/controller/prompts/run-command.ts`: `typeCommand(controller: Controller, input: { workspaceId: string; commandId: string; terminal: string; op: string }): Promise<Outcome<true, "not_found" | "not_in_project" | "not_running" | "agent_terminal" | "no_terminal" | "control_character">>`
- Uses:
  - `term.type` in `src/shared/link/catalog.ts`: `term.type({ terminal: string; generation: number; text: string; submit: boolean; savedCommand?: boolean }): InputResult // a method of the link` (M5-S10-T06)
  - `findOffered` in `src/controller/prompts/items.ts`: `findOffered(store: Store, kind: "template" | "command", id: string, projectId: string): Outcome<PromptItem, "not_found" | "not_in_project">` (M5-S10-T01)
  - `command.run` in `src/shared/api/agent-view.ts`: `command.run({ id: string; workspaceId: string; terminal?: string; wait?: boolean }): { terminal?: TerminalInfo; output?: string; omittedLines?: number; exitCode?: number }` (M3-S10-T14)
  - `typeIntoTerminal` in `src/controller/transport/terminal-input.ts`: `typeIntoTerminal(link: WorkspaceLink, input: { terminal: string; generation: number; text: string; submit: boolean }): Promise<Outcome<InputResult, "refused">>` (M2-S6-T07b)
  - `commandHandlers` in `src/controller/projects/saved-commands.ts`: `commandHandlers(controller: Controller): Map<string, Handler>` (M3-S10-T15)
  - `workspaceSecrets` in `src/controller/projects/select-secrets.ts`: `workspaceSecrets(controller: Controller, workspaceId: string, terminal: string): Promise<Outcome<Record<string, Secret>, "not_readable">>` (M3-S8-T09)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `TestController` in `src/testing/test-controller.ts`: `type TestController = { controller: Controller; home: string; seed(): Promise<{ projectId: string; workspaceId: string }>; connect(workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>; stop(): Promise<void> }` (M3-S1-T08b)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)

**Goal.** A saved command runs in its own shell with the rights of the agent, or its text waits in a shell of the person.

**Steps**
1. In `run-command.ts`, export `openCommand`. It finds the command with `findOffered` in the project of the workspace. A workspace that is not `running` gives `not_running`.
2. Send `term.open` with `requestChange`, the kind `command`, the `env` of `workspaceSecrets`, the terminal identifier `command-<8 characters of the IdSource>`, `argv: ["bash", "-lc", <the stored text>]`, `cwd: "/workspace"` and the name of the command as the title. Do not join the text with another text. The supervisor runs it with its own user, which is the user of the agent (TPL-18).
3. Export `typeCommand`. A text with a control character other than a tab gives `control_character`. Else call `typeIntoTerminal`, which gets the optional field `savedCommand`, with `submit: false`, `savedCommand: true` and the present generation of the terminal (TPL-19). A `refused` whose message starts with `agent_terminal` gives this reason.
4. In `saved-commands.ts`, let the handler of `command.run` call `typeCommand` with `terminal`, and `openCommand` without `terminal` and `wait`. The answer has the `TerminalInfo`. The branch for `wait` stays until M5-S10-T07.
5. In `test-controller.ts`, export `connectRealSupervisor`. It starts `startSupervisor` with `Terminals` in the process of the test and in a temporary directory, and connects the link of the workspace to its `control.sock`. A `term.open` with the directory `/workspace` uses `directory`. `requests` has each request. `setLink(false)` breaks the link, and it stays broken until `setLink(true)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-19: typed text does not start` | `src/controller/prompts/run-command.test.ts` | With `connectRealSupervisor`, `typeCommand` of `touch made` into a real `bash`: `term.read` contains `touch made`, and the file `made` is absent after 500 ms. |
| `TPL-18: the stored text reaches bash as one argument` | same | The command `echo "a b"; pwd` gives a `term.open` in `requests` whose `argv` has 3 items, and its third item has the same bytes as the record. |
| `TPL-18: the directory and the user are those of the agent` | `tests/e2e/saved-command.test.ts` | The command `pwd; id -u` gives a terminal with the lines `/workspace` and `59000`. |

**Acceptance**

```sh
bun test src/controller/prompts/run-command.test.ts
bun test tests/e2e/saved-command.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of a saved command goes to a shell on the controller machine.

**Out of scope.** `command.run` with `wait` (M5-S10-T07).

### M5-S10-T07 Read the output and the exit code

- Size: medium
- Depends on: M5-S10-T02, M5-S10-T06b
- Implements: TPL-22, TPL-60
- Read: docs/specs/interfaces/server-interface.md table 16 row `command.run`; docs/specs/interfaces/link-messages.md requirement LNK-25
- Files: create `src/shared/last-lines.ts`; change `src/controller/prompts/run-command.ts`; change `src/controller/projects/saved-commands.ts`; create `src/shared/last-lines.test.ts`; change `src/controller/prompts/run-command.test.ts`
- Gives:
  - `LastLines` in `src/shared/last-lines.ts`: `class LastLines { constructor(max: number); add(chunk: Uint8Array): void; result(): { text: string; omittedLines: number } }`
  - `RUN_OUTPUT_LINES` in `src/shared/last-lines.ts`: `const RUN_OUTPUT_LINES = 10000 // TPL-60`
  - `runAndWait` in `src/controller/prompts/run-command.ts`: `runAndWait(controller: Controller, input: { workspaceId: string; commandId: string; op: string }): Promise<Outcome<{ output: string; omittedLines?: number; exitCode: number }, "not_found" | "not_in_project" | "not_running">>`
- Uses:
  - `connectRealSupervisor` in `src/testing/test-controller.ts`: `connectRealSupervisor(test: TestController, workspaceId: string): Promise<{ directory: string; requests: { method: string; params: unknown }[]; setLink(on: boolean): void; stop(): Promise<void> }>` (M5-S10-T06b)
  - `openCommand` in `src/controller/prompts/run-command.ts`: `openCommand(controller: Controller, input: { workspaceId: string; commandId: string; op: string; cols?: number; waitForInput?: boolean }): Promise<Outcome<{ terminal: string; generation: number }, "not_found" | "not_in_project" | "not_running">>` (M5-S10-T06b)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<OpenTerminal, string>>; onData(frame: Frame): void }` (M3-S2-T13)
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onTerminalEnded(exitCode?: number): void; onLinkClosed(): void }` (M3-S2-T13)
  - `OpenTerminal` in `src/controller/transport/terminal-clients.ts`: `interface OpenTerminal { input(bytes: Uint8Array): Outcome<true, "too_large" | "not_open">; resize(cols: number, rows: number): Promise<Outcome<true, string>>; detach(): Promise<void> }` (M3-S2-T13)
  - `commandHandlers` in `src/controller/projects/saved-commands.ts`: `commandHandlers(controller: Controller): Map<string, Handler>` (M3-S10-T15)

**Goal.** The controller gives the last lines of the output of a saved command and its exit code.

**Steps**
1. In `last-lines.ts`, export `LastLines`. It keeps the last lines only and counts all of them. A line longer than 65536 bytes counts as more than one line. A last line without a line feed counts. A character that two chunks divide stays complete.
2. In `run-command.ts`, export `runAndWait`. It calls `openCommand` with 1000 columns and `waitForInput: true` and subscribes with `TerminalClients.attach`, with the `id` and the `generation` of the terminal that `openCommand` gives. Each output of the command goes to `LastLines` with `RUN_OUTPUT_LINES`.
3. To lose no output before the subscription, `waitForInput` changes the `argv` of `openCommand` to `["sh", "-c", 'stty -echo; printf ready; read -r _; stty echo; exec "$@"', "sh", "bash", "-lc", <text>]`. After `attach`, wait for `ready` in the screen or the output, drop everything up to its end, and send one line feed as terminal input.
4. `onTerminalEnded` of the `TerminalClient` gives the end and the exit code. Without a code, read it with `term.state`. Then close the terminal with `term.close`.
5. Remove only the carriage return before a line feed, which a terminal adds. After a second call of `onScreen`, which means lost output, omit `omittedLines` from the answer: the number is not known.
6. In `saved-commands.ts`, connect `wait: true` to `runAndWait` in the place of the earlier branch. The call has no time limit of its own. It stays open as long as the link operates. Remove the test of the lost link in the test file of these handlers: M5-S10-T08 tests it with a real supervisor.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-22 TPL-60: 10005 lines give the last 10000` | `src/shared/last-lines.test.ts` | The lines `1` to `10005` give a text that starts with `6` and `omittedLines: 5`. `10005` without a line feed at its end gives the same. |
| `TPL-22: a character on the border of two chunks stays` | same | `é` in two chunks of one byte gives the text `é`. |
| `TPL-60: the output and the code come from the command` | `src/controller/prompts/run-command.test.ts` | With `connectRealSupervisor`, `echo first; exit 7` gives `output: "first\n"`, `omittedLines: 0` and `exitCode: 7`. In 20 repeats, `first` is always there. |

**Acceptance**

```sh
bun test src/shared/last-lines.test.ts src/controller/prompts/run-command.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller never keeps more than 10000 lines of one command in memory.

**Common mistakes.** `term.read` gives at most 2000 lines. Do not use it for this output.

### M5-S10-T07b End mindhead run with the code of the command

- Size: medium
- Depends on: M5-S10-T07
- Implements: TPL-21
- Secondary: TPL-22, CLI-52
- Read: docs/specs/interfaces/command-line.md table 5 row `run`, table 11 and the text after it
- Files: change `src/cli/commands/run.ts`; create `src/cli/commands/run.test.ts`
- Gives: none
- Uses:
  - `command.run` in `src/shared/api/agent-view.ts`: `command.run({ id: string; workspaceId: string; terminal?: string; wait?: boolean }): { terminal?: TerminalInfo; output?: string; omittedLines?: number; exitCode?: number }` (M3-S10-T14)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `RUN_COMMANDS` in `src/cli/commands/run.ts`: `const RUN_COMMANDS: CommandSpec[]` (M3-S10-T15)

**Goal.** `mindhead run <workspace> <name>` prints the output and ends with the code of the command.

**Steps**
1. In `run.ts`, let `run <workspace>` print a table of the commands of the project with `NAME`, `COMMAND` and `START`, and start none.
2. With a name and a terminal on standard output, call `command.run` without `wait`, connect to its terminal as `mindhead attach` does, and end with the exit code of the shell.
3. With a name and without a terminal, call `command.run` with `wait: true`. Print `output` to standard output with no other text.
4. If `omittedLines` is above 0, print `<n> lines omitted` to standard error. If it is absent, print `The number of omitted lines is not known.`
5. End with `exitCode`. If Mindhead cannot start the command, print the cause on standard error with `mindhead: ` before it, and use the code of table 11.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-21 CLI-52: the exit code is the one of the command` | `src/cli/commands/run.test.ts` | `run(["run", "api-1", "seven"])` of `makeCliBench` with a `RecordingTarget` that answers `command.run` with `exitCode: 7` has the exit code 7 and an empty standard error. |
| `TPL-22: mindhead run tells the omitted lines` | same | An answer with 10000 lines and `omittedLines: 5` prints the lines from `6` to `10005` on standard output and `5 lines omitted` on standard error. |
| `CLI-52: a failure of Mindhead is on standard error` | same | An unknown name has the exit code 1, an empty standard output, and standard error starts with `mindhead: `. |

**Acceptance**

```sh
bun test src/cli/commands/run.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Standard output has only bytes of the command.

### M5-S10-T08 Tell a lost result as not known

- Size: medium
- Depends on: M5-S10-T06b, M5-S10-T07, M5-S10-T07b
- Implements: TPL-23, TPL-24
- Read: docs/specs/interfaces/command-line.md table 11
- Files: change `src/controller/prompts/run-command.ts`; change `src/cli/commands/run.ts`; change `src/controller/prompts/run-command.test.ts`; change `src/cli/commands/run.test.ts`
- Gives: none
- Uses:
  - `connectRealSupervisor` in `src/testing/test-controller.ts`: `connectRealSupervisor(test: TestController, workspaceId: string): Promise<{ directory: string; requests: { method: string; params: unknown }[]; setLink(on: boolean): void; stop(): Promise<void> }>` (M5-S10-T06b)
  - `runAndWait` in `src/controller/prompts/run-command.ts`: `runAndWait(controller: Controller, input: { workspaceId: string; commandId: string; op: string }): Promise<Outcome<{ output: string; omittedLines?: number; exitCode: number }, "not_found" | "not_in_project" | "not_running">>` (M5-S10-T07)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `withRepeats` in `src/cli/repeat.ts`: `withRepeats(client: ApiClient, clock: Clock, ids: IdSource): ApiClient` (M3-S2-T15)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** A broken link gives "not known", and no component runs the command again.

**Steps**
1. In `runAndWait`, store the operation with the terminal identifier and the state `open` through `runOperation` before `term.open`. The first line feed goes out only one time.
2. If the link closes during the run, wait `RUN_LINK_WAIT_MS = 60000` of the `Clock` for it (addition to the specification: Prompts gives no time). If it comes back and `term.state` knows the terminal, read its exit code. `omittedLines` is then absent.
3. If the link does not come back, or the supervisor does not know the terminal, give `unknown("connection_lost")`. Do not send `term.open` again for this operation.
4. A repeat of the call with the same operation identifier gives the stored result or waits for the same run. It starts nothing.
5. In `run.ts`, print for `unknown` on standard error `The result of <name> is not known. Look at the workspace before you run it again.` and end with the code 2. If the connection of the CLI to the server breaks, `withRepeats` repeats the call with the same identifier one time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-23: a broken link gives not known` | `src/controller/prompts/run-command.test.ts` | With `connectRealSupervisor`, call `setLink(false)` during `sleep 60` and then `TestClock.advance(60000)`. The result is `unknown` with `connection_lost`. |
| `TPL-24: the command runs one time` | same | A command adds a line to a file, and `setLink(false)` comes before the answer. After `setLink(true)` and a second `runAndWait` with the same `op`, the file has 1 line. |
| `TPL-23: a link that comes back gives the exit code` | same | `setLink(true)` comes 30 seconds of the `TestClock` after `setLink(false)`. The result has `exitCode: 7`. |
| `TPL-23: mindhead run tells that the result is not known` | `src/cli/commands/run.test.ts` | `makeCliBench` with a `RecordingTarget` that answers `command.run` with `unknown`: the exit code is 2, and standard error contains `The result of lint is not known.` |

**Acceptance**

```sh
bun test src/controller/prompts/run-command.test.ts src/cli/commands/run.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is no loop that sends `term.open` for a saved command.

### M5-S10-T09 Run commands at each start

- Size: medium
- Depends on: M5-S10-T01, M5-S10-T06b
- Implements: TPL-25
- Secondary: TPL-26
- Read: docs/specs/agents/prompts.md section 4.2 last paragraphs
- Files: create `src/controller/prompts/start-commands.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/prompts/run-command.ts`; change `src/shared/records/projects.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/prompts/start-commands.test.ts`; change `tests/e2e/saved-command.test.ts`
- Gives:
  - `StartFailure` in `src/shared/records/projects.ts`: `type StartFailure = { commandId: string; name: string; exitCode?: number; cause?: string; output: string; at: number }`
  - `runStartCommands` in `src/controller/prompts/start-commands.ts`: `runStartCommands(controller: Controller, workspaceId: string, supervisorInstance: string): Promise<void>`
- Uses:
  - `connectRealSupervisor` in `src/testing/test-controller.ts`: `connectRealSupervisor(test: TestController, workspaceId: string): Promise<{ directory: string; requests: { method: string; params: unknown }[]; setLink(on: boolean): void; stop(): Promise<void> }>` (M5-S10-T06b)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `offered` in `src/controller/prompts/items.ts`: `offered(store: Store, kind: "template" | "command", projectId: string): PromptItem[]` (M5-S10-T01)
  - `openCommand` in `src/controller/prompts/run-command.ts`: `openCommand(controller: Controller, input: { workspaceId: string; commandId: string; op: string; cols?: number; waitForInput?: boolean }): Promise<Outcome<{ terminal: string; generation: number }, "not_found" | "not_in_project" | "not_running">>` (M5-S10-T06b)
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>` (M0-S4-T09)
  - `agentStepOf` in `src/controller/harnesses/start-agent.ts`: `agentStepOf(controller: Controller): AgentStep` (M3-S3-T03)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A command with the mark for the start runs one time at each start of a workspace, and its failure does not stop the agent.

**Steps**
1. In `projects.ts` of the records, add `StartFailure` and the optional list `startFailures` to `WorkspaceRecord` (addition to the specification).
2. In `start-commands.ts`, export `runStartCommands`. It takes each command of `offered` with `onStart: true` and opens each one in its own shell with `openCommand`. In `run-command.ts`, give its input the optional field `atStart`, which permits the state `starting`.
3. The operation identifier is the first 32 hexadecimal digits of the SHA-256 of `start-command:<workspace>:<command>:<supervisor instance>`, and `runOperation` keeps the result. A restart of the controller thus starts nothing a second time, and a new start of the workspace starts it again (TPL-25).
4. In `start-agent.ts`, let the step of `agentStepOf` first call it with `runBackgroundTask` and the `instance` of the `hello` of the link. The step comes after the setup command. Do not wait for its end.
5. Watch the event `terminals` with `onStateEvent` for the end of each shell. For an exit code that is not 0, read the last 200 lines with `term.read` and store a `StartFailure`. An `unknown` stores the `cause` and no exit code.
6. A later start of the same command with the code 0 removes its entry. In `state.ts`, add `startFailures` to the workspace object, so that the clients can show it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-25: each start runs the command one time` | `src/controller/prompts/start-commands.test.ts` | With `startTestController` and `connectRealSupervisor`, two values of `supervisorInstance` give 2 requests `term.open` in `requests`. A second call with the same value gives no further one. |
| `TPL-26: a failed command shows its values and the agent works` | same | `echo bad; exit 1` with the name `prepare` gives a workspace object with `startFailures` of one item: `prepare`, 1 and an output that contains `bad`. `runStartCommands` returns before the end of a command `sleep 5`. |
| `TPL-26: a later success removes the failure` | same | The same command with the code 0 at the next start gives `startFailures: []`. |
| `TPL-25: two starts of a workspace give two lines` | `tests/e2e/saved-command.test.ts` | The command `echo x >> ~/starts` with `--at-start`: after a start and a restart, `wc -l < ~/starts` gives 2. |

**Acceptance**

```sh
bun test src/controller/prompts/start-commands.test.ts
bun test tests/e2e/saved-command.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The start of the agent does not read a result of a start command.

### M5-S10-T10 Fill a template in the window

- Size: medium
- Depends on: M5-S10-T03, M5-S10-T04
- Implements: TPL-17
- Secondary: TPL-11, TPL-13, TPL-6
- Read: docs/specs/agents/prompts.md sections 4.1 and 4.2
- Files: create `src/window/prompts/template-picker.tsx`; change `src/window/chat/composer.tsx`; change `src/window/navigation/new-agent-page.tsx`; create `src/window/prompts/template-picker.test.tsx`
- Gives:
  - `TemplatePicker` in `src/window/prompts/template-picker.tsx`: `TemplatePicker(props: { projectId: string; known: KnownFields; later: string[]; onText(text: string): void }): ReactNode`
- Uses:
  - `openFields` in `src/shared/fill-template.ts`: `openFields(text: string, known: KnownFields): string[]` (M5-S10-T03)
  - `fillTemplate` in `src/shared/fill-template.ts`: `fillTemplate(text: string, known: KnownFields, given: Record<string, string>): Outcome<string, "field_without_value" | "blank_value" | "unknown_field" | "bad_field">` (M5-S10-T03)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement` (M4-S3-T13)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace & { secretsNotSent?: string[] }` (M3-S8-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The window fills a template and shows the full text in the box before the person sends it.

**Steps**
1. In `template-picker.tsx`, export `TemplatePicker`. A `<select>` with the name `Template` has the templates whose `projects` is `all` or has this project. It shows one input for each name of `openFields`.
2. The button `Put into the message` calls `fillTemplate`. A `success` gives the full text to `onText`. A failure shows its message at the inputs, and `onText` has no call.
3. The names in `later` are known, but not yet: for a new agent, `branch` and `workspace`. The full text has `{{branch}}` for them, with the note `Mindhead fills the branch and the name of the workspace at the start.`
4. In `composer.tsx`, put the text into the `DraftField` of the message. It does not send the text (TPL-17).
5. In `new-agent-page.tsx`, put the text into the field for the task prompt. If the person does not change it, "Start" sends `template: { id, values }`. If the person changed it and it still has `{{branch}}` or `{{workspace}}`, "Start" shows the name of the field and sends nothing (TPL-11).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-17: the full text is in the box before the send` | `src/window/prompts/template-picker.test.tsx` | With `renderInPage`, `Fix {{what}}` with the value `the door` and a click on `Put into the message`: the message box has `Fix the door`, and the `StandInServer` has no request. |
| `TPL-11: an empty field sends nothing` | same | An empty input `what` shows a message with `what`, and `onText` has no call. |
| `TPL-13: a value for a removed field is refused` | same | The person fills `what`, then the template object changes to `Fix it`. The click shows a message with `what`, and `onText` has no call. |
| `TPL-6: only the items of the project are there` | same | Two templates with one project each: the `<select>` for `shop` has 1 option of a template. |
| `TPL-17: a new agent gets the template with its values` | same | On `NewAgentPage`, the click on "Start" sends `workspace.create` with `template.values` equal to `{ "what": "the door" }` and without `prompt`. |

**Acceptance**

```sh
bun test src/window/prompts/template-picker.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window uses `fillTemplate` and has no second form of it.

### M5-S10-T10b Use saved commands in the window

- Size: medium
- Depends on: M5-S10-T07, M5-S10-T09
- Implements: TPL-26
- Secondary: TPL-6, TPL-19
- Read: docs/specs/agents/prompts.md section 4.2
- Files: create `src/window/prompts/command-menu.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/prompts/command-menu.test.tsx`
- Gives:
  - `CommandMenu` in `src/window/prompts/command-menu.tsx`: `CommandMenu(props: { workspace: Workspace; terminal?: { id: string; kind: string } }): ReactNode`
  - `StartFailures` in `src/window/prompts/command-menu.tsx`: `StartFailures(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `command.run` in `src/shared/api/agent-view.ts`: `command.run({ id: string; workspaceId: string; terminal?: string; wait?: boolean }): { terminal?: TerminalInfo; output?: string; omittedLines?: number; exitCode?: number }` (M3-S10-T14)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person runs or types a saved command from the page of an agent, and sees each failed start command.

**Steps**
1. In `command-menu.tsx`, export `CommandMenu`. It lists the saved commands of the project of the workspace with their full text.
2. `Run in a new shell` sends `command.run` with the command and the workspace, and then opens the new terminal in the view of the terminals.
3. `Type into this shell` sends `command.run` with `terminal`. This action is absent if the open terminal has the kind `agent`, or if no terminal is open.
4. Export `StartFailures`: for each item of `startFailures`, the name, `exit code <n>` or the cause, and the output in a `<pre>`, as characters.
5. In `agent-page.tsx`, show `CommandMenu` in the actions of the agent and `StartFailures` above the views.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-6: only the commands of the project are there` | `src/window/prompts/command-menu.test.tsx` | With `renderInPage`, two commands with one project each: the menu of an agent of `shop` has one command. |
| `TPL-19: the typed text goes without a submission` | same | For a shell `shell-1`, a click on `Type into this shell` gives one request `command.run` with `terminal: "shell-1"`. For the kind `agent`, the action is absent. |
| `TPL-26: a failed start command shows three values` | same | A failure of `prepare` with the code 1 and the output `<b>bad</b>`: the page contains `prepare`, `exit code 1` and the characters `<b>bad</b>`, and it has no element `b`. |

**Acceptance**

```sh
bun test src/window/prompts/command-menu.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window has no own rule for the terminal of the agent besides the absent action: the supervisor refuses it.

### M5-S10-T10c Manage templates and commands in the settings

- Size: medium
- Depends on: M5-S10-T01, M5-S10-T10b
- Implements: none
- Secondary: NAV-44, TPL-1
- Read: docs/specs/window/navigation.md requirement NAV-44; docs/specs/agents/prompts.md sections 4.1 and 4.2
- Files: create `src/window/prompts/prompts-settings.tsx`; change `src/window/main.tsx`; change `src/testing/window-pages.ts`; create `src/window/prompts/prompts-settings.test.tsx`
- Gives:
  - `PromptsSettings` in `src/window/prompts/prompts-settings.tsx`: `PromptsSettings(): ReactNode`
- Uses:
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `template.put` in `src/shared/api/library.ts`: `template.put({ id?: string; name: string; body: string; projects?: "all" | string[] }): { id: string; name: string; body: string; projects: "all" | string[]; at: number }` (M4-S1-T09b)
  - `command.put` in `src/shared/api/library.ts`: `command.put({ id?: string; name: string; command: string; projects?: "all" | string[]; onStart?: boolean }): { id: string; name: string; command: string; projects: "all" | string[]; onStart: boolean; at: number }` (M4-S1-T09b)
  - `checkName` in `src/shared/prompt-rules.ts`: `checkName(name: string): Outcome<string, "empty" | "too_long" | "two_lines">` (M5-S10-T01)
  - `checkTemplate` in `src/shared/prompt-rules.ts`: `checkTemplate(text: string): Outcome<string, "empty" | "too_long" | "bad_field">` (M5-S10-T01)
  - `checkCommand` in `src/shared/prompt-rules.ts`: `checkCommand(text: string): Outcome<string, "empty" | "too_long" | "two_lines">` (M5-S10-T01)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects` (M4-S11-T01)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(props: { part: string }): ReactElement` (M4-S3-T11)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The settings have one part for the templates and the saved commands.

**Steps**
1. In `prompts-settings.tsx`, export `PromptsSettings`, call `registerSettingsPart("templates", PromptsSettings)` in this file, and import the file in `src/window/main.tsx`. It has two lists: `Templates` and `Saved commands`. Each object `badRecord` of these two kinds has a line with its identifier and its cause.
2. The form of a template has the name, the projects and the text, and sends `template.put`. The one of a command has the name, the projects, one line for the command and `Run at each start of a workspace`, and sends `command.put`.
3. Show the message of a failed check of `checkName`, `checkTemplate` or `checkCommand` at the field, and send nothing.
4. `Delete` opens a `Dialog` with the name and the full text. Its button `Delete <name>` sends `template.delete` or `command.delete`.
5. In `window-pages.ts`, add the page `#/settings/templates` with one template, one command and one bad record in the result of `fullState()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: the part for templates and commands has one place` | `src/window/prompts/prompts-settings.test.tsx` | `SettingsPage` with the part `templates` shows the headings `Templates` and `Saved commands`, and not `This part comes in a later version.` |
| `TPL-1: a long name is refused at its field` | same | A name with 61 characters shows a message that contains `60`, and the `StandInServer` has no request. |
| `NAV-44: a deletion shows the text first` | same | A click on `Delete` shows the full text of the template. After `Delete fix`, there is one request `template.delete`. |

**Acceptance**

```sh
bun test src/window/prompts/prompts-settings.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page has an entry in `windowPages`.

### M5-S10-T11 Show the saved commands on a real workspace

- Size: small
- Depends on: M5-S10-T02b, M5-S10-T07b, M5-S10-T08
- Implements: none
- Secondary: CLI-26, CLI-52
- Read: docs/specs/interfaces/command-line.md requirements CLI-26 and CLI-52 with their verifications
- Files: create `tests/e2e/helpers/saved-commands.ts`; change `tests/e2e/cli-run.test.ts`
- Gives: none
- Uses: none

**Goal.** The commands `command put` and `run` operate together against a real container.

**Steps**
1. In `tests/e2e/helpers/saved-commands.ts`, write the function that stores two commands with `mindhead command put`: `where` with `pwd; id -u`, and `seven` with `exit 7`.
2. In `tests/e2e/cli-run.test.ts`, replace the direct write of the two records to the store by this function.
3. Add a test that a command of a different project is not in the list and does not run.
4. Add a test for the exit code 7 with standard output that is not a terminal.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-26: the two commands come from command put` | `tests/e2e/cli-run.test.ts` | `run <workspace>` prints `where` and `seven`, and the number of terminals stays the same. `run <workspace> where` prints `/workspace` and `59000`, and only this command ran. |
| `CLI-26: a command of a different project does not run` | same | `command put other "id" --project <second project>`: the list does not have `other`, and `run <workspace> other` has the exit code 1. |
| `CLI-52: run ends with the code of the saved command` | same | `run <workspace> seven` has the exit code 7. |

**Acceptance**

```sh
bun test tests/e2e/cli-run.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test of this file writes a saved command directly to the store.

### M5-S10-T12 Demonstrate templates and commands

- Size: small
- Depends on: M5-S10-T04c, M5-S10-T05, M5-S10-T07b, M5-S10-T08, M5-S10-T09, M5-S10-T10c, M5-S10-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m5-s10.ts`; create `scripts/dev/demo-m5-s10.test.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** One script shows the items, a refusal, and the results of saved commands with the `mindhead` command.

**Steps**
1. The script starts a controller with `startController` and `serveController` in its own process, on a temporary `MINDHEAD_HOME`, with a project from `makeGitRepository` and the scripted harness. Each action uses `runCli`.
2. Step 1 puts a template with the four known fields and `what`, and prints the list. Step 2 starts an agent without a value for `what`, and prints the refusal and the empty list of workspaces.
3. Step 3 starts it with `--set 'what={{branch}}'` and prints the task prompt that the agent got.
4. Step 4 puts the commands `lines` with `seq 10005` and `seven` with `exit 7`, runs the two, and prints the notice and the code 7.
5. Step 5 puts a command with `--at-start`, restarts the workspace, and prints its file.
6. The script removes its workspace and its directory, prints `STEP <n> OK: <text>` for each step and ends with `M5-S10 DEMO PASSED`. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the script names its five steps` | `scripts/dev/demo-m5-s10.test.ts` | The source text contains `STEP 1` to `STEP 5` and `M5-S10 DEMO PASSED`. |

**Acceptance**

```sh
bun test scripts/dev/demo-m5-s10.test.ts
bun scripts/dev/demo-m5-s10.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M5-S10 DEMO PASSED`; exit code 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists nothing of the demonstration.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| TPL-7 | A request of an agent to change a schedule is refused. | M5-S11 |
| TPL-9 | A schedule record that is not readable leaves the other schedules in use. | M5-S11 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S10
```

Expected: each command exits with 0; `0 fail`; `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s10.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows the field `what` and no workspace, step 3 shows the braces of the value, step 4 shows `5 lines omitted` and the code 7. The last line is `M5-S10 DEMO PASSED`.
