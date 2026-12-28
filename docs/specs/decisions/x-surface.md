# Decisions: interfaces and window

This file records the decisions of the project for the specifications of the interfaces and of the window.
The first column gives the number of the open item, or the number of the decision with `D-`.
A decision without a number is about a subject that no specification included.

## 1. Contradictions between specifications

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 4 | Force is a loss confirmation. Only a person can give it, through a client. An agent request with a loss confirmation gets a refusal. | Decision of the project owner. Design rule 4. | CLI-54, CLI-55, CLI-19, API-55, API-56, AGC-50, AGC-51 |
| 5 | If the snapshot of a retry fails, the old workspace stays and the new attempt starts in a new workspace. The orchestrator and the person get the name and the cause. | Decision of the project owner | Section 4 and the procedure for AGC-31 of Agent command |
| 95 | A workspace without a route stays `running`. The window shows a separate network fault with its own word and shape, and an Inbox entry. | Decision of the project owner | CLS-50, CLS-51, table 2 of Navigation, table 16 of Server interface |
| 96 | An adopted workspace shows "Adopted" and its container state, and no agent state. | Decision of the project owner | CLS-52, CLS-53 |
| 97 | The CLI names the default network mode `public`, offers `allowlist` with the usual names and sets `open` only for an explicit option. | Decision of the project owner. Design rule 3. | CLI-61, CLI-62 |
| 98 | `host lost` and `host.lost` give the loss confirmation for a host. The controller keeps a removal record for each workspace. | Decision of the project owner | CLI-56, DAT-30, tables 5 and 6 of Server interface, table 8 of Data model |
| 99 | A host without seccomp gives the error `seccomp-absent`. | Decision of the project owner | API-53 |
| 101 | Each operation of a person has a command. Tables 9 and 10 of Command line add them, and four operations of the display have none. | Decision of the project owner | CLI-56 to CLI-60, CLI-63 to CLI-67, API-40 |
| 102 | The store keeps the seen marks. The local storage keeps only view preferences and text that is not sent. | Decision of the project owner | DAT-41, NAV-47, NAV-52, NAV-57 to NAV-61 |
| 103 | The checkpoint before the undo of a change is an undo point. | Decision of the project owner | REV-15, REV-16, REV-18, LNK-29 |
| 104 | The controller also speaks the protocol version of the release before it. It refuses an older supervisor and tells the person to start the workspace again. | Decision of the project owner | LNK-38, LNK-39, LNK-40 |
| 201 | Demo mode has a server token of its own and no exception from the token rules. The link gives access through a sign-in code, because a token must not be in an address. | Decision of the project owner. The rules for the token in Threat model and Components. | DMO-35, DMO-36, DMO-37 |

## 2. Command line and Server interface

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 164 | Only the option `--json` starts program mode. | Recommendation of the item | CLI-51 |
| 165 | The exit code is `0` for a success, `1` for a failure, `2` for a result that is not known and `3` for a wait. `run` passes on the code of its command. | Recommendation of the item, with the code `3` as an addition. A script must not send a message again that waits in the queue. | CLI-43, CLI-52 |
| 166 | Without a terminal, the CLI makes a confirmation request in the Inbox. The person confirms or refuses it, and it ends after 24 hours without an effect. | Recommendation of the item. Design rules 3, 4 and 11. | CLI-53, API-51, API-52, table 6 of Data model |
| 167 | The limits are 120 calls in one second for each client, and 10 code exchanges in one minute for each source address. | Recommendation of the item | API-33, API-58 |
| 168 | One separate call gives the API versions. Each later request names the selected version. | Recommendation of the item | API-19, API-57 |
| 169 | The server supports two successive API versions. | Recommendation of the item | API-46 |
| 170 | The controller keeps an operation identifier for 30 days and refuses an older one by the time in it. | Recommendation of the item. Design rule 5. | API-47, API-48 |
| 253 | Server interface has a table with the parameters and the result fields of each method. Each release also has a description for programs, which the tests compare with the tables. | Order of the project. Item 253 recommends only the description. Interfaces of comparable tools have the two. | API-49, API-50 |
| 222 | Server interface has the one list of error codes and the fields of an error. A code keeps its meaning. | Recommendation of the item. Usual rule of public interfaces. | API-53, API-54 |
| D-39 | Confirmed. `unarchive` removes only the archived mark. | Least surprise: no start without a command | CLI-18 |
| D-40 | Confirmed by the decision for item 100. | Decision of the project owner | CLI-14 |
| D-43 | Confirmed. The status is `500` and the field `outcome` tells the result. | Design rule 2 | API-12, API-38, API-53 |
| D-44 | Confirmed. The command is `device forget`. | A person must be able to correct an identity | CLI-67, API-40 |
| D-51 | Confirmed. | Each setting needs an option | No change in these files |
| D-54 | Confirmed. | Practice of continuous integration services: a receipt, then a state | API-41 |
| D-55 | Confirmed. The method `effect.get` gives the effect and its identifier. | Design rule 4 | API-45, API-56, CLI-48 |

## 3. Agent command, Link messages and Data model

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 171 | The default wait is 90 seconds. | Recommendation of the item | AGC-47 |
| 172 | The exit code `2` tells that the result is not known. | Recommendation of the item | AGC-5 |
| 173 | The command `change` gives a new prompt or new dependencies to a task that did not start. | Recommendation of the item | AGC-48, table 2 of Agent command, `agent.change` |
| 174 | `accept --no-merge` operates only if the orchestrator branch has all changes of the task. | Recommendation of the item. Design rule 4. | AGC-29, AGC-49 |
| 175 | An agent request has a limit of 60 seconds. `agent.take`, `agent.accept`, `agent.publish` and `agent.sync` have 600 seconds. | Recommendation of the item | LNK-4 and the catalog of Link messages |
| 176 | `hello` has one list from each end with the supported and the necessary functions. | Recommendation of the item | LNK-37 |
| 177 | After a gap, the controller opens a new link and sends `hello`. | Recommendation of the item | LNK-24 |
| 178 | The message `agent.got` confirms a report. | Recommendation of the item | LNK-36 |
| 179 | A host name has 1 to 100 characters. Two names must differ in more than capital letters. | Recommendation of the item | DAT-1, DAT-40 |
| 180 | A removal record stays until a person deletes it. The deletion of its saved work needs a loss confirmation. | Recommendation of the item. Design rule 4. | DAT-37, DAT-38 |
| 181 | Messages and operations have identifiers of 32 hexadecimal digits. An operation identifier starts with its time. | Recommendation of the item. The time lets the controller refuse an old identifier. | DAT-39, table 1 of Data model |
| D-5 | Confirmed, with an undo point in the place of the checkpoint. | Decision for item 103 | LNK-29, REV-15, REV-16 |
| D-21 | Confirmed. | Least access | AGC-1, AGC-44 |
| D-31 | Confirmed. | One limit for two specifications | Table 1 of Data model |
| D-56 | Confirmed. The copy of the own words obeys the same time as the kept text. | The history explains the work after the removal | DAT-30, table 8 of Data model |
| D-57 | Confirmed. | Design rule 1 | DAT-33 |

## 4. Client state and Chat

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 83 | The reference workload has 60 workspaces, 240 tasks and 2 windows. | Recommendation of the item | CLS-38, CLS-39 |
| 84 | The limits are 100 KiB in one second for each window, 250 ms to the display and 100 ms to the response. | Recommendation of the item | CLS-38, CLS-39 |
| 85 | The display budget is 4 ms of each frame. At most 256 KiB of output wait for each terminal view. | Recommendation of the item | CLS-24, CLS-25 |
| 86 | The retry intervals are 1, 2, 4 and 8 seconds, and then always 10 seconds. | Recommendation of the item | CLS-10 |
| 87 | The window detects a silent connection in 15 seconds. The server sends its revision at least each 5 seconds. | Recommendation of the item. Three lost messages show a failure. | CLS-15, CLS-48 |
| 88 | The server keeps the updates of 5 minutes, up to 8 MiB, and gives a full state after that. | Recommendation of the item. Design rule 11. | CLS-7, CLS-49 |
| 89 | The window uses notices for each file, and periodic checks for files without a source of notices. | Recommendation of the item | CLS-54, CLS-55 |
| 90 | The window reads a changed file again in 2 seconds, or in 10 seconds for a hidden tab. | Recommendation of the item | CLS-29 |
| 45, 91 | The window uses short words for a person. "Cannot be reached" replaces the short form of the item. An agent that ended has the words "Agent ended". | Recommendation of the items. The text rules of the specifications. | CLS-42, CLS-43, CLS-50 |
| Signs | Each state of a workspace, a host and an agent has a word, a shape and a color. The color never tells something alone. | WCAG, use of color. Practice of continuous integration services and git hosts. | CLS-50, tables 1 and 2 of Client state |
| 232 | The window has one language in the first complete case: English. | Recommendation of the item | CLS-56 |
| Format of messages | The chat shows a small safe set of Markdown forms and shows HTML and images as characters. It gets no remote data. | Design rule 9. Practice of git hosts, with a smaller set. | CHT-44 to CHT-52 |
| Record of a harness | The supervisor reads the structured record line by line, with limits for its size and its fields. It never uses the terminal screen for the chat. | Design rules 8, 9 and 11 | CHT-35 to CHT-43 |
| D-6 | Confirmed. | A full state for each change is too large | CLS-1, CLS-2 |
| D-10 | Confirmed. | One request at a time keeps the sequence | CHT-2, CHT-6 |

## 5. Preview, Navigation and Review

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 38 | Each preview has a host name of its own below `localhost`. If the name does not resolve, the preview proxy passes only the cookies of the workspace server. The window never shows the forward itself. | Recommendation of the item | PRV-18, PRV-37, PRV-40, PRV-42, PRV-43 |
| 237 | The address of a preview has a secret value of 128 random bits, and the proxy refuses requests without it. | Recommendation of the item | PRV-40, PRV-41 |
| Screenshot editor | A person draws on a picture, blacks out parts and sends it with a description in words. The window replaces the pixels before the picture leaves the window. | Design rules 9 and 11. WCAG, use of a keyboard. | PRV-34, PRV-35, PRV-44 to PRV-52 |
| 182 | The needs list shows the groups of table 2 in sequence, with the oldest entry first in each group. | Recommendation of the item | NAV-14 |
| 183 | A notification has the name of the agent and the type of the entry. A setting adds the first 100 characters of the question. | Recommendation of the item | NAV-53, NAV-54 |
| 184 | A separate setting gives notifications for completed turns. It is off at the start. | Recommendation of the item | NAV-55 |
| 185 | Only an open window sends notifications. | Recommendation of the item | NAV-56 |
| 187 | The needs list shows a loss of contact immediately, but counts it only after 5 minutes. | Recommendation of the item | NAV-50, NAV-51 |
| 188 | The window reads the diff of one file at a time. The full diff has no limit, and one file has a limit of 4 MiB. | Recommendation of the item. Design rule 11 needs a limit for one file. | REV-11, REV-51, REV-52 |
| 189 | If the origin gives no answer, the window shows this and the person decides about the move of the branch. | Recommendation of the item | REV-32, REV-57 |
| 190 | A test run has a limit of 10 minutes. A project can set 1 to 60 minutes. | Recommendation of the item | REV-36, REV-53 |
| 191 | A result has at most 500 tests, failed ones first, and the last 32 KiB of output. | Recommendation of the item | REV-54 |
| 192 | Tests run only in the workspace of the agent in the first complete case. The window tells the source of a result. | Recommendation of the item for the first version. The tests in a new workspace before an acceptance come later. | REV-55 |
| 193 | One control starts the same tests for all agents of a comparison. | Recommendation of the item | REV-56 |
| D-36 | Confirmed. | Design rule 11 | REV-3, REV-41, LNK-33 |
| D-41 | Confirmed. | Design rule 10 | NAV-13 |
| D-52 | Confirmed. Confirmation requests, network faults, failed schedule runs and usage limits also have entries. | Design rule 10 | NAV-10, table 2 of Navigation |

## 6. Search and Demo mode

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 194 | The controller keeps the text of a removed workspace for 90 days. A setting can change this from 0 to 3650 days. | Recommendation of the item | SRC-12, SRC-51 |
| 195 | After each completed turn, the controller gets the own words and stores them. It keeps 16 MiB for each workspace and 1 GiB for all. | Recommendation of the item. The controller asks for the words, because the supervisor sends no other requests than those of agents. | SRC-5, SRC-48 to SRC-50, `search.words` |
| 196 | The controller keeps all messages of a workspace up to 5 MiB. | Recommendation of the item | SRC-10 |
| 197 | The search does not examine tool calls or their output. | Recommendation of the item | Section 4.1 of Search |
| 198 | The search and the chat use the same readers for the same harnesses. | Recommendation of the item | SRC-52 |
| Search in files | The search in the files of a repository is not in the first complete case. | Design rule 15 | Section 2 of Search |
| 199 | Demo mode is for tests and also for a new person. | Recommendation of the item | Section 4.1 of Demo mode |
| 200 | Terminals and conversations are recorded data after a secret scan. All other data is generated. | Recommendation of the item | DMO-27, DMO-40 |
| 202 | All values of demo mode in the browser have names that start with `demo-`. | Recommendation of the item | DMO-10, DMO-38 |
| 203 | A terminal shows the typed characters, and a message after Enter. | Recommendation of the item | DMO-25, DMO-39 |
| D-35 | Confirmed. | Design rule 11 | SRC-14 to SRC-17 |
| D-42 | Confirmed. | One product with one server | DMO-13 to DMO-17 |

## 7. New terms

The glossary does not have these terms:

- confirmation request: an operation that waits in the Inbox until a person confirms or refuses its effect
- helper: a second agent that a harness starts in the same container for a part of its work
- long identifier: a text of 32 hexadecimal digits that identifies a message or an operation
- network fault: the condition of a workspace that runs but has no route to its network
- screenshot editor: the part of the window in which a person draws on a picture before it goes to an agent
- sign: a word, a shape and a color that together show one state
- tool call: one use of a tool by an agent, with its input and its result.

The definition of `undo point` changed: the checkpoint that the supervisor makes immediately before a restore or the undo of a change.

## 8. Changes that other specifications need

- Projects: table 1 needs the time limit of a test run, with a default of 10 minutes and a range of 1 to 60. Table 2 needs the time for the text of removed workspaces, with a default of 90 days.
- Transport: TRN-30 needs the protocol version of the release before.
- Components: CMP-17 needs the text that is not sent. CMP-12 and CMP-13 lose their exception for demo mode.
- Snapshot: the definition of an undo point, SNP-43 and SNP-44 must include the undo of a change.
- Orchestrator guide: it needs the command `change` and the limit of `accept --no-merge`.
- Installation: it refers to CLI-1 to CLI-50. The catalog now has CLI-1 to CLI-67, with the names of the new commands.
- Accessibility: it refers to CLS-41 to CLS-47 for the words of states. CLS-50 to CLS-53 also apply.
- Diagnostics: DGN-19 can refer to tables 27 and 28 of Server interface.
