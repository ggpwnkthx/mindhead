# Specifications

These specifications tell you what Mindhead must do.
They use ASD-STE100 Simplified Technical English.

Each specification is complete without the source code.
A specification does not refer to a file of the project.
If a requirement needs a concept, the specification gives a description of that concept.

## Specifications in this directory

A directory contains the specifications of one domain.

| Domain | Specification | Prefix | Subject |
| --- | --- | --- | --- |
| Isolation | [Containers](isolation/containers.md) | ISO | The containers of a workspace and the audit |
| Isolation | [Nested engine](isolation/nested-engine.md) | NST | The engine that a workspace has for its own use |
| Isolation | [Network access](isolation/network-access.md) | EGR | The destinations that a workspace can connect to |
| Hosts | [Transport](hosts/transport.md) | TRN | Commands to a host and the frame protocol |
| Hosts | [Engine results](hosts/engine-results.md) | ENG | The results of engine commands |
| Workspaces | [Lifecycle](workspaces/lifecycle.md) | LFC | The states of a workspace |
| Workspaces | [Snapshot](workspaces/snapshot.md) | SNP | The snapshot before a removal, and checkpoints |
| Controller | [Components](controller/components.md) | CMP | The controller, the supervisor and the window |
| Controller | [Store](controller/store.md) | STO | The store and the owner of a workspace |
| Agents | [Delivery](agents/delivery.md) | DLV | The delivery of text to an agent |
| Agents | [Logins](agents/logins.md) | LGN | Accounts, keys and renewal |
| Orchestration | [Supervision](orchestration/supervision.md) | SUP | How Mindhead monitors the tasks of an orchestrator |
| Orchestration | [Orchestrator guide](orchestration/orchestrator-guide.md) | GDE | The instructions for the orchestrator |
| Window | [Client state](window/client-state.md) | CLS | The state in the window and its connections |
| Window | [Chat](window/chat.md) | CHT | The chat view |
| Window | [Preview](window/preview.md) | PRV | The preview and its bridge |
| Quality | [Tests](quality/testing.md) | TST | The tests and the status page of the project |
| Product | [Product definition](product/definition.md) | PRD | The purpose, the users, the use cases and the limits of the product |
| Product | [Threat model](product/threat-model.md) | THR | The assets, the adversaries and the trust boundaries |
| Product | [Installation](product/installation.md) | INS | Installation, upgrade, backup and removal of Mindhead |
| Hosts | [Hosts](hosts/hosts.md) | HST | How a person adds, examines and removes a host |
| Hosts | [Images](hosts/images.md) | IMG | The images of workspaces and how the controller builds them |
| Workspaces | [Git flow](workspaces/git-flow.md) | GIT | The mirror, branches, publication and git hosts |
| Workspaces | [Ports](workspaces/ports.md) | PRT | Ports of a workspace on the machine of the person |
| Workspaces | [Devices](workspaces/devices.md) | DEV | Serial devices that a workspace can use |
| Controller | [Projects](controller/projects.md) | PRJ | Projects, settings and secrets |
| Agents | [Harnesses](agents/harnesses.md) | HRN | Harness definitions, versions and models |
| Agents | [Agent status](agents/agent-status.md) | AST | How Mindhead knows what an agent does |
| Agents | [Usage](agents/usage.md) | USG | The use of model services and their limits |
| Agents | [Skills](agents/skills.md) | SKL | The skill library, public skills and their assessment |
| Agents | [Prompts](agents/prompts.md) | TPL | Templates, saved commands and schedules |
| Interfaces | [Command line](interfaces/command-line.md) | CLI | The commands of a person |
| Interfaces | [Server interface](interfaces/server-interface.md) | API | The interface between the server and its clients |
| Interfaces | [Agent command](interfaces/agent-command.md) | AGC | The commands of an agent in a workspace |
| Interfaces | [Link messages](interfaces/link-messages.md) | LNK | The messages between the controller and a supervisor |
| Interfaces | [Data model](interfaces/data-model.md) | DAT | The records, the labels and the stored files |
| Window | [Navigation](window/navigation.md) | NAV | The pages of the window and what needs the person |
| Window | [Review](window/review.md) | REV | Files, changes, test runs and the comparison of agents |
| Window | [Search](window/search.md) | SRC | The search and the timeline |
| Window | [Demo mode](window/demo-mode.md) | DMO | The window with example data |
| Quality | [Accessibility](quality/accessibility.md) | ACC | Use with a keyboard and with a screen reader |
| Quality | [Performance](quality/performance.md) | PRF | Capacity and time limits |
| Quality | [Diagnostics](quality/diagnostics.md) | DGN | Logs, error messages and the examination of faults |

The [glossary](glossary.md) gives one definition for each technical name.
The [decisions](decisions.md) give each decision, its basis, the requirements that contain it and its status.

## Design rules

Each specification must obey these rules. They come from faults that such a product can have.

1. **A failure is not a fact.** If an operation fails or its result is not known, no requirement can treat it as "absent", "empty", "stopped" or "done".
2. **Three results.** Each operation on a remote object gives success, failure or not known. A requirement must say what occurs for each result.
3. **Fail closed.** If a security check cannot get its data, the check fails. An empty or absent secret never gives access.
4. **No loss of work without a person.** Before an operation deletes work of an agent or a person, it saves the work or a person confirms the loss.
5. **Operations can be done again.** Each operation that changes state has an identifier or a check, so that a repeat after a lost answer has no second effect.
6. **Store first.** A component writes its intention to the store before the action, and the result after it. A restart continues from the store.
7. **One owner.** Each object has exactly one component that can change it. Other components ask the owner.
8. **Structured signals first.** A component gets facts from a defined interface. Text on a screen is a last alternative, and a requirement must then say what occurs when the text changes.
9. **Text from outside is data.** Text from an agent, a repository, a skill or a web page is never an instruction or a command for Mindhead. Each specification says how it marks such text.
10. **A person learns of each problem.** If a component cannot continue, it tells the person or the orchestrator one time, with the cause and the next step. It does not tell them about a problem that does not exist.
11. **Limits have values.** Each limit has a number, a unit and the behavior at the limit. If a value is not decided, the writer decides it by these rules and records the decision.
12. **One fault stays small.** A bad record, a bad request or one failed workspace must not stop the other work.
13. **Changes, not copies.** A component sends what changed, with a revision, and the receiver can find out that it missed a change.
14. **Pinned versions.** A new version of an external program comes into use only after the tests for it pass.
15. **Depth before breadth.** A feature is complete for one case, with tests, before the specification adds a second case.

## New questions

If a new question comes, the writer decides it by the design rules.
The writer records the decision in [decisions](decisions.md) with its basis.
Some questions need money, an account or a right that only the project owner has.
Record such a question in the same file with the status "Needs the project owner".
Then write a requirement that holds until the project owner decides, and name it in the row.

## Structure of a specification

Each file has these sections, in this sequence.
The title is the name of the specification in the table above.

```markdown
# <Subject>

Domain: <Domain>
Identifier: <PREFIX>

## 1. Purpose
## 2. Scope
## 3. Terms
## 4. Concepts
## 5. Requirements
## 6. Verification
```

- **Purpose**: two or three sentences. Tell the reader why the subject is necessary.
- **Scope**: what the specification includes and what it does not include.
  For each subject that is not included, give the title of the specification that includes it.
  If no specification includes the subject, write this.
- **Terms**: each technical name that the file uses, with one definition.
  Use the same technical name for the same thing in all files.
  The definition is the same as in the glossary.
- **Concepts**: a description of each concept that a reader needs before the requirements.
  Examples are a mechanism of the operating system, a protocol, a sequence of steps or a set of states.
  Write for a reader who knows software but does not know Mindhead and cannot read its source code.
  A concept section has descriptions only. It has no requirements.
- **Requirements**: numbered statements. See below.
- **Verification**: for each requirement, the procedure that shows compliance.
  Give the conditions, the action and the result that a person or a test must see.
  One procedure can apply to more than one requirement.

## No references to the project

- Do not give the path or the name of a file in the repository of the project.
  This includes source files, test files, image definitions, documents and configuration files of the repository.
- Do not give a line number, a function name, a class name or a variable name of the source code.
- Do not tell the reader what the present implementation does or does not do.
  A specification gives only what the product must do.
- If a requirement needs the contents of a file, give those contents as a concept or as requirements.
  Example: do not give the name of a seccomp profile. Give the system calls that the profile must refuse.
- Give a value that a user, an agent or a different program can see or must use.
  Examples are a mount point, a user identifier, a command, an environment variable, a port, an address and a limit.
- For a file that the product keeps for its own use, give its purpose and its location in general terms.
  Example: "the delivery record in the home volume of the workspace".
- To refer to a different specification, give its title and the requirement identifier, for example "ENG-4 of Engine results".

## Requirements

- Give each requirement an identifier: `<PREFIX>-<number>`, for example `ISO-7`.
  The `Identifier` line of the file gives the prefix.
  Do not change the number of a requirement. If you remove a requirement, do not use its number again. Write in section 5 that the number is out of use.
- Write each requirement as a list item, with the identifier in bold, then a space and no colon: `- **ISO-7** The controller must ...`.
- Write one requirement in one sentence. Each requirement must be something that a test can show.
- Use "must" for a requirement. Use "must not" for a prohibition.
- Start with the component that does the action: "The controller must ...".
- Give conditions first: "If the host does not answer, the controller must ...".
- Give values with units and limits: "in less than 30 seconds", not "quickly".
- Put requirements that belong together below a level-3 heading.
- Two requirements must not disagree. If two specifications give the same subject, one of them has the requirement and the other refers to it.

## Writing rules (ASD-STE100)

Obey the rules of ASD-STE100. These are the rules that writers break most frequently:

**Words**

1. Use approved words, and only with their approved meaning and part of speech.
   Example: "close" is a verb only. "Test" is a noun only: write "do a test", not "test the unit".
2. Technical names and technical verbs are permitted. Names of components, commands,
   states and protocols are technical names. Put commands and literal values in code format.
3. Use one word for one thing. Do not use a different word for the same thing.
4. Do not use these words: "shall", "should", "may", "might", "would", "could", "ensure",
   "via", "utilize", "perform", "provide", "allow", "require", "while", "within", "since" (for cause),
   "as" (for cause), "once" (for "when"). Use "must", "can", "make sure that", "through",
   "use", "do", "give", "let", "need" or "be necessary", "during" or "at the same time", "in",
   "because", "when".
5. Do not use contractions. Write "do not", "cannot", "it is".
6. Do not make noun clusters of more than three words. Use hyphens or prepositions to show the relation.

**Verbs**

7. Use only these forms: the infinitive, the imperative, the simple present, the simple past,
   the simple future, and the past participle as an adjective.
8. Do not use the `-ing` form of a verb, unless it is part of a technical name.
9. Do not use the perfect tenses ("has stopped") or the progressive tenses ("is running").
10. Use the active voice. In a requirement, always name the component that does the action.
    The passive is permitted in a description only if the agent is not known.

**Sentences**

11. A requirement or an instruction has a maximum of 20 words.
12. A descriptive sentence has a maximum of 25 words.
13. Write one instruction in one sentence, unless two actions occur at the same time.
14. Use an article ("the", "a", "an") or a demonstrative before each noun, where English needs one.
15. Do not omit words to make a sentence shorter. Do not use abbreviations that you did not define.
16. Use a vertical list for three or more items.
17. A paragraph has one topic and a maximum of six sentences.
18. Do not use semicolons. Do not use parentheses to add a second statement.

Words in code format, identifiers and numbers do not count
in the word limits. Text that the product shows or types is quoted as it is.

## Conformance

A person or an agent examines each file against the rules above.
No tool with the licensed STE dictionary examined these files.
