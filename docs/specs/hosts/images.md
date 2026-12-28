# Images

Domain: Hosts
Identifier: IMG

## 1. Purpose

Each container of a workspace starts from an image.
The controller makes these images on the host that uses them, so that a person installs nothing there.
This specification tells what the images contain, when the controller makes them, and when a workspace gets a newer one.

## 2. Scope

This specification includes:

- the types of images and their contents
- the custom image of a project
- the network, the package registry and the certificate file of a build
- the name and the reuse of an image
- the decision to move a workspace to a newer image
- the removal of old images
- the information that a person gets about a build that fails.

These subjects are in other specifications:

- the user, the capabilities and the mounts of a container: ISO-1 to ISO-17 of Containers
- the special contents of the engine image: NST-14 to NST-19 of Nested engine
- the selection of a harness version, and the tests of a new version: HRN-15 to HRN-31 and HRN-51 to HRN-58 of Harnesses
- the exact versions and the hashes of downloads: TST-30, TST-31, TST-47, TST-48 and TST-51 of Tests
- the format of the settings that have an effect on a build: PRJ-12 and PRJ-22 of Projects
- the results of the engine commands, for example `image inspect`: ENG-1 to ENG-6 of Engine results
- the start of a workspace: Lifecycle.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| image | The initial files for a container. |
| custom image | An image that a project selects in the place of the base image of Mindhead. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| certificate file | A file in the PEM format with more certificate authorities that the product trusts. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| engine image | The image from which the controller makes an engine container. |
| nested engine | The rootless Podman service of one workspace. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| engine command | One call of the engine program on a host. |
| base image | The image that contains the tools that each workspace needs. |
| harness image | The base image together with one version of one harness. |
| workspace image | The image from which the controller makes a main container. |
| agent command | The `mindhead` command in a workspace. |
| helper image | The image for the gate and for temporary Mindhead containers. It contains no harness. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| owner | The one controller that has permission to control a workspace. |
| digest | A value that identifies the exact contents of an image. |
| global setting | One value that applies to the full installation and not to one project. |
| build input | One item that has an effect on the contents of an image, for example a version or a certificate. |
| move to a newer image | A restart that makes the containers of a workspace from the current image. |
| current image | An image with the name that the present build inputs give. |
| volume | A file system that the engine manages and keeps when a container stops. |
| workspace server | A program in a workspace that answers HTTP requests on a port. |
| terminal | The text interface that gives input to a program and shows its output. |
| last good image | The newest image of a harness on a host that was complete and that started a workspace. |
| time limit | The maximum time between the start and the end of a command or a request. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| image builder | The part of the controller that makes images through the engine of a host. |
| secret | A value with a name that Mindhead gives to a process as an environment variable and does not show. |
| login | A credential for an account, or a set of credential files for a project. |
| project setting | One value of a project that a person can change. |
| label | A name and a value that the engine keeps on a container. |
| failure | The result when the answer shows that the operation did not occur. |
| record | One item in the store, with a kind and an identifier. |
| test engine | An engine for tests that gives a set answer to each engine command. |

## 4. Concepts

### 4.1 The images and their layers

An image is a set of files. An engine can make a new image from an earlier one and store only the difference.
The controller uses this to share the large parts between workspaces.

Table 1: The images of Mindhead

| Image | Made from | Contents |
| --- | --- | --- |
| Base image | The operating system image of the settings | The tools of table 2 |
| Harness image | The base image | One harness in one version |
| Workspace image | The harness image, or a custom image | The supervisor, the agent command and the instructions for the agent |
| Helper image | The base image | The supervisor program, for the gate and for temporary containers |
| Engine image | The operating system image of the settings | Podman without root privileges, for the nested engine |

The operating system image is Ubuntu 26.04 with the digest that the release pins, if the person does not set a different one.
TST-59 to TST-62 of Tests give the rules for this digest.
The number of workspaces has no effect on the number of images.
All workspaces of one harness and one version on a host can use the same workspace image.

Table 2: The tools in the base image

| Group | Tools |
| --- | --- |
| Source code | `git`, `git-lfs`, `gh`, `patch`, `diff` |
| Search and data | `rg`, `fd`, `jq`, `less`, `file` |
| Network | `curl`, `openssl`, `ssh` |
| Archives | `zip`, `unzip`, `xz`, `zstd`, `bzip2` |
| Languages and build tools | Node, `npm`, Bun, Python 3 with `pip` and `venv`, a C compiler, `make`, `pkg-config` |
| Containers | The clients `docker`, `podman` and `docker compose` for the nested engine |
| Processes | `ps`, `lsof`, `tini` |

### 4.2 The directory of Mindhead in an image

All programs of Mindhead and the harness are below `/opt/mindhead`.
Some of these programs need the C library of the operating system from which they come.
The directory therefore contains this library also.
Thus a copy of the full directory into a different image operates there, also if that image has an older library.

The agent has its own tools first in its search path, then the tools of Mindhead, then the tools of the image.
The Node and Python versions of a project stay in effect for the project.
The harness always uses the Node version of Mindhead.

### 4.3 A custom image

A project can need a special set of tools, for example the tools for a microcontroller.
The person then sets the name of an image, for example `docker.io/espressif/idf:v6.0`.
The controller gets this image, adds `/opt/mindhead` and the user of the agent, and uses the result as the workspace image.

The image must have the C library `glibc`, because the tools of Mindhead need it.
Debian, Ubuntu and Fedora have it. Alpine does not have it.
The image also needs `git`. The build can install it if the image has the program `apt-get` or `dnf`.

A name such as `example/tools:latest` is not a fixed set of files.
The owner of the image can put new contents behind the same name.
The host then still has the old contents, and nobody sees the difference.
A digest identifies the exact contents, and a new request to the server shows if they changed.
The controller stores the digest with the project and uses it on each host.
All agents of the project then have the same tools, and a change comes only from a person.

### 4.4 What a build needs

A build runs on the engine of the host and not in a workspace. It needs a network connection.
It gets data from three places: the package server of the distribution, the package registry and, for a custom image, a container registry.

In some companies, a build cannot reach these places without help.
Three global settings are for this condition:

- `build.network` gives the network of the build. The value `host` uses the network of the host directly.
- `build.registry` gives the address of a package registry of the company, in the place of `https://registry.npmjs.org`.
- `build.caFile` gives a certificate file. A company that examines encrypted traffic uses its own certificate authority.
  Without this certificate, each download fails.

The certificate file contains public data only.
A password in the address of a package registry is different.
A build argument stays in the history of an image, and each account with access to the engine can read it.
The two engines have different functions for a secret in a build.
Thus a build can use only a package registry that needs no sign-in.

The person can set a different operating system image, for example a copy of the Ubuntu image on a server of the company.
The build uses `apt-get` and the package names of Ubuntu, thus the image must be an Ubuntu image.
The value `ID=ubuntu` in the file `/etc/os-release` of the image shows this.
A person who needs a different distribution uses a custom image.

### 4.5 The name of an image

The controller calculates the name of an image from its build inputs. Examples of build inputs are:

- the instructions of the build and the files of Mindhead in the image
- the name of the operating system image
- the version of the harness
- the package registry, the build network and the contents of the certificate file
- the digest of a custom image.

A name has the form `localhost/mindhead/<type>:<hash>`.
If all build inputs are the same, the name is the same, and a build is not necessary.
If one build input changes, the name changes, and the new image goes adjacent to the old one.
Thus the question "Is this image up to date?" becomes the question "Is an image with this name on the host?".
A workspace that runs keeps its old image, and nothing changes for it.

The calculated name does not show changes behind the names of the build inputs.
A new build with the same name can get newer packages of the operating system.
The digest of the operating system image is a build input, thus a release with a newer digest gives a new name.

### 4.6 The move to a newer image

A new version of Mindhead or of a harness gives new image names.
A workspace can get the current image at its next start, because each start makes new containers.
Its volumes stay, and the harness continues its conversation.
The project setting for newer images permits this or prevents it. Table 1 of Projects gives the setting and its default.
If the setting is `off`, a stopped workspace keeps its image until the person requests a move.

An agent can run for days without a start. It then uses an old supervisor and an old harness.
A move ends all processes in the workspace.
The agent, a build or a development server then stops in the middle of its work.
Thus the controller never moves a workspace whose agent works. The client offers the move, and the person decides.
The person can move a workspace at any time with `mindhead restart <workspace>`.

For an idle agent, table 3 of Harnesses gives the conditions of a move without a command.
HRN-28 of Harnesses also keeps the version before the current one on each host.

### 4.7 A new version that does not install

A new harness version can fail to install, for example because a package is not complete.
An agent with an older version is better than no agent.
Thus the controller keeps the last good image of each harness on each host and uses it in this case.

### 4.8 The removal of old images

Each image of a version uses some hundred megabytes.
The engine refuses the removal of an image that a container uses, unless the command contains a force option.
A stopped container also uses its image.
Images depend on each other. Thus the controller removes a workspace image before the harness image below it.

An image from an update can go away when no container uses it.
A person starts a full removal of old images with `mindhead prune [<host>]`.

### 4.9 A build that fails

The output of a build can have thousands of lines, and the cause is frequently not in the last line.
A person who reads only "exit code 1" cannot repair the problem.

Table 3: The causes of a failed build

| Cause | Example of the next step |
| --- | --- |
| No connection to a server | Examine the network of the host, or set `build.network` to `host`. |
| A certificate that the build does not trust | Set `build.caFile`. |
| A server that refuses access | Sign in to the container registry on the host with the engine program. |
| A package registry that needs a sign-in | Set `build.registry` to a package registry without a sign-in. |
| An operating system image that is not Ubuntu | Set `baseImage` to an Ubuntu image, or use a custom image for the project. |
| A name or a version that the server does not have | Correct the image name or the version. |
| A hash or a signature that is not correct | Do not continue. Tell the owner of the server. |
| No free space on the host | Remove old images with `mindhead prune`. |
| A custom image that does not have the necessary programs | Use an image with `glibc`, and with `git`, `apt-get` or `dnf`. |
| A time limit | Try again, or examine the speed of the network. |
| Not known | Read the last lines of the output. |

## 5. Requirements

### Contents

- **IMG-1** The base image must contain the tools of table 2.
- **IMG-2** The image builder must put all Mindhead programs and the harness below `/opt/mindhead`.
- **IMG-3** The workspace image must have the user `agent` with the identifier 59000 and the home directory `/home/agent`.
- **IMG-4** The image builder must make images for the processor types `x86_64` and `arm64`.
- **IMG-5** The image builder must not put a secret, a login or a file of a project in an image.
- **IMG-6** The image builder must not put a secret or login in a label, a build argument or an image history.
- **IMG-7** The controller must refuse a package registry address that contains a user name or a password.
- **IMG-44** If a package registry needs a sign-in, the image builder must stop with a message that names this condition.
- **IMG-45** If the operating system image is not an Ubuntu image, the image builder must stop and name this condition.

ISO-1, ISO-12 and ISO-13 of Containers give the user and the mount points of a container.

### Custom images

- **IMG-8** The Mindhead programs must operate in a custom image that has an older `glibc` version than the base image.
- **IMG-9** If a custom image has no `glibc`, the image builder must stop with a message that names this condition.
- **IMG-10** If a custom image has no `git`, the image builder must install it with `apt-get` or `dnf`.
- **IMG-11** If the build cannot install `git`, the image builder must stop with a message that names the necessary programs.
- **IMG-12** The controller must use the digest of a custom image as a build input.
- **IMG-13** The client must show the digest of each custom image and the time when the host got it.
- **IMG-14** When a person requests an update of a custom image, the controller must get and store its digest again.
- **IMG-46** Without such a request, the controller must use the stored digest of the custom image on each host.
- **IMG-47** If a host cannot get the stored digest, the controller must stop the start and show the cause.

### Network, registry and certificates

- **IMG-15** The controller must use the network of `build.network` for each build.
- **IMG-16** If `build.registry` has a value, the image builder must get each `npm` package from that address only.
- **IMG-17** The image builder must add the certificates of `build.caFile` to the trusted certificates of each image.
- **IMG-18** If the controller cannot read `build.caFile`, it must stop before the build and show the path.
- **IMG-19** The image builder must not set the certificate check of a download to off.

TST-31, TST-47, TST-48 and TST-51 of Tests give the integrity checks of the downloads.

### Names and reuse

- **IMG-20** The controller must calculate the name of each image from all its build inputs.
- **IMG-21** If the host has the image with the calculated name, the controller must use it without a build.
- **IMG-22** The controller must make each Mindhead image on the host that uses it.
- **IMG-23** If two starts need the same absent image on one host, the controller must do only one build.
- **IMG-24** If one of these starts ends early, the controller must continue the build for the other start.
- **IMG-25** If a build does not end in 45 minutes, the controller must stop it.
- **IMG-26** If the download of a custom image does not end in 30 minutes, the controller must stop it.

ENG-11 of Engine results applies if the engine does not tell that an image is absent.

### Newer images

- **IMG-27** If the project permits newer images, the controller must use the current image at each start.
- **IMG-48** If the project does not permit newer images, the controller must use the image of the last start again.
- **IMG-49** If that image is absent, the controller must refuse the start and offer the move.
- **IMG-50** At the first start and at a restart command of a person, the controller must use the current image.
- **IMG-51** The controller must not start a move without a command for a workspace whose agent works.
- **IMG-52** If the project does not permit newer images, the controller must move a workspace only when a person requests it.
- **IMG-32** Before a move on a command of a person, the client must show the processes that the move ends.
- **IMG-33** For each workspace whose image is not the current image, the client must show this and offer the move.

IMG-27 and IMG-50 do not apply to a pinned version or to a version that the host cannot install.
HRN-30 and HRN-25 of Harnesses give the image for these two cases.
LFC-16 of Lifecycle tells that the harness continues its conversation after a move.

### Removal of images

- **IMG-34** On `mindhead prune`, the controller must remove unused Mindhead images, except current images and those of IMG-36 and HRN-28.
- **IMG-35** The controller must not remove an image with a force option.
- **IMG-36** The controller must keep the last good image of each harness until a newer image starts a workspace.
- **IMG-37** The controller must not remove an image that Mindhead did not make.
- **IMG-38** After `mindhead prune`, the client must show each removed image and each failure with its cause.

### Failures

- **IMG-39** During a build, the client must show the type of the image and the last line of the output.
- **IMG-40** If a build fails, the client must show the image type, the cause of table 3 and the next step.
- **IMG-41** If a build fails, the client must also show the last 40 lines of the output.
- **IMG-42** If the output does not show the cause, the client must show that the cause is not known.
- **IMG-43** After a failed build, the controller must do the build again when a person requests it.

The numbers IMG-28 to IMG-31 are out of use.
HRN-25 and HRN-26 of Harnesses give the rules for a version that a host cannot install.
HRN-32 to HRN-34 of Harnesses give the conditions for a move of an idle agent without a command.
IMG-36 applies only to a host that is in the store. HST-58 of Hosts deletes the images when a person removes the host.

## 6. Verification

Some procedures use a test package registry and a test container registry: servers that give set answers.
Do the other procedures on a host with a real engine.

| Requirement | Procedure |
| --- | --- |
| IMG-1 | Make the base image. Run each tool of table 2 with its version option. Make sure that each exit code is 0. |
| IMG-2 | Compare the files of the workspace image with those of the operating system image. Make sure that each Mindhead program and the harness are below `/opt/mindhead`. |
| IMG-3 | Read the account data in a workspace image and in a custom workspace image. Make sure that the user, the identifier and the home directory are correct. |
| IMG-4 | Make all images on a host of each processor type. Start a workspace on each host. Make sure that the agent starts. |
| IMG-5, IMG-6 | Set a secret and a login with known texts. Make all images. Look for the texts in the files, the labels and the history. Make sure that they are absent. |
| IMG-7 | Set `build.registry` to `https://a:b@registry.example`. Make sure that the controller refuses the value and that no build starts. |
| IMG-44 | Set `build.registry` to a test package registry that answers with the status `401`. Make sure that the build stops and that the message names the sign-in. |
| IMG-45 | Set `baseImage` to a Debian image. Make sure that the build stops and that the message names Ubuntu. |
| IMG-8 | Use a custom image with a `glibc` version from 2020. Start a workspace. Make sure that the supervisor and the `docker` client operate. |
| IMG-9 | Use an Alpine image. Make sure that the message names `glibc`. |
| IMG-10, IMG-11 | Use images without `git`: one with `apt-get`, one with `dnf` and one with neither. Make sure that only the third build fails, with a message that names the programs. |
| IMG-12, IMG-14, IMG-46 | Put new contents behind the same name in the test container registry. Start a workspace on the same host and one on a new host. Make sure that the two have the old contents. Request an update. Make sure that the next workspace has the new contents. |
| IMG-47 | Delete the contents of the stored digest from the test container registry. Start a workspace on a new host. Make sure that no container starts and that the client shows the cause. |
| IMG-13 | Start a workspace with a custom image. Make sure that the client shows the digest that the engine gives, and the time. |
| IMG-15 | Set `build.network` to `host`. Record the build commands. Make sure that each one has this network. |
| IMG-16 | Set `build.registry` to the test package registry. Block the public registry. Make sure that all images build. |
| IMG-17 | Use a package registry with a certificate of a private authority, and set `build.caFile`. Make sure that the build and a download in a workspace succeed. |
| IMG-18 | Set `build.caFile` to an absent path. Request a start. Make sure that no build starts and that the client shows the path. |
| IMG-19 | Use a package registry with a certificate that nobody trusts. Make sure that the build fails with the certificate cause. |
| IMG-20 | Change each build input of section 4.5, one at a time. Make sure that the image name changes each time. |
| IMG-21 | Start two workspaces, one after the other. Make sure that the second start sends no build command. |
| IMG-22 | Block all access to a container registry after the operating system image is on the host. Make sure that all images build there. |
| IMG-23, IMG-24 | Start two workspaces at the same time on a host without images. Stop the first start during the build. Make sure that one build runs and that the second workspace starts. |
| IMG-25, IMG-26 | Use a test clock and servers that send one byte in each minute. Make sure that the controller stops the build after 45 minutes and the download after 30 minutes. |
| IMG-27 | Stop a workspace of a project that permits newer images. Install a new harness version. Start the workspace. Make sure that it has the new version. |
| IMG-48, IMG-49 | Do the procedure for IMG-27 with the project setting `off`. Make sure that the workspace has the old version. Stop it and delete its image with the engine. Start it. Make sure that the controller refuses the start and that the client offers the move. |
| IMG-50, IMG-52 | Set the project setting to `off` and install a new version. Start a new workspace, and restart an old one with a command. Make sure that the two have the new version. Leave a third workspace idle. Make sure that no move occurs. |
| IMG-51 | Install a new version during a turn of an agent. Let the turn continue for 10 minutes. Make sure that the controller does not stop a process of the workspace. |
| IMG-32 | Start a workspace server and a shell in a workspace. Run `mindhead restart <workspace>`. Make sure that the client names the two processes before the restart. |
| IMG-33 | Install a new version during the work of an agent. Make sure that the client marks the workspace and offers the move. |
| IMG-34, IMG-35 | Make images of two versions, and keep one stopped workspace on the old version. Run `mindhead prune`. Make sure that only the unused old images go away and that no command has a force option. |
| IMG-36 | Install a new version that does not start. Run `mindhead prune`. Make sure that the last good image stays. |
| IMG-37 | Put an image of a different program on the host. Run `mindhead prune`. Make sure that the image stays. |
| IMG-38 | Set the test engine to refuse one removal. Run `mindhead prune`. Make sure that the client shows the removed images and the refused one with its cause. |
| IMG-39 | Start a workspace on a host without images. Make sure that the client shows each image type and that the line changes. |
| IMG-40, IMG-41 | Cause each condition of table 3. Make sure that the client shows the correct cause, the next step and the last 40 lines. |
| IMG-42 | Make a build end with exit code 1 and an unknown text. Make sure that the client shows the cause not known. |
| IMG-43 | Let a build fail through a network failure. Repair the network. Request the start again. Make sure that a new build starts. |
