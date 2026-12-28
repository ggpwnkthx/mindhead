# Data model

Domain: Interfaces
Identifier: DAT

## 1. Purpose

The controller must find each object again after a restart, a rename or a failure of a host.
A person must be able to follow a task to its work, also after the removal of the workspace.
This specification gives all data that Mindhead keeps, so that each part of the product uses the same records.

## 2. Scope

This specification gives all data that Mindhead keeps:

- the form of each identifier and each name
- each kind of record in the store, with its relations and its end
- each file on the machine of the person, on a host and in a workspace
- the labels and the names of the objects on an engine
- the names in the harness definitions file.

This specification does not include these subjects:

- how the store saves a change, a migration and bad records. STO-1 to STO-29 of Store give them.
- the owner of a workspace. STO-30 to STO-54 and STO-56 of Store give the rules.
- the transitions between the states of a workspace. Refer to LFC-1 to LFC-4 of Lifecycle.
- the contents of a snapshot. Refer to SNP-1 to SNP-16 and SNP-45 to SNP-47 of Snapshot.
- the protection of credentials. Refer to LGN-1 to LGN-3 of Logins.
- the names in the global settings file. Refer to section 4.4 of Projects.
- the contents of the state that a client gets. Refer to API-22 to API-26 of Server interface.

No specification gives the tables of the database. They are the choice of the implementer.
A specification gives behavior and not an implementation, and no other program reads the tables.
This specification gives the records and their relations. STO-1 to STO-29 of Store give the rules for them.

## 3. Terms

| Term | Definition |
| --- | --- |
| store | The database in which the controller keeps its records. |
| record | One item in the store, with a kind and an identifier. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| controller identifier | The value that identifies one controller and its store. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| owner | The one controller that has permission to control a workspace. |
| ownership record | The data on the host that contains the controller identifier of the owner. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| workspace | The containers, the volumes and the network of one agent. |
| project | A repository source and the settings for the workspaces that use it. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| attempt | One start of an agent for a task, also if the start fails. |
| dependency | A task that must be `done` before a different task can start. |
| queue entry | One message in a message queue, with its position and delivery data. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| delivery record | The list of delivery identifiers, their times and their submission states in the workspace. |
| report | The message in which an agent gives its result. |
| revision | A value that identifies a version of the state. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| login | A credential for an account, or a set of credential files for a project. |
| credential revision | A value that identifies a version of a login copy. |
| provider | A service with an account or a key that a harness can use. |
| skill | A separate set of instructions and files for a specific operation. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| saved work | A snapshot that is in the mirror. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| forward | The local port that leads to a port of a workspace. |
| preview | The part of the window that shows a port of a workspace. |
| volume | A file system that the engine manages and keeps when a container stops. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| nested engine | The rootless Podman service of one workspace. |
| room | A temporary container for sign-in or renewal. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| SSH | Secure Shell, a protocol for access to a remote machine. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| label | A name and a value that the engine keeps on a container. |
| goal | The result that the person wants for a project. |
| turn | The work of an agent in response to one input. |
| repository | The git repository of the workspace, in `/workspace`. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| conversation | The history that a harness keeps and can continue after a new start. |
| credential | Data that gives a program access to a service. |
| engine container | The container of a workspace that runs the nested engine. |
| control character | A character that can change how a terminal or display shows text. |
| assessment container | A temporary container for the assessment of a skill. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| base commit | The commit from which the branch of a workspace starts. |
| run identifier | The value that identifies one agent run. |
| content revision | The SHA-256 hash of the paths, the contents and the executable marks of all files of a skill. |
| executable mark | The data that tells that a program can start a file directly. |
| test run | One execution of a test command in a workspace, with its result. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| agent run | One process of a harness that works as the agent, from its start to its end. |
| undo point | The checkpoint that the supervisor makes immediately before a restore or the undo of a change. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| agent command | The `mindhead` command in a workspace. |
| schema version | The number that identifies the structure of the records in a store. |
| Send now | The command that sends a message before the other messages in the message queue. |
| Mindhead news | Messages from the controller about tasks and workspaces. |
| public skill | A skill in a public repository. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| project setting | One value of a project that a person can change. |
| model catalog | The list of facts about models, with a source and an age for each fact. |
| saved command | One line for the shell that a person keeps and starts in a workspace. |
| secret value | A credential, a secret, the server token or a sign-in code. |
| Mindhead directories | The configuration directory, the state directory and the data directory together. |
| host examination | The set of checks that the controller does on a host. It uses no earlier answer. |
| load value | A value that tells how busy a host is, for example the free memory. |
| global setting | One value that applies to the full installation and not to one project. |
| last good image | The newest image of a harness on a host that was complete and that started a workspace. |
| public repository | A git repository on the internet from which a person selected skills. |
| workspace port | A port on which a program in a workspace listens. |
| device port | The port on the loopback address of a workspace that leads to a serial device. |
| device permission | The decision of a person that a workspace or a project can use a serial device. |
| global settings file | The file `~/.config/mindhead/config.json` on the machine of the person. |
| secret range | The workspaces that can get a secret: those of one project, or those of all projects. |
| harness definition | The data that tells Mindhead how to install, start and use one harness. |
| current version | The approved version that a new agent gets. |
| status source | An interface or an observation that tells Mindhead something about an agent. |
| limit period | The time after which a provider starts its count again, for example 5 hours or one week. |
| provider status | The condition of one provider: `limited`, `near`, `ok` or `unknown`. Table 2 of Usage gives the definitions. |
| scheduled time | One time at which a schedule must have an effect. |
| schedule run | The effect of a schedule for one scheduled time, with its result. |
| missed time | A scheduled time at which the controller did not operate. |
| check result | The result of one check of an examination: `ok`, `fail` or `not known`. |
| kept text | The text that the controller keeps in its store for the search. |
| request identifier | A value that the server gives to each request, and that connects an error message to its log entries. |
| control socket | The local socket of `ssh` that lets many commands use one connection. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. |
| publication request | The request of an agent to publish one commit to one branch. |
| activity event | One item of the record of an agent, with an identifier and a time. |
| local port | The port of a forward on the machine of the person. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| store copy | The copy of the store that the controller makes before a migration. Refer to STO-14 of Store. |
| backup file | One file that contains the data that a person needs to make the controller again. |
| machine move | A backup on one machine and a backup recovery on a different machine, after which only the new machine controls the workspaces. |
| host fact | One value that a host examination reads, for example the engine version. |
| source address | The text that tells where the repository of a project is: a git address or a directory. |
| public catalog | A list of models on the internet that Mindhead reads, for example the list at `https://models.dev/api.json`. |
| usage figure | One value that tells how much of a plan or of a balance is used or available. |
| pinned commit | The commit of a public repository that Mindhead reads until a person requests an update. |
| seen mark | The time at which a person last examined an agent in the window. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| own words | The text that an agent wrote in a conversation, without its tool calls and their results. |
| confirmation request | An operation that waits in the Inbox until a person confirms or refuses its effect. |
| long identifier | A text of 32 hexadecimal digits that identifies a message or an operation. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| network fault | The condition of a `running` workspace that has no route to its network. |
| snapshot run | A run of the main container only for a snapshot. The controller starts no agent in it. |
| limit try | One request after a usage limit without a known end time, which shows if the limit continues. |
| test exception | The recorded decision of a person that one candidate can be accepted without a passed test result. |

## 4. Concepts

### Identity

The controller must find the same object again after a restart, a rename or the loss of a connection.
A name cannot do this, because a person can change it and can use it again for a different object.
Thus each record has a key: its kind together with an identifier.
A record that refers to a different record contains the key of that record.

A name is only a value that a person reads. A position is only a place in a list.
Neither identifies an object permanently.

Some records have a composite key, which has more than one part.
For example, one orchestrator can have a pull request for each of two branches. The key is then the workspace together with the branch.
If the controller joins the parts into one text, two different keys can give the same text. The parts thus stay separate.

The controller makes a short identifier of 10 random hexadecimal digits, `0-9` and `a-f`.
Two random values can be equal by accident. The controller thus reserves a key before it uses the key.
If the key is in use, the controller makes a different one.
A message and an operation have a long identifier of 32 hexadecimal digits.
Clients and supervisors make these values without a request to the controller. Thus no component can reserve them, and an accident must be almost impossible.
The time in an operation identifier lets the controller refuse an identifier that is older than its records.

At discovery, the controller reads identifiers from labels. CMP-32 of Components permits a wider range there.

An identifier tells which object. A revision tells which version of that object.
An operation identifier tells which action. It connects the intention of a client with the result, also after a lost connection.

Table 1: The form of identifiers and names

| Value | Form | Uniqueness |
| --- | --- | --- |
| Local host identifier | `local` | One for each store |
| Identifier of a remote host, a project, a workspace or a task | Short identifier | For each kind in the store |
| Identifier of a project or a workspace at discovery | 6 to 32 characters from `a-z` and `0-9` | For each kind in the store |
| Identifier of a message, an event, a question or a report | Long identifier | All records in the store |
| Operation identifier | Long identifier. Its first 12 digits are the time at which the client made it, in milliseconds after 1970-01-01 00:00 UTC. | All operations of all clients |
| Workspace name | 1 to 40 characters from `a-z`, `0-9` and `-`. No hyphen at an end, and no two hyphens together. | All workspaces in the store |
| Task name | The same form as a workspace name | Active names in one project under SUP-8 and SUP-9 of Supervision |
| Project name | 1 to 100 characters without control characters, as table 1 of Projects tells | All projects in the store |
| Host name | 1 to 100 characters without control characters | All hosts in the store, without a difference between capital and small letters |
| Library skill name | 1 to 64 characters from `a-z`, `0-9` and `-`. No hyphen at the start. | In the library |
| Public skill | `owner/repo/name`, at most 512 characters | For each content revision |
| Custom harness identifier or provider identifier | 1 to 31 characters from `a-z`, `0-9` and `-`. No hyphen at the start. | For each kind |
| Template name or saved command name | TPL-1 and TPL-2 of Prompts give the rules. | For each kind |
| Secret name | PRJ-31 of Projects gives the rules. | In one secret range |
| Branch at discovery | At most 201 characters under CMP-32 of Components | In one repository |

The controller can make a workspace name from the first words of the task prompt.
It changes capital letters to small letters, and each group of other characters to one hyphen.
If a different workspace has the name, the controller adds a number, for example `-2`.
The number is part of the name, and thus part of the 40 characters.

### Controller records

The controller is the only component that writes to the store.
The window, the CLI and the supervisor send requests or data, and the controller decides what it records.
Two writers can each have correct data and together make a record that is wrong. One writer prevents this.

A record contains one of these:

- an intention of the person, for example a project setting or a queue entry
- evidence of an event, for example a removal or a result
- the last value that a different system gave, with its time.

Tables 2 to 6 give each kind of record. The last column names the specification that has the rules for the contents.
The key of a record contains the first items of the second column.

Table 2: Records about hosts and harnesses

| Kind | Key and relations | Contents | Rules |
| --- | --- | --- | --- |
| Controller identity | One for each store | The controller identifier and the schema version | STO-12 and STO-30 of Store |
| Machine move | One for each store | The machine-move mark, with the machine identifier of the old machine | INS-14, INS-35 and INS-55 to INS-57 of Installation |
| Host | Host identifier | Name, SSH target, port, identity file and selected engine. Login policy, workspace maximum and host mark. The time of the last successful host check. | HST-1 to HST-15, HST-48 and HST-51 to HST-55 of Hosts |
| Harness version | Harness and version | The result of each harness test and the mark of the current version. The publication time and the exception of a person. The integrity value. The time of the last package registry answer. | HRN-18 to HRN-24 and HRN-55 to HRN-57 of Harnesses, TST-63 of Tests |
| Harness version on a host | Host and harness | The versions on the host, the last version that operated and the cause of a failure. The last good image. | HRN-25 to HRN-28 of Harnesses, IMG-36 of Images |
| Host cleanup | Host and engine object | An object that the controller must delete when the host is `online` again | PRJ-48 of Projects |

Table 3: Records about projects and workspaces

| Kind | Key and relations | Contents | Rules |
| --- | --- | --- | --- |
| Project | Project identifier | Name, source address and project settings. The digest of the custom image, with its time. The approved external addresses. The time of the last successful refresh and the cause of a later failure. | Table 1 of Projects, IMG-14 of Images, GIT-4 and GIT-59 of Git flow |
| Workspace | Workspace identifier, one host and one project | Name, branch, base commit, role and parent workspace. The settings from its start. | PRJ-13 and PRJ-14 of Projects |
| Same record | Same key | Stored state, archived mark, pin, agent-start mark, supervisor instance and explanation. The mark of a snapshot run. The network fault with its cause. | Table 1, LFC-14, LFC-40 and LFC-54 of Lifecycle, SNP-50 of Snapshot |
| Agent run | Workspace and run identifier | Exact harness version, model, start time and end | HRN-29 of Harnesses, AST-16 of Agent status |
| Audit result | Workspace and time | A check result for each check of the last audit | ISO-21 to ISO-24 of Containers, DGN-31 of Diagnostics |
| Failed start | Workspace identifier and time | The explanation, for the 200 newest failures | DGN-40 of Diagnostics |
| Removal record | Identifier of the former workspace | Name, last state, actor, reason and time. Task. Git reference of the saved work, and the omitted items. The loss that a person confirmed, and if the host is lost. | STO-10 of Store, SNP-27 and SNP-28 of Snapshot |
| Forward | Workspace and workspace port | Local port, and if the person closed it | PRT-25 to PRT-29 of Ports |
| Preview | Workspace and workspace port | The last preview address | PRV-11 of Preview |
| Published branch | Workspace and branch | The last commit that Mindhead published there | GIT-39 and GIT-40 of Git flow |
| Pull request | Workspace and branch | Number, address and last known state, with its time | GIT-41 to GIT-43 of Git flow |
| Device | Identity of the device | Name, device port and additional identities | DEV-7 to DEV-11 and DEV-20 of Devices |
| Device permission | Device, and one project or one workspace | The decision of the person, and the mark of a suspended permission | DEV-8, DEV-12 and DEV-17 of Devices |

Table 4: Records about tasks and messages

| Kind | Key and relations | Contents | Rules |
| --- | --- | --- | --- |
| Goal | Project and goal | The text of the goal and its progress, outside the conversation | SUP-1 and SUP-2 of Supervision |
| Task | Project and task identifier | Prompt, status and position in the plan. Dependencies, and separate reasons. Current attempt. | SUP-3 to SUP-9 of Supervision |
| Attempt | Task and attempt number | Selected host, harness, model and skills. Result of the start. Workspace, if the start made one. | SUP-11 to SUP-15 of Supervision |
| Task history | Task and event number | Time, actor and type of each change, with its evidence. Each test exception. | AGC-22 of Agent command, SUP-53 of Supervision |
| Queue entry | Workspace and entry identifier | Text, source, position and time. Mark of Send now. Delivery identifier and delivery status. | DLV-1 and DLV-23 to DLV-26 of Delivery |
| Queue status | Workspace | If the person paused the message queue | CLI-24 of Command line |
| Agent message | Receiver and message identifier | Text, source, time and group of a Mindhead news message | DLV-29 and DLV-30 of Delivery |
| Question | Sender and question identifier | Text, receiver, answer and delivery of the answer | AGC-12 and AGC-15 of Agent command |
| Report | Sender and report number | Text, receiver and time. The mark that the receiver has it. | AGC-11 of Agent command, LNK-36 of Link messages |
| Publication request | Workspace and request identifier | Commit, branch, title and body. Decision, actor and reason. | GIT-31 to GIT-39 of Git flow |
| Kept text | Workspace and entry number | Author, type, time and text of a message, for the search. The mark that older text is absent. | SRC-9 to SRC-13 of Search |
| Copy of own words | Workspace and turn | The own words of the agent from the record of the harness, with the time | SRC-48 to SRC-50 of Search |
| Activity event | Workspace and event number | Type, time, actor and data of an event that only the controller knows | SRC-35 and SRC-43 of Search |
| Seen mark | Workspace | The last turn whose result the person saw, and the time. All clients thus show the same finished turns. | NAV-23 and NAV-24 of Navigation |
| Review note | Workspace and note identifier | File, line, version and text of the line. Text of the note and its delivery status. | REV-19 to REV-26 of Review |
| Test run | Workspace and the identifier of the test run | Command, commit and changes without a commit. State, times, failed tests and output. | REV-37 to REV-41 of Review |

Table 5: Records about credentials, skills and use

| Kind | Key and relations | Contents | Rules |
| --- | --- | --- | --- |
| Login | Login identifier and provider | Name, projects, harnesses, expiration time and credential revision. A reference to the private values. | LGN-1 to LGN-3 and LGN-13 of Logins |
| Provider definition | Provider identifier | Name, protocol, address and models of a provider that a person added | CLI-34 of Command line |
| Secret | Secret range and secret name | The change time and a reference to the private value | PRJ-31 to PRJ-38 of Projects |
| Credential copy | Login or key, and workspace | The host, the credential revision and the time of the copy | THR-30 of Threat model |
| Usage | Provider and limit period | Usage figure, source, time and end time. The provider status. The number and the time of the last limit try. | USG-1 to USG-9, USG-22 and USG-45 to USG-48 of Usage |
| Usage interface | Provider | The permission of a person for questions through an interface that is not documented | USG-42 of Usage |
| Library skill | Skill name | Source, content revision and projects. The files with their executable marks. | SKL-1 to SKL-6 of Skills |
| Skill repository | Address of the repository | Pinned commit and projects | SKL-13 to SKL-16 of Skills |
| Kept skill | Content revision | The files of a public skill, which a task or a decision needs | SKL-19 and SKL-45 of Skills |
| Skill decision | Project and content revision | Approval or refusal, actor, time and reason | SKL-20 to SKL-26 of Skills |
| Given skill | Workspace and skill name | Content revision and the person or agent who gave it | SKL-45 and SKL-46 of Skills |
| Assessment | Content revision | Harness, model, date, result and findings, or the progress of an open assessment | SKL-27 to SKL-39 of Skills |

Table 6: Records about texts, settings and operations

| Kind | Key and relations | Contents | Rules |
| --- | --- | --- | --- |
| Template | Template identifier | Name, projects and text with fields | TPL-1 to TPL-8 of Prompts |
| Saved command | Saved command identifier | Name, projects and text. The mark for the start. | TPL-5, TPL-6 and TPL-25 of Prompts |
| Schedule | Schedule identifier and project | Cron expression, or one date and time. Action, a copy of the text and optional workspace. If it is on, and the cause of an automatic switch-off. | TPL-27 to TPL-30, TPL-43, TPL-45 to TPL-50 and TPL-56 to TPL-58 of Prompts |
| Schedule run | Schedule and scheduled time | Result, cause and number of missed times | TPL-31 to TPL-35 of Prompts |
| Setting | Setting name | A value that the controller keeps and that is not in the global settings file | TPL-8 of Prompts |
| Operation | Operation identifier | Method, object and a hash of the parameters. Intention, result or the mark `not known`. | API-15 to API-17, API-47 and API-48 of Server interface |
| Confirmation request | Request identifier | Method, parameters, effect identifier and end time. Decision, actor and reason. | API-51 and API-52 of Server interface |

A record in these tables is a logical record.
This specification does not say how the database divides it into tables.

### Values that the controller can read again

Some values describe a condition outside the store, for example the processes on a host.
The controller can read them again. A loss of such a value is thus not a loss of data.
But an old value is not a new fact. Each value has a time, and a client can show how old it is.

Table 7: Values without a record

| Value | Source | Rules |
| --- | --- | --- |
| Host facts | The host examination | HST-16 to HST-26 of Hosts |
| Load values | Each host check | HST-41 to HST-43 of Hosts |
| Container list and state of each container | The engine | ENG-12 to ENG-16 of Engine results |
| Agent state, status source and age | The supervisor | AST-2 and AST-39 of Agent status |
| Terminals, workspace ports and changed files | The supervisor | CMP-10 of Components |
| Checkpoints | The repository in the code volume | SNP-42 to SNP-44 of Snapshot |
| Branches and commits of the origin | The mirror after a refresh | GIT-1 to GIT-4 of Git flow |
| Issues of a git host | The git host | GIT-44 to GIT-46 of Git flow |

The local storage of the browser can keep the view preferences and the text that a person did not send, and nothing else.
They are not records of the controller. The seen marks are records, because a person can use two browsers.

### The end of a record

A record refers to other records. When the controller deletes an object, it must know what occurs to each relation.
A reference to an object that is absent by mistake is a fault.
A reference to a removal record is correct, because it tells what the object was.

Table 8: The effect of a removal

| Removal of | The controller deletes | The controller keeps |
| --- | --- | --- |
| Workspace | Its record, queue entries, agent messages, open questions and requests, notes, test runs, forwards, previews, given skills and device permissions | Removal record, saved work, task history, failed starts, and kept text with the copy of the own words for its limited time |
| Project | Its record, tasks, schedules, secrets, skill decisions and permissions, after the removal of its workspaces | Mirror with the saved work, removal records of its workspaces |
| Host | Its record, the harness versions on the host and the host cleanup | Removal records that name the host |
| Lost host, after the loss confirmation of a person | The same records as for a host, and the records of its workspaces as for a workspace | A removal record for each workspace, with the saved work that the controller has and the work that it did not save |
| Login or provider definition | Its record and its private values | The names in the history of earlier agent runs |
| Schedule, template or saved command | Its record and its schedule runs | Texts that the controller already sent |

STO-9 and STO-10 of Store give the transaction for a workspace. PRJ-45 to PRJ-48 of Projects give the rules for a project.
HST-49 and HST-50 of Hosts refuse the removal of a host that is in use.
A host that never answers again is different: a person can confirm that it is lost.

A removal record and its saved work stay until a person deletes them. A time limit must not delete work that nobody examined.
A client shows the size of the saved work, thus the person can decide.

### Files on the machine of the person

Not all data is in the store.
A credential is in a separate file, because each reader of the store can then get no credential.
A settings file is separate, because a person writes it with an editor.
Table 1 of Installation gives the path of each directory.

Table 9: Files of the controller

| File | Directory | Contents | Rules |
| --- | --- | --- | --- |
| Store | State | All records of tables 2 to 6 | STO-12 to STO-29 of Store |
| Store copies | State | The store before each of the three newest migrations | STO-14 and STO-55 of Store |
| Controller identity file | State | The controller identifier, the machine and the state directory | STO-44 to STO-47 of Store |
| Server contact file | State | The address of the server and the server token | CMP-21 of Components, THR-4 of Threat model |
| Log files | State | The log entries of the controller | DGN-1 to DGN-9 and DGN-45 to DGN-48 of Diagnostics |
| Copy of the model catalog | State | The last readable answer of the public catalog, with its time | HRN-41 of Harnesses |
| Global settings file | Configuration | The settings that apply to all projects | PRJ-22 to PRJ-28 of Projects |
| Harness definitions file | Configuration | The custom harness definitions of table 10 | HRN-2 and HRN-8 to HRN-12 of Harnesses |
| Login file | Configuration | The private values of the logins | LGN-1 of Logins |
| Key file | Configuration | The keys and the secrets | LGN-2 of Logins, PRJ-39 and PRJ-40 of Projects |
| Mirror | Data | One git repository for each project, with the saved work below `refs/mindhead/<workspace identifier>/` | SNP-25 of Snapshot, GIT-5 of Git flow |
| Git LFS data and submodules | Data, adjacent to the mirror | The data that the normal objects do not contain | GIT-56 to GIT-60 of Git flow |
| Copy of a skill repository | Data | The commits of one public repository | SKL-8 to SKL-15 of Skills |
| Control sockets | Control sockets | The shared connections of `ssh` | TRN-54 and TRN-55 of Transport |
| Backup file | The path that the person gives | The parts of table 2 of Installation. An encrypted part contains the credentials, if the person requests them. | INS-24 to INS-32 and INS-52 to INS-54 of Installation |
| Fault report | The path that the person gives | Diagnostic data without secret values | DGN-33 to DGN-38 of Diagnostics |

The harness definitions file is `harnesses.json`. It contains a JSON list with one object for each definition.
Table 1 of Harnesses gives the meaning of each element. Table 10 gives the names in the file.

Table 10: The names in the harness definitions file

| Name | Type | Element of table 1 of Harnesses |
| --- | --- | --- |
| `id` | Text | Identifier |
| `name`, `about` | Text | Name and description |
| `npm` | Text | Install source, as a package name with or without `@` and an exact version |
| `install` | Text | Install source, as an install command |
| `bin`, `args` | Text, list of texts | Program and arguments |
| `prompt` | Object with `via`: `arg`, `flag` or `type`. The value `flag` also has the name `flag`. | Prompt route |
| `resume` | List of texts | Continuation |
| `modelFlag`, `switches` | Text, Boolean | Model option |
| `status` | `claude`, `codex` or `generic` | Status interface |
| `accounts`, `secrets`, `credentials` | Object, list of names, list of paths | Credentials |
| `login`, `signIn` | Objects | Sign-in |
| `domains` | List of names | Destinations |
| `env`, `seed` | Objects with a text for each name or path | Environment and files |
| `skills`, `skillRefresh` | Text, object | Skills |
| `memory` | Text | Memory |
| `answer` | Object with `args`, `hosts` and `env` | Single answer |

### Engine labels

An engine keeps names with values on each object. These are the labels.
The controller finds its objects through them, also after the loss of its store.
But each program with access to the engine can write a label. A label is thus a statement and not a proof.
The ownership record under STO-31 of Store tells which controller has control.

Table 11: The labels

| Label | Objects | Value and purpose |
| --- | --- | --- |
| `mindhead.managed` | All containers, volumes and networks of Mindhead | `1`. The controller selects its objects with it. |
| `mindhead.workspace` | Containers, volumes and network of one workspace | The workspace identifier. It joins the objects of one workspace. |
| `mindhead.project` | Objects of a workspace, and the repository volume | The project identifier |
| `mindhead.role` | Containers, the shared network `mindhead-out` and the network of a room | `workspace`, `engine`, `egress`, `helper` or `room` |
| `mindhead.config` | Main container | The workspace and project data for discovery, under CMP-28 and CMP-29 of Components |
| `mindhead.subnet` | Networks | The address range that the controller gave to the network |
| `mindhead.room` | Room for a sign-in and its network | The identifier of the room |
| `mindhead.renews` | Room for a renewal and its network | The provider |
| `mindhead.assessment` | Assessment container and its network | The identifier of the assessment |
| `mindhead.host` | The host mark | The random value that identifies the engine of the host |
| `mindhead.image` | Images that Mindhead made | The type of the image. IMG-37 of Images protects all other images. |
| `mindhead.harness`, `mindhead.version` | Images with a harness | The harness and its exact version |

An assessment container also has the role `room`, because it is temporary.
A room and an assessment container have no workspace label. They belong to no workspace.

### Names of engine objects

The controller makes each name from an identifier. A rename of a workspace thus changes no object on the host.
CMP-35 of Components gives the source of a newer display name after a takeover.

Table 12: The names

| Object | Name |
| --- | --- |
| Main container, and the network of the workspace | `mindhead-<workspace identifier>` |
| Gate | `mindhead-<workspace identifier>-gate` |
| New gate, until a gate replacement is complete | `mindhead-<workspace identifier>-gate-new` |
| Engine container | `mindhead-<workspace identifier>-engine` |
| Volumes of the workspace | The names of table 13 |
| Repository volume | `mindhead-repo-<project identifier>` |
| Shared network of the gates | `mindhead-out` |
| Host mark | `mindhead-host` |
| Image | `localhost/mindhead/<type>:<hash>` under IMG-20 of Images |

The main container and the network can have the same name, because an engine keeps their names apart.

### Files on the host

A container has no permanent files of its own. When the controller replaces a container, only the volumes stay.
Each file that must stay is thus in a volume.

Table 13: The volumes

| Volume | Location and contents | Who changes it |
| --- | --- | --- |
| `mindhead-<workspace identifier>-code` | `/workspace`: the files of the repository and the git data | The programs of the workspace. Only the supervisor changes the git references of the checkpoints. |
| `mindhead-<workspace identifier>-home` | `/home/agent`: the files of table 14 and all other files of the agent | The agent, the harness and the supervisor |
| `mindhead-<workspace identifier>-engine` | `/storage`: the images and containers of the nested engine | The nested engine |
| `mindhead-repo-<project identifier>` | `/mindhead/repo`: the commits of the origin | The controller, through a helper container on that host |

ISO-12 and ISO-13 of Containers give the main mounts. NST-8 to NST-10 of Nested engine give the engine mounts.
A stop keeps all volumes. A removal deletes the three volumes of the workspace.
The repository volume stays until the removal of the project on that host.
The mirror on the machine of the person is a different copy with its own lifetime.

Table 14: Files that Mindhead uses in a workspace

| File | Location | Rules |
| --- | --- | --- |
| Delivery record | Home volume | DLV-3 to DLV-8 of Delivery |
| Test run record | Home volume | REV-39 of Review |
| Record of the login copies | Home volume | LGN-26 to LGN-28 of Logins |
| Record of the delivered skills | Home volume | SKL-41 and SKL-42 of Skills |
| Login copies and delivered skills | Home volume, at the path that the harness uses | LGN-24 of Logins, SKL-40 of Skills |
| Conversation of the harness | Home volume, at the path that the harness uses | SRC-7 of Search |
| Memory file of the harness | Home volume, at the path that the harness uses | Table 1 of Harnesses |
| Files that a person drops into a terminal | `/home/agent/drops` | Section 4 of Client state |
| Checkpoints and undo points | Git references in the code volume | SNP-31 to SNP-44 of Snapshot |
| Ownership record | On the host, outside each volume that the agent can write | STO-31 and STO-32 of Store |
| Socket of the agent command | `/run/mindhead/guest.sock`, not in a volume | CMP-8 of Components |
| Mindhead programs and the harness | `/opt/mindhead`, in the image | IMG-2 of Images |

A delivered file is a copy. The agent can change it.
The supervisor records the revision that it delivered, and can thus tell a change of the agent from a newer original.
A change of a copy never changes the original.

## 5. Requirements

### Identity

- **DAT-1** The controller must refuse an identifier or a name that does not obey table 1.
- **DAT-2** The controller must reserve each new record key before use and never replace a different record with it.
- **DAT-3** The controller must not change an identifier after a rename or a restart.
- **DAT-4** The controller must keep a name with a suffix in the limits of table 1.
- **DAT-5** If a task name is empty after the conversion of its characters, the controller must refuse it.
- **DAT-6** The controller must keep the parts of a composite key separate.
- **DAT-7** The controller must not use the identifier of a removed workspace again when a record refers to it.

### Relations and authority

- **DAT-8** The controller must be the only component that writes the records of tables 2 to 6.
- **DAT-9** The controller must keep the relations and the contents of each row of tables 2 to 6.
- **DAT-10** The controller must refuse a new workspace record unless it names exactly one host and one project.
- **DAT-11** The controller must connect a task to its attempts by identifier and not by the name of a workspace.
- **DAT-12** The controller must keep the reasons for a task separate from its dependencies.
- **DAT-13** The controller must give each entry of a message queue a different position.
- **DAT-14** The controller must keep the source of each text from outside together with the text.
- **DAT-15** The controller must give a record a new revision for each change and for its deletion.
- **DAT-16** The controller must keep an approval for each project and an assessment for each content revision.
- **DAT-17** The controller must put a reference to a credential into a record, and never the credential.
- **DAT-18** If the controller cannot read a value again, it must keep the earlier value with its time and mark it.
- **DAT-19** After a removal, the controller must connect the task history to the removal record.
- **DAT-42** The controller must keep up to 10000 events in the history of one task.
- **DAT-43** At this limit, the controller must delete the oldest event except a test exception, and mark the history as cut.
- **DAT-30** When the controller deletes an object, it must delete and keep the records of table 8.
- **DAT-31** After each start, the controller must find each reference to an absent record and show it as a problem.
- **DAT-32** The controller must keep each value of table 7 together with the time at which it got the value.
- **DAT-33** After a restart, the controller must show each value of table 7 as not known until it reads the value.

### Lifetime and form

- **DAT-37** The controller must keep a removal record until a person deletes it.
- **DAT-38** The controller must delete the saved work of a removal record only after a loss confirmation of a person.
- **DAT-39** Each component must make the identifiers of messages and operations with a cryptographic random source.
- **DAT-40** The controller must refuse a host name that differs from a different host name only in capital letters.
- **DAT-41** A client must keep only view preferences and text that the person did not send in the local storage.

### Files of the controller

- **DAT-34** The controller must keep each file of table 9 in the directory that the table names.
- **DAT-35** The controller must make each file of table 9 readable and writable only for the account of the person.
- **DAT-36** The controller must accept the names and types of table 10 in the harness definitions file.

### Labels

- **DAT-20** The controller must put the labels of table 11 on each object that it makes on an engine.
- **DAT-21** The controller must give each engine object the name of table 12, and never use the display name in it.
- **DAT-22** The controller must not put a secret or a credential into a label.
- **DAT-23** If the labels of an object do not agree with its identity, the controller must not remove the object.
- **DAT-24** The controller must not control a workspace only because of a label.
- **DAT-25** The controller must not remove a repository volume that a different workspace uses.

### Volume contents

- **DAT-26** The controller must mount the repository volume of the project at `/mindhead/repo`.
- **DAT-27** The supervisor must keep each file of table 14 in its location, also after a restart.
- **DAT-28** The controller must change a repository volume only through its helper container.
- **DAT-29** The supervisor must keep the revision of each file that it gave separate from later changes to that file.

## 6. Verification

Use a temporary installation with two hosts and two projects. Make two workspaces in each project.
A test engine and a test store give the necessary failures.
To read a record, use the store of the temporary installation.

| Requirement | Procedure |
| --- | --- |
| DAT-1 | For each row of table 1, make an object with a value at each limit. Make sure that the controller accepts it. Use a value one character above the limit, and a value with a forbidden character. Make sure that the controller refuses the two values and names the rule. |
| DAT-2 | Set the random source to give the same value two times. Request two projects at the same time. Make sure that the two projects have different identifiers and that no record replaced a different one. |
| DAT-3 | Record the identifier of a workspace and of its host. Rename the two objects and start the controller again. Make sure that the identifiers and all references to them are the same. |
| DAT-4 | Make a workspace with a name of 40 characters. Request a second one with the same prompt words. Make sure that the second name ends with a number and has at most 40 characters. |
| DAT-5 | Request a task with the name `!!!`. Make sure that the controller refuses it and that there is no task and no workspace. |
| DAT-6 | For one workspace, make pull requests for the branches `a/b` and `a-b`. Start the controller again. Make sure that the store has two pull request records with the correct branches. |
| DAT-7 | Remove a workspace that a task history names. Set the random source to give its identifier. Make a new workspace. Make sure that it has a different identifier. |
| DAT-8 | Record each write to the store. Send a change from the window, from the CLI and from a supervisor. Make sure that only the controller process wrote to the store. |
| DAT-9 | Make one object for each row of tables 2 to 6, with a different value in each field. Start the controller again. Compare each record with its row. Make sure that all relations and values are the same. |
| DAT-10 | Request a workspace without a host, then without a project, then with two hosts. Make sure that the controller refuses each request and writes no record. |
| DAT-11 | Start a task, rename its workspace and do a retry with a different workspace name. Make sure that the task has two attempts and that each one names the correct workspace identifier. |
| DAT-12 | Plan a task with an earlier task as the reason and without a dependency. Make sure that the record names the reason, and that the task starts without a wait for the earlier task. |
| DAT-13 | Add three queue entries. Move two of them at the same time from two clients. Make sure that each entry has a different position. Make sure that the queue of a different workspace did not change. |
| DAT-14 | Put a shell command into a report and into the description of a skill. Read the two records. Make sure that each text has its source, and that no program started. |
| DAT-15 | Read the revision of a review note. Change the note, then delete it. Make sure that each action gave a new revision for this note and no new revision for other notes. |
| DAT-16 | Approve one content revision of a public skill in the first project. Start an agent with it in the second project. Make sure that the controller requests a new approval. Change one file of the skill. Make sure that the old assessment does not apply. |
| DAT-17 | Set a login, a key and a secret with known texts. Look for the three texts in the store and in its copies. Make sure that they are absent. |
| DAT-18 | Read the state of a pull request. Break the connection to the git host and read it again. Make sure that the record has the earlier value, its time and the mark `not known`. |
| DAT-19 | Remove the workspace of a task. Open the task history. Make sure that it leads to the removal record with the git reference of the saved work. |
| DAT-20 | Make a workspace, a room, an assessment container and an image. Read the labels of each object. Make sure that each label of table 11 that applies is there with the correct value. |
| DAT-21 | Make a workspace with a nested engine and rename it. List the objects on the host. Make sure that each name agrees with table 12 and that no name contains a display name. |
| DAT-22 | Set a login and a secret with known texts for a project. Start a workspace. Look for the texts in all labels. Make sure that they are absent. |
| DAT-23 | Change the project label of a volume. Request the removal of its workspace. Make sure that the volume stays and that the person gets one message with the cause and the next step. |
| DAT-24 | Make a container by hand with the labels of a workspace. Request its stop and its removal. Make sure that the controller refuses the two commands because the ownership record is absent. |
| DAT-25 | Start two workspaces of one project on one host. Remove the first. Make sure that the second still reads the commits at `/mindhead/repo`. |
| DAT-26 | Start one workspace for each combination of project and host. Make sure that each workspace has the volume of its project at `/mindhead/repo`, with the commits of its origin. |
| DAT-27 | Make a checkpoint, do a test run and send a message. Restart the workspace, which replaces its containers. Make sure that each file of table 14 that applies is there with its earlier contents. |
| DAT-28 | Try to write to `/mindhead/repo` from a workspace. Make sure that the write fails. Do a refresh after a new commit in the origin. Make sure that a helper container wrote the commit, and that the workspace can read it. |
| DAT-29 | Change one file of a delivered skill in the workspace. Read the record of the delivered skills. Make sure that it has the delivered content revision. Make sure that the file differs from it, and that the library did not change. |
| DAT-42, DAT-43 | Give a task 10000 events, with a test exception as the second one. Make sure that each event is there. Add one more event. Make sure that the first event is absent and that the test exception stays. Make sure that `mindhead show --history` tells that older events are absent. |
| DAT-30 | For each row of table 8, make an object with all the records that the row names. Remove the object. Make sure that the first group of records is absent and that the second group stays. |
| DAT-31 | Stop the controller. Delete the record of a project that has a workspace from the store. Start the controller. Make sure that it shows the workspace and the absent project as a problem, and shows all other workspaces. |
| DAT-32 | Get each value of table 7 with a fixed clock. Make sure that each value has the time of its read. |
| DAT-33 | Read the load values of a host. Stop the controller, break the connection to the host and start the controller. Make sure that the client shows the load values as not known, and not as zero or as present values. |
| DAT-34 | Make each file of table 9 through its usual operation. List the Mindhead directories. Make sure that each file is in the directory of its row and that there is no other file. |
| DAT-35 | Set the file mask of the shell to `000` and start the controller. Make each file of table 9. Make sure that no other account can read or write a file. |
| DAT-36 | Write a harness definitions file with each name of table 10. Start an agent with this harness. Make sure that each element has its effect. Give one name a value of a different type. Make sure that the client shows the name and refuses the definition. |
| DAT-37 | Remove a workspace and its project. Set the clock to two years later and start the controller again. Make sure that the removal record is there. Delete it as a person. Make sure that it is absent. |
| DAT-38 | Delete a removal record without `work`. Make sure that the git reference of the saved work stays. Repeat with `work` and no loss confirmation. Make sure that the controller refuses it. Repeat with one. Make sure that the reference is absent. |
| DAT-39 | Record 10000 identifiers of operations and messages from two clients. Make sure that each one has the form of table 1 and that no two are equal. Examine the source of the random digits. |
| DAT-40 | Add a host with the name `Build`. Add a second one with the name `build`. Make sure that the controller refuses it and names the first host. |
| DAT-41 | Use each view of the window and type text in each input field. Read the local storage. Make sure that it has only view preferences and text that was not sent. |
