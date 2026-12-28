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
- the catalog of all methods, with the parameters and the result fields of each one
- the list of the error codes.

This specification does not include these subjects:

- the behavior of each operation. The last column of the catalog names the specification.
- who has access. Refer to CMP-11 to CMP-14, CMP-37, CMP-42 and CMP-43 of Components.
- how the window uses and shows the state. Refer to CLS-1 to CLS-15, CLS-48 and CLS-49 of Client state.
- how the controller saves a change. Refer to STO-1 to STO-11 of Store.
- the parts and the words of an error message. Refer to DGN-16 to DGN-24 of Diagnostics.
- the sample data. Refer to DMO-13 to DMO-20 of Demo mode.
- the commands of a person. Refer to CLI-1 to CLI-67 of Command line.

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
| undo point | The checkpoint that the supervisor makes immediately before a restore or the undo of a change. |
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
| confirmation request | An operation that waits in the Inbox until a person confirms or refuses its effect. |
| Inbox | The part of the window with the needs list and the finished list. |
| backup file | One file that contains the data that a person needs to make the controller again. |
| machine move | A backup on one machine and a backup recovery on a different machine, after which only the new machine controls the workspaces. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| task | A unit of work for an agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| project | A repository source and the settings for the workspaces that use it. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| hunk | A group of changed lines in a diff that are near each other, with some lines around them that did not change. |
| cursor | The value that tells the server which changes the window has. |
| step | One line of the Timeline view. It shows one activity event. |
| room | A temporary container for sign-in or renewal. |
| hit | The message that a search result or an address names. |
| public-skill setting | The setting of a project for public skills: `off` or `ask`. |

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
| `POST /api/hello` | `{"versions":[2,3]}`, with the server token | `{"result":{"version":3,"versions":[2,3],"product":"...","demo":false}}` |
| `POST /api/<method>` | A JSON object with the parameters, for example `{}` for `state` | `{"result":...}` |
| `/ws/events?version=<n>&client=<id>` | WebSocket request | State connection |
| `/ws/terminal?workspace=<id>&terminal=<id>&version=<n>&client=<id>` | WebSocket request | Terminal connection |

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

Demo mode has its own server token and the same steps. No rule for the server token has an exception there.

A call has the header `Authorization: Bearer <token>`.
A browser cannot add this header to a WebSocket request. It can only offer names of subprotocols.
The window thus offers two names in `Sec-WebSocket-Protocol`: first `mindhead`, then the server token.
The server selects `mindhead`. If it selects the token, the answer header contains the secret.

A call has three more headers:

- `Mindhead-Version` has the API version that the two selected.
- `Mindhead-Client` has the client identifier: 32 random hexadecimal digits. Each window and each command makes its own.
- `Mindhead-Operation` has the operation identifier. Only a change has this header.

A WebSocket request has the API version and the client identifier in its address, because they are not secret.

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

### Access from a different machine

The server has no encryption of its own. On a loopback address, no other machine can read the traffic.
A person on a different machine uses a private tunnel to the loopback address, for example the port forward of `ssh`.
The tunnel has the encryption and the identity check that the server does not have.
THR-8 and THR-36 of Threat model give the rules for a listen address that is not a loopback address.

### Calls, results and errors

One call has one answer. The answer has either `result` or `error`.
A call that gives no data has `null` in `result`.
DGN-16 to DGN-24 of Diagnostics give the parts of an error: what occurred, the cause, the next step, the error code and the request identifier.

An answer gives one of the three results of ENG-1 of Engine results.
The client learns the result from the status and from the field `outcome` of an error, which is `failure` or `not known`.
If the client gets no answer, it can only record the result as not known.

Table 27 gives the fields of `error`, and table 28 gives the error codes.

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

The controller keeps each record for 30 days. After this time, it does not know the identifier any more.
Without a further rule, a late repeat then does the operation a second time.
Thus the identifier contains the time at which the client made it, as Data model tells.
The controller refuses an identifier that is too old, also if it has no record of it.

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
The client asks with `POST /api/hello` before all other calls and gives its versions. Each later request names the selected version.
The server supports two successive versions. A window that is open during an upgrade thus continues to operate.
A new optional field does not change the version, because an older receiver can ignore it.
A new condition for an effect is different. If the receiver ignores it, it does the incorrect operation.

### The state connection

The window needs the present state of all objects. A question at short intervals gives old data and much traffic.
The server thus sends the state one time and then only the changes.
CLS-1 to CLS-7 of Client state give the rules for the full state, the updates and the revisions.

Each message is a JSON object with `type`:

- `state` has the revision, and either all objects or the changes from one revision to the next.
- `revision` has only the present revision. It shows that the connection operates and that no update is absent.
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
| Inbox entry | Each entry of table 2 of Navigation with its action, also each confirmation request |
| Seen mark | The seen mark of each agent |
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

### Effects and confirmations

A deletion can have a large effect. The client asks for this effect with `effect.get` before the operation.
The answer names each object that the operation deletes or replaces, and each loss.
It also has the effect identifier, which is a hash of the list. The client sends this value with the operation as `effect`.
If the effect changed, the two hashes are different, and the server refuses the operation.

The field `loss` is the loss confirmation of the person. A client sends it only after the person saw the loss.
Force has the same meaning for a removal. An agent request never has this field, because it does not use this interface.

A script can start a change without a person at the terminal. The client then makes a confirmation request with `confirmation.add`.
It contains the method, the parameters and the effect identifier, and it is an entry of the needs list.
The person confirms it with `inbox.confirm`, and the controller then does the operation. After 24 hours, the request ends without an effect.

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
Tables 17 to 26 give the exact names and types of the parameters and the result fields.

Table 5: State, search and examination

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `state` | Get the full state one time | None | All objects of table 4 with the revision | Read | CLS-1 of Client state |
| `search` | Find words in conversations | Query, optional project or workspace | Hits and search gaps | Read | SRC-1 to SRC-26 of Search |
| `search.forget` | Delete the kept text of a removed workspace | Workspace | Confirmation | Record | SRC-13 of Search |
| `effect.get` | Read the effect of a change before a confirmation | Method and its parameters | The objects, the losses and the effect identifier | Read | API-45, SNP-20 of Snapshot |
| `activity.list` | Read the activity events of an agent | Workspace, cursor and direction | One event page with its coverage | Read | CHT-1 to CHT-15 of Chat, SRC-35 of Search |
| `agent.read` | Read the last lines of the agent terminal | Workspace and number of lines | Text, with a mark if it is cut | Read | LNK-27 of Link messages |
| `agent.seen` | Set the seen mark of an agent | Workspace and turn | Confirmation | Record | NAV-24 of Navigation |
| `log.read` | Read log entries | Workspace, host or request identifier, and time | Log entries | Read | DGN-11 to DGN-13 of Diagnostics |
| `log.level` | Change the level of the log | Level | Confirmation | Record | DGN-14 of Diagnostics |
| `record.delete` | Delete a bad record | Kind and identifier | Confirmation | Record | STO-21 of Store |
| `setting.put` | Change one global setting | Name and value | The stored value | Record | PRJ-22 to PRJ-28 of Projects |
| `backup.create` | Write a backup file | Path, and optional passphrase and mark for a machine move | The parts of the file and the workspaces that are not in it | Record | INS-24 to INS-29, INS-34, INS-52 and INS-55 of Installation |
| `move.cancel` | Cancel a machine move on the old machine | The confirmation of the person | Confirmation | Record | INS-57 of Installation |

Table 6: Hosts

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `host.add` | Add a host | SSH target, optional name, port, identity file, engine and login policy | The host. The host examination continues. | Host | HST-2 to HST-9 and HST-52 to HST-55 of Hosts |
| `host.update` | Change the name, the engine, the login policy or the workspace maximum | Host and new values | The host | Record | HST-5, HST-15 and HST-40 of Hosts, PRF-28 and PRF-39 of Performance |
| `host.remove` | Forget a host that is not in use | Host | Confirmation, and each object that stays there | Host | HST-49, HST-50 and HST-58 to HST-60 of Hosts |
| `host.lost` | Confirm that a host does not come back | Host, the confirmed effect and the loss confirmation | A removal record for each workspace | Record | HST-61 to HST-66 of Hosts, SNP-58 to SNP-60 of Snapshot |
| `host.probe` | Do a host examination, or a deep examination | Host, and if it is deep | A check result for each check | Host | HST-16 to HST-33 of Hosts, DGN-25 of Diagnostics |
| `host.prune` | Remove old Mindhead objects that no workspace uses | Host | Each removed object and each failure | Host | IMG-34 to IMG-38 of Images |

Table 7: Projects

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `project.found` | List the repositories in the directories of the person | None | Paths | Read | PRJ-1 of Projects |
| `project.add` | Add a project | Source address, optional name, host and harness | The project, after the first copy | External | PRJ-1 to PRJ-8 of Projects |
| `project.update` | Change project settings and orchestrator settings | Project and the new values | The project | Record | PRJ-9 to PRJ-16 of Projects |
| `project.remove` | Remove a project | Project, if its workspaces go too, and the confirmed effect | Mirror path and git references of the saved work | Host | PRJ-41 to PRJ-50 of Projects |
| `project.image` | Get the digest of the custom image again | Project | The new digest and its time | External | IMG-14 of Images |
| `project.removed` | List the mirrors of removed projects | None | Path, size and number of saved works of each mirror | Read | PRJ-59 of Projects |
| `project.branches` | List the branches of the origin | Project | Branches, with the time of the refresh | Read | GIT-4 of Git flow |
| `project.issues` | List one page of the open issues at the git host | Project and optional page | Issues, with a mark if the list is incomplete | Read | GIT-44 to GIT-46 and GIT-55 of Git flow |

Table 8: Workspaces

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `workspace.create` | Start a new agent | Project and task prompt or template. Optional name, base, host, harness, model, skills and limits. | The workspace. The start continues. | Host | T1 of Lifecycle, TPL-16 of Prompts |
| `workspace.fromIssue` | Start a new agent for one issue | The same input, with the number of the issue | The workspace. The start continues. | Host | GIT-45 of Git flow |
| `workspace.fromRemoval` | Start a new agent on the saved work of a removed workspace | Removed workspace and task prompt | The workspace. The start continues. | Host | SNP-64 to SNP-66 of Snapshot |
| `workspace.start` | Start a workspace that does not run | Workspace | The start continues. | Host | LFC-6 to LFC-16 of Lifecycle |
| `workspace.renew` | Replace the containers | Workspace and the confirmed effect | The restart continues. | Host | LFC-13 of Lifecycle, IMG-32 of Images |
| `workspace.others` | List the processes and drafts that a restart ends | Workspace | Processes and drafts | Read | IMG-32 of Images |
| `workspace.stop` | Stop the containers | Workspace | The stop continues. | Host | ENG-17 and ENG-18 of Engine results |
| `workspace.archive` | Stop a workspace and set its archived mark, or remove the mark | Workspace, and if it is archived | The workspace with its new mark | Host | Section 4.10 of Lifecycle, NAV-22 of Navigation |
| `workspace.remove` | Remove a workspace | Workspace, and the loss confirmation if it is necessary | Saved work and omitted items | Host | SNP-17 to SNP-26, SNP-48 and SNP-49 of Snapshot |
| `workspace.takeover` | Get control of adopted workspaces | One or more workspaces and the confirmed effect | Each workspace and its earlier owner | Host | STO-37 to STO-43 of Store |
| `removal.list` | List the removal records with their saved work | None | Records, with the size of the saved work | Read | SNP-25 to SNP-28 and SNP-62 of Snapshot |
| `removal.delete` | Delete a removal record, and optionally its saved work | Removed workspace, and the confirmed effect | Confirmation | Record | DAT-37 and DAT-38 of Data model, SNP-69 of Snapshot |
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
| `queue.add` | Add a message to the message queue | Workspace and text | The queue entry | Record | DLV-23, DLV-24 and DLV-49 of Delivery |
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
| `repo.diff` | Read the list of changed files, or the diff of one file | Workspace and optional path | The list, or the diff with a mark if it is cut | Read | REV-6 to REV-12 of Review |
| `repo.against` | Compare one file of two workspaces | Two workspaces and path | The two versions with their bases | Read | REV-46 to REV-48 of Review |
| `repo.log` | List the commits of the branch | Workspace | Commits | Read | REV-8 of Review |
| `repo.commit` | Make a commit of all changes | Workspace and message | The commit identifier | Host | GIT-22 of Git flow |
| `repo.discard` | Undo the changes of a file | Workspace, path and version | The undo point | Host | REV-15 to REV-18 of Review |
| `repo.restore` | Undo a hunk, or restore it | Workspace, path, hunk, and if it is a restore | The undo point | Host | REV-15 to REV-18 of Review |
| `checkpoint.list` | List the checkpoints | Workspace | Number, time and cause of each one | Read | REV-27 of Review |
| `checkpoint.take` | Make a checkpoint | Workspace and optional label | Its number and the omitted items | Host | SNP-31 and SNP-44 of Snapshot |
| `checkpoint.diff` | Compare a checkpoint | Workspace, number and optional second number | The diff | Read | REV-28 of Review |
| `checkpoint.plan` | Show the effect of a restore | Workspace and number | Files that change, later commits and omitted items | Read | REV-29 of Review, SNP-32 of Snapshot |
| `checkpoint.restore` | Restore a checkpoint | Workspace, number, confirmed effect, and if the branch moves | The undo point and the items that stayed | Host | SNP-33 to SNP-37 of Snapshot, REV-30 to REV-33 of Review |
| `note.add` | Write a review note | Workspace, file, line, version and text | The note | Record | REV-19, REV-20 and REV-58 of Review |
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
| `preview.open` | Open a preview | Workspace and workspace port | The preview address | Host | PRV-1, PRV-11 and PRV-40 to PRV-42 of Preview |
| `preview.close` | Close a preview | Workspace and workspace port | Confirmation | Record | PRV-10 of Preview |
| `device.add` | Add a serial device by its path | Path | The device | Record | DEV-3 of Devices |
| `device.share` | Give or end a device permission | Device, workspace or project, confirmation, and if it is on | The permissions of the device | Record | DEV-12 to DEV-17 and DEV-39 of Devices |
| `device.end` | End a device session and keep the device permission | Device | The device | Record | DEV-45 to DEV-48 of Devices |
| `device.forget` | Delete an additional identity | Device and identity | The other identities | Record | DEV-11 of Devices |

Table 12: Orchestrators, tasks, answers and publication

| Method | Purpose | Input | Result | Class | Rules |
| --- | --- | --- | --- | --- | --- |
| `orchestrator.begin` | Give a goal to the orchestrator of a project | Project, goal or template, optional settings and host | The workspace of the orchestrator, or the delivery status | Host | SUP-1 of Supervision, CLI-14 of Command line |
| `orchestrator.issues` | Give up to 10 issues as goals | Project and numbers of the issues | The same result | Host | CLI-14 of Command line, GIT-45 of Git flow |
| `orchestrator.update` | Change the harnesses, models, hosts and limits of the agents | Project and new values | The settings | Record | PRJ-9 of Projects |
| `orchestrator.pause` | Pause new starts, or continue and renew the start limit | Project, and if it is paused | Confirmation | Record | SUP-15 to SUP-18 of Supervision |
| `orchestrator.reset` | Replace an orchestrator that has no work | Project | The removal of the old one continues. | Host | CLI-14 of Command line |
| `orchestrator.remove` | Remove the orchestrator | Project, if its agents go too, and the confirmed effect | Saved work of each workspace | Host | SNP-17 to SNP-26, SNP-48 and SNP-49 of Snapshot |
| `task.accept` | Tell the orchestrator that the person accepts a task | Task | Delivery status. The acceptance waits for the orchestrator. | Delivery | NAV-34 of Navigation, SUP-34 to SUP-39 of Supervision |
| `task.except` | Record a test exception | Task, commit of the candidate and reason | Confirmation | Record | SUP-51 to SUP-53 of Supervision |
| `task.drop` | Drop a task | Task and the confirmed effect | The removal of its workspace continues. | Host | SUP-7 of Supervision |
| `inbox.answer` | Answer a question | Question and text | The recorded answer | Record | AGC-15 of Agent command, NAV-18 to NAV-21 of Navigation |
| `inbox.publish` | Approve or refuse a publication request | Request, commit, decision and optional reason | The publication continues, or the refusal | External | GIT-31 to GIT-36 of Git flow |
| `inbox.skill` | Approve or refuse a public skill | Request, content revision, decision and optional reason | The recorded decision | Record | SKL-20 to SKL-24 of Skills |
| `inbox.address` | Approve or refuse an external address | Request, decision and optional reason | The recorded decision | Record | GIT-59 of Git flow |
| `inbox.confirm` | Confirm or refuse a confirmation request | Entry, decision, effect identifier and optional reason | The operation continues, or the refusal | Host | API-51, CLI-53 of Command line |
| `confirmation.add` | Make a confirmation request | Method, its parameters and the effect identifier | The entry | Record | API-51 and API-52, CLI-53 of Command line |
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
| `secret.set` | Store a secret | Secret range, name and value | Name and change time | Record | PRJ-31 to PRJ-38, PRJ-64 and PRJ-65 of Projects |
| `secret.delete` | Delete a secret | Secret range and name | Workspaces with the old value | Record | PRJ-38 of Projects |
| `usage.refresh` | Ask the providers for their usage | Optional provider | Usage figures with their time | External | USG-13 to USG-18 of Usage |
| `usage.bias` | Set the preference for a provider | Provider and preference | The preference | Record | USG-36 to USG-39 of Usage |
| `usage.resetBias` | Set all preferences to `none` | None | Confirmation | Record | USG-37 of Usage |
| `usage.interface` | Permit or stop questions through an interface that is not documented | Provider, and if it is on | The new value | Record | USG-42 and USG-43 of Usage |
| `harness.update` | Look for new harness versions | Optional harness | The harness tests continue. | External | HRN-15 to HRN-24 of Harnesses |
| `harness.except` | Let the tests of one version start without the wait | Harness and version | The harness tests continue. | Record | HRN-55 to HRN-58 of Harnesses |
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
| `skill.repo.copy` | Copy a public skill that has an assessment result to the library | Repository, skill, content revision and projects | The skill | Record | SKL-17, SKL-18, SKL-54 and SKL-56 of Skills |
| `skill.repo.delete` | Remove a public repository | Repository | Confirmation | Record | CLI-38 of Command line |
| `skill.public.get` | Read the contents of one content revision | Content revision | Text, files and items of section 4.5 of Skills | Read | SKL-22 of Skills |
| `skill.public.decide` | Change an earlier decision | Project, content revision and decision | The decision, and the agents that have the skill | Record | SKL-20 to SKL-26 of Skills |
| `template.put` | Add or change a template | Name, projects and text | The template | Record | TPL-1 to TPL-6 of Prompts |
| `template.delete` | Delete a template | Template | Confirmation | Record | TPL-8 of Prompts |
| `command.put` | Add or change a saved command | Name, projects, text and mark for the start | The saved command | Record | TPL-5, TPL-6 and TPL-25 of Prompts |
| `command.delete` | Delete a saved command | Saved command | Confirmation | Record | TPL-6 of Prompts |
| `schedule.put` | Add or change a schedule | Project, cron expression or date, action and text. A workspace, for a text to an agent. | The schedule and its next scheduled times | Record | TPL-27 to TPL-29, TPL-43 and TPL-45 to TPL-49 of Prompts |
| `schedule.next` | Calculate scheduled times before a save | Cron expression or date | The next three scheduled times, or the one time | Read | TPL-28 of Prompts |
| `schedule.run` | Do a schedule run now | Schedule | The schedule run | Host | TPL-31 to TPL-42 and TPL-51 to TPL-60 of Prompts |
| `schedule.delete` | Delete a schedule | Schedule | Confirmation | Record | TPL-30 of Prompts |

Demo mode answers the same methods from its sample data. Table 1 of Demo mode gives the three types of operations there.

These commands of the CLI use no method, because the server cannot run at the same time or is not necessary:
a backup recovery, a downgrade, the uninstallation, the host login and the fault report.
Without a controller, the CLI also does a backup and reads the log itself.

### Types of the parameters and the results

Tables 17 to 26 give the parameters and the fields of `result` for each method.
Each entry has the form `name: Type`. A `?` after the name tells that the field is optional.
`Type[]` is a list. A text in quote marks is a literal value.
If the column "Result" has only the name of a type, `result` is one object of this type.

Table 15: The basic types

| Type | Form in JSON |
| --- | --- |
| `Text` | A text in UTF-8 |
| `Integer`, `Number`, `Boolean` | A JSON number without a fraction, a JSON number, and `true` or `false` |
| `Value` | A text, a number, a Boolean or a list of texts, as the setting needs |
| `Id` | A text with an identifier of table 1 of Data model |
| `Time` | An integer: the milliseconds after 1970-01-01 00:00 UTC |
| `Base64` | A text with bytes in the usual Base64 form |
| `Map of Type` | An object with one field for each name |
| `Projects` | The text `all`, or a list of project identifiers |
| `SkillPick` | The name of a skill of the library, or `{ id: Text, commit: Text }` for a public skill |
| `Object` | An object whose fields the table names |

The parameter `force` is an input authorization. Its value is the identifier of the terminal that the person saw.
The parameter `effect` is the effect identifier, and `loss` is the loss confirmation.

Table 16: The types with fields

| Type | Fields |
| --- | --- |
| `Error` | The fields of table 27 |
| `Effect` | `effect: Text`, `items: { kind: Text, id: Text, name: Text, action: "delete", "replace" or "stop" }[]`, `losses: OmittedItem[]`, `failure?: Text` |
| `OmittedItem` | `path: Text`, `type: Text`, `size?: Integer`, `cause: Text` |
| `Check` | `id: Text`, `label: Text`, `result: "ok", "fail" or "not known"`, `cause?: Text` |
| `Host` | `id: Id`, `name: Text`, `ssh?: { target: Text, port?: Integer, identityFile?: Text }`, `engine?: Text`, `logins: Boolean`, `maxWorkspaces: Integer`, `state: Text`, `cause?: Text`, `facts?: HostFacts`, `lastCheck?: Time`, `containersKnown: Boolean` |
| `HostFacts` | `engine?: Text`, `engineVersion?: Text`, `rootless?: Boolean`, `userns?: Boolean`, `cgroup?: Text`, `arch?: "x64" or "arm64"`, `os?: Text`, `cpus?: Integer`, `memoryBytes?: Integer`, `seccomp?: Boolean`, `apparmor?: Boolean`, `selinux?: Boolean`, `nesting?: { ok: Boolean, reason?: Text }`. An absent field is a host fact that is not known. |
| `Egress` | `mode: "open", "public" or "allowlist"`, `allow: Text[]` |
| `Limits` | `memoryMb?: Integer`, `cpus?: Number`, `pids?: Integer` |
| `Project` | `id: Id`, `name: Text`, `source: Text`, `defaultBranch: Text`, `image?: Text`, `imageDigest?: Text`, `imageAt?: Time`, `newerImages: Boolean`, `setup?: Text`, `testCommand?: Text`, `testMinutes?: Integer`, `ports?: Integer[]`, `publish: "ask", "allow" or "deny"`, `publicSkills: "off" or "ask"`, `defaults: { host: Id, harness: Text, model?: Text, nested: Boolean, egress: Egress, limits: Limits }`, `orchestrator?: Crew` |
| `Crew` | `harness: Text`, `model?: Text`, `harnesses: Text[]`, `allowedModels?: Map of Text[]`, `hosts: Id[]`, `atOnce: Integer`, `assessor?: { harness: Text, model?: Text }`, `paused?: "person" or "limit"` |
| `Workspace` | `id: Id`, `name: Text`, `projectId: Id`, `hostId: Id`, `harness: Text`, `model?: Text`, `branch: Text`, `base: Text`, `role?: "orchestrator"`, `parentId?: Id`, `state: Text`, `shown: Text`, `stateAt: Time`, `cause?: Text`, `controlled: Boolean`, `archivedAt?: Time`, `pinnedAt?: Time`, `route: "ok", "fail" or "not known"`, `agent?: AgentStatus`, `progress?: Step[]`, `terminals: TerminalInfo[]` |
| `AgentStatus` | `state: Text`, `source: Text`, `ageMs: Integer`, `message?: Text`, `cause?: Text` |
| `Step` | `id: Text`, `label: Text`, `state: "todo", "doing", "done" or "failed"`, `startedAt?: Time`, `ms?: Integer` |
| `TerminalInfo` | `id: Text`, `title: Text`, `kind: "agent", "shell", "setup" or "command"`, `cols: Integer`, `rows: Integer`, `running: Boolean`, `exitCode?: Integer` |
| `Delivery` | `status: "sent", "waits", "started", "failed" or "maybe"`, `queueId?: Id`, `position?: Integer`, `cause?: Text` |
| `QueueEntry` | `id: Id`, `workspaceId: Id`, `text: Text`, `position: Integer`, `at: Time`, `by: Text`, `revision: Integer`, `status: Text`, `cause?: Text` |
| `TakenOut` | `items: QueueEntry[]`, `order: Id[]` |
| `Removal` | `id: Id`, `name: Text`, `projectId: Id`, `hostId: Id`, `taskId?: Id`, `at: Time`, `by: Text`, `why?: Text`, `state: Text`, `hostLost: Boolean`, `mirror: Text`, `saved?: Text`, `omitted: OmittedItem[]`, `lossConfirmed: Boolean` |
| `Hit` | `workspaceId: Id`, `by: Text`, `source?: Text`, `kind: Text`, `at?: Time`, `snippet: { text: Text, hit?: Boolean }[]`, `passage: { text: Text, hit?: Boolean }[]`, `find?: { terminal: Text, line: Integer, term: Text }` |
| `ActivityEvent` | `id: Text`, `at: Time`, `updatedAt?: Time`, `approximate?: Boolean`, `kind: Text`, and the fields of table 1 of Chat for this kind |
| `ChangedFile` | `path: Text`, `oldPath?: Text`, `status: Text`, `additions: Integer`, `deletions: Integer`, `binary: Boolean`, `hash: Text` |
| `Commit` | `id: Text`, `subject: Text`, `at: Time` |
| `Checkpoint` | `n: Integer`, `why: "before", "after", "hand" or "undo"`, `at: Time`, `id: Text`, `head: Text`, `branch: Text`, `prompt?: Text`, `label?: Text` |
| `Note` | `id: Id`, `workspaceId: Id`, `path: Text`, `line: Integer`, `side: Text`, `version: Text`, `code: Text`, `body: Text`, `at: Time`, `sentAt?: Time`, `status: Text` |
| `TestRun` | `id: Text`, `at: Time`, `durationMs?: Integer`, `command: Text`, `by: Text`, `state: Text`, `commit: Text`, `dirty: Boolean`, `totals?: { passed: Integer, failed: Integer, skipped: Integer }`, `exitCode?: Integer`, `cases?: TestCase[]`, `output?: Text`, `cut: Boolean`, `newlyFailed?: TestCase[]` |
| `TestCase` | `name: Text`, `suite?: Text`, `file?: Text`, `line?: Integer`, `state: "passed", "failed" or "skipped"`, `durationMs?: Integer`, `message?: Text` |
| `Device` | `id: Text`, `name: Text`, `path?: Text`, `present: Boolean`, `port?: Integer`, `workspaces: Id[]`, `projects: Id[]`, `user?: { workspaceId: Id, since: Time }`, `ownUsb: Boolean`, `identities: Text[]`, `problem?: Text` |
| `Issue` | `number: Integer`, `title: Text`, `body: Text`, `url: Text`, `labels: Text[]`, `author?: Text`, `updatedAt?: Time`, `comments?: Integer`, `assignees?: Text[]` |
| `PullRequest` | `number: Integer`, `url: Text`, `state: Text`, `at: Time`, `failing: { name: Text, url: Text }[]`, `comments: { author: Text, body: Text, path?: Text, line?: Integer }[]`, `unknown: Text[]` with the parts that are not known |
| `Room` | `id: Id`, `provider?: Text`, `name: Text`, `hostId: Id`, `state: "making", "open", "done" or "failed"`, `terminal?: Text`, `url?: Text`, `code?: Text`, `cause?: Text` |
| `Login` | `id: Id`, `name: Text`, `group: "models", "git" or "other"`, `signedIn: Boolean`, `account?: Text`, `at?: Time`, `expiresAt?: Time`, `renewedAt?: Time`, `problem?: Text`, `use: "login" or "key"`, `harnesses: Text[]`, `projects?: Projects`, `copies: { workspaceId: Id, hostId: Id }[]` |
| `ProviderUsage` | `provider: Text`, `status: Text`, `bias: Text`, `figures: { label: Text, usedPercent?: Number, used?: Number, limit?: Number, left?: Number, unit?: Text, resetsAt?: Time, source: Text, at: Time }[]`, `limitedUntil?: Time`, `problem?: Text` |
| `Skill` | `id: Text`, `description: Text`, `rev: Text`, `projects: Projects`, `files: { path: Text, size: Integer }[]`, `source?: { repository: Text, commit: Text, path: Text }`, `at: Time` |
| `PublicSkill` | `id: Text`, `name: Text`, `description: Text`, `license?: Text`, `repository: Text`, `commit: Text`, `path: Text`, `rev: Text`, `files: { path: Text, size: Integer }[]`, `why?: Text` |
| `SkillRepository` | `id: Text`, `url: Text`, `commit: Text`, `projects: Id[]`, `skills: PublicSkill[]` |
| `SkillDecision` | `projectId: Id`, `rev: Text`, `approved: Boolean`, `reason?: Text`, `at: Time` |
| `Schedule` | `id: Id`, `name: Text`, `projectId: Id`, `workspaceId?: Id`, `cron?: Text`, `date?: Time`, `zone: Text` with the time zone of the controller machine, `action: Text`, `text: Text`, `enabled: Boolean`, `lastRunAt?: Time` |

Table 17: Parameters and results of state, search and examination

| Method | Parameters | Result |
| --- | --- | --- |
| `state` | None | `revision: Text`, `objects: Map of Object[]` with one list for each row of table 4 |
| `search` | `query: Text`, `projectId?: Id`, `workspaceId?: Id` | `hits: Hit[]`, `gaps: { workspaceId: Id, cause: Text }[]`, `more: Integer`, `tookMs: Integer` |
| `search.forget` | `id: Id` | `null` |
| `effect.get` | `method: Text`, `params: Object` | `Effect` |
| `activity.list` | `id: Id`, `cursor?: Text`, `before?: Text`, `limit?: Integer` from 1 to 100 | `events: ActivityEvent[]`, `cursor: Text`, `more: Boolean`, `coverage: "full" or "messages"`, `why?: Text` |
| `agent.read` | `id: Id`, `lines?: Integer` from 1 to 2000, default 80 | `text: Text`, `cut: Boolean` |
| `agent.seen` | `id: Id`, `turn: Integer` | `at: Time` |
| `log.read` | `workspaceId?: Id`, `hostId?: Id`, `request?: Text`, `since?: Time`, `limit?: Integer` to 1000 | `entries: Object[]` with the fields of table 1 of Diagnostics, `more: Boolean` |
| `log.level` | `level: "error", "warn", "info" or "debug"` | `level: Text` |
| `record.delete` | `kind: Text`, `id: Text`, `effect: Text` | `null` |
| `setting.put` | `name: Text`, `value: Value` | `name: Text`, `value: Value` |
| `backup.create` | `path: Text`, `passphrase?: Text`, `move?: Boolean` | `path: Text`, `bytes: Integer`, `parts: Text[]`, `left: { workspaceId: Id, hostId: Id }[]` |
| `move.cancel` | `confirmed: true` | `null` |

Table 18: Parameters and results of hosts

| Method | Parameters | Result |
| --- | --- | --- |
| `host.add` | `target: Text`, `name?: Text`, `port?: Integer`, `identityFile?: Text`, `engine?: "podman" or "docker"`, `logins?: Boolean` | `Host` |
| `host.update` | `id: Id`, `name?: Text`, `engine?: "podman" or "docker"`, `logins?: Boolean`, `maxWorkspaces?: Integer` from 1 to 100 | `Host` |
| `host.remove` | `id: Id` | `stayed: { name: Text, cause: Text }[]` |
| `host.lost` | `id: Id`, `effect: Text`, `loss: true` | `removed: Removal[]` |
| `host.probe` | `id: Id`, `deep?: Boolean` | `checks: Check[]`, `facts?: HostFacts` |
| `host.prune` | `id: Id` | `removed: Text[]`, `failed: { name: Text, cause: Text }[]` |

Table 19: Parameters and results of projects

| Method | Parameters | Result |
| --- | --- | --- |
| `project.found` | None | `repositories: { name: Text, url: Text, host: Text, at?: Time }[]` |
| `project.add` | `source: Text`, `name?: Text`, `host?: Id`, `harness?: Text`, `egress?: Egress` | `Project` |
| `project.update` | `id: Id`, `patch: Object` with fields of `Project` | `Project` |
| `project.remove` | `id: Id`, `agents?: Boolean`, `effect: Text`, `loss?: Boolean` | `mirror: Text`, `saved: Text[]` |
| `project.image` | `id: Id` | `imageDigest: Text`, `imageAt: Time` |
| `project.removed` | None | `mirrors: { name: Text, path: Text, bytes: Integer, saved: Integer }[]` |
| `project.branches` | `id: Id` | `branches: Text[]`, `at: Time`, `stale?: Text` |
| `project.issues` | `id: Id`, `page?: Integer` from 1 | `issues: Issue[]`, `more: Boolean` |

Table 20: Parameters and results of workspaces

| Method | Parameters | Result |
| --- | --- | --- |
| `workspace.create` | `projectId: Id`, `prompt?: Text`, `template?: { id: Id, values: Map of Text }`, `name?: Text`, `base?: Text`, `hostId?: Id`, `harness?: Text`, `model?: Text`, `nested?: Boolean`, `egress?: Egress`, `limits?: Limits`, `skills?: SkillPick[]` | `Workspace` |
| `workspace.fromIssue` | The parameters of `workspace.create` without `prompt` and `template`, and `number: Integer` | `Workspace` |
| `workspace.fromRemoval` | The parameters of `workspace.create` without `projectId` and `base`, and `removedId: Id` | `Workspace` |
| `workspace.start` | `id: Id` | `null` |
| `workspace.renew` | `id: Id`, `effect: Text` | `null` |
| `workspace.others` | `id: Id` | `processes: Text[]`, `drafts: Text[]` |
| `workspace.stop` | `id: Id` | `null` |
| `workspace.archive` | `id: Id`, `archived?: Boolean`, default `true` | `Workspace` |
| `workspace.remove` | `id: Id`, `effect: Text`, `loss?: Boolean` | `Removal` |
| `workspace.takeover` | `ids: Id[]`, `effect: Text` | `workspaces: { id: Id, earlierOwner?: Text, error?: Error }[]` |
| `removal.list` | None | `removals: Removal[]`, each with `bytes: Integer` |
| `removal.delete` | `id: Id`, `work?: Boolean`, `effect: Text`, `loss?: Boolean` | `null` |
| `workspace.rename` | `id: Id`, `name: Text` | `name: Text` |
| `workspace.pin` | `id: Id`, `pinned?: Boolean`, default `true` | `null` |
| `workspace.model` | `id: Id`, `model?: Text`. Without a model, the harness selects. | `Workspace` |
| `workspace.allow` | `id: Id`, `allow: Text[]` | `allow: Text[]` |
| `workspace.blocked` | `id: Id` | `blocked: { at: Time, host: Text, port: Integer, why: Text }[]` |
| `workspace.audit` | `id: Id` | `at: Time`, `containers: { name: Text, role: Text, checks: Check[] }[]` |
| `workspace.examine` | `id: Id` | `checks: Check[]` |
| `workspace.usage` | `id: Id` | `at: Time`, `containers: { role: Text, cpu: Number, memoryBytes: Integer }[]`, `volumes: { name: Text, bytes: Integer }[]` |

Table 21: Parameters and results of texts and terminals

| Method | Parameters | Result |
| --- | --- | --- |
| `agent.launch` | `id: Id`, `prompt?: Text`, `resume?: Boolean` | `TerminalInfo` |
| `agent.say` | `id: Id`, `text: Text`, `force?: Text` | `Delivery` |
| `queue.add` | `workspaceId: Id`, `text: Text` | `QueueEntry` |
| `queue.update` | `id: Id`, `workspaceId?: Id`, `revision: Integer`, `text: Text` | `QueueEntry` |
| `queue.hold` | `id: Id`, `on: Boolean` | `null` |
| `queue.move` | `id: Id`, `workspaceId?: Id`, `to: Integer`, `revision: Integer` | `order: Id[]` |
| `queue.delete` | `id: Id`, `workspaceId?: Id`, `revision: Integer` | `TakenOut` |
| `queue.clear` | `workspaceId: Id`, `revision: Integer` | `TakenOut` |
| `queue.putBack` | `workspaceId: Id`, `items: QueueEntry[]`, `order: Id[]` | `order: Id[]` |
| `queue.pause` | `workspaceId: Id`, `paused: Boolean` | `null` |
| `queue.send` | `workspaceId: Id`, `id?: Id`, `text?: Text`, `force?: Text` | `Delivery` |
| `terminal.shell` | `id: Id` | `TerminalInfo` |
| `terminal.close` | `id: Id`, `terminal: Text` | `null` |
| `command.run` | `id: Id`, `workspaceId: Id`, `terminal?: Text`, `wait?: Boolean` | `terminal?: TerminalInfo`, `output?: Text`, `omittedLines?: Integer`, `exitCode?: Integer` |

Table 22: Parameters and results of files, changes and checkpoints

| Method | Parameters | Result |
| --- | --- | --- |
| `file.list` | `id: Id`, `path: Text` | `entries: { name: Text, type: "file", "directory", "link" or "other", size: Integer }[]`, `cut: Boolean` |
| `file.read` | `id: Id`, `path: Text` | `data: Base64`, `size: Integer`, `version: Text` |
| `file.write` | `id: Id`, `path: Text`, `data: Base64`, `version?: Text`. Without a version, the file must be absent. | `path: Text`, `version: Text` |
| `repo.status` | `id: Id` | `branch: Text`, `head: Text`, `base: Text`, `ahead: Integer`, `dirty: Boolean`, `files: ChangedFile[]`, `cut: Boolean` |
| `repo.refresh` | `id: Id` | `changes: { value: Object, at: Time }`, `origin: { behind: Integer, at: Time, stale?: Text }`, `pr?: PullRequest` |
| `repo.diff` | `id: Id`, `path?: Text` | `base: Text`, `version: Text`, `files: ChangedFile[]`, `text?: Text`, `cut: Boolean` |
| `repo.against` | `id: Id`, `other: Id`, `path: Text` | `first: { base: Text, data?: Base64 }`, `second: { base: Text, data?: Base64 }` |
| `repo.log` | `id: Id` | `commits: Commit[]`, `more: Boolean` |
| `repo.commit` | `id: Id`, `message: Text` | `head: Text` |
| `repo.discard` | `id: Id`, `path: Text`, `version: Text` | `undo: Checkpoint` |
| `repo.restore` | `id: Id`, `path: Text`, `hunk: { base: Text, header: Text, hash: Text }`, `undo?: Boolean` | `undo: Checkpoint` |
| `checkpoint.list` | `id: Id` | `checkpoints: Checkpoint[]` |
| `checkpoint.take` | `id: Id`, `label?: Text` | `checkpoint: Checkpoint`, `omitted: OmittedItem[]` |
| `checkpoint.diff` | `id: Id`, `n: Integer`, `to?: Integer` | `text: Text`, `cut: Boolean` |
| `checkpoint.plan` | `id: Id`, `n: Integer` | `checkpoint: Checkpoint`, `files: ChangedFile[]`, `commits: Commit[]`, `omitted: OmittedItem[]`, `move: { ok: Boolean, why?: Text }`, `effect: Text` |
| `checkpoint.restore` | `id: Id`, `n: Integer`, `effect: Text`, `branch?: Boolean`, `tell?: Boolean`, `anyway?: Boolean` | `undo: Checkpoint`, `moved: Boolean`, `stayed: Text[]` |
| `note.add` | `workspaceId: Id`, `path: Text`, `line: Integer`, `side: "old" or "new"`, `version: Text`, `code: Text`, `body: Text` | `Note` |
| `note.delete` | `id: Id` | `null` |
| `note.send` | `id: Id`, `extra?: Text`, `force?: Text` | `Delivery` |

Table 23: Parameters and results of tests, ports, previews and devices

| Method | Parameters | Result |
| --- | --- | --- |
| `tests.list` | `id: Id` | `runs: TestRun[]` without `cases` and `output`, `command?: { command: Text, guessed: Boolean }` |
| `tests.run` | `id: Id`, `command?: Text` | `TestRun` |
| `tests.cancel` | `id: Id`, `run: Text` | `TestRun` |
| `tests.get` | `id: Id`, `run: Text` | `TestRun` |
| `port.open` | `id: Id`, `port: Integer`, `localPort?: Integer` | `localPort: Integer`, `moved?: { workspaceId: Id, port: Integer, localPort: Integer }` |
| `port.close` | `id: Id`, `port: Integer` | `null` |
| `preview.open` | `id: Id`, `port: Integer`, `fallback?: Boolean` | `url: Text`, `origin: Text` |
| `preview.close` | `id: Id`, `port: Integer` | `null` |
| `device.add` | `path: Text` | `Device` |
| `device.share` | `id: Text`, `workspaceId?: Id`, `projectId?: Id`, `on: Boolean`, `confirmed?: Boolean` | `Device` |
| `device.end` | `id: Text` | `Device` |
| `device.forget` | `id: Text`, `identity: Text` | `identities: Text[]` |

Table 24: Parameters and results of orchestrators, tasks, answers and publication

| Method | Parameters | Result |
| --- | --- | --- |
| `orchestrator.begin` | `projectId: Id`, `goal?: Text`, `template?: { id: Id, values: Map of Text }`, `crew?: Crew`, `hostId?: Id`, `force?: Text` | `workspace: Workspace`, `delivery?: Delivery` |
| `orchestrator.issues` | `projectId: Id`, `numbers: Integer[]` with 1 to 10 items, `force?: Text` | `workspace: Workspace`, `delivery?: Delivery` |
| `orchestrator.update` | `projectId: Id`, `crew: Crew` | `Crew` |
| `orchestrator.pause` | `projectId: Id`, `paused: Boolean` | `null` |
| `orchestrator.reset` | `projectId: Id`, `effect: Text`, `loss?: Boolean` | `Workspace` |
| `orchestrator.remove` | `projectId: Id`, `agents?: Boolean`, `effect: Text`, `loss?: Boolean` | `removed: Removal[]` |
| `task.accept` | `id: Id` | `Delivery` |
| `task.except` | `id: Id`, `commit: Text`, `reason: Text` | `at: Time` |
| `task.drop` | `id: Id`, `effect: Text`, `loss?: Boolean` | `null` |
| `inbox.answer` | `id: Id`, `answer: Text` | `id: Id`, `answer: Text`, `at: Time` |
| `inbox.publish` | `id: Id`, `commit: Text`, `approve: Boolean`, `reason?: Text` | `approved: Boolean`, `at: Time` |
| `inbox.skill` | `id: Id`, `rev: Text`, `approve: Boolean`, `reason?: Text` | `SkillDecision` |
| `inbox.address` | `id: Id`, `approve: Boolean`, `reason?: Text` | `approved: Boolean`, `at: Time` |
| `inbox.confirm` | `id: Id`, `approve: Boolean`, `effect: Text`, `loss?: Boolean`, `reason?: Text` | `approved: Boolean`, `at: Time` |
| `confirmation.add` | `method: Text`, `params: Object`, `effect: Text` | `id: Id`, `expiresAt: Time` |
| `workspace.publish` | `id: Id`, `commit: Text`, `branch?: Text`, `title?: Text`, `body?: Text`, `pr?: Boolean`, `replaces?: Text` | `branch: Text`, `head: Text`, `pr?: PullRequest`, `prError?: Error` |
| `workspace.pull` | `id: Id`, `folder: Text`, `everything?: Boolean` | `branches: { name: Text, head: Text }[]`, `leftOut: Boolean` |
| `workspace.pr` | `id: Id` | `PullRequest` |

Table 25: Parameters and results of logins, secrets, use and harnesses

| Method | Parameters | Result |
| --- | --- | --- |
| `login.open` | `provider?: Text`, `way?: Integer`, `server?: Text`, `projectId?: Id`, `hostId?: Id` | `Room` |
| `login.send` | `room: Id`, `text: Text` | `null` |
| `login.found` | `room: Id` | `files: { path: Text, size: Integer }[]` |
| `login.save` | `room: Id`, `name: Text`, `files: Text[]`, `projects: Projects` | `Login` |
| `login.close` | `room: Id` | `null` |
| `login.put` | `id?: Id`, `name: Text`, `files: Map of Text`, `projects: Projects` | `Login` |
| `login.token` | `provider: Text`, `token: Text` | `Login` |
| `login.adopt` | `workspaceId: Id` | `Login` |
| `login.update` | `id: Id`, `name?: Text`, `use?: "login" or "key"`, `projects?: Projects`, `without?: Text[]`, `gitOnly?: Boolean` | `Login` |
| `login.models` | `id: Id` | `models: { id: Text, name: Text, note?: Text }[]` |
| `login.renew` | `id: Id` | `null` |
| `login.out` | `id: Id` | `workspaces: Id[]` |
| `git.look` | `url: Text` | `kind: "github", "gitlab", "gitea", "bitbucket" or "other"`, `name: Text`, `host: Text`, `url: Text`, `tokenPage?: Text`, `needs?: Text`, `asksUser?: Text` |
| `git.login` | `url: Text`, `token: Text`, `user?: Text` | `id: Id`, `name: Text`, `account?: Text`, `note?: Text` |
| `service.put` | `id?: Id`, `name: Text`, `speaks: "chat", "responses" or "anthropic"`, `url: Text`, `models: Text[]`, `key?: Text` | `id: Id`, `name: Text`, `speaks: Text`, `url: Text`, `models: Text[]` |
| `service.delete` | `id: Id` | `null` |
| `secret.set` | `scope: Text`, which is a project identifier or `*`, `name: Text`, `value: Text` | `name: Text`, `scope: Text`, `at: Time` |
| `secret.delete` | `scope: Text`, `name: Text` | `workspaces: Id[]` |
| `usage.refresh` | `provider?: Text` | `usage: ProviderUsage[]` |
| `usage.bias` | `provider: Text`, `bias: "more", "less" or "none"` | `provider: Text`, `bias: Text` |
| `usage.resetBias` | None | `null` |
| `usage.interface` | `provider: Text`, `on: Boolean` | `provider: Text`, `on: Boolean` |
| `harness.update` | `id?: Text` | `null` |
| `harness.except` | `id: Text`, `version: Text` | `null` |
| `token.replace` | None | `token: Text` |

Table 26: Parameters and results of skills, templates, saved commands and schedules

| Method | Parameters | Result |
| --- | --- | --- |
| `skill.get` | `id: Text` | `skill: Skill`, `content: Map of Text`, `exec: Text[]` |
| `skill.put` | `name?: Text`, `files: Map of Text`, `exec?: Text[]`, `projects?: Projects` | `skill: Skill`, `omitted: Text[]` |
| `skill.update` | `id: Text`, `projects: Projects` | `Skill` |
| `skill.delete` | `id: Text` | `workspaces: Id[]` |
| `skill.give` | `id: Id`, `skill: SkillPick` | `when?: Text`, `why?: Text` |
| `skill.take` | `id: Id`, `skill: Text` | `removed: Boolean`, `why?: Text` |
| `skill.repo.add` | `id: Text`, `projects?: Id[]` | `SkillRepository` |
| `skill.repo.get` | `id: Text`, `commit: Text` | `skills: PublicSkill[]` |
| `skill.repo.share` | `id: Text`, `projects: Id[]` | `projects: Id[]` |
| `skill.repo.update` | `id: Text` | `commit: Text`, `added: Text[]`, `changed: Text[]`, `gone: Text[]` |
| `skill.repo.copy` | `id: Text`, `commit: Text`, `rev: Text`, `name?: Text`, `projects?: Projects` | `Skill` |
| `skill.repo.delete` | `id: Text` | `null` |
| `skill.public.get` | `rev: Text` | `files: Map of Text`, `exec: Text[]`, `runs: Object` with the items of section 4.5 of Skills |
| `skill.public.decide` | `projectId: Id`, `rev: Text`, `approve?: Boolean`, `reason?: Text`. Without `approve`, the controller asks again. | `decision?: SkillDecision`, `workspaces: Id[]` |
| `template.put` | `id?: Id`, `name: Text`, `body: Text`, `projects?: Projects` | `id: Id`, `name: Text`, `body: Text`, `projects: Projects`, `at: Time` |
| `template.delete` | `id: Id` | `null` |
| `command.put` | `id?: Id`, `name: Text`, `command: Text`, `projects?: Projects`, `onStart?: Boolean` | `id: Id`, `name: Text`, `command: Text`, `projects: Projects`, `onStart: Boolean`, `at: Time` |
| `command.delete` | `id: Id` | `null` |
| `schedule.put` | `id?: Id`, `name: Text`, `projectId: Id`, `cron?: Text`, `date?: Time`, `action: "start" or "send"`, `text: Text`, `workspaceId?: Id`, `harness?: Text`, `model?: Text`, `enabled: Boolean` | `Schedule`, with `next: Time[]` |
| `schedule.next` | `cron?: Text`, `date?: Time` | `next: Time[]` with 3 items, or 1 item for a date |
| `schedule.run` | `id: Id` | `scheduleId: Id`, `at: Time`, `result: Text`, `cause?: Text` |
| `schedule.delete` | `id: Id` | `null` |

### Errors

An error answer has one field `error` with the fields of table 27.
DGN-16 to DGN-24 of Diagnostics give the rules for the words.

Table 27: The fields of an error

| Field | Type | Contents |
| --- | --- | --- |
| `what` | `Text` | What occurred, with the name of the object |
| `cause` | `Text` | The cause, or that the cause is not known |
| `next` | `Text` | One action that the person can do |
| `code` | `Text` | An error code of table 28 |
| `outcome` | `"failure"` or `"not known"` | The result of the operation |
| `request` | `Text` | The request identifier |
| `external?` | `Text` | The text of an external program, without secret values |
| `details?` | `Object` | Data for a program, for example the name of an incorrect parameter or the present effect |

An error code tells the type of the error and not the result. The field `outcome` always tells the result.
For example, `host-no-answer` has the outcome `failure` if the controller sent no command to the host.
A client that does not know a code shows the words of the error.

Table 28: The error codes

| Code | Status | When it applies |
| --- | --- | --- |
| `parameter-not-valid` | `400` | A parameter is absent, has an incorrect type or is outside its limits. The field `details` names it. |
| `json-not-valid` | `400` | The body is not one JSON object, or its content type is not `application/json`. |
| `operation-id-absent` | `400` | A change has no operation identifier. |
| `operation-id-expired` | `400` | The time in the operation identifier is not in the limits of API-48. |
| `template-field-empty` | `400` | A field of a template has no value. |
| `token-not-valid` | `401` | The server token is absent or not correct. |
| `code-not-valid` | `401` | A person used the sign-in code before, or it is too old. |
| `origin-not-permitted` | `403` | The `Host` or the `Origin` is not permitted. |
| `method-not-known` | `404` | The server has no such route or method. |
| `verb-not-correct` | `405` | The HTTP verb is not `POST`. |
| `version-not-supported` | `409` | The client and the server have no common API version. |
| `operation-id-reused` | `409` | A different method or different parameters used the operation identifier. |
| `revision-old` | `409` | The object changed after the client read it. |
| `effect-changed` | `409` | The effect of the operation is not the effect that the person confirmed. |
| `loss-not-confirmed` | `409` | The operation deletes work, and the call has no loss confirmation. |
| `confirmation-necessary` | `409` | The operation needs a confirmation of the person, for example during a turn. |
| `name-in-use` | `409` | A different object has the name. |
| `object-in-use` | `409` | A different object still needs this object, for example a workspace on a host. |
| `state-not-permitted` | `409` | The state of the object does not permit the operation, for example a start of an archived workspace. |
| `not-owner` | `409` | The controller does not control the workspace. |
| `file-conflict` | `409` | The file is different from the save version. |
| `harness-prompt-open` | `409` | A harness prompt is open or the agent state is `unknown`, and there is no input authorization. |
| `port-in-use` | `409` | A different program uses the local port. |
| `branch-protected` | `409` | The branch is the main branch, or a different source made it. |
| `commit-changed` | `409` | The workspace has a newer commit than the one that the person saw. |
| `request-ended` | `409` | The question or the request has an answer, or its time ended. |
| `body-too-large` | `413` | The body is above 64 MiB. |
| `rate-limit` | `429` | The client sent too many calls. |
| `object-not-known` | `500` | The object of the call is absent. The state or a removal record tells more. |
| `host-no-answer` | `500` | The host gave no answer before the time limit. |
| `host-refused` | `500` | The SSH server refused the connection or the login. |
| `engine-no-answer` | `500` | The engine service gave no answer. |
| `engine-refused` | `500` | The engine gave an error. The field `external` has its text. |
| `seccomp-absent` | `500` | The host does not apply seccomp profiles. |
| `audit-failed` | `500` | A container did not pass the audit. |
| `resource-limit` | `500` | A maximum prevents the operation, for example the start limit, or a limit of a host, a message queue, the notes or the secrets. |
| `image-failed` | `500` | The build or the download of an image failed. |
| `workspace-no-answer` | `500` | The link is down, or the supervisor did not answer. |
| `supervisor-too-old` | `500` | The supervisor has a protocol version that the controller does not support. The person starts the workspace again. |
| `function-not-available` | `500` | The supervisor does not have the function. |
| `network-route-absent` | `500` | The workspace has no route to the network after a failed gate replacement. |
| `snapshot-failed` | `500` | The supervisor did not make a snapshot. |
| `checkpoint-failed` | `500` | The supervisor did not make a checkpoint or an undo point. |
| `file-not-readable` | `500` | The file is absent, too large or has no read permission. |
| `path-not-permitted` | `500` | The path leads out of the permitted directories. |
| `git-failed` | `500` | A git command in the workspace or in the mirror failed. |
| `origin-no-answer` | `500` | The origin or the git host gave no answer. |
| `origin-refused` | `500` | The origin or the git host refused the login or the operation. |
| `provider-no-answer` | `500` | A provider or a registry gave no answer. |
| `provider-refused` | `500` | A provider or a registry refused the credential or the operation. |
| `login-absent` | `500` | The operation needs a login or a key that the controller does not have. |
| `harness-not-available` | `500` | The harness definition is not correct, or the version is not on the host. |
| `device-not-available` | `500` | The serial device is absent or a different program uses it. |
| `store-not-writable` | `500` | The store did not save a change. |
| `file-not-writable` | `500` | The controller cannot write one of its files, for example because the disk is full. |
| `settings-not-valid` | `500` | The global settings file is not correct. |
| `result-not-known` | `500` | The effect is not known, and no other code gives the cause. |
| `not-available-in-demo` | `500` | Demo mode cannot do the operation. |
| `internal-error` | `500` | An error without a code of its own. The log has the cause. |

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

- **API-46** The server must support its newest API version and the version before it.
- **API-57** For a call without a supported `Mindhead-Version`, the server must give the error `version-not-supported`.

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
- **API-33** Above 120 calls in one second from one client, the server must refuse the call and give a time.

### Credential generation

- **API-58** Above 10 code exchanges in one minute from one source address, the server must refuse the exchange.
- **API-34** The server must make each token and each code with the random bytes and the text format of section 4.
- **API-35** If the server cannot read the server token, it must refuse the sign-in and not make a new token.
- **API-36** The server must refuse two credential headers or an incorrect one before it compares the server token.

### Change results

- **API-37** The client must send an operation identifier with each change and keep it until the result is known.
- **API-38** After the start of a change, the server must tell a failure apart from a result that is not known.
- **API-39** The server must refuse a change that has no operation identifier.
- **API-47** The controller must keep each operation identifier with its result for 30 days.
- **API-48** The controller must refuse an operation identifier whose time is 30 days old or 5 minutes in the future.

### Catalog

- **API-40** The server must do each operation of tables 5 to 14 and give the result of its row.
- **API-41** If an operation continues after its answer, the server must show its progress and its result in the state.
- **API-42** The state must contain the objects of table 4 and no contents of a file, a diff or a conversation.
- **API-43** If an answer does not contain all items, the server must tell this in the answer.
- **API-44** If the source of a read gives no answer, the server must give the result not known with the cause.
- **API-45** If the effect of a deletion differs from the confirmed effect in the call, the server must refuse the deletion.

- **API-49** The server must accept the parameters and give the result fields of tables 17 to 26.
- **API-50** Each release must contain a description of all methods for programs, which agrees with tables 15 to 28.
- **API-53** The server must give each error with the fields of table 27 and a code of table 28.
- **API-54** The project must not remove an error code or change its meaning in a later release.

### Confirmations

- **API-51** After `inbox.confirm` with an approval, the controller must do the operation of the confirmation request one time.
- **API-52** After 24 hours without an answer, the controller must end a confirmation request and do no operation.
- **API-55** If a call deletes work without `loss`, the server must refuse it and name each loss.
- **API-56** For a call with `loss`, the server must also need the effect identifier of the present loss.

DGN-19 and DGN-24 of Diagnostics give the rules for the parts of an error. DGN-5 of Diagnostics keeps credentials out of the logs.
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
| API-19 | Use a client that supports the versions 1 and 2 with a server that supports 2 and 3. Send `POST /api/hello`. Make sure that the answer has version 2 and that each later request names it. |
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
| API-33 | Send 120 calls in one second from one client. Make sure that all succeed. Send one more. Make sure that the status is `429` with `Retry-After`, and that a call of a second client succeeds. Wait for that time. Make sure that the next call succeeds. |
| API-34 | Record the size of each random read. Start the server for the first time and get a code. Make sure that the sizes are 32 and 18 bytes, and that the two texts are `base64url` without `=`. |
| API-35 | Make the server contact file unreadable. Start the server. Make sure that the sign-in fails with the cause, and that the contents of the file did not change. |
| API-36 | Send a call with the token but without `Bearer`. Send a call with two `Authorization` headers that each have the correct token. Make sure that the two answers have the status `401`. |
| API-37 | Break the connection after the CLI sends a change. Let the CLI try again. Make sure that the two calls have the same operation identifier. Start the same command again. Make sure that it has a new one. |
| API-38 | Make the engine refuse a stop. Then make the host give no answer to a stop. Make sure that the first answer has the outcome `failure`, and the second has `not known`. |
| API-39 | Send each method that is not of the class Read without an operation identifier. Make sure that the status is `400` and that the controller gets no operation. |
| API-40 | For each row of tables 5 to 14, send a correct call. Compare the answer with the column "Result". Then do the procedure of the specification in the last column through this method. |
| API-41 | For each row whose result continues, make the operation slow. Make sure that the answer arrives before the end, and that the state shows the progress and then the result. Repeat with a failure. |
| API-42 | Make one object for each row of table 4. Put a known text into a file, a diff and a conversation. Read the full state. Make sure that each object is there and that the text is absent. |
| API-43 | Make a directory with 5001 files and a file with a diff above 4 MiB. Read the two. Make sure that each answer tells that items are absent. |
| API-44 | Break the link to the supervisor. Send each method of the class Read that needs the workspace. Make sure that each answer has the outcome `not known` with a cause, and that no answer has an empty list. |
| API-45 | Read the effect of a removal. Add an ignored file and a commit to the workspace. Send the removal with the earlier effect. Make sure that the status is `409` and that the workspace is there. |
| API-46, API-57 | Do the tests of the server interface with the newest API version and with the version before it. Send one call without a version. Make sure that the server refuses only this call. |
| API-47, API-48 | Send a change and set the clock to 29 days later. Send it again. Make sure that the answer is the recorded result. Set the clock to 31 days later and repeat. Make sure that the server refuses it. |
| API-49 | For each method, send each parameter with a correct and an incorrect type. Compare the names and the types of the result with its row in tables 17 to 26. |
| API-50 | Compare the description of the release with tables 15 to 28 in an automatic test. Then do the test for API-49 with the data of the description. |
| API-51 | Make a confirmation request for a removal. Send `inbox.confirm` two times. Make sure that the removal occurs one time. Change the workspace before a second request. Make sure that the server refuses the confirmation. |
| API-52 | Make a confirmation request and set the clock to 24 hours later. Make sure that the entry is absent, that a confirmation gives `request-ended`, and that no operation occurred. |
| API-53 | Cause each row of table 28 and two different unexpected errors. Compare the fields, the code and the status with tables 27 and 28. |
| API-54 | Compare the codes with those of the release before. Make sure that no code is absent and that each one has its earlier meaning. |
| API-55, API-56 | Make the snapshot of a workspace fail. Send `workspace.remove` without `loss`. Make sure that the answer names the loss. Send it with `loss` and an old effect identifier, then with the present one. Make sure that only the last call succeeds. |
| API-58 | Send 10 incorrect codes in one minute. Send a correct one. Make sure that the status is `429`. Wait one minute. Make sure that a correct code gives the token. |
