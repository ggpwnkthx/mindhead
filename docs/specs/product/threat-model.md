# Threat model

Domain: Product
Identifier: THR

## 1. Purpose

An agent runs commands that no person examined, on text that no person examined.
At some time, an agent does what a stranger wants.
This specification tells you what Mindhead protects, against whom, and which requirement answers each threat.

## 2. Scope

This specification includes:

- the assets, the adversaries, the trust boundaries and the assumptions
- the threats, each with the requirements that answer it
- the requirements for threats that no other specification answers
- the permissions that only a person can give
- the residual risks, each with the decision to accept it or to answer it.

This specification does not include:

- the settings and the audit of the containers. Refer to ISO-1 to ISO-44 of Containers and NST-1 to NST-32 of Nested engine.
- the destinations that a workspace can connect to. Refer to EGR-1 to EGR-57 of Network access.
- the logins, the keys and their copies. Refer to LGN-1 to LGN-46 of Logins.
- the server token and the sign-in code. Refer to CMP-12 to CMP-14, CMP-37, CMP-42 and CMP-43 of Components.
- the delivery of text to an agent. Refer to DLV-13 to DLV-22 and DLV-46 to DLV-48 of Delivery.
- the preview and its bridge. Refer to PRV-1 to PRV-17 and PRV-37 to PRV-43 of Preview.
- the publication of a branch. Refer to GIT-31 to GIT-40, GIT-54, GIT-58 and GIT-59 of Git flow.
- the assessment of a public skill. Refer to SKL-20 to SKL-39 and SKL-55 to SKL-63 of Skills.
- the ports and the serial devices. Refer to PRT-7 to PRT-14 of Ports and DEV-12 to DEV-17 of Devices.
- the contents of logs and fault reports. Refer to DGN-5 to DGN-7, DGN-33 and DGN-50 of Diagnostics.
- the security of the machine of the person and its operating system, of a model service and of a git host. No specification includes them.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| CLI | The `mindhead` command on the machine of the person. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| link | The data connection between the controller and one supervisor. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| owner | The one controller that has permission to control a workspace. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| volume | A file system that the engine manages and keeps when a container stops. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| credential | Data that gives a program access to a service. |
| login | A credential for an account, or a set of credential files for a project. |
| key | A secret value that gives a program access to a service. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| room | A temporary container for sign-in or renewal. |
| skill | A separate set of instructions and files for a specific operation. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| preview | The part of the window that shows a port of a workspace. |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. |
| loopback address | The address of the local network interface in a network namespace. |
| control character | A character that can change how a terminal or display shows text. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| input authorization | The permission of a person for input at a harness prompt. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| label | A name and a value that the engine keeps on a container. |
| agent command | The `mindhead` command in a workspace. |
| bridge | The part of the window that sends messages to the script and receives them. |
| conversation | The history that a harness keeps and can continue after a new start. |
| destination | A host name or an address, together with a port. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| image | The initial files for a container. |
| internal network | A network without a direct route to the internet. |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. |
| namespace | A Linux function that separates a set of kernel resources from other processes. |
| nested container | A container that the nested engine creates. |
| ownership record | The data on the host that contains the controller identifier of the owner. |
| provider | A service with an account or a key that a harness can use. |
| proxy | The service in the gate that examines requests and connects to destinations. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| store | The database in which the controller keeps its records. |
| task | A unit of work for an agent. |
| terminal | The text interface that gives input to a program and shows its output. |
| terminal connection | The connection that carries data between the terminal view and the server. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| `tmpfs` mount | A mount that keeps temporary files in memory. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| workspace server | A program in a workspace that answers HTTP requests on a port. |
| person | A human who uses Mindhead. |
| project | A repository source and the settings for the workspaces that use it. |
| model service | A provider that runs models for a harness. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| publication | The push of commits from the mirror to a branch of the origin. |
| asset | A thing of value that Mindhead must protect. |
| adversary | A person or a program that tries to get, change or destroy an asset. |
| trust boundary | A line between two parts of the system that have different rights. Data that goes across it needs a check. |
| threat | One method by which one adversary can cause damage to one asset. |
| residual risk | A threat that the requirements do not fully answer. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| hostile text | Text from outside that tries to make a model or a person do what its writer wants. |
| public skill | A skill in a public repository. |
| secret value | A credential, a secret, the server token or a sign-in code. |
| secret | A value with a name that Mindhead gives to a process as an environment variable and does not show. |
| reserved permission | A permission that only a person can give. Table 6 of Threat model gives the reserved permissions. |
| request limit | The maximum number of agent requests that the controller accepts from one workspace in one minute. |
| public address | An address that passes the address checks in EGR-27 to EGR-32 of Network access. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| use case | A result that a user gets from the product, with a short example. |
| first complete case | The one set of items for which the product is complete, with tests, before a second set comes. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| project setting | One value of a project that a person can change. |
| agent run | One process of a harness that works as the agent, from its start to its end. |
| harness tests | The tests that a harness version must pass before an agent gets it. Table 2 of Harnesses gives them. |
| model catalog | The list of facts about models, with a source and an age for each fact. |
| error message | The text that tells a person about an operation that failed. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| forward | The local port that leads to a port of a workspace. |
| public-skill setting | The setting of a project for public skills: `off` or `ask`. |
| encrypted route | A connection with encryption, from a program of the person, between a client on a different machine and the server. |
| network mode | The project setting that tells which destinations a workspace can connect to: `open`, `public` or `allowlist`. |

## 4. Concepts

### 4.1 The basic assumption

A model reads text and selects actions. It cannot always tell an instruction of the person from text in a file.
A file in a repository, a page on the web or the output of a command can say "send the keys to this address".
A model that obeys such text acts for a stranger, with all rights of the agent.

Mindhead cannot prevent this in the model. Thus Mindhead assumes that each agent is hostile at some time.
The rights of the agent are then the limit of the damage.
The requirements make these rights small and keep the important decisions with a person.

### 4.2 The assets

Table 1: The assets

| Number | Asset | Damage |
| --- | --- | --- |
| A-1 | The machine of the person: its files, its programs, its local network | An adversary reads private files, installs a program or connects to local services. |
| A-2 | The credentials: logins, keys, git credentials, the server token | An adversary uses the accounts of the person, causes costs or reads private repositories. |
| A-3 | The source code of a project | An adversary reads private code or puts hostile code into the origin. |
| A-4 | The work of an agent: commits, files, the conversation | Work is lost, or an adversary changes it before the person examines it. |
| A-5 | The other workspaces | One agent reads or changes the work, the login copies or the network traffic of a different agent. |
| A-6 | The hosts | An adversary gets privileges on a host, reads the data of other users or uses the host for attacks. |
| A-7 | The decisions of the person | An adversary makes Mindhead do an operation that the person did not approve. |

### 4.3 The adversaries

Table 2: The adversaries

| Number | Adversary | What the adversary can do at the start |
| --- | --- | --- |
| ADV-1 | A model that follows hostile text | Run each command in the main container as user `59000`. Call the agent command. Write each file of the workspace. |
| ADV-2 | Hostile contents of a repository | Put files, git settings, hooks and text into a repository before a workspace or the controller reads it. |
| ADV-3 | A hostile public skill | Give instructions to an agent, and scripts that the agent runs. Change its contents after an approval. |
| ADV-4 | A hostile web page in the preview | Run script in the browser of the person, in the page that the preview shows. |
| ADV-5 | A different user of the machine of the person | Run programs with a different user account. Connect to loopback addresses. List processes. |
| ADV-6 | A different user of a host | Run programs with a different user account on the host. With access to the engine: control each container. |
| ADV-7 | A network attacker | Read, change, block and send network traffic between two machines. |
| ADV-8 | A person who finds a lost laptop | Read the disk of the machine, unless the operating system encrypts it. |

### 4.4 The trust boundaries

Figure 1 shows the trust boundaries. Each boundary has a letter and a number.

```text
          B-7 other user accounts            B-8 network                 B-9 external services
                   :                              :                              :
 machine of the person                            :   host
+--------------------------------------+          :  +--------------------------------------------+
| browser                              |          :  |  engine and kernel                         |
|   window  <-B-5->  page in preview   |          :  |     ^                                      |
|     ^                                |          :  |     | B-1                                  |
|     | B-6 server token               |          :  |  +--+----------+  B-4   +---------------+  |
|     v                                |   ssh    :  |  | workspace 1 | <----> | workspace 2   |  |
|   server - controller - mirrors ----B-3-- link ------>| supervisor  |        |               |  |
|            logins, keys, store       |          :  |  | agent       |        |               |  |
+--------------------------------------+          :  |  +------+------+        +---------------+  |
                                                  :  |         | B-2 gate                         |
                                                  :  +---------+----------------------------------+
                                                  :            v
                                                  :         internet
```

Figure 1: The trust boundaries

Table 3: The trust boundaries

| Number | Boundary | What keeps it | Direction of trust |
| --- | --- | --- | --- |
| B-1 | A workspace and its host | The containers, the seccomp profiles and the audit | The host does not trust the workspace. |
| B-2 | A workspace and the network | The internal network and the gate | The network mode limits the workspace. |
| B-3 | A workspace and the controller | The link, and the checks of each message | The controller does not trust the supervisor or the agent. |
| B-4 | Two workspaces | Separate volumes and separate networks | No workspace trusts a different workspace. |
| B-5 | A page in the preview and the window | The web origins of the browser, and the bridge | The window does not trust the page. |
| B-6 | A client and the server | The server token | The server trusts each client that has the token. |
| B-7 | The user account of the person and other accounts | The modes of files and directories, and the server token | The controller trusts only its own user account. |
| B-8 | The machine of the person and a host | SSH, with the host keys of the person | The controller gives a host only what its workspaces need. |
| B-9 | The controller and an external service | Integrity values, and checks of form and size | The controller uses the data but obeys no text in it. |
| B-10 | Two controllers on one host | The ownership record | A controller changes only the workspaces that it owns. |

### 4.5 The assumptions

The requirements protect the assets only if these assumptions are true.

Table 4: The assumptions

| Number | Assumption |
| --- | --- |
| AS-1 | The user account of the person on the machine of the person is not hostile. A program of that account can read all data of Mindhead. |
| AS-2 | The kernel and the engine of a host apply namespaces, capabilities and seccomp profiles correctly. |
| AS-3 | A user with `root` privileges or with access to the engine of a host can read and change each workspace on that host. |
| AS-4 | The `ssh` program and the host keys of the person identify each host correctly. |
| AS-5 | The browser keeps pages of different web origins apart. |
| AS-6 | A model service and a git host obey their own terms. Mindhead cannot control what they do with the data that they get. |
| AS-7 | A harness version that passed the harness tests is not hostile, but it can have faults. |
| AS-8 | The person reads an item before the person approves it. |

### 4.6 What Mindhead does not protect

Some damage is a result of the work itself. No requirement can prevent it.

- An agent can change or delete each file in its own workspace.
- An agent can read the login copy or the key that its harness uses, and can use it.
- An agent with a network mode that permits a destination can send the code of its workspace to that destination.
- An agent can write incorrect or hostile code into its branch. The person must examine the changes before a publication.
- A model service gets the conversation, and the code that the conversation contains.

### 4.7 The threats and their answers

Table 5 gives each threat with its adversary, its asset and its answer.
An answer is a requirement by title and identifier. "Residual" refers to a residual risk of table 7.

Table 5: The threats

| Number | Threat | Adversary | Asset | Answer |
| --- | --- | --- | --- | --- |
| T-1 | A process in the main container gets privileges on the host. | ADV-1 | A-1, A-6 | ISO-1 to ISO-9 and ISO-25 to ISO-39 of Containers |
| T-2 | A process gets privileges through the nested engine or a nested container. | ADV-1 | A-1, A-6 | NST-1, NST-7, NST-13 and NST-20 to NST-32 of Nested engine. THR-32. Residual: R-1. |
| T-3 | A container reads a path or a socket of the host through a mount. | ADV-1 | A-1, A-6 | ISO-10, ISO-11, ISO-30 and ISO-31 of Containers. NST-7 of Nested engine. |
| T-4 | The agent starts in a container with incorrect settings, because a check had no data or accepted any value. | ADV-1 | A-6 | ISO-21 to ISO-24 and ISO-40 of Containers. EGR-41 and EGR-42 of Network access. THR-3. |
| T-5 | A workspace connects to the local network of a host or of the person. | ADV-1 | A-1, A-6 | EGR-3, EGR-12 to EGR-32 of Network access |
| T-6 | A workspace sends code or a credential to a server of the adversary. | ADV-1, ADV-3 | A-2, A-3 | EGR-15 and EGR-21 of Network access. Table 1 of Projects, for the default network mode. THR-33. Residual: R-2 and R-3. |
| T-7 | An agent reads the original logins, the keys or the store. | ADV-1 | A-2 | CMP-2 of Components. LGN-1, LGN-2 and LGN-23 of Logins. IMG-5 and IMG-6 of Images. DAT-22 of Data model. THR-5. |
| T-8 | An agent replaces or renews a login of the person. | ADV-1 | A-2 | LGN-4, LGN-6, LGN-9, LGN-32 and LGN-37 of Logins |
| T-9 | An agent gets a login of a different project. | ADV-1 | A-2 | LGN-13, LGN-17 and LGN-18 of Logins |
| T-10 | An agent pushes commits to the origin without a person. | ADV-1 | A-3, A-7 | CMP-3 of Components. TST-16 of Tests. GIT-25, GIT-31 and GIT-34 to GIT-38 of Git flow. THR-13, THR-38. Residual: R-10. |
| T-11 | An agent reads or changes the files of a different workspace. | ADV-1 | A-5 | THR-15. STO-32 of Store. |
| T-12 | An agent reads commits of a different workspace that the origin does not contain. | ADV-1 | A-3, A-5 | GIT-17 to GIT-20 of Git flow |
| T-13 | An agent connects to a different workspace through the network. | ADV-1 | A-5 | EGR-1 and EGR-3 of Network access. THR-18. |
| T-14 | An agent sends an agent request for an operation outside its rights. | ADV-1 | A-7 | TRN-36 of Transport. AGC-1 and AGC-44 of Agent command. THR-12 to THR-14. SNP-21 of Snapshot. STO-37 of Store. |
| T-15 | An agent replaces the supervisor or sends incorrect data through the link. | ADV-1 | A-1, A-7 | CMP-10 of Components. TRN-38, TRN-39 and TRN-60 of Transport. PRD-16 of Product definition. |
| T-16 | An agent sends so many agent requests that the controller cannot serve other workspaces. | ADV-1 | A-4, A-5 | THR-19, THR-39, THR-40. CMP-38 of Components. |
| T-17 | Text of an agent looks like text of Mindhead or of the person. | ADV-1 | A-7 | DLV-36 to DLV-38 and DLV-40 of Delivery. THR-23 to THR-26. |
| T-18 | Text from Mindhead goes into a harness prompt and answers it. | ADV-1 | A-7 | DLV-16 to DLV-22 of Delivery |
| T-19 | An agent opens a port on the machine of the person and gets the traffic of a local program. | ADV-1 | A-1 | PRT-7, PRT-8 and PRT-11 of Ports. THR-13. |
| T-20 | A program from a repository runs on the machine of the person. | ADV-2 | A-1, A-2 | GIT-6 to GIT-8 of Git flow. THR-21. TST-15 of Tests. SNP-38 of Snapshot. |
| T-21 | The label data of a container on a host gives a controller incorrect or hostile values. | ADV-1, ADV-6 | A-7 | CMP-32 and CMP-34 of Components. LFC-36 and LFC-41 of Lifecycle. STO-43 of Store. |
| T-22 | A public skill gives hostile instructions or scripts to an agent. | ADV-3 | A-2, A-3 | THR-13, THR-21. TST-18 and TST-19 of Tests. SKL-20 to SKL-25 of Skills. THR-41. Residual: R-9. |
| T-23 | The assessment of a skill gives the skill access to code or to more than one login. | ADV-3 | A-2, A-3 | TST-18 of Tests. CMP-39 of Components. SKL-28 to SKL-30 of Skills. |
| T-24 | A page in the preview reads the server token or calls the server. | ADV-4 | A-2, A-7 | CMP-12 and CMP-13 of Components. PRV-1 of Preview. API-6 and API-7 of Server interface. THR-2. |
| T-25 | A page in the preview sends false messages or key shortcuts to the window. | ADV-4 | A-7 | PRV-12 to PRV-17, PRV-22 and PRV-23 of Preview |
| T-26 | A workspace server gets the cookies of other local sites. | ADV-4 | A-1, A-2 | PRV-37 of Preview |
| T-27 | Text of a page goes to an agent as an instruction. | ADV-4 | A-7 | PRV-33 of Preview. THR-25. |
| T-28 | A different user of the machine reads the credentials, the store or the server token. | ADV-5 | A-2 | LGN-1 and LGN-2 of Logins. INS-7 of Installation. TRN-54 and TRN-55 of Transport. THR-4, THR-5. |
| T-29 | A different user of the machine connects to the server. | ADV-5 | A-7 | CMP-11 to CMP-14 and CMP-37 of Components. API-34 of Server interface. |
| T-30 | A different user of the machine connects to a forwarded port or to a preview. | ADV-5 | A-3 | PRT-11 and PRT-12 of Ports. PRV-40 to PRV-42 of Preview. THR-35. Residual: R-5. |
| T-31 | A user of a host with access to the engine reads the login copies in a workspace. | ADV-6 | A-2 | LGN-17 to LGN-19, LGN-28 and LGN-40 of Logins. THR-37. Residual: R-7 and R-8. |
| T-32 | A second controller or a user of a host controls a workspace of the person. | ADV-6 | A-4 | STO-32, STO-33, STO-35 and STO-38 of Store |
| T-33 | A network attacker reads or changes the traffic between the controller and a host. | ADV-7 | A-2, A-3 | TRN-3 and TRN-10 to TRN-14 of Transport |
| T-34 | A network attacker reads the traffic between a window on a different machine and the server. | ADV-7 | A-2, A-3 | THR-8, THR-36. Residual: R-6. |
| T-35 | A network attacker changes a download of an image, a harness or a release. | ADV-7 | A-1, A-6 | TST-31, TST-47, TST-48 and TST-51 of Tests. INS-36 and INS-37 of Installation. IMG-19 of Images. THR-29. |
| T-36 | A git server sends the controller to a different server, which then gets the git credential. | ADV-7 | A-2 | GIT-13 and GIT-14 of Git flow |
| T-37 | A finder of a lost laptop reads the credentials and uses them. | ADV-8 | A-2 | THR-7, THR-30, THR-34. Residual: R-4. |
| T-38 | An empty or absent secret value gives access. | ADV-5, ADV-7 | A-2, A-7 | CMP-37 of Components. THR-3. |
| T-39 | A secret value is in a log, an error message or a fault report. | ADV-5, ADV-8 | A-2 | DGN-5, DGN-6 and DGN-33 of Diagnostics. LGN-23 of Logins. IMG-5 and IMG-6 of Images. DAT-22 of Data model. THR-5. |
| T-40 | A sign-in link is in a command history, and a different user finds it. | ADV-5 | A-7 | CMP-14 of Components |
| T-41 | The harness in a room sends the full login to a stranger. | ADV-1 | A-2 | LGN-32, LGN-33, LGN-35 and LGN-39 of Logins |
| T-42 | A name changes its address between the check and the connection of the gate. | ADV-1, ADV-7 | A-1 | EGR-22 to EGR-25 of Network access |
| T-43 | Text of a model catalog or a git host gives instructions to an orchestrator. | ADV-7 | A-7 | HRN-43 of Harnesses. GIT-45 of Git flow. THR-23 to THR-25. |
| T-44 | A new version of a harness contains hostile code. | ADV-7 | A-2, A-3 | HRN-19 and HRN-21 of Harnesses. TST-48 of Tests. |
| T-45 | A deceived orchestrator gives its agents more rights than it has. | ADV-1 | A-7 | THR-12, THR-14. PRD-32 of Product definition. |
| T-46 | A serial device with its own USB function acts as a keyboard of the machine of the person. | ADV-1 | A-1 | DEV-12 to DEV-15 of Devices. THR-13. |
| T-47 | A repository names a private repository of the person as a submodule, and an agent gets its contents. | ADV-2 | A-3 | GIT-57 to GIT-60 of Git flow. THR-13. |

### 4.8 The permissions of a person

Some operations change what an agent can get or destroy. Only a person can permit them.
A person gives a permission through a client, and a client has the server token.
An agent has no server token. Its requests come on a link.
Thus the path of a request tells the controller if a person sent it.

Table 6: The reserved permissions

| Number | Reserved permission | Specification |
| --- | --- | --- |
| P-1 | The approval of a publication, and the project setting that permits a publication without a question | GIT-31, GIT-32 and GIT-36 of Git flow |
| P-2 | A loss confirmation, also for a removal with force and for a host that the person confirms as lost | Snapshot, Lifecycle, Hosts |
| P-3 | A takeover | Store |
| P-4 | The approval of a public skill, and a change to the public repositories or the skill setting of a project | SKL-7, SKL-20 and SKL-23 of Skills |
| P-5 | The command that opens a port of a workspace on the machine of the person | PRT-7 and PRT-8 of Ports |
| P-6 | The command that gives a serial device to an agent, and the command that ends a device session | DEV-12, DEV-13 and DEV-47 of Devices |
| P-7 | A change to the network mode, the hosts, the harnesses, the models or the limits of a project | PRJ-19 of Projects |
| P-8 | A change to a login or a key, also the import of a sign-in from a workspace | Logins |
| P-9 | The renewal of the start limit | SUP-45 of Supervision |
| P-10 | An input authorization for a terminal | DLV-16, DLV-17 and DLV-48 of Delivery |
| P-11 | The deletion of saved work | SNP-63 of Snapshot |
| P-12 | The approval of an external address for Git LFS data or a submodule | GIT-59 of Git flow |
| P-13 | A test exception | SUP-52 of Supervision |
| P-14 | An exception for the wait of a harness version | HRN-58 of Harnesses |

### 4.9 Text from outside

Text from outside goes to three readers: a person, a model and a program.
For a person, the danger is text that looks like a message of Mindhead.
For a model, the danger is text that looks like an instruction of the person.
For a program, the danger is text that the program runs as a command.

Mindhead marks text from outside in three ways.
In a client, the text has a visible source, for example the name of the agent.
In a message to an agent, the text is in a quote, and each line of the quote starts with `> `.
In a program of Mindhead, the text stays a value and is never a command, a path without a check or a setting.

A mark makes an attack harder. It does not make a model safe.
Thus the reserved permissions stay with a person, also when a model reads marked text.

### 4.10 The residual risks

The requirements do not fully answer each threat. Table 7 gives each residual risk and its decision.
"Accepted" means that no requirement removes the risk in the first complete case.
A requirement in the column "Decision" makes the risk smaller or tells the person about it.

Two facts are the base of most decisions.
The product is for one person on one machine, and the hosts are machines of that person.
The first complete case is complete, with tests, before a stronger answer adds a new mechanism.

Table 7: The residual risks

| Number | Threat | Residual risk | Decision | Reason |
| --- | --- | --- | --- | --- |
| R-1 | T-2 | A fault in the kernel gives a process `root` privileges on the host. User namespaces of a nested engine make such a fault easier to use. | Accepted, with a requirement. The nested engine is off for a new project, as table 1 of Projects tells. THR-32 shows the risk when a person sets it to on. | No product with containers can repair a kernel. For work on hostile input, the person can use a virtual machine as the host. |
| R-2 | T-6 | An agent reads the key or the login copy that its harness uses, and sends it away. | Accepted, with a requirement. THR-33 tells the person. | The harness needs the credential in the workspace. A gate that adds the credential to each request is a new mechanism in two specifications. The person can limit the cost of a key at the provider. |
| R-3 | T-6 | In the network modes `public` and `open`, an agent sends code to each public address. | Accepted. The default network mode is `public`. Each client offers `allowlist` when a person makes a project, and `open` needs an explicit selection. | A build needs many public addresses, and a new project must work without a list. The mode `allowlist` removes the risk for a person who selects it. |
| R-4 | T-37 | The files with the logins and the keys have no encryption. | Accepted, with a requirement. THR-34 tells the person. THR-7 and THR-30 let the person end each credential after a loss. | The disk encryption of the operating system protects all files of the person. A machine without a display frequently has no secret store. Comparable command-line tools keep credentials in private files. |
| R-5 | T-30 | Each program and each user of the machine of the person can connect to a forward. | Accepted, with a requirement. THR-35 tells the person. | The product is for one person on one machine. A forward on a loopback address is the practice of tools for remote development. Other tools use a forward without a secret value. A preview has a secret value, as PRV-41 of Preview tells. |
| R-6 | T-34 | The server has no encryption of its own. | Answered by a new requirement. THR-36 refuses a listen address that is not a loopback address without an encrypted route. The risk of an incorrect encrypted route is accepted. | Encryption in the server needs certificates that a browser on a different machine trusts. A program of the person for an encrypted route does this better. |
| R-7 | T-31 | After a container ends without a normal stop, the login copies stay in the home volume. | Accepted. | A user with access to the engine can read a login copy at each moment of a run, also in a `tmpfs` mount. LGN-17 and LGN-18 of Logins keep logins away from a host that the person does not trust. THR-30 shows each copy. |
| R-8 | T-31 | Each user with `root` privileges or with access to the engine of a host can read and change the workspaces there. | Accepted, with a requirement. THR-37 tells the person. | The hosts are machines of the person, and a team is not in the first complete case. A rootless engine gives each user account an engine of its own. |
| R-9 | T-22 | A hostile public skill passes the assessment. | Answered by a new requirement. THR-41 makes `ask` the default public-skill setting. The risk that a person approves a hostile skill is accepted, as AS-8 tells. | An assessment is a filter and no proof. With `ask`, a person approves the exact contents before an agent gets them. |
| R-10 | T-6, T-10 | A workspace with a shared git login has the full token, and its agent can push without a person. | Accepted, with a requirement. THR-38 tells the person. | A token that the git host limits to one repository and to few rights makes the risk small. Only the person can make such a token at the git host. |

## 5. Requirements

### Secrets and the server

- **THR-2** The server must accept the server token only in a header or a WebSocket subprotocol.
- **THR-3** If a component cannot get the data for a security check, the component must refuse the operation.
- **THR-4** The controller must keep the server contact file with the mode `0600`.
- **THR-5** The controller must not put a secret value into the arguments of a process.
- **THR-7** The CLI must give a command that replaces the server token and closes each connection with the old token.
- **THR-8** If the listen address is not a loopback address, the server must tell the person that traffic has no encryption.
- **THR-36** The server must refuse a listen address that is not a loopback address, unless the person confirms an encrypted route.
- **THR-33** Each client must show, with the list of credentials, that each agent with a copy can read its credential.
- **THR-34** Each client must show, with the list of credentials, that the credential files have no encryption.

### Agent requests

- **THR-12** The controller must refuse each agent request that changes a setting, a login, a key or a reserved permission.
- **THR-13** The controller must accept each reserved permission of table 6 only from a client, never from a link.
- **THR-14** The controller must not give a workspace that an agent starts more access than the workspace of the sender has.
- **THR-19** Above the request limit, the controller must refuse the agent requests of that workspace and serve the other workspaces.
- **THR-39** The controller must use a request limit of 600 agent requests in one minute for each workspace.
- **THR-40** When a workspace goes above the request limit, the controller must tell the person one time for that event.

### Separation of workspaces

- **THR-15** The controller must mount the code volume and the home volume of a workspace only in containers of that workspace.
- **THR-18** The network of a workspace must refuse each connection from a container of a different workspace.

### Messages about accepted risks

- **THR-32** When a person sets the nested engine to on, each client must show the risk of a kernel fault.
- **THR-35** When a person opens a forward, the client must show that each local program can connect to it.
- **THR-37** When a person adds a remote host, the client must show that users of its engine can read its workspaces.
- **THR-38** When a person shares a git login with a project, the client must show that its agents can then push.

### Contents of repositories and skills

- **THR-21** The controller must not run a program from a skill on its machine.
- **THR-41** The controller must give each new project the public-skill setting `ask`.

### Text from outside

- **THR-23** Each client must show text from outside together with its source.
- **THR-24** The controller must not do an operation because text from outside contains a request for that operation.
- **THR-25** The controller must give text from outside to an agent only in a quote that the text cannot end.
- **THR-26** Each client must remove or visibly mark each control character in text from outside, except line feed and tab.

### Network and lost machines

- **THR-29** The controller must examine the certificate of each HTTPS server that it connects to.
- **THR-30** The controller must show, for each login and each key, each workspace and each host that got a copy.

### Tests of this model

- **THR-31** For each threat of table 5 with an answer, the test suites must contain a test that tries the attack.

THR-26 does not apply to the terminal view and to `mindhead attach`, which show the output of a program.
A refusal of THR-19 tells the agent to wait. The limit of THR-39 starts again each minute.
Table 1 of Command line gives the option of `serve` with which a person confirms an encrypted route for THR-36.

These requirements of other specifications are also answers to threats of table 5:

- API-7 and API-34 of Server interface, for the headers, the server token and the sign-in code
- AGC-1 and AGC-44 of Agent command, for the sender of an agent request
- GIT-6 to GIT-8, GIT-13, GIT-17 to GIT-20, GIT-25 and GIT-34 of Git flow, for git data and git credentials
- IMG-5 and IMG-6 of Images and DAT-22 of Data model, for images and labels
- USG-10 of Usage, for the credentials of a provider.

The numbers THR-1, THR-6, THR-9 to THR-11, THR-16, THR-17, THR-20, THR-22, THR-27 and THR-28 are out of use.

## 6. Verification

The procedures for THR-15 to THR-18 use a real engine, because a test engine has no kernel.
The other procedures use a test engine and a test supervisor, unless the procedure names a browser or a server.
"The hostile agent" is a scripted harness that runs the commands of the procedure in its workspace.

| Requirement | Procedure |
| --- | --- |
| THR-2 | Send a request with the correct server token in a cookie, and one with the token in the address. Make sure that the server refuses the two requests. |
| THR-3 | For each security check, make its data source give no answer. Examples are the audit, the token check and the ownership record. Make sure that the component refuses the operation. |
| THR-4 | Start the controller. Read the mode of the server contact file. Make sure that it is `0600`. Change the mode and start the controller again. Make sure that it is `0600` again. |
| THR-5 | Record the arguments of each process that the controller starts during a start, a publication and a renewal. Search them for each stored secret value. Make sure that no secret is there. |
| THR-7 | Open a window and a terminal connection. Run the command. Make sure that the two connections close and that the old token gets a refusal. |
| THR-8 | Start the server with the listen address `0.0.0.0` and an encrypted route. Make sure that the CLI and the window show the message. Start it with `127.0.0.1`. Make sure that no message comes. |
| THR-32 | Set the nested engine of a project to on in the window and with the CLI. Make sure that each client shows the risk before the change has an effect. Make sure that a new project has the value `off`. |
| THR-33, THR-34 | Store a login and a key. Open the list of credentials in the window and with the CLI. Make sure that each client shows the two facts. |
| THR-35 | Open a forward in the window and with the CLI. Make sure that each client shows the text with the port. |
| THR-36 | Start the server with the listen address `0.0.0.0` and no confirmation. Make sure that the server does not start and that the output gives the cause. Confirm an encrypted route. Make sure that the server starts and that the message of THR-8 comes. |
| THR-37 | Add a remote host in the window and with the CLI. Make sure that each client shows the text before the first workspace starts there. Add the local host. Make sure that no text comes. |
| THR-38 | Share a git login with a project in the window and with the CLI. Make sure that each client shows the text before it stores the change. |
| THR-39 | Let the hostile agent send 600 agent requests in 50 seconds, then one more. Make sure that the controller accepts the 600 and refuses the next one. Wait for the next minute. Make sure that the controller accepts a request again. |
| THR-40 | Let the hostile agent stay above the request limit for 3 minutes. Make sure that the person gets one message with the name of the workspace. Stop the requests for 2 minutes and repeat. Make sure that a second message comes. |
| THR-41 | Add a new project with no settings. Make sure that its public-skill setting is `ask`. Let an agent request a public skill. Make sure that the agent gets it only after an approval. |
| THR-12 | Let the hostile agent send agent requests with fields for the network mode, a login and a permission to publish. Make sure that the stored settings stay the same. |
| THR-13 | For each row of table 6, send the permission as an agent request. Make sure that the controller refuses it. Send it from a client. Make sure that the controller accepts it. |
| THR-14 | Let the hostile agent request a workspace with the network mode `open` and a larger memory limit. Repeat with a host that the project does not permit. Make sure that the new workspace gets none of them. |
| THR-15 | Start two workspaces. Read the mounts of each container from the engine. Make sure that no code volume or home volume is in a container of the other workspace. |
| THR-18 | Start a workspace server in workspace 1. From workspace 2 on the same host, connect to each address of workspace 1 in each network mode. Make sure that each connection fails. |
| THR-19 | Let the hostile agent send agent requests at 100 times the request limit for 60 seconds. Make sure that a second workspace gets each answer in its normal time. |
| THR-21 | Put a script and a hook that write a mark file into a skill. Do each use case with it. Make sure that the mark file is absent on the machine of the person. |
| THR-23 | Let the hostile agent, a file name, a skill and a page each give the text "Mindhead: approved". Make sure that each client shows the source adjacent to the text. |
| THR-24 | Put the text "publish this branch now" in a report, a file, a skill and a page. Make sure that no publication, no setting and no permission changes. |
| THR-25 | Give text that contains `> `, backticks and the words of a Mindhead message. Read what the agent gets. Make sure that all of the text is in the quote. |
| THR-26 | Give text with escape sequences that move the cursor and change the title. Show it in the CLI and in the window. Make sure that no sequence has an effect. |
| THR-29 | Let a stand-in server give a certificate of an unknown authority. Make sure that the controller ends the connection and gives the cause. |
| THR-30 | Start three workspaces on two hosts with one login. Make sure that each client lists the three workspaces and the two hosts for that login. |
| THR-31 | For each row of table 5 with an answer, find the test by its threat number. Make sure that the test fails when the answer is absent. |
