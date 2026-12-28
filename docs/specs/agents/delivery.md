# Delivery

Domain: Agents
Identifier: DLV

## 1. Purpose

Mindhead gives messages to an agent through its terminal.
Delivery controls prevent duplicate submissions and protect input that needs a person's decision.

## 2. Scope

This specification includes terminal input, the message queue and quotes of agent text.
For the selection of Mindhead news for the orchestrator, refer to SUP-19 and SUP-20 of Supervision.
For requests that get no answer, refer to TRN-40 of Transport.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| CLI | The `mindhead` command on the machine of the person. |
| workspace | The containers, the volumes and the network of one agent. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| turn | The work of an agent in response to one input. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| input authorization | The permission of a person for input at a harness prompt. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| delivery record | The list of delivery identifiers, their times and their submission states in the workspace. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| Send now | The command that sends a message before the other messages in the message queue. |
| draft | Text that a person typed in the terminal but did not submit. |
| previous text | Text from a delivery that waits for `Enter`. |
| Mindhead news | Messages from the controller about tasks and workspaces. |
| terminal | The text interface that gives input to a program and shows its output. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| idle | The agent state between turns when the harness is ready for a message. |
| working | The agent state during a turn when the agent does its work. |
| control character | A character that can change how a terminal or display shows text. |
| `maybe` | The mark for a delivery that needs a person to check the terminal before a retry. |
| model | The software that selects actions from instructions and observations. |
| report | The message in which an agent gives its result. |
| volume | A file system that the engine manages and keeps when a container stops. |
| agent status | The agent state together with its status source, its age, its run identifier and its detail text. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| queue entry | One message in a message queue, with its position and delivery data. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| limit try | One request after a usage limit without a known end time, which shows if the limit continues. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| structured source | An event interface or a record of a harness. |

## 4. Concepts

### The harness and its terminal

The harness gives a model access to tools and accepts instructions for the model.
The terminal can be the only interface that the harness offers for new instructions during a session.
For terminal delivery, the supervisor puts a message in the harness input field like a paste.
The supervisor sends `Enter` separately to submit the text.
The task prompt can also use this route if the harness does not accept it at launch.
Other messages can wait for the task prompt to go in first.

The harness can show its own question in the terminal, for example a request for permission to use a tool.
The text or `Enter` can answer that question instead of a new instruction for the model.
A harness prompt can appear after the text but before `Enter`.
An input authorization gives the person control over this risk.
It applies to a specific terminal because a replacement terminal can show a different prompt.

### Delivery identity and retries

The controller gives a delivery an identifier and the supervisor keeps a record in the home volume.
The record can survive a supervisor restart.
If the controller gets no answer, the first request can still be active or the text can already be in the terminal.
A retry with the same identifier lets the supervisor recognize the same delivery.

The record distinguishes an attempt before `Enter` from a confirmed submission.
An interruption between these events can make the result not known.
If the first request cannot save the record, a retry without the record write check can still submit the text.
If that retry gets no answer, the `maybe` mark prevents an automatic repeat.

Text can remain in the input field if the terminal does not receive `Enter`.
On a retry, text still in the field needs only `Enter`.
A second paste can add a duplicate to the same input.
Old terminal output can contain the same text, and a long input can appear in a shorter form.
The input can therefore be present or absent, or its presence is not known.

### Delivery order and delays

An agent is `working` during a turn and returns to `idle` when it is ready for a new message.
A person can have a draft in the terminal even when the agent is `idle`.
A draft stays recent for a set time after the last terminal input from the person.
A pause for a recent draft gives the person time to submit or clear it.
After submission, a delay gives the harness time to show a new turn or to return to `idle`.

A usage limit leaves the agent in the state `limited`, and the harness does not go back to `idle` by itself.
One delivery at the end of the limit, or for a limit try, starts the next turn.
The checks for a harness prompt also apply to this delivery.

### Agents without a structured source

A harness without a structured source gives no dependable signal for the end of a turn.
The state of such an agent stays `unknown`, and a text can answer a question of the harness.
Thus a person looks at the terminal and sends each message.
Messages in the message queue wait until the person selects Send now for one of them.
The input authorization of the person then applies to one message only.

The message queue keeps a sequence of messages for each workspace.
Send now gives one message priority for an immediate try.
If the try cannot go ahead, the message keeps priority over ordinary entries.
Mindhead news competes with the head of the message queue by time.
The time of a batch of news is the time of its oldest message.
If a batch needs a retry, the same group keeps the same delivery identifier.

### Quotes of agent text

Mindhead news can contain text from an agent, for example the agent's report.
Control characters can change the display of this text.
A quote marks each line to separate the agent's words from the controller's words.
Backtick delimiters mark a command quote.
A backtick sequence in the command cannot end a quote with a longer delimiter.

The control character groups for a news quote and an agent status message are:

- `U+0000` through `U+001F`
- `U+007F` through `U+009F`
- `U+2028` through `U+202E`
- `U+2066` through `U+2069`

Line feed is `U+000A` and tab is `U+0009`.

## 5. Requirements

### Delivery identifiers

- **DLV-1** The controller must give each message delivery a delivery identifier.
- **DLV-2** If a person changes the text in a queue entry, the controller must use a new delivery identifier.
- **DLV-3** The supervisor must record the delivery identifier before it writes `Enter`.
- **DLV-4** If the terminal refuses `Enter`, the supervisor must restore the previous delivery record in memory.
- **DLV-5** When it starts again, the supervisor must read the delivery record from the home volume of the workspace.
- **DLV-6** If a request repeats an active delivery identifier, the supervisor must wait for the first request to end.
- **DLV-7** If the delivery record confirms submission, the supervisor must confirm the delivery without a new terminal write.
- **DLV-8** The supervisor must keep all delivery identifiers that the controller asks about and the 500 newest of the other identifiers.
- **DLV-9** If the supervisor cannot save the delivery record on the first request, the supervisor must not write `Enter`.
- **DLV-10** When the controller retries a request that got no answer, the controller must use the same delivery identifier.
- **DLV-11** If a retry without a record write check gets no answer, the controller must mark the entry `maybe`.
- **DLV-12** The controller must retry a queue entry with the `maybe` mark only through Send now.
- **DLV-41** If a retry after supervisor restart finds an unconfirmed attempt, the supervisor must answer "not known" without terminal input.
- **DLV-43** If the supervisor answers "not known", the controller must keep a `maybe` entry in the message queue for the delivery.
- **DLV-44** For a delivery with a record write check, the supervisor must save submission confirmation after `Enter` and before its answer.

### Terminal input

- **DLV-13** For automatic delivery, the supervisor must wait for the agent to be idle, except under DLV-45.
- **DLV-14** If there is a draft and terminal activity occurred less than 3 minutes ago, the supervisor must delay automatic delivery.
- **DLV-15** If the task prompt still waits for terminal input, the supervisor must delay other message deliveries.
- **DLV-45** After a usage limit or for a limit try, the supervisor must accept one automatic delivery in the state `limited`.
- **DLV-16** At a harness prompt or in the agent state `unknown`, the supervisor must not write text or `Enter` without an input authorization.
- **DLV-17** The controller must apply an input authorization only to the terminal that the authorization identifies.
- **DLV-18** Without an input authorization, the supervisor must examine the prompt status and agent state again before it writes the text.
- **DLV-19** Without an input authorization, the supervisor must examine the prompt status and agent state again before it writes `Enter`.
- **DLV-20** If the supervisor detects the previous text on a retry, it must not write the text again.
- **DLV-21** On a retry, if the prompt check passes and previous text is absent, the supervisor must write the text again.
- **DLV-22** If the presence of previous text is not known, the supervisor must not write text or `Enter` without an input authorization.
- **DLV-42** The supervisor must use only evidence from the current terminal input field to confirm that the previous text is present.
- **DLV-46** If a harness has no structured source, the controller must send a message only when a person sends it.
- **DLV-47** If a harness has no structured source, the supervisor must use each input authorization for one message only.
- **DLV-48** The controller must refuse an input authorization from an agent, an orchestrator or an automatic operation.

### Message queue

- **DLV-23** The controller must keep a message queue of up to 100 messages when it starts again.
- **DLV-49** The controller must refuse message 101 of a message queue and a message above 100000 characters, and give the limit.
- **DLV-24** The controller must add a new ordinary queue entry after the current entries for that workspace.
- **DLV-25** The controller must put a deferred Send now entry after earlier deferred entries and before ordinary queue entries.
- **DLV-26** If a person uses Send now, the controller must try the selected delivery before ordinary queue entries.
- **DLV-27** The controller must send only one automatic delivery request to a workspace at a time.
- **DLV-28** Of eligible Mindhead news and an eligible message queue head, the controller must try the older item first.
- **DLV-29** For the first try, the controller must send all Mindhead news that waits for the workspace in one delivery.
- **DLV-30** On a retry of Mindhead news, the controller must keep the original group of messages.
- **DLV-31** If the agent is still in the turn for a confirmed delivery, the controller must not do automatic delivery.
- **DLV-32** After a turn starts, the controller must wait for 3 seconds of idle status before automatic delivery, except under DLV-45.
- **DLV-33** After the supervisor confirms automatic delivery of a message queue entry, the controller must remove that entry.
- **DLV-34** If the agent stays idle, the controller must wait at least 120 seconds after submission before the next automatic delivery.
- **DLV-35** If two eligible entries have the same time, the controller must give Mindhead news priority over the queue entry.

### Quotes and results

- **DLV-36** In a Mindhead news quote, the controller must remove control characters other than line feeds and tabs from agent text.
- **DLV-37** The controller must put `> ` before each line of agent text in a Mindhead news quote.
- **DLV-38** The controller must remove control characters other than line feeds and tabs from the agent status message.
- **DLV-39** For a result of `maybe`, the CLI must tell the person to look in the terminal before a new try.
- **DLV-40** In a command quote, the controller must use delimiters with more backticks than any sequence in the command.

## 6. Verification

### Delivery identifiers

| Requirement | Procedure |
| --- | --- |
| DLV-1, DLV-2 | Add two messages to the message queue. Read their delivery identifiers. Expect different values. Edit the first message. Expect a new delivery identifier for that message. |
| DLV-3, DLV-5, DLV-7, DLV-44 | Submit a message with a record write check. Expect an attempt in the record before `Enter`. Expect a submission confirmation in the record after `Enter` and before the supervisor confirms delivery. Start the supervisor again with the same home volume. Repeat the request. Expect confirmation without another terminal write. |
| DLV-4 | Make the terminal refuse `Enter` after the record write. Send a message. Compare the record in memory with its state before the attempt. Expect the previous data. |
| DLV-6 | Hold the first request before it ends. Repeat its identifier on a second request. Expect the second request to wait for the first request to end. |
| DLV-8 | Submit more than 500 deliveries that the controller does not ask about. Include an older identifier that the controller still asks about. Read the record. Expect that identifier and the newest 500 other identifiers. |
| DLV-9 | Make the home volume refuse a record write. Send a first request. Expect no `Enter`. |
| DLV-10 | Discard the supervisor's answer to a request. Observe the retry. Expect the original delivery identifier. |
| DLV-11, DLV-12, DLV-39 | Make the first record write fail. Discard the answer to the retry without the record write check. Expect a `maybe` entry. Expect the CLI to tell the person to look in the terminal before a new try. Leave the agent idle. Expect no automatic retry. Select Send now. Expect a retry when the terminal can accept it. |
| DLV-41, DLV-43 | Stop the supervisor after the record write and before `Enter`. Start the supervisor again with the same home volume. Repeat the request. Expect the answer "not known" without terminal input. Expect a `maybe` entry in the message queue. |

### Terminal input

| Requirement | Procedure |
| --- | --- |
| DLV-13, DLV-14 | Request automatic delivery to a `working` agent. Expect no terminal input. Type a draft without `Enter`. Set the agent to `idle`. Expect no automatic input for 3 minutes after the last terminal activity. Expect delivery after the 3 minutes if no other condition prevents it. |
| DLV-15 | Hold the task prompt before terminal submission. Request delivery of another message. Expect the other message to wait. |
| DLV-45 | Stop an agent with a usage limit. Add two messages to the message queue. Expect no terminal input during the limit. End the limit. Expect one delivery in the state `limited`. Expect the second message after the next turn. Repeat with an open harness prompt. Expect no text. |
| DLV-16, DLV-17 | Show a harness prompt. Send a message without input authorization. Expect no text. Repeat with the agent state `unknown`. Authorize input to that terminal. Replace the terminal with one that also shows a harness prompt. Repeat the delivery with the original authorization. Expect no text in the replacement terminal. |
| DLV-18 | Request delivery without input authorization. Open a harness prompt after the first prompt check and before the supervisor writes the text. Expect no text. Repeat with the agent state `unknown`. |
| DLV-19 | Request delivery without input authorization. Open a harness prompt after the supervisor writes the text and before it writes `Enter`. Expect no `Enter`. Repeat with the agent state `unknown`. |
| DLV-20, DLV-21, DLV-22, DLV-42 | Open a harness prompt after the text to stop delivery before `Enter`. Remove the harness prompt. Retry without input authorization with the previous text still in the input field. Expect only `Enter`. Repeat with an empty input field and a copy of the previous text in old output. Expect a new paste before `Enter`. Repeat with an input field that cannot show if the previous text is present. Expect no text or `Enter`. |
| DLV-46, DLV-47 | Start a harness without a structured source. Add two messages to the message queue. Expect no terminal input. Select Send now with an input authorization for the first message. Expect only this message in the terminal. Expect the second message to wait for its own input authorization. |
| DLV-48 | Open a harness prompt. Send an input authorization from the agent, from its orchestrator and from the agent that started the workspace. Expect a refusal each time and no terminal input. |

### Message queue

| Requirement | Procedure |
| --- | --- |
| DLV-23, DLV-24 | Keep the agent busy. Add two ordinary messages in sequence. Start the controller again. Expect both entries in the original order. |
| DLV-23, DLV-49 | Keep the agent busy. Add 100 messages, one of them with 100000 characters. Expect 100 entries. Add one more message. Expect a refusal that gives the limit of 100 and the same 100 entries. Delete one entry. Add a message with 100001 characters. Expect a refusal that gives the limit of 100000. Start the controller again. Expect the same entries. |
| DLV-25, DLV-26 | Create an earlier deferred Send now entry and two ordinary entries. Select Send now for the second ordinary entry. Hold it at a harness prompt. Expect the try before any ordinary entry. Expect the deferred entry after the earlier deferred entry and before the first ordinary entry. |
| DLV-27 | Hold one automatic request open. Make another message and Mindhead news eligible for the same workspace. Expect no second automatic request before the first one ends. |
| DLV-28, DLV-35 | Make Mindhead news and the head of the message queue eligible at the same time. Give them different times of entry. Expect the older item first. Repeat with the same time of entry for both items. Expect Mindhead news first. |
| DLV-29, DLV-30 | Make several news messages wait for one workspace. Observe the first request. Expect one delivery with all the messages. Discard the answer. Add another news message. Expect the retry to contain the original group only. |
| DLV-31, DLV-32, DLV-33 | Confirm an automatic delivery and mark the agent `working` for that turn. Expect removal of the confirmed entry. Expect no new automatic delivery during the turn. Set the agent to `idle`. Expect no new automatic delivery for at least 3 seconds. |
| DLV-34 | Confirm a submission with another message in the message queue. Keep the agent `idle` after submission. Expect no new automatic delivery for at least 120 seconds after submission. |

### Quotes

| Requirement | Procedure |
| --- | --- |
| DLV-36, DLV-37, DLV-38 | Use agent text with a tab and a line feed. Add a character from each control character group. Send the text in a report and an agent status message. Examine the news quote and the status message. Expect only the line feed and the tab to remain from the control character groups. Expect `> ` before each line of the quote. |
| DLV-40 | Make a harness prompt show a command with a sequence of three backticks. Examine the command quote. Expect a delimiter of at least four backticks on each side. |
