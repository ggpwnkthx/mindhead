# Delivery of text to an agent

Group: As-built
Identifier: DLV

## 1. Purpose

Messages give an agent information through its terminal.
The supervisor uses a delivery record to identify repeats.

## 2. Scope

This specification includes terminal input, the message queue and quotes of agent text.
For the selection of Mindhead news for the orchestrator, refer to `target/supervision.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| CLI | The `mindhead` command on the machine of the person. |
| workspace | The containers, the volumes and the network of one agent. |
| store | The database in which the controller keeps its records. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| turn | The work of an agent in response to one input. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| input authorization | The permission of a person for input at a harness prompt. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| delivery record | The list of delivery identifiers and their times in the workspace. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| Send now | The command that sends a message before the other messages in the message queue. |
| draft | Text that a person typed in the terminal but did not submit. |
| previous text | Text from a delivery that waits for Enter. |
| Mindhead news | Messages from the controller about tasks and workspaces. |

## 4. Requirements

### Delivery identifiers

- **DLV-1** The controller must give each message delivery a delivery identifier.
- **DLV-2** If a person changes the text in a queue entry, the controller must use a new delivery identifier.
- **DLV-3** The supervisor must record the delivery identifier before it writes Enter.
- **DLV-4** If the terminal does not accept Enter, the supervisor must put back the previous delivery record in memory.
- **DLV-5** On restart, the supervisor must read the delivery record from `~/.mindhead/typed.json`.
- **DLV-6** If a request repeats an active delivery identifier, the supervisor must wait for the first request to end.
- **DLV-7** If a delivery identifier is in the delivery record, the supervisor must confirm the delivery without a new terminal write.
- **DLV-8** The supervisor must keep the newest 500 delivery identifiers and all those that the controller asks about.
- **DLV-9** If the supervisor cannot save the delivery record on the first request, it must not write Enter.
- **DLV-10** When the controller sends a request with no answer again, it must use the same delivery identifier.
- **DLV-11** If a retry without a check of the record write gets no answer, the controller must mark the queue entry `maybe`.
- **DLV-12** The controller must retry a queue entry with the `maybe` mark only through Send now.

### Terminal input

- **DLV-13** For automatic delivery, the supervisor must wait for the agent to be idle.
- **DLV-14** If a draft exists and terminal activity occurred less than 3 minutes ago, the supervisor must delay automatic delivery.
- **DLV-15** If the task prompt still waits for terminal input, the supervisor must delay other message deliveries.
- **DLV-16** If the supervisor detects a harness prompt, it must not write the text without an input authorization.
- **DLV-17** The controller must apply an input authorization only to the terminal that the input authorization identifies.
- **DLV-18** Without an input authorization, the supervisor must examine the harness prompt status again before it writes the text.
- **DLV-19** Without an input authorization, the supervisor must examine the harness prompt status again before it writes Enter.
- **DLV-20** If the supervisor detects the previous text on a retry, it must not write the text again.
- **DLV-21** On a retry, if the prompt check passes and the previous text is absent, the supervisor must write it again.
- **DLV-22** If the presence of the previous text is unknown, the supervisor must not write without an input authorization.

### Message queue

- **DLV-23** The controller must keep the message queue when the controller starts again.
- **DLV-24** The controller must add a new ordinary queue entry after the current entries for that workspace.
- **DLV-25** The controller must put a deferred Send now entry after earlier deferred entries and before ordinary queue entries.
- **DLV-26** If a person uses Send now, the controller must try the selected delivery before ordinary queue entries.
- **DLV-27** The controller must send only one automatic delivery request to a workspace at a time.
- **DLV-28** The controller must give priority to the oldest eligible entry between Mindhead news and the head of the message queue.
- **DLV-29** For the first try, the controller must send all Mindhead news that waits for the workspace in one delivery.
- **DLV-30** On a retry of Mindhead news, the controller must keep the original group of messages.
- **DLV-31** After a confirmed delivery, the controller must not do automatic delivery if the agent is at work on that turn.
- **DLV-32** After a turn starts, the controller must wait for at least 3 seconds of idle status before the next automatic delivery.
- **DLV-33** After the supervisor confirms an automatic delivery, the controller must remove the queue entry.
- **DLV-34** If the agent stays idle, the controller must not do automatic delivery for at least 120 seconds after the previous submission.
- **DLV-35** If two eligible entries have the same time, the controller must give Mindhead news priority over the queue entry.

### Quotes and results

- **DLV-36** The controller must remove control characters other than line feeds and tabs from agent text in a Mindhead news quote.
- **DLV-37** The controller must put `> ` before each line of agent text in a Mindhead news quote.
- **DLV-38** The controller must remove control characters other than line feeds and tabs from the agent status message.
- **DLV-39** For a result of `maybe`, the CLI must tell the person to look in the terminal before a new try.
- **DLV-40** When it quotes a command of an agent, the controller must use delimiters longer than each backtick sequence in it.

## 5. Verification

| Requirement | Test |
| --- | --- |
| DLV-1 | `tests/unit/delivery.test.ts:307` |
| DLV-2 | `tests/unit/delivery.test.ts:307` |
| DLV-3 | `tests/unit/delivery.test.ts:538` |
| DLV-4 | No test |
| DLV-5 | `tests/unit/delivery.test.ts:574` |
| DLV-6 | `tests/unit/delivery.test.ts:169` |
| DLV-7 | `tests/unit/delivery.test.ts:199` |
| DLV-8 | `tests/unit/delivery.test.ts:548`, `tests/unit/delivery.test.ts:574` |
| DLV-9 | `tests/unit/delivery.test.ts:538` |
| DLV-10 | `tests/unit/delivery.test.ts:231`, `tests/unit/delivery.test.ts:264` |
| DLV-11 | `tests/unit/delivery.test.ts:500`, `tests/unit/delivery.test.ts:931` |
| DLV-12 | `tests/unit/delivery.test.ts:500` |
| DLV-13 | `tests/unit/at-prompt.test.ts:404` |
| DLV-14 | `tests/unit/at-prompt.test.ts:404` |
| DLV-15 | `tests/unit/delivery.test.ts:858` |
| DLV-16 | `tests/unit/at-prompt.test.ts:364` |
| DLV-17 | `tests/unit/delivery.test.ts:774` |
| DLV-18 | `tests/unit/at-prompt.test.ts:364`, `tests/unit/at-prompt.test.ts:404` |
| DLV-19 | `tests/unit/at-prompt.test.ts:424` |
| DLV-20 | `tests/unit/delivery.test.ts:1010` |
| DLV-21 | `tests/unit/at-prompt.test.ts:444` |
| DLV-22 | `tests/unit/delivery.test.ts:1017` |
| DLV-23 | `tests/unit/queue.test.ts:377` |
| DLV-24 | `tests/unit/queue.test.ts:127` |
| DLV-25 | `tests/unit/delivery.test.ts:801` |
| DLV-26 | `tests/unit/queue.test.ts:294` |
| DLV-27 | `tests/unit/queue.test.ts:200` |
| DLV-28 | `tests/unit/queue.test.ts:200` |
| DLV-29 | `tests/unit/queue.test.ts:252` |
| DLV-30 | `tests/unit/delivery.test.ts:264` |
| DLV-31 | `tests/unit/queue.test.ts:42`, `tests/unit/queue.test.ts:200` |
| DLV-32 | `tests/unit/queue.test.ts:42` |
| DLV-33 | `tests/unit/delivery.test.ts:169` |
| DLV-34 | `tests/unit/queue.test.ts:76` |
| DLV-35 | No test |
| DLV-36 | `tests/unit/orchestrator.test.ts:136` |
| DLV-37 | `tests/unit/orchestrator.test.ts:136` |
| DLV-38 | `tests/unit/at-prompt.test.ts:147` |
| DLV-39 | `tests/unit/tasks-cli.test.ts:143` |
| DLV-40 | `tests/unit/signalled.test.ts:231` |

## 6. Sources

| Requirement | Source |
| --- | --- |
| DLV-1 | `src/core/workspaces.ts:1172`, `src/core/workspaces.ts:1181`, `src/core/workspaces.ts:1232`, `src/core/workspaces.ts:1260`, `src/core/messenger.ts:74`, `src/core/queue.ts:463` |
| DLV-2 | `src/core/queue.ts:111`, `src/core/queue.ts:115`, `src/core/names.ts:32`, `src/core/names.ts:37` |
| DLV-3 | `src/guest/deliveries.ts:56`, `src/guest/terminals.ts:308`, `src/guest/supervisor.ts:323`, `src/guest/supervisor.ts:340` |
| DLV-4 | `src/guest/terminals.ts:310`, `src/guest/deliveries.ts:63` |
| DLV-5 | `src/guest/supervisor.ts:177`, `src/guest/deliveries.ts:29` |
| DLV-6 | `src/guest/deliveries.ts:46` |
| DLV-7 | `src/guest/deliveries.ts:49`, `src/guest/supervisor.ts:340` |
| DLV-8 | `src/guest/deliveries.ts:18`, `src/guest/deliveries.ts:59`, `src/guest/deliveries.ts:73` |
| DLV-9 | `src/core/workspaces.ts:1242`, `src/guest/deliveries.ts:52`, `src/guest/deliveries.ts:60`, `src/guest/terminals.ts:309` |
| DLV-10 | `src/core/workspaces.ts:1187`, `src/core/queue.ts:350`, `src/core/queue.ts:463`, `src/core/messenger.ts:67`, `src/core/messenger.ts:74` |
| DLV-11 | `src/core/workspaces.ts:1187`, `src/core/workspaces.ts:1242`, `src/core/queue.ts:347`, `src/core/messenger.ts:81` |
| DLV-12 | `src/core/queue.ts:151` |
| DLV-13 | `src/guest/supervisor.ts:413` |
| DLV-14 | `src/guest/supervisor.ts:416`, `src/guest/terminals.ts:19`, `src/guest/terminals.ts:180`, `src/guest/terminals.ts:198`, `src/guest/terminals.ts:212` |
| DLV-15 | `src/guest/supervisor.ts:313`, `src/guest/supervisor.ts:416` |
| DLV-16 | `src/guest/supervisor.ts:318`, `src/guest/supervisor.ts:416`, `src/core/workspaces.ts:1256` |
| DLV-17 | `src/core/workspaces.ts:1156`, `src/core/workspaces.ts:1179` |
| DLV-18 | `src/guest/terminals.ts:291`, `src/guest/supervisor.ts:318`, `src/guest/supervisor.ts:416`, `src/shared/prompt.ts:14` |
| DLV-19 | `src/guest/terminals.ts:304`, `src/guest/terminals.ts:309`, `src/guest/supervisor.ts:318`, `src/guest/supervisor.ts:420` |
| DLV-20 | `src/guest/terminals.ts:286` |
| DLV-21 | `src/guest/terminals.ts:286` |
| DLV-22 | `src/guest/terminals.ts:286`, `src/guest/supervisor.ts:323`, `src/guest/supervisor.ts:420` |
| DLV-23 | `src/core/queue.ts:86`, `src/core/queue.ts:106`, `src/core/store.ts:58`, `src/core/store.ts:72` |
| DLV-24 | `src/core/queue.ts:103`, `src/core/queue.ts:505` |
| DLV-25 | `src/core/queue.ts:323`, `src/core/queue.ts:332`, `src/core/workspaces.ts:1176` |
| DLV-26 | `src/core/queue.ts:271`, `src/core/queue.ts:299` |
| DLV-27 | `src/core/queue.ts:409`, `src/core/queue.ts:443`, `src/core/queue.ts:459` |
| DLV-28 | `src/core/queue.ts:409`, `src/core/queue.ts:454`, `src/core/messenger.ts:70` |
| DLV-29 | `src/core/messenger.ts:65`, `src/core/messenger.ts:78` |
| DLV-30 | `src/core/messenger.ts:65`, `src/core/messenger.ts:78` |
| DLV-31 | `src/core/queue.ts:418`, `src/core/queue.ts:445`, `src/core/queue.ts:467` |
| DLV-32 | `src/core/queue.ts:67`, `src/core/queue.ts:445` |
| DLV-33 | `src/core/queue.ts:463` |
| DLV-34 | `src/core/queue.ts:69`, `src/core/queue.ts:445` |
| DLV-35 | `src/core/queue.ts:409`, `src/core/queue.ts:458` |
| DLV-36 | `src/core/messenger.ts:112`, `src/core/orchestrators.ts:709` |
| DLV-37 | `src/core/messenger.ts:115`, `src/core/orchestrators.ts:709` |
| DLV-38 | `src/core/untrusted.ts:26`, `src/core/untrusted.ts:128`, `src/shared/plain.ts:2` |
| DLV-39 | `src/shared/sent.ts:5`, `src/shared/sent.ts:8` |
| DLV-40 | `src/shared/signals.ts:245`, `src/shared/quote.ts:16` |

## 7. Open items

- Claude Code prompt detection depends on text and layout on the terminal screen. A change to that text or layout can hide a prompt. See `src/guest/status.ts:469` and `src/guest/status.ts:495`.
- A supervisor failure between the record write and Enter can leave a delivery record for text without Enter. See `src/guest/deliveries.ts:56` and `src/guest/terminals.ts:309`.
- An earlier line of terminal output can match the end of text without Enter. The supervisor can then press Enter for a different text. See `src/guest/terminals.ts:405` and `docs/SECURITY.md:363`.
