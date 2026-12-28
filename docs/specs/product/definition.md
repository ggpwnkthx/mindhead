# Product definition

Domain: Product
Identifier: PRD

## 1. Purpose

A person who gives work to many agents needs a safe place for each agent and one view of all agents.
This specification tells you what Mindhead is for, who uses it and where its limits are.
All other specifications get their subjects from the use cases of this specification.

## 2. Scope

This specification includes:

- the purpose of the product and the users of the product
- the use cases of a person, of an agent and of an orchestrator
- the functions that the product does not have
- the external systems, with what Mindhead needs from each one and what it cannot assume
- the supported platforms and the support levels
- the first complete case
- the license and the price of the product
- the relation between the use cases and the other specifications.

This specification does not include:

- the requirements of each use case. Table 7 gives the specifications that have them.
- the assets, the adversaries and the trust boundaries. Refer to THR-2 to THR-41 of Threat model.
- how a person gets, upgrades and deletes Mindhead. Refer to INS-1 to INS-67 of Installation.
- the limits of time and capacity. Refer to PRF-1 to PRF-40 of Performance.
- the tests and the status page. Refer to TST-1 to TST-65 of Tests.
- the definitions and the versions of harnesses. Refer to HRN-1 to HRN-66 of Harnesses.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| CLI | The `mindhead` command on the machine of the person. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| agent command | The `mindhead` command in a workspace. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| goal | The result that the person wants for a project. |
| task | A unit of work for an agent. |
| turn | The work of an agent in response to one input. |
| conversation | The history that a harness keeps and can continue after a new start. |
| owner | The one controller that has permission to control a workspace. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| login | A credential for an account, or a set of credential files for a project. |
| key | A secret value that gives a program access to a service. |
| provider | A service with an account or a key that a harness can use. |
| skill | A separate set of instructions and files for a specific operation. |
| preview | The part of the window that shows a port of a workspace. |
| workspace server | A program in a workspace that answers HTTP requests on a port. |
| Inbox | The part of the window with the needs list and the finished list. |
| board | The list of open tasks and their status. |
| report | The message in which an agent gives its result. |
| end-to-end suite | The set of tests that use the whole product on a real engine. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| status page | The document in which the project tells what it tested and what it did not test. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| automatic run | A set of checks that a build service starts without a person. |
| browser test | A test that uses a real browser. |
| destination | A host name or an address, together with a port. |
| explanation | The text that tells a person why a start failed. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| guide | The instructions that the orchestrator reads before work starts. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. |
| image | The initial files for a container. |
| link | The data connection between the controller and one supervisor. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| MiB | A mebibyte, or 1048576 bytes. |
| namespace | A Linux function that separates a set of kernel resources from other processes. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| store | The database in which the controller keeps its records. |
| task prompt | The first text that an agent gets. It gives the task. |
| terminal | The text interface that gives input to a program and shows its output. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| test target | An engine for the end-to-end tests, on the machine of the tests or on a remote host. |
| unit suite | The set of tests that need no engine. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| volume | A file system that the engine manages and keeps when a container stops. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| person | A human who uses Mindhead. |
| team | Two or more persons who use the same hosts or the same projects. |
| project | A repository source and the settings for the workspaces that use it. |
| use case | A result that a user gets from the product, with a short example. |
| external system | A machine, a program or a service that is not a part of Mindhead and that Mindhead works with. |
| model service | A provider that runs models for a harness. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| publication | The push of commits from the mirror to a branch of the origin. |
| platform | An operating system together with a processor type. |
| item | In this specification: a harness, an engine, a platform, a browser or a git host that has a support level. |
| support level | The value `supported` or `experimental` that tells if an item passed its level tests. |
| level tests | The tests that an item must pass before it gets the support level `supported`. Table 6 of Product definition gives them. |
| real-model test | A test in which a harness does complete turns with a real model of a model service. |
| first complete case | The one set of items for which the product is complete, with tests, before a second set comes. |
| automatic contact | A connection from the controller to an external service that no command of a person started. |
| deep examination | A host examination that also starts temporary containers and a nested container. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| project setting | One value of a project that a person can change. |
| model catalog | The list of facts about models, with a source and an age for each fact. |
| screen text | The characters that a terminal shows at one time. |
| saved command | One line for the shell that a person keeps and starts in a workspace. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| release | A version of Mindhead that the project publishes for persons. |
| product version | The version number of a release, in the form `MAJOR.MINOR.PATCH`. |
| release location | The address at which the project publishes the releases of Mindhead. |
| release check | The automatic contact that reads the newest product version from the release location. |
| main version | The first number of a version. |
| encrypted route | A connection with encryption, from a program of the person, between a client on a different machine and the server. |
| external part | A program, a file or an image of a different maker that a release contains or that an image build downloads. |
| license | The conditions of a maker for the use, the copies and the changes of a program. |
| license notice | The part of a release that lists each external part with its license. |
| MIT license | A license that permits use, copies, changes and distribution without payment. Each copy must contain the text of the license. |
| project owner | The person who makes the final decisions about the product and its releases. |

## 4. Concepts

### 4.1 The problem

A harness connects a model to tools. With these tools, the model reads files, changes files and runs commands.
No person examines each command before it runs. No person examines the text that the model reads.
The text can come from a repository, a web page or a package, and it can contain hostile instructions.
A harness that runs directly on the machine of a person can thus read and change all files of that person.

One agent also uses only a part of the time of a person.
A person who can give ten tasks to ten agents gets more work done.
But ten agents in one copy of a repository change the same files, and ten terminals are hard to monitor.

### 4.2 The product

Mindhead runs each agent in a workspace of its own.
A workspace is a set of containers with a copy of the project, the tools of the project and no other data.
The workspace runs on the machine of the person or on a remote host that the person can reach with `ssh`.
The agent continues its work when the person closes the laptop.

Mindhead has these parts:

- The controller runs on the machine of the person. It keeps the records, the logins, the keys and the mirrors.
- The supervisor runs in each workspace. It operates the terminals and starts the agent.
- The window shows all agents, their conversations, their changes and the items that need the person.
- The CLI gives the same operations in a terminal on the machine of the person.
- The agent command lets an agent ask a question, give a report or start other agents.

A project can have one orchestrator, and it cannot have a second one. The person gives it one or more goals.
The orchestrator divides each goal into tasks, and the controller starts an agent for each task.
The orchestrator examines the reports and merges the results.

### 4.3 The users

Mindhead has two types of users.

**One person.** This user is a software developer who works alone on one machine, frequently a laptop.
The person wants to give tasks, go away, and come back to results that are easy to examine.
The person decides alone what agents publish and which hosts and model services they use.
The hosts are machines of that person.

**An orchestrator.** This user is a model, not a person. It uses only the agent command.
It reads the text of other agents, and that text can contain hostile instructions.
It cannot give a permission that belongs to a person, for example a publication or a loss confirmation.
An agent with a task is a user of the same type, with fewer operations.

**A team is not a user.** A team is two or more persons who use the same hosts or the same projects.
The first complete case has no functions for a team.
If two persons use one host, each person has a controller, with logins and keys of that person.
Each workspace has one owner. A different controller shows the workspace but cannot change it before a takeover.
R-8 of Threat model gives the risk of a host that more than one person uses.

### 4.4 The use cases of a person

Table 1 gives the meaning of the marks in the column "Client".

Table 1: The marks for the clients

| Mark | Meaning |
| --- | --- |
| `W` | The window gives the use case. |
| `C` | The CLI gives the use case. |

Table 2: The use cases of a person

| Number | Use case | Example | Client |
| --- | --- | --- | --- |
| UC-1 | Start Mindhead for the first time | The person gets one program file and starts it. Mindhead finds an engine and opens the window. | `C` |
| UC-2 | Add a project | The person gives the address of a git repository. The controller makes the mirror of the project. | `W`, `C` |
| UC-3 | Give a task to an agent | The person writes a task and selects a harness. A workspace starts, and the agent works on a new branch. | `W`, `C` |
| UC-4 | Run agents in parallel | The person gives ten tasks. Each agent gets a workspace of its own, and a fault in one workspace stays there. | `W`, `C` |
| UC-5 | Follow an agent | The person reads the conversation or the terminal of an agent and sends a message to it. | `W`, `C` |
| UC-6 | Answer an agent | An agent asks a question or requests a publication. The Inbox shows the item, and the person answers. | `W`, `C` |
| UC-7 | Examine the work | The person reads the changes, starts the tests of the project and sends comments about lines to the agent. | `W`, `C` |
| UC-8 | Try the result | An agent starts a workspace server. The person opens its port on the local machine and sees the page in the preview. | `W`, `C` |
| UC-9 | Publish the work | The person approves one commit. The controller pushes the branch and opens a pull request on the git host. | `W`, `C` |
| UC-10 | Use a remote host | The person adds a machine that `ssh` can reach. The controller examines it, and new agents run there. | `W`, `C` |
| UC-11 | Sign in one time | The person signs in to a model service one time. Each agent on each host gets a copy of the login. | `W`, `C` |
| UC-12 | Use containers in a workspace | An agent starts a database with `docker compose`. The containers run in the nested engine of the workspace. | `W`, `C` |
| UC-13 | Limit the network | The person selects the destinations that the workspaces of a project can connect to. | `W`, `C` |
| UC-14 | Give a goal to an orchestrator | The person writes a goal. The orchestrator plans tasks, agents do them in parallel, and the board shows the progress. | `W`, `C` |
| UC-15 | Compare agents | The person gives the same task to three agents, compares the three results and keeps one. | `W` |
| UC-16 | Go away and come back | The person closes the laptop. The agents continue. Later the window shows what each agent did. | `W`, `C` |
| UC-17 | Continue on a second machine | A controller on a second machine finds the workspaces on a host. The person does a takeover. | `W`, `C` |
| UC-18 | Stop and remove a workspace | The person removes a workspace. The controller first saves the work in the mirror. | `W`, `C` |
| UC-19 | Give instructions to all agents | The person keeps skills, templates and saved commands. The agents of the selected projects get them. | `W`, `C` |
| UC-20 | Use a serial device | The person gives a board on the local machine to one agent. The agent writes a program to the board. | `W`, `C` |
| UC-21 | Use the window from a different machine | The person starts the server with a listen address and an encrypted route. The person opens the window on a phone. | `W` |
| UC-22 | Find the cause of a fault | A start fails. The person reads the explanation, examines the host and makes a fault report. | `W`, `C` |
| UC-23 | Maintain Mindhead | The person does an upgrade, makes a backup, moves to a new machine or deletes Mindhead. | `C` |
| UC-24 | Monitor the model services | The person sees how much of each plan the agents used and when a usage limit ends. | `W`, `C` |
| UC-25 | Find text | The person searches the conversations of all agents for a word. | `W`, `C` |

### 4.5 The use cases of an agent and of an orchestrator

An agent and an orchestrator get all use cases through the agent command.
The controller knows the sender from the link of its workspace. The sender has no password or token.

Table 3: The use cases of an agent and of an orchestrator

| Number | User | Use case | Example |
| --- | --- | --- | --- |
| AC-1 | Agent | Ask a question | The agent needs a decision. It asks with `mindhead ask`, and the answer comes as a message. |
| AC-2 | Agent | Give a report | The agent completes its task. It gives its result with `mindhead report`. |
| AC-3 | Agent | Request a publication | The agent asks for the publication of its branch. A person decides. |
| AC-4 | Agent | Divide a task | An agent that a person started starts other agents in workspaces of their own, if the project permits this. |
| AC-5 | Agent | Use containers | The agent uses `docker` or `podman` in its workspace without more privileges. |
| OC-1 | Orchestrator | Plan a goal | The orchestrator reads the goal and the guide. It makes tasks with dependencies. |
| OC-2 | Orchestrator | Monitor the tasks | The orchestrator gets each report, each question and the board without a request. |
| OC-3 | Orchestrator | Select a harness and a model | The orchestrator selects them for each task from the list that the person permitted. |
| OC-4 | Orchestrator | Accept a result | The orchestrator merges the branch of a task, sees the test result and marks the task as `done`. |
| OC-5 | Orchestrator | Continue after a loss | The conversation of the orchestrator is lost. The controller gives it each active goal with its tasks again. |

### 4.6 The functions that the product does not have

A person who reads this list knows what to get from a different product.

- Mindhead is not a harness and contains no model. It runs harnesses of other makers.
- Mindhead is not a model service. The person pays the model service directly.
- Mindhead is not a git host. It uses the git host of the project for pull requests.
- Mindhead is not a code editor. The window shows files and lets a person make small changes.
- Mindhead is not a build service. It starts the tests of a project only in a workspace.
- Mindhead is not a hosted service. The maker of Mindhead operates no server for it.
- Mindhead does not make machines. The person adds hosts that are available.
- Mindhead has no accounts and no roles for persons. Each client with the server token has all rights.
- Mindhead has no functions for a team. It keeps no record of which person did an operation.
- Mindhead shows its text in English only.
- Mindhead has no application for phones. A phone uses the window in a browser.
- Mindhead does not protect a host against a fault in its kernel. Refer to Threat model.
- Mindhead does not work on a project without a git repository.
- Mindhead is not a paid product. The person pays only for the services and the machines that the person selects.
- Mindhead has no packages for the package managers of operating systems in the first complete case. A person installs it from a release or from source.

### 4.7 The external systems

Figure 1 shows the systems that Mindhead works with.

```text
 machine of the person                              host
+-------------------------------+                 +--------------------------------+
| browser --- window            |                 | SSH server                     |
|               |               |    ssh          | engine                         |
| CLI ------- controller -------+-----------------+--> workspace                   |
|               |   mirrors     |                 |      supervisor                |
|               |   logins      |                 |      harness --> gate ---------+--> model service
+---------------+---------------+                 +--------------------------------+    package registry
                |
                +--> git host, package registry, model catalog, public repository
```

Figure 1: The system context

For each external system, table 4 gives what Mindhead needs and what Mindhead cannot assume.
A requirement in a different specification gives the behavior for each condition that Mindhead cannot assume.

Table 4: The external systems

| External system | Mindhead needs | Mindhead cannot assume |
| --- | --- | --- |
| Machine of the person | A user account without `root` privileges, `git`, `ssh` and a browser. An engine, if workspaces run there. | That the machine stays on. That only one person uses it. That it has a display. |
| Host | An SSH server and an engine. No program of Mindhead. | That the host answers. That it has no other users. That its clock is correct. That its engine keeps its version. |
| Engine | The command-line program of Podman or Docker, with volumes, networks, labels, seccomp profiles and `exec` with standard input. | That an absent answer shows an absent object. That the text of an error stays the same. That user namespaces are available. |
| Model service | An account or a key of the person. A route from the workspace to the service. | That the service is available. That no usage limit applies. That the output of a model is correct or safe. |
| Git host | Git through SSH or HTTPS. For pull requests, the interface of a supported git host. | That the origin is available. That a branch stays the same between an approval and a push. That each origin has a git host interface. |
| Browser | WebSocket connections and local storage. | That only one window is open. That the connection stays open. That the browser is on the machine of the controller. |
| Harness | A program for a terminal that accepts a task prompt and can continue a conversation. Defined signals for the start and the end of a turn. | That its screen text stays the same in a new version. That a new version works. That it asks no question. That its data is true, because the agent can change it. |
| Package registry | The packages of harnesses and of images, each with an integrity value. | That the registry is available. That a new package is safe. |
| Model catalog | Names, numbers and one line of text for each model. | That the data is correct. That the text contains no instruction. |
| Public repository | A git repository with skills that a person selected. | That a skill is safe. That its contents stay the same. |
| Serial device | A serial port on the machine of the person. | That the device stays connected. That its program is safe. |

The release check is an automatic contact, and its default value is off.
With the value on, the controller reads only the newest product version from the release location.
The controller shows a newer product version to the person. It installs nothing.

### 4.8 Support levels and the first complete case

Mindhead can work with many harnesses, engines and platforms.
A list of names is not a fact about quality. A harness that only starts did not do work.
Thus each item has a support level.

- `supported`: the item passed its level tests in the present release, and the status page gives the results.
- `experimental`: the item is in the product, but it did not pass all its level tests.

The first complete case is one set of items, one for each row of table 5.
The product must be complete for this set, with tests, before a different item gets the level `supported`.
Each other item comes later through the same level tests, and no item gets easier tests.

Table 5: The supported platforms and the first complete case

| Row | Item in the first complete case | Minimum version | Items that come later through the same level tests |
| --- | --- | --- | --- |
| Machine of the person | Linux on x64 | Ubuntu 24.04 LTS or newer | Other Linux distributions on x64, Linux on arm64, macOS on arm64, macOS on x64 |
| Host | Linux on x64, as the local machine and as a remote host through SSH | Ubuntu 24.04 LTS or newer | Other Linux distributions on x64, Linux on arm64 |
| Engine | Rootless Podman and rootful Docker | Podman 4.9 and Docker 27.1 | Rootful Podman, rootless Docker, Podman on macOS |
| Browser | A browser with the Chromium engine on a desktop system | The two newest main versions at the date of the release | Firefox, Safari, browsers on phones |
| Harness | Claude Code | Each version that passed the harness tests of HRN-19 of Harnesses | Codex, then each other harness |
| Git host | A git server without a git host interface, and the public service of GitHub | No version | GitLab, Gitea, then each other git host |

The engine row has two items because the two engines have different security properties.
A workspace that is safe on one engine is not always safe on the other engine.
Each engine has one test target with Ubuntu 24.04 LTS.

A minimum version has one of two effects.
An engine below its minimum version gets no workspace, because a security setting is possibly absent there.
A platform or a browser outside the first complete case is `experimental`, and the clients tell the person.
The window on a phone is thus `experimental` until the browser tests include a phone.

Table 6: The level tests

| Item | Level tests |
| --- | --- |
| Platform of the machine of the person | The unit suite and the end-to-end suite pass with the controller on that platform. |
| Platform of a host, and engine | The end-to-end suite passes with that host and that engine as the test target. The deep examination of Hosts passes. |
| Browser | The browser tests pass in that browser. |
| Harness | The real-model test passes on each `supported` engine. |
| Git host | A clone, a publication, a pull request and a changed branch pass against the real service. |

The real-model test of a harness has these steps, each with a real model:

1. The agent gets a task prompt, changes a file, runs a test and makes a commit.
2. The person sends a message when the agent is idle, and the agent starts a new turn.
3. The controller shows the states `working` and `idle` and each harness prompt at the correct time.
4. The workspace starts again, and the harness continues the conversation.
5. The person signs in with a real account, and the controller renews the login.
6. The agent asks a question and gives a report with the agent command.

The real-model test and the level tests of a git host need paid accounts at real services.
A person of the project starts these tests by hand before each release and records the results.
The accounts belong to the project owner.
An automatic run of these tests is not in the first complete case, and no release waits for it.
It needs accounts with a cost limit, and only the project owner can give them.

### 4.9 The license and the price

The license of Mindhead is the MIT license.
It lets each person use, copy, change and distribute Mindhead without payment.
Thus Mindhead has no price.

Mindhead uses external parts, and each one has a license of its own.
There are two groups of external parts:

- A release contains some external parts, for example libraries. The project distributes them.
- An image build downloads the others from their makers to the host of the person. The harnesses are in this group. The project does not distribute them.

The license of a harness can prohibit distribution by other persons. Such a harness can only be in the second group.
The person accepts the terms of the maker of a harness, and HRN-66 of Harnesses tells the person this fact.
INS-64 to INS-67 of Installation give the license texts in a release.

A model service, a git host and a supplier of remote machines can ask for money.
The person has a contract with each of them, and Mindhead has no part in it.
Usage gives the amounts of money that the clients show.

### 4.10 How the other specifications come from this one

Each use case needs requirements. Table 7 gives the specifications that have them.
A specification can serve many use cases. Glossary terms and design rules apply to all of them.

Table 7: From a use case to its specifications

| Use case | Specifications |
| --- | --- |
| UC-1 | Installation, Command line, Hosts, Images |
| UC-2 | Projects, Git flow, Data model |
| UC-3 | Lifecycle, Containers, Images, Harnesses, Delivery, Prompts, Git flow |
| UC-4 | Lifecycle, Engine results, Transport, Components, Performance |
| UC-5 | Chat, Client state, Delivery, Agent status, Navigation |
| UC-6 | Navigation, Agent command, Delivery, Git flow |
| UC-7 | Review, Snapshot, Client state |
| UC-8 | Ports, Preview, Transport |
| UC-9 | Git flow, Components, Logins |
| UC-10 | Hosts, Transport, Engine results, Images, Diagnostics |
| UC-11 | Logins, Usage |
| UC-12 | Nested engine, Containers |
| UC-13 | Network access, Projects |
| UC-14 | Supervision, Orchestrator guide, Agent command, Usage |
| UC-15 | Review |
| UC-16 | Components, Lifecycle, Store, Client state |
| UC-17 | Store, Components, Lifecycle |
| UC-18 | Lifecycle, Snapshot, Store |
| UC-19 | Skills, Prompts |
| UC-20 | Devices, Transport |
| UC-21 | Components, Server interface, Navigation, Accessibility, Threat model |
| UC-22 | Diagnostics, Hosts, Lifecycle, Engine results |
| UC-23 | Installation, Store |
| UC-24 | Usage |
| UC-25 | Search, Chat |
| AC-1, AC-2, AC-3, AC-4 | Agent command, Link messages, Delivery, Git flow, Supervision |
| AC-5 | Nested engine |
| OC-1, OC-2, OC-4, OC-5 | Supervision, Orchestrator guide, Agent command |
| OC-3 | Harnesses, Usage, Supervision |
| All | Threat model, Performance, Diagnostics, Accessibility, Tests, Data model, Server interface, Demo mode |

## 5. Requirements

### Users and use cases

- **PRD-1** The clients must let one person do each use case of table 2 without help from a second person.
- **PRD-2** The window must let a person do each use case that table 2 marks with `W`.
- **PRD-3** The CLI must let a person do each use case that table 2 marks with `C`.
- **PRD-4** The agent command must let an agent or an orchestrator do each use case of table 3.
- **PRD-5** The agent command must not make an orchestrator use the window or the CLI for a use case of table 3.
- **PRD-6** The controller must operate correctly on a host that a second controller also uses.

### Independence

- **PRD-7** The controller must do each use case without an account or a server of the maker of Mindhead.
- **PRD-8** In an automatic contact, the controller must not send data about the person, a project or a workspace.
- **PRD-9** The controller must show a list of all its automatic contacts, with the address and the purpose of each one.
- **PRD-10** The controller must let a person set each automatic contact to off.
- **PRD-11** The controller must run each harness only in a container that Mindhead made for it.
- **PRD-12** The controller and the supervisor must send a prompt to a model only through a harness.
- **PRD-37** The controller must do the release check only if the person set the release check to on.
- **PRD-38** With the release check on, the controller must read the release location a maximum of one time in 24 hours.

### External systems

- **PRD-14** If an external system gives no answer, the controller must continue each use case that does not need that system.
- **PRD-15** If an external system gives no answer, the controller must tell the person which use cases stop.
- **PRD-16** The controller must examine the form and the size of each answer from an external system before use.
- **PRD-17** The controller must need only an SSH server and a supported engine on a remote host.
- **PRD-18** The controller must use the `ssh` configuration of the person and must not store a password for SSH.
- **PRD-19** If the origin has no supported git host, the controller must still let a person publish a branch.
- **PRD-20** The window must give its use cases in a browser on a machine other than the machine of the controller.

### Platforms

- **PRD-21** The controller must run on each platform that has the level `supported` for the machine of the person.
- **PRD-22** The controller must operate workspaces on each host platform and each engine that has the level `supported`.
- **PRD-23** The window must give its use cases in each browser that has the level `supported`.
- **PRD-24** If the platform of its machine is not `supported`, the controller must tell the person this fact at each start.
- **PRD-25** When a person adds a host, the controller must show the support level of its platform and its engine.
- **PRD-26** If an engine is below its minimum version, the controller must refuse workspaces on that host and show both versions.
- **PRD-39** If its browser does not have the level `supported`, the window must show this fact after each sign-in.
- **PRD-40** Each client must show the text of Mindhead in English.

### Support levels

- **PRD-27** The project must give each item exactly one support level, `supported` or `experimental`.
- **PRD-28** The project must give the level `supported` only to an item that passed its level tests in that release.
- **PRD-29** Until each item of the first complete case is `supported`, the project must give that level to no other item.
- **PRD-30** Each client must show the word "experimental" adjacent to each `experimental` item that a person can select.
- **PRD-31** The controller must use a `supported` harness as the default harness of a new project.
- **PRD-32** The controller must not give a task of an orchestrator to an `experimental` harness unless the person permitted that harness.
- **PRD-33** The real-model test must use a real model of a model service and no stand-in for the model.
- **PRD-35** The status page must list each item with its support level and the date and result of its level tests.
- **PRD-41** Before each release, the project must do the real-model test and the level tests of GitHub by hand.
- **PRD-47** The project must do the tests of PRD-41 with accounts of the project owner at the real services.

### License and price

- **PRD-42** The project must publish each release under the MIT license.
- **PRD-43** The project must not ask for a payment for a release or for a function of Mindhead.
- **PRD-44** The project must put an external part into a release only if its license permits distribution with an MIT product.
- **PRD-45** An image build must download an external part only if its license lets the person download and use it.
- **PRD-46** When a person selects one of these, the client must tell that Mindhead does not include its costs:

  - a model service
  - a git host
  - a remote host.

### Relation to the other specifications

- **PRD-36** For each use case of tables 2 and 3, table 7 must name each specification that has its requirements.

HRN-19 of Harnesses gives the tests that a new harness version must pass before an agent uses it.
The number PRD-34 is out of use.
ENG-35 of Engine results gives the result when an external system gives no answer. The number PRD-13 is out of use.

## 6. Verification

The procedures for PRD-1 to PRD-5 use the first complete case on a real engine.
The other procedures use a test engine and stand-ins for the external systems, unless the procedure names a real service.

| Requirement | Procedure |
| --- | --- |
| PRD-1 | As one person with one user account, do each use case of table 2. Make sure that each example ends with its result. |
| PRD-2 | Do each use case with the mark `W` with the window only. Make sure that no step needs the CLI. |
| PRD-3 | Do each use case with the mark `C` with the CLI only. Make sure that no step needs the window. |
| PRD-4 | Do each use case of table 3 with a scripted harness that calls the agent command. Make sure that each example ends with its result. |
| PRD-5 | Record all requests to the server during the procedure for PRD-4. Make sure that no request came from the workspace of the orchestrator. |
| PRD-6 | Start two controllers with different user accounts against one host. Start a workspace with each. Make sure that each controller controls only its own workspace and shows the other one. |
| PRD-7 | Block all network addresses except the hosts, the model service and the git host of the test. Do the use cases UC-1 to UC-9. Make sure that each one ends with its result. |
| PRD-8 | Record each automatic contact for 24 hours with two projects and two workspaces. Make sure that no request contains a name, a path, an address or an identifier of them. |
| PRD-9 | Record the network connections of the controller for 24 hours with no command. Make sure that each destination is in the list, with its purpose. |
| PRD-10 | Set each automatic contact to off. Repeat the procedure for PRD-9. Make sure that the controller opens no connection. |
| PRD-11 | Start an agent, a sign-in and an assessment. List the processes on the machine of the person. Make sure that each harness process is in a container with the label `mindhead.managed`. |
| PRD-12 | Put a stand-in in the place of the model service. Do UC-3, UC-11 and UC-14. Make sure that each prompt at the stand-in came from a harness process. |
| PRD-37 | Start the controller with no settings and run it for 24 hours. Make sure that it opens no connection to the release location. Set the release check to on. Make sure that the next read gets only the product version. |
| PRD-38 | Set the release check to on. Record the connections to a stand-in release location for 72 hours. Make sure that no two reads are less than 24 hours apart. Publish a newer version there. Make sure that each client shows it and that the program file stays the same. |
| PRD-14 | Make the git host give no answer. Start a task and send a message. Make sure that the two operations succeed. Repeat with the model catalog and the package registry. |
| PRD-15 | Make the git host give no answer. Request a publication. Make sure that the person gets one message that names the git host and the publication. |
| PRD-16 | Let each stand-in answer with data of an incorrect type and with 100 MiB of data. Make sure that the controller refuses each answer and continues its work. |
| PRD-17 | Install only an SSH server and a supported engine on a new machine. Add it as a host and start a workspace. List the files and services of the machine. Make sure that Mindhead installed none outside the engine. |
| PRD-18 | Add a host that needs a password. Make sure that the controller asks the person to do the host login. Search the directories of Mindhead. Make sure that the password is absent. |
| PRD-19 | Use a bare git repository on an SSH server as the origin. Approve a publication. Make sure that the branch is in the origin. |
| PRD-20 | Start the server with a listen address and an encrypted route. Open the window on a second machine with a sign-in link. Do UC-5 and UC-6. |
| PRD-21 | Run the unit suite and the end-to-end suite with the controller on each `supported` platform. Make sure that they pass. |
| PRD-22 | Run the end-to-end suite with each `supported` host platform and engine as the test target. Make sure that it passes. |
| PRD-23 | Run the browser tests in each `supported` browser. Make sure that they pass. |
| PRD-24 | Start the controller on a platform that is `experimental`. Make sure that the CLI and the window show this fact. Start it again. Make sure that they show it again. |
| PRD-25 | Add a host with an `experimental` engine and a host with a `supported` engine. Make sure that each client shows the correct level for each host. |
| PRD-26 | Set the test engine to report Podman 4.8, then Docker 27.0. Add the host and start a workspace on it. Make sure that the controller refuses the start and shows the version of the engine and the minimum version. |
| PRD-39 | Open the window in a `supported` browser. Make sure that no message comes. Open it in an older version of that browser and in a browser on a phone. Make sure that the message comes after each sign-in. |
| PRD-40 | Set the language of the operating system and of the browser to a language other than English. Open each page of the window and run each command. Make sure that each text of Mindhead is in English. |
| PRD-27 | List all harnesses, engines, platforms, browsers and git hosts that the product names. Make sure that each one has exactly one level. |
| PRD-28 | For each `supported` item of a release, find the result of each level test in the records of that release. Make sure that each result is a pass. |
| PRD-29 | Examine the list of a release in which one item of the first complete case is `experimental`. Make sure that no item outside that case is `supported`. |
| PRD-30 | Open each control of the window and each list of the CLI that offers an item. Make sure that each `experimental` item has the word. |
| PRD-31 | Add a new project with no settings. Make sure that its default harness is `supported`. |
| PRD-32 | Let a scripted orchestrator select an `experimental` harness for a task. Make sure that the controller refuses. Permit the harness in the project settings. Make sure that the task starts. |
| PRD-33 | Examine the record of the real-model test. Make sure that the requests went to the address of the model service and that no stand-in answered. |
| PRD-35 | Compare the status page with the list of the procedure for PRD-27. Make sure that each item is there with its level, a date and a result. |
| PRD-41 | Examine the records of a release. Make sure that the real-model test has a result for the revision of that release. Make sure that the level tests of the git host also have one. Make sure that each record names the person who did the test. |
| PRD-47 | Examine the records of the procedure for PRD-41. Make sure that the requests went to the real services. Make sure that each account belongs to the project owner. |
| PRD-42 | Read the text of a release and its license. Make sure that the two name the MIT license and no other license for Mindhead. |
| PRD-43 | Get a release from the release location and do each use case of table 2. Make sure that no step asks for a payment to the project or for a license key. |
| PRD-44 | Read the license notice of a release. For each external part that the release contains, compare its license with the conditions for distribution with an MIT product. Make sure that each license permits it. |
| PRD-45 | List the downloads of each image build. For each external part, read the terms of its maker. Make sure that they let a person download and use the part. |
| PRD-46 | In each client, select a model service, a git host and a remote host. Make sure that each client tells each time that Mindhead does not include the costs. |
| PRD-36 | For each use case, read the specifications that table 7 names. Make sure that each step of the example has a requirement in one of them. |
