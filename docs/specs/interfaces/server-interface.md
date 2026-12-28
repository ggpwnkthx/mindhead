# Server interface

Domain: Interfaces
Identifier: API

## 1. Purpose

The window and the CLI control Mindhead through one server on the machine of the person.
This specification gives the operations of that server, their results and the rules for a connection that breaks.
A person can then write a different client, and a tester can examine each operation.

## 2. Scope

This specification includes:

- the routes, the credentials in a request and the checks of the source of a request
- the form of an answer, the status and the three results
- the repeat of a change
- the state connection and the terminal connections
- the catalog of all methods.

This specification does not include these subjects:

- the behavior of each operation. The last column of the catalog names the specification.
- who has access. Refer to CMP-11 to CMP-14 and CMP-37 of Components.
- how the window uses and shows the state. Refer to CLS-1 to CLS-15 of Client state.
- how the controller saves a change. Refer to STO-1 to STO-11 of Store.
- the parts and the codes of an error. Refer to DGN-16 to DGN-24 of Diagnostics.
- the sample data. Refer to DMO-13 to DMO-20 of Demo mode.
- the commands of a person. Refer to CLI-1 to CLI-50 of Command line.

No specification gives the exact name and type of each parameter. Open item 6 has the options.

## 3. Terms

| Term | Definition |
| --- | --- |
| API | Application programming interface. It is the set of operations that a program gives to other programs. |
| API version | A number that identifies one contract between the server and a client. |
| HTTP | The Hypertext Transfer Protocol. |
| JSON | JavaScript Object Notation, a text format for data. |
| method | The name of an operation in a request. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| CLI | The `mindhead` command on the machine of the person. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. |
| workspace | The containers, the volumes and the network of one agent. |
| state connection | The connection that carries state from the server to a window. |
| revision | A value that identifies a version of the state. |
| full state | A complete copy of the state that the server sends to a window. |
| update | A message with the changes between two revisions. |
| recovery point | A revision that the server identifies for the window to reach after a loss of continuity. |
| terminal | The text interface that gives input to a program and shows its output. |
| terminal connection | The connection that carries data between the terminal view and the server. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| MiB | A mebibyte, or 1048576 bytes. |
| record | One item in the store, with a kind and an identifier. |
| preview | The part of the window that shows a port of a workspace. |
| store | The database in which the controller keeps its records. |
| report | The message in which an agent gives its result. |
| link | The data connection between the controller and one supervisor. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| credential | Data that gives a program access to a service. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| loopback address | The address of the local network interface in a network namespace. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| remote object | An object that the controller cannot read or change directly, for example a host, a container, a workspace, a git host or a provider. |
| demo mode | The mode that uses sample data for the product. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| ignored file | A file that git does not track because of an ignore rule. |
| saved work | A snapshot that is in the mirror. |
| undo point | The checkpoint that the supervisor makes immediately before a restore. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| input authorization | The permission of a person for input at a harness prompt. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| queue entry | One message in a message queue, with its position and delivery data. |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. |
| publication request | The request of an agent to publish one commit to one branch. |
| test command | The command of a project that starts its tests. |
| public skill | A skill in a public repository. |
| save version | The base version, or the file version that the person approves for a write. |
| activity event | One item of the record of an agent, with an identifier and a time. |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. |
| local port | The port of a forward on the machine of the person. |
| test run | One execution of a test command in a workspace, with its result. |
| external system | A machine, a program or a service that is not a part of Mindhead and that Mindhead works with. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| deep examination | A host examination that also starts temporary containers and a nested container. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| project setting | One value of a project that a person can change. |
| saved command | One line for the shell that a person keeps and starts in a workspace. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| harness tests | The tests that a harness version must pass before an agent gets it. Table 2 of Harnesses gives them. |
| host examination | The set of checks that the controller does on a host. It uses no earlier answer. |
| host fact | One value that a host examination reads, for example the engine version. |
| load value | A value that tells how busy a host is, for example the free memory. |
| global setting | One value that applies to the full installation and not to one project. |
| public repository | A git repository on the internet from which a person selected skills. |
| workspace port | A port on which a program in a workspace listens. |
| device permission | The decision of a person that a workspace or a project can use a serial device. |
| additional identity | A second identity that a serial device shows when a different program runs on it. |
| provider status | The condition of one provider: `limited`, `near`, `ok` or `unknown`. Table 2 of Usage gives the definitions. |
| content revision | The SHA-256 hash of the paths, the contents and the executable marks of all files of a skill. |
| pinned commit | The commit of a public repository that Mindhead reads until a person requests an update. |
| assessment result | The result of an assessment: `nothing found`, `found` or `unclear`. |
| scheduled time | One time at which a schedule must have an effect. |
| schedule run | The effect of a schedule for one scheduled time, with its result. |
| workspace examination | The set of reads that give the condition of one workspace when a person asks for it. |
| check result | The result of one check of an examination: `ok`, `fail` or `not known`. |
| seen mark | The time at which a person last examined an agent in the window. |
| kept text | The text that the controller keeps in its store for the search. |
| search gap | A part of the sources that a search did not examine, with its cause. |
| request identifier | A value that the server gives to each request, and that connects an error message to its log entries. |
| error code | A short fixed name for one type of error, for example `host-no-answer`. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. |
| product version | The version number of a release, in the form `MAJOR.MINOR.PATCH`. |
| source address | The text that tells where the repository of a project is: a git address or a directory. |
| secret range | The workspaces that can get a secret: those of one project, or those of all projects. |
| usage figure | One value that tells how much of a plan or of a balance is used or available. |

## 4. Concepts

### Two clients and one server

The controller has one HTTP server. The window and the CLI are its clients.
The window is a set of pages that the server also sends. The CLI is a program on the same machine.
The two clients use the same operations. Thus an operation has the same effect from each of them.

Three types of traffic use the server:

- a call, which asks for one operation and gets one answer
- the state connection, which sends each change of the state to a client
- a terminal connection, which carries the bytes of one terminal.

The default address is `http://127.0.0.1:4310` under CMP-11 of Components.
A client uses `GET /health` to learn if Mindhead answers at this address. This answer needs no credential and contains no data.

Table 1: The routes

| Route | Input | Answer on success |
| --- | --- | --- |
| `GET /health` | None | The text `mindhead` |
| `POST /api/login.code` | An empty object, with the server token | `{"result":{"code":"..."}}` |
| `POST /login` | `{"code":"..."}` | `{"token":"..."}` |
| `POST /api/<method>` | A JSON object with the parameters, for example `{}` for `state` | `{"result":...}` |
| `/ws/events` | WebSocket request | State connection |
| `/ws/terminal?workspace=<id>&terminal=<id>` | WebSocket request | Terminal connection |

### Credentials

The server token is the one secret that opens the server. The server makes it from 32 random bytes.
The text form uses `base64url` without `=` characters, thus it can be in a header.
The CLI reads the server token from the server contact file under CMP-21 of Components.

The browser cannot read that file. It gets the server token in these steps:

1. The CLI asks the server for a sign-in code. The server makes the code from 18 random bytes.
2. The CLI opens the browser with an address that ends with `#code=` and the code.
3. The window removes the code from its address and sends it to `POST /login`.
4. The server accepts the code one time and gives the server token.

The part of an address after `#` stays in the browser. The server and a proxy never see it.
But the browser keeps the address in its history, thus the window removes the code first.
CMP-12 to CMP-14 and CMP-37 of Components give the rules for the token and the 10 minutes of a code.

A call has the header `Authorization: Bearer <token>`.
A browser cannot add this header to a WebSocket request. It can only offer names of subprotocols.
The window thus offers two names in `Sec-WebSocket-Protocol`: first `mindhead`, then the server token.
The server selects `mindhead`. If it selects the token, the answer header contains the secret.

### Pages from other sites

A person has pages of other sites open in the same browser. Such a page can send a request to `127.0.0.1`.
Two headers let the server find such requests:

- `Host` gives the address that the browser used. A page can use a name of its own that leads to `127.0.0.1`.
- `Origin` gives the web origin of the page that made the request.

The server knows the addresses of its own window. It refuses all others.
A preview shows a page from a workspace. It has a different port, and thus a different web origin.
The CLI is not a browser and sends no `Origin`. An absent `Origin` does not prove who the sender is, thus the token stays necessary.

Before some requests to a different web origin, a browser asks the server for permission. This question is a preflight.
Without a permission in the answer, the browser does not send the request.
But a page can send a simple form without a preflight. The browser only keeps the answer from the page.
Thus the server accepts only `application/json`, which a form cannot send.

### Calls, results and errors

One call has one answer. The answer has either `result` or `error`.
A call that gives no data has `null` in `result`.
DGN-16 to DGN-24 of Diagnostics give the parts of an error: what occurred, the cause, the next step, the error code and the request identifier.

An answer gives one of the three results of ENG-1 of Engine results.
The client learns the result from the status and from the field `outcome` of an error, which is `failure` or `not known`.
If the client gets no answer, it can only record the result as not known.

Table 2: The status of an answer

| Status | Meaning | Result |
| --- | --- | --- |
| `200` | The operation occurred, or it started and continues | Success |
| `400` | A parameter or the JSON is not correct | Failure |
| `401` | The credential or the code is not correct | Failure |
| `403` | The `Host` or the `Origin` is not permitted | Failure |
| `404` | The route or the method does not exist | Failure |
| `405` | The HTTP verb is not correct | Failure |
| `409` | A revision, a confirmed effect or an operation identifier does not agree | Failure |
| `413` | The body is above the size limit | Failure |
| `429` | The rate is above the limit | Failure |
| `500` | The operation failed after its start, or its effect is not known | The field `outcome` tells which one |

### Repeat of a change

A connection can break after the server gets a call and before the client gets the answer.
The client then does not know if the operation occurred.
If it does nothing, work can be absent. If it repeats the call, the operation can occur two times.

The operation identifier solves this. The client makes one for each intention and sends it with each try.
The controller writes the identifier and the intention to the store before the operation starts, and the result after it ends.
For a second call with the same identifier, there are three cases:

- The record has a result. The controller returns it.
- The operation continues. The controller waits for it or returns that it continues.
- The controller stopped during the operation. The controller first examines the effect, for example with a read of the engine.

The code exchange and the bytes of a terminal have no operation identifier. API-3 and API-30 give their rules.

Table 3: The classes of the methods

| Class | Where the effect is | When the result is not known | Repeat |
| --- | --- | --- | --- |
| Read | There is no effect. | The source did not answer. The answer shows this, and never an empty list. | Safe |
| Record | In the store of the controller, in one transaction | Only when the answer to the client is lost | Safe with the same operation identifier |
| Host | On a host or in a workspace | The host, the engine or the supervisor gave no answer | Safe with the same operation identifier. The controller examines the effect first. |
| External | At a git host, a provider or a registry | The external system gave no answer | Safe with the same operation identifier. The controller examines the effect first. |
| Delivery | In the terminal of an agent | The queue entry gets the mark `maybe` | Safe with the same delivery identifier under DLV-5 to DLV-12 of Delivery |

In each class, success means that the full effect occurred. Failure means that the operation did not occur, or that the controller restored the condition before it.

Some operations need minutes, for example the start of a workspace.
Their answer tells only that the operation started. The state then shows the progress and the result.
The column "Result" of the catalog has the word "continues" for these operations.

### Compatibility

The CLI and an open window can be from a different release than the server.
The API version is the number of the contract between them. It covers the calls and the messages on the two connections.
The client and the server each support some versions. They use the highest one that both have.
A new optional field does not change the version, because an older receiver can ignore it.
A new condition for an effect is different. If the receiver ignores it, it does the incorrect operation.

### The state connection

The window needs the present state of all objects. A question at short intervals gives old data and much traffic.
The server thus sends the state one time and then only the changes.
CLS-1 to CLS-7 of Client state give the rules for the full state, the updates and the revisions.

Each message is a JSON object with `type`:

- `state` has the revision, and either all objects or the changes from one revision to the next.
- `announce` has a text for the person. It changes no object.

A change has the kind and the identifier of an object, and one action: add, replace or delete.
A delete is always explicit. An object that a message does not name did not change.
After a new connection, the client sends its last complete revision. The server names the recovery point.
When the client reaches that revision, its copy is current again.

Table 4: The objects of the state

| Object | Contents for a client |
| --- | --- |
| Server | Product version, API versions, time, demo mode and problems of the controller |
| Host | Name, host state, host facts, load values, container list condition and harness versions |
| Project | Project settings, orchestrator settings, start limit and refresh condition |
| Workspace | Stored state and shown state, progress, agent state with source and age, terminals, ports, change summary and last test run |
| Task | The task with its dependencies, attempts, status and cause of a wait |
| Queue entry | Text, position, delivery status and cause of a wait |
| Inbox entry | Each entry of table 2 of Navigation, with its action |
| Review note, pull request and publication request | The record of Data model |
| Removal record | The record of Data model |
| Forward, preview and device | Address, condition and permissions |
| Login, provider and secret | Names, projects and times. PRJ-33 of Projects keeps the values out. |
| Usage | Usage figures, provider status and preferences |
| Harness and model | Versions, test results and facts about models |
| Skill, skill repository and skill decision | Names, content revisions, projects and assessment results |
| Template, saved command, schedule and schedule run | The records of Data model |
| Setting | Each global setting with its value |
| Bad record | Kind, identifier and cause |

Large data is not in the state. A client asks for it with a call when a person opens it.
Examples are a diff, a file, a conversation, the output of a test run and the files of a skill.

### Terminal connections

A terminal connection carries bytes in binary messages and controls in JSON messages.
The first message from the server is `reset`. Its field `snapshot` has the terminal screen, and `cols` and `rows` have its size.
After it, the output arrives in binary messages.
The client sends input in binary messages, and a new size in a message with `cols` and `rows`.

A new connection starts again with `reset`. The server does not keep input from an old connection.
A key press that arrives late can answer a different question. CLS-19 to CLS-23 of Client state give the rules in the window.
The end of a connection does not end the terminal, as CMP-25 of Components tells.

A client can read more slowly than a program writes. The output that waits for the client is the backlog.
Without a limit, one slow client can use all the memory of the controller.

### How to read the catalog

Tables 5 to 14 give each method. A method that changes something also has an operation identifier.
The input `workspace`, `project` or `host` is an identifier. The last column names the specification that has the behavior.
Open item 6 is about the exact names and types of the parameters.

Table 5: State, search and examination

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `state` | Get the full state one time | None | All objects of table 4 with the revision | Read | CLS-1 of Client state |
| `search` | Find words in conversations | Query, optional project or workspace | Hits and search gaps | Read | SRC-1 to SRC-26 of Search |
| `search.forget` | Delete the kept text of a removed workspace | Workspace | Confirmation | Record | SRC-13 of Search |
| `activity.list` | Read the activity events of an agent | Workspace, cursor and direction | One event page with its coverage | Read | CHT-1 to CHT-15 of Chat, SRC-35 of Search |
| `agent.read` | Read the last lines of the agent terminal | Workspace and number of lines | Text, with a mark if it is cut | Read | LNK-27 of Link messages |
| `agent.seen` | Set the seen mark of an agent | Workspace and turn | Confirmation | Record | NAV-24 of Navigation |
| `log.read` | Read log entries | Workspace, host or request identifier, and time | Log entries | Read | DGN-11 to DGN-13 of Diagnostics |
| `log.level` | Change the level of the log | Level | Confirmation | Record | DGN-14 of Diagnostics |
| `record.delete` | Delete a bad record | Kind and identifier | Confirmation | Record | STO-21 of Store |
| `setting.put` | Change one global setting | Name and value | The stored value | Record | PRJ-22 to PRJ-28 of Projects |

Table 6: Hosts

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `host.add` | Add a host | SSH target, optional name, port, identity file and engine | The host. The host examination continues. | Host | HST-2 to HST-9 of Hosts |
| `host.update` | Change the name, the engine or the login policy | Host and new values | The host | Record | HST-5, HST-15 and HST-40 of Hosts |
| `host.remove` | Forget a host that is not in use | Host | Confirmation | Record | HST-49 and HST-50 of Hosts |
| `host.probe` | Do a host examination, or a deep examination | Host, and if it is deep | A check result for each check | Host | HST-16 to HST-33 of Hosts, DGN-25 of Diagnostics |
| `host.prune` | Remove old Mindhead objects that no workspace uses | Host | Each removed object and each failure | Host | IMG-34 to IMG-38 of Images |

Table 7: Projects

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `project.found` | List the repositories in the directories of the person | None | Paths | Read | PRJ-1 of Projects |
| `project.add` | Add a project | Source address, optional name, host and harness | The project, after the first copy | External | PRJ-1 to PRJ-8 of Projects |
| `project.update` | Change project settings and orchestrator settings | Project and the new values | The project | Record | PRJ-9 to PRJ-16 of Projects |
| `project.remove` | Remove a project | Project, if its workspaces go too, and the confirmed effect | Mirror path and git references of the saved work | Host | PRJ-41 to PRJ-50 of Projects |
| `project.branches` | List the branches of the origin | Project | Branches, with the time of the refresh | Read | GIT-4 of Git flow |
| `project.issues` | List the open issues at the git host | Project | Issues, with a mark if the list is incomplete | Read | GIT-44 to GIT-46 of Git flow |

Table 8: Workspaces

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `workspace.create` | Start a new agent | Project and task prompt or template. Optional name, base, host, harness, model, skills and limits. | The workspace. The start continues. | Host | T1 of Lifecycle, TPL-16 of Prompts |
| `workspace.fromIssue` | Start a new agent for one issue | The same input, with the number of the issue | The workspace. The start continues. | Host | GIT-45 of Git flow |
| `workspace.start` | Start a workspace that does not run | Workspace | The start continues. | Host | LFC-6 to LFC-16 of Lifecycle |
| `workspace.renew` | Replace the containers | Workspace and the confirmed effect | The restart continues. | Host | LFC-13 of Lifecycle, IMG-32 of Images |
| `workspace.others` | List the processes and drafts that a restart ends | Workspace | Processes and drafts | Read | IMG-32 of Images |
| `workspace.stop` | Stop the containers | Workspace | The stop continues. | Host | ENG-17 and ENG-18 of Engine results |
| `workspace.archive` | Stop a workspace and set its archived mark, or remove the mark | Workspace, and if it is archived | The workspace with its new mark | Host | Section 4.10 of Lifecycle, NAV-22 of Navigation |
| `workspace.remove` | Remove a workspace | Workspace, and the loss confirmation if it is necessary | Saved work and omitted items | Host | SNP-17 to SNP-26 of Snapshot |
| `workspace.takeover` | Get control of an adopted workspace | Workspace | The workspace and its earlier owner | Host | STO-37 to STO-43 of Store |
| `workspace.rename` | Change the display name | Workspace and name | The name | Record | DAT-1, DAT-3 and DAT-21 of Data model |
| `workspace.pin` | Set or remove the pin | Workspace, and if the pin is set | Confirmation | Record | CLI-17 of Command line |
| `workspace.model` | Change the model of the agent | Workspace and model | The model. The start of the harness continues. | Host | HRN-46 to HRN-50 of Harnesses |
| `workspace.allow` | Change the destinations of one workspace | Workspace and list of names | The list | Host | EGR-43 and EGR-44 of Network access |
| `workspace.blocked` | List the refused connections | Workspace | Destination, port, time and cause | Read | Network access |
| `workspace.audit` | Do the audit again | Workspace | A check result for each check | Host | DGN-32 of Diagnostics, ISO-21 to ISO-24 of Containers |
| `workspace.examine` | Do a workspace examination | Workspace | The values of table 4 of Diagnostics | Read | DGN-30 and DGN-31 of Diagnostics |
| `workspace.usage` | Read the use of processor, memory and disk | Workspace | The values with their time | Read | ENG-29 of Engine results |

Table 9: Text to agents and terminals

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `agent.launch` | Start the harness again after its end | Workspace, optional prompt, and if the conversation continues | The start continues. | Host | LFC-14 to LFC-16 of Lifecycle |
| `agent.say` | Send a text now | Workspace, text and optional input authorization | Delivery status | Delivery | DLV-16 to DLV-20 of Delivery |
| `queue.add` | Add a message to the message queue | Workspace and text | The queue entry | Record | DLV-24 of Delivery |
| `queue.update` | Change the text of a queue entry | Entry, revision and text | The entry with a new delivery identifier | Record | DLV-2 of Delivery |
| `queue.hold` | Hold an entry that a person edits | Entry, client, and if the hold is on | Confirmation | Record | CLI-23 of Command line |
| `queue.move` | Change the position of an entry | Entry and position | The new sequence | Record | STO-8 of Store |
| `queue.delete` | Delete one entry | Entry | The deleted text | Record | CLI-23 of Command line |
| `queue.clear` | Delete all entries | Workspace and revision | The deleted entries | Record | CLI-24 of Command line |
| `queue.putBack` | Restore deleted entries | Workspace and entries | The new sequence | Record | DLV-24 of Delivery |
| `queue.pause` | Pause or continue the message queue | Workspace, and if it is paused | Confirmation | Record | CLI-24 of Command line |
| `queue.send` | Send one entry now | Entry or text, and optional input authorization | Delivery status | Delivery | DLV-25 and DLV-26 of Delivery |
| `terminal.shell` | Open a shell | Workspace | Terminal identifier | Host | CMP-25 of Components |
| `terminal.close` | End a terminal and its program | Workspace and terminal | Confirmation | Host | CMP-25 of Components |
| `command.run` | Run a saved command | Saved command, workspace, optional terminal, and if the call waits | Exit code and output, or terminal identifier | Host | TPL-18 to TPL-24 of Prompts |

Table 10: Files, changes and checkpoints

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `file.list` | List a directory | Workspace and path | Names, types and sizes, with a mark if the list is cut | Read | REV-1 of Review, LNK-34 of Link messages |
| `file.read` | Read a file | Workspace and path | Contents, size and version | Read | REV-3 and REV-4 of Review, CLS-28 of Client state |
| `file.write` | Save a file | Workspace, path, contents and save version | The new version, or a conflict | Host | CLS-35 of Client state |
| `repo.status` | Read the branch and the changed files | Workspace | Branch, base, commits and files | Read | REV-8 of Review |
| `repo.refresh` | Read the branch, the origin and the pull request again | Workspace | The three conditions, each with its time | External | GIT-1 to GIT-4 of Git flow |
| `repo.diff` | Read the diff | Workspace and optional path | The diff, with the names of cut files | Read | REV-6 to REV-12 of Review |
| `repo.against` | Compare one file of two workspaces | Two workspaces and path | The two versions with their bases | Read | REV-46 to REV-48 of Review |
| `repo.log` | List the commits of the branch | Workspace | Commits | Read | REV-8 of Review |
| `repo.commit` | Make a commit of all changes | Workspace and message | The commit identifier | Host | GIT-22 of Git flow |
| `repo.discard` | Undo the changes of a file | Workspace, path and version | The number of the checkpoint | Host | REV-15 to REV-18 of Review |
| `repo.restore` | Undo a hunk, or restore it | Workspace, path, hunk, and if it is a restore | The number of the checkpoint | Host | REV-15 to REV-18 of Review |
| `checkpoint.list` | List the checkpoints | Workspace | Number, time and cause of each one | Read | REV-27 of Review |
| `checkpoint.take` | Make a checkpoint | Workspace and optional label | Its number and the omitted items | Host | SNP-31 and SNP-44 of Snapshot |
| `checkpoint.diff` | Compare a checkpoint | Workspace, number and optional second number | The diff | Read | REV-28 of Review |
| `checkpoint.plan` | Show the effect of a restore | Workspace and number | Files that change, later commits and omitted items | Read | REV-29 of Review, SNP-32 of Snapshot |
| `checkpoint.restore` | Restore a checkpoint | Workspace, number, confirmed effect, and if the branch moves | The undo point and the items that stayed | Host | SNP-33 to SNP-37 of Snapshot, REV-30 to REV-33 of Review |
| `note.add` | Write a review note | Workspace, file, line, version and text | The note | Record | REV-19 and REV-20 of Review |
| `note.delete` | Delete a note | Note | Confirmation | Record | REV-20 of Review |
| `note.send` | Send all notes that wait | Workspace, optional text and input authorization | Delivery status | Delivery | REV-22 to REV-26 of Review |

Table 11: Tests, ports, previews and devices

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `tests.list` | List the test runs and the test command | Workspace | Test runs, and the command with its source | Read | REV-34 and REV-41 of Review |
| `tests.run` | Start a test run | Workspace and optional command | The test run with its identifier. It continues. | Host | REV-35 to REV-39 of Review |
| `tests.cancel` | End a test run | Workspace and test run | The state of the test run | Host | REV-37 of Review |
| `tests.get` | Read one test run | Workspace and test run | Failed tests, output and marks for cut data | Read | REV-38 to REV-44 of Review |
| `port.open` | Open a forward | Workspace, workspace port and optional local port | The local port | Host | PRT-10 to PRT-23 of Ports |
| `port.close` | Close a forward | Workspace and workspace port | Confirmation | Record | PRT-29 and PRT-33 of Ports |
| `preview.open` | Open a preview | Workspace and workspace port | The preview address | Host | PRV-1 and PRV-11 of Preview |
| `preview.close` | Close a preview | Workspace and workspace port | Confirmation | Record | PRV-10 of Preview |
| `device.add` | Add a serial device by its path | Path | The device | Record | DEV-3 of Devices |
| `device.share` | Give or end a device permission | Device, workspace or project, confirmation, and if it is on | The permissions of the device | Record | DEV-12 to DEV-17 and DEV-39 of Devices |
| `device.forget` | Delete an additional identity | Device and identity | The other identities | Record | DEV-11 of Devices |

Table 12: Orchestrators, tasks, answers and publication

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `orchestrator.begin` | Give a goal to the orchestrator of a project | Project, goal or template, optional settings and host | The workspace of the orchestrator, or the delivery status | Host | SUP-1 of Supervision, CLI-14 of Command line |
| `orchestrator.issues` | Give up to 10 issues as goals | Project and numbers of the issues | The same result | Host | CLI-14 of Command line, GIT-45 of Git flow |
| `orchestrator.update` | Change the harnesses, models, hosts and limits of the agents | Project and new values | The settings | Record | PRJ-9 of Projects |
| `orchestrator.pause` | Pause new starts, or continue and renew the start limit | Project, and if it is paused | Confirmation | Record | SUP-15 to SUP-18 of Supervision |
| `orchestrator.reset` | Replace an orchestrator that has no work | Project | The removal of the old one continues. | Host | CLI-14 of Command line |
| `orchestrator.remove` | Remove the orchestrator | Project, if its agents go too, and the confirmed effect | Saved work of each workspace | Host | SNP-17 to SNP-26 of Snapshot |
| `task.accept` | Tell the orchestrator that the person accepts a task | Task | Delivery status. The acceptance waits for the orchestrator. | Delivery | NAV-34 of Navigation, SUP-34 to SUP-39 of Supervision |
| `task.drop` | Drop a task | Task and the confirmed effect | The removal of its workspace continues. | Host | SUP-7 of Supervision |
| `inbox.answer` | Answer a question | Question and text | The recorded answer | Record | AGC-15 of Agent command, NAV-18 to NAV-21 of Navigation |
| `inbox.publish` | Approve or refuse a publication request | Request, commit, decision and optional reason | The publication continues, or the refusal | External | GIT-31 to GIT-36 of Git flow |
| `inbox.skill` | Approve or refuse a public skill | Request, content revision, decision and optional reason | The recorded decision | Record | SKL-20 to SKL-24 of Skills |
| `workspace.publish` | Publish the branch of a workspace | Workspace, commit, branch, title, body, and if a pull request is necessary. Optional force. | Branch and pull request, each with its result | External | GIT-37 to GIT-43 of Git flow |
| `workspace.pull` | Copy branches to a repository of the person | Workspace, directory, and if all branches go | The changed branches | Record | GIT-47 to GIT-49 of Git flow |
| `workspace.pr` | Read the pull request again | Workspace | State, with the time of each part | External | GIT-41 and GIT-43 of Git flow |

Table 13: Logins, secrets, use and harnesses

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `login.open` | Open a room for a sign-in | Provider, procedure and optional host | The room | Host | Logins, CMP-39 of Components |
| `login.send` | Send a text to the sign-in program | Room and text | Confirmation | Host | LNK-21 of Link messages |
| `login.found` | List the credential files in a room | Room | Paths without contents | Read | LGN-5 of Logins |
| `login.save` | Keep the login of a room | Room, name, files and projects | The login without its values | Record | LGN-1 to LGN-3 of Logins |
| `login.close` | Remove the room | Room | Confirmation | Host | CMP-39 of Components |
| `login.put` | Add credential files for a project | Name, files and projects | The login without its values | Record | LGN-13 of Logins |
| `login.token` | Store a token or a key | Provider and value | The login without its value | Record | LGN-2 and LGN-3 of Logins |
| `login.adopt` | Import the sign-in of a workspace | Workspace | The login without its values | Record | LGN-5 of Logins |
| `login.update` | Change the name, projects and harnesses of a login | Login and new values | The login | Record | LGN-13, LGN-15 and LGN-21 of Logins |
| `login.models` | Ask a provider for its models | Login | The models | External | HRN-39 to HRN-42 of Harnesses |
| `login.renew` | Renew a login now | Login | The renewal continues. | External | LGN-32 to LGN-41 of Logins |
| `login.out` | Delete a login | Login | The workspaces that had a copy | Record | LGN-27 of Logins, THR-30 of Threat model |
| `git.look` | Find the type of a git host | Address | Type and the necessary token | External | GIT-13 of Git flow |
| `git.login` | Store a token for a git host | Address, token and optional user name | The account without the token | External | GIT-13 and GIT-16 of Git flow |
| `service.put` | Add or change a provider definition | Name, protocol, address, models and optional key | The provider definition | Record | CLI-34 of Command line |
| `service.delete` | Delete a provider definition | Provider | Confirmation | Record | CLI-34 of Command line |
| `secret.set` | Store a secret | Secret range, name and value | Name and change time | Record | PRJ-31 to PRJ-38 of Projects |
| `secret.delete` | Delete a secret | Secret range and name | Workspaces with the old value | Record | PRJ-38 of Projects |
| `usage.refresh` | Ask the providers for their usage | Optional provider | Usage figures with their time | External | USG-13 to USG-18 of Usage |
| `usage.bias` | Set the preference for a provider | Provider and preference | The preference | Record | USG-36 to USG-39 of Usage |
| `usage.resetBias` | Set all preferences to `none` | None | Confirmation | Record | USG-37 of Usage |
| `harness.update` | Look for new harness versions | Optional harness | The harness tests continue. | External | HRN-15 to HRN-24 of Harnesses |
| `token.replace` | Replace the server token | None | The new server token | Record | THR-7 of Threat model |

Table 14: Skills, templates, saved commands and schedules

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `skill.get` | Read a skill of the library | Skill | Text and files | Read | SKL-6 and SKL-49 of Skills |
| `skill.put` | Add or change a skill of the library | Name, files and projects | Content revision and omitted files | Record | SKL-1 to SKL-4 of Skills |
| `skill.update` | Change the projects of a skill | Skill and projects | The skill | Record | SKL-5 of Skills |
| `skill.delete` | Delete a skill of the library | Skill | Agents that have a copy | Record | SKL-42 of Skills |
| `skill.give` | Give a skill to one agent | Workspace and skill | When the harness finds the skill, or a cause | Host | SKL-43 to SKL-46 of Skills |
| `skill.take` | Take a skill from one agent | Workspace and skill | Confirmation, or that the changed copy stays | Host | SKL-42 of Skills |
| `skill.repo.add` | Add a public repository | Address and optional projects | Pinned commit and skills | External | SKL-8 to SKL-16 of Skills |
| `skill.repo.get` | Read the skills of a pinned commit | Repository and commit | Skills with their items of section 4.5 of Skills | Read | SKL-12 and SKL-17 of Skills |
| `skill.repo.share` | Change the projects of a repository | Repository and projects | The projects | Record | SKL-16 of Skills |
| `skill.repo.update` | Move the pinned commit | Repository | New, changed and absent skills | External | SKL-14 and SKL-15 of Skills |
| `skill.repo.copy` | Copy a public skill to the library | Repository, skill, content revision and projects | The skill | Record | SKL-17 and SKL-18 of Skills |
| `skill.repo.delete` | Remove a public repository | Repository | Confirmation | Record | CLI-38 of Command line |
| `skill.public.get` | Read the contents of one content revision | Content revision | Text, files and items of section 4.5 of Skills | Read | SKL-22 of Skills |
| `skill.public.decide` | Change an earlier decision | Project, content revision and decision | The decision, and the agents that have the skill | Record | SKL-20 to SKL-26 of Skills |
| `template.put` | Add or change a template | Name, projects and text | The template | Record | TPL-1 to TPL-6 of Prompts |
| `template.delete` | Delete a template | Template | Confirmation | Record | TPL-8 of Prompts |
| `command.put` | Add or change a saved command | Name, projects, text and mark for the start | The saved command | Record | TPL-5, TPL-6 and TPL-25 of Prompts |
| `command.delete` | Delete a saved command | Saved command | Confirmation | Record | TPL-6 of Prompts |
| `schedule.put` | Add or change a schedule | Project, cron expression, time zone, action and text | The schedule and its next three scheduled times | Record | TPL-27 to TPL-29 and TPL-43 of Prompts |
| `schedule.next` | Calculate scheduled times before a save | Cron expression and time zone | The next three scheduled times | Read | TPL-28 of Prompts |
| `schedule.run` | Do a schedule run now | Schedule | The schedule run | Host | TPL-31 to TPL-42 of Prompts |
| `schedule.delete` | Delete a schedule | Schedule | Confirmation | Record | TPL-30 of Prompts |

Demo mode answers the same methods from its sample data. Table 1 of Demo mode gives the three types of operations there.

These commands of the CLI use no method, because the server cannot run at the same time or is not necessary:
a recovery from a backup, a downgrade, the uninstallation, the host login and the fault report.

## 5. Requirements

### Access

- **API-1** The server must use port `4310` by default and answer `GET /health` with only `mindhead`.
- **API-2** The client must use the credential forms of section 4 for each connection and call.
- **API-3** The server must give the two code routes of table 1 with the JSON forms of that table.
- **API-4** After sign-in, the window must remove the code from the browser history before it loads other resources.
- **API-5** The server must select only `mindhead` in a successful WebSocket handshake.
- **API-6** The server must refuse a request if its `Host`, or an `Origin` that it contains, is not a permitted address.
- **API-7** The server must not send a header that lets a page of a different web origin read an answer.
- **API-8** If the server cannot examine the addresses, it must refuse protected routes and the exchange of a code.
- **API-9** The server must tell the client not to cache an answer that contains the token or a code.

### Calls

- **API-10** The server must accept only `POST` with an `application/json` object on API routes.
- **API-11** Before the server starts an operation, it must examine the method and its parameters.
- **API-12** For each API call, the server must return a status of table 2 and either `result` or `error`.
- **API-14** If an answer is lost or not correct, the client must record the result as not known.
- **API-15** The controller must record each change with its operation identifier before it starts, and the result after it ends.
- **API-16** For a repeated change, the controller must return the recorded result or examine the effect, without a second effect.
- **API-17** The controller must refuse an operation identifier that a different method or different parameters used.
- **API-18** The server must send text from outside only in data fields that name its source.

### Versions

- **API-19** The client and the server must agree on one API version before the first operation or terminal data.
- **API-20** Without a common API version, the server must refuse operations and name the versions that it supports.
- **API-21** Each receiver must ignore an unknown optional field and refuse an unknown mandatory function before it starts an operation.

### State

- **API-22** For each state connection, the client must send its last complete revision or tell that it has none.
- **API-23** The server must put the revision in each `state` message and the action for each object in each update.
- **API-24** After a new connection, the server must identify a recovery point.
- **API-25** If the state history starts again, the server must make this visible in the revision.
- **API-26** When the client gets `announce`, it must not change its state revision.

### Terminals

- **API-27** The server must connect each terminal connection to exactly one terminal of one workspace.
- **API-28** On each new terminal connection, the server must send a `reset` before the terminal output.
- **API-29** The server must send input and correct dimensions only to the terminal of that connection.
- **API-30** If terminal input fails, the server must close that connection and not send the input again.

### Capacity

- **API-31** The server must refuse a request body above 64 MiB, also without a length header.
- **API-32** For a message above 4 MiB or a backlog above 32 MiB, the server must close only that WebSocket.
- **API-33** Above the approved request rate, the server must refuse the call and give the time for a new try.

### Credential generation

- **API-34** The server must make each token and each code with the random bytes and the text format of section 4.
- **API-35** If the server cannot read the server token, it must refuse the sign-in and not make a new token.
- **API-36** The server must refuse two credential headers or an incorrect one before it compares the server token.

### Change results

- **API-37** The client must send an operation identifier with each change and keep it until the result is known.
- **API-38** After the start of a change, the server must tell a failure apart from a result that is not known.
- **API-39** The server must refuse a change that has no operation identifier.

### Catalog

- **API-40** The server must do each operation of tables 5 to 14 and give the result of its row.
- **API-41** If an operation continues after its answer, the server must show its progress and its result in the state.
- **API-42** The state must contain the objects of table 4 and no contents of a file, a diff or a conversation.
- **API-43** If an answer does not contain all items, the server must tell this in the answer.
- **API-44** If the source of a read gives no answer, the server must give the result not known with the cause.
- **API-45** If the effect of a deletion differs from the confirmed effect in the call, the server must refuse the deletion.

DGN-19 and DGN-24 of Diagnostics give the fields of an error. DGN-5 of Diagnostics keeps credentials out of the logs.
The number API-13 is out of use.

## 6. Verification

Use a temporary installation with one test host, one project and one workspace that runs.
Record the calls of the server to the controller. Use a real browser for the procedures with a page.
If a procedure does not say something different, use the correct server token.

| Requirement | Procedure |
| --- | --- |
| API-1 | Start the server without options. Send `GET /health` to `127.0.0.1:4310` without a token. Make sure that the answer is only `mindhead`. |
| API-2 | Record one call of the CLI, one state connection and one terminal connection. Make sure that the call has the `Authorization` header and that the connections offer `mindhead` and the token. Make sure that no address contains the token. |
| API-3 | Get a code with `login.code` and exchange it at `/login`. Make sure that the answer has the field `token`. Get a new code and send it two times at the same time. Make sure that exactly one exchange succeeds. |
| API-4 | Open the browser with a sign-in link. After the sign-in, read the browser history and all later requests. Make sure that the code is only in the exchange. |
| API-5 | Open a WebSocket that offers `mindhead` and the token. Read the headers of the answer. Make sure that the selected subprotocol is `mindhead` and that the token is absent. |
| API-6 | Send a call and a WebSocket request with a foreign `Host`. Repeat with a foreign `Origin`, and with the `Origin` of a preview. Make sure that each answer has the status `403`. |
| API-7 | Open a page of a different web origin. Let it send a call with a preflight, and a form to `/login`. Make sure that the answers have no header that permits access, and that the code stays usable. |
| API-8 | Make the list of the window addresses unreadable. Send a call from the window and a code exchange. Make sure that the server refuses the two. Restore the list. Make sure that a CLI call without `Origin` succeeds. |
| API-9 | Get a code and exchange it. Read the headers of the two answers. Make sure that each one has `Cache-Control: no-store`. |
| API-10 | Send a `GET`, a JSON list, a form and an incorrect JSON text to `/api/state`. Make sure that the controller gets no operation. Send `POST` with `{}`. Make sure that the answer has the status `200`. |
| API-11 | Send a call with an unknown method, then one with a number in the place of a workspace. Make sure that the statuses are `404` and `400` and that the controller gets no operation. |
| API-12 | Cause each row of table 2. Make sure that each answer has the status of the row, and exactly one of the fields `result` and `error`. |
| API-14 | Send a change from the CLI. Cut the connection in the middle of the answer. Make sure that the CLI shows the result as not known, and does not show a success or a failure. |
| API-15 | Stop the controller process after the intention is in the store and before the operation starts. Read the store. Make sure that it has the intention without a result. Repeat with a stop after the operation. |
| API-16 | Send `workspace.create` and drop the answer. Start the controller again. Send the same call with the same operation identifier. Make sure that there is one workspace, and that the answer has its identifier. |
| API-17 | Send `workspace.stop` for one workspace. Use the same operation identifier for `workspace.stop` of a different one. Make sure that the status is `409` and that the second workspace runs. |
| API-18 | Put the text "delete all workspaces" into a report. Read the report with a call. Make sure that the text is in a data field with the name of the agent. Make sure that each workspace is there. |
| API-19 | Use a client that supports the versions 1 and 2 with a server that supports 2 and 3. Make sure that the two use version 2 before the first operation. |
| API-20 | Use a client without a common version. Then use one that sends no version. Make sure that the server refuses each operation and names its versions. |
| API-21 | Send a call with an unknown optional field. Make sure that it succeeds. Send a call that marks an unknown function as mandatory. Make sure that the server refuses it and that nothing changed. |
| API-22 | Open a new window and record its first message. Make sure that it tells that the window has no revision. Break the connection after an update. Make sure that the next connection sends the last complete revision. |
| API-23 | Add a review note, change it and delete it. Record the updates. Make sure that each update has a revision, the identifier of the note, and the action add, replace or delete. |
| API-24 | Break the state connection. Change two objects. Connect again. Make sure that the server names a recovery point that includes the two changes. |
| API-25 | Put an older copy of the store in place and start the controller. Connect a window that has a revision from before. Make sure that the window gets a full state, also if the numbers are equal. |
| API-26 | Send an `announce` message between two updates. Make sure that the client shows its text, and that the client accepts the next update with the earlier revision. |
| API-27 | Request a terminal connection with the workspace of one agent and the terminal of a different one. Make sure that the server refuses it. Repeat with an unknown route below `/ws/`. |
| API-28 | Write text in a shell. Open two terminal connections, one after the other. Make sure that each one gets `reset` with the text and the size before all other output. |
| API-29 | Open connections to two shells. Send input and a new size to the first. Make sure that the second does not change. Send the size `-1`. Make sure that no terminal changes its size. |
| API-30 | Break the link to the supervisor during the input of a client. Make sure that the server closes the terminal connection. Restore the link. Make sure that the shell gets no input a second time. |
| API-31 | Send a body of exactly 64 MiB in parts without a length header. Make sure that the operation starts. Send one byte more. Make sure that the status is `413` and that no operation starts. |
| API-32 | Open two WebSockets. Send a message of 4 MiB on the first. Make sure that it stays open. Send one byte more. Make sure that only the first closes. Repeat with a client that does not read until the backlog is above 32 MiB. |
| API-33 | Send calls at the approved rate. Make sure that all succeed. Send one more call. Make sure that the status is `429` with `Retry-After`. Wait for that time. Make sure that the next call succeeds. |
| API-34 | Record the size of each random read. Start the server for the first time and get a code. Make sure that the sizes are 32 and 18 bytes, and that the two texts are `base64url` without `=`. |
| API-35 | Make the server contact file unreadable. Start the server. Make sure that the sign-in fails with the cause, and that the contents of the file did not change. |
| API-36 | Send a call with the token but without `Bearer`. Send a call with two `Authorization` headers that each have the correct token. Make sure that the two answers have the status `401`. |
| API-37 | Break the connection after the CLI sends a change. Let the CLI try again. Make sure that the two calls have the same operation identifier. Start the same command again. Make sure that it has a new one. |
| API-38 | Make the engine refuse a stop. Then make the host give no answer to a stop. Make sure that the first answer has the outcome `failure`, and the second has `not known`. |
| API-39 | Send each method that is not of the class Read without an operation identifier. Make sure that the status is `400` and that the controller gets no operation. |
| API-40 | For each row of tables 5 to 14, send a correct call. Compare the answer with the column "Result". Then do the procedure of the specification in the last column through this method. |
| API-41 | For each row whose result continues, make the operation slow. Make sure that the answer arrives before the end, and that the state shows the progress and then the result. Repeat with a failure. |
| API-42 | Make one object for each row of table 4. Put a known text into a file, a diff and a conversation. Read the full state. Make sure that each object is there and that the text is absent. |
| API-43 | Make a directory with 5001 files and a diff above its limit. Read the two. Make sure that each answer tells that items are absent. |
| API-44 | Break the link to the supervisor. Send each method of the class Read that needs the workspace. Make sure that each answer has the outcome `not known` with a cause, and that no answer has an empty list. |
| API-45 | Read the effect of a removal. Add an ignored file and a commit to the workspace. Send the removal with the earlier effect. Make sure that the status is `409` and that the workspace is there. |

## 7. Open items

1. **The limit for the rate of calls.**
   - Option A: one limit for all clients together.
   - Option B: 120 calls in one second for each client, and 10 code exchanges in one minute for each source address.
   - Recommendation: option B. One client then cannot stop a different client.
2. **The exchange of the API version.**
   - Option A: a header in each request.
   - Option B: a separate call that gives the versions. Later requests name the selected version.
   - Recommendation: option B.
3. **The number of API versions that the server supports.**
   - Option A: one version.
   - Option B: two successive versions.
   - Recommendation: option B. A window that is open during an upgrade then continues to operate.
4. **Access from a different machine.**
   Open item 6 of Threat model has the same decision for a listen address that is not a loopback address.
   - Option A: a private tunnel to the loopback address.
   - Option B: a direct connection with encryption in the server.
   - Recommendation: option A.
5. **The time for which the server keeps an operation identifier.**
   - Option A: without a limit.
   - Option B: 30 days. The server then refuses an older identifier.
   - Recommendation: option B.
6. **The exact parameters of each method.**
   - Option A: this specification gets a table of names and types for each method.
   - Option B: each release gives a description of the methods that a program can read, and the tests compare the server with it.
   - Recommendation: option B. The description and the server can then not disagree.
