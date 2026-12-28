# Projects

Domain: Controller
Identifier: PRJ

## 1. Purpose

A project connects a repository with the settings that its workspaces start with.
A person sets these values one time, and each new workspace uses them.
This specification gives the settings, their limits, the secrets of a project, and the effect of a removal.

## 2. Scope

This specification includes:

- the addition of a project and the change of its source address
- the project settings, the global settings and their default values
- the check of each value at the time when a person sets it
- the setup command and the test command
- the secrets and the workspaces that get them
- the removal of a project.

These subjects are in other specifications:

- the mirror, the branches and the publication of commits: GIT-1 to GIT-65 of Git flow
- the hosts and the images: HST-1 to HST-66 of Hosts and IMG-1 to IMG-52 of Images
- the effect of the network mode and the allowlist: EGR-1 to EGR-25, EGR-45 and EGR-46 of Network access
- the settings of an orchestrator, for example its limits: SUP-10 and SUP-15 to SUP-18 of Supervision
- the harnesses and their models: HRN-1 to HRN-65 of Harnesses
- the preferences for services: USG-36 to USG-39 of Usage
- the public skill repositories: SKL-7 to SKL-16 and SKL-51 to SKL-53 of Skills
- account logins and the files that contain keys: LGN-1 to LGN-16 of Logins
- the run of the tests and their results: REV-34 to REV-45 and REV-53 to REV-56 of Review
- the saved work of a workspace: SNP-17 to SNP-30 and SNP-48 to SNP-66 of Snapshot
- the store: Store.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| secret | A value with a name that Mindhead gives to a process as an environment variable and does not show. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| project setting | One value of a project that a person can change. |
| global setting | One value that applies to the full installation and not to one project. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| publication | The push of commits from the mirror to a branch of the origin. |
| image | The initial files for a container. |
| current image | An image with the name that the present build inputs give. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| model | The software that selects actions from instructions and observations. |
| login | A credential for an account, or a set of credential files for a project. |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. |
| key | A secret value that gives a program access to a service. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| saved work | A snapshot that is in the mirror. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| source address | The text that tells where the repository of a project is: a git address or a directory. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| label | A name and a value that the engine keeps on a container. |
| control character | A character that can change how a terminal or display shows text. |
| main branch | The branch of the origin from which new workspaces start. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| nested engine | The rootless Podman service of one workspace. |
| custom image | An image that a project selects in the place of the base image of Mindhead. |
| project port list | The project setting with the workspace ports that open without a command. |
| publication setting | The project setting that tells if an agent can publish: `ask`, `allow` or `deny`. |
| terminal | The text interface that gives input to a program and shows its output. |
| failure | The result when the answer shows that the operation did not occur. |
| global settings file | The file `~/.config/mindhead/config.json` on the machine of the person. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| certificate file | A file in the PEM format with more certificate authorities that the product trusts. |
| secret range | The workspaces that can get a secret: those of one project, or those of all projects. |
| proxy variables | The variables `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy`. They give the gate address and port to programs. |
| record | One item in the store, with a kind and an identifier. |
| task | A unit of work for an agent. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| volume | A file system that the engine manages and keeps when a container stops. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| base commit | The commit from which the branch of a workspace starts. |
| model service | A provider that runs models for a harness. |
| public skill | A skill in a public repository. |
| secret value | A credential, a secret, the server token or a sign-in code. |
| data directory | The directory in which the controller keeps the mirrors. |
| harness definition | The data that tells Mindhead how to install, start and use one harness. |
| setup command | The command of a project that prepares a new workspace before the agent starts. |
| test command | The command of a project that starts its tests. |
| public-skill setting | The setting of a project for public skills: `off` or `ask`. |

## 4. Concepts

### 4.1 What a project is

A project has a source address, project settings and secrets.
The source address leads to the repository from which the workspaces get their code.
It has one of these two forms:

- a git address, for example `git@git.example:shop/shop.git` or `https://git.example/shop/shop.git`
- the absolute path of a directory with a git repository on the machine of the person.

For the second form, the directory is the origin of the project. Mindhead reads the repository and does not change its files.

A person adds a project in the window or with this command:

```sh
mindhead project add <git address | directory> [--name <name>] [--host <host>] [--harness <harness>] [--network <mode>]
```

The controller first copies the repository into the mirror. This shows that the source address and the login are correct.
A large repository can take minutes.
A repository without a commit has no base commit for a workspace. The person then makes the first commit.

A repository can move to a different address. A person can then change the source address of the project.
The project keeps its mirror, its history and its workspaces.
The new repository must contain the base commit of each workspace. This shows that it is the same repository.

Git permits a user name and a password in an address, for example `https://name:password@git.example/shop.git`.
The source address goes to many places: the store, the label of the main container and the settings of the repository in a workspace.
Each of them can show the password to an agent or to an administrator of a host.
A token in the place of the user name has the same problem.

### 4.2 Project settings

Table 1: The project settings

| Setting | Option of `mindhead project set` | Permitted values | Default |
| --- | --- | --- | --- |
| Name | `--name` | 1 to 100 characters without control characters | The last part of the source address |
| Source address | `--source` | A source address that PRJ-1 to PRJ-3 and PRJ-53 permit | None. An empty value is not permitted. |
| Main branch | `--main-branch` | A branch of the origin | The default branch of the origin |
| Default host | `--host` | A host in the store | The local host |
| Harness | `--harness` | A harness that the controller knows | `claude` |
| Model | `--model` | A model that the harness and the logins permit, or `default` | `default`: the harness selects |
| Nested engine | `--containers` | `on` or `off` | `off` |
| Network mode | `--network` | `open`, `public` or `allowlist` | `public` |
| Allowlist | `--allow` | A list of names. A name can start with `*.` and can end with `:` and a port. | Empty |
| Memory limit | `--memory` | An integer of 1024 or more, in MiB | No limit |
| Processor limit | `--cpus` | A positive number of processor units | No limit |
| Process limit | `--pids` | An integer of 256 or more | 4096 |
| Custom image | `--image` | An image name of a maximum of 251 characters | The images of Mindhead |
| Newer images at a start | `--newer-images` | `on` or `off` | `on` |
| Setup command | `--setup` | Text of a maximum of 4096 characters | No command |
| Test command | `--test-command` | Text of a maximum of 4096 characters | The supervisor finds a command in the repository |
| Test time limit | `--test-limit` | An integer from 1 to 60, in minutes | 10 minutes |
| Project port list | `--ports` | Integers from 1 to 65535 | Empty |
| Publication setting | `--publish` | `ask`, `allow` or `deny` | `ask` |
| Public-skill setting | `--public-skills` | `off` or `ask` | `ask` |

A workspace can have its own value for the host, the harness, the model, the nested engine, the network mode and the limits.
For example, a person can start one agent with more memory.
A harness and a small build need a minimum of memory and of processes, thus the two limits have a minimum.
The controller stores this value with the workspace.

In the mode `public`, an agent can reach the internet but not the network of the host. Most programs operate in this mode.
The mode `allowlist` is safer, but a program that needs a different destination fails.
Each client thus offers it at the addition of a project, with the destinations that most work needs.
These are the destinations of the harness and the package registries of table 3.
The mode `open` also lets an agent reach the network of the host. A person must select it explicitly.

With the publication setting `allow`, the person approves all later publications of the project at one time.

The setting for newer images tells if a start can move a workspace to the current image.
Section 4.6 of Images gives the rules.

A workspace keeps the values from its start. A change of the project then has no effect on it.
The other settings, for example the custom image, the setup command and the publication setting, are different.
They belong only to the project, and the controller reads them each time that it uses them.

### 4.3 The setup command and the test command

A new workspace has the code but not the libraries that the code needs.
The setup command prepares the workspace, for example `bun install`.
It runs in its own terminal at the first start, in `/workspace`, with `bash` and with the secrets of the project.
Section 4.5 of Lifecycle gives its place in the start and its limit of 15 minutes.
A setup command that fails does not always stop the work.
But an agent that does not know about the failure looks for the cause in the code.

The test command starts the tests of the project. Review tells who can start it and how the clients show the results.

The two commands are text from a person, and they run only in a workspace.
They never run on the machine of the person or on a host outside a container.

### 4.4 Global settings

A global setting applies to the full installation.
The person writes them in the global settings file, a JSON file.

Table 2: The global settings

| Setting | Contents | Default |
| --- | --- | --- |
| `baseImage` | The operating system image. Refer to Images. | `docker.io/library/ubuntu:26.04` with the digest that the release pins |
| `build.network` | The network of a build. Refer to Images. | The usual network of the engine |
| `build.registry` | The package registry of a build. Refer to Images. | `https://registry.npmjs.org` |
| `build.caFile` | The certificate file. Refer to Images. | No file |
| `allow` | The names that each workspace in the mode `allowlist` can connect to | The names of table 3 |
| `modelCatalog` | The address of the list of models. Refer to Harnesses. | `https://models.dev/api.json` |
| `usageBias` | The preferences for services. Refer to Usage. | No preference |
| `automaticMoves` | The automatic moves of agents to a new harness version. Refer to Harnesses. | On |
| `releaseCheck` | The release check. Refer to Product definition. | Off |
| `keptTextDays` | The days for which the controller keeps the text of a removed workspace, from 0 to 3650. Refer to SRC-51 of Search. | 90 |
| `defaultSkillRepos` | The use of the public skill repositories of Mindhead. Refer to Skills. | Skills gives the default. |

Table 3: The default names of `allow`

| Purpose | Names |
| --- | --- |
| JavaScript packages | `registry.npmjs.org` |
| Python packages | `pypi.org`, `files.pythonhosted.org` |
| Rust packages | `crates.io`, `static.crates.io`, `index.crates.io` |
| Go modules | `proxy.golang.org`, `sum.golang.org` |

A person writes this file with an editor, and errors are thus usual.
A small error can have a large effect. Assume that a person writes `alow` in the place of `allow` to shorten the list.
If the controller ignores the unknown name, the long default list stays in effect, and the person does not know this.

### 4.5 The time of a check

A value can be incorrect: a host that is absent, a port 70000, or a memory limit with the text `4g`.
If the controller finds the error only at the next start of a workspace, the person does not look at the setting at that time.
An orchestrator can start many workspaces in this time, and each one fails.
Thus the controller examines a value when a person sets it.

Some values become incorrect later. A person can remove a harness definition or a branch.
The controller then keeps the value and shows the problem. A replacement by a default value hides the problem.

### 4.6 Secrets

Some work needs a password or a key, for example a key for a test server.
A secret has a name and a value. The process gets it as an environment variable with this name.

A secret has one of two secret ranges:

| Secret range | Command | Workspaces that get the secret |
| --- | --- | --- |
| One project | `mindhead secret set <NAME> --project <project>` | All workspaces of the project |
| All projects | `mindhead secret set <NAME>` | Only workspaces whose harness uses a variable with this name |

The second range is mainly for the API keys of model services.
A harness tells which variables it uses. Thus a key goes only where the harness needs it.

The command reads the value from the terminal without a display of the characters, or from standard input.
A value in the arguments of a command stays in the history of the shell, and each process of the machine can read it.

An agent can read each secret of its workspace and can send it to each destination that the network mode permits.
Mindhead cannot prevent this. The person limits the damage with a key that has few permissions.

The operating system limits the environment and the arguments of a new process. On Linux, the usual limit is approximately 2 MiB for all of them together.
Above this limit, the process does not start. Thus the secrets of one workspace have a total limit, and the other variables have sufficient space.
The controller examines the limit when the person sets a secret, because a failure at a later start is more difficult to understand.

An administrator of a host can also read the secrets of the workspaces there.
A person sets the login policy of a host to off because the person does not trust this administrator.
The secrets of a project then do not go to that host. The keys for the harness still go there, as LGN-19 of Logins tells.
A secret of the project whose name the harness uses is such a key.

A process gets its environment when it starts.
Thus a new value has no effect on a process that runs, and a deletion does not remove the old value from it.

Table 4: Names that a secret cannot have

| Names | Reason |
| --- | --- |
| `PATH`, `HOME`, `USER`, `SHELL`, `TERM`, `BASH_ENV`, `ENV`, and names that start with `LD_` | They change which programs run. |
| `DOCKER_HOST`, `CONTAINER_HOST`, and the proxy variables of Network access | They change the route to the nested engine or to the network. |
| `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`, and names that start with `MINDHEAD_` | They change the operation of the harness or of Mindhead. |

### 4.7 The removal of a project

A project has data in many places:

- its record, its tasks, its schedules and its settings in the store
- its secrets
- its workspaces on the hosts, with the repository volume on each of these hosts
- permissions, for example for a login or a serial device
- the mirror, which contains the commits of the origin and the saved work.

A removal deletes all of these data except the saved work, as SNP-30 of Snapshot tells.
A mirror with saved work thus stays, and the clients show it in a list with its size.
A mirror without saved work and with only commits of the origin has no value after the removal, and the controller deletes it.
The origin is not a part of the project. A removal does not change the git host or the directory of the person.

A person removes a project with `mindhead project rm <name>`. If it has workspaces, this command fails.
With the option `--agents`, the controller first removes the workspaces, and each removal saves the work.
The orchestrator goes first, because it can start new workspaces during the removal.

## 5. Requirements

### Addition of a project

- **PRJ-1** The controller must refuse a source address that is not a git address or an absolute path of a directory.
- **PRJ-2** The controller must refuse an `http` or `https` source address that contains a user name or a password.
- **PRJ-3** If a directory contains no git repository, the controller must refuse it as a source address.
- **PRJ-4** The controller must store a new project only after the mirror contains all branches of the origin.
- **PRJ-5** If the first copy of the repository fails, the controller must delete the incomplete mirror and show the cause.
- **PRJ-6** If the controller cannot read the default branch of the origin, it must ask the person for the main branch.
- **PRJ-7** The controller must refuse a project name from a person if a different project has it.
- **PRJ-8** If a name from the source address is in use, the controller must add a number to it.
- **PRJ-51** When a person adds a project, each client must offer `allowlist` with the destinations of the harness and table 3.
- **PRJ-52** The controller must use the network mode `open` only if a person selected it explicitly.
- **PRJ-53** The controller must accept a new source address only if its repository contains the base commit of each workspace.
- **PRJ-54** If the controller cannot examine that repository, it must keep the old source address and show the cause.
- **PRJ-55** When the source address changes, the controller must keep the mirror, the saved work and the workspaces.
- **PRJ-56** If the origin has no commit, the controller must refuse the project and ask the person for a first commit.

Section 4 of Components gives the permitted forms of a git address.

### Values and their checks

- **PRJ-9** When a person sets a project setting, the controller must check it against table 1 before it stores the value.
- **PRJ-10** If one value of a command does not agree with table 1, the controller must refuse all values of that command.
- **PRJ-11** For a refused value, the client must show the setting, the value and the permitted values.
- **PRJ-12** The controller must accept a custom image name only if it matches `^[a-z0-9][A-Za-z0-9._:/@-]{0,250}$`.
- **PRJ-13** The controller must use the value of the workspace before the project value, and the project value before the default.
- **PRJ-14** When a person changes a project setting, the controller must not change the values that it stored with a workspace.
- **PRJ-15** When a person changes the harness without a model, the controller must set the model to `default`.
- **PRJ-16** When a person sets an empty value, the controller must use the default, if the project setting has one.
- **PRJ-17** If a stored project setting is no longer correct, the controller must keep it and show the problem.
- **PRJ-18** If a start needs a project setting that is not correct, the controller must refuse the start with the cause.
- **PRJ-19** The controller must refuse a change of a project setting, a global setting or a secret from an agent.
- **PRJ-63** When a person selects `allow` for publications, the client must tell that agents then publish without a further approval.

LFC-36 of Lifecycle limits the project settings that come from label data.

### Setup command

- **PRJ-20** The supervisor must run the setup command with `bash` in `/workspace`, in its own terminal.
- **PRJ-21** If the setup command ends with an exit code other than 0, the controller must tell the person and the agent.

### Global settings

- **PRJ-22** The controller must check each value of the global settings file when it starts and when the file changes.
- **PRJ-23** If a value of the global settings file is not correct, the controller must show the setting and the cause.
- **PRJ-24** If the file becomes incorrect during operation, the controller must continue with the last correct values.
- **PRJ-25** If the file is incorrect at its start, the controller must refuse new workspaces until the person corrects the file.
- **PRJ-26** If the global settings file contains an unknown name, the controller must tell the person the name.
- **PRJ-27** When the controller changes one global setting, it must keep all other contents of the file.
- **PRJ-28** The controller must replace the global settings file with a rename of a complete temporary file.

### Secrets

- **PRJ-31** The controller must refuse a secret name that does not match `^[A-Za-z_][A-Za-z0-9_]*$` or that table 4 contains.
- **PRJ-64** The controller must keep up to 100 secrets for each project, and up to 64 KiB for each secret.
- **PRJ-66** All secrets that one workspace gets, also those of all projects, must have at most 1 MiB together.
- **PRJ-65** If a secret breaks a limit when a person sets it, the controller must refuse it and name the limit.

The size of a secret is the size of its name and its value.
For PRJ-66, the controller calculates the total for each project and each harness: the secrets of the project, and the secrets of all projects that the harness uses.
After a refusal, the earlier secrets stay the same.

- **PRJ-32** The controller must refuse an empty secret value.
- **PRJ-33** For a secret, the server must send only the name, the secret range and the change time to a client.
- **PRJ-35** The controller must send a secret of one project only to workspaces of that project.
- **PRJ-36** The controller must send a secret of all projects only to workspaces whose harness uses its name.
- **PRJ-60** If the login policy is off, the controller must send only the project secrets that the harness uses.
- **PRJ-61** Before a start on such a host, the client must name the secrets that the workspace does not get.
- **PRJ-62** If an agent starts such a workspace, the controller must name these secrets in its answer.
- **PRJ-37** If two secrets have the same name, the controller must use the value of the project.
- **PRJ-38** After a change of a secret, the client must list the `running` workspaces with a process that has the old value.
- **PRJ-39** If the controller cannot read the stored secrets, it must refuse to start a harness and show the cause.
- **PRJ-40** If the controller cannot read the stored secrets, it must not write the file that contains them.

LGN-2, LGN-22 and LGN-23 of Logins also apply to secrets: the private file, the route and the container configuration.
CLI-49 of Command line gives the rule for the input of a secret.
THR-5 of Threat model, DAT-22 of Data model and DGN-5 of Diagnostics keep a secret out of arguments, labels and logs.
The numbers PRJ-29, PRJ-30 and PRJ-34 are out of use.

### Removal of a project

- **PRJ-41** Without `--agents`, the controller must refuse the removal of a project that has a workspace and name the workspaces.
- **PRJ-42** With `--agents`, the controller must remove the orchestrator before the other workspaces.
- **PRJ-43** With `--agents`, the controller must apply SNP-17 to SNP-24, SNP-48 and SNP-49 of Snapshot to each workspace.
- **PRJ-44** If one workspace stays, the controller must keep the project and show the workspace and the cause.
- **PRJ-45** The controller must delete the record, the tasks and the schedules of a project in one transaction.
- **PRJ-46** When the controller removes a project, it must delete the secrets and the permissions of that project.
- **PRJ-47** When the controller removes a project, it must delete the repository volume of the project on each host.
- **PRJ-48** If a host is `offline`, the controller must delete its repository volume when the host is `online` again.
- **PRJ-49** If the mirror stays after the removal, the client must show its path and each git reference with saved work.
- **PRJ-57** After a removal, the controller must delete a mirror that has no saved work and only commits of the origin.
- **PRJ-58** If the mirror has other contents, or if its contents are not known, the controller must keep the mirror.
- **PRJ-59** Each client must list the mirrors of removed projects with their path, their size and the number of saved works.
- **PRJ-50** The controller must not change the origin or the directory of the person when it removes a project.

## 6. Verification

The procedures use a controller, an engine and a local git server with one repository.

| Requirement | Procedure |
| --- | --- |
| PRJ-1 | Add the addresses `ext::sh -c id`, `-u`, `shop` and `file://x`. Make sure that the controller refuses each one and starts no program. |
| PRJ-2 | Add `https://a:b@git.example/x.git` and `https://token@git.example/x.git`. Make sure that the controller refuses the two addresses and stores no part of them. |
| PRJ-3 | Add an empty directory. Make sure that the controller refuses it. |
| PRJ-4, PRJ-5 | Stop the git server in the middle of the first copy. Make sure that the store has no project and that the data directory has no new mirror. |
| PRJ-6 | Let the git server give the branches but no default branch. Make sure that the client asks for the main branch. |
| PRJ-7, PRJ-8 | Add two repositories with the same last part and no name. Make sure that the second name has a number. Add a third one with a name in use. Make sure that the controller refuses it. |
| PRJ-51, PRJ-52 | Add a project in each client. Make sure that the client offers `allowlist` with the names of the harness and of table 3. Select nothing. Make sure that the network mode is `public`. |
| PRJ-53, PRJ-55 | Make a workspace. Change the source address to a repository without its base commit. Make sure that the controller refuses it. Change it to a full copy of the origin. Make sure that the workspace, the mirror and the saved work stay. |
| PRJ-54 | Change the source address to a git server that gives no answer. Make sure that the old source address stays and that the client shows the cause. |
| PRJ-56 | Add a repository without a commit. Make sure that the store has no project and that the message asks for a first commit. |
| PRJ-9 | For each row of table 1, set a correct value and one value outside the limits. Make sure that the store gets only the correct values. Include 1023 MiB of memory and 255 processes in the incorrect values. |
| PRJ-10, PRJ-11 | Run `mindhead project set shop --cpus 2 --memory 4g`. Make sure that no value changes and that the error names the memory limit and its values. |
| PRJ-12 | Set the custom images `-x`, `a b` and a name of 252 characters. Make sure that the controller refuses each one. |
| PRJ-13 | Set a memory limit in the project and a different one for a workspace. Make sure that each new workspace has the correct limit. |
| PRJ-14 | Start a workspace, then change the host and the network mode of the project. Restart the workspace. Make sure that it has its old values. |
| PRJ-15 | Set a harness and a model, then set a different harness. Make sure that the model is `default`. |
| PRJ-16 | Set a memory limit, an image and a setup command. Set each one to an empty value. Make sure that the defaults are in effect. Set an empty source address. Make sure that the controller refuses it. |
| PRJ-17, PRJ-18 | Remove the definition of the harness that a project uses. Make sure that the client shows the problem and that a start fails with this cause. |
| PRJ-19 | Send each change from an agent in a workspace. Make sure that the controller refuses each one. |
| PRJ-63 | Set the publication setting to `allow` in each client. Make sure that the client shows the effect. |
| PRJ-20 | Set the setup command to `pwd; echo $BASH_VERSION`. Start a workspace. Make sure that its terminal shows `/workspace` and a version. |
| PRJ-21 | Set the setup command to `exit 3`. Start a workspace. Make sure that the person and the agent get the exit code 3. |
| PRJ-22, PRJ-23 | Write a port number in the place of the `allow` list. Make sure that the client shows the name `allow` and the cause without a restart. |
| PRJ-24 | Write incomplete JSON in the file during operation. Start a workspace. Make sure that it uses the last correct values. |
| PRJ-25 | Start the controller with incomplete JSON in the file. Make sure that the clients operate and that a new workspace gets an error with the path. |
| PRJ-26 | Write the name `alow` in the file. Make sure that the client shows this name. |
| PRJ-27, PRJ-28 | Add an unknown name to the file, then change a preference with the CLI. Stop the controller during many such writes. Make sure that the file is always complete and has the unknown name. |
| PRJ-31, PRJ-32 | Set secrets with the names `1A`, `A-B`, `PATH` and `LD_PRELOAD`, and one with an empty value. Make sure that the controller refuses each one. |
| PRJ-64, PRJ-65 | Set 100 secrets for a project, one of them with a name and a value of 64 KiB together. Make sure that each one is there. Set one more secret. Then make the secret of 64 KiB larger by 1 byte. Make sure that the controller refuses the two, names the limit and keeps the earlier values. |
| PRJ-65, PRJ-66 | Set secrets of 1000 KiB together for a project. For all projects, set a secret of 24 KiB that the harness uses. Start a workspace. Make sure that its harness starts with all these secrets. Make the secret for all projects larger by 1 byte. Then add a small secret to the project. Make sure that the controller refuses the two, and that each message names the limit of 1 MiB. |
| PRJ-33 | Set a secret with a known text. Record all data from the server to a window. Make sure that the text is absent. |
| PRJ-35 to PRJ-37 | Set secrets with the same names for two projects and for all projects. Read the environment of a harness in each project. Make sure that each value obeys the three requirements. |
| PRJ-60 to PRJ-62 | Set the login policy of a host to off. Give a project a key that its harness uses and a different secret. Start one workspace as a person and one as an agent. Make sure that the two workspaces get only the key. Make sure that the client and the answer to the agent name the other secret. |
| PRJ-38 | Start a workspace with a secret, then change the secret. Make sure that the client names the workspace. Restart it. Make sure that the name goes away. |
| PRJ-39, PRJ-40 | Damage the file with the secrets. Start a workspace. Make sure that no harness starts and that the file stays the same. |
| PRJ-41 | Remove a project with one workspace and one archived workspace. Make sure that the controller refuses it and gives the two names. |
| PRJ-42 | Remove a project with an orchestrator that has open tasks. Make sure that no workspace starts after the command. |
| PRJ-43, PRJ-44 | Make the snapshot of one workspace fail. Remove the project with `--agents`. Make sure that this workspace and the project stay, and that the client shows the cause. |
| PRJ-45 | Stop the controller during the removal many times. Make sure that the store has all records of the project or none of them. |
| PRJ-46 | Give a project a secret, a login and a serial device. Remove the project. Make sure that no data of the project is in the private files or in the store. |
| PRJ-47, PRJ-48 | Use a project on two hosts and disconnect one host. Remove the project. Connect the host again. Make sure that no host has the repository volume. |
| PRJ-49, PRJ-58, PRJ-59 | Remove a project with saved work. Make sure that you can read the work with only the path and the git reference from the answer. Make sure that each client lists the mirror with its size. |
| PRJ-57 | Remove a project whose mirror contains only commits of the origin. Make sure that the mirror is absent. |
| PRJ-50 | Calculate a checksum of the directory and of the branches of the origin before and after a removal. Make sure that they are the same. |
