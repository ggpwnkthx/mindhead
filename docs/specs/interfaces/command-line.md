# Command line

Domain: Interfaces
Identifier: CLI

## 1. Purpose

A person can control Mindhead from a terminal, also on a machine without a browser.
A script can use the same commands, and thus needs answers with a fixed form.
This specification gives each command, the selection of its object and the form of its result.

## 2. Scope

This specification includes the command `mindhead` on the machine of the person: its catalog, the selection of objects, the output and the confirmations.

This specification does not include these subjects:

- the behavior of each operation. The last column of the catalog names the specification.
- the command `mindhead` in a workspace. Refer to AGC-1 to AGC-45 of Agent command.
- the calls between the CLI and the server. Refer to API-10 to API-17 and API-40 of Server interface.
- the installation and the start of the program for the first time. Refer to INS-1 to INS-13 of Installation.
- the pages of the window. Refer to NAV-7 and NAV-39 of Navigation.

## 3. Terms

| Term | Definition |
| --- | --- |
| CLI | The `mindhead` command on the machine of the person. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| window | The Mindhead user interface in a browser tab. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| project | A repository source and the settings for the workspaces that use it. |
| SSH | Secure Shell, a protocol for access to a remote machine. |
| engine | Podman or Docker on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| goal | The result that the person wants for a project. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| attempt | One start of an agent for a task, also if the start fails. |
| terminal | The text interface that gives input to a program and shows its output. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| queue entry | One message in a message queue, with its position and delivery data. |
| revision | A value that identifies a version of the state. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| index | The git data that contains the staged files. |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. |
| login | A credential for an account, or a set of credential files for a project. |
| provider | A service with an account or a key that a harness can use. |
| skill | A separate set of instructions and files for a specific operation. |
| forward | The local port that leads to a port of a workspace. |
| JSON | JavaScript Object Notation, a text format for data. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| saved work | A snapshot that is in the mirror. |
| report | The message in which an agent gives its result. |
| volume | A file system that the engine manages and keeps when a container stops. |
| store | The database in which the controller keeps its records. |
| repository | The git repository of the workspace, in `/workspace`. |
| working tree | The files of the repository on the disk, without the data of git. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| remote object | An object that the controller cannot read or change directly, for example a host, a container, a workspace, a git host or a provider. |
| use case | A result that a user gets from the product, with a short example. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| secret value | A credential, a secret, the server token or a sign-in code. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| local port | The port of a forward on the machine of the person. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| workspace port | A port on which a program in a workspace listens. |
| device permission | The decision of a person that a workspace or a project can use a serial device. |
| secret range | The workspaces that can get a secret: those of one project, or those of all projects. |
| saved command | One line for the shell that a person keeps and starts in a workspace. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |
| workspace examination | The set of reads that give the condition of one workspace when a person asks for it. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| dependency | A task that must be `done` before a different task can start. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| undo point | The checkpoint that the supervisor makes immediately before a restore. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |
| failed snapshot | An operation that did not give a snapshot. |
| demo mode | The mode that uses sample data for the product. |
| control character | A character that can change how a terminal or display shows text. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| input authorization | The permission of a person for input at a harness prompt. |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| project setting | One value of a project that a person can change. |
| harness tests | The tests that a harness version must pass before an agent gets it. Table 2 of Harnesses gives them. |
| product version | The version number of a release, in the form `MAJOR.MINOR.PATCH`. |
| current image | An image with the name that the present build inputs give. |
| current version | The approved version that a new agent gets. |
| usage figure | One value that tells how much of a plan or of a balance is used or available. |
| pinned commit | The commit of a public repository that Mindhead reads until a person requests an update. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |

## 4. Concepts

### What the CLI does

The CLI is a client of the server, the same as the window. It has no data of its own.
For most commands, it finds the server, sends one or more calls and prints the answer.

The CLI finds the server through the server contact file under CMP-21 of Components.
The file can be old. The controller can also be active but too busy to answer.
If the CLI starts a second controller in that case, two programs can write to one store.
Thus the CLI starts a server only after proof that no controller has the store.
The exclusive write access of STO-25 and STO-26 of Store gives this proof.

A command has the form `mindhead <command> <arguments> <options>`.
An argument names an object or gives a text. An option starts with `--` and changes the operation.

### Selection of an object

A person types a name and not an identifier. The CLI must find exactly one object for it.

For a workspace, the CLI uses this sequence:

1. The identifier or the full name of a workspace.
2. The start of a name, if only one workspace has a name with this start.

For a project, the CLI uses this sequence:

1. The identifier or the full name of a project.
2. The full name without a difference between capital letters and small letters, if only one project agrees.

If two objects agree in the same step, the CLI changes nothing and names the two objects.
A command that needs a workspace never selects one by itself.

The commands `new`, `tasks` and `orchestrate` can find the project from the present directory:

1. The option `--project` has priority.
2. The CLI looks for the project whose source is the root directory of the present repository.
3. The CLI looks for the project with the origin address of the present repository.
4. If the directory has no repository, and there is only one project, the CLI uses this project.

A failure of `git` in this search is different from the answer that there is no repository.
After a failure, the CLI cannot know that the present directory belongs to a different project.
It thus asks for `--project`. An agent in the incorrect project can cost work and money.

For a secret, there is no such search. Without `--project`, the secret range is all projects, and the CLI tells this.

### The catalog

Tables 1 to 7 give each command. Square brackets show an optional part, and a slash between two values shows a selection.

Table 1: Start, examination and hosts

| Command | Effect | Rules |
| --- | --- | --- |
| `mindhead [--tab]` | Starts the server if none runs. Opens the window in a browser of its own, or in a tab. | CMP-11 of Components |
| `serve [--port n] [--listen address]` | Starts the server without a window. | CMP-11 of Components, THR-8 of Threat model |
| `serve --demo [--port n]` | Starts demo mode. | DMO-1 to DMO-4 of Demo mode |
| `status` | Lists the hosts, the projects and the workspaces with their states. | ENG-28 of Engine results |
| `doctor [host] [--deep]` | Examines a host. With `--deep`, starts test containers there. | HST-27 to HST-33 of Hosts, DGN-25 of Diagnostics |
| `host add <SSH target> [--name] [--port] [--identity file] [--engine podman/docker]` | Adds a host. | HST-2 to HST-9 of Hosts |
| `host set <host> [--name] [--engine] [--logins on/off]` | Changes the name, the engine or the login policy. | HST-15 and HST-40 of Hosts, LGN-17 and LGN-40 of Logins |
| `host login <host> [--workspaces n]` | Opens shared connections, with the questions of `ssh` in the terminal. | HST-34 to HST-38 of Hosts |
| `host rm <host>` | Forgets a host that is not in use. | HST-49 and HST-50 of Hosts |
| `prune [host]` | Removes old Mindhead objects that no workspace uses. | IMG-34 to IMG-38 of Images |

Table 2: Projects, orchestration and tasks

| Command | Effect | Rules |
| --- | --- | --- |
| `project add <address or directory> [--name] [--host] [--harness]` | Adds a project. | PRJ-1 to PRJ-8 of Projects |
| `project set <project> <options>` | Changes project settings. Table 1 of Projects gives the options and their values. | PRJ-9 to PRJ-16 of Projects |
| `project rm <project> [--agents]` | Removes a project. With `--agents`, removes its workspaces first. | PRJ-41 to PRJ-50 of Projects |
| `orchestrate ["<goal>"] [--project]` | Starts the orchestrator of the project, or sends it a goal. | SUP-1 of Supervision |
| `orchestrate --issue <numbers>` | Gives up to 10 issues of the git host as goals. | GIT-45 of Git flow |
| `orchestrate --pause`, `orchestrate --resume` | Stops new starts, or permits them and renews the start limit. | SUP-15 to SUP-18 of Supervision |
| `orchestrate --reset` | Replaces an orchestrator that has no work, after a save of its work. | SNP-24 of Snapshot |
| `orchestrate <settings>` | Changes the limits for the agents. The list below this table gives the options. | PRJ-9 of Projects |
| `tasks [--project] [--now] [--wide]` | Shows the plan with dependencies. `--now` adds the activity, and `--wide` adds locations and attempts. | SUP-20 and SUP-22 of Supervision |
| `tasks --problems` | Shows only the tasks whose record and workspace disagree. | SUP-24 of Supervision |

These options of `orchestrate` change the settings:

- `--harness` and `--model` for the orchestrator itself
- `--agents` and `--models` for the harnesses and the models of its agents
- `--hosts` and `--at-once` for the hosts and the number of agents at one time
- `--public-skills` with `off`, `ask` or `allow`, and `--assess-skills` with `on` or `off`.

Table 3: Workspaces

| Command | Effect | Rules |
| --- | --- | --- |
| `new "<task>" [--project] [--host] [--harness] [--model] [--name] [--base branch] [--skill]` | Starts a new agent for a task prompt. | T1 of Lifecycle, HRN-45 of Harnesses |
| `new --issue <number>`, `new --template <name> --set <field>=<value>` | Starts a new agent for an issue, or with the text of a template. | GIT-45 of Git flow, TPL-10 to TPL-16 of Prompts |
| `model [workspace] [model]` | Lists the models, or changes the model of an agent. The value `default` lets the harness select. | HRN-46 to HRN-50 of Harnesses |
| `ls [--now] [--archived]` | Lists the workspaces, or those with the archived mark. | NAV-30 of Navigation |
| `pin <workspace>`, `unpin <workspace>` | Puts a workspace first in the lists, or not. | CLI-17 |
| `stop <workspace>`, `start <workspace>` | Stops the containers and keeps the volumes. Starts them again. | LFC-10 to LFC-16 of Lifecycle |
| `restart <workspace> [--force]` | Replaces the containers with new ones from the current image. | LFC-13 of Lifecycle, IMG-32 of Images |
| `archive <workspace>`, `unarchive <workspace>` | Stops the workspace and sets the archived mark. Removes the mark. | Section 4.10 of Lifecycle |
| `rm <workspace>` | Removes a workspace after a snapshot. | SNP-17 to SNP-26 of Snapshot |
| `attach <workspace> [--shell]` | Connects the terminal of the person to the agent terminal or to a shell. `Ctrl-\` ends only the connection. | CMP-25 of Components |
| `audit <workspace>` | Does the audit again and shows each check. | DGN-32 of Diagnostics |

Table 4: Messages

| Command | Effect | Rules |
| --- | --- | --- |
| `send <workspace> "<text>" [--template name] [--set field=value] [--force]` | Sends a text immediately. | DLV-16 to DLV-20 of Delivery |
| `say <workspace> "<text>" [--queue]` | Sends a text immediately, or puts it into the message queue. | DLV-13 to DLV-15 of Delivery |
| `queue [workspace]` | Shows each queue entry with its position and the cause of its wait. | DLV-23 to DLV-26 of Delivery |
| `queue add <workspace> "<text>"` | Adds an entry at the end. | DLV-24 of Delivery |
| `queue edit <workspace> <n> "<text>"` | Changes the text at position `n`. | DLV-2 of Delivery |
| `queue move <workspace> <n> <to>` | Moves an entry. | STO-8 of Store |
| `queue now <workspace> <n>` | Sends an entry before the others. | DLV-25 and DLV-26 of Delivery |
| `queue rm <workspace> <n>`, `queue clear <workspace>` | Deletes one entry, or all entries that the CLI showed. | CLI-23, CLI-24 |
| `queue pause <workspace>`, `queue resume <workspace>` | Stops the automatic delivery of messages, or continues it. | CLI-24 |
| `template` | Lists the templates with their fields and projects. | TPL-6 of Prompts |

Table 5: Review, checkpoints, publication, ports and devices

| Command | Effect | Rules |
| --- | --- | --- |
| `run <workspace> [name]` | Lists the saved commands, or runs one in a shell of its own. | TPL-18 to TPL-24 of Prompts |
| `read <workspace> [--lines n]` | Prints the last lines of the agent terminal. | LNK-27 of Link messages |
| `search "<words>" [--project] [--workspace]` | Finds words in conversations. | SRC-1 to SRC-26 of Search |
| `diff <workspace>` | Prints the changes from the base. | REV-6 to REV-12 of Review |
| `checkpoints <workspace>`, `checkpoint <workspace> [label]` | Lists the checkpoints, or makes one. | REV-27 of Review, SNP-44 of Snapshot |
| `restore <workspace> <n> [--move-branch] [--quiet] [--force]` | Restores a checkpoint. The options also move the branch, or send no message to the agent. | SNP-33 to SNP-37 of Snapshot, REV-30 to REV-33 of Review |
| `pull <workspace> [--into directory] [--all]` | Copies one branch, or all branches, to a repository of the person. | GIT-47 to GIT-49 of Git flow |
| `publish <workspace> [--title] [--body] [--branch] [--no-pr] [--force]` | Publishes the branch, and makes a pull request unless `--no-pr` is there. | GIT-37 to GIT-43 of Git flow |
| `ports [workspace]` | Lists the workspace ports and the forwards. | PRT-2 and PRT-24 of Ports |
| `forward <workspace> [port[:local port]] [--off]` | Opens or closes a forward. Without a port, it applies to all workspace ports. | PRT-10 to PRT-23 of Ports |
| `devices` | Lists the serial devices, their states and their permissions. | DEV-5 and DEV-38 of Devices |
| `device share <device> <workspace> [--off]`, `device share <device> --project <project> [--off]` | Gives or ends a device permission. | DEV-12 to DEV-17 and DEV-39 of Devices |

Table 6: Usage, logins and secrets

| Command | Effect | Rules |
| --- | --- | --- |
| `usage [--now]` | Shows the usage figures, or asks the providers first. | USG-1 to USG-4 and USG-17 of Usage |
| `usage bias <provider> <more/less/none>`, `usage bias --reset` | Sets one preference, or sets all to `none`. | USG-36 to USG-39 of Usage |
| `login` | Lists the logins and what each one is for. | THR-30 of Threat model |
| `login <provider> [--device] [--key] [--token]` | Signs in to a provider: in a browser, with a code from a different device, or with a secret value. | LGN-3 of Logins |
| `login <address>` | Stores a token for a git host. | GIT-13 of Git flow |
| `login <name> --files <paths> [--project]` | Stores credential files for a service. | LGN-13 of Logins |
| `login add <name> --url <address> --models <models> [--speaks protocol]` | Adds a provider definition. | CLI-34 |
| `login remove <name>` | Deletes a provider definition. | CLI-34 |
| `login share <name> [--project] [--for harnesses] [--models on/off] [--off]` | Changes which projects and harnesses get a login. | LGN-13 and LGN-15 of Logins |
| `logout <name>` | Deletes a login and its copies in the workspaces. | LGN-27 of Logins |
| `secret set <name> [--project]`, `secret rm <name> [--project]` | Stores or deletes a secret. The value comes from the terminal or from standard input. | PRJ-31 to PRJ-38 of Projects |

Table 7: Skills and harnesses

| Command | Effect | Rules |
| --- | --- | --- |
| `skill` | Lists the library. | SKL-6 of Skills |
| `skill add <directory or owner/repo/name> [--name] [--project]` | Adds a skill to the library. | SKL-1 to SKL-4 and SKL-17 of Skills |
| `skill show <name>` | Prints the text and the list of files. | SKL-49 of Skills |
| `skill share <name> [--project] [--off]`, `skill rm <name>` | Changes the projects of a skill, or deletes it. | SKL-5 of Skills |
| `skill give <name> <workspace>`, `skill take <name> <workspace>` | Gives a skill to one agent, or takes it back. | SKL-42 to SKL-46 of Skills |
| `skill repo ls`, `skill repo guide` | Lists the public repositories, or explains which one to select. | SKL-12 of Skills |
| `skill repo add <owner/repo>`, `skill repo update <owner/repo>` | Pins a commit, or moves to a newer one. | SKL-8 to SKL-15 of Skills |
| `skill repo share <owner/repo> --project <project> [--off]`, `skill repo rm <owner/repo>` | Changes the projects of a repository, or removes it. | SKL-16 of Skills |
| `harness`, `harness update [name]` | Lists the harnesses and versions, or looks for new versions. | HRN-15 to HRN-24 of Harnesses |

### Output

A command has two outputs. Standard output has the result, and standard error has messages for the person.
A script can then read the result without the messages.
By default, the CLI prints a table for a person. In program mode, it prints JSON.
A table can get a new column in a new release. The field names of the JSON stay the same.

The exit code tells a script if the operation occurred. The code 0 has only one meaning: success.
ENG-1 of Engine results gives the three results. The CLI has one more condition for a message, a delay.
The message is then in the message queue, and the agent did not get it yet.

Table 8: The words of the CLI for one message

| Condition | What the CLI tells |
| --- | --- |
| Success | The agent got the message. |
| Delay | The message is in the message queue, with its position and the cause of the wait. |
| Failure | The message did not go to the agent, with the cause and the next step. |
| Not known | The CLI cannot tell if the message arrived. The person must look at the terminal before a new try. |

If the connection breaks, the CLI sends the call again with the same operation identifier.
API-16 of Server interface tells how the controller then prevents a second effect.

### Confirmation and force

Some commands delete data or replace work. The CLI first asks the controller for the effect.
It shows the exact objects, for example the workspaces, the omitted items and the commits.
The person then answers. Between the question and the answer, the effect can change, for example because of a new commit.
The controller then refuses the operation under API-45 of Server interface, and the CLI shows the new effect.

The option `--force` has a different meaning for each command:

- For `send`, it is an input authorization for the present harness prompt under DLV-16 of Delivery.
- For `restore`, it permits a restore during a turn of the agent.
- For `restart`, it permits the end of the processes that the CLI named.
- For `publish`, it permits the replacement of the commits that the person saw under GIT-40 of Git flow.
- For `rm`, open item 4 gives the options.

It never gives a general permission to delete work. SNP-18 to SNP-22 of Snapshot give the rules for a loss confirmation.

### Secret values and text from outside

Other programs on the machine can read the arguments of a process. The shell also keeps them in its history.
Thus a secret value never comes as an argument. The CLI asks for it, or reads it from standard input.

An agent can write characters that change the display of a terminal, for example to hide a line.
The CLI shows such text as a quote with its source, and with a visible sign for each control character.
In `attach`, the person sees the terminal of the agent directly. There the CLI passes the bytes without a change.

## 5. Requirements

### Selection and help

- **CLI-1** The CLI must apply the selection sequence of section 4 and refuse an absent target.
- **CLI-2** If more than one object matches, the CLI must refuse the command before it makes a change.
- **CLI-3** If a search for the project fails, the CLI must not select a project by itself.
- **CLI-4** The CLI must show the syntax and the options of a command with `help`, `--help` or `-h`, without the server.
- **CLI-5** The CLI must print its version with `--version` or `-v`.
- **CLI-6** The CLI must refuse unknown options and invalid arguments before any change.

### Start and serve

- **CLI-7** The CLI must open a window for `mindhead` or `mindhead --tab` and run `serve` without a window.
- **CLI-8** For a server operation, the CLI must use a live server, or start one after proof that none runs.

### Status and examination

- **CLI-9** The CLI must show the inventory with `status` and host diagnostics with `doctor`.

### Hosts

- **CLI-10** The CLI must register hosts with `host add` and change host options with `host set`.
- **CLI-11** The CLI must open shared connections with `host login` and forget unused hosts with `host rm`.

### Projects

- **CLI-12** The CLI must register sources with `project add` and change defaults with `project set`.

### Orchestration and tasks

- **CLI-14** With `orchestrate`, the CLI must send the goal to the orchestrator of the project and refuse more than 10 issues.
- **CLI-15** The CLI must show task states and the selected details with `tasks`.

### Workspaces

- **CLI-16** The CLI must start a workspace with `new` and list or select a model with `model`.
- **CLI-17** In the result of `ls`, the CLI must show the workspaces with a pin first.
- **CLI-18** The CLI must request the transitions of table 3 for `stop`, `start`, `restart`, `archive` and `unarchive`.
- **CLI-19** After `rm`, the CLI must print where the saved work is, or the loss that the person confirmed.
- **CLI-20** The CLI must connect to a terminal with `attach` and show the result of the audit with `audit`.

### Messages and queue

- **CLI-21** The CLI must request immediate delivery for `send` and `say` unless `say --queue` selects the message queue.
- **CLI-22** The CLI must list templates with `template` and put the values into the text for `new` and `send`.
- **CLI-23** For `queue`, the CLI must do the operations of the catalog and refuse an old position or revision.
- **CLI-24** The CLI must apply `queue pause`, `resume` and `clear` only to the selected message queue.

### Review and checkpoints

- **CLI-25** The CLI must return terminal text with `read`, conversation matches with `search` and file changes with `diff`.
- **CLI-26** The CLI must list saved commands with `run` and start a named command in a separate shell.
- **CLI-28** The CLI must list checkpoints with `checkpoints`, make one with `checkpoint` and restore one with `restore`.

### Publication

- **CLI-29** The CLI must copy branches to a local repository with `pull` and request a publication with `publish`.

### Ports and devices

- **CLI-30** The CLI must list workspace ports and forwards with `ports` and open or close a forward with `forward`.
- **CLI-31** The CLI must list devices with `devices` and give or remove a device permission with `device share`.

### Usage

- **CLI-32** The CLI must show the use with `usage` and change only the named preferences with `usage bias`.

### Logins and secrets

- **CLI-33** The CLI must list logins and start a sign-in with `login`, and end access with `logout`.
- **CLI-34** The CLI must change providers with `login add` and `login remove`, and their projects with `login share`.
- **CLI-35** The CLI must change a secret with `secret set` and `secret rm` only in the named secret range.

### Skills

- **CLI-36** The CLI must list the library with `skill`, print one skill with `show` and change it with `add`, `share` and `rm`.
- **CLI-37** With `skill give` and `skill take`, the CLI must change only the named workspace.
- **CLI-38** The CLI must do the `skill repo` operations of the catalog and not change the copies in the library.

### Harnesses

- **CLI-39** The CLI must show versions with `harness` and ask for new versions with `harness update`.

### Maintenance

- **CLI-40** With `prune`, the CLI must request only the removal of old Mindhead objects that no workspace uses.

### Answers and protection

- **CLI-41** By default, the CLI must print each table with its column names on standard output.
- **CLI-42** In program mode, the CLI must print one JSON result with fixed field names for each command without a terminal.
- **CLI-43** The CLI must end with code 0 for a success and with a different code for all other results.
- **CLI-44** The CLI must print each error one time on standard error with its cause and next step.
- **CLI-45** The CLI must use different words for a success, a failure, a delay and a result that is not known.
- **CLI-46** When the CLI repeats a change, it must use the same operation identifier.
- **CLI-47** Before an operation deletes or replaces data, the CLI must show the effect and get a confirmation from the person.
- **CLI-48** If the confirmation is absent or the effect changed, the CLI must not do the operation.
- **CLI-49** The CLI must refuse a secret value in an argument and must not show the characters of a typed value.
- **CLI-50** The CLI must quote text from outside, except in `attach`.

PRJ-41 of Projects gives the rule for the removal of a project that has workspaces.
TPL-21 and TPL-22 of Prompts give the exit code and the output of a saved command.
The numbers CLI-13 and CLI-27 are out of use.

## 6. Verification

Use a temporary installation with one test host and two projects. The controller of the test records each operation.
Record standard output, standard error and the exit code of each command separately.
For a procedure without an answer, a test proxy between the CLI and the server drops the answer.

| Requirement | Procedure |
| --- | --- |
| CLI-1 | Make the workspaces `red` and `redder`. Run `stop red`, then `stop redd`. Make sure that each command stops the correct workspace. Run `stop blue`. Make sure that the CLI refuses it and that no workspace changes. |
| CLI-2 | Make the workspaces `test-a` and `test-b`. Run `stop test`. Make sure that the CLI names the two and stops none. Give two projects the same origin and run `new` in that repository. Make sure that the CLI asks for `--project`. |
| CLI-3 | Register one project. Make the git data of the present directory unreadable and run `new`. Make sure that the CLI asks for `--project` and starts nothing. Run `new` in a directory without a repository. Make sure that it uses the one project. |
| CLI-4 | Stop the server. For each command of tables 1 to 7, use `help`, `--help` and `-h`. Make sure that each output gives the syntax and the options, and that no server starts. |
| CLI-5 | Stop the server. Run `mindhead --version` and `mindhead -v`. Make sure that the two print the same product version and that no server starts. |
| CLI-6 | Run `rm red --froce`. Run `queue move red one two`. Make sure that the CLI names the incorrect part of each command, and that nothing changed. |
| CLI-7 | Stop the server. Run `mindhead`, `mindhead --tab` and `mindhead serve`, each with a new installation. Make sure that each one starts one server. Make sure that only the first two open a browser. |
| CLI-8 | Stop the server and run `status`. Make sure that one server starts. Stop the answers of the server but keep its process. Run `status` again. Make sure that the CLI gives an error and starts no second server. |
| CLI-9 | Run `status` with one workspace that runs. Make sure that it shows the host, the project and the workspace with their states. Run `doctor`. Make sure that each check has a result. Repeat with `--deep` and make sure that a test container started. |
| CLI-10 | Run `host add` with each option. Run `host set --logins off`. Make sure that the host has each value and that a new workspace there gets no account login. |
| CLI-11 | Run `host login` for a host that asks for a code. Type the code. Make sure that the number of open connections agrees with HST-35 of Hosts. Run `host rm`. Make sure that the host is absent from `status`. |
| CLI-12 | Run `project add` with a directory. Run `project set --host` with the second host. Run `new`. Make sure that the workspace is on that host. |
| CLI-14 | Run `orchestrate "a"` and `orchestrate "b"`. Make sure that one orchestrator has the two goals. Run `orchestrate --issue` with 11 numbers. Make sure that the CLI refuses it and that no goal is new. |
| CLI-15 | Plan two tasks with a dependency. Delete the workspace of the first with the engine. Run `tasks`, then `tasks --now`, `tasks --wide` and `tasks --problems`. Make sure that each option adds its data and that the last one shows only the first task. |
| CLI-16 | Run `new` with `--host` and `--name`. Make sure that the workspace has this name and is on this host. Run `model` for the list. Run `model <workspace> <model>`. Make sure that the agent uses the new model. |
| CLI-17 | Make three workspaces. Run `pin` for the last one and `ls`. Make sure that it is the first row. Run `unpin` and `ls`. Make sure that it is in its earlier place. |
| CLI-18 | Write a file in a workspace. Run `stop`, `start`, `restart`, `archive`, `unarchive` and `start`. After each command, compare the state with the transition of table 3 of Lifecycle. Make sure that the file is there at the end. |
| CLI-19 | Change a file and run `rm`. Make sure that the CLI prints the mirror path and the git reference. Get the file from that reference. Repeat with a failed snapshot and a confirmed loss. Make sure that the CLI prints the loss. |
| CLI-20 | Run `attach`, press `Ctrl-\` and make sure that the agent still runs. Run `attach --shell`. Make sure that it is a different terminal. Run `audit`. Make sure that each check has a result. |
| CLI-21 | Send one text with `send` and one with `say` to an `idle` agent. Make sure that each arrives. Run `say --queue` during a turn. Make sure that the text is in the message queue and not in the terminal. |
| CLI-22 | Make a template with the field `file`. Run `template`. Make sure that it shows the field. Run `new` and `send` with `--template` and `--set file=a.txt`. Make sure that the two texts contain `a.txt`. |
| CLI-23 | Pause the message queue and add two messages. Edit the first and move it to position 2. Make sure that `queue` shows the new sequence. Delete an entry in the window. Run `queue now` with a position from the old list. Make sure that the CLI refuses it. |
| CLI-24 | Add messages for two workspaces. Run `queue pause` for the first. Make sure that only the second agent gets messages. Run `queue clear` for the first, then `queue resume`. Make sure that the second queue did not change. |
| CLI-25 | Let the agent write a known word and change a file. Run `read --lines 2`, `search` with the word, and `diff`. Make sure that they give two lines, the hit with its workspace and the change of the file. |
| CLI-26 | Save two commands. Run `run <workspace>`. Make sure that the CLI lists the two and starts none. Run `run` with one name. Make sure that only this command runs, in a new shell. |
| CLI-28 | Stage one change and run `checkpoint`. Change the file. Run `checkpoints` and `restore` with the number. Make sure that the file and the index have their earlier contents, and that the CLI prints the undo point. |
| CLI-29 | Make a commit in a workspace. Run `pull --into` with a second repository. Make sure that the branch is there and that the origin did not change. Run `publish --no-pr`. Make sure that the origin has the branch and no pull request. |
| CLI-30 | Start a program on port 3000 of a workspace. Run `ports` and `forward <workspace> 3000:8000`. Make sure that `localhost:8000` answers. Run `forward` with `--off`. Make sure that it does not answer. |
| CLI-31 | Connect a serial device. Run `device share` for one project. Open the device from a workspace of that project and from a different one. Make sure that only the first succeeds. Run it with `--off`. Make sure that `devices` shows no permission. |
| CLI-32 | Use two providers. Run `usage --now`. Make sure that the time of each usage figure is new. Set `more` for one provider. Make sure that the other did not change. Run `usage bias --reset`. Make sure that the two have `none`. |
| CLI-33 | Run `login <provider> --key` with a test provider. Make sure that `login` lists the login without its value. Run `logout`. Make sure that the login is absent, and that a new agent does not get it. |
| CLI-34 | Run `login add` with an address and two models. Run `login share --project` for one project. Make sure that only its agents can use the models. Run `login remove`. Make sure that the provider definition is absent. |
| CLI-35 | Set a secret with one name for two projects and for all projects. Run `secret rm --project` for one project. Make sure that the other two values are there. |
| CLI-36 | Run `skill add` with a directory. Run `skill show` and make sure that it prints the text. Run `skill share` for one project. Make sure that a new agent there has the files. Run `skill rm`. Make sure that the library does not have the skill. |
| CLI-37 | Start two agents of one project. Run `skill give` for the first. Make sure that only its workspace has the files. Run `skill take`. Make sure that the files are absent and that the library did not change. |
| CLI-38 | Run each `skill repo` command with a test repository. Copy one skill to the library before `skill repo update` and `skill repo rm`. Make sure that the pinned commit changes, and that the copy in the library stays the same. |
| CLI-39 | Put a newer harness version into a test registry. Run `harness`. Make sure that it shows the current version. Run `harness update`. Make sure that the CLI shows the new version, and that agents use it only after the harness tests pass. |
| CLI-40 | Make an old image without a workspace, an old image with a workspace, and an image of a different program. Run `prune` for that host. Make sure that only the first image is absent. |
| CLI-41 | Run each command that gives a list. Make sure that standard output has a table with column names, and that standard error is empty. |
| CLI-42 | Run each command without a terminal in program mode, one time with success and one time with an error. Make sure that each output is one correct JSON value. Compare its field names with those of the release before. |
| CLI-43 | Run `send` with success, with a refusal, with a delay and without an answer. Make sure that the first exit code is 0 and that all others are not 0. |
| CLI-44 | Stop the engine of the host and run `start`. Make sure that standard error has the cause and the next step one time. Make sure that standard output has no word of success. |
| CLI-45 | Do the procedure for CLI-43. Compare the four texts. Make sure that each one has the words of its row in table 8. |
| CLI-46 | Run `new` and drop the answer. Let the CLI try again. Make sure that the two calls have the same operation identifier and that there is one workspace. |
| CLI-47 | Run each command that deletes or replaces data. Make sure that the CLI names each object and each effect before it asks. Answer no. Make sure that nothing changed. |
| CLI-48 | Run `rm` with a closed standard input. Make sure that the workspace stays. Run `project rm --agents` and start a new agent before the answer. Answer yes. Make sure that the CLI removes nothing and shows the new list. |
| CLI-49 | Run `secret set NAME value`. Make sure that the CLI refuses the value and does not print it. Type the value at the question. Make sure that the terminal shows no characters. Repeat with standard input. Make sure that the secret is there. |
| CLI-50 | Put a sequence that clears the screen into a report. Run `search` and `read`. Make sure that the text has its source, and that the terminal shows the sequence as visible signs. |

## 7. Open items

1. **The start of program mode.**
   - Option A: the option `--json` starts it.
   - Option B: the CLI starts it when its output goes to a pipe.
   - Recommendation: option A. Text output into a pipe then stays the same.
2. **The exit codes.**
   - Option A: one code for each error.
   - Option B: `1` for a failure and `2` for a result that is not known.
   - Recommendation: option B. A script can then examine the effect before it tries again.
3. **A confirmation without a terminal, for CLI-47.**
   - Option A: the CLI refuses the operation.
   - Option B: the person confirms the operation in the window.
   - Recommendation: option B. A script can then wait for the person.
4. **The option `--force` for a removal.**
   Open item 10 of Snapshot has the same decision.
   - Option A: the option stays as a loss confirmation.
   - Option B: the option goes away, and the person confirms the loss that the controller shows.
   - Recommendation: option B. The person then sees the actual loss.
5. **Operations without a command in the catalog.**
   Tables 1 to 7 have no command for a takeover, an approval, a backup, a recovery from a backup, a downgrade or an uninstallation.
   It also has no command for the log, a workspace examination or a fault report.
   Open item 1 of Installation and open item 4 of Diagnostics give options for the names.
   - Option A: the catalog gets a command for each operation.
   - Option B: the person does the takeover and the approvals in the window only, and the catalog gets the other commands.
   - Recommendation: option A. Product definition gives the mark `C` to the use cases that need these operations.
