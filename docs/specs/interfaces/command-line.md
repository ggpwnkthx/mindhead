# Command line

Domain: Interfaces
Identifier: CLI

## 1. Purpose

A person can control Mindhead from a terminal. A program needs predictable answers for the same operations.

## 2. Scope

This specification covers command selection and results on the machine of the person.
The catalog names the specifications for the operations.
Agent command covers use inside a workspace. Server interface covers the connection.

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
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of an engine or an external system is. |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. |
| active workspace | A workspace that is not archived and has a main container that runs. |
| use case | A result that a user gets from the product, with a short example. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| public skill | A skill in a public repository. |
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
| check result | The result of one check of an examination: `ok`, `fail` or `not known`. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| dependency | A task that must be `done` before a different task can start. |

## 4. Concepts

### Selection

A command starts with `mindhead`. Arguments select objects. Options change the operation.

A command with a mandatory workspace argument has no implicit target.
For a workspace, an exact name or identifier takes priority over a unique name prefix.
For a project, an explicit name or identifier takes priority. A name without an exact match permits a unique match without regard to case.

`new`, `tasks` and `orchestrate` infer a project without `--project`. The candidates come from the root directory of the current repository or its origin address.
With no match outside a known project, a single registered project gives a default.
A failed lookup differs from a successful check that finds no repository.
An omitted scope for a global secret has no such inference.

### Catalog

Each row gives a command family and the specifications for its effects.
Short names after a group command are subcommands of that group.

| Group | Operations | Specifications |
| --- | --- | --- |
| Start and serve | `mindhead` opens a window. `--tab` selects a browser tab. `serve` starts the server alone. `--demo` selects sample data. `--port` and `--listen` select the address. | CMP-11 of Components, Demo mode |
| Status and examination | `status` lists hosts with their projects and workspaces. `doctor [host]` examines prerequisites. `--deep` adds operational checks. | ENG-28 of Engine results, Hosts |
| Hosts | `host add` records a target with `--name`, `--port` and `--identity`. `host set` changes the engine or login permission. `host login` opens shared connections. `host rm` forgets an unused host. | Hosts, TRN-3 of Transport |
| Projects | `project add` registers a directory or git address. `project set` changes defaults. `project rm` removes the project. `--agents` includes all its workspaces. | Projects, SNP-30 of Snapshot |
| Orchestration and tasks | `orchestrate` starts the orchestrator or sends a goal. `--issue` selects up to 10 issues. `--pause` and `--resume` control new starts. `--reset` replaces an idle orchestrator after a save. | SUP-1 of Supervision, DLV-16 of Delivery |
| Orchestration and tasks | `tasks` shows the plan and dependencies. `--now` adds activity. `--wide` adds locations and attempts. `--problems` selects problems. | SUP-20 of Supervision |
| Workspaces | `new` starts an agent from a task prompt or `--issue`. `--base` selects a branch. `--skill` adds a skill. `model` lists models or selects one. | LFC-2 of Lifecycle, Harnesses, Skills |
| Workspaces | `ls` lists current workspaces. `--archived` selects archived ones. `--now` adds activity. `pin` and `unpin` set and clear priority. | LFC-2 of Lifecycle, Navigation |
| Workspaces | `stop` keeps volumes. `start` resumes work. `restart` replaces containers. `archive` stops work and sets the archived mark. `unarchive` removes the archived mark. | LFC-2 of Lifecycle |
| Workspaces | `rm` requests removal. The answer identifies saved work or the confirmed loss. | LFC-2 of Lifecycle, SNP-26 of Snapshot |
| Workspaces | `attach` needs a terminal and connects to the agent terminal. `--shell` selects a shell. `Ctrl-\` disconnects. `audit` shows isolation checks. | CMP-25 of Components, ISO-21 to ISO-24 of Containers |
| Messages and queue | `send` and `say` request immediate delivery. `say --queue` defers delivery. `template` lists templates. `--template` and `--set` supply text and values. | DLV-16 of Delivery, Prompts |
| Messages and queue | `queue [workspace]` lists positions and causes of delay. `add` appends text. `edit` replaces text. `move` changes position. `now` requests immediate delivery. | DLV-2 of Delivery, STO-8 of Store |
| Messages and queue | `queue pause` holds ordinary messages. `resume` releases them. `rm` deletes one entry. `clear` deletes all entries at the selected revision. | DLV-23 to DLV-27 of Delivery, STO-8 of Store |
| Review and checkpoints | `run` lists saved commands. A name starts the selected command in a shell. `read --lines` gives recent terminal text. `search` finds conversation text. `diff` shows changes. | Review, Search, Prompts |
| Review and checkpoints | `checkpoints` lists restore points. `checkpoint` makes a labeled copy. `restore` selects one by number. `--move-branch` also moves the branch. `--quiet` omits the agent notice. | SNP-31 to SNP-37 of Snapshot |
| Publication | `pull` copies the branch to a local repository. `--into` selects the directory. `--all` selects all branches. `publish` pushes a branch and requests a pull request unless `--no-pr` applies. | Git flow, CMP-3 of Components |
| Ports and devices | `ports` lists listeners and forwards. `forward` maps selected ports or all listeners to local ports. `devices` lists devices and holders. `device share` grants workspace or project access. `--off` cancels a grant or forward. | Ports, Devices |
| Usage | `usage` shows service use. `--now` requests fresh values. `usage bias` sets `more`, `less` or `none`. `--reset` clears all preferences. | Usage |
| Logins and secrets | `login` lists accounts or starts sign-in. `--device` selects a code. `--key` or `--token` selects secret input. `--files` selects credential files. `logout` revokes local use. | LGN-1 to LGN-3 of Logins, Projects |
| Logins and secrets | `login add` registers a provider. `login remove` deletes its definition. `login share` sets access by project or harness. | LGN-13 of Logins |
| Logins and secrets | `secret set` stores a value. `secret rm` deletes it. `--project` limits the scope to one project. | Projects |
| Skills | `skill` lists the library. `add` imports local or public content. `show` gives contents. `share` sets project access. `rm` removes a skill. | Skills |
| Skills | `skill give` installs one skill. `skill take` withdraws it. | Skills |
| Skills | `skill repo` has six operations. `guide` explains the choices. `ls` lists sources. `add` pins a revision. `share` sets access. `update` changes the pin and `rm` removes the source. | Skills |
| Harnesses | `harness` lists versions and uses. `harness update` checks for new versions. | Harnesses |
| Maintenance | `prune [host]` removes unused obsolete resources on the selected host. | Images |

Project defaults include these options:

- `--setup` and `--test-command` for commands
- `--image` and `--containers` for the environment
- `--host`, `--harness` and `--model` for agent selection
- `--network` with `open`, `public` or `allowlist` and `--allow` for destinations
- `--memory` and `--cpus` for capacity
- `--publish` with `ask`, `allow` or `deny` for publication
- `--ports` for automatic forwards.

The orchestrator has separate controls for its agents:

- `--agents` and `--models` for permitted harnesses and models
- `--hosts` and `--at-once` for placement and parallel work
- `--public-skills` and `--assess-skills` for public skills.

### Additional arguments

- `host set --engine` selects `podman` or `docker`. `--logins` takes `on` or `off`.
- `host login --workspaces` sets the planned workspace count.
- `new --name` names a workspace. `--template` supplies a task prompt with values from `--set`.
- The model argument `default` restores the choice of the harness.
- `queue edit` and `queue now` select an entry by position from 1. `queue move` adds a destination position.
- `search` accepts `--project` and `--workspace` filters.
- `publish` takes `--title` and `--body` for a pull request. `--branch` selects its branch.
- `forward` accepts pairs of the form `<port>:<local port>`.
- `login add` takes `--url` and `--models`. `--speaks` selects the protocol.
- `login share` accepts `--for` for a harness list. `--models off` reserves a login for git.

### Results and consent

CMP-21 of Components gives the source of the server token.
A private server contact file identifies a server. A failed health check gives no proof of absence.
The exclusive access check under STO-25 and STO-26 of Store distinguishes an active controller from stale contact data.

Program mode gives a structured result for a script. Interactive commands need a terminal.
Standard output carries results. Standard error carries diagnostics. A shell gets a numeric exit code.

A successful submission can leave a message in the message queue. An interrupted connection can leave the effect unknown.
An operation identifier lets the server recognize a retry under API-16 of Server interface.

A destructive operation deletes data or replaces work. Its confirmation identifies the exact objects and effects.
Loss confirmation has additional conditions under SNP-18 to SNP-22 of Snapshot.
For immediate messages, `--force` concerns the current terminal prompt under DLV-16 of Delivery.
It gives no general permission to delete data.

With `restore`, `--force` requests a change during an active turn.
With `restart`, it requests replacement despite other processes. With `publish`, it requests a force push.
For removal, open item 4 covers `--force`.

## 5. Requirements

### Selection and help

- **CLI-1** The CLI must apply the selection order in section 4 and refuse an absent target.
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
- **CLI-18** The CLI must request the transitions of the catalog for `stop`, `start`, `restart`, `archive` and `unarchive`.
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

Use a temporary controller with two projects. Capture both output streams and the exit code.
For each catalog row, run each command with its stated options.
Compare its effects with the named specification.

| Requirement | Procedure |
| --- | --- |
| CLI-1 | For workspaces `red` and `redder`, select `red` and `redd` in separate calls. Expect distinct workspace identifiers. Select a project by name and by identifier in separate calls. Expect the same project. Request an absent name. Expect refusal. |
| CLI-2 | Give two projects the same origin. Request `new` there. Expect a request for `--project` and no workspace. |
| CLI-3 | Deny access to git data with one registered project. Request `new`. Expect no start. Repeat outside git with successful checks. Expect that project. |
| CLI-4 | Stop the server. Request help for every catalog command. Expect its own arguments in all three forms and no server start. |
| CLI-5 | Run both forms offline. Expect identical versions. |
| CLI-6 | Use `rm red --froce`. Expect an error without removal. |
| CLI-7 | With the server down, run each start form separately. Expect one server per run and a browser only without `serve`. |
| CLI-8 | Start with no server. Run `status`. Expect one start. Block health replies. Repeat. Expect an error without another start. |
| CLI-9 | On a host with one workspace, run `status` and `doctor`. Expect the workspace and the result of each check. Repeat with `--deep`. Expect an engine trial. |
| CLI-10 | With an SSH target, add the target. Set `--logins off`. Run `host login`. Expect access without login copies. Remove the host. Expect no entry. |
| CLI-11 | Do the procedure for CLI-10. Expect shared connections before removal and no host record afterwards. |
| CLI-12 | With a local repository, add the repository. Set `--host`. Expect that default on a new workspace. Remove the project with `--agents`. Expect the source to stay. |
| CLI-14 | Send two goals to a project without tasks. Expect one orchestrator. Reset after work ends. Expect a new orchestrator. Submit 11 issues. Expect refusal. |
| CLI-15 | For a task without its expected workspace, run each form. Expect the task and the discrepancy with `--problems`. |
| CLI-16 | With two hosts, start on the second host. List models. Select another model. Expect the new selection on that host. |
| CLI-17 | With two workspaces, pin the last workspace. Expect it first. Unpin it. Archive it. Expect it only with `--archived`. |
| CLI-18 | With a file in a workspace, run the five commands in order. Check each state. Expect the file after each start. |
| CLI-19 | With a changed file, remove the workspace. Recover the file from the printed details. |
| CLI-20 | With an active workspace, attach each way. Disconnect each time. Expect distinct live terminals. Run the audit. Expect check results. |
| CLI-21 | Send text to an idle agent with each immediate form. Expect immediate delivery. Use `say --queue` during a turn. Expect a queue entry. |
| CLI-22 | List a template with a parameter. Use it for both commands. Expect the supplied value in both texts. |
| CLI-23 | With a paused message queue, add two messages. Edit the first. Move it to second place. Expect the new order. Change it at the same time. Expect refusal of stale `now`. |
| CLI-24 | With two messages, pause delivery. Remove one entry. Expect one held entry. Clear it. Resume delivery. Expect no messages. |
| CLI-25 | With a saved command, run a command that edits a file. Expect its output. Read two agent lines. Search a known phrase. Expect its location and the edit in `diff`. |
| CLI-26 | List two saved commands. Select one. Expect only that command in a new shell. |
| CLI-28 | With staged work, make a checkpoint. List it. Change a file. Restore its number. Expect the old file and index. |
| CLI-29 | With one new commit, pull into another repository. Expect no remote change. Publish with `--no-pr`. Expect the commit without a pull request. |
| CLI-30 | With a port and a serial device, list both resources. Forward one port. Share the device. Expect local access and workspace access respectively. Cancel both. Expect neither. |
| CLI-31 | Share a device with one project. Open it there. Expect its holder in `devices` and no access elsewhere. |
| CLI-32 | With two providers, refresh usage. Set opposite preferences. Expect both. Reset them. Expect neutral preferences. |
| CLI-33 | With a temporary provider, sign in with a key. Expect a listed account. Sign out. Expect no access for a new agent. |
| CLI-34 | With two projects, add a provider. Share a login with one project. Expect access there alone. Remove the provider. Expect no definition. |
| CLI-35 | With two projects, set the same name in both projects. Remove one. Expect the other value to stay. |
| CLI-36 | Import a local skill. Examine its files in the library. Share it. Expect it in a new workspace. Remove it. Expect no library entry. |
| CLI-37 | With an independent agent, give a skill. Expect its files there alone. Take it back. Expect their removal. |
| CLI-38 | Add a public source from the guide. Share it. Update it. Expect the new revision in the list. Remove it. Expect library copies to stay. |
| CLI-39 | With a newer version available, list versions. Request an update. Expect a check without activation of an untested version. |
| CLI-40 | With an obsolete image, prune one host. Expect removal of only its unused obsolete resources. |
| CLI-41 | Run `status`. Expect named columns or fields on standard output. |
| CLI-42 | Capture two lists in program mode. Parse each output. Expect one value with stable fields for identifiers and states. |
| CLI-43 | Submit a message. Expect 0 for confirmed submission. Repeat with refusal and a lost answer. Expect nonzero codes. |
| CLI-44 | Break the connection. Expect one diagnostic with a recovery action and no success text. |
| CLI-45 | Simulate each outcome for `send`. Expect three distinct dispositions. |
| CLI-46 | Lose a reply to `new`. Repeat the submission as a retry. Expect one identifier and one workspace. |
| CLI-47 | Try every delete and restore. Decline each prompt. Expect the list of effects and no change. |
| CLI-48 | Close standard input. Request `rm`. Expect no deletion. Add a workspace after project confirmation. Expect cancellation. |
| CLI-49 | Try a key argument. Expect refusal. Supply it through standard input. Expect success without disclosure. |
| CLI-50 | Insert terminal controls into a report. Read it with `search`. Expect literal data without terminal effects. |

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
   The catalog has no command for a takeover, an approval, a backup, a recovery from a backup, a downgrade or an uninstallation.
   It also has no command for the log, a workspace examination or a fault report.
   Open item 1 of Installation and open item 4 of Diagnostics give options for the names.
   - Option A: the catalog gets a command for each operation.
   - Option B: the person does the takeover and the approvals in the window only, and the catalog gets the other commands.
   - Recommendation: option A. Product definition gives the mark `C` to the use cases that need these operations.
