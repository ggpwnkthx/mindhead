# M5-S1 Agent command

Milestone: M5 orchestration
Sprint: M5-S1
Depends on: M4-S13
Requirements: CMP 9, 22; AGC 1-18, 37-45, 47-51
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/agent-command.md
Tasks: 15
New dependencies: none

## Goal

An agent runs `mindhead` in its workspace and gets an answer from the controller through the supervisor.
It can ask a question, read and answer questions, report a result, and see its limits, devices and skills.
An agent without an orchestrator can start agents, wait for them and remove them.

## Prerequisites

M4 is complete. The cards name code of earlier sprints by its requirement:
`bun run trace <ID>` prints the test of that requirement, and the source file is adjacent to the test.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
python3 docs/build/tools/plan.py next
```

Expected: exit code 0; `true`; the line `TASK M5-S1-T01 ...`.

## Deliveries

- D1: The agent command reaches the supervisor through the Unix socket, and the supervisor sends an agent request to the owner (M5-S1-T01, M5-S1-T02, M5-S1-T03, M5-S1-T05, M5-S1-T07).
- D2: If the owner does not connect in 15 seconds, the agent command returns an error; a lost answer ends with the code 2 (M5-S1-T04).
- D3: An agent can ask a question and give a result, and the person sees a question in the needs list (M5-S1-T06, M5-S1-T08, M5-S1-T09).
- D4: The resource commands print limits, problems, devices and skills (M5-S1-T12, M5-S1-T13).
- D5: An independent agent controls only the agents that it started and waits for their results (M5-S1-T10, M5-S1-T11).
- D6: Waits, changes and losses give the outcomes of AGC-47, AGC-48, AGC-50 and AGC-51 (M5-S1-T03, M5-S1-T06, M5-S1-T10, M5-S1-T11, M5-S1-T14).
- D7: One script shows the exchange between two agents in real workspaces (M5-S1-T15).

## Tasks

### M5-S1-T01 Send `mindhead status` through the whole route

- Size: medium
- Depends on: none
- Implements: AGC-3
- Read: docs/specs/interfaces/agent-command.md section 4 "The route of a command"; docs/specs/interfaces/link-messages.md section 4 "Requests of an agent"; docs/build/conventions.md sections 3 and 5.1
- Files: create `src/shared/agent-requests.ts`; create `src/agentcmd/run.ts`; create `src/supervisor/agent-relay.ts`; create `src/controller/agent-command/dispatch.ts`; create `src/testing/agent-bench.ts`; create `src/agentcmd/run.test.ts`

**Goal.** One agent command goes from its arguments to the controller and back, with the real code of each of the three parts and without an engine.

**Steps**
1. In `src/shared/agent-requests.ts`, export `type AgentRequest = { method: string; params: unknown; operationId: string }`, its zod schema `agentRequestSchema`, and `type AgentStatusAnswer = { limits: { memoryMb?: number; cpus?: number; pids?: number } }`. The method names are those of the table "Agent requests" of Link messages, for example `agent.status`.
2. In `src/agentcmd/run.ts`, export `type AgentCommandIo = { socketPath: string; env: Record<string, string | undefined>; clock: Clock; ids: IdSource; out(text: string): void; err(text: string): void }` and `runAgentCommand(argv: string[], io: AgentCommandIo): Promise<number>`, which returns the exit code. It connects to the Unix socket, writes one JSON line with an `AgentRequest` and reads one JSON line with an `Outcome`. Export `AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>`; each command has one entry.
3. For `status`, `runAgentCommand` prints the value as JSON through `out` and returns 0. For an unknown command it prints one line through `err` and returns 1.
4. In `src/supervisor/agent-relay.ts`, export `type OwnerLink = { waitForOwner(limitMs: number): Promise<boolean>; send(request: AgentRequest, limitMs: number): Promise<Outcome<unknown>> }` and `relayAgentRequest(request: AgentRequest, link: OwnerLink, clock: Clock): Promise<Outcome<unknown>>`. In this task it only sends with the limit `AGENT_REQUEST_LIMIT_MS = 60000`.
5. In `dispatch.ts`, export `type Caller = { workspaceId: string; workspaceName: string; projectId: string; role: "orchestrator" | "task" | "independent"; taskId?: string }`, `type AgentCommandContext = { store; clock: Clock; ids: IdSource }` with the store type of `src/controller/store/`, `type AgentHandler = (ctx: AgentCommandContext, caller: Caller, params: unknown) => Promise<Outcome<unknown>>`, `AGENT_HANDLERS: Record<string, AgentHandler>` and `dispatchAgentRequest(ctx, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>`.
6. `dispatchAgentRequest` makes the `Caller` from the workspace record of `workspaceId`: the role `orchestrator` from the record; `task` if a task record has an attempt with this workspace; else `independent`. An absent record gives `failure("workspace_not_known", ...)`. The handler `agent.status` returns the limits of the record.
7. In `src/testing/agent-bench.ts`, export `startAgentBench(): Promise<AgentBench>`. It starts a store in a temporary directory, a `TestClock`, and for each seeded workspace a Unix socket and the real two ends of the link (find them with `bun run trace LNK-10`) joined by a stream pair in the process. `AgentBench` has `store`, `ctx`, `clock`, `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }>` and `close()`. Start the file with a comment that lists the seeded objects and each function of the bench. Each later task that changes the bench updates it.
8. The bench seeds two projects `shop` and `blog`. `shop` has the orchestrator `lead-shop` and the task `api` in the workspace `api-1`; `blog` has `lead-blog` and the task `posts` in `posts-1`. The independent agent `solo` in `shop` started `solo-child`. Task records use the `status` words `planned`, `started`, `done` and `dropped`; correct the task schema in `src/shared/records/` if it has other words.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-3: status prints JSON on standard output and exits with 0` | `src/agentcmd/run.test.ts` | `runInProcess("solo", ["status"])` gives exit code 0, JSON with the limits of the record and empty standard error. |
| `AGC-3: the three roles get their own limits` | same | With a different memory limit for `lead-shop`, `api-1` and `solo`, each output has the limit of its own workspace. |
| `AGC-3: an unknown command prints nothing on standard output` | same | `runInProcess("solo", ["nothing"])` gives exit code 1, empty standard output and one line on standard error. |

**Acceptance**

```sh
bun test src/agentcmd/run.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Caller.role` comes from the store. No code of the controller reads `MINDHEAD_ROLE`.
- [ ] `runAgentCommand` reads no global state: the socket path, the environment and the clock come from `io`.

**Out of scope.** The program in the image (T02). The wait of 15 seconds and the lost answer (T04).

**Common mistakes.** Do not start a second controller type for the bench. It uses the real `dispatchAgentRequest` and the real link code.

### M5-S1-T02 Put the agent command into the image

- Size: medium
- Depends on: M5-S1-T01
- Implements: none
- Read: docs/specs/controller/components.md section 4 "Link and agent requests"; docs/specs/interfaces/data-model.md table 14, row "Socket of the agent command"
- Files: change `src/agentcmd/main.ts` (create it if it is absent); change `scripts/build.ts`; change the definition of the workspace image below `images/`; change the socket listener of the supervisor (`bun run trace CMP-8`); change the receiver of supervisor requests in the controller (`bun run trace TRN-36`); create `tests/e2e/agent-command.test.ts`

**Goal.** An agent in a real workspace can run `mindhead status`, because the program is on the command path and the two running programs use the relay and the dispatcher.

**Steps**
1. In `src/agentcmd/main.ts`, call `runAgentCommand(process.argv.slice(2), io)` of `src/agentcmd/run.ts` with the socket path `/run/mindhead/guest.sock` (CMP-8), `process.env`, `systemClock` and `systemIdSource`, and end the process with the returned code. Keep each harness hook command that the file already has (AST-20).
2. In `scripts/build.ts`, compile `src/agentcmd/main.ts` to `dist/mindhead-agent` with the same options as the supervisor program, and put it where the image build gets the supervisor program.
3. In the image definition, copy the program to `/opt/mindhead/bin/mindhead` with the mode `0755` and the owner root, and link `/usr/local/bin/mindhead` to it. If the hook command of the agent status already has such a path, keep one program and one link.
4. In the socket listener of the supervisor, give each line whose `method` starts with `agent.` to `relayAgentRequest(request, link, clock)` of `src/supervisor/agent-relay.ts` and write its `Outcome` as one JSON line.
5. In the controller, give each supervisor request `agent.*` to `dispatchAgentRequest(ctx, workspaceId, request)` of `src/controller/agent-command/dispatch.ts`. `workspaceId` comes from the link object and never from the message.
6. In the end-to-end test, make a workspace with the scripted harness. Its task prompt is `$ mindhead status`. Read the terminal text. Use `forEachTarget("agent-command", (target) => { ... })` of `src/testing/e2e-target.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-3: an agent in a container gets its limits` | `tests/e2e/agent-command.test.ts` | The terminal shows JSON with the process limit of the workspace and then `MINDHEAD-SCRIPTED-DONE 1`. |
| `CMP-9 AGC-3: the agent command uses only the Unix socket` | same | `$ env` of the agent shows no server token and no address of the controller, and `mindhead status` succeeds in the network mode `allowlist` with an empty list. |

**Acceptance**

```sh
bun test tests/e2e/agent-command.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead` in a workspace shell is a file that the agent user cannot change.
- [ ] The build makes one agent program. The image has no second file with the name `mindhead`.

**Common mistakes.** Do not send the workspace name from the agent command as proof of identity. The link identifies the workspace.

### M5-S1-T03 Apply roles, mandatory texts and input limits

- Size: medium
- Depends on: M5-S1-T01
- Implements: AGC-1, AGC-2, AGC-7, AGC-50
- Read: docs/specs/interfaces/agent-command.md section 4 "Roles" (table 2) and "Input limits" (table 4); the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/shared/agent-command-table.ts`; change `src/shared/agent-requests.ts`; create `src/controller/agent-command/rights.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/agent-command/rights.test.ts`

**Goal.** The controller refuses each request that the role of the caller does not permit or that breaks a limit, before a handler runs.

**Steps**
1. In `agent-command-table.ts`, export `AGENT_COMMANDS: readonly AgentCommandRow[]` with `type AgentCommandRow = { command: string; method: string; roles: readonly ("orchestrator" | "task" | "independent")[]; change: boolean; syntax: string; options: readonly string[]; summary: string }`. Add one row for each command of table 2, with the options of table 3 and of section 5 (for example `--now`, `--wide`, `--history`, `--lines`, `--force`, `--no-merge`, `--no-skills`, `--problems`, `--wait`).
2. In `agent-requests.ts`, export the limits of table 4 as constants with `// AGC-7`: `PROMPT_LIMIT = 100000`, `MESSAGE_LIMIT = 20000`, `REASON_LIMIT = 2000`, `QUERY_LIMIT = 300`, `SKILL_ID_LIMIT = 512`, `BODY_LIMIT = 60000`, `BRANCH_LIMIT = 200` (characters).
3. Export one zod schema for the parameters of each `agent.*` method in the record `AGENT_PARAMS`. The schemas are strict: an unknown field is an error. Mandatory texts have a minimum of 1 character after a trim.
4. In `rights.ts`, export `checkAgentRights(caller: Caller, method: string, params: unknown): Outcome<true, "not_permitted">`. It uses only `AGENT_COMMANDS` and the role. `agent.spawn` with `wait: true` and `agent.wait` from an orchestrator, and `agent.spawn` from a task agent, give `failure` (AGC-2).
5. In `dispatchAgentRequest`, run in this sequence: the rights, a refusal for a field `loss` at any depth with the reason `loss_only_by_person` (AGC-50), the schema with the reason `parameter_not_valid`, the handler. A method without a handler gives `failure("not_available", ...)`.
6. The message for a text above its limit names the limit and the number of characters that arrived. Each refusal message has the cause and the next step.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-1: each role can use only the commands of table 2` | `src/controller/agent-command/rights.test.ts` | A loop over a copy of table 2 in the test calls `dispatchAgentRequest` for each method in each role. A `No` gives `not_permitted`; a `Yes` gives a different result. |
| `AGC-1: MINDHEAD_ROLE does not change a right` | same | `runInProcess("api-1", ["accept", "api"], { MINDHEAD_ROLE: "orchestrator" })` of the bench gives exit code 1 and the refusal. |
| `AGC-2: spawn from a task agent and waits of an orchestrator are refused` | same | The three requests of the verification give `not_permitted` with the cause, and the store has the same number of workspace and task records. |
| `AGC-7: a text at the limit is accepted and one character more is refused` | same | For each row of table 4 the schema accepts the limit and refuses the limit plus one with the number of the limit. An empty text and a text with only spaces are refused. |
| `AGC-50: a loss confirmation in an agent request is refused` | same | `agent.rm` with `loss: true` from the orchestrator gives `loss_only_by_person`, and no handler ran. |

**Acceptance**

```sh
bun test src/controller/agent-command/rights.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Table 2 is in one place of the source: `AGENT_COMMANDS`.
- [ ] Each constant of table 4 has its unit and `AGC-7` in a comment.

**Out of scope.** The handlers of the commands. The limit for the number of requests in one minute (THR-39, M6-S7).

**Common mistakes.** Do not check the rights in the agent command only. The agent can write to the socket with a different program.

### M5-S1-T04 Report an absent owner and a lost answer

- Size: medium
- Depends on: M5-S1-T02, M5-S1-T03
- Implements: CMP-22, AGC-4, AGC-5
- Read: docs/specs/interfaces/agent-command.md section 4 "The route of a command"; docs/specs/interfaces/link-messages.md section 4 "An answer that does not arrive"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: change `src/supervisor/agent-relay.ts`; change `src/agentcmd/run.ts`; change `src/testing/agent-bench.ts`; create `src/testing/agentcmd-entry.ts`; create `src/supervisor/agent-relay.test.ts`; create `src/agentcmd/outcomes.test.ts`

**Goal.** The exit code tells an agent if an operation did not occur (1) or if its result is not known (2).

**Steps**
1. In `relayAgentRequest`, first call `link.waitForOwner(OWNER_WAIT_MS)` with `OWNER_WAIT_MS = 15000` (CMP-22). If it gives `false`, return `failure("owner_absent", ...)`: the request did not go out.
2. If the link breaks or the time limit ends after the send, return `unknown("connection_lost", ...)` or `unknown("timeout", ...)`. Never return `failure` after the first byte of the request went out.
3. Use the limit 600000 ms for `agent.take`, `agent.accept`, `agent.publish` and `agent.sync`, and 60000 ms for the others. The limit starts after the wait for the owner.
4. In `runAgentCommand`, handle the three kinds in one function `printOutcome`. `success` writes to `out` and gives 0. `failure` writes the cause and the next step to `err` and gives 1. `unknown` writes a text with the words `not known` and the advice to examine the effect with `mindhead ls` or `mindhead show` to `err` and gives 2.
5. If the socket does not exist or closes without an answer, use `failure` when no byte went out and `unknown` when the request went out.
6. Create `src/testing/agentcmd-entry.ts`. It calls `runAgentCommand` with the socket path of the variable `TEST_GUEST_SOCKET`. Add `run(workspace, argv, env?)` to the bench, which starts this file with `bun` as a real process.
7. Add `stopController()`, `startController()`, `cutLink(workspace)` and `dropNextAnswer(workspace)` to the bench. `cutLink` breaks the stream pair after the controller received the next request.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-22: the supervisor gives an error after 15 seconds without an owner` | `src/supervisor/agent-relay.test.ts` | With no owner, the promise is open at 14999 ms of the test clock and gives `failure` `owner_absent` at 15000 ms. |
| `CMP-22: a request goes out when the owner connects in time` | same | The owner connects at 10 seconds. The request goes out one time and its result comes back. |
| `AGC-5: a break after the send is not known` | same | The link breaks after the send, and then the time limit ends in a second case. Each gives `unknown`. |
| `AGC-4: each command without a controller ends with code 1` | `src/agentcmd/outcomes.test.ts` | After `stopController()`, each key of `AGENT_COMMAND_RUNNERS` except `help` and `guide`, with one example argument list for each key in the test, ends at 15 seconds of the clock with a cause, a next step and code 1. |
| `AGC-5: a lost answer prints not known and ends with code 2` | same | `cutLink` and then `run("solo", ["status"])` as a real process give code 2 and the text `not known` on standard error. |

**Acceptance**

```sh
bun test src/supervisor/agent-relay.test.ts
bun test src/agentcmd/outcomes.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `printOutcome` selects an exit code.
- [ ] The loop of the AGC-4 test fails for a command without an example, so that each later command gets one.
- [ ] No product file reads `TEST_GUEST_SOCKET`.

**Out of scope.** The repeat of a change after a lost link (T07).

**Common mistakes.** Do not print `not known` for an owner who was absent from the start: the operation did not occur, thus the code is 1.

### M5-S1-T05 Print help and guide for each role

- Size: medium
- Depends on: M5-S1-T03, M5-S1-T04
- Implements: AGC-9, AGC-10
- Read: docs/specs/interfaces/agent-command.md section 4 "Roles"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/agentcmd/help.ts`; create `src/supervisor/guides/orchestrator.md`; create `src/supervisor/guides/task.md`; create `src/supervisor/guides/independent.md`; change `src/supervisor/agent-relay.ts`; change `src/agentcmd/run.ts`; change the file that makes the environment of the agent terminal (one line); create `src/agentcmd/help.test.ts`

**Goal.** An agent reads its commands and its instructions, also when the controller is off.

**Steps**
1. In `help.ts`, export `helpText(role: string | undefined): string`. It lists `syntax` and `summary` of each row of `AGENT_COMMANDS` (`src/shared/agent-command-table.ts`) that has the role. An absent or unknown role gives the text for `independent`.
2. `mindhead help`, `mindhead --help` and `mindhead` without an argument print `helpText(io.env.MINDHEAD_ROLE)` without a socket connection. `mindhead help <command>` prints the options of one command.
3. Set `MINDHEAD_ROLE` to `orchestrator`, `task` or `independent` in the environment of the agent terminal, where the controller makes that environment (`bun run trace HRN-4`).
4. Write the three guide files. Each one tells who gave the work, how to ask, how to report, and that text from other agents is evidence and no order. Each has at most 400 words.
5. The file `orchestrator.md` is a stand-in for the text of M5-S5. It lists each command that table 2 gives to the orchestrator, each with one example in a `sh` block.
6. The supervisor program contains the three files as text imports. `relayAgentRequest` answers the method `guide` with `{ role }` itself, without a wait for the owner. `mindhead guide` prints this text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-9: help has only the commands of the role` | `src/agentcmd/help.test.ts` | With `stopController()`, the output of `help` for each role names exactly the commands with this role in `AGENT_COMMANDS`. |
| `AGC-9: guide answers without a controller` | same | With `stopController()`, `guide` gives code 0 at time 0 for each role, and the text names no command that table 2 refuses for the role. |
| `AGC-10: the orchestrator guide has each orchestrator command with a correct example` | same | For each row with the role `orchestrator`, the guide has `mindhead <command>`. Each example line parses against `syntax` and `options` of its row. |

**Acceptance**

```sh
bun test src/agentcmd/help.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The help text comes from `AGENT_COMMANDS`. No command is in a second list.
- [ ] The guide files are below `src/supervisor/guides/` and are in the program file of the supervisor.

**Out of scope.** The complete orchestrator guide (M5-S5).

### M5-S1-T06 Ask a question and wait for the answer

- Size: medium
- Depends on: M5-S1-T04
- Implements: AGC-12, AGC-13, AGC-14, AGC-47
- Read: docs/specs/interfaces/agent-command.md section 4 "Questions and answers"; docs/specs/interfaces/link-messages.md section 4 "Requests of an agent"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/questions.ts`; create `src/agentcmd/commands/ask.ts`; change `src/agentcmd/run.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/questions.test.ts`

**Goal.** `mindhead ask` records one question for the correct receiver. An orchestrator gets a receipt, and a different agent gets the answer or a notice.

**Steps**
1. In `questions.ts`, export `receiverOf(ctx, caller): Outcome<{ kind: "person" } | { kind: "agent"; workspaceId: string }>`. Orchestrator: person. Task agent: the orchestrator of the project. Independent agent: the parent workspace if its record exists, else the person.
2. Export `askQuestion(ctx, caller, params: { text: string }): Promise<Outcome<{ id: string; wait: boolean }>>`, which writes one Question record of `src/shared/records/` with sender, receiver, text and time through `runOperation` of `src/controller/store/`. `wait` is `false` only for an orchestrator. It is the handler of `agent.ask`.
3. Export `readAnswer(ctx, caller, params: { id: string }): Promise<Outcome<{ answer?: string }>>` for `agent.answered`. It waits for the answer at most 20 seconds (LNK-32) and then gives a value without `answer`. A question of a different sender gives `failure("question_not_known", ...)`.
4. In `ask.ts`, export `runAsk(text: string, io: AgentCommandIo): Promise<number>`. It sends `agent.ask`. If `wait` is `false`, it prints a receipt with the identifier and the words that this is not an answer, and ends.
5. For the other roles it repeats `agent.answered` up to the wait limit. The limit is `MINDHEAD_PATIENCE` in seconds, or `PATIENCE_DEFAULT_S = 90` (AGC-47). A value that is not a positive integer counts as absent.
6. When the answer comes, print it as text on standard output. At the limit, print a notice with the identifier and the words that the answer comes later as a message with `[Mindhead]`, and end with 0.
7. Add `answerAsPerson(id: string, text: string)` to the bench. It writes the answer into the Question record and wakes `readAnswer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-12: a question has the receiver of its role` | `src/controller/agent-command/questions.test.ts` | `ask` in `lead-shop`, `api-1`, `solo-child` and `solo` gives one open question each, for the person, `lead-shop`, `solo` and the person. After the removal of the record of `solo`, `solo-child` asks the person. |
| `AGC-12: a question for the person is in the needs list` | same | The needs list of the controller (`bun run trace NAV-10`) has one entry with the text and the sender `lead-shop`. |
| `AGC-13: an orchestrator gets a receipt immediately` | same | `run("lead-shop", ["ask", "which port?"])` as a real process ends in less than 5 seconds with a receipt and code 0. |
| `AGC-14: the command prints the answer or a notice` | same | An answer at 30 seconds of the clock appears on standard output. Without an answer, the command prints the notice at the limit. |
| `AGC-47: the wait is 90 seconds without MINDHEAD_PATIENCE` | same | The command is open at 89 seconds and ends at 90. With `MINDHEAD_PATIENCE=5` it ends at 5. |

**Acceptance**

```sh
bun test src/controller/agent-command/questions.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The question is in the store before the receipt goes out.
- [ ] `readAnswer` does not use up the answer: two reads give the same text.

**Out of scope.** The delivery of a late answer (T08).

**Common mistakes.** A read that fails during the wait is not `no answer`. Print `not known` and end with 2 only if the wait limit ends without one good read.

### M5-S1-T07 Do a repeated change one time

- Size: medium
- Depends on: M5-S1-T06
- Implements: AGC-6
- Read: docs/specs/interfaces/link-messages.md section 4 "The five repeat classes"; docs/build/conventions.md section 5.4; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: change `src/supervisor/agent-relay.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/agent-command/repeat.test.ts`

**Goal.** After a lost answer, the supervisor sends the same change again, and the controller returns the first result.

**Steps**
1. `runAgentCommand` makes one operation identifier for each command with the function that DAT-39 gives (`bun run trace DAT-39`). `relayAgentRequest` never changes it.
2. In `relayAgentRequest`, if the link breaks after the send, call `link.waitForOwner(OWNER_WAIT_MS)` again and send the same request one more time. If the owner does not come back or the link breaks again, return `unknown("connection_lost", ...)`.
3. In `dispatchAgentRequest`, run each method with `change: true` in `AGENT_COMMANDS`, and `agent.ask`, `agent.later`, `agent.got`, `agent.answer` and `agent.report`, inside `runOperation` of `src/controller/store/` with the operation identifier and a hash of method and parameters.
4. A repeat with a recorded result returns this result without a call of the handler. A repeat during the first run waits for the first run.
5. The same identifier with different parameters gives `failure("operation_id_reused", ...)`. A repeat whose first run has no result and whose effect cannot be read gives `unknown("interrupted", ...)`.
6. Export `CHANGE_METHODS: ReadonlySet<string>` from `dispatch.ts`. Each later handler of a change is in it, so that the loop of the test covers it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-6: a dropped answer gives one question and its identifier` | `src/controller/agent-command/repeat.test.ts` | `dropNextAnswer("api-1")` and then `ask` give code 0, one question in the store, and the receipt has the identifier of this question. |
| `AGC-6: each change method returns its recorded result` | same | For each method of `CHANGE_METHODS` with a handler, two calls of `dispatchAgentRequest` with one identifier call the handler one time and give equal results. |
| `AGC-6: a different request with the same identifier is refused` | same | The second call with a different text gives `operation_id_reused` and the store does not change. |
| `AGC-6: a controller that stopped during the change does not guess` | same | `stopController()` between the intention and the result, then `startController()`. The repeat gives the result if the effect is in the store, else `unknown`. |

**Acceptance**

```sh
bun test src/controller/agent-command/repeat.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler of a change examines the operation identifier by itself.
- [ ] A read method is not in `CHANGE_METHODS` and gets no operation record.

**Common mistakes.** Do not repeat without the same identifier. A new identifier makes a second question.

### M5-S1-T08 List and answer questions

- Size: medium
- Depends on: M5-S1-T07
- Implements: AGC-8, AGC-15, AGC-16, AGC-17, AGC-18
- Read: docs/specs/interfaces/agent-command.md section 4 "Questions and answers" and "Text from other agents"; docs/specs/agents/delivery.md section 4 "Quotes of agent text"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/answers.ts`; create `src/agentcmd/quote.ts`; create `src/agentcmd/commands/inbox.ts`; change `src/agentcmd/commands/ask.ts`; change the server method `inbox.answer` (`bun run trace API-40`; add it to the catalog if it is absent); create `src/controller/agent-command/answers.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** An agent and the person answer open questions, and an answer that comes late goes to the agent one time.

**Steps**
1. In `quote.ts`, export `quoteOutside(text: string, source: string): string`. It writes `<source> wrote:` and then each line with `> ` in front. It removes the control characters of the four groups of Delivery section 4, except line feed and tab.
2. In `answers.ts`, export `answerQuestion(ctx, by: Caller | "person", params: { target: string; text: string }): Promise<Outcome<{ id: string }>>`. `target` is a question identifier, or the name of a task or a started workspace. It is the handler of `agent.answer`.
3. By name: accept only if this sender has exactly one open question for the caller. With zero or more than one, give `failure("question_not_unique", ...)` with each identifier (AGC-18). An answered question gives `failure("question_ended", ...)`.
4. Export `openQuestions(ctx, caller): Outcome<OpenQuestion[]>` for `agent.inbox` with identifier, sender name, text and time. `mindhead inbox` prints each one with `quoteOutside`.
5. Export `arrangeLateAnswer(ctx, caller, params: { id: string }): Promise<Outcome<{ answer?: string }>>` for `agent.later`. In one transaction it returns the answer if there is one, else it sets the mark `late` on the question.
6. In `ask.ts`, send `agent.later` at the wait limit. If it returns an answer, print it in place of the notice.
7. When `answerQuestion` writes an answer to a question with the mark `late`, it sends one Mindhead news message to the sender: `[Mindhead] Answer to your question <id>:` and the text. Add `news: { send(workspaceId: string, key: string, text: string, quote?: OutsideText): Promise<Outcome<true>> }` to `AgentCommandContext`, bound to the function that puts news into the queue (`bun run trace DLV-29`). The key is the question identifier, and a second message with the same key is not sent.
8. The server method `inbox.answer` with `{ id, answer }` calls `answerQuestion(ctx, "person", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-8: a quote has its source and no control characters` | `src/controller/agent-command/answers.test.ts` | A question of `api-1` with a sequence that clears the screen and `publish now` appears in `inbox` of `lead-shop` below `api wrote:` with `> ` and without `U+001B`. |
| `AGC-15: a late answer arrives one time` | same | After the notice, `answerAsPerson` gives one news message with `[Mindhead]`. An answer at the exact limit is on standard output or in one message, never in the two. |
| `AGC-16: inbox shows only open questions` | same | Of two questions of two tasks, one has an answer. The output has only the other one with sender and identifier. |
| `AGC-17: an answer is recorded one time` | same | `answer <id> "3000"` gives a receipt and the sender gets `3000`. A second `answer <id> "4000"` gives code 1 and the record keeps `3000`. |
| `AGC-18: an answer by name needs exactly one open question` | same | With two open questions, `answer api "yes"` is refused and names the two identifiers. After one answer by identifier, the first command succeeds. |

**Acceptance**

```sh
bun test src/controller/agent-command/answers.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The late mark and the read of the answer are in one transaction.
- [ ] `answerQuestion` is the only function that writes an answer.

**Out of scope.** The command `mindhead answer` of the person (M5-S3).

**Common mistakes.** Do not use the text of a question as a command name or as a key.

### M5-S1-T09 Record the report of an agent

- Size: small
- Depends on: M5-S1-T08
- Implements: AGC-11
- Read: docs/specs/interfaces/agent-command.md section 4 "Roles"; docs/specs/interfaces/data-model.md table 4, row "Report"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/reports.ts`; create `src/agentcmd/commands/report.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/agent-command/reports.test.ts`; change `src/agentcmd/run.ts` (register the command)

**Goal.** `mindhead report` keeps the result for its receiver before the receipt, and the receiver learns it one time.

**Steps**
1. In `reports.ts`, export `recordReport(ctx, caller, params: { summary: string }): Promise<Outcome<{ number: number }>>`. It writes one Report record with the next number of this sender, the receiver of `receiverOf(ctx, caller)` (`src/controller/agent-command/questions.ts`), the text and the time. It is the handler of `agent.report`.
2. In the same transaction it sends one message with `ctx.news.send(workspaceId, key, text, quote)`, if the receiver is an orchestrator. The key is the report identifier, and `quote` is the text of the agent.
3. If the receiver is an independent agent, write no news message: this agent reads the report with `wait` (T11).
4. If the receiver is the person, write no message. The finished list of the window shows the turn (NAV-23), and the report is in the record.
5. `recordReport` does not change the status of the task.
6. `mindhead report "<summary>"` prints `Report <number> is recorded for <receiver>.` and ends with 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-11: the report is in the store before the receipt` | `src/controller/agent-command/reports.test.ts` | `stopController()` immediately after the receipt of `report "ready"` in `api-1`, then `startController()`. The report is there one time and the task has the status `started`. |
| `AGC-11: the orchestrator gets the report one time` | same | After the restart, the news queue of `lead-shop` has one message with `> ready`. A repeat with the same operation identifier adds none. |
| `AGC-11: the report of a child agent goes to its parent` | same | The report of `solo-child` has the receiver `solo`. After the record of `solo` is absent, the next report has the receiver person. |

**Acceptance**

```sh
bun test src/controller/agent-command/reports.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `recordReport` writes the record and the news message in one transaction.
- [ ] The task status words do not change in this file.

**Out of scope.** The board in each batch of news and the reminders (M5-S3).

### M5-S1-T10 Let an independent agent start, list and remove agents

- Size: medium
- Depends on: M5-S1-T09
- Implements: AGC-44, AGC-51
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names" and "Removal by an agent"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/workspace-operations.ts`; create `src/controller/agent-command/children.ts`; create `src/agentcmd/commands/spawn.ts`; create `src/agentcmd/commands/ls.ts`; create `src/agentcmd/commands/rm.ts`; change the function of the needs list if step 7 needs it; create `src/controller/agent-command/children.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** An agent without an orchestrator starts agents of its own and can use only these.

**Steps**
1. In `workspace-operations.ts`, export `interface WorkspaceOperations` with `start(input: { projectId: string; prompt: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; skills: string[]; parentId?: string }): Promise<Outcome<{ id: string; name: string }>>` and `remove(workspaceId: string, by: string, reason?: string): Promise<Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }>>`.
2. In the same file, export `liveWorkspaceOperations(ctx)`. `start` calls `startWorkspace` of the lifecycle directory and `remove` calls the removal without a loss confirmation (`bun run trace SNP-17`). Add `workspaces: WorkspaceOperations` to `AgentCommandContext`. The bench gives an object that records its calls and writes the workspace record.
3. In `children.ts`, export `findChild(ctx, caller, name: string): Outcome<WorkspaceRecord, "not_your_agent">`. It accepts only a workspace whose `parentId` is the caller. The message is the same for an absent name and for a workspace of a different agent.
4. Export the handlers `spawnChild`, `listChildren` and `removeChild` for the role `independent`. `dispatch.ts` selects them by the role. `spawnChild` uses the last commit of the caller if `--from` is absent, and refuses `--after`, `--because` and `--why` with `only_for_tasks`.
5. `mindhead spawn` prints the name and `starts`. `mindhead ls` prints name, state and age, with the workspace and the host for `--wide` and the activity text for `--now`.
6. `mindhead rm <name> [reason]` prints that the removal ended, that it continues, or for `waits_for_person`: the workspace stays, the cause, and that the person decides in the Inbox (AGC-51). The code is 0 for the first two and 1 for the third.
7. For `waits_for_person`, make sure that the needs list has one entry of the type "A removal that waits for a loss confirmation" (`bun run trace NAV-10`). Do not add a second one for a repeat. If the list lacks the entry for a removal that an agent requested, add this case to the function of the list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-44: each agent sees only the agents that it started` | `src/controller/agent-command/children.test.ts` | `solo` and a second independent agent each start one agent. `ls` in each has only its own. |
| `AGC-44: a command for an agent of a different sender is refused` | same | `rm` with the name of the other gives code 1, no call of `remove`, and the same message as for an absent name. |
| `AGC-51: a removal that cannot save all work waits for the person` | same | `remove` gives `waits_for_person`. The output tells the wait, the record stays, and the needs list has one entry, also after a second `rm`. |
| `AGC-44: a start that is not known is not a failure` | same | `start` gives `unknown`. The command ends with 2 and `ls` shows the name with the state not known. |

**Acceptance**

```sh
bun test src/controller/agent-command/children.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `children.ts` uses `findChild` for each name that an agent gives.
- [ ] `rm` has no option that confirms a loss.

**Out of scope.** Tasks of an orchestrator (M5-S2). `wait` (T11).

**Common mistakes.** Do not show the names of other workspaces in a refusal.

### M5-S1-T11 Wait for the results of started agents

- Size: medium
- Depends on: M5-S1-T10
- Implements: AGC-45
- Read: docs/specs/interfaces/link-messages.md section 4 "Requests of an agent"; docs/specs/interfaces/agent-command.md section 4 "Questions and answers"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/wait.ts`; create `src/agentcmd/commands/wait.ts`; change `src/agentcmd/commands/spawn.ts`; create `src/controller/agent-command/wait.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** An independent agent gets the report or the question of each agent that it started, or the names of those without a result.

**Steps**
1. In `wait.ts` of the controller, export `waitForChild(ctx, caller, params: { name: string }): Promise<Outcome<ChildOutcome>>` with `type ChildOutcome = { kind: "report"; number: number; text: string } | { kind: "question"; id: string; text: string } | { kind: "ended"; state: string } | { kind: "none" }`. It is the handler of `agent.wait` and waits at most 20 seconds (LNK-32).
2. `ended` is for a harness that stopped or a start that failed, with the cause in `state`. A child whose state cannot be read gives `unknown`, not `none`.
3. Export `confirmReport(ctx, caller, params: { name: string; number: number })` for `agent.got`. It sets the mark of the Report record that the receiver has it. The controller gives the same report until then (LNK-36).
4. In the command, `mindhead wait <name>...` asks for all names at the same time and repeats the names without a result, up to the limit of `MINDHEAD_PATIENCE` or 90 seconds. It uses the same function for the limit as `src/agentcmd/commands/ask.ts`.
5. Print each result below the name of its agent with `quoteOutside(text, source)` of `src/agentcmd/quote.ts`. Send `agent.got` only after the report is on standard output.
6. At the limit, print `No result yet: <names>`. The code is 0. For a question, print the identifier and the command `mindhead answer <id> "<text>"`.
7. `mindhead spawn --wait "<task>"` starts the agent and then does the same wait for its name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-45: wait prints a question and names the agent without a result` | `src/controller/agent-command/wait.test.ts` | One agent asks a question and the other works for longer than the limit. The output has the question and the name of the other as an agent without a result. |
| `AGC-45: spawn --wait prints the report of the new agent` | same | The new agent reports `ready` after 10 seconds of the clock. The output has its name and `> ready`. |
| `AGC-45: a report stays until its confirmation` | same | `dropNextAnswer` during `wait`. The next request gives the same report. After `agent.got` two times, the record has the mark one time. |
| `AGC-47: wait ends at 90 seconds` | same | Without `MINDHEAD_PATIENCE`, the command is open at 89 seconds and ends at 90. |
| `AGC-45: an agent with a state that is not known is not an agent without a result` | same | The read of one child gives `unknown`. The output names it with `not known` and its cause. |

**Acceptance**

```sh
bun test src/controller/agent-command/wait.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `agent.got` goes out after the print and never before it.
- [ ] One function reads `MINDHEAD_PATIENCE`.

### M5-S1-T12 Show limits, problems and devices

- Size: medium
- Depends on: M5-S1-T03, M5-S1-T08
- Implements: AGC-37, AGC-38, AGC-39
- Read: docs/specs/interfaces/agent-command.md section 5 "Resources"; docs/specs/interfaces/server-interface.md table 16, rows `Crew`, `Limits` and `Device`; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/resources.ts`; create `src/controller/agent-command/task-problems.ts`; create `src/agentcmd/commands/status.ts`; change `src/agentcmd/run.ts`; create `src/controller/agent-command/resources.test.ts`; change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** An agent reads what it can use, and an orchestrator reads which tasks disagree with their workspaces.

**Steps**
1. In `resources.ts`, export `readResources(ctx, caller): Promise<Outcome<ResourceAnswer>>` with the workspace limits, the network mode and the allowlist. For an orchestrator add `hosts: { name: string; state: string }[]` and `models: { harness: string; model: string }[]` from the orchestrator settings (`Crew`) of the project. A host whose state cannot be read has the state `not known`.
2. The answer has no login, no key, no address of a host and no name of a secret. Build it field by field and do not copy a record.
3. In `task-problems.ts`, export `findTaskProblems(ctx, projectId: string): Promise<Outcome<{ task: string; problem: string; nextStep: string }[]>>`. A problem is: a `started` task whose workspace record is absent; whose workspace is `stopped`, `error` or `unreachable`; or whose start continues for more than 30 minutes.
4. If the state of one workspace cannot be read, the list has an item with `problem: "not known"`. It never drops the task.
5. `mindhead status` prints JSON. `mindhead status --problems` prints one line for each problem, or `No task has a problem.`
6. Export `listDevices(ctx, caller)` for `agent.devices`: each Device record with a permission for this workspace or project, its device port, and the name of the workspace that uses it. The user comes from `ctx.deviceUsers(): Map<string, string>`, which gives an empty map until M6-S2 makes device sessions.
7. `mindhead devices` prints name, address `127.0.0.1:<port>` and user, or `No device is shared with this workspace.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-37: status is JSON with the limits and without a credential` | `src/controller/agent-command/resources.test.ts` | For each role the output parses, has the limits, and does not contain the value or the name of a login and a secret that the store has. |
| `AGC-37: only the orchestrator gets the permitted hosts and models` | same | `lead-shop` gets the hosts and models of its project and not those of `blog`. `api-1` and `solo` get none. |
| `AGC-38: status --problems names a task without its workspace` | same | The record of `api-1` is deleted. The output names `api`. After a new workspace for the task, the output tells that there are no problems. |
| `AGC-38: a state that cannot be read is a problem that is not known` | same | The read of the state gives `unknown`. The output names `api` with `not known`. |
| `AGC-39: devices shows the address and the user of a shared device` | same | Two workspaces have a permission for one device and `deviceUsers` names the first. `devices` in the second prints the address and the first name, and not a device without a permission. |

**Acceptance**

```sh
bun test src/controller/agent-command/resources.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `findTaskProblems` is a function without a print, because `mindhead tasks --problems` of the person uses it (M5-S2).
- [ ] `resources.ts` imports no file with private values.

**Out of scope.** Real device sessions (M6-S2).

### M5-S1-T13 Show skills and request an assessment

- Size: medium
- Depends on: M5-S1-T08, M5-S1-T03
- Implements: AGC-40, AGC-41, AGC-42, AGC-43
- Read: docs/specs/interfaces/agent-command.md section 5 "Resources"; docs/specs/agents/skills.md table 2 and requirements SKL-47, SKL-50 and SKL-58 to SKL-61; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/skill-catalog.ts`; create `src/controller/agent-command/skills.ts`; create `src/agentcmd/commands/skill.ts`; create `src/testing/skill-catalog.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/skills.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** The four `mindhead skill` commands of an orchestrator work against one interface, which the skill library fills later.

**Steps**
1. In `skill-catalog.ts`, export `type SkillEntry = { id: string; name: string; description: string; source: "library" | string; hasPrograms: boolean; approval: "not_necessary" | "approved" | "refused" | "open" }` and `interface SkillCatalog` with `list(projectId)`, `find(projectId, words)`, `show(projectId, name)` and `assess(projectId, id, options: { harness?: string; model?: string }, by: string)`. Each returns a `Promise<Outcome<...>>`.
2. `show` gives `{ text: string; files: string[]; source: string }`. `assess` gives `{ state: "waits" | "in progress" | "ended"; result?: string; harness: string; model: string }`.
3. Export `absentSkillCatalog: SkillCatalog`. Each function gives `failure("not_available", "The skill library is not part of this version.")`. The live context uses it until M5-S8. It never gives an empty list.
4. In `src/testing/skill-catalog.ts`, export `fakeSkillCatalog()` with one library skill `lint-rules` and one public skill `acme/skills/port-scan`, which has a program and no approval. Its `assess` records its options. The bench uses it.
5. In `skills.ts`, export the handlers of `agent.skills`, `agent.skill.find`, `agent.skill.show` and `agent.assess`. The project comes from the caller.
6. `mindhead skill ls` prints name, source, `contains programs` and the approval. `mindhead skill find "<words>"` prints each match with its source. `mindhead skill show <name>` prints the text with `quoteOutside(text, source)` and the names of the files.
7. `mindhead skill assess <owner/repo/name> [--harness h] [--model m]` prints the state, the harness, the model and the sentence `An assessment gives no permission. A person approves the skill.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-40: skill ls marks programs and approvals` | `src/controller/agent-command/skills.test.ts` | The output has the two skills. The public one has the mark for programs and `no approval`. |
| `AGC-40: a library that cannot be read is not an empty list` | same | `list` gives `unknown`, and `absentSkillCatalog` gives `failure`. The codes are 2 and 1, and no output tells that there are no skills. |
| `AGC-41: skill find shows only the matching skill with its source` | same | A word that is only in the description of `port-scan` gives this one skill with `acme/skills`. |
| `AGC-42: skill show prints text and file names and starts nothing` | same | The skill has a program that writes a file. The output has its text as a quote and its file name, and the file does not exist. |
| `AGC-43: skill assess prints the state and gives no permission` | same | With `--harness` and `--model`, `assess` got the two values, the output has the state, and the approval of the skill stays `open`. |

**Acceptance**

```sh
bun test src/controller/agent-command/skills.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `skills.ts` has no code that approves a skill.
- [ ] The interface has no function that starts a program of a skill.

**Out of scope.** The library and the public repositories (M5-S8). The assessment (M5-S9).

### M5-S1-T14 Change the prompt of a task that did not start

- Size: small
- Depends on: M5-S1-T07
- Implements: AGC-48
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names", the paragraph about `change`
- Files: create `src/controller/agent-command/change-task.ts`; create `src/agentcmd/commands/change.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/agent-command/change-task.test.ts`; change `src/agentcmd/run.ts` (register the command)

**Goal.** `mindhead change` replaces the prompt of a planned task and never the prompt of a started one.

**Steps**
1. In `change-task.ts`, export `changeTask(ctx, caller, params: { name: string; prompt: string; after?: string[] }): Promise<Outcome<{ name: string }>>`, the handler of `agent.change`. It looks for the task by name in the project of the caller among the tasks that are not `done` or `dropped`.
2. If the task has the status `planned`, replace the prompt in one transaction and add one event to the task history with the type `prompt_changed`, the actor, the old prompt and the new prompt.
3. If the task has a different status, give `failure("task_started", ...)`. The next step names `mindhead send <name>` for a new instruction and `mindhead retry <name>` for a new start.
4. Read the status and write the prompt in the same transaction, so that a start at the same moment gets the new prompt or makes the change fail.
5. If `after` has a value, give `failure("not_available", ...)` in this sprint. M5-S2 adds the dependencies here.
6. `mindhead change <name> "<task>"` prints `The task <name> has the new prompt and did not start.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-48: a planned task gets the new prompt` | `src/controller/agent-command/change-task.test.ts` | A task with the status `planned` has the new prompt, and its history has the two prompts. |
| `AGC-48: a started task keeps its prompt` | same | After the status `started`, `change` gives code 1 with the two next steps. The prompt and the history do not change. |
| `AGC-48: a change during the start gives one of the two results` | same | The start and the change run at the same time. Either the attempt has the new prompt, or the change is refused. |

**Acceptance**

```sh
bun test src/controller/agent-command/change-task.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The history keeps the old prompt.
- [ ] No other handler writes the prompt of a task.

**Out of scope.** The start with the new prompt and `--after` (M5-S2).

### M5-S1-T15 Add the demonstration of the agent command

- Size: small
- Depends on: M5-S1-T11, M5-S1-T12, M5-S1-T13, M5-S1-T14
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8
- Files: create `scripts/dev/demo-m5-s1.ts`; change `tests/e2e/agent-command.test.ts`

**Goal.** One script shows a question, an answer, a report and a wait between two agents in real workspaces.

**Steps**
1. Start `mindhead serve` on a temporary `MINDHEAD_HOME`, add the local host and a project from a local repository.
2. Step 1: `mindhead new --name lead "$ mindhead status"` with the scripted harness. Print the JSON from `mindhead read lead`.
3. Step 2: `mindhead say lead` with the line `$ mindhead spawn --name worker '$ mindhead ask "which port?"'`. Wait until `mindhead status --json` has `worker`.
4. Step 3: `mindhead say lead "$ mindhead inbox"`. Print the quote of the question. Then `mindhead say lead '$ mindhead answer worker "3000"'`. Print the terminal of `worker` with `3000`.
5. Step 4: `mindhead say worker '$ mindhead report "ready"'` and `mindhead say lead "$ mindhead wait worker"`. Print the result.
6. Step 5: `mindhead say worker "$ mindhead accept x"`. Print the refusal with the exit code 1. Then remove the two workspaces.
7. Print `STEP <n> OK: <text>` after each step and `M5-S1 DEMO PASSED` as the last line. Exit with 1 at the first step that fails.
8. Add steps 2 to 4 as one test to `tests/e2e/agent-command.test.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-14 AGC-17 AGC-45: two agents in containers exchange a question, an answer and a report` | `tests/e2e/agent-command.test.ts` | The terminal of `worker` shows `3000`, and the terminal of `lead` shows `> ready`. |

**Acceptance**

```sh
bun test tests/e2e/agent-command.test.ts
bun scripts/dev/demo-m5-s1.ts
bun run check
```

Expected: `3 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M5-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script waits for events with a time limit and does not sleep.
- [ ] After the script, no container of the demonstration stays.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| AGC-1 | Do the procedure for the commands whose handlers M5-S2 and M5-S4 add: each `Yes` of table 2 succeeds. | M5-S4 |
| AGC-3 | Run each command of table 2 with success and examine the outputs and the code. | M5-S4 |
| AGC-6 | Drop the answer of each change that M5-S2 and M5-S4 add, for example `spawn`, `retry` and `take`. | M5-S4 |
| AGC-10 | The complete orchestrator guide replaces the stand-in, with each command and a correct example. | M5-S5 |
| AGC-39 | The user of a device comes from a real device session. | M6-S2 |
| AGC-40 | The list comes from the real skill library and the real approvals. | M5-S8 |
| AGC-41 | The search reads the real library and the public repositories of the project. | M5-S8 |
| AGC-42 | The text and the files come from the real library. | M5-S8 |
| AGC-43 | The command starts a real assessment with the selected model. | M5-S9 |
| AGC-48 | The task starts with the new prompt, and `show --history` prints the two prompts. | M5-S2 |
| AGC-49 | All of it. `accept` does not exist before M5-S4. | M5-S4 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S1
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s1.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows the question as a quote and the answer `3000`. Step 4 shows `> ready`. Step 5 shows a refusal. The last line is `M5-S1 DEMO PASSED`.
