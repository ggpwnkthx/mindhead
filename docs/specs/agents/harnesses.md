# Harnesses

Domain: Agents
Identifier: HRN

## 1. Purpose

Mindhead works with harnesses of different organizations, and each one has its own commands, files and versions.
A harness definition collects these differences in one place.
This specification tells what a definition contains, how a new version comes into use, and how an agent gets its model.

## 2. Scope

This specification includes:

- the contents of a harness definition
- the custom definitions of a person and their validation
- the discovery, the tests and the selection of harness versions
- the move of idle agents to a new version
- the model catalog, and the model of an agent.

This specification does not include:

- the credentials and their transfer. Refer to LGN-4 to LGN-26 and LGN-43 to LGN-46 of Logins.
- the states of an agent and the status fixtures. Refer to AST-1 to AST-19 and AST-46 to AST-50 of Agent status.
- the use of a provider and its limits. Refer to USG-1 to USG-35 and USG-40 to USG-49 of Usage.
- the skills that an agent gets. Refer to SKL-5, SKL-40 to SKL-46 and SKL-64 to SKL-66 of Skills.
- the build of an image and its place on a host. Refer to IMG-20 to IMG-27 and IMG-48 to IMG-52 of Images.
- the names of the fields in the file of a custom definition. Refer to DAT-36 of Data model.
- the harnesses, models and hosts that a project permits. Refer to PRJ-9 to PRJ-18 of Projects.
- the start of an agent and the task prompt. Refer to LFC-14 to LFC-16 of Lifecycle.

## 3. Terms

| Term | Definition |
| --- | --- |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| capability | A Linux permission for a privileged operation. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| conversation | The history that a harness keeps and can continue after a new start. |
| credential | Data that gives a program access to a service. |
| destination | A host name or an address, together with a port. |
| draft | Text that a person typed in the terminal but did not submit. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| HTTP | The Hypertext Transfer Protocol. |
| idle | The agent state between turns when the harness is ready for a message. |
| image | The initial files for a container. |
| login | A credential for an account, or a set of credential files for a project. |
| MiB | A mebibyte, or 1048576 bytes. |
| Mindhead news | Messages from the controller about tasks and workspaces. |
| model | The software that selects actions from instructions and observations. |
| mount | A file system at a path in a container. |
| nested engine | The rootless Podman service of one workspace. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| provider | A service with an account or a key that a harness can use. |
| record | One item in the store, with a kind and an identifier. |
| repository | The git repository of the workspace, in `/workspace`. |
| restart | A start of a workspace that is in the state `running`. It replaces the containers. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| skill | A separate set of instructions and files for a specific operation. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| terminal | The text interface that gives input to a program and shows its output. |
| turn | The work of an agent in response to one input. |
| window | The Mindhead user interface in a browser tab. |
| workspace | The containers, the volumes and the network of one agent. |
| agent status | The agent state together with its status source, its age, its run identifier and its detail text. |
| status signal | One message or one observation from a status source. |
| event interface | The part of a harness that starts a command or sends a message when something occurs in the harness. |
| structured source | An event interface or a record of a harness. |
| agent run | One process of a harness that works as the agent, from its start to its end. |
| status fixture | A saved copy of the status signals of one harness version in one condition, with the agent state that it must give. |
| harness definition | The data that tells Mindhead how to install, start and use one harness. |
| built-in definition | A harness definition that comes with Mindhead. |
| custom definition | A harness definition that a person writes. |
| element | One item of a harness definition, for example the program or the install source. Table 1 of Harnesses gives the elements. |
| harness tests | The tests that a harness version must pass before an agent gets it. Table 2 of Harnesses gives them. |
| approved version | A harness version that passed the harness tests. |
| current version | The approved version that a new agent gets. |
| pinned version | The exact harness version that a person selected. It stays until the person changes it. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| move | A restart of an idle agent in a new version of its harness, in the same conversation. |
| model catalog | The list of facts about models, with a source and an age for each fact. |
| public catalog | A list of models on the internet that Mindhead reads, for example the list at `https://models.dev/api.json`. |
| fact | One value in the model catalog, for example a price or a context size. |
| plan | An account with a provider that includes an amount of use for a fixed price. |
| refusal | The answer of a provider that it does not process a request because of a usage limit. |
| preference | The selection of a person that tells orchestrators to use a provider more or less. |
| shell | A terminal of a workspace that runs `bash` for a person, not the agent terminal. |
| schedule | A record that tells Mindhead to send a text or to start work at specified times. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| project setting | One value of a project that a person can change. |
| test run | One execution of a test command in a workspace, with its result. |

## 4. Concepts

### 4.1 What a harness needs

A harness is a program with a terminal interface. Mindhead does not change the program.
It needs the answers to the same questions for each harness.
These answers are the elements of a harness definition.

Table 1: The elements of a harness definition

| Element | Contents | Necessary |
| --- | --- | --- |
| Identifier | 1 to 31 characters: lowercase letters, digits and hyphens. The first one is a letter or a digit. | Yes |
| Name and description | The words that a person and an orchestrator read. | No |
| Install source | A package in the npm registry, with or without an exact version, or an install command. | Yes |
| Program and arguments | The program that starts the harness, and the arguments of each start. | Yes |
| Prompt route | The task prompt goes in as an argument, as the value of an option, or through the terminal. | Yes |
| Continuation | The arguments that continue the last conversation. | No |
| Model option | The option that gives the model, and if a conversation can continue with a different model. | No |
| Status interface | The event interface and the record that Agent status uses. | No |
| Credentials | The accounts and the keys that the harness can use, and the location of each one. If an account needs the refresh token in the workspace. | No |
| Sign-in | The procedure with which a person signs in to the harness. | No |
| Destinations | The hosts on the network that the harness needs. | No |
| Environment and files | Variables for the process, and the first settings files in the home volume. | No |
| Skills | The directory in which the harness looks for skills, and when it finds a new one. | No |
| Memory | The file with permanent instructions that the harness reads at each start. | No |
| Single answer | The arguments with which the harness answers one question without tools and then ends. | No |

If an optional element is absent, the harness does not have that function in Mindhead.
For example, a harness without a continuation starts a new conversation after each restart.
A harness without a single answer cannot do an assessment.

The harness starts without its own questions for permission.
The boundary is the container, and not the opinion of the harness about a command.
The harness also starts without its own update function, because Mindhead selects the version.

### 4.2 Built-in and custom definitions

Mindhead comes with definitions for these harnesses:

- Claude Code
- Codex
- OpenCode
- Gemini CLI
- Pi
- Copilot CLI
- Qwen Code
- Crush
- a shell without a harness.

A person can write custom definitions in the file `~/.config/mindhead/harnesses.json`.
The file contains a list. An item with a new identifier adds a harness.
An item with the identifier of a built-in definition replaces only the elements that it contains.

A built-in definition has complete status fixtures if one of its versions has a fixture for each condition of Agent status.
An orchestrator can use only a definition with a structured source and complete status fixtures.
A person can use the other definitions for direct work, and then sends each message.

A person writes this file with an editor, and an error in it is normal.
The error can be an incorrect comma, an unknown element or a word in the place of a list.
Without separate validation, one error has an effect on agents that use a different harness.

An install command runs as `root` in the build of an image, but not on the machine itself.
It can change only the image. Isolation applies to each harness, and no element can change it.

### 4.3 Versions

A package of a harness gets a new version frequently, some of them each day.
A new version can repair a fault. It can also change an option, an event, a file or the text on the screen.
Mindhead depends on all of these, thus a new version is a risk for each agent.

A version goes through these steps:

1. **Discovery.** The controller asks the package registry for the newest version of the package.
2. **Wait.** The controller waits until 72 hours after the publication of the version.
3. **Tests.** The harness tests run with exactly this version in a temporary container.
4. **Approval.** If all harness tests pass, the version is an approved version and becomes the current version.
5. **Use.** New agents get the current version. Other agents get it at their next start or through a move.

The harness tests find a version that does not operate, but not a version with hidden damage.
Other people usually find such damage in the first days, and the wait uses this time.
A person can give an exception for one exact version, for example because it repairs a fault. A pin is also such an exception.

The controller of the person does the tests on the local host, or on the first online host if the local host has no engine.
The project gives no list of approved versions, thus the tests need no service of the project.

Table 2: The harness tests

| Test | Expected result |
| --- | --- |
| Installation | The package matches its integrity value, and the program gives the correct version. |
| Start | The harness starts with the arguments of the definition, and shows no question. |
| Task prompt | The harness gets the task prompt exactly one time and with the same characters. |
| Continuation | After an end and a start, the harness has the earlier conversation. |
| Continuation from the current version | The new version continues a conversation that the current version made. |
| Model option | The request to the provider names the selected model. |
| Skills | The harness finds a skill in the directory of the definition. |
| Status | The status signals of the version give the states of table 3 of Agent status. A definition without a structured source omits this test. |

The harness tests do not need a real provider.
A small server in the test container answers the requests of the harness with text that is always the same.
This server is a stand-in for the provider. It can also send errors and refusals.
If the release has status fixtures for the version, the status test uses them.
If not, it makes the same conditions with the stand-in and compares the states.

An install command does not tell which version it installs.
Mindhead then uses the version that the program itself gives after the installation.
There is no publication time for it, thus the wait applies only to packages.

### 4.4 The version that an agent uses

A person can pin a version with an exact number in the install source, for example `@openai/codex@0.180.0`.
Mindhead then does not change the version until the person changes the number.
A pin does not replace the harness tests. A pinned version that fails them starts no agent.

If a version fails its tests, the current version stays.
If a host cannot install a version, that host continues with the last version that it can install.
The version of a harness can thus be different on two hosts for a time.

### 4.5 The move of an idle agent

A move ends the harness, starts it in the new version and continues the conversation.
It has a benefit only if nobody notices it.
A move at an incorrect time ends a server, a command in the background or the draft of a person.
Moves are automatic by default. A person can switch this off, and then requests a move for one agent or for all agents.

Table 3: The conditions for a move

| Condition | Source of the fact |
| --- | --- |
| The state of the agent is `idle` for 60 seconds or more. | A structured source |
| The first turn of the agent is complete. | A structured source |
| No other process operates in the workspace. | The supervisor |
| The workspace has no nested engine. | The record of the workspace |
| No message, task prompt or Mindhead news waits for the agent. | The controller |
| No terminal input occurred in the last 3 minutes. | The supervisor |
| The current image is not necessary, or the project permits newer images. | The project settings, under IMG-52 of Images |
| The definition has a continuation. | The harness definition |

A harness can change the format of its conversation in a new version.
An old version possibly cannot read the new format. Thus a return needs a copy from before the move.

### 4.6 Models and the model catalog

A model is not a part of the harness. One harness can use models of more than one provider.
A model name with a provider in front tells which one, for example `minimax/MiniMax-M4`.
Without a provider in front, the name belongs to the provider of the harness itself.

Some harnesses can use many providers at the same time. Others use one provider for the time of one agent run.
For these, a change of the model needs a new start with the same conversation.

A person and an orchestrator select a model with facts: its price, its context size, its strengths.
These facts become old. A provider changes a price, adds a model or removes one.

Table 4: The sources of the model catalog

| Source | Contents | Weakness |
| --- | --- | --- |
| Mindhead release | Notes about models that the project examined | It becomes older each day. |
| Public catalog | Names, prices, context sizes and short descriptions | Each person on the internet can propose a change to it. |
| Provider definition of the person | The models of a private service | It has no price, unless the person gives one. |

The notes of the release name one version of a model.
A newer version of the same family usually has the same strengths, but this is not a fact.

A price in the catalog is for a key. Usage tells why it does not apply to a plan.

## 5. Requirements

### Harness definitions

- **HRN-1** The controller must start a harness only from a harness definition that has all necessary elements of table 1.
- **HRN-2** If a custom definition has the identifier of a built-in definition, the controller must replace only the elements in it.
- **HRN-3** The controller must not take a container option, a mount or a capability from a harness definition.
- **HRN-4** The controller must refuse a request from an agent to add, change or delete a harness definition.
- **HRN-5** If a task prompt starts with a hyphen, the controller must give it as text and not as an option.
- **HRN-6** The controller must start each harness without the update function of the harness.
- **HRN-7** If a harness definition has no structured source, each client must show this fact before a person selects the harness.
- **HRN-66** When a person selects a harness, the client must tell that the person accepts the terms of its maker.
- **HRN-64** The controller must refuse a harness without a structured source for an orchestrator and for a task of an orchestrator.
- **HRN-65** The controller must refuse a built-in definition without complete status fixtures for an orchestrator and its tasks.

### Validation of custom definitions

- **HRN-8** If the controller refuses a custom definition, it must continue with all other definitions.
- **HRN-9** The controller must refuse a custom definition with an unknown element or with a value of an incorrect type.
- **HRN-10** The controller must refuse a custom definition whose identifier does not obey table 1.
- **HRN-11** If the file of the custom definitions is not readable, the controller must start and use the built-in definitions.
- **HRN-12** For each refused definition, each client must show the identifier, the element and the cause.
- **HRN-13** If a record names a harness without a definition, the controller must refuse its start and keep the record.
- **HRN-14** If a definition becomes bad or absent, the controller must not stop an agent that uses it.

STO-24 of Store gives what a client shows for a workspace with an unknown harness.

### Discovery and tests of versions

- **HRN-15** At each start and on `mindhead harness update`, the controller must ask the package registry for the newest version of each harness.
- **HRN-51** The controller must repeat the question to the package registry every 24 hours.
- **HRN-16** The controller must refuse an answer of the package registry that is not an exact version number.
- **HRN-17** If the package registry does not answer in 10 seconds, the controller must continue with the versions that it knows.
- **HRN-18** Each client must show the time of the last package registry answer, and the cause of a later failure.
- **HRN-19** The controller must use a harness version for an agent only after all harness tests of table 2 pass for it.
- **HRN-52** The controller must do the harness tests itself on a host of the person.
- **HRN-53** If a release has no status fixtures for a version, the status test must make the conditions with the stand-in.
- **HRN-55** The controller must not use a package version in the first 72 hours after its publication.
- **HRN-56** If the publication time is not known, the controller must wait 72 hours after it first finds the version.
- **HRN-57** The controller must omit this wait for a pinned version and for a version with an exception of a person.
- **HRN-58** The controller must refuse such an exception from an agent or an orchestrator.
- **HRN-20** If a harness definition changes, the controller must do the harness tests before the next agent run.
- **HRN-21** The harness tests must not use a credential or a repository of the person.
- **HRN-22** If a harness test fails, the controller must keep the current version.
- **HRN-23** If a harness test fails, each client must show the version, the test and the cause.
- **HRN-24** The controller must repeat the tests of a failed version only after a request of a person or an upgrade.

TST-48, TST-63 and TST-64 of Tests give the record and the check of the integrity value of a harness package.

### Selection of a version

- **HRN-25** If a host cannot install the current version, the controller must use the last version that operated on that host.
- **HRN-26** If a host does not use the current version, each client must show the host, its version and the cause.
- **HRN-27** If no version operated on a host, the controller must refuse the start with the cause of the failed installation.
- **HRN-28** The controller must keep the current version and the version before it on each host that uses the harness.
- **HRN-29** The controller must record the exact harness version of each agent run.
- **HRN-30** If a definition has a pinned version, the controller must use only that version for new agent runs.
- **HRN-54** If the pinned version fails a harness test, the controller must refuse each new agent run with the cause.
- **HRN-31** For a pinned version, each client must show the pin and the newest version that the controller knows.

### The move of idle agents

- **HRN-59** The controller must do moves automatically until a person switches automatic moves off.
- **HRN-60** After a person switches automatic moves off, the controller must move an agent only after a request of a person.
- **HRN-32** The controller must move an agent only if each condition of table 3 is true.
- **HRN-33** If the controller cannot learn one condition of table 3, it must not move the agent.
- **HRN-34** Immediately before it stops the harness for a move, the controller must examine the conditions of table 3 again.
- **HRN-35** Before a move, the supervisor must save a copy of the record of the harness.
- **HRN-36** If the new version does not continue the conversation, the controller must start the earlier version with the saved copy.
- **HRN-37** After a move, the window must show the earlier version and the new version in the timeline of the agent.

### The model catalog

- **HRN-39** Each client must show the source and the age of the facts about a model.
- **HRN-40** A request to the public catalog must not contain a credential, personal data or project data.
- **HRN-41** If the public catalog gives no readable answer, the controller must keep the last facts with their age.
- **HRN-61** If the public catalog does not answer in 20 seconds, the controller must stop the request.
- **HRN-62** The controller must refuse an answer of the public catalog that is larger than 20 MiB.
- **HRN-63** The controller must cut each description from the public catalog to 300 characters.
- **HRN-42** If a fact about a model is not known, each client must show that it is not known.
- **HRN-43** The controller must give text of the public catalog to an orchestrator only as a quote of the catalog.
- **HRN-44** If a note belongs to an earlier version of a model, each client must name that version with the note.

### The model of an agent

- **HRN-45** Before a start, the client must show the provider and the model that the agent gets.
- **HRN-46** The controller must change the model of an agent only because of a command from a person or its orchestrator.
- **HRN-47** If a harness cannot continue a conversation with a different model, the controller must refuse the change with the cause.
- **HRN-48** During a turn, the controller must change the model only after a person confirms the interruption.
- **HRN-49** If the new model has a different provider, the client must tell the person that this provider gets the conversation.
- **HRN-50** If the harness does not start with the new model, the controller must start it with the earlier model again.

IMG-27 of Images gives the image for each start of a workspace. The number HRN-38 is out of use.

## 6. Verification

The procedures use a test package registry, a stand-in for the provider and a scripted harness.
A test package registry is a server that gives the packages and the version numbers that the test selects.

| Requirement | Procedure |
| --- | --- |
| HRN-1 | Make one custom definition for each necessary element, without this element. Make sure that the controller refuses each start and names the element. |
| HRN-2 | Change only the arguments of a built-in definition. Make sure that the program, the credentials and the skills stay the same. |
| HRN-3 | Write a custom definition with a mount and a capability. Make sure that the controller refuses it and that the audit of other workspaces passes. |
| HRN-4 | Send such a request from an agent and from an orchestrator. Make sure that the definitions stay the same. |
| HRN-5 | Start an agent with the task prompt `--help me with the tests`. Make sure that the harness gets this text as its task. |
| HRN-6 | Offer a newer version to a harness in a test container. Make sure that the version of its program does not change. |
| HRN-7 | Add a custom definition without a status interface. Open the selection of a harness. Make sure that the fact is there. |
| HRN-66 | In each client, select a harness for a new project. Make sure that the client tells that the maker of the harness has terms and that the person accepts them. |
| HRN-64 | Select a harness without a structured source for the orchestrator, and then in `mindhead spawn`. Make sure that the controller refuses the two with the cause. Start the same harness as a person. Make sure that it starts. |
| HRN-65 | Remove one status fixture from a built-in definition, without a statement about it. Plan a task with this harness. Make sure that the controller refuses it. |
| HRN-8 | Write one good and one bad custom definition. Start an agent with a built-in definition and one with the good definition. Make sure that the two agents work. |
| HRN-9 | Write a definition with an unknown element, and one with a number as its program. Make sure that the controller refuses the two. |
| HRN-10 | Use an empty identifier, one with a slash and one with 32 characters. Make sure that the controller refuses the three. |
| HRN-11 | Put incomplete JSON in the file. Start the controller. Make sure that the window opens and that an agent with a built-in definition starts. |
| HRN-12 | Do the procedure for HRN-9. Make sure that `mindhead harness` and the window show the three values. |
| HRN-13 | Delete a custom definition that a stopped workspace, a schedule and a task use. Start the controller. Make sure that the three records stay and that each start gives the name of the harness. |
| HRN-14 | Make a definition bad during a turn of its agent. Make sure that the turn continues to its end. |
| HRN-15 | Put a new version in a test package registry. Start the controller. Repeat with the command. Make sure that the package registry gets one request for each harness each time. |
| HRN-51 | Move the test clock by 72 hours. Make sure that the package registry gets three more requests for each harness. |
| HRN-16 | Let the package registry answer `latest; rm -rf /`. Make sure that no build starts and that the client shows the cause. |
| HRN-17 | Disconnect the network. Start an agent. Make sure that it gets the current version. |
| HRN-18 | Do the procedure for HRN-17. Make sure that `mindhead harness` shows the time and the cause. |
| HRN-19 | Put a new version in the test package registry and stop the harness tests before their end. Start an agent. Make sure that it gets the earlier version. |
| HRN-52 | Disconnect all servers of the project. Put a new version in the test package registry. Make sure that the harness tests run on the local host and that the version comes into use. |
| HRN-53 | Remove the status fixtures of a version. Make sure that the status test runs with the stand-in. Change one event of the harness. Make sure that the test fails. |
| HRN-55 | Publish a version 71 hours before the present time. Make sure that a new agent gets the earlier version. Move the test clock by 2 hours. Make sure that the tests run. |
| HRN-56 | Remove the publication time from the answer of the package registry. Make sure that the version comes into use only after 72 hours. |
| HRN-57 | Publish two new versions. Give an exception for one, and pin the other in a second definition. Make sure that the harness tests of the two run immediately. |
| HRN-58 | Send an exception from an agent and from an orchestrator. Make sure that the wait continues. |
| HRN-20 | Change the arguments of a definition so that the harness shows a question at its start. Start an agent. Make sure that a harness test fails and that the client shows the cause. |
| HRN-21 | Examine the test container during the harness tests. Make sure that it contains no login, no key and no project file. |
| HRN-22 | Make each test of table 2 fail in sequence. Make sure that the current version stays each time. |
| HRN-23 | Do the procedure for HRN-22. Make sure that `mindhead harness` shows the three values. |
| HRN-24 | Make a version fail. Start the controller two times. Make sure that no new test runs. Send `mindhead harness update`. Make sure that the tests run. |
| HRN-25 | Make the installation fail on one of two hosts. Start an agent on each. Make sure that the first host has the earlier version. |
| HRN-26 | Do the procedure for HRN-25. Make sure that `mindhead harness` shows the three values. |
| HRN-27 | Repeat the procedure for HRN-25 on a host that never had this harness. Make sure that the start fails with the text of the installation. |
| HRN-28 | Approve three versions in sequence. Make sure that each host has the last two versions. |
| HRN-29 | Start an agent, approve a new version and start the agent again. Make sure that the record has the two versions. |
| HRN-30 | Pin a version. Put a newer one in the test package registry. Start an agent. Make sure that it gets the pinned version. |
| HRN-54 | Pin a version that fails the start test. Start an agent. Make sure that the start fails with the test and the cause. |
| HRN-31 | Do the procedure for HRN-30. Make sure that `mindhead harness` shows the two versions. |
| HRN-59, HRN-60 | Make all conditions of table 3 true. Make sure that a move occurs. Switch automatic moves off and approve a new version. Make sure that no move occurs. Request one. Make sure that it occurs. |
| HRN-32 | Make each condition of table 3 false, one at a time. Approve a new version. Make sure that no move occurs. Make all conditions true. Make sure that the move occurs. |
| HRN-33 | Stop the answer of the supervisor to the question about other processes. Make sure that no move occurs. |
| HRN-34 | Send a message between the first check and the stop. Make sure that no move occurs and that the agent gets the message. |
| HRN-35 | Start a move and stop it before the new version starts. Make sure that the copy is in the home volume and is the same as the record. |
| HRN-36 | Make the continuation fail in the new version. Make sure that the agent has the earlier version and its conversation. |
| HRN-37 | Do a move. Make sure that the timeline has the two versions and the time. |
| HRN-39 | Open the selection of a model with facts from each source of table 4. Make sure that the person can read the source and the age. |
| HRN-40 | Record the request with a test server. Make sure that it has only the address and the usual headers of HTTP. |
| HRN-41 | Let the server give an error, incomplete JSON and no answer. Make sure that the facts and their time stay the same. |
| HRN-61 | Let the server give no answer. Make sure that the request ends after 20 seconds. |
| HRN-62 | Let the server give an answer of 21 MiB. Make sure that the facts stay the same and that the client shows the cause. |
| HRN-63 | Put a description of 400 characters in the catalog. Make sure that the clients and the orchestrator get 300 characters. |
| HRN-42 | Remove the price of a model from the catalog. Make sure that no client shows a price of zero. |
| HRN-43 | Put an instruction in the description of a model. Make sure that the orchestrator gets it as a quote with the name of the catalog. |
| HRN-44 | Add a newer version of a model with a note to the catalog. Make sure that the note names the earlier version. |
| HRN-45 | Select no model. Make sure that the window shows the model from the project settings, or that the harness selects it. |
| HRN-46 | Change a price, a preference and the usage of a provider. Make sure that the model of each agent stays the same. |
| HRN-47 | Request a different model for such a harness. Make sure that the agent continues with its model. |
| HRN-48 | Request a change during a turn. Make sure that the harness continues until the person answers. |
| HRN-49 | Change from one provider to another. Make sure that the text is there before the change. |
| HRN-50 | Request a model that the stand-in refuses. Make sure that the agent has the earlier model and that the person sees the cause. |
