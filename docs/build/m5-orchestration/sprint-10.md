# M5-S10 Templates and saved commands

Milestone: M5 orchestration
Sprint: M5-S10
Depends on: M5-S9
Requirements: TPL 1-26, 60; CLI 22
Specifications: docs/specs/agents/prompts.md, docs/specs/interfaces/command-line.md
Tasks: 11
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

- D1: A person makes, changes and deletes templates and saved commands (M5-S10-T01, M5-S10-T02, M5-S10-T05).
- D2: The fields of TPL-10 to TPL-17 are filled as data, never as commands (M5-S10-T03, M5-S10-T04, M5-S10-T10).
- D3: The use of a saved command obeys TPL-18 to TPL-26 and TPL-60 (M5-S10-T06, M5-S10-T07, M5-S10-T08, M5-S10-T09, M5-S10-T10).

## Tasks

### M5-S10-T01 Check and store templates and commands

- Size: medium
- Depends on: none
- Implements: TPL-1, TPL-2, TPL-3, TPL-4, TPL-5, TPL-6
- Read: docs/specs/agents/prompts.md sections 4.1 and 4.2; docs/specs/interfaces/data-model.md table 6 rows "Template" and "Saved command"
- Files: create `src/shared/prompt-rules.ts`; create `src/shared/prompt-rules.test.ts`; create `src/controller/prompts/items.ts`; create `src/controller/prompts/items.test.ts`

**Goal.** One module checks and stores templates and saved commands, and offers each one only in its projects.

**Steps**
1. In `prompt-rules.ts`, export `checkName(name: string): Outcome<string, "empty" | "too_long" | "two_lines">` with `NAME_MAX = 60 // TPL-1`. A name of white space is empty. Schedules use the same function later.
2. Export `fieldsOf(text: string): Outcome<string[], "bad_field">`. A field is `{{name}}` with a name that matches `^[A-Za-z0-9_-]+$`. Two opening braces with a different content up to two closing braces give `bad_field` with the text of the field (TPL-4). Two opening braces without closing braces are normal text.
3. Export `checkTemplate(text)` with `TEMPLATE_MAX = 20000 // TPL-3` and `checkCommand(text)` with `COMMAND_MAX = 4000 // TPL-5`. White space only is empty. A command with a line feed or a carriage return is refused.
4. In `items.ts`, export `putTemplate`, `deleteTemplate`, `putCommand` and `deleteCommand`. Use the record kinds Template and Saved command of `src/shared/records/`.
5. Compare names without a difference between capital and small letters, with `toLocaleLowerCase("en")`. A second item of the same kind with the same name gives `failure("name_in_use")` (TPL-2). The check and the write are in one transaction.
6. Export `offered(kind: "template" | "command", projectId: string)`. It returns only the items whose `projects` is `all` or contains the project. `findOffered(kind, name, projectId)` gives `failure("not_in_project")` for each other one (TPL-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-1: each bad name is refused with its cause` | `src/shared/prompt-rules.test.ts` | An empty name, 61 characters and two lines give the three reasons. 60 characters pass. |
| `TPL-3: an empty and a long template are refused` | same | Only spaces and 20001 characters are refused. 20000 characters pass. |
| `TPL-4: a bad field name is refused with the field` | same | `Fix {{what is bad}}` gives `bad_field` with this field. `{{what-2_x}}` passes. |
| `TPL-5: each bad command is refused` | same | An empty command, 4001 characters and two lines give the three causes. |
| `TPL-2: a name with different capital letters is in use` | `src/controller/prompts/items.test.ts` | `Review` and `review` give `name_in_use`, for templates and for saved commands. One template and one command can have the same name. |
| `TPL-6: an item belongs to its projects` | same | The second project does not have the item in `offered`, and `findOffered` gives `not_in_project`. |

**Acceptance**

```sh
bun test src/shared/prompt-rules.test.ts src/controller/prompts/items.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The limits are constants with their requirement, and one function checks all names.

### M5-S10-T02 Manage templates and commands in the CLI

- Size: medium
- Depends on: M5-S10-T01
- Implements: TPL-7, TPL-9
- Read: docs/specs/interfaces/command-line.md table 4 row `template` and table 10 rows `template put` and `command put`; docs/specs/interfaces/server-interface.md table 26 rows `template` and `command`
- Files: change `src/controller/prompts/items.ts` and `src/controller/prompts/items.test.ts`; create `src/cli/commands/template.ts`; create `src/cli/commands/command.ts`; create `src/cli/commands/template.test.ts`; change the server state and the operation catalog in `src/server/`

**Goal.** A person makes and deletes the items with commands, an agent cannot, and a damaged record hides no other one.

**Steps**
1. Give each function of `items.ts` that changes a record the parameter `actor: Actor`. An agent and an orchestrator get `failure("not_a_person")` (TPL-7). No agent request leads to these functions.
2. Read each record alone. A damaged one goes to the list of bad records (`bun run trace STO-20` names the test) with its kind and identifier, and the others load (TPL-9).
3. Connect the methods `template.put`, `template.delete`, `command.put` and `command.delete`. Add the two objects of table 4 to the server state.
4. Create `mindhead template` with the list of names, fields and projects, `template put <name> [--project]` with the text from standard input, and `template rm <name>`.
5. Create `mindhead command put <name> "<text>" [--project] [--at-start]` and `command rm <name>`. A deletion shows the item and asks for a confirmation (CLI-47).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-7: an agent changes no template and no command` | `src/controller/prompts/items.test.ts` | Add, change and delete from an agent and an orchestrator give `not_a_person`, and the records stay. |
| `TPL-9: a damaged record leaves the others` | same | Damage one template and one command in the store file. The state shows the two bad records, and the others work. |
| `TPL-9: mindhead template lists the good and the bad ones` | `src/cli/commands/template.test.ts` | A real CLI process puts two templates, and after the damage of one prints the good one with its fields and the bad one as a bad record. |

**Acceptance**

```sh
bun test src/controller/prompts/items.test.ts src/cli/commands/template.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each command prints the refused rule with its limit.

**Out of scope.** Schedules in TPL-7 and TPL-9: sprint M5-S11 uses the same function for the actor and the same read of records.

### M5-S10-T03 Fill the fields one time

- Size: medium
- Depends on: M5-S10-T01
- Implements: TPL-10, TPL-11, TPL-12, TPL-13, TPL-14
- Read: docs/specs/agents/prompts.md section 4.1 with table 1
- Files: create `src/shared/fill-template.ts`; create `src/shared/fill-template.test.ts`

**Goal.** One pure function fills a template, and each problem names its field.

**Steps**
1. Export `type KnownFields = Partial<Record<"project" | "base" | "branch" | "workspace", string>>`.
2. Export `fillTemplate(text: string, known: KnownFields, given: Record<string, string>): Outcome<string, "field_without_value" | "blank_value" | "unknown_field">`. The message has the names of all fields with this problem.
3. Find the fields with `fieldsOf` of `src/shared/prompt-rules.ts`. A name in `given` that is not a field of the text gives `unknown_field` (TPL-13).
4. A value of white space only gives `blank_value` (TPL-12). A field with no value in `known` and in `given` gives `field_without_value` (TPL-11). A value in `given` for a known field wins over `known`.
5. Go through the template one time from left to right and join the parts and the values. Do not read the result again and do not use `replace` with a text as the replacement (TPL-14).
6. Export `openFields(text, known): string[]`: the fields that a person must fill.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-10: the four known fields get their values` | `src/shared/fill-template.test.ts` | A text with the four fields gives the four values. |
| `TPL-11: a field without a value is named` | same | Two empty fields give `field_without_value` with the two names and no text. |
| `TPL-12: white space is not a value` | same | A space gives `blank_value` with the name of the field. |
| `TPL-13: a value for an absent field is refused` | same | `waht=x` for a template with `what` gives `unknown_field` with `waht`. |
| `TPL-14: braces in a value stay` | same | The value `{{branch}}` for `what` is in the result with these characters. A value with `$&` stays the same. |

**Acceptance**

```sh
bun test src/shared/fill-template.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function reads the template one time.

**Common mistakes.** `String.replace` treats `$&` and `$1` in the replacement as commands. Join the parts of the text.

### M5-S10-T04 Send and start with a template

- Size: medium
- Depends on: M5-S10-T02, M5-S10-T03
- Implements: TPL-10, TPL-11, TPL-15, TPL-16
- Read: docs/specs/interfaces/command-line.md table 3 row `new --template` and table 4 row `send`; docs/specs/interfaces/server-interface.md table 28 row `template-field-empty`
- Files: create `src/controller/prompts/use-template.ts`; create `src/controller/prompts/use-template.test.ts`; change `src/cli/commands/send.ts` and `src/cli/commands/new.ts`; change `src/cli/commands/template.test.ts`; change the start of a workspace in `src/controller/lifecycle/`; change the operation catalog in `src/server/`

**Goal.** A filled template goes to an agent as a normal message or as the task prompt, and the controller checks it for each client.

**Steps**
1. Export `resolveTemplate(input: { templateId; projectId; values: Record<string, string>; workspace?: WorkspaceRecord }): Outcome<{ text: string; later: string[] }, "template_field_empty" | "unknown_field" | "blank_value" | "not_in_project">`. Use `findOffered` of `items.ts` and `fillTemplate` of `src/shared/fill-template.ts`.
2. For a message to a workspace, all four known fields have values. For a new agent, `branch` and `workspace` have no value yet: put their names into `later` and fill them after the workspace record exists.
3. Call it in the server for `workspace.create` and `orchestrator.begin` with `template`, before a record, a branch or an attempt exists (TPL-15, TPL-16). A failure gives status 400 and the code `template-field-empty` for an empty field.
4. Store the template text, the given values and the filled text with the workspace before the start. A restart uses the stored text and not the template, which a person can change.
5. `mindhead send <workspace> --template <name> --set <field>=<value>` fills the text with the same functions and sends it as a normal text, thus DLV-13 to DLV-22 apply. `mindhead new --template` sends the name and the values.
6. Split `--set` at the first `=`. Read a repeated `--set` for the same field as an error.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-15: the controller checks a request without a client` | `src/controller/prompts/use-template.test.ts` | A direct call of `workspace.create` with an empty field gives `template-field-empty`. |
| `TPL-16: an empty field makes no workspace` | same | After the refusal there is no workspace record, no branch and no attempt. |
| `TPL-10: a new agent gets the four correct values` | same | The task prompt has the name of the project, the base, the branch and the workspace of the new record. |
| `TPL-11: an empty field sends nothing` | `src/cli/commands/template.test.ts` | `mindhead send --template` without a value ends with code 1, names the field, and the supervisor gets no text. |

**Acceptance**

```sh
bun test src/controller/prompts/use-template.test.ts src/cli/commands/template.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A filled text has the type `string` only after `fillTemplate` gave `success`.

### M5-S10-T05 Add the supplied templates one time

- Size: small
- Depends on: M5-S10-T02
- Implements: TPL-8
- Read: docs/specs/interfaces/data-model.md table 6 row "Setting"
- Files: create `src/controller/prompts/supplied-templates.ts`; create `src/controller/prompts/supplied-templates.test.ts`; change the start of the controller in `src/controller/components/`

**Goal.** A new installation has three useful templates, and a deleted one never comes back.

**Steps**
1. Export the list `SUPPLIED_TEMPLATES: { key: string; name: string; text: string }[]` with three entries: `Write tests` with the field `what`, `Review a change` with the field `branch`, and `Fix a fault` with the field `fault`. Each text has 5 lines or fewer.
2. Export `addSuppliedTemplates(store)`. The store has the record kind Setting with the name `supplied-templates` and a list of the keys that were added at any time.
3. Add each entry whose key is not in the list, and write the template and the key in one transaction. Do not look at the present templates.
4. If the name is in use, add the key and no template. The text of the person has priority.
5. Call it at the start of the controller after the migration of the store. A new release can add an entry with a new key. A changed text of an old key has no effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-8: a deleted supplied template stays absent` | `src/controller/prompts/supplied-templates.test.ts` | Delete each supplied template. A restart and an upgrade with one new entry give only the new one. |
| `TPL-8: a name in use is not replaced` | same | A template of the person with the name `Write tests` stays the same. |

**Acceptance**

```sh
bun test src/controller/prompts/supplied-templates.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The keys do not change when a name or a text changes.

### M5-S10-T06 Run a saved command in a shell

- Size: medium
- Depends on: M5-S10-T02
- Implements: TPL-18, TPL-19, TPL-20
- Read: docs/specs/agents/prompts.md section 4.2; docs/specs/interfaces/link-messages.md rows `term.open` and `term.type`; docs/specs/interfaces/server-interface.md table 9 row `command.run`
- Files: create `src/controller/prompts/run-command.ts`; create `src/controller/prompts/run-command.test.ts`; create `tests/e2e/saved-command.test.ts`; change the handlers of `term.open` and `term.type` in `src/supervisor/`; change the operation catalog in `src/server/`

**Goal.** A saved command runs in its own shell with the rights of the agent, or its text waits in a shell of the person.

**Steps**
1. Export `openCommand(input: { workspaceId; commandId; actor; operation }): Promise<Outcome<{ terminal: string }, "not_in_project" | "not_running">>`. Use `findOffered` of `items.ts` with the project of the workspace.
2. Send `term.open` with the program `bash`, the arguments `-lc` and the stored text as one argument, the directory `/workspace`, and the name of the command as the title. The supervisor starts it with the user identifier 59000 of the agent (TPL-18).
3. Do not join the text with another text. The command reaches `bash` with the bytes of the record.
4. Export `typeCommand(input: { workspaceId; commandId; terminal; operation }): Promise<Outcome<void, "agent_terminal" | "no_terminal" | "not_in_project">>`. Send `term.type` without the submission option (TPL-19).
5. The supervisor refuses this kind of text for the terminal of the agent with `agent_terminal`, from its own list of terminals and not from a value of the request (TPL-20).
6. If the text has a control character except a tab, refuse it. A text of one line then cannot start by itself.
7. Connect `command.run` with `terminal` to `typeCommand`, and without it to `openCommand`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-20: the agent terminal refuses a typed command` | `src/controller/prompts/run-command.test.ts` | A real supervisor process gets the identifier of the agent terminal and answers `agent_terminal`. No byte goes to the terminal. |
| `TPL-19: typed text does not start` | same | A command that makes a file is in the input line of the shell, and the file is absent. |
| `TPL-18: the directory and the user are those of the agent` | `tests/e2e/saved-command.test.ts` | The command `pwd; id -u` prints `/workspace` and `59000`. |

**Acceptance**

```sh
bun test src/controller/prompts/run-command.test.ts
bun test tests/e2e/saved-command.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The test for the agent terminal is in the supervisor, not only in the controller.
- [ ] No text of a saved command goes to a shell on the controller machine.

**Out of scope.** `mindhead run` with an output (M5-S10-T07).

### M5-S10-T07 Print the output and the exit code

- Size: medium
- Depends on: M5-S10-T06
- Implements: TPL-21, TPL-22, TPL-60
- Read: docs/specs/interfaces/command-line.md table 5 row `run` and section "Output"; docs/specs/interfaces/server-interface.md table 21 row `command.run`
- Files: change `src/controller/prompts/run-command.ts` and `src/controller/prompts/run-command.test.ts`; create `src/shared/last-lines.ts`; create `src/shared/last-lines.test.ts`; create `src/cli/commands/run.ts`; create `src/cli/commands/run.test.ts`

**Goal.** `mindhead run <workspace> <name>` without a terminal prints the last lines of the output and ends with the code of the command.

**Steps**
1. In `last-lines.ts`, export `class LastLines` with the constructor argument `max: number`, `add(chunk: Uint8Array)` and `result(): { text: string; omittedLines: number }`. It keeps the last lines only and counts all of them. A line longer than 65536 bytes counts as more than one line.
2. Export `RUN_OUTPUT_LINES = 10000 // TPL-60`.
3. Export `runAndWait(input: { workspaceId; commandId; operation })` in `run-command.ts`. It opens the terminal with 1000 columns, subscribes with `term.attach` before the start of the output, gives all output to `LastLines`, and reads the exit code with `term.state` after the end.
4. Remove only the carriage return before a line feed, which a terminal adds. If the supervisor sends `terminal.lagged`, return the text with `omittedLines: null`, and the client tells that the number of omitted lines is not known.
5. Connect `command.run` with `wait: true`. The call has no time limit of its own: it stays open as long as the link operates, with the sign of life that calls of the class Host have.
6. `mindhead run <workspace>` lists the commands. With a name and a terminal, it opens the shell and attaches. Without a terminal, it prints the text to standard output and `<n> lines omitted` to standard error, and ends with the exit code of the command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-22 TPL-60: 10005 lines give the last 10000` | `src/shared/last-lines.test.ts` | The text starts with line 6, and `omittedLines` is 5. A last line without a line feed counts. |
| `TPL-21: the exit code is the one of the command` | `src/cli/commands/run.test.ts` | A real CLI process against a real supervisor process runs `exit 7` and ends with 7. |
| `TPL-22 TPL-60: mindhead run tells the omitted lines` | same | `seq 10005` prints `6` to `10005` on standard output, and the notice with 5 on standard error. |

**Acceptance**

```sh
bun test src/shared/last-lines.test.ts src/cli/commands/run.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller never keeps more than 10000 lines of one command in memory.
- [ ] The exit codes 0 to 3 of a saved command are the codes of that command, and standard error tells a failure of Mindhead.

**Common mistakes.** `term.read` gives at most 2000 lines. Do not use it for this output.

### M5-S10-T08 Tell a lost result as not known

- Size: small
- Depends on: M5-S10-T07
- Implements: TPL-23, TPL-24
- Read: docs/specs/interfaces/command-line.md table 11
- Files: change `src/controller/prompts/run-command.ts` and `src/controller/prompts/run-command.test.ts`; change `src/cli/commands/run.ts` and `src/cli/commands/run.test.ts`

**Goal.** A broken link gives "not known", and no component runs the command again.

**Steps**
1. Store the operation of a run with its terminal identifier and the state `open` through `runOperation` before `term.open`.
2. If the link closes during the run, wait for the link up to 60 seconds of the `Clock`. If it comes back, read `term.state` for the stored terminal identifier. A known exit code completes the run.
3. If the link does not come back, or the supervisor does not know the terminal, return `unknown("connection_lost")`. Do not send `term.open` again for this operation.
4. A repeat of the call with the same operation identifier gives the stored result or waits for the same run (API-16). It starts nothing.
5. The CLI prints `The result of <name> is not known. Look at the workspace before you run it again.` and ends with code 2. If its own connection to the server breaks, it repeats the call with the same identifier one time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-23: a broken link gives not known` | `src/cli/commands/run.test.ts` | Break the link during `sleep 60` and move the test clock by 60 seconds. The text tells that the result is not known, and the code is 2. |
| `TPL-24: the command runs one time` | `src/controller/prompts/run-command.test.ts` | A command adds a line to a file and the answer is lost. After the repeat of the call with the same identifier, the file has one line. |
| `TPL-23: a link that comes back gives the exit code` | same | The link opens again before the time limit, and the result has the correct code. |

**Acceptance**

```sh
bun test src/cli/commands/run.test.ts src/controller/prompts/run-command.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is no loop that sends `term.open` for a saved command.

### M5-S10-T09 Run commands at each start

- Size: medium
- Depends on: M5-S10-T06
- Implements: TPL-25, TPL-26
- Read: docs/specs/agents/prompts.md section 4.2 last paragraphs
- Files: create `src/controller/prompts/start-commands.ts`; create `src/controller/prompts/start-commands.test.ts`; change the start of a workspace in `src/controller/lifecycle/`; change `tests/e2e/saved-command.test.ts`

**Goal.** A command with the mark for the start runs one time at each start of a workspace, and its failure does not stop the agent.

**Steps**
1. Export `runStartCommands(workspaceId: string, supervisorInstance: string): Promise<void>`. Call it after the workspace has the state `running`, after the setup command, and without a wait for its end.
2. Use the commands of `offered("command", projectId)` with the mark `onStart`, each one in its own shell with `openCommand` of `run-command.ts`.
3. Make the operation identifier from the workspace, the command and the supervisor instance. A repeat after a restart of the controller thus starts nothing a second time, and a new start of the workspace starts it again.
4. Watch the event `terminals` for the end of each shell. For an exit code that is not 0, store `{ command, exitCode, output, at }` with the workspace: the last 200 lines from `term.read`.
5. Add the failure to the workspace object of the state. It goes away when the same command succeeds at a later start, or when the person closes it.
6. If the result is not known, store the cause and not an exit code.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-25: each start runs the command one time` | `src/controller/prompts/start-commands.test.ts` | Two supervisor instances give two runs. A restart of the controller between them gives no additional run. |
| `TPL-26: a failed command shows its values and the agent works` | same | A command with the code 1 gives its name, 1 and its output in the state. The agent start has no wait for it. |
| `TPL-25: two starts of a workspace give two lines` | `tests/e2e/saved-command.test.ts` | A marked command adds a line to a file. After two starts the file has two lines. |

**Acceptance**

```sh
bun test src/controller/prompts/start-commands.test.ts
bun test tests/e2e/saved-command.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The start of the agent does not read a result of a start command.

### M5-S10-T10 Use templates and commands in the window

- Size: medium
- Depends on: M5-S10-T04, M5-S10-T09
- Implements: TPL-6, TPL-11, TPL-13, TPL-17, TPL-19, TPL-26
- Read: docs/specs/agents/prompts.md sections 4.1 and 4.2
- Files: create `src/window/prompts/template-picker.tsx`; create `src/window/prompts/template-picker.test.tsx`; create `src/window/prompts/command-menu.tsx`; create `src/window/prompts/command-menu.test.tsx`; create `src/window/prompts/prompts-settings.tsx`; change the input box of the chat, the page of an agent and the settings pages in `src/window/`

**Goal.** The window fills a template before the person sends it, and offers the saved commands of the project.

**Steps**
1. Create the component `TemplatePicker` with the props `{ templates; known: KnownFields; onText(text: string): void }`. It lists only the templates of the project and shows one input for each name of `openFields` of `src/shared/fill-template.ts`.
2. On a success of `fillTemplate`, it puts the full text into the input box of the chat or of a new agent. It does not send the text (TPL-17). A problem shows the name of the field, and the box stays the same.
3. If the text of the box still has a field that `fieldsOf` finds from the selected template, the send button names it and does not send (TPL-11). A value for `branch` and `workspace` of a new agent comes from the controller, and the box tells this.
4. Create the component `CommandMenu` with the commands of the project and two actions: `Run in a new shell` calls `command.run`, and `Type into this shell` calls it with `terminal`. The second action is absent for the terminal of the agent.
5. Show each failed start command with its name, its exit code and its output as text on the page of the agent.
6. Create `PromptsSettings` with the lists, the forms for `template.put` and `command.put`, and the deletions with a confirmation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-17: the full text is in the box before the send` | `src/window/prompts/template-picker.test.tsx` | A template with one field gives the filled text in the box and no call. |
| `TPL-11 TPL-13: an empty and an unknown field send nothing` | same | An empty input names the field. A changed template without the field names the old value. |
| `TPL-6: only the items of the project are there` | `src/window/prompts/command-menu.test.tsx` | Two projects with one item each show one item each. |
| `TPL-19: the typed text goes without a submission` | same | The call has the terminal identifier. For the agent terminal the action is absent. |
| `TPL-26: a failed start command shows three values` | same | The name, the exit code and the output are there as characters. |

**Acceptance**

```sh
bun test src/window/prompts/template-picker.test.tsx src/window/prompts/command-menu.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window uses `fillTemplate` and has no second form of it.

### M5-S10-T11 Demonstrate templates and commands

- Size: small
- Depends on: M5-S10-T05, M5-S10-T08, M5-S10-T10
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m5-s10.ts`; create `scripts/dev/demo-m5-s10.test.ts`

**Goal.** One script shows the items, a refusal, and the results of saved commands with the `mindhead` command.

**Steps**
1. The script starts a server on a temporary `MINDHEAD_HOME` and a project with the scripted harness.
2. Step 1 puts a template with the four known fields and `what`, and prints the list. Step 2 starts an agent without a value for `what` and prints the refusal and the empty list of workspaces.
3. Step 3 starts it with a value that contains `{{branch}}` and prints the task prompt that the agent got.
4. Step 4 puts the commands `lines` with `seq 10005` and `seven` with `exit 7`, runs the two, and prints the notice and the code 7.
5. Step 5 puts a command with `--at-start`, restarts the workspace, and prints its file.
6. The script removes its workspace and its directory, prints `STEP <n> OK: <text>` and ends with `M5-S10 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the script names its five steps` | `scripts/dev/demo-m5-s10.test.ts` | The source text has `STEP` lines for five steps and the last line. |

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
