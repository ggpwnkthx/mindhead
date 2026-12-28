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
| absent | The answer of the engine that there is no such object. This answer is a success of a read. | Engine results, Lifecycle, Installation |
| acceptance | The decision to mark a task as `done`. | Supervision, Orchestrator guide, Agent command, Link messages, Navigation, Review |
| access token | A value that gives access to an account. | Logins, Usage |
| accessibility target | The version and the level of WCAG that the window must obey. | Accessibility |
| accessible name | The text that a screen reader speaks for a control. | Chat, Accessibility |
| active workspace | A workspace that is not archived and has a main container that runs. | Components |
| activity event | One item of the record of an agent, with an identifier and a time. | Chat, Server interface, Data model, Search |
| additional identity | A second identity that a serial device shows when a different program runs on it. | Devices, Command line, Server interface |
| adopted workspace | A workspace whose record comes from an adoption, before a takeover. | Lifecycle |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. | Engine results, Lifecycle, Components, Store, Installation, Hosts |
| adversary | A person or a program that tries to get, change or destroy an asset. | Threat model |
| aged store | A store with the records of long use. Table 1 of Performance gives its contents. | Performance |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat, Preview, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Review, Search, Demo mode, Accessibility, Performance, Diagnostics |
| agent command | The `mindhead` command in a workspace. | Components, Supervision, Product definition, Threat model, Images, Agent status, Skills, Agent command, Link messages, Data model |
| agent request | A request that an agent sends to the controller through the supervisor. | Components, Store, Threat model, Agent command, Link messages, Navigation, Diagnostics |
| agent run | One process of a harness that works as the agent, from its start to its end. | Lifecycle, Threat model, Harnesses, Agent status, Usage, Agent command, Data model |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. | Components, Delivery, Client state, Chat, Agent status, Server interface, Link messages, Data model, Navigation |
| agent status | The agent state together with its status source, its age, its run identifier and its detail text. | Delivery, Harnesses, Agent status, Usage |
| agent terminal | The terminal in which the supervisor runs the agent. | Lifecycle, Prompts, Command line, Server interface, Search, Performance |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. | Lifecycle, Snapshot, Data model |
| Agents page | The page with a table of agents. | Client state, Navigation |
| allowlist | A set of rules for destination names and ports. | Network access, Command line |
| anchor | The activity event and the distance that the chat keeps at the same place in the view. | Chat |
| announcement | A text that the window puts into a live region. | Accessibility |
| API | Application programming interface. It is the set of operations that a program gives to other programs. | Components, Logins, Server interface |
| API version | A number that identifies one contract between the server and a client. | Server interface |
| AppArmor and SELinux | Two access control systems of Linux. | Nested engine, Hosts |
| approval | The decision of a person that agents of one project can get one content revision of a public skill. | Skills |
| approved version | A harness version that passed the harness tests. | Harnesses |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. | Lifecycle, Command line, Server interface, Data model, Navigation, Review |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. | Components, Orchestrator guide, Tests, Product definition, Threat model, Harnesses, Skills, Agent command, Link messages, Data model |
| assessment container | A temporary container for the assessment of a skill. | Containers, Components, Tests, Skills, Data model |
| assessment result | The result of an assessment: `nothing found`, `found` or `unclear`. | Skills, Server interface |
| asset | A thing of value that Mindhead must protect. | Threat model |
| attempt | One start of an agent for a task, also if the start fails. | Lifecycle, Supervision, Orchestrator guide, Usage, Command line, Agent command, Link messages, Data model |
| audit | The set of checks that the controller does on the containers of a workspace. | Containers, Nested engine, Network access, Transport, Lifecycle, Snapshot, Logins, Threat model, Hosts, Harnesses, Skills, Command line, Link messages, Performance, Diagnostics |
| automatic checkpoint | A checkpoint that the supervisor makes before or after a turn, without a command from a person. | Snapshot, Review |
| automatic contact | A connection from the controller to an external service that no command of a person started. | Product definition |
| automatic run | A set of checks that a build service starts without a person. | Tests, Product definition, Installation, Performance |
| background task | Work that the controller starts without a request, for example a host check or a renewal. | Diagnostics |
| backup description | The part of a backup file with the product version, the schema version, the time, the machine identifier and a checksum of each other part. | Installation |
| backup file | One file that contains the data that a person needs to make the controller again. | Installation, Command line, Server interface, Data model |
| backup recovery | The operation that puts the contents of a backup file into the Mindhead directories. | Installation, Command line |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. | Store, Prompts, Command line, Server interface, Data model, Diagnostics |
| base | The commit from which the window counts the changes of a workspace. | Command line, Review |
| base commit | The commit from which the branch of a workspace starts. | Components, Git flow, Projects, Data model |
| base image | The image that contains the tools that each workspace needs. | Tests, Images |
| base version | The version of a file from which the person made a file draft. | Client state |
| bind mount | A mount that gives a container access to a path on the host. | Containers |
| block time | A time during which the controller does one step and can do no other work. | Performance |
| board | The list of open tasks and their status. | Supervision, Orchestrator guide, Product definition, Agent status, Usage, Agent command |
| board view | The page that shows the tasks and agents of a project as cards in columns. | Navigation, Accessibility |
| board with its own USB | A serial device whose own program controls its USB connection. | Devices |
| bounding set | The set that limits the capabilities that a program can get when it starts. | Containers, Nested engine |
| bridge | The part of the window that sends messages to the script and receives them. | Preview, Threat model |
| bridge network | A network that connects containers on one host. | Network access |
| bridge request | A message of the window that needs an answer from the script, for example `pick` or `capture`. | Preview |
| browser test | A test that uses a real browser. | Tests, Product definition, Demo mode, Accessibility |
| build certificate | A certificate with a life of minutes that names the build service and the repository of the project. | Installation |
| build context | The archive of files from which an engine makes an image. | Transport |
| build input | One item that has an effect on the contents of an image, for example a version or a certificate. | Images |
| build service | The service that makes the program files of a release from a revision, without a person. | Installation |
| built-in definition | A harness definition that comes with Mindhead. | Harnesses |
| busy connection | A forwarded connection with more than 16 KiB of unconfirmed data. | Transport, Ports |
| candidate | The exact revision that the orchestrator selects for acceptance after a merge. | Supervision, Orchestrator guide, Agent command |
| capability | A Linux permission for a privileged operation. | Containers, Nested engine, Tests, Harnesses |
| catch up | To read event pages one after the other until no more changes come. | Chat |
| cause | The reason for a failure or for a not-known result. Table 1 of Engine results gives the causes for engine commands. | Engine results, Diagnostics |
| certificate file | A file in the PEM format with more certificate authorities that the product trusts. | Images, Projects |
| change | All the writes and deletes that belong to one operation. | Store, Performance |
| change list | The text of a release that tells what changed after the release before it. | Installation |
| channel | The number in a frame that identifies a terminal or a forwarded connection. | Transport, Link messages |
| check interval | The time between two host checks of one host. | Engine results, Performance, Diagnostics |
| check result | The result of one check of an examination: `ok`, `fail` or `not known`. | Server interface, Data model, Diagnostics |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. | Snapshot, Chat, Tests, Command line, Server interface, Link messages, Data model, Navigation, Review, Search |
| checksum file | The file of a release that contains the SHA-256 checksum of each program file. | Installation |
| CLI | The `mindhead` command on the machine of the person. | Components, Store, Delivery, Tests, Product definition, Threat model, Installation, Command line, Server interface, Demo mode, Accessibility, Performance, Diagnostics |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. | Network access, Engine results, Lifecycle, Snapshot, Components, Store, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Prompts, Server interface, Data model, Navigation, Demo mode, Accessibility, Performance, Diagnostics |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. | Containers, Nested engine, Lifecycle, Snapshot, Threat model, Git flow, Data model, Review |
| collected command | A command to a host for which the controller waits and keeps the output. | Transport |
| comparison | The page that shows two to four agents of one project adjacent to each other. | Review |
| complete snapshot | A snapshot without omitted items. | Snapshot |
| configuration directory | The directory in which the controller keeps the settings, the logins and the keys of the person. | Logins, Installation |
| confirmation request | An operation that waits in the Inbox until a person confirms or refuses its effect. | Command line, Server interface, Data model, Navigation |
| conflict | A change to the base version of a file that does not match the file draft. A deletion is also a change. | Client state, Demo mode |
| `CONNECT` | The HTTP method that requests a tunnel. | Network access |
| connection limit | The maximum number of open forwarded connections of one workspace. It is 256. | Ports |
| content revision | The SHA-256 hash of the paths, the contents and the executable marks of all files of a skill. | Skills, Server interface, Data model |
| continuity | The condition in which the window follows the state in revision order without a gap. | Client state |
| contradiction limit | The time for which terminal activity can disagree with a structured source. It is 10 seconds. | Agent status |
| control character | A character that can change how a terminal or display shows text. | Components, Delivery, Chat, Threat model, Ports, Devices, Projects, Command line, Agent command, Data model, Review, Diagnostics |
| control line | One of the two lines `DTR` and `RTS` of a serial line. Many boards use them for a reset. | Devices |
| control socket | The local socket of `ssh` that lets many commands use one connection. | Transport, Installation, Hosts, Data model |
| controlled workspace | A workspace whose owner is this controller. | Lifecycle |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat, Preview, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Review, Search, Demo mode, Performance, Diagnostics |
| controller identifier | The value that identifies one controller and its store. | Components, Store, Installation, Data model |
| controller identity file | A private file outside the store with the controller identifier, the machine and the state directory of the controller. | Store |
| controller version | The newest schema version that a controller can use. | Store |
| conversation | The history that a harness keeps and can continue after a new start. | Lifecycle, Supervision, Orchestrator guide, Chat, Tests, Product definition, Threat model, Harnesses, Agent status, Skills, Data model, Navigation, Search, Demo mode, Accessibility |
| converted ChatGPT login | A ChatGPT login in the file format of OpenCode, Pi or Crush. | Logins |
| coverage | The value `full` if the record of the harness is in the event page, or `messages` if it is not. | Chat, Search |
| credential | Data that gives a program access to a service. | Logins, Threat model, Installation, Git flow, Harnesses, Agent status, Skills, Server interface, Data model, Demo mode, Diagnostics |
| credential revision | A value that identifies a version of a login copy. | Logins, Link messages, Data model |
| CSS pixel | The unit of length of the browser. Its size on the screen changes with the zoom. | Navigation, Accessibility |
| current image | An image with the name that the present build inputs give. | Images, Projects, Command line |
| current version | The approved version that a new agent gets. | Harnesses, Command line, Data model |
| cursor | The value that tells the server which changes the window has. | Chat, Server interface, Link messages |
| custom definition | A harness definition that a person writes. | Harnesses |
| custom image | An image that a project selects in the place of the base image of Mindhead. | Images, Projects |
| data directory | The directory in which the controller keeps the mirrors. | Snapshot, Installation, Projects |
| deep examination | A host examination that also starts temporary containers and a nested container. | Product definition, Hosts, Server interface, Diagnostics |
| delivered copy | The files of a skill that the supervisor wrote into a workspace. | Skills |
| delivery identifier | The value that identifies one delivery to the supervisor. | Delivery, Server interface, Link messages, Data model, Review |
| delivery record | The list of delivery identifiers, their times and their submission states in the workspace. | Delivery, Data model |
| demo mode | The mode that uses sample data for the product. | Components, Client state, Tests, Command line, Server interface, Demo mode, Accessibility |
| dependency | A task that must be `done` before a different task can start. | Supervision, Orchestrator guide, Command line, Agent command, Data model, Navigation |
| destination | A host name or an address, together with a port. | Containers, Nested engine, Network access, Product definition, Threat model, Harnesses, Skills, Diagnostics |
| device permission | The decision of a person that a workspace or a project can use a serial device. | Ports, Devices, Command line, Server interface, Link messages, Data model |
| device port | The port on the loopback address of a workspace that leads to a serial device. | Ports, Devices, Link messages, Data model |
| device session | One connection of a program in a workspace to a serial device. | Devices |
| dialog | A part that opens in front of the page and holds the focus until it closes. | Accessibility |
| diff | The list of lines that are different between two versions of the files. | Review, Accessibility |
| digest | A value that identifies the exact contents of an image. | Tests, Images |
| display budget | The maximum time that the window can use to display terminal output in one display frame. | Client state |
| DNS | The Domain Name System, which maps host names to addresses. | Network access |
| DNS rebinding | A change in the address for a name between a security check and a connection. | Network access |
| documented interface | An interface that the provider describes for other programs in its public documents. | Usage |
| draft | Text that a person typed in the terminal but did not submit. | Delivery, Harnesses |
| element | One item of a harness definition, for example the program or the install source. Table 1 of Harnesses gives the elements. | Harnesses |
| eligible host | A host that is online and permits logins. | Logins |
| encrypted route | A connection with encryption, from a program of the person, between a client on a different machine and the server. | Product definition, Threat model |
| end | The bottom of the conversation in the chat, with a tolerance of 48 pixels. | Chat |
| end time | The time at which a usage limit ends. | Agent status, Usage |
| end-to-end suite | The set of tests that use the whole product on a real engine. | Tests, Product definition, Installation, Diagnostics |
| engine | Podman or Docker on a host. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Logins, Supervision, Client state, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Command line, Data model, Demo mode, Performance, Diagnostics |
| engine command | One call of the engine program on a host. | Transport, Engine results, Lifecycle, Snapshot, Components, Store, Client state, Installation, Hosts, Images, Git flow, Prompts, Performance, Diagnostics |
| engine container | The container of a workspace that runs the nested engine. | Containers, Nested engine, Lifecycle, Hosts, Data model, Performance |
| engine image | The image from which the controller makes an engine container. | Nested engine, Hosts, Images |
| engine service | The process on the host that does the work for the engine program. Docker has one. | Engine results |
| entry | One item of the Inbox, with its cause and its actions. | Command line, Navigation |
| error code | A short fixed name for one type of error, for example `host-no-answer`. | Server interface, Diagnostics |
| error message | The text that tells a person about an operation that failed. | Client state, Threat model, Accessibility, Diagnostics |
| evaluation team | The people who compare the guide with the evaluation plan. | Orchestrator guide |
| event | A JSON message on the link that needs no response. | Transport, Link messages |
| event interface | The part of a harness that starts a command or sends a message when something occurs in the harness. | Harnesses, Agent status |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. | Chat, Server interface, Link messages, Search |
| examination time limit | The maximum time of a workspace examination. | Diagnostics |
| executable mark | The data that tells that a program can start a file directly. | Skills, Link messages, Data model |
| explanation | The text that tells a person why a start failed. | Lifecycle, Product definition, Diagnostics |
| external address | An address of a submodule or of a Git LFS server that the files of a repository name. | Git flow |
| external part | A program, a file or an image of a different maker that a release contains or that an image build downloads. | Product definition, Installation |
| external system | A machine, a program or a service that is not a part of Mindhead and that Mindhead works with. | Product definition, Server interface |
| fact | One value in the model catalog, for example a price or a context size. | Harnesses |
| failed snapshot | An operation that did not give a snapshot. | Snapshot, Supervision, Command line, Agent command, Link messages |
| failure | The result when the answer shows that the operation did not occur. | Engine results, Hosts, Images, Git flow, Devices, Projects |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. | Product definition, Threat model, Command line, Server interface, Data model, Diagnostics |
| field | A place in a template that has the form `{{name}}` and gets a value before an agent gets the text. | Prompts |
| file draft | The unsaved text for a file in the window. | Client state, Review |
| filter | A program that git starts to change the contents of a file during a checkout or an addition. | Snapshot, Git flow |
| finding | One statement of an assessment about possible damage, with a file and a quote. | Skills |
| finished list | The second list of the Inbox. It has the results that no person examined and that need no action. | Navigation |
| first complete case | The one set of items for which the product is complete, with tests, before a second set comes. | Product definition, Threat model, Installation, Navigation, Review, Search |
| focus | The position in the window that gets the next key. | Accessibility |
| forward | The local port that leads to a port of a workspace. | Preview, Threat model, Ports, Command line, Data model |
| forwarded connection | One TCP connection that goes through the link. | Transport, Preview, Ports, Devices, Link messages, Performance |
| frame | One unit of data on the link. | Transport, Link messages |
| full state | A complete copy of the state that the server sends to a window. | Components, Client state, Server interface, Demo mode, Performance |
| gap mark | A visible message that identifies an omission in the terminal output. | Client state |
| gate | The container of a workspace that runs the proxy and controls network access. | Containers, Network access, Lifecycle, Tests, Product definition, Threat model, Images, Usage, Skills, Data model, Performance, Diagnostics |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. | Engine results, Product definition, Threat model, Git flow, Projects, Command line, Server interface, Data model |
| Git LFS | An extension of git that keeps the data of large files on a separate server. | Git flow |
| Git LFS data | The contents of the files that Git LFS keeps outside the normal objects. | Transport, Git flow, Link messages |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. | Containers, Snapshot, Git flow, Projects, Command line, Server interface, Agent command, Data model |
| git transfer | A command that moves commits, Git LFS data or submodules between the machine of the controller and a workspace through `exec -i`. | Transport |
| global setting | One value that applies to the full installation and not to one project. | Images, Projects, Command line, Server interface, Data model |
| global settings file | The file `~/.config/mindhead/config.json` on the machine of the person. | Projects, Data model |
| goal | The result that the person wants for a project. | Supervision, Orchestrator guide, Product definition, Command line, Data model, Navigation, Search |
| guide | The instructions that the orchestrator reads before work starts. | Orchestrator guide, Product definition, Agent command |
| handover | The copy of the commits of one workspace into a different workspace of the same project. | Snapshot, Git flow |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. | Containers, Nested engine, Network access, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat, Tests, Product definition, Threat model, Installation, Images, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Data model, Navigation, Search, Demo mode, Accessibility, Performance |
| harness definition | The data that tells Mindhead how to install, start and use one harness. | Projects, Harnesses, Agent status, Skills, Data model |
| harness image | The base image together with one version of one harness. | Images |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. | Delivery, Product definition, Threat model, Agent status, Command line, Agent command, Navigation |
| harness tests | The tests that a harness version must pass before an agent gets it. Table 2 of Harnesses gives them. | Threat model, Harnesses, Agent status, Command line, Server interface |
| held task | A task that waits in the task queue because its provider has the status `limited`. | Usage |
| helper | A second agent that a harness starts in the same container for a part of its work. | Chat |
| helper image | The image for the gate and for temporary Mindhead containers. It contains no harness. | Hosts, Images |
| hit | The message that a search result or an address names. | Chat, Server interface, Search, Accessibility |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. | Containers, Nested engine, Lifecycle, Snapshot, Delivery, Chat, Threat model, Harnesses, Agent status, Skills, Data model, Search, Diagnostics |
| hook | A program that git starts at some of its operations. | Snapshot, Git flow |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Logins, Supervision, Orchestrator guide, Client state, Preview, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Harnesses, Usage, Skills, Command line, Server interface, Agent command, Data model, Navigation, Review, Search, Demo mode, Performance, Diagnostics |
| host capacity | The number of hosts of one controller for which the limits apply. | Performance |
| host check | One examination of a host by the controller. The controller does it again and again. | Engine results, Lifecycle, Client state, Hosts, Data model, Performance, Diagnostics |
| host examination | The set of checks that the controller does on a host. It uses no earlier answer. | Hosts, Server interface, Data model, Diagnostics |
| host fact | One value that a host examination reads, for example the engine version. | Hosts, Server interface, Data model |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. | Transport, Logins, Product definition, Hosts, Server interface |
| host mark | A volume on a host with a random value in a label. The value identifies the engine of that host. | Hosts |
| host-loss confirmation | The loss confirmation with which a person tells that a host does not come back. | Engine results, Hosts |
| hostile text | Text from outside that tries to make a model or a person do what its writer wants. | Threat model |
| HTTP | The Hypertext Transfer Protocol. | Network access, Components, Store, Harnesses, Usage, Server interface |
| hunk | A group of changed lines in a diff that are near each other, with some lines around them that did not change. | Server interface, Review |
| idle | The agent state between turns when the harness is ready for a message. | Delivery, Harnesses, Agent status, Prompts |
| idle limit | The maximum time during which a command can give no output. | Transport, Engine results |
| idle load | The processor time that Mindhead uses when no agent works and no person gives a command. | Performance |
| ignored file | A file that git does not track because of an ignore rule. | Snapshot, Server interface, Review |
| image | The initial files for a container. | Nested engine, Transport, Engine results, Lifecycle, Tests, Product definition, Threat model, Installation, Hosts, Images, Projects, Harnesses, Skills, Performance, Diagnostics |
| image builder | The part of the controller that makes images through the engine of a host. | Nested engine, Images |
| Inbox | The part of the window with the needs list and the finished list. | Chat, Product definition, Command line, Server interface, Navigation, Accessibility |
| incomplete snapshot | A snapshot with one omitted item or more. | Snapshot, Supervision, Agent command, Link messages |
| index | The git data that contains the staged files. | Snapshot, Command line, Review |
| input authorization | The permission of a person for input at a harness prompt. | Delivery, Threat model, Agent status, Command line, Server interface, Agent command |
| internal network | A network without a direct route to the internet. | Network access, Threat model |
| IPv4 and IPv6 | Versions 4 and 6 of the Internet Protocol. | Network access |
| item | In this specification: a harness, an engine, a platform, a browser or a git host that has a support level. | Product definition |
| JSON | JavaScript Object Notation, a text format for data. | Command line, Server interface, Agent command, Link messages |
| kept text | The text that the controller keeps in its store for the search. | Server interface, Data model, Search |
| key | A secret value that gives a program access to a service. | Logins, Product definition, Threat model, Installation, Hosts, Git flow, Projects, Usage |
| known field | A field for which Mindhead has the value: `project`, `branch`, `workspace` or `base`. | Prompts |
| label | A name and a value that the engine keeps on a container. | Network access, Engine results, Lifecycle, Components, Store, Threat model, Installation, Hosts, Images, Projects, Data model |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. | Lifecycle, Components, Threat model, Projects |
| large file | A file that is larger than the large-file limit. | Snapshot |
| large-file limit | The maximum size of a file that the supervisor must save. It is 1 GB, which is 1000000000 bytes. | Snapshot |
| last good image | The newest image of a harness on a host that was complete and that started a workspace. | Images, Data model |
| level | The importance of a log entry: `error`, `warn`, `info` or `debug`. | Diagnostics |
| level tests | The tests that an item must pass before it gets the support level `supported`. Table 6 of Product definition gives them. | Product definition |
| library | The set of skills that a person keeps in Mindhead. | Skills |
| license | The conditions of a maker for the use, the copies and the changes of a program. | Product definition, Installation |
| license notice | The part of a release that lists each external part with its license. | Product definition, Installation |
| limit | A value with a unit that a measured value must not exceed. Table 2 of Performance gives the limits. | Performance |
| limit period | The time after which a provider starts its count again, for example 5 hours or one week. | Usage, Data model |
| limit try | One request after a usage limit without a known end time, which shows if the limit continues. | Delivery, Supervision, Usage, Data model |
| link | The data connection between the controller and one supervisor. | Containers, Transport, Engine results, Lifecycle, Components, Store, Logins, Supervision, Preview, Product definition, Threat model, Installation, Hosts, Ports, Devices, Agent status, Prompts, Server interface, Agent command, Link messages, Review, Search, Performance, Diagnostics |
| live region | A part of the page whose new text a screen reader speaks without a command. | Accessibility |
| load value | A value that tells how busy a host is, for example the free memory. | Hosts, Server interface, Data model |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. | Transport, Logins, Installation, Hosts, Ports, Projects, Data model, Performance |
| local port | The port of a forward on the machine of the person. | Preview, Ports, Command line, Server interface, Data model |
| local storage | The browser storage that keeps values for a site after the window closes. | Components, Client state, Product definition, Installation, Data model, Navigation, Demo mode |
| log | The sequence of log entries that one component writes. | Command line, Diagnostics |
| log age limit | The maximum age of a log entry that the controller keeps. | Diagnostics |
| log entry | One record of one event, with the fields of table 1 of Diagnostics. | Diagnostics |
| log size limit | The maximum size of all log files of the controller together. | Diagnostics |
| login | A credential for an account, or a set of credential files for a project. | Network access, Components, Logins, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Projects, Harnesses, Usage, Skills, Prompts, Command line, Link messages, Data model, Navigation, Demo mode, Diagnostics |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. | Logins, Hosts, Projects, Command line, Server interface, Data model |
| long identifier | A text of 32 hexadecimal digits that identifies a message or an operation. | Data model |
| look | One request for the activity events that are new or changed. | Chat |
| loopback address | The address of the local network interface in a network namespace. | Nested engine, Network access, Components, Preview, Tests, Threat model, Git flow, Ports, Server interface, Demo mode |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. | Engine results, Lifecycle, Snapshot, Supervision, Product definition, Threat model, Installation, Hosts, Command line, Server interface, Agent command, Link messages, Data model, Navigation |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. | Lifecycle |
| machine identifier | A value in a backup file that identifies the machine on which the person made the backup. | Installation |
| machine move | A backup on one machine and a backup recovery on a different machine, after which only the new machine controls the workspaces. | Store, Installation, Command line, Server interface, Data model |
| machine-move mark | The record in a store that tells that a different machine controls the workspaces. | Installation |
| main branch | The branch of the origin from which new workspaces start. | Git flow, Projects, Agent command |
| main container | The container of a workspace that runs the supervisor and the agent. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Supervision, Client state, Threat model, Hosts, Git flow, Devices, Projects, Link messages, Data model, Review, Search, Performance, Diagnostics |
| main version | The first number of a version. | Product definition, Installation |
| mapped address | An IPv6 address that represents an IPv4 address. | Network access |
| `maybe` | The mark for a delivery that needs a person to check the terminal before a retry. | Delivery, Navigation, Review |
| measurement record | The result of one performance test, with the conditions of the test. | Performance |
| message queue | The messages of a person that wait for an agent, in sequence. | Store, Delivery, Chat, Prompts, Command line, Server interface, Agent command, Data model, Search |
| method | The name of an operation in a request. | Server interface, Link messages |
| MiB | A mebibyte, or 1048576 bytes. | Containers, Transport, Client state, Preview, Product definition, Harnesses, Skills, Server interface, Link messages, Review, Search, Performance, Diagnostics |
| migration | The conversion of a store from one schema version to a newer one. | Store, Installation, Diagnostics |
| Mindhead container | A container that has the label `mindhead.managed`. | Engine results |
| Mindhead directories | The configuration directory, the state directory and the data directory together. | Installation, Data model |
| Mindhead news | Messages from the controller about tasks and workspaces. | Delivery, Supervision, Orchestrator guide, Harnesses, Data model |
| mirror | The git repository of a project that the controller keeps on its machine. | Transport, Lifecycle, Snapshot, Components, Product definition, Threat model, Installation, Hosts, Git flow, Projects, Command line, Data model, Review |
| missed time | A scheduled time at which the controller did not operate. | Prompts, Data model |
| MIT license | A license that permits use, copies, changes and distribution without payment. Each copy must contain the text of the license. | Product definition, Installation |
| model | The software that selects actions from instructions and observations. | Delivery, Logins, Supervision, Orchestrator guide, Tests, Product definition, Threat model, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Review, Diagnostics |
| model catalog | The list of facts about models, with a source and an age for each fact. | Product definition, Threat model, Harnesses, Usage, Data model |
| model service | A provider that runs models for a harness. | Supervision, Orchestrator guide, Tests, Product definition, Threat model, Projects, Performance |
| mount | A file system at a path in a container. | Containers, Nested engine, Harnesses, Skills |
| move | A restart of an idle agent in a new version of its harness, in the same conversation. | Installation, Harnesses |
| move to a newer image | A restart that makes the containers of a workspace from the current image. | Images |
| namespace | A Linux function that separates a set of kernel resources from other processes. | Containers, Nested engine, Network access, Tests, Product definition, Threat model |
| needs list | The list of items that need action from the person. | Supervision, Agent status, Usage, Prompts, Command line, Navigation, Accessibility |
| nested container | A container that the nested engine creates. | Nested engine, Tests, Threat model, Hosts, Ports, Performance, Diagnostics |
| nested engine | The rootless Podman service of one workspace. | Containers, Nested engine, Network access, Lifecycle, Snapshot, Components, Tests, Product definition, Threat model, Hosts, Images, Ports, Projects, Harnesses, Link messages, Data model, Performance, Diagnostics |
| nested repository | A git repository in a directory of the working tree. A submodule is also a nested repository. | Snapshot, Git flow, Review |
| network fault | The condition of a `running` workspace that has no route to its network. | Network access, Lifecycle, Client state, Data model, Navigation |
| network mode | The project setting that tells which destinations a workspace can connect to: `open`, `public` or `allowlist`. | Threat model |
| newly failed test | A test that failed in this test run and passed in the previous comparable test run. | Review |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. | Transport, Engine results, Lifecycle, Delivery, Supervision, Client state, Installation, Hosts, Images, Git flow, Ports, Devices, Harnesses, Agent status, Usage, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Review, Demo mode, Diagnostics |
| note | A text of a person about one line of a diff, which goes to the agent. | Command line, Review, Search, Accessibility |
| notification | A message of the browser that the operating system shows outside the browser tab. | Navigation |
| object | A container, a volume, a network or an image on a host. | Engine results, Lifecycle, Installation, Diagnostics |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. | Snapshot, Supervision, Hosts, Command line, Server interface, Data model |
| operation identifier | A value that identifies one intended action across retries and connections. | Command line, Server interface, Agent command, Link messages, Data model |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. | Lifecycle, Snapshot, Components, Delivery, Supervision, Orchestrator guide, Product definition, Threat model, Hosts, Git flow, Devices, Projects, Harnesses, Agent status, Usage, Skills, Command line, Agent command, Data model, Navigation, Review, Search, Performance |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. | Snapshot, Components, Product definition, Threat model, Git flow, Projects, Command line, Agent command, Link messages, Review |
| own words | The text that an agent wrote in a conversation, without its tool calls and their results. | Link messages, Data model, Search |
| owner | The one controller that has permission to control a workspace. | Engine results, Lifecycle, Components, Store, Product definition, Threat model, Installation, Images, Command line, Agent command, Data model, Performance, Diagnostics |
| ownership record | The data on the host that contains the controller identifier of the owner. | Store, Threat model, Data model |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. | Network access, Engine results, Tests, Product definition, Images, Projects, Harnesses, Data model, Performance |
| page | The full contents of the window at one page address. | Navigation, Accessibility |
| page address | The text after `#` in the browser address. It names the page, the view and the selected item. | Navigation, Review, Search |
| page frame | An HTML frame in the page that the preview shows. | Preview, Tests, Accessibility |
| passage | The part of a text around a hit that the search shows. | Search |
| passphrase | Secret text that a person types and from which a program makes an encryption key. | Installation |
| pause | The time between the end of a link and the next try to open it. | Transport |
| person | A human who uses Mindhead. | Product definition, Threat model, Installation, Performance, Diagnostics |
| phrase | Some words in quote marks that the search must find together, in the same sequence. | Search |
| pick | The selection of an element of the page by the person. | Preview |
| pinned commit | The commit of a public repository that Mindhead reads until a person requests an update. | Skills, Command line, Server interface, Data model |
| pinned version | The exact harness version that a person selected. It stays until the person changes it. | Harnesses |
| place | Capacity for one agent below the limit of parallel tasks. | Supervision, Usage |
| placeholder | A replacement for a name in a fault report, for example `host-1`. The same name always gets the same placeholder. | Diagnostics |
| plan | An account with a provider that includes an amount of use for a fixed price. | Harnesses, Usage |
| platform | An operating system together with a processor type. | Product definition, Installation |
| preference | The selection of a person that tells orchestrators to use a provider more or less. | Harnesses, Usage |
| preview | The part of the window that shows a port of a workspace. | Transport, Preview, Tests, Product definition, Threat model, Ports, Server interface, Data model, Navigation, Review, Demo mode, Accessibility |
| preview proxy | The HTTP server in front of a forward that adds the script. | Preview, Tests, Demo mode |
| previous text | Text from a delivery that waits for `Enter`. | Delivery |
| problem | A condition that stops an operation until a person or a later event corrects it. | Diagnostics |
| product version | The version number of a release, in the form `MAJOR.MINOR.PATCH`. | Product definition, Installation, Command line, Server interface, Performance, Diagnostics |
| program file | One file that contains all of Mindhead for one platform and that the operating system can start. | Installation |
| project | A repository source and the settings for the workspaces that use it. | Product definition, Threat model, Installation, Command line, Server interface, Agent command, Link messages, Data model, Diagnostics |
| project owner | The person who makes the final decisions about the product and its releases. | Product definition, Tests |
| project port list | The project setting with the workspace ports that open without a command. | Ports, Projects |
| project setting | One value of a project that a person can change. | Product definition, Threat model, Images, Projects, Harnesses, Agent status, Usage, Command line, Server interface, Data model |
| protocol version | The number that identifies the rules of the frame protocol. | Transport, Installation, Link messages, Diagnostics |
| provider | A service with an account or a key that a harness can use. | Logins, Product definition, Threat model, Installation, Harnesses, Agent status, Usage, Skills, Command line, Data model, Demo mode |
| provider status | The condition of one provider: `limited`, `near`, `ok` or `unknown`. Table 2 of Usage gives the definitions. | Usage, Server interface, Data model |
| proxy | The service in the gate that examines requests and connects to destinations. | Containers, Network access, Lifecycle, Threat model, Diagnostics |
| proxy variables | The variables `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy`. They give the gate address and port to programs. | Network access, Projects |
| public address | An address that passes the address checks in EGR-27 to EGR-32 of Network access. | Network access, Threat model |
| public catalog | A list of models on the internet that Mindhead reads, for example the list at `https://models.dev/api.json`. | Harnesses, Data model |
| public repository | A git repository on the internet from which a person selected skills. | Git flow, Skills, Server interface, Data model |
| public signature record | A public record to which a person can only add, and that lists each signature of a release. | Installation |
| public skill | A skill in a public repository. | Orchestrator guide, Tests, Threat model, Projects, Skills, Command line, Server interface, Agent command, Data model, Navigation |
| public-skill setting | The setting of a project for public skills: `off` or `ask`. | Threat model, Projects, Skills, Server interface |
| publication | The push of commits from the mirror to a branch of the origin. | Product definition, Threat model, Git flow, Projects |
| publication request | The request of an agent to publish one commit to one branch. | Supervision, Orchestrator guide, Git flow, Command line, Server interface, Agent command, Link messages, Data model |
| publication setting | The project setting that tells if an agent can publish: `ask`, `allow` or `deny`. | Store, Tests, Git flow, Projects, Agent command |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. | Product definition, Git flow, Command line, Server interface, Agent command, Data model |
| query | The words and phrases that a person types into the search. | Search |
| queue entry | One message in a message queue, with its position and delivery data. | Delivery, Command line, Server interface, Data model |
| read | An engine command that changes nothing on the host, for example `inspect`, `ps`, `logs` or `stats`. | Engine results |
| read request | A request to the server that changes no record. | Performance |
| real installation | The controller, the store, the workspaces and the logins with which a person works. | Demo mode |
| real-model test | A test in which a harness does complete turns with a real model of a model service. | Product definition, Tests |
| reconciliation | The comparison of the stored states with the list of containers of a host. | Engine results, Lifecycle |
| record | One item in the store, with a kind and an identifier. | Engine results, Lifecycle, Snapshot, Components, Store, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Harnesses, Prompts, Server interface, Agent command, Link messages, Data model, Performance |
| record of a harness | The files in which a harness writes its conversation. | Chat, Agent status, Search |
| recovery of saved work | The operation that makes a new workspace with the contents of saved work. | Snapshot |
| recovery point | A revision that the server identifies for the window to reach after a loss of continuity. | Client state, Server interface |
| reference host | A host with the approved properties for the performance tests. | Performance |
| reference machine | The machine with the approved properties on which the controller runs for the performance tests. | Performance |
| reference workload | The approved conditions for the performance tests. | Client state, Installation, Demo mode, Performance |
| refresh token | A value that lets a program renew an access token. | Logins |
| refusal | The answer of a provider that it does not process a request because of a usage limit. | Harnesses, Agent status, Usage |
| release | A version of Mindhead that the project publishes for persons. | Tests, Product definition, Installation |
| release check | The automatic contact that reads the newest product version from the release location. | Product definition |
| release location | The address at which the project publishes the releases of Mindhead. | Product definition |
| remote object | An object that the controller cannot read or change directly, for example a host, a container, a workspace, a git host or a provider. | Engine results, Git flow, Command line, Server interface, Agent command, Link messages |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. | Transport, Engine results, Lifecycle, Snapshot, Store, Supervision, Tests, Installation, Hosts, Images, Devices, Projects, Prompts, Navigation, Search, Accessibility, Performance, Diagnostics |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. | Lifecycle, Snapshot, Store, Supervision, Hosts, Command line, Server interface, Data model, Navigation, Performance |
| render | An operation that makes the display content. | Client state |
| report | The message in which an agent gives its result. | Delivery, Supervision, Orchestrator guide, Product definition, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Search |
| repository | The git repository of the workspace, in `/workspace`. | Lifecycle, Snapshot, Components, Tests, Harnesses, Skills, Command line, Link messages, Data model, Navigation, Review, Search |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. | Lifecycle, Hosts, Git flow, Projects, Data model |
| request | A JSON message on the link that needs a response. | Transport, Link messages |
| request identifier | A value that the server gives to each request, and that connects an error message to its log entries. | Command line, Server interface, Data model, Diagnostics |
| request limit | The maximum number of agent requests that the controller accepts from one workspace in one minute. | Threat model |
| reserved permission | A permission that only a person can give. Table 6 of Threat model gives the reserved permissions. | Threat model, Diagnostics |
| residual risk | A threat that the requirements do not fully answer. | Threat model |
| resolver | The service that gets addresses for a host name from the Domain Name System or from local records. | Network access |
| response | A JSON message on the link that gives the answer to one request. | Transport, Link messages |
| response time | The time from the arrival of a request at the server to the last byte of its answer. | Performance |
| restart | A start of a workspace that is in the state `running`. It replaces the containers. | Lifecycle, Harnesses |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. | Snapshot, Chat, Command line, Review, Search |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. | Transport, Engine results, Hosts, Images, Git flow, Ports, Projects, Diagnostics |
| revision | A value that identifies a version of the state. | Components, Client state, Installation, Command line, Server interface, Link messages, Data model, Demo mode |
| role | The type of an element that a screen reader speaks, for example "button" or "table". | Accessibility |
| room | A temporary container for sign-in or renewal. | Containers, Components, Logins, Threat model, Server interface, Data model |
| rootless service | A service that runs without root privileges in its container. | Nested engine |
| row | One item that the chat draws. | Chat, Accessibility |
| run identifier | The value that identifies one agent run. | Agent status, Data model |
| sample controller | The part of demo mode that has the sample data and answers in the place of the controller. | Demo mode |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. | Components, Client state, Tests, Command line, Server interface, Demo mode |
| save version | The base version, or the file version that the person approves for a write. | Client state, Server interface, Link messages, Demo mode |
| saved command | One line for the shell that a person keeps and starts in a workspace. | Product definition, Prompts, Command line, Server interface, Data model |
| saved work | A snapshot that is in the mirror. | Lifecycle, Snapshot, Store, Tests, Installation, Hosts, Git flow, Projects, Command line, Server interface, Data model, Navigation |
| scenario | A goal with a specific initial project state and sequence of events. | Orchestrator guide |
| schedule | A record that tells Mindhead to send a text or to start work at specified times. | Harnesses, Prompts, Command line, Navigation |
| schedule run | The effect of a schedule for one scheduled time, with its result. | Prompts, Server interface, Data model |
| scheduled time | One time at which a schedule must have an effect. | Prompts, Server interface, Data model |
| schema version | The number that identifies the structure of the records in a store. | Store, Installation, Data model, Diagnostics |
| screen reader | A program that speaks the contents of the screen or sends them to a braille display. | Preview, Tests, Navigation, Search, Accessibility |
| screen reader suite | The set of tests that operate the window with a real screen reader. | Tests, Accessibility |
| screen text | The characters that a terminal shows at one time. | Product definition, Agent status, Usage |
| screenshot editor | The part of the window in which a person draws on a picture before it goes to an agent. | Preview |
| script | The Mindhead program that runs in the page that the preview shows. | Preview |
| scripted harness | A harness for tests that runs the command lines in its prompt. | Tests, Product definition, Threat model, Harnesses, Skills, Prompts, Performance |
| search gap | A part of the sources that a search did not examine, with its cause. | Server interface, Search |
| seccomp profile | The file that specifies which system calls the kernel permits. | Containers, Nested engine, Transport, Product definition, Threat model, Diagnostics |
| secret | A value with a name that Mindhead gives to a process as an environment variable and does not show. | Threat model, Hosts, Images, Git flow, Projects, Diagnostics |
| secret range | The workspaces that can get a secret: those of one project, or those of all projects. | Projects, Command line, Server interface, Data model |
| secret value | A credential, a secret, the server token or a sign-in code. | Threat model, Installation, Projects, Command line, Data model, Search, Diagnostics |
| seen mark | The time at which a person last examined an agent in the window. | Components, Server interface, Data model, Navigation |
| Send now | The command that sends a message before the other messages in the message queue. | Delivery, Data model, Navigation |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. | Transport, Product definition, Threat model, Ports, Devices, Projects, Command line, Server interface |
| server | The HTTP server in the controller process. It serves the window and the CLI. | Components, Store, Client state, Chat, Product definition, Threat model, Installation, Command line, Server interface, Navigation, Search, Demo mode, Performance, Diagnostics |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. | Components, Threat model, Installation, Command line, Server interface, Data model |
| server interface | The set of requests, answers and messages between the server and its clients. | Demo mode |
| server token | A secret value that gives a client access to the server. The client sends it with each request. | Components, Client state, Preview, Product definition, Threat model, Command line, Server interface, Agent command, Data model, Navigation, Demo mode, Diagnostics |
| session | The time from the start of demo mode to its end. | Demo mode |
| session number | The number that the controller gives to each link. | Transport |
| session storage | The browser storage that keeps values for one tab until that tab closes. | Components |
| setup command | The command of a project that prepares a new workspace before the agent starts. | Lifecycle, Projects, Prompts, Navigation |
| share | The unconfirmed data that one connection can have: 1 MiB divided by the number of busy connections, but at least 32 KiB. | Transport |
| shell | A terminal of a workspace that runs `bash` for a person, not the agent terminal. | Harnesses, Prompts |
| shortcut | A key or a set of keys that starts a function from each position. | Accessibility |
| shown state | The state that a client shows. It is the stored state or `unreachable`. | Engine results, Lifecycle, Supervision, Client state, Hosts, Server interface, Diagnostics |
| sign | A word, a shape and a color that together show one state. | Client state |
| sign-in code | A temporary value that a client exchanges for the server token. | Components, Client state, Threat model, Server interface, Navigation, Diagnostics |
| signal limit | The maximum time from the start of an agent run to its first signal from the event interface. It is 30 seconds. | Agent status |
| skill | A separate set of instructions and files for a specific operation. | Components, Supervision, Orchestrator guide, Tests, Product definition, Threat model, Harnesses, Skills, Prompts, Command line, Agent command, Link messages, Data model, Navigation |
| slot | The number of one shared `ssh` connection to a host. | Transport |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. | Engine results, Lifecycle, Snapshot, Supervision, Threat model, Installation, Hosts, Git flow, Projects, Command line, Agent command, Link messages |
| snapshot run | A run of the main container only for a snapshot. The controller starts no agent in it. | Lifecycle, Snapshot, Data model |
| socket | A communication endpoint for a service. | Containers, Nested engine, Transport, Components, Agent status |
| sort key | The value that sets the position of a row in the sort order. | Client state |
| source address | The text that tells where the repository of a project is: a git address or a directory. | Git flow, Projects, Server interface, Data model |
| source distribution | The source code of Mindhead, with the list of the packages that it needs. | Installation |
| source map | A file that gives the place in the source code for a place in the built code. | Preview |
| SSH | Secure Shell, a protocol for access to a remote machine. | Command line, Data model |
| SSH host key | The key with which an SSH server shows its identity. | Transport, Hosts |
| SSH target | The text that tells `ssh` which remote machine to use. | Transport, Hosts, Command line, Server interface, Data model, Diagnostics |
| stale mark | A visible message that tells the person that the data can be out of date. | Client state, Navigation, Review |
| stand-in | A simple replacement that a test uses for a real component or service. | Tests, Product definition, Threat model, Installation, Harnesses, Agent status, Usage, Skills, Diagnostics |
| start | The sequence of steps that makes the containers and starts the agent. | Lifecycle, Performance, Diagnostics |
| start limit | The maximum number of attempts in a project until the person renews the limit. | Lifecycle, Supervision, Orchestrator guide, Threat model, Usage, Command line, Server interface, Navigation |
| start time | The time from a start command to an agent terminal that accepts input. | Performance |
| stash | Changes that git keeps apart from the branches. | Snapshot |
| state connection | The connection that carries state from the server to a window. | Client state, Server interface, Navigation, Accessibility, Performance |
| state directory | The directory in which the controller keeps the store, the server contact file and the logs. | Store, Installation, Diagnostics |
| status fixture | A saved copy of the status signals of one harness version in one condition, with the agent state that it must give. | Harnesses, Agent status |
| status page | The document in which the project tells what it tested and what it did not test. | Tests, Product definition, Performance |
| status signal | One message or one observation from a status source. | Harnesses, Agent status |
| status source | An interface or an observation that tells Mindhead something about an agent. | Agent status, Data model |
| status time limit | The maximum time from a status signal to the change that the controller shows. It is 1 second. | Agent status |
| step | One line of the Timeline view. It shows one activity event. | Server interface, Search |
| stop | The sequence that stops the containers. The volumes stay. | Lifecycle |
| store | The database in which the controller keeps its records. | Engine results, Lifecycle, Snapshot, Components, Store, Supervision, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Usage, Command line, Server interface, Agent command, Data model, Navigation, Review, Search, Demo mode, Performance, Diagnostics |
| store copy | The copy of the store that the controller makes before a migration. Refer to STO-14 of Store. | Store, Installation, Command line, Data model |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. | Engine results, Lifecycle, Snapshot, Client state, Hosts, Server interface, Data model, Search, Diagnostics |
| structured source | An event interface or a record of a harness. | Delivery, Harnesses, Agent status, Usage, Prompts |
| submodule | A nested repository that a commit names with an address and a commit identifier. | Transport, Git flow, Link messages |
| subnet | An address range on a network. | Network access |
| subordinate identifier | A user or group number for use in a user namespace. | Nested engine, Hosts, Diagnostics |
| success | The result when the answer shows that the operation occurred, and the controller read the full answer. | Engine results, Hosts, Git flow |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. | Containers, Nested engine, Network access, Transport, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Client state, Chat, Tests, Product definition, Threat model, Installation, Images, Git flow, Ports, Devices, Projects, Harnesses, Agent status, Skills, Prompts, Server interface, Agent command, Link messages, Data model, Navigation, Review, Search, Demo mode, Performance, Diagnostics |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. | Lifecycle, Link messages, Data model |
| supervisor log limit | The maximum size of the log that one supervisor keeps. | Diagnostics |
| support level | The value `supported` or `experimental` that tells if an item passed its level tests. | Product definition |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. | Lifecycle, Components, Store, Client state, Product definition, Threat model, Installation, Command line |
| task | A unit of work for an agent. | Lifecycle, Snapshot, Components, Delivery, Supervision, Orchestrator guide, Client state, Product definition, Threat model, Installation, Git flow, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Review, Search, Demo mode, Performance, Diagnostics |
| task graph | The picture of the tasks of a project with their dependencies. | Navigation, Accessibility |
| task head | The last commit on the branch of a task. | Supervision, Orchestrator guide |
| task prompt | The first text that an agent gets. It gives the task. | Lifecycle, Components, Delivery, Chat, Product definition, Harnesses, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Search, Diagnostics |
| task queue | The tasks that wait for a start. | Supervision, Orchestrator guide, Usage, Skills, Agent command, Navigation, Performance |
| team | Two or more persons who use the same hosts or the same projects. | Product definition |
| template | A text with fields that a person keeps and uses for more than one prompt. | Prompts, Command line |
| terminal | The text interface that gives input to a program and shows its output. | Transport, Lifecycle, Components, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat, Product definition, Threat model, Installation, Hosts, Images, Ports, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Link messages, Navigation, Review, Search, Demo mode, Accessibility, Performance, Diagnostics |
| terminal activity | The output that a harness sends to its terminal when nobody types and nobody changes the size of the terminal. | Agent status, Link messages |
| terminal client | A window or a command that shows a terminal of a workspace through the controller. | Transport |
| terminal connection | The connection that carries data between the terminal view and the server. | Client state, Threat model, Server interface |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. | Components, Client state, Server interface, Link messages, Accessibility |
| terminal view | The part of the window that shows a terminal and accepts input for it. | Client state, Threat model, Server interface, Navigation, Search, Demo mode, Accessibility |
| test command | The command of a project that starts its tests. | Supervision, Projects, Prompts, Server interface, Link messages, Review, Search |
| test engine | An engine for tests that gives a set answer to each engine command. | Engine results, Lifecycle, Product definition, Threat model, Installation, Hosts, Images, Data model, Demo mode, Performance, Diagnostics |
| test exception | The recorded decision of a person that one candidate can be accepted without a passed test result. | Supervision, Orchestrator guide, Agent command, Link messages, Data model |
| test report | The data from which the supervisor reads the result of each test of a test run. | Review |
| test run | One execution of a test command in a workspace, with its result. | Supervision, Tests, Harnesses, Command line, Server interface, Link messages, Data model, Navigation, Review, Search |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. | Transport, Lifecycle, Threat model, Installation, Git flow, Ports, Link messages, Search, Performance, Diagnostics |
| test target | An engine for the end-to-end tests, on the machine of the tests or on a remote host. | Tests, Product definition |
| text copy | The lines of the terminal screen as usual text, which a screen reader can read. | Accessibility |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. | Client state, Chat, Preview, Threat model, Devices, Command line, Server interface, Agent command, Link messages, Data model, Diagnostics |
| threat | One method by which one adversary can cause damage to one asset. | Threat model |
| time limit | The maximum time between the start and the end of a command or a request. | Transport, Engine results, Images, Link messages |
| `tmpfs` mount | A mount that keeps temporary files in memory. | Containers, Logins, Threat model |
| tool call | One use of a tool by an agent, with its input and its result. | Chat |
| tracked file | A file that is in the index. | Snapshot |
| transaction | A group of writes that the database saves fully or not at all. | Store |
| transcript | The file that records what the screen reader said. | Tests, Accessibility |
| trial | One execution of a scenario by a real model in a new conversation. | Orchestrator guide |
| trust boundary | A line between two parts of the system that have different rights. Data that goes across it needs a check. | Threat model |
| tunnel | A connection through the proxy that carries data in both directions. | Network access |
| turn | The work of an agent in response to one input. | Snapshot, Delivery, Supervision, Orchestrator guide, Chat, Product definition, Installation, Harnesses, Agent status, Usage, Skills, Prompts, Agent command, Link messages, Data model, Navigation, Review, Search, Accessibility |
| unanswered request | A request that gets no response before its time limit or before the link closes. | Transport |
| unconfirmed data | The data of a forwarded connection that one end sent and the other end did not confirm. | Transport, Ports |
| undo point | The checkpoint that the supervisor makes immediately before a restore or the undo of a change. | Snapshot, Command line, Server interface, Link messages, Data model, Review |
| unexplained stop | The end of a turn when the agent waits neither for input nor for a command result. | Supervision, Agent status |
| uninstallation | The operation that deletes Mindhead, its directories and its objects on hosts. | Installation, Command line |
| unit suite | The set of tests that need no engine. | Tests, Product definition |
| unit test | A test of a component with controlled replacements for its external dependencies. | Client state |
| Unix socket | A socket that processes on the same system can open by path. | Components, Agent status, Agent command |
| unknown limit | The time after which Mindhead tells somebody about the state `unknown`. It is 5 minutes. | Agent status |
| unreadable file | A file or a directory that the supervisor cannot read. | Snapshot, Installation |
| unsupported operation | An operation of the server interface that demo mode cannot do. | Demo mode |
| untracked file | A file in the working tree that is not in the index. | Snapshot, Review |
| update | A message with the changes between two revisions. | Components, Client state, Server interface, Demo mode, Performance |
| upgrade | The change from one release of Mindhead to a newer release on one machine. | Installation |
| usage figure | One value that tells how much of a plan or of a balance is used or available. | Usage, Command line, Server interface, Data model |
| usage limit | A limit of a service that makes the service refuse more requests. | Delivery, Supervision, Orchestrator guide, Product definition, Agent status, Usage, Navigation, Performance |
| use case | A result that a user gets from the product, with a short example. | Product definition, Threat model, Installation, Command line |
| view | A part of the page of an agent or a project that a person selects, for example the chat. | Navigation, Search, Accessibility |
| view preference | A choice of a person about the display, for example the width of a panel. | Components, Installation |
| viewed mark | The mark of a person that they examined the changes of one file. | Review |
| volume | A file system that the engine manages and keeps when a container stops. | Containers, Nested engine, Transport, Engine results, Lifecycle, Snapshot, Delivery, Chat, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Projects, Command line, Link messages, Data model, Navigation, Review, Search, Performance, Diagnostics |
| wait limit | The maximum time that a collected command can wait before it starts. | Transport, Engine results |
| WCAG | Web Content Accessibility Guidelines. It is a standard with testable criteria. | Accessibility |
| weak source | Terminal activity or screen text, when Mindhead uses it to learn the state of an agent. | Agent status |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. | Preview, Threat model, Server interface, Demo mode |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. | Components, Client state, Preview, Product definition, Threat model, Server interface |
| wildcard | The characters `*.` at the start of a rule, which select subdomains. | Network access |
| window | The Mindhead user interface in a browser tab. | Engine results, Lifecycle, Snapshot, Components, Store, Supervision, Client state, Chat, Preview, Tests, Product definition, Threat model, Installation, Hosts, Git flow, Ports, Devices, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Navigation, Review, Search, Demo mode, Accessibility, Performance, Diagnostics |
| word | A group of characters without white space. The count includes code. | Orchestrator guide |
| working | The agent state during a turn when the agent does its work. | Delivery, Agent status, Prompts |
| working tree | The files of the repository on the disk, without the data of git. | Snapshot, Git flow, Skills, Command line, Review |
| workspace | The containers, the volumes and the network of one agent. | Containers, Nested engine, Network access, Transport, Engine results, Lifecycle, Snapshot, Components, Store, Delivery, Logins, Supervision, Orchestrator guide, Client state, Chat, Preview, Tests, Product definition, Threat model, Installation, Hosts, Images, Git flow, Ports, Devices, Projects, Harnesses, Agent status, Usage, Skills, Prompts, Command line, Server interface, Agent command, Link messages, Data model, Navigation, Review, Search, Demo mode, Performance, Diagnostics |
| workspace capacity | The number of `running` workspaces on one host for which the limits apply. | Performance |
| workspace examination | The set of reads that give the condition of one workspace when a person asks for it. | Command line, Server interface, Diagnostics |
| workspace image | The image from which the controller makes a main container. | Images |
| workspace maximum | The setting of a host that gives the largest permitted number of `running` workspaces. | Performance |
| workspace port | A port on which a program in a workspace listens. | Ports, Devices, Command line, Server interface, Link messages, Data model |
| workspace server | A program in a workspace that answers HTTP requests on a port. | Preview, Product definition, Threat model, Images, Ports |
| workspace status | The data from the supervisor about the agent, terminals, ports and repository. | Components, Link messages |
| write | One operation that saves or deletes one record in the store. | Store, Performance |
| write block limit | The maximum time for which one write can stop all other work of the controller. | Store, Performance |
| write time limit | The maximum time between the start of a write and its result. | Store, Performance |

## Names of states

Write each name of a state in code format.

- The states of a workspace are `creating`, `running`, `stopping`, `stopped`, `error`, `removing` and `unreachable`.
  Table 1 of Lifecycle gives the definitions.
- The states of a host are `online`, `connecting` and `offline`. Section 4 of Engine results gives the definitions.
- Table 1 of Agent status gives the states of an agent, for example `working`, `idle` and `unknown`.
- Table 2 of Usage gives the status of a provider: `limited`, `near`, `ok` and `unknown`.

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
