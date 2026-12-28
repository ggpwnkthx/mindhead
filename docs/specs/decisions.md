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
| D-18 | The repository volume contains the commits of all branches of the origin, and no other commits. A handover sends other commits. This closed item 10. | An agent must not read unpublished work of a different agent, but it frequently needs a published branch. Threat model had the same rule as THR-16, which is out of use. | GIT-17 to GIT-20 of Git flow | Not confirmed |
| D-19 | An agent publishes only to a branch below `mindhead/`, and never to the main branch. | A person merges the work. | GIT-37 and GIT-38 of Git flow | Not confirmed |
| D-20 | The publication setting can have the value `allow`. An agent then publishes without an approval for each commit. | The person sets it for the full project. | GIT-31 of Git flow. TST-16 of Tests. Table 1 of Projects. | Not confirmed |
| D-21 | An agent that is not an orchestrator can use only workspaces that it started. | One agent must not control the work of a different one. | AGC-1 and AGC-44 of Agent command | Not confirmed |
| D-22 | An agent cannot open a port on the machine of the person or give a device permission. | The two operations have an effect outside the workspace. | PRT-8 of Ports. DEV-13 of Devices. THR-13 of Threat model. | Not confirmed |
| D-23 | A serial device with its own USB function needs a separate confirmation. | It can act as a keyboard. | DEV-14 and DEV-15 of Devices | Not confirmed |
| D-44 | A person can delete an additional identity of a device with a command. | A device can get an incorrect identity, and its permission then applies to a different device. | DEV-11 of Devices. The method `device.forget` of Server interface. | Not confirmed |
| D-45 | A secret cannot have a reserved name, for example `PATH`, `DOCKER_HOST` or a name that starts with `MINDHEAD_`. | Such a name changes which programs run, or the route to the network. | PRJ-31 and table 4 of Projects | Not confirmed |

## 5. Hosts, images and versions

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-24 | Without a selection, the controller uses the engines in a fixed sequence and then stores the engine. | A short failure must not change the engine. | HST-11 to HST-13 of Hosts | Not confirmed |
| D-25 | The command `mindhead doctor` ends with code 0 if the engine answers and supports seccomp. The other checks do not change the code. | A workspace can operate without the other functions. | HST-32 and HST-33 of Hosts. DGN-26 of Diagnostics is out of use. | Not confirmed |
| D-26 | An engine below its minimum version stays in the list of hosts, but no workspace starts there. | HST-7 and HST-8 of Hosts keep a host with a failed examination. | PRD-26 of Product definition | Not confirmed |
| D-27 | A new harness version needs only the harness tests, without a real model. | A test with a real model needs an account and money at each new version. | HRN-19 and HRN-21 of Harnesses. PRD-34 of Product definition is out of use. | Not confirmed |
| D-28 | The controller moves an idle agent to a new harness version without a command. This is an exception for upgrades. | Old versions disappear quickly. Item 136 can change this. | HRN-32 to HRN-34 of Harnesses. INS-16 of Installation. | Not confirmed |
| D-29 | Each host keeps two versions of a harness: the current one and the one before it. `mindhead prune` also keeps the last good image. | A person can go back to a version that operated. | IMG-34 and IMG-36 of Images. HRN-28 of Harnesses. | Not confirmed |
| D-46 | The controller takes a new harness version from the package registry with the integrity value of that registry. The project pins no hash. This closed item 93. | The controller looks for new versions itself, and the harness tests must pass before use. Item 139 can add a wait. | HRN-15 and HRN-19 of Harnesses. TST-48 of Tests. | Not confirmed |
| D-47 | The controller reads the load of a host at each host check, and not only on request. | A person must see a host without free memory before the next start. | HST-41 to HST-43 of Hosts | Not confirmed |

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
| D-48 | A usage figure is good for 60 minutes. The controller uses the first source that has such a figure. | An old figure of a better source can be worse than a new one. | USG-6 and USG-7 of Usage | Not confirmed |
| D-49 | A schedule run starts in less than 60 seconds after its time. | A cron expression has a resolution of one minute. | TPL-33 of Prompts | Not confirmed |
| D-50 | The unconfirmed data in one direction of a link stays below 4 MiB plus 32 KiB for each open connection. | Without a limit, one slow receiver uses all the memory. | PRT-38 of Ports | Not confirmed |
| D-51 | The project settings for the main branch and the process limit have the options `--main-branch` and `--pids`. | Each setting needs an option in the CLI. | Table 1 of Projects | Not confirmed |

## 7. The product and its clients

| Number | Decision | Reason | Requirements | Status |
| --- | --- | --- | --- | --- |
| D-37 | There are two support levels, `supported` and `experimental`. The project completes one case before it supports a second one: Linux on x64, rootless Podman and rootful Docker, a browser with the Chromium engine, and Claude Code. Each other item stays `experimental` until then, and the clients show this word. | Design rule 15. The two engines have different security properties, thus the case has the two. | PRD-27 to PRD-32 and table 5 of Product definition | Not confirmed |
| D-38 | Mindhead needs no account and no server of its maker, and sends no data about use. | The product operates on the machines of the person. | PRD-7 to PRD-10 of Product definition | Not confirmed |
| D-39 | The command `unarchive` removes only the archived mark. The person starts the workspace. | A start uses resources, and Lifecycle has no transition for a mark. | CLI-18 of Command line. Section 4.10 of Lifecycle. | Not confirmed |
| D-40 | The project has one orchestrator. Item 76 recommends one for each goal. | The requirements needed one answer. | CLI-14 of Command line. CMP-34 of Components. | Not confirmed |
| D-41 | One host with a failure gives one entry in the needs list, and not one for each workspace. | Many entries with the same cause hide the other ones. | NAV-13 of Navigation | Not confirmed |
| D-42 | Demo mode uses the same server as the product and replaces only the controller. | A test in demo mode then examines the product. | DMO-13 to DMO-17 of Demo mode | Not confirmed |
| D-43 | An application failure and a result that is not known have the HTTP status `500`. The answer tells which one applies. | The status table had no row for them. | API-12 and API-38 of Server interface | Not confirmed |
| D-52 | The Inbox contains the needs list and the finished list, also with entries for logins and hosts. This closed item 186. | The person has one place to examine. The earlier definition had only items from agents, and table 2 of Navigation has more. | The definition of Inbox. NAV-10 and NAV-23 of Navigation. | Not confirmed |
| D-53 | One requirement gives the three results for each operation on a remote object, and all specifications use the words "not known". | Several specifications had their own words. | ENG-1 and ENG-35 of Engine results replaced GIT-27 of Git flow and PRD-13 of Product definition. | Not confirmed |
| D-54 | An answer can arrive before the end of a long operation. The state then shows the progress and the result. | A start needs minutes, and a connection can break in this time. | API-41 of Server interface | Not confirmed |
| D-55 | A deletion contains the effect that the person confirmed. If the effect is different, the server refuses the deletion. | A person confirms only what they saw. | API-45 of Server interface. CLI-48 of Command line. | Not confirmed |
| D-56 | The removal of a workspace also deletes its notes and its test runs. The task history, the failed starts and, for a time, the kept text stay. | The history explains the work after the removal. | DAT-30 and table 8 of Data model | Not confirmed |
| D-57 | After a restart, a host fact or a load value is not known until the controller reads it again. | An old value looks like a present fact. | DAT-33 of Data model | Not confirmed |
