# Delivery of text to an agent

Group: As-built
Identifier: DLV

## 1. Purpose

Messages give an agent information through its terminal.
The supervisor uses a delivery record to identify repeats.

## 2. Scope

This specification covers terminal input, the message queue and quotes of agent text.
For the choice of messages from the orchestrator, refer to [Orchestrator supervision](../target/supervision.md).

## 3. Terms

- **Controller**. The Mindhead component that sends requests to a workspace.
- **Supervisor**. The workspace component that operates the terminals.
- **Harness**. The program that runs the agent.
- **Harness prompt**. A request in the terminal that can use the next input as an answer.
- **Delivery identifier**. The value that identifies a delivery to the supervisor.
- **Delivery record**. The list of delivery identifiers and their times in the workspace.
- **Turn**. One cycle of work in the harness.
- **Send now**. The command that sends a message ahead of the queue.
- **Draft**. Text from a person in the terminal that the person did not submit.
- **Prior text**. Text from a delivery that waits for Enter.
- **Mindhead news**. Messages from the controller about tasks and workspaces.

## 4. Requirements

### Delivery identifiers

- **DLV-1** The controller must give each message delivery a delivery identifier.
- **DLV-2** If a person changes the text in a queue entry, the controller must use a new delivery identifier.
- **DLV-3** The supervisor must record the delivery identifier before it writes Enter.
- **DLV-4** If the terminal rejects the Enter key write, the supervisor must restore the previous delivery record in memory.
- **DLV-5** On restart, the supervisor must read the delivery record from `~/.mindhead/typed.json`.
- **DLV-6** If a request repeats an active delivery identifier, the supervisor must wait for the first request to end.
- **DLV-7** If a delivery identifier is in the delivery record, the supervisor must confirm the delivery without a new terminal write.
- **DLV-8** The supervisor must keep up to 500 recent delivery identifiers plus those that the controller asks about.
- **DLV-9** If a check for a record write fails on the first request, the supervisor must withhold Enter.
- **DLV-10** When it retries a request with no answer, the controller must use the same delivery identifier.
- **DLV-11** If a retry without a record write check gets no answer, the controller must mark the queue entry `maybe`.
- **DLV-12** The controller must retry a queue entry with the `maybe` mark only through Send now.

### Terminal input

- **DLV-13** For automatic delivery, the supervisor must wait for the agent to be idle.
- **DLV-14** Before automatic delivery, the supervisor must wait if a draft exists and terminal activity occurred less than 3 minutes ago.
- **DLV-15** If the initial task still waits for terminal input, the supervisor must hold other message deliveries.
- **DLV-16** If the supervisor detects a harness prompt, it must withhold the text unless the person authorizes input at that prompt.
- **DLV-17** The controller must apply the authorization for input at a harness prompt only to the terminal that the authorization identifies.
- **DLV-18** Before a terminal write of text, the supervisor must check the harness prompt status again unless the person authorizes input.
- **DLV-19** Before a terminal write of Enter, the supervisor must check the harness prompt status again unless the person authorizes input.
- **DLV-20** If the supervisor detects the prior text on a retry, it must omit the text write.
- **DLV-21** On retry, if the prompt check passes and the prior text is absent, the supervisor must write the text again.
- **DLV-22** If the supervisor cannot tell if the prior text is present, it must withhold input on a retry without authorization.

### Message queue

- **DLV-23** The controller must keep the queue across a controller restart.
- **DLV-24** The controller must add a new ordinary queue entry after the current entries for that workspace.
- **DLV-25** The controller must put a deferred Send now entry after earlier deferred entries and ahead of ordinary queue entries.
- **DLV-26** If a person uses Send now, the controller must attempt the selected delivery ahead of ordinary queue entries.
- **DLV-27** The controller must send only one automatic delivery request to a workspace at a time.
- **DLV-28** The controller must give priority to the oldest eligible entry between Mindhead news and the head of the queue.
- **DLV-29** For the first attempt, the controller must send all Mindhead news that waits for the workspace in one delivery.
- **DLV-30** On a retry of Mindhead news, the controller must keep the original group of messages.
- **DLV-31** After a confirmed delivery, the controller must hold automatic delivery if the agent is at work on that turn.
- **DLV-32** After a turn starts, the controller must wait for at least 3 seconds of idle status before the next automatic delivery.
- **DLV-33** The controller must remove an automatically delivered queue entry after the supervisor confirms its delivery.
- **DLV-34** If the agent stays idle, the controller must hold automatic delivery for at least 120 seconds after the previous submission.
- **DLV-35** If two eligible entries have the same time, the controller must give Mindhead news priority over the queue entry.

### Quotes and results

- **DLV-36** The controller must remove control characters other than line feeds and tabs from agent text in a Mindhead news quote.
- **DLV-37** The controller must prefix each line of agent text in a Mindhead news quote with `> `.
- **DLV-38** The controller must remove control characters other than line feeds and tabs from the agent status message.
- **DLV-39** For a result of `maybe`, the command line must tell the person to look in the terminal before another attempt.
- **DLV-40** In an agent command quote, the controller must use delimiters longer than any backtick sequence in the command.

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
- A prior line of terminal output can match the end of text without Enter. The supervisor can then press Enter for a different text. See `src/guest/terminals.ts:405` and `docs/SECURITY.md:363`.
