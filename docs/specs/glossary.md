# Glossary

This file gives the technical names that the specifications use.
Each name has one definition.

Section 3 of each specification has the names that the specification uses, with the same definitions.
If a specification needs a new technical name, add the name here first.
Then copy the name and its definition into section 3 of the specification, without a change.

## Terms

The third column gives the title of each specification that has the term in its section 3.

| Term | Definition | Specifications |
| --- | --- | --- |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. | Engine results, Lifecycle |
| acceptance | The decision to mark a task as `done`. | Supervision, Orchestrator guide |
| access token | A value that gives access to an account. | Logins |
| active workspace | A workspace that is not archived and has a main container that runs. | Components |
| activity event | One item of the record of an agent, with an identifier and a time. | Chat |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. | Engine results, Lifecycle, Components, Store |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. | All |
| agent command | The `mindhead` command in a workspace. | Components, Supervision |
| agent request | A request that an agent sends to the controller through the supervisor. | Components, Store |
| agent terminal | The terminal in which the supervisor runs the agent. | Lifecycle |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. | Lifecycle |
| Agents page | The page with a table of agents. | Client state |
| allowlist | A set of rules for destination names and ports. | Network access |
| anchor | The activity event and the distance that the chat keeps at the same place in the view. | Chat |
| API | Application programming interface. It is the set of operations that a program gives to other programs. | Components, Logins |
| AppArmor and SELinux | Two access control systems of Linux. | Nested engine |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. | Lifecycle |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. | Components, Orchestrator guide, Tests |
| assessment container | A temporary container for the assessment of a skill. | Containers, Components |
| attempt | One start of an agent for a task, also if the start fails. | Lifecycle, Supervision, Orchestrator guide |
| audit | The set of checks that the controller does on the containers of a workspace. | Containers, Nested engine, Network access, Transport, Lifecycle, Snapshot, Logins |
| automatic checkpoint | A checkpoint that the supervisor makes before or after a turn, without a command from a person. | Snapshot |
| automatic run | A set of checks that a build service starts without a person. | Tests |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. | Store |
| base version | The version of a file from which the person made a file draft. | Client state |
| bind mount | A mount that gives a container access to a path on the host. | Containers |
| board | The list of open tasks and their status. | Supervision, Orchestrator guide |
| bounding set | The set that limits the capabilities that a program can get when it starts. | Containers, Nested engine |
| bridge | The part of the window that sends messages to the script and receives them. | Preview |
| bridge network | A network that connects containers on one host. | Network access |
| bridge request | A message of the window that needs an answer from the script, for example `pick` or `capture`. | Preview |
| browser test | A test that uses a real browser. | Tests |
| build context | The archive of files from which an engine makes an image. | Transport |
| busy connection | A forwarded connection with more than 16 KiB of unconfirmed data. | Transport |
| candidate | The exact revision that the orchestrator selects for acceptance after a merge. | Supervision, Orchestrator guide |
| capability | A Linux permission for a privileged operation. | Containers, Nested engine, Tests |
| catch up | To read event pages one after the other until no more changes come. | Chat |
| cause | The reason for a not-known result. Table 1 of Engine results gives the causes. | Engine results |
| change | All the writes and deletes that belong to one operation. | Store |
| channel | The number in a frame that identifies a terminal or a forwarded connection. | Transport |
| check interval | The time between two host checks of one host. | Engine results |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. | Snapshot, Chat, Tests |
| CLI | The `mindhead` command on the machine of the person. | Components, Store, Delivery, Tests |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. | Engine results, Lifecycle, Snapshot, Components, Store |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. | Containers, Nested engine, Lifecycle, Snapshot |
| collected command | A command to a host for which the controller waits and keeps the output. | Transport |
| complete snapshot | A snapshot without omitted items. | Snapshot |
| conflict | A change to the base version of a file that does not match the file draft. A deletion is also a change. | Client state |
| `CONNECT` | The HTTP method that requests a tunnel. | Network access |
| continuity | The condition in which the window follows the state in revision order without a gap. | Client state |
| control character | A character that can change how a terminal or display shows text. | Components, Delivery |
| control socket | The local socket of `ssh` that lets many commands use one connection. | Transport |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. | All |
| controller identifier | The value that identifies one controller and its store. | Components, Store |
| controller version | The newest schema version that a controller can use. | Store |
| conversation | The history that a harness keeps and can continue after a new start. | Lifecycle, Supervision, Orchestrator guide, Chat, Tests |
| converted ChatGPT login | A ChatGPT login in the file format of OpenCode, Pi or Crush. | Logins |
| coverage | The value `full` if the record of the harness is in the event page, or `messages` if it is not. | Chat |
| credential | Data that gives a program access to a service. | Logins |
| credential revision | A value that identifies a version of a login copy. | Logins |
| cursor | The value that tells the server which changes the window has. | Chat |
| delivery identifier | The value that identifies one delivery to the supervisor. | Delivery |
| delivery record | The list of delivery identifiers, their times and their submission states in the workspace. | Delivery |
| demo mode | The mode that uses sample data for the product. | Components, Client state, Tests |
| dependency | A task that must be `done` before a different task can start. | Supervision, Orchestrator guide |
| destination | A host name or an address, together with a port. | Containers, Nested engine, Network access |
| display budget | The maximum time that the window can use to display terminal output in one display frame. | Client state |
| DNS | The Domain Name System, which maps host names to addresses. | Network access |
| DNS rebinding | A change in the address for a name between a security check and a connection. | Network access |
| draft | Text that a person typed in the terminal but did not submit. | Delivery |
| eligible host | A host that is online and permits logins. | Logins |
| end | The bottom of the conversation in the chat, with a tolerance of 48 pixels. | Chat |
| end-to-end suite | The set of tests that use the whole product on a real engine. | Tests |
| engine | Podman or Docker on a host. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Logins, Supervision, Client state, Tests |
| engine command | One call of the engine program on a host. | Transport, Engine results, Lifecycle, Snapshot, Store |
| engine container | The container of a workspace that runs the nested engine. | Containers, Nested engine, Lifecycle |
| engine service | The process on the host that does the work for the engine program. Docker has one. | Engine results |
| evaluation team | The people who compare the guide with the evaluation plan. | Orchestrator guide |
| event | A JSON message on the link that needs no response. | Transport |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. | Chat |
| explanation | The text that tells a person why a start failed. | Lifecycle |
| failed snapshot | An operation that did not give a snapshot. | Snapshot |
| failure | The result when the answer of the engine shows that the engine did not do the command. | Engine results |
| file draft | The unsaved text for a file in the window. | Client state |
| forced removal | A removal with the option `--force`. | Engine results |
| forward | The local port that leads to a port of a workspace. | Preview |
| forwarded connection | One TCP connection that goes through the link. | Transport, Preview |
| frame | One unit of data on the link. | Transport |
| full state | A complete copy of the state that the server sends to a window. | Components, Client state |
| gap mark | A visible message that identifies an omission in the terminal output. | Client state |
| gate | The container of a workspace that runs the proxy and controls network access. | Containers, Network access, Lifecycle, Tests |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. | Containers, Snapshot |
| goal | The result that the person wants for a project. | Supervision, Orchestrator guide |
| guide | The instructions that the orchestrator reads before work starts. | Orchestrator guide |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. | Containers, Nested engine, Network access, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat, Tests |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. | Delivery |
| hit | The message that a search result or an address names. | Chat |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. | Containers, Nested engine, Lifecycle, Delivery, Chat |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Logins, Supervision, Orchestrator guide, Client state, Preview, Tests |
| host check | One examination of a host by the controller. The controller does it again and again. | Engine results, Lifecycle |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. | Transport |
| HTTP | The Hypertext Transfer Protocol. | Network access, Components, Store |
| idle | The agent state between turns when the harness is ready for a message. | Delivery |
| idle limit | The maximum time during which a command can give no output. | Transport, Engine results |
| ignored file | A file that git does not track because of an ignore rule. | Snapshot |
| image | The initial files for a container. | Nested engine, Transport, Engine results, Lifecycle, Tests |
| Inbox | The list of items from agents that need a person, for example a question or a report. | Chat |
| incomplete snapshot | A snapshot with one omitted item or more. | Snapshot |
| index | The git data that contains the staged files. | Snapshot |
| input authorization | The permission of a person for input at a harness prompt. | Delivery |
| internal network | A network without a direct route to the internet. | Network access |
| IPv4 and IPv6 | Versions 4 and 6 of the Internet Protocol. | Network access |
| key | A secret value that gives a program access to a service. | Logins |
| label | A name and a value that the engine keeps on a container. | Network access, Engine results, Lifecycle, Components, Store |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. | Lifecycle, Components |
| large file | A file that is larger than the large-file limit. | Snapshot |
| large-file limit | The maximum size of a file that the supervisor must save. Open item 3 of Snapshot gives the options. | Snapshot |
| lease | An ownership that ends at a specified time if the owner does not renew it. | Store |
| link | The data connection between the controller and one supervisor. | Containers, Transport, Engine results, Lifecycle, Components, Logins, Supervision, Preview |
| local storage | The browser storage that keeps values for a site after the window closes. | Components |
| login | A credential for an account, or a set of credential files for a project. | Network access, Components, Logins, Tests |
| look | One request for the activity events that are new or changed. | Chat |
| loopback address | The address of the local network interface in a network namespace. | Nested engine, Network access, Components, Preview, Tests |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. | Lifecycle, Snapshot |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. | Lifecycle |
| main container | The container of a workspace that runs the supervisor and the agent. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Supervision, Client state |
| mapped address | An IPv6 address that represents an IPv4 address. | Network access |
| `maybe` | The mark for a delivery that needs a person to check the terminal before a retry. | Delivery |
| message queue | The messages of a person that wait for an agent, in sequence. | Store, Delivery, Chat |
| MiB | A mebibyte, or 1048576 bytes. | Containers, Transport, Client state, Preview |
| migration | The conversion of a store from one schema version to a newer one. | Store |
| Mindhead container | A container that has the label `mindhead.managed`. | Engine results |
| Mindhead news | Messages from the controller about tasks and workspaces. | Delivery, Supervision, Orchestrator guide |
| mirror | The git repository of a project that the controller keeps on its machine. | Lifecycle, Snapshot, Components |
| model | The software that selects actions from instructions and observations. | Delivery, Logins, Supervision, Orchestrator guide, Tests |
| mount | A file system at a path in a container. | Containers, Nested engine |
| namespace | A Linux function that separates a set of kernel resources from other processes. | Containers, Nested engine, Network access, Tests |
| needs list | The list of items that need action from the person. | Supervision |
| nested container | A container that the nested engine creates. | Nested engine, Tests |
| nested engine | The rootless Podman service of one workspace. | Containers, Nested engine, Network access, Lifecycle, Snapshot, Components, Tests |
| nested repository | A git repository in a directory of the working tree. A submodule is also a nested repository. | Snapshot |
| not known | The result when the controller cannot tell if the engine did the command. | Transport, Engine results, Lifecycle, Client state |
| object | A container, a volume, a network or an image on a host. | Engine results, Lifecycle |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. | Snapshot |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. | Lifecycle, Snapshot, Components, Delivery, Supervision, Orchestrator guide |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. | Snapshot, Components |
| owner | The one controller that has permission to control a workspace. | Engine results, Lifecycle, Components, Store |
| ownership record | The data on the host that contains the controller identifier of the owner. | Store |
| page frame | An HTML frame in the page that the preview shows. | Preview, Tests |
| pause | The time between the end of a link and the next try to open it. | Transport |
| pick | The selection of an element of the page by the person. | Preview |
| place | Capacity for one agent below the limit of parallel tasks. | Supervision |
| preview | The part of the window that shows a port of a workspace. | Transport, Preview, Tests |
| preview proxy | The HTTP server in front of a forward that adds the script. | Preview, Tests |
| previous text | Text from a delivery that waits for `Enter`. | Delivery |
| protocol version | The number that identifies the rules of the frame protocol. | Transport |
| provider | A service with an account or a key that a harness can use. | Logins |
| proxy | The service in the gate that examines requests and connects to destinations. | Containers, Network access, Lifecycle |
| proxy variables | The variables `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy`. They give the gate address and port to programs. | Network access |
| public address | An address that passes the address checks in EGR-27 to EGR-32 of Network access. | Network access |
| read | An engine command that changes nothing on the host, for example `inspect`, `ps`, `logs` or `stats`. | Engine results |
| reconciliation | The comparison of the stored states with the list of containers of a host. | Engine results, Lifecycle |
| record | One item in the store, with a kind and an identifier. | Engine results, Lifecycle, Snapshot, Components, Store |
| record of a harness | The files in which a harness writes its conversation. | Chat |
| recovery point | A revision that the server identifies for the window to reach after a loss of continuity. | Client state |
| reference workload | The approved conditions for the performance tests. | Client state |
| refresh token | A value that lets a program renew an access token. | Logins |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. | Transport, Engine results, Lifecycle, Snapshot, Store, Supervision, Tests |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. | Snapshot, Store, Supervision |
| render | An operation that makes the display content. | Client state |
| report | The message in which an agent gives its result. | Delivery, Supervision, Orchestrator guide |
| repository | The git repository of the workspace, in `/workspace`. | Lifecycle, Snapshot, Components, Tests |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. | Lifecycle |
| request | A JSON message on the link that needs a response. | Transport |
| resolver | The service that gets addresses for a host name from the Domain Name System or from local records. | Network access |
| response | A JSON message on the link that gives the answer to one request. | Transport |
| restart | A start of a workspace that is in the state `running`. It replaces the containers. | Lifecycle |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. | Snapshot, Chat |
| result | What the controller knows after one engine command. It is a success, a failure or not known. | Transport, Engine results |
| revision | A value that identifies a version of the state. | Components, Client state |
| room | A temporary container for sign-in or renewal. | Containers, Components, Logins |
| rootless service | A service that runs without root privileges in its container. | Nested engine |
| row | One item that the chat draws. | Chat |
| save version | The base version, or the file version that the person approves for a write. | Client state |
| saved work | A snapshot that is in the mirror. | Snapshot, Store, Tests |
| scenario | A goal with a specific initial project state and sequence of events. | Orchestrator guide |
| schema version | The number that identifies the structure of the records in a store. | Store |
| screen reader suite | The set of tests that operate the window with a real screen reader. | Tests |
| script | The Mindhead program that runs in the page that the preview shows. | Preview |
| scripted harness | A harness for tests that runs the command lines in its prompt. | Tests |
| seccomp profile | The file that specifies which system calls the kernel permits. | Containers, Nested engine, Transport |
| Send now | The command that sends a message before the other messages in the message queue. | Delivery |
| server | The HTTP server in the controller process. It serves the window and the CLI. | Components, Store, Client state, Chat |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. | Components |
| server token | A secret value that gives a client access to the server. The client sends it with each request. | Components, Client state, Preview |
| session number | The number that the controller gives to each link. | Transport |
| share | The unconfirmed data that one connection can have: 1 MiB divided by the number of busy connections, but at least 32 KiB. | Transport |
| shown state | The state that a client shows. It is the stored state or `unreachable`. | Engine results, Lifecycle, Supervision, Client state |
| sign-in code | A temporary value that a client exchanges for the server token. | Components, Client state |
| skill | A separate set of instructions and files for a specific operation. | Components, Supervision, Orchestrator guide, Tests |
| slot | The number of one shared `ssh` connection to a host. | Transport |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. | Engine results, Lifecycle, Snapshot, Supervision |
| socket | A communication endpoint for a service. | Containers, Nested engine, Transport, Components |
| sort key | The value that sets the position of a row in the sort order. | Client state |
| source map | A file that gives the place in the source code for a place in the built code. | Preview |
| SSH target | The text that tells `ssh` which remote machine to use. | Transport |
| stale mark | A visible message that tells the person that the data can be out of date. | Client state |
| stand-in | A simple replacement that a test uses for a real component or service. | Tests |
| start | The sequence of steps that makes the containers and starts the agent. | Lifecycle |
| start limit | The maximum number of attempts in a project until the person renews the limit. | Lifecycle, Supervision, Orchestrator guide |
| stash | Changes that git keeps apart from the branches. | Snapshot |
| state connection | The connection that carries state from the server to a window. | Client state |
| status page | The document in which the project tells what it tested and what it did not test. | Tests |
| stop | The sequence that stops the containers. The volumes stay. | Lifecycle |
| store | The database in which the controller keeps its records. | Engine results, Lifecycle, Snapshot, Components, Store, Supervision, Tests |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. | Engine results, Lifecycle, Snapshot, Client state |
| subnet | An address range on a network. | Network access |
| subordinate identifier | A user or group number for use in a user namespace. | Nested engine |
| success | The result when the engine did the command and the controller read the full answer. | Engine results |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. | Containers, Nested engine, Transport, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Client state, Chat, Tests |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. | Lifecycle |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. | Lifecycle, Components, Store |
| task | A unit of work for an agent. | Lifecycle, Snapshot, Components, Delivery, Supervision, Orchestrator guide, Client state |
| task head | The last commit on the branch of a task. | Supervision, Orchestrator guide |
| task prompt | The first text that an agent gets. It gives the task. | Lifecycle, Components, Delivery, Chat |
| task queue | The tasks that wait for a start. | Supervision, Orchestrator guide |
| terminal | The text interface that gives input to a program and shows its output. | Transport, Lifecycle, Components, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat |
| terminal client | A window or a command that shows a terminal of a workspace through the controller. | Transport |
| terminal connection | The connection that carries data between the terminal view and the server. | Client state |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. | Client state |
| terminal view | The part of the window that shows a terminal and accepts input for it. | Client state |
| test engine | An engine for tests that gives a set answer to each engine command. | Engine results, Lifecycle |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. | Transport, Lifecycle |
| test target | An engine for the end-to-end tests, on the machine of the tests or on a remote host. | Tests |
| time limit | The maximum time between the start and the end of a command or a request. | Transport, Engine results |
| `tmpfs` mount | A mount that keeps temporary files in memory. | Containers, Logins |
| tracked file | A file that is in the index. | Snapshot |
| transaction | A group of writes that the database saves fully or not at all. | Store |
| transcript | The file that records what the screen reader said. | Tests |
| trial | One execution of a scenario by a real model in a new conversation. | Orchestrator guide |
| tunnel | A connection through the proxy that carries data in both directions. | Network access |
| turn | The work of an agent in response to one input. | Snapshot, Delivery, Supervision, Orchestrator guide, Chat |
| unanswered request | A request that gets no response before its time limit or before the link closes. | Transport |
| unconfirmed data | The data of a forwarded connection that one end sent and the other end did not confirm. | Transport |
| undo point | The checkpoint that the supervisor makes immediately before a restore. | Snapshot |
| unexplained stop | The end of a turn when the agent waits neither for input nor for a command result. | Supervision |
| unit suite | The set of tests that need no engine. | Tests |
| unit test | A test of a component with controlled replacements for its external dependencies. | Client state |
| Unix socket | A socket that processes on the same system can open by path. | Components |
| unreadable file | A file or a directory that the supervisor cannot read. | Snapshot |
| untracked file | A file in the working tree that is not in the index. | Snapshot |
| update | A message with the changes between two revisions. | Components, Client state |
| usage limit | A limit of a service that makes the service refuse more requests. | Supervision, Orchestrator guide |
| volume | A file system that the engine manages and keeps when a container stops. | Containers, Nested engine, Transport, Engine results, Lifecycle, Snapshot, Delivery, Chat, Tests |
| wait limit | The maximum time that a collected command can wait before it starts. | Transport, Engine results |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. | Preview |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. | Components, Client state, Preview |
| wildcard | The characters `*.` at the start of a rule, which select subdomains. | Network access |
| window | The Mindhead user interface in a browser tab. | Engine results, Lifecycle, Snapshot, Components, Store, Supervision, Client state, Chat, Preview, Tests |
| word | A group of characters without white space. The count includes code. | Orchestrator guide |
| working | The agent state during a turn when the agent does its work. | Delivery |
| working tree | The files of the repository on the disk, without the data of git. | Snapshot |
| workspace | The containers, the volumes and the network of one agent. | All |
| workspace server | A program in a workspace that answers HTTP requests on a port. | Preview |
| workspace status | The data from the supervisor about the agent, terminals, ports and repository. | Components |
| write | One operation that saves or deletes one record in the store. | Store |
| write block limit | The maximum time for which one write can stop all other work of the controller. | Store |
| write time limit | The maximum time between the start of a write and its result. | Store |

## Names that are not permitted

Use the name in the first column.

| Use | Do not use |
| --- | --- |
| activity event | event, for an item in the chat |
| CLI | command line |
| client | interface |
| directory | folder |
| engine, or "the engine of the host" | host engine |
| event page | page, for an answer to `activity.list` |
| file draft | draft, for text of a file in the window |
| full state | snapshot, for the state that the server sends |
| host check | check of the host |
| main container | workspace container |
| message queue | queue, for messages |
| nested engine | container engine, for the Podman service of a workspace |
| page frame | frame, for HTML in the page of a preview |
| person | user |
| preview proxy | proxy, port proxy, for the preview |
| previous text | prior text |
| room | sign-in container |
| standard input | stdin |
| task prompt | task, initial task, for the text |
| task queue | queue, for tasks |
| test target | target, for tests |
| web origin | origin, for the address of a page |
| workspace server | server, for a program in a workspace |

"User" is correct for an account of an operating system.

## Names with a limited meaning

- "Engine" is the engine of a host. For the Podman service in a workspace, always write "nested engine".
  In Nested engine, write "the engine of the host", because that specification has the two engines.
- "Container engine" is the general name for a program such as Podman or Docker.
- "Server" is the HTTP server of the controller. For a program that an agent starts, write "workspace server".
- "Snapshot" is a copy of work in a repository. For the state in the window, write "full state".
- "Origin" is a git repository. For the address of a page, write "web origin".
- "Report" is the message in which an agent gives its result.
  Three other reports have their full names at their first use: the engine report, the supervisor report and the report of a snapshot.
- "Request" on the link is a JSON message. The definition of the term applies only to Transport.
  In the other specifications, a request is the usual word for a message that needs an answer.
- "Refuse" is the verb for a component that does not accept something. Do not write "reject".

## Names of states

Write each name of a state in code format.

- The states of a workspace are `creating`, `running`, `stopping`, `stopped`, `error`, `removing` and `unreachable`.
  Table 1 of Lifecycle gives the definitions.
- The states of a host are `online`, `connecting` and `offline`. Section 4 of Engine results gives the definitions.

## Decisions about words

The writers did not know if STE permits these words. No licensed STE dictionary was available for these decisions.
Use each word only as this table tells.

| Word | Decision | Use |
| --- | --- | --- |
| adopt | Technical verb | To make a record in the store for a workspace that the controller finds on a host. The noun is "adoption". |
| archive | Technical verb | To set the archived mark of a workspace. |
| expect | Technical verb | To give the result that a verification procedure must show. |
| interrupt | Technical verb | To end an operation before it is complete. The noun is "interruption". |
| prevent | Approved word | To make sure that something does not occur. |
| repeat | Technical verb | To do a verification procedure again, with the change that the sentence gives. |
| await | Replaced | Write "wait for". |
| choose | Replaced | Write "select". |
| confirm that | Replaced | Write "make sure that". |
| exist | Replaced | Write "there is", "is in" or "is absent". |
| inspect | Replaced | Write "examine". The engine command `inspect` stays. |
| often | Replaced | Write "frequently". |
| suppress | Replaced | Write "must not send" or "must not show". |
| whether | Replaced | Write "if". |
