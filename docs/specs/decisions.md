# Decisions

This file lists decisions that are in the requirements, but that the project owner did not make.
The writers of the specifications made them, because a requirement needed an answer.
The project owner can confirm or reverse each one.

If the project owner confirms a decision, write "confirmed" and the date in the last column.
If the project owner reverses a decision, change the requirements that the row names.
A number in this file does not change.
The file [open items](open-items.md) lists the decisions that are not in a requirement.

## 1. The owner of work and of workspaces

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-1 | An adoption makes only a record. Only a takeover gives control of the workspace. | A label is not a proof of ownership. Two controllers can see the same workspace. | T2 and T3 of Lifecycle. STO-37, STO-40, STO-41 and STO-43 of Store. | Not confirmed |
| D-2 | Only the owner starts, changes, stops or removes a workspace, also during reconciliation. | Two controllers must not give contrary commands. | STO-33 of Store | Not confirmed |
| D-3 | Only a person can confirm a loss of work. An agent, an orchestrator and an automatic operation cannot. | Design rule 4 | SNP-21 of Snapshot | Not confirmed |
| D-4 | The controller stops a container that runs for a workspace in the state `error`. | The state `error` means that no agent works there. | T13 and LFC-32 of Lifecycle | Not confirmed |
| D-5 | Before `repo.discard` and `repo.restore`, the supervisor makes a checkpoint or has a loss confirmation. | Design rule 4 | LNK-29 of Link messages. REV-15 and REV-16 of Review. | Not confirmed |

## 2. Requirements that a different requirement replaced

In three places, two requirements disagreed.
One gave the behavior at that time, and the other gave the necessary behavior. The second one stays.

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-6 | The server sends updates, and not the full state after each change. | A full state for each change is too large. | CLS-1 and CLS-2 of Client state replaced CMP-15 of Components. | Not confirmed |
| D-7 | The rules of Store apply to adoption and control. | Refer to D-1. | STO-37, STO-40, STO-41 and STO-43 of Store replaced CMP-31 of Components. | Not confirmed |
| D-8 | An engine command has three results: success, failure and not known. | A lost connection is not a failure of the command. | ENG-1 to ENG-6 of Engine results replaced TRN-21 and TRN-26 of Transport. | Not confirmed |

## 3. Results, delivery and the state of an agent

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-9 | If the host does not start the engine program, the result is not known. The result is not a failure. | The controller learns nothing about the object. | ENG-34 of Engine results | Not confirmed |
| D-10 | CHT-2 has priority over CHT-6. If a look is in progress, the next look starts when it ends. | Two looks at the same time can give events in the incorrect sequence. | CHT-2 and CHT-6 of Chat | Not confirmed |
| D-11 | A delivery without a confirmation gets the mark `maybe`. Mindhead does not send it again by itself. | A second message can start the same work two times. | DLV-41, DLV-43 and DLV-44 of Delivery | Not confirmed |
| D-12 | The state `unknown` holds a message back, the same as a harness prompt. | A text can answer a question of the harness. | DLV-13, DLV-16, DLV-18 and DLV-19 of Delivery | Not confirmed |
| D-13 | Text on a screen can only hold a message back. It never shows that an agent is `idle`. This closed item 24. | The text of a screen changes with each harness version. | AST-9 to AST-13 of Agent status | Not confirmed |
| D-14 | A renewed login that expires earlier than the present one is refused. | It is possibly an old copy. | LGN-41 of Logins | Not confirmed |
| D-15 | A change of the login policy of a host to off stops the harness processes that have an account login. | The person does not want the login on that host. | LGN-40 and LGN-42 of Logins | Not confirmed |

## 4. Isolation and access

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-16 | Each container needs the exact seccomp profile of Mindhead. | A different profile can permit more system calls. | ISO-40 of Containers | Not confirmed |
| D-17 | If the replacement of a gate fails, the person learns this. The controller does not show `running` for a workspace without a route. | A person must know that the agent has no network. | EGR-43 and EGR-44 of Network access. Item 95 stays open. | Not confirmed |
| D-18 | The repository volume contains only commits of the origin. A handover sends other commits. | An agent must not read unpublished work of a different agent. | GIT-17 to GIT-20 of Git flow | Not confirmed |
| D-19 | An agent publishes only to a branch below `mindhead/`, and never to the main branch. | A person merges the work. | GIT-37 and GIT-38 of Git flow | Not confirmed |
| D-20 | The publication setting can have the value `allow`. An agent then publishes without an approval for each commit. | The person sets it for the full project. | GIT-31 of Git flow. TST-16 of Tests. Table 1 of Projects. | Not confirmed |
| D-21 | An agent that is not an orchestrator can use only workspaces that it started. | One agent must not control the work of a different one. | AGC-1 and AGC-44 of Agent command | Not confirmed |
| D-22 | An agent cannot open a port on the machine of the person or give a device permission. | The two operations have an effect outside the workspace. | PRT-8 of Ports. DEV-13 of Devices. THR-13 of Threat model. | Not confirmed |
| D-23 | A serial device with its own USB function needs a separate confirmation. | It can act as a keyboard. | DEV-14 and DEV-15 of Devices | Not confirmed |

## 5. Hosts, images and versions

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-24 | Without a selection, the controller uses the engines in a fixed sequence and then stores the engine. | A short failure must not change the engine. | HST-11 to HST-13 of Hosts | Not confirmed |
| D-25 | The command `mindhead doctor` ends with code 0 if the engine answers and supports seccomp. The other checks do not change the code. | A workspace can operate without the other functions. | HST-32 and HST-33 of Hosts. DGN-26 of Diagnostics is out of use. | Not confirmed |
| D-26 | An engine below its minimum version stays in the list of hosts, but no workspace starts there. | HST-7 and HST-8 of Hosts keep a host with a failed examination. | PRD-26 of Product definition | Not confirmed |
| D-27 | A new harness version needs only the harness tests, without a real model. | A test with a real model needs an account and money at each new version. | HRN-19 and HRN-21 of Harnesses. PRD-34 of Product definition is out of use. | Not confirmed |
| D-28 | The controller moves an idle agent to a new harness version without a command. This is an exception for upgrades. | Old versions disappear quickly. Item 136 can change this. | HRN-32 to HRN-34 of Harnesses. INS-16 of Installation. | Not confirmed |
| D-29 | `mindhead prune` keeps the current image, the last good image and the version before the current one. | A person can go back to a version that operated. | IMG-34 and IMG-36 of Images. HRN-28 of Harnesses. | Not confirmed |

## 6. Settings, names and limits

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-30 | If the global settings file is incorrect at the start, the controller starts no new workspace. It does not use default values. | A default value can give more access than the person wants. | PRJ-24 and PRJ-25 of Projects. INS-19 of Installation is out of use. | Not confirmed |
| D-31 | A project name has a maximum of 100 characters. | Two specifications had different limits. | Table 1 of Projects. The identity table of Data model. | Not confirmed |
| D-32 | A workspace has a process limit of 4096, and its nested engine is off. Its publication setting is `ask`. | These are the default values of a new project. | Table 1 of Projects | Not confirmed |
| D-33 | A build stops after 45 minutes, and a download of a custom image after 30 minutes. | A limit needs a value. | IMG-25 and IMG-26 of Images | Not confirmed |
| D-34 | The usage questions have an interval of 5 minutes, which increases up to 60 minutes after failures. | A provider can refuse frequent questions. | USG-13 to USG-17 of Usage | Not confirmed |
| D-35 | The search waits 2 seconds, and shows 12 hits of each workspace and 240 in total. | A limit needs a value. | SRC-14 to SRC-17 of Search | Not confirmed |
| D-36 | The window does not open a file above 20 MiB, and the controller keeps 20 test runs of each workspace. | A limit needs a value. | REV-3 and REV-41 of Review. LNK-33 of Link messages. | Not confirmed |

## 7. The product and its clients

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-37 | The project completes one case before it supports a second one. All other items are `experimental`. | Design rule 15 | PRD-27 to PRD-31 of Product definition | Not confirmed |
| D-38 | Mindhead needs no account and no server of its maker, and sends no data about use. | The product operates on the machines of the person. | PRD-7 to PRD-10 of Product definition | Not confirmed |
| D-39 | The command `unarchive` removes only the archived mark. The person starts the workspace. | A start uses resources, and Lifecycle has no transition for a mark. | CLI-18 of Command line. Section 4.10 of Lifecycle. | Not confirmed |
| D-40 | The project has one orchestrator. Item 76 recommends one for each goal. | The requirements needed one answer. | CLI-14 of Command line. CMP-34 of Components. | Not confirmed |
| D-41 | One host with a failure gives one entry in the needs list, and not one for each workspace. | Many entries with the same cause hide the other ones. | NAV-13 of Navigation | Not confirmed |
| D-42 | Demo mode uses the same server as the product and replaces only the controller. | A test in demo mode then examines the product. | DMO-13 to DMO-17 of Demo mode | Not confirmed |
| D-43 | An application failure and a result that is not known have the HTTP status `500`. The answer tells which one applies. | The status table had no row for them. | API-12 and API-38 of Server interface | Not confirmed |
