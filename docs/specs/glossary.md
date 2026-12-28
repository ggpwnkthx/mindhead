# Glossary

This file gives the technical names that the specifications use.
Each name has one definition.

If a specification needs a new technical name, add the name here first.
Then copy the name and its definition into section 3 of the specification, without a change.
The names agree with the code and with the other documents in `docs/`.

## Terms

The third column gives each specification that has the term in its section 3.

| Term | Definition | Specifications |
| --- | --- | --- |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. | `engine-results`, `lifecycle` |
| acceptance | The decision to mark a task as `done`. | `supervision`, `orchestrator-guide` |
| access token | A value that gives access to an account. | `logins` |
| activity event | One item of the record of an agent, with an identifier and a time. | `chat` |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. | `components`, `engine-results`, `lifecycle`, `store` |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. | `isolation`, `nested-engine`, `egress`, `transport`, `components`, `delivery`, `logins`, `testing`, `chat`, `preview`, `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision`, `orchestrator-guide`, `client-state` |
| agent command | The `mindhead` command in a workspace. | `components`, `supervision` |
| agent request | A request that an agent sends to the controller through the supervisor. | `components`, `store` |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. | `lifecycle` |
| Agents page | The page with a table of agents. | `client-state` |
| allowlist | A set of rules for destination names and ports. | `egress` |
| anchor | The activity event and the distance that the chat keeps at the same place in the view. | `chat` |
| AppArmor and SELinux | Two access control systems of Linux. | `nested-engine` |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. | `lifecycle` |
| attempt | One start of an agent for a task, also if the start fails. | `supervision` |
| audit | The set of checks that the controller does on the containers of a workspace. | `isolation`, `nested-engine`, `egress`, `transport`, `components`, `lifecycle` |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. | `store` |
| base version | The version of a file from which the person made a file draft. | `client-state` |
| board | The list of open tasks and their status. | `supervision`, `orchestrator-guide` |
| bounding set | The set that limits the capabilities that a program can get when it starts. | `isolation`, `nested-engine` |
| bridge | The part of the window that sends messages to the script and receives them. | `preview` |
| bridge network | A network that connects containers on one host. | `egress` |
| bridge request | A message of the window that needs an answer from the script, for example `pick` or `capture`. | `preview` |
| candidate | The exact revision that the orchestrator selects for acceptance after a merge. | `supervision`, `orchestrator-guide` |
| capability | A Linux permission for a privileged operation. | `isolation`, `nested-engine` |
| catch up | To read event pages one after the other until no more changes come. | `chat` |
| cause | The reason for a not-known result. Table 1 of `target/engine-results.md` gives the causes. | `engine-results` |
| change | All the writes and deletes that belong to one operation. | `store` |
| channel | The number in a frame that identifies a terminal or a forwarded connection. | `transport` |
| check interval | The time between two host checks of one host. | `engine-results` |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. | `testing`, `snapshot` |
| CLI | The `mindhead` command on the machine of the person. | `components`, `delivery`, `testing` |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. | `components`, `engine-results`, `lifecycle`, `store`, `snapshot` |
| complete snapshot | A snapshot without omitted items. | `snapshot` |
| conflict | A change to the base version of a file that does not match the file draft. A deletion is also a change. | `client-state` |
| `CONNECT` | The HTTP method that requests a tunnel. | `egress` |
| continuity | The condition in which the window follows the state in revision order without a gap. | `client-state` |
| control socket | The local socket of `ssh` that lets many commands use one connection. | `transport` |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. | `isolation`, `nested-engine`, `egress`, `transport`, `components`, `delivery`, `logins`, `testing`, `chat`, `preview`, `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision` |
| controller identifier | The value that identifies one controller and its store. | `store` |
| controller version | The newest schema version that a controller can use. | `store` |
| conversation | The history that a harness keeps and can continue after a new start. | `chat`, `lifecycle`, `supervision` |
| converted ChatGPT login | A ChatGPT login in the file format of OpenCode, Pi or Crush. | `logins` |
| coverage | The value `full` if the record of the harness is in the event page, or `messages` if it is not. | `chat` |
| cursor | The value that tells the server which changes the window has. | `chat` |
| delivery identifier | The value that identifies one delivery to the supervisor. | `delivery` |
| delivery record | The list of delivery identifiers and their times in the workspace. | `delivery` |
| demo mode | The mode that uses sample data for the product. | `client-state` |
| dependency | A task that must be `done` before a different task can start. | `supervision`, `orchestrator-guide` |
| destination | A host name or an address, together with a port. | `egress` |
| display budget | The maximum time that the window can use to display terminal output in one display frame. | `client-state` |
| draft | Text that a person typed in the terminal but did not submit. | `delivery` |
| eligible host | A host that is online and permits logins. | `logins` |
| end | The bottom of the conversation in the chat, with a tolerance of 48 pixels. | `chat` |
| end-to-end suite | The tests in `tests/e2e`. | `testing` |
| engine | Podman or Docker on a host. | `isolation`, `nested-engine`, `egress`, `transport`, `components`, `testing`, `engine-results`, `lifecycle`, `store`, `snapshot` |
| engine command | One call of the engine program on a host. | `transport`, `engine-results`, `lifecycle`, `store`, `snapshot` |
| engine container | The container of a workspace that runs the nested engine. | `nested-engine` |
| engine service | The process on the host that does the work for the engine program. Docker has one. | `engine-results` |
| evaluation team | The people who compare the guide with the evaluation plan. | `orchestrator-guide` |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. | `chat` |
| explanation | The text that tells a person why a start failed. | `lifecycle` |
| failed snapshot | An operation that did not give a snapshot. | `snapshot` |
| failure | The result when the answer of the engine shows that the engine did not do the command. | `engine-results` |
| file draft | The unsaved text for a file in the window. | `client-state` |
| forward | The local port that leads to a port of a workspace. | `preview` |
| forwarded connection | One TCP connection that goes through the link. | `transport`, `preview` |
| frame | One unit of data on the link. | `transport` |
| full state | A complete copy of the state that the server sends to a window. | `components`, `client-state` |
| gap mark | A visible message that identifies an omission in the terminal output. | `client-state` |
| gate | The container of a workspace that runs the proxy and controls network access. | `isolation`, `egress` |
| goal | The result that the person wants for a project. | `supervision`, `orchestrator-guide` |
| guide | The instructions that the orchestrator reads before work starts. | `orchestrator-guide` |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. | `egress`, `components`, `delivery`, `logins`, `testing`, `chat`, `lifecycle`, `store`, `orchestrator-guide` |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. | `delivery` |
| hit | The message that a search result or an address names. | `chat` |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. | `isolation`, `nested-engine`, `egress`, `transport`, `components`, `logins`, `testing`, `preview`, `engine-results`, `lifecycle`, `store`, `supervision`, `orchestrator-guide` |
| host check | One examination of a host by the controller. The controller does it again and again. | `engine-results`, `lifecycle` |
| HTTP | The Hypertext Transfer Protocol. | `egress` |
| ignored file | A file that git does not track because of an ignore rule. | `snapshot` |
| image | The initial files for a container. | `nested-engine` |
| incomplete snapshot | A snapshot with one omitted item or more. | `snapshot` |
| index | The git data that contains the staged files. | `snapshot` |
| input authorization | The permission of a person for input at a harness prompt. | `delivery` |
| internal network | A network without a direct route to the internet. | `egress` |
| IPv4 and IPv6 | Versions 4 and 6 of the Internet Protocol. | `egress` |
| key | A secret value that gives a program access to a service. | `logins` |
| label | A name and a value that the engine keeps on a container. | `components` |
| large file | A file that is larger than the large-file limit. | `snapshot` |
| lease | An ownership that ends at a specified time if the owner does not renew it. | `components`, `store` |
| link | The data connection between the controller and one supervisor. | `isolation`, `transport`, `components`, `logins`, `preview`, `lifecycle` |
| login | A credential for an account, or a set of credential files for a project. | `logins` |
| look | One request for the activity events that are new or changed. | `chat` |
| loopback address | The address of the local network interface in a network namespace. | `nested-engine` |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. | `lifecycle`, `snapshot` |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. | `lifecycle` |
| main container | The container of a workspace that runs the supervisor and the agent. | `isolation`, `nested-engine`, `egress`, `components`, `engine-results`, `lifecycle` |
| mapped address | An IPv6 address that represents an IPv4 address. | `egress` |
| message queue | The messages of a person that wait for an agent, in sequence. | `delivery`, `store` |
| migration | The conversion of a store from one schema version to a newer one. | `store` |
| Mindhead container | A container that has the label `mindhead.managed`. | `engine-results` |
| Mindhead news | Messages from the controller about tasks and workspaces. | `delivery` |
| mirror | The git repository of a project that the controller keeps on its machine. | `components`, `snapshot` |
| model | The software that selects actions from instructions and observations. | `orchestrator-guide` |
| mount | A file system at a path in a container. | `isolation` |
| namespace | A Linux function that separates a set of kernel resources from other processes. | `isolation`, `nested-engine` |
| needs list | The list of items that need action from the person. | `supervision` |
| nested container | A container that the nested engine creates. | `nested-engine`, `testing` |
| nested engine | The rootless Podman service of one workspace. | `isolation`, `nested-engine`, `egress`, `components`, `snapshot` |
| nested repository | A git repository in a folder of the working tree. A submodule is also a nested repository. | `snapshot` |
| not known | The result when the controller cannot tell if the engine did the command. | `engine-results`, `lifecycle`, `client-state` |
| object | A container, a volume, a network or an image on a host. | `engine-results` |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. | `snapshot` |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. | `components`, `delivery`, `lifecycle`, `snapshot`, `supervision`, `orchestrator-guide` |
| owner | The one controller that has permission to control a workspace. | `lifecycle`, `store` |
| ownership record | The data on the host that contains the controller identifier of the owner. | `store` |
| page frame | An HTML frame in the page that the preview shows. | `testing`, `preview` |
| place | Capacity for one agent below the limit of parallel tasks. | `supervision` |
| preview | The part of the window that shows a port of a workspace. | `transport`, `testing`, `preview` |
| preview proxy | The HTTP server in front of a forward that adds the script. | `testing`, `preview` |
| previous text | Text from a delivery that waits for Enter. | `delivery` |
| provider | A service with an account or a key that a harness can use. | `logins` |
| proxy | The service in the gate that examines requests and connects to destinations. | `egress` |
| proxy variables | The variables `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy`. They give the gate address and port to programs. | `egress` |
| public address | An address that passes the address checks of `as-built/egress.md`. | `egress` |
| read | An engine command that changes nothing on the host, for example `inspect`, `ps`, `logs` or `stats`. | `engine-results` |
| reconciliation | The comparison of the stored states with the list of containers of a host. | `engine-results`, `lifecycle` |
| record | One item in the store, with a kind and an identifier. | `store` |
| recovery point | A revision that the server identifies for the window to reach after a loss of continuity. | `client-state` |
| reference workload | The approved conditions for the performance tests. | `client-state` |
| refresh token | A value that lets a program renew an access token. | `logins` |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. | `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision` |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. | `store`, `snapshot` |
| render | An operation that makes the display content. | `client-state` |
| report | The message in which an agent gives its result. | `supervision` |
| repository | The git repository of the workspace, in `/workspace`. | `components`, `snapshot` |
| request | A JSON message on the link that needs a response. | `transport` |
| resolver | The service that gets addresses for a host name from the Domain Name System or from local records. | `egress` |
| restart | A start of a workspace that is in the state `running`. It replaces the containers. | `lifecycle` |
| result | What the controller knows after one engine command. It is a success, a failure or not known. | `engine-results` |
| revision | A value that identifies a version of the state. | `client-state` |
| room | A temporary container for sign-in or renewal. | `components`, `logins` |
| rootless service | A service that runs without root privileges in its container. | `nested-engine` |
| row | One item that the chat draws. | `chat` |
| save version | The base version, or the file version that the person approves for a write. | `client-state` |
| saved work | A snapshot that is in the mirror. | `snapshot` |
| scenario | A goal with a specific initial project state and sequence of events. | `orchestrator-guide` |
| schema version | The number that identifies the structure of the records in a store. | `store` |
| screen reader suite | The tests in `tests/screenreader`. | `testing` |
| script | The Mindhead program that runs in the page that the preview shows. | `preview` |
| scripted harness | A harness for tests that runs the command lines in its prompt. | `testing` |
| seccomp profile | The file that specifies which system calls the kernel permits. | `isolation`, `nested-engine`, `transport` |
| Send now | The command that sends a message before the other messages in the message queue. | `delivery` |
| server | The HTTP server in the controller process. It serves the window and the CLI. | `components`, `chat`, `client-state` |
| session number | The number that the controller gives to each link. | `transport` |
| shown state | The state that a client shows. It is the stored state or `unreachable`. | `engine-results`, `lifecycle`, `supervision`, `client-state` |
| skill | A separate set of instructions and files for a specific operation. | `orchestrator-guide` |
| slot | The number of one shared `ssh` connection to a host. | `transport` |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. | `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision` |
| socket | A communication endpoint for a service. | `isolation`, `nested-engine` |
| sort key | The value that sets the position of a row in the sort order. | `client-state` |
| SSH target | The text that tells `ssh` which remote machine to use. | `transport` |
| stale mark | A visible message that tells the person that the data can be out of date. | `client-state` |
| start | The sequence of steps that makes the containers and starts the agent. | `lifecycle` |
| start limit | The maximum number of attempts in a project until the person renews the limit. | `supervision`, `orchestrator-guide` |
| stash | Changes that git keeps apart from the branches. | `snapshot` |
| state connection | The connection that carries state from the server to a window. | `client-state` |
| status page | The file `docs/STATUS.md`. | `testing` |
| stop | The sequence that stops the containers. The volumes stay. | `lifecycle` |
| store | The database in which the controller keeps its records. | `components`, `delivery`, `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision` |
| stored state | The state of a workspace in the store. Table 1 of `target/lifecycle.md` gives the values. | `engine-results`, `lifecycle`, `snapshot` |
| subnet | An address range on a network. | `egress` |
| subordinate identifier | A user or group number for use in a user namespace. | `nested-engine` |
| success | The result when the engine did the command and the controller read the full answer. | `engine-results` |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. | `isolation`, `nested-engine`, `transport`, `components`, `delivery`, `logins`, `testing`, `lifecycle`, `store`, `snapshot` |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. | `lifecycle` |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. | `lifecycle`, `store` |
| task | A unit of work for an agent. | `components`, `delivery`, `lifecycle`, `snapshot`, `supervision`, `orchestrator-guide`, `client-state` |
| task head | The last commit on the branch of a task. | `supervision` |
| task prompt | The first text that an agent gets. It gives the task. | `components`, `delivery`, `lifecycle` |
| task queue | The tasks that wait for a start. | `supervision` |
| terminal connection | The connection that carries data between the terminal view and the server. | `client-state` |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. | `client-state` |
| terminal view | The part of the window that shows a terminal and accepts input for it. | `client-state` |
| test engine | An engine for tests that gives a set answer to each engine command. | `engine-results`, `lifecycle` |
| test target | One item in `MINDHEAD_E2E_HOSTS`, which names an engine on this machine or on a remote host. | `testing` |
| `tmpfs` mount | A mount that keeps temporary files in memory. | `isolation`, `logins` |
| transaction | A group of writes that the database saves fully or not at all. | `store` |
| transcript | The file that records what the screen reader said. | `testing` |
| transport | The part of the controller that makes the command line for a host. | `transport` |
| trial | One execution of a scenario by a real model in a new conversation. | `orchestrator-guide` |
| tunnel | A connection through the proxy that carries data in both directions. | `egress` |
| turn | The work of an agent in response to one input. | `delivery`, `supervision` |
| undo point | The checkpoint that the supervisor makes immediately before a restore. | `snapshot` |
| unexplained stop | The end of a turn when the agent waits neither for input nor for a command result. | `supervision` |
| unit suite | The tests in `tests/unit`. | `testing` |
| unit test | A test of a component with controlled replacements for its external dependencies. | `client-state` |
| unreadable file | A file or a folder that the supervisor cannot read. | `snapshot` |
| update | A message with the changes between two revisions. | `client-state` |
| usage limit | A limit of a service that makes the service refuse more requests. | `supervision`, `orchestrator-guide` |
| volume | A file system that the engine manages and keeps when a container stops. | `isolation`, `nested-engine`, `testing`, `engine-results`, `lifecycle`, `snapshot` |
| wildcard | The characters `*.` at the start of a rule, which select subdomains. | `egress` |
| window | The Mindhead user interface in a browser tab. | `components`, `chat`, `preview`, `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision`, `client-state` |
| word | A group of characters without white space. The count includes code. | `orchestrator-guide` |
| working tree | The files of the repository on the disk, without the data of git. | `snapshot` |
| workspace | The containers, the volumes and the network of one agent. | `isolation`, `nested-engine`, `egress`, `transport`, `components`, `delivery`, `logins`, `testing`, `preview`, `engine-results`, `lifecycle`, `store`, `snapshot`, `supervision`, `orchestrator-guide`, `client-state` |
| workspace server | A program in a workspace that answers HTTP requests on a port. | `preview` |
| write | One operation that saves or deletes one record in the store. | `store` |
| write block limit | The maximum time for which one write can stop all other work of the controller. | `store` |
| write time limit | The maximum time between the start of a write and its result. | `store` |

## Names that are not permitted

The first drafts of the specifications used different names for the same thing, or one name for two things.
Use the name in the first column.

| Use | Do not use |
| --- | --- |
| activity event | event, for an item in the chat |
| CLI | command line |
| client | interface |
| engine | host engine, container engine |
| event page | page, for an answer to `activity.list` |
| file draft | draft, for text of a file in the window |
| full state | snapshot, for the state that the server sends |
| host check | check of the host |
| main container | workspace container |
| message queue | queue, for messages |
| page frame | frame, for HTML |
| person | user |
| preview proxy | proxy, port proxy, for the preview |
| previous text | prior text |
| room | sign-in container |
| task prompt | task, initial task, for the text |
| task queue | queue, for tasks |
| test target | target, for tests |
| workspace server | server, for a program in a workspace |

## Names with a limited meaning

- "Engine" is the engine of a host. For the Podman service in a workspace, always write "nested engine".
  In `as-built/nested-engine.md`, write "the engine of the host", because that file has the two engines.
- "Server" is the HTTP server of the controller. For a program that an agent starts, write "workspace server".
- "Snapshot" is a copy of work in a repository. For the state in the window, write "full state".
- "Refuse" is the verb for a component that does not accept something. Do not write "reject".

## Decisions about words

The writers did not know if STE permits these words. No licensed STE dictionary was available for these decisions.
Use each word only as this table tells.

| Word | Decision | Use |
| --- | --- | --- |
| adopt | Technical verb | To make a record in the store for a workspace that the controller finds on a host. The noun is "adoption". |
| archive | Technical verb | To set the archived mark of a workspace. |
| interrupt | Technical verb | To end an operation before it is complete. The noun is "interruption". |
| prevent | Approved word | To make sure that something does not occur. |
| exist | Replaced | Write "there is", "is in" or "is absent". |
| suppress | Replaced | Write "must not send" or "must not show". |
| await | Replaced | Write "wait for". |
