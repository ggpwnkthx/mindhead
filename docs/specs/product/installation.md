# Installation

Domain: Product
Identifier: INS

## 1. Purpose

A person must be able to get Mindhead, keep it current and delete it without a loss of work.
An upgrade that stops agents, a backup that omits saved work or objects that stay on a host are faults of the product.
This specification tells you how Mindhead comes to a machine, how it changes versions and how it goes away.

## 2. Scope

This specification includes:

- the two forms in which a person gets Mindhead
- the first start
- the directories in which Mindhead keeps its configuration, its state and its data
- the upgrade of Mindhead when workspaces run
- the backup, the recovery from a backup and the machine move
- the uninstallation, with the objects on hosts
- the releases: versions, change lists, checksums, signatures and license texts
- the commands for these operations.

This specification does not include:

- the schema version, the migration and the refusal of newer data. Refer to STO-12 to STO-19 and STO-55 of Store.
- the images of workspaces and how the controller builds them. Refer to IMG-20 to IMG-27 and IMG-44 to IMG-52 of Images.
- the versions of harnesses. Refer to HRN-15 to HRN-31 and HRN-51 to HRN-60 of Harnesses.
- how a person adds, examines and removes one host. Refer to HST-1 to HST-15 and HST-49 to HST-66 of Hosts.
- the removal of one workspace and its snapshot. Refer to LFC-25 to LFC-28 of Lifecycle and SNP-17 to SNP-26 and SNP-48 to SNP-54 of Snapshot.
- the form, the options and the output of each command. Refer to table 1 and CLI-9 of Command line.
- the records and the stored files in detail. Refer to DAT-9 and DAT-34 of Data model.
- the supported platforms. Refer to PRD-27 to PRD-33 of Product definition.
- the logs. Refer to DGN-1 to DGN-15, DGN-45 to DGN-48 and DGN-50 of Diagnostics.
- the license, the price and the conditions for an external part. Refer to PRD-42 to PRD-46 of Product definition.
- packages for the package managers of operating systems. They are not in the first complete case, and no specification includes them. A person installs Mindhead from a release or from source.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| CLI | The `mindhead` command on the machine of the person. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| store | The database in which the controller keeps its records. |
| record | One item in the store, with a kind and an identifier. |
| schema version | The number that identifies the structure of the records in a store. |
| migration | The conversion of a store from one schema version to a newer one. |
| protocol version | The number that identifies the rules of the frame protocol. |
| link | The data connection between the controller and one supervisor. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| saved work | A snapshot that is in the mirror. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| owner | The one controller that has permission to control a workspace. |
| controller identifier | The value that identifies one controller and its store. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| object | A container, a volume, a network or an image on a host. |
| image | The initial files for a container. |
| volume | A file system that the engine manages and keeps when a container stops. |
| label | A name and a value that the engine keeps on a container. |
| login | A credential for an account, or a set of credential files for a project. |
| key | A secret value that gives a program access to a service. |
| credential | Data that gives a program access to a service. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. |
| automatic run | A set of checks that a build service starts without a person. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| control socket | The local socket of `ssh` that lets many commands use one connection. |
| end-to-end suite | The set of tests that use the whole product on a real engine. |
| engine command | One call of the engine program on a host. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| provider | A service with an account or a key that a harness can use. |
| reference workload | The approved conditions for the performance tests. |
| revision | A value that identifies a version of the state. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| task | A unit of work for an agent. |
| terminal | The text interface that gives input to a program and shows its output. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| turn | The work of an agent in response to one input. |
| unreadable file | A file or a directory that the supervisor cannot read. |
| person | A human who uses Mindhead. |
| project | A repository source and the settings for the workspaces that use it. |
| platform | An operating system together with a processor type. |
| program file | One file that contains all of Mindhead for one platform and that the operating system can start. |
| source distribution | The source code of Mindhead, with the list of the packages that it needs. |
| configuration directory | The directory in which the controller keeps the settings, the logins and the keys of the person. |
| state directory | The directory in which the controller keeps the store, the server contact file and the logs. |
| data directory | The directory in which the controller keeps the mirrors. |
| Mindhead directories | The configuration directory, the state directory and the data directory together. |
| release | A version of Mindhead that the project publishes for persons. |
| product version | The version number of a release, in the form `MAJOR.MINOR.PATCH`. |
| change list | The text of a release that tells what changed after the release before it. |
| upgrade | The change from one release of Mindhead to a newer release on one machine. |
| store copy | The copy of the store that the controller makes before a migration. Refer to STO-14 of Store. |
| backup file | One file that contains the data that a person needs to make the controller again. |
| backup recovery | The operation that puts the contents of a backup file into the Mindhead directories. |
| backup description | The part of a backup file with the product version, the schema version, the time, the machine identifier and a checksum of each other part. |
| machine identifier | A value in a backup file that identifies the machine on which the person made the backup. |
| move | A restart of an idle agent in a new version of its harness, in the same conversation. |
| machine move | A backup on one machine and a backup recovery on a different machine, after which only the new machine controls the workspaces. |
| uninstallation | The operation that deletes Mindhead, its directories and its objects on hosts. |
| use case | A result that a user gets from the product, with a short example. |
| first complete case | The one set of items for which the product is complete, with tests, before a second set comes. |
| secret value | A credential, a secret, the server token or a sign-in code. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| main version | The first number of a version. |
| checksum file | The file of a release that contains the SHA-256 checksum of each program file. |
| build service | The service that makes the program files of a release from a revision, without a person. |
| build certificate | A certificate with a life of minutes that names the build service and the repository of the project. |
| public signature record | A public record to which a person can only add, and that lists each signature of a release. |
| passphrase | Secret text that a person types and from which a program makes an encryption key. |
| machine-move mark | The record in a store that tells that a different machine controls the workspaces. |
| view preference | A choice of a person about the display, for example the width of a panel. |
| external part | A program, a file or an image of a different maker that a release contains or that an image build downloads. |
| license | The conditions of a maker for the use, the copies and the changes of a program. |
| license notice | The part of a release that lists each external part with its license. |
| MIT license | A license that permits use, copies, changes and distribution without payment. Each copy must contain the text of the license. |

## 4. Concepts

### 4.1 The two forms of Mindhead

A person gets Mindhead in one of two forms.

**The program file.** A release has one program file for each platform.
The file contains the controller, the server, the CLI, the window, the supervisor program and the image definitions.
The person copies the file to a directory of the command path and starts it.
The file needs no language runtime and no other file of Mindhead.

**The source distribution.** A developer gets the source code and a language runtime.
One command installs the packages. A second command starts Mindhead from the source.
A list in the source distribution gives the exact version and an integrity value for each package.
The same source thus gives the same program on each machine.

In the two forms, the command is `mindhead`, and the behavior is the same.

### 4.2 Where Mindhead keeps its data

Mindhead writes to three directories on the machine of the person.
They obey the rules for user directories of Linux desktops, which use the variables in table 1.
If `MINDHEAD_HOME` has a value, the three directories are `config`, `state` and `data` below that path.

Table 1: The locations of the data

| Location | Default path | Contents |
| --- | --- | --- |
| Configuration directory | `$XDG_CONFIG_HOME/mindhead`, or `~/.config/mindhead` | The settings files, the logins and the keys |
| State directory | `$XDG_STATE_HOME/mindhead`, or `~/.local/state/mindhead` | The store, the store copies, the controller identity file, the server contact file, the logs |
| Data directory | `$XDG_DATA_HOME/mindhead`, or `~/.local/share/mindhead` | The mirrors, with the saved work, and the data of Git LFS and submodules |
| Directory of control sockets | Below `$XDG_RUNTIME_DIR`, or in the temporary directory | The control sockets of `ssh`. They go away when the connections close. |
| Browser | The local storage for the address of the server | The view preferences of the window, and text that the person did not send |
| Each host | The engine of the host | The objects with the label `mindhead.managed`: containers, volumes, networks and images |

A host has no file and no service of Mindhead outside its engine.
The work of an agent is in the volumes of its workspace on the host.
The mirror on the machine of the person contains the saved work of removed workspaces.

### 4.3 The first start

At the first start, Mindhead has no directories, no store and no host.
The controller makes the directories and an empty store, and gets a controller identifier.
It then examines the machine for `git`, `ssh` and an engine.
The examination of the engine has three results: an engine answers, no engine is there, or the result is not known.
An example of the last result is an engine program whose service does not answer.

A machine without an engine can still run the controller. The workspaces then run on remote hosts.
The first workspace on a host needs images, and the build of the images takes some minutes.

### 4.4 The versions

Four numbers change at different times.

| Number | What it identifies | Where a change has an effect |
| --- | --- | --- |
| Product version | A release | The person sees it with `mindhead --version` and in the change list. |
| Schema version | The structure of the records | The store. A newer controller does a migration. An older controller refuses a newer store. |
| Protocol version | The rules of the link | Each supervisor that runs. TRN-30 of Transport tells which protocol versions the controller accepts. |
| Image version | The contents of the images of workspaces | Each new container. A container that runs keeps its old image. |

### 4.5 An upgrade when workspaces run

A person replaces the program file and starts the controller again. The workspaces run during this time.
Each `running` workspace contains the supervisor of the old release, because the supervisor is in the image.
The agent in that workspace is possibly in a turn.

The new controller does these steps:

1. It gets write access to the store. A controller of the old release that still runs prevents this.
2. If the schema version is older, it makes a store copy and does the migration.
3. It reads its configuration files.
4. It connects to each `running` workspace.

A controller speaks its own protocol version and the protocol version of the release before it.
A supervisor with one of these two protocol versions continues to work with the new controller.
An upgrade from one release to the next release thus stops no contact with a workspace.

The controller refuses a supervisor with an older protocol version.
Its workspace continues to run, and its agent continues its turn, but the person cannot use the terminal.
Only a restart of the workspace gives it the new supervisor, and a restart ends the turn of the agent.
Thus the person decides when each such workspace starts again.

A direct upgrade is possible from each release of the same main version and of the main version before it.
From an older release, the person first installs a release between the two.

A person can also go back to the old release. The old controller refuses the newer store.
The store copy has the records from the time before the migration.
With the store copy, the old controller starts. It then finds newer workspaces on the hosts through adoption.

### 4.6 A backup and a backup recovery

A backup file contains what no other location has.

Table 2: The contents of a backup file

| Part | In the backup file | Reason |
| --- | --- | --- |
| The store | Yes | It contains the records of hosts, projects, workspaces and tasks. |
| The settings files | Yes | A person wrote them. |
| The saved work in each mirror | Yes | After a removal, the mirror has the only copy. |
| The other commits of each mirror | No | The controller can get them from the origin again. |
| The logins and the keys | Only on request, with encryption | They are secrets. A passphrase of the person protects them. |
| The logs and the store copies | No | They are not necessary for a backup recovery. |
| The volumes of the workspaces | No | They are on the hosts, and they are large. |

The store changes during the work of the controller.
A copy of the store file at a random moment can contain one half of a change.
Thus the backup uses one consistent read of the store.

If the person requests the logins and the keys, the backup command asks for a passphrase.
It makes a key from the passphrase with a function that needs much memory for each attempt.
It encrypts the part with that key, and the encryption also shows each later change to the part.
Without the passphrase, a backup recovery gives all other parts, and the person signs in again.

A backup recovery writes the parts back into the Mindhead directories.
The controller then compares its records with the objects on the hosts.
A workspace that came after the backup has no record. The controller finds it through adoption.
A workspace that a person removed after the backup has a record but no objects.

### 4.7 The machine move

A person gets a new machine and wants to continue there with the same workspaces.
A backup on the old machine and a backup recovery on the new machine give the new controller the same controller identifier.
The new controller is thus the owner of the workspaces on remote hosts.

Three conditions are important:

- Two controllers with the same controller identifier can give contrary commands to one workspace. After a machine move, only one of them must control workspaces.
- The workspaces on the local host of the old machine do not move. Their volumes are in the engine of the old machine.
- The `ssh` configuration and the keys of the person are not a part of Mindhead. The person moves them separately.

The backup command for a machine move writes a machine-move mark into the store of the old machine.
The mark contains the machine identifier of the old machine.
A controller on that machine then refuses each change to a workspace.
A controller on a different machine does not obey the mark, because its machine has a different machine identifier.
The mark needs no host that answers at the time of the machine move.
A person can cancel the machine move on the old machine, if no controller started from the backup file.

### 4.8 The uninstallation

An uninstallation deletes data in three locations: the hosts, the Mindhead directories and the program file.
The volumes of workspaces and the saved work in the mirrors contain work.
Thus the uninstallation uses the conditions of a removal for each workspace.
It keeps the data directory with the mirrors, unless the person selects the deletion of the saved work.

A second controller on the same host can use the same images.
The uninstallation removes an image only if no container of a different owner uses it.

A host can be offline at the time of the uninstallation.
Its objects then stay, and after the uninstallation no controller knows them.
The person needs a list of these objects, with a command for the engine that deletes them.

A login stays valid at its provider after the uninstallation deletes the file.
A copy that an agent sent away also stays valid. Only the provider can end it.

The uninstallation cannot delete the local storage of a browser.
It tells the person how to delete these values, and the window deletes them when the person selects "Sign out".

### 4.9 A release

A release has these parts:

- a product version
- one program file for each platform
- a change list
- a checksum file and a signature
- the text of the MIT license
- a license notice.

A checksum lets a person find a damaged or changed download.
A signature shows that the checksum file comes from the project and not from a different person.

The product version obeys the rules of semantic versioning.
A new main version tells that a person must change something, for example a settings file or a script.
The second number tells of new functions, and the third number tells of corrections only.

No person of the project keeps a secret key for signatures.
The build service gets a build certificate for each release and signs the checksum file with it.
A public signature record keeps the signature and the build certificate.
A person examines three facts: the signature, the name of the repository in the build certificate, and the record.
This is the practice of command-line tools that publish program files from a build service.

A second build of the same revision does not always give the same bytes.
The first complete case does not need this property. The package list of INS-5 is the base for it.
The change list tells a person before an upgrade what the upgrade changes.
The most important parts of the change list are a new schema version, a new protocol version and a corrected security fault.

The license notice lists the external parts in two groups: the parts in the release, and the parts that an image build downloads.
The project does not distribute the second group. The host of the person gets these parts directly from their makers.
A harness that a person defines and an image that a person selects are not external parts of Mindhead.

## 5. Requirements

### How a person gets Mindhead

- **INS-1** Each release must have one program file for each platform that has the level `supported` for the controller.
- **INS-2** The program file must start without a language runtime and without any other file of Mindhead.
- **INS-3** The controller must take the supervisor program and the image definitions from its own program, not from a network.
- **INS-4** The source distribution must start Mindhead after one command that installs its packages.
- **INS-5** The source distribution must give the exact version and an integrity value for each package that it installs.
- **INS-6** The installation and the start of Mindhead must not need `root` privileges.

### First start and directories

- **INS-7** The controller must make each Mindhead directory with the mode `0700`.
- **INS-8** If `MINDHEAD_HOME` has a value, the controller must keep the Mindhead directories below that path.
- **INS-9** Without `MINDHEAD_HOME`, the controller must use the paths of table 1.
- **INS-10** The controller must write files only in the locations of table 1 and in paths that a person gives.
- **INS-11** At the first start, the controller must report for each engine program one of these: found, absent or not known.
- **INS-12** If the machine has no engine, the controller must start and tell the person how to add a remote host.
- **INS-13** If `git` or `ssh` is absent, the CLI must name the absent program and the use cases that need it.

### Upgrade

- **INS-15** The controller must start with the Mindhead directories of each release of its main version and the one before.
- **INS-51** If the Mindhead directories come from an older release, the controller must stop and name a release between the two.
- **INS-16** The controller must not stop, start again or change a `running` workspace because of an upgrade, except for a move.
- **INS-17** If the controller refuses a supervisor for its protocol version, each client must show that the workspace needs a restart.
- **INS-18** If the CLI and the server have different versions, the CLI must show the two versions and the next step.
- **INS-20** The controller must not write a settings file that it cannot read, and must give the position of the error.
- **INS-22** During a migration, the CLI must tell the person that a migration is in progress.
- **INS-23** The command `mindhead downgrade` must put a store copy in the place of the store.

### Backup

- **INS-24** The command `mindhead backup <file>` must write one backup file with the parts of table 2.
- **INS-25** If the controller runs, the backup command must still write a store that contains only complete changes.
- **INS-26** The backup file must contain a backup description.
- **INS-27** The backup command must not write a login or a key into the backup file unless the person requests this.
- **INS-28** The backup file must contain each saved work of each mirror.
- **INS-29** The backup command must tell the person that the volumes of the workspaces are not in the backup file.
- **INS-52** If the person requests credentials in the backup file, the backup command must encrypt them with a passphrase.
- **INS-53** The backup command must read the passphrase from the terminal and must refuse a passphrase of fewer than 12 characters.

### Backup recovery and machine move

- **INS-30** The command `mindhead recover <file>` must refuse a backup file with a part that does not agree with its checksum.
- **INS-54** With an incorrect passphrase, the backup recovery must write no credential and must tell the person to sign in again.
- **INS-31** The backup recovery must refuse to start if a controller runs with the same Mindhead directories.
- **INS-32** If the Mindhead directories contain data, the backup recovery must keep a copy of that data before it writes.
- **INS-33** After a backup recovery, the controller must not remove an object because the store has no record of it.
- **INS-34** Before a machine move, the backup command must list each workspace on the local host of the old machine.
- **INS-35** On a different machine, the controller must keep the records of those workspaces and show them as not moved.
- **INS-14** After a machine move, the controller on the old machine must refuse each command that changes a workspace.
- **INS-55** The backup command for a machine move must write the machine-move mark before it reads the store.
- **INS-56** The controller must obey a machine-move mark only if the mark contains the machine identifier of its own machine.
- **INS-57** The CLI must cancel a machine move only after the person confirms that no controller uses the backup file.

### Releases

- **INS-36** Each release must give a SHA-256 checksum for each program file.
- **INS-37** Each release must give a signature for its checksum file that the build service made with a build certificate.
- **INS-58** The project must put each release signature and its build certificate into a public signature record.
- **INS-59** Each release must tell a person the command that examines the signature, and the repository name in the build certificate.
- **INS-38** Each release must have a product version of the form `MAJOR.MINOR.PATCH` that no other release has.
- **INS-39** The change list must tell if the release changes the schema version, the protocol version or a settings file.
- **INS-40** The change list must name each corrected security fault and the oldest release from which a direct upgrade is possible.
- **INS-41** The project must make a release only from a revision for which the automatic run passed.
- **INS-42** The controller must not download or install a new release of Mindhead by itself.
- **INS-64** Each release must contain the text of the MIT license.
- **INS-65** Each release must contain a license notice that lists each external part with its maker and its license.
- **INS-66** The license notice must tell for each external part if the release contains it or an image build downloads it.
- **INS-67** If the license of an external part is not known, the build service must stop the build of the release.

### Uninstallation

- **INS-43** Before the command `mindhead uninstall` deletes an item, it must list each item that it will delete, for each host.
- **INS-44** The uninstallation must obey SNP-24 of Snapshot for each workspace before it deletes a volume.
- **INS-45** The uninstallation must not delete the saved work without an answer of the person to the number of saved works.
- **INS-60** Without the option that deletes the saved work, the uninstallation must keep the data directory and print its path.
- **INS-46** The uninstallation must remove from each host each object that this controller owns.
- **INS-47** The uninstallation must not remove an object that a different controller owns or uses.
- **INS-48** If a host gives a failure or not known, the uninstallation must print the objects that stay on that host.
- **INS-49** If an object of INS-48 stays on a host, the uninstallation must not report that it is complete.
- **INS-61** The uninstallation must print each image that stays because a container of a different owner uses it.
- **INS-50** At its end, the uninstallation must tell the person that each login stays valid at its provider.
- **INS-62** At its end, the uninstallation must tell the person how to delete the local storage of the window.
- **INS-63** When the person selects "Sign out", the window must delete each value of Mindhead from the local storage.

HRN-32 to HRN-34 of Harnesses give the conditions for a move. INS-16 does not apply to it.
PRJ-24 to PRJ-27 of Projects give the rules for a settings file that is not correct.
TRN-30 of Transport gives the protocol versions that the controller accepts. INS-17 gives only what the clients show.
SNP-21 of Snapshot lets only a person give the loss confirmation of INS-44.
Table 9 of Command line gives the options of the commands in INS-23, INS-24, INS-30, INS-34, INS-43 and INS-57.
CMP-17 of Components gives the values that the window can keep in the local storage.
The numbers INS-19 and INS-21 are out of use.

## 6. Verification

The procedures use a real engine for INS-33, INS-46 and INS-47, and a test engine for the other procedures.
"A new machine" is a system with the operating system of a `supported` platform and no file of Mindhead.

| Requirement | Procedure |
| --- | --- |
| INS-1 | List the files of a release. Make sure that there is one program file for each `supported` platform of the controller. |
| INS-2 | Copy only the program file to a new machine without a language runtime. Start it. Make sure that the window opens. |
| INS-3 | Block all network access of the machine except the route to one host. Start a workspace on that host. Make sure that the images and the supervisor come from the program file. |
| INS-4 | Get the source distribution on a new machine with the runtime. Run the install command and the start command. Make sure that the window opens. |
| INS-5 | Read the package list. Make sure that each package has one exact version and an integrity value. Change one package in a local registry. Make sure that the install command fails. |
| INS-6 | Do the procedures for INS-2 and INS-4 with a user account that cannot get `root` privileges. |
| INS-7 | Start the controller on a new machine. Read the mode of each Mindhead directory. Make sure that each mode is `0700`. |
| INS-8 | Set `MINDHEAD_HOME` to a temporary path. Do a start, add a project and remove a workspace. Make sure that all new files are below that path or in the directory of control sockets. |
| INS-9 | Set the three `XDG` variables, then clear them. Start the controller each time. Make sure that the directories are at the paths of table 1. |
| INS-10 | Record each file write of the controller during the end-to-end suite. Make sure that each path is in a location of table 1 or came from a command. |
| INS-11 | Start the controller with an engine that answers, then with no engine program. Then use an engine program whose service does not answer. Make sure that the reports are found, absent and not known. |
| INS-12 | Start the controller on a machine without an engine. Make sure that the window opens and shows the step that adds a remote host. |
| INS-13 | Remove `git` from the command path. Start the CLI. Make sure that the message names `git` and the use cases. Repeat with `ssh`. |
| INS-14 | Do a machine move. Start the controller on the old machine and send a stop command for a workspace. Make sure that the controller refuses it and gives the machine move as the cause. |
| INS-15 | Make Mindhead directories with the first release of the main version before the new one. Start the new release. Make sure that all hosts, projects and workspaces are there. |
| INS-51 | Make Mindhead directories with a release that is two main versions older. Start the new release. Make sure that the controller stops, changes no file and names a release between the two. |
| INS-16 | Start three workspaces with an agent in a turn. Replace the program file and start the controller. Make sure that each container has the same identifier and that each agent process still runs. |
| INS-17 | Set one test supervisor to the protocol version of the release before, and a second one to an older protocol version. Start the controller. Make sure that the first workspace works. Make sure that each client shows that the second workspace needs a restart, and that the controller sends no restart. |
| INS-18 | Start the server of the old release. Run a command with the CLI of the new release. Make sure that the output gives the two versions and the command that starts the new server. |
| INS-20 | Put a syntax error into each settings file, one at a time. Start the controller and change a setting. Make sure that the file stays the same and that the message gives the file, the line and the column. |
| INS-22 | Make a migration take 10 seconds. Start the CLI. Make sure that it prints a message about the migration before the migration ends. |
| INS-23 | Do an upgrade with a migration. Run `mindhead downgrade`. Start the old release. Make sure that it starts with the records from before the migration. |
| INS-24 | Run `mindhead backup` with a path. List the parts of the backup file. Make sure that they are the parts of table 2. |
| INS-25 | Run the reference workload of Performance. Make 20 backups during it. Do a backup recovery of each. Make sure that each store opens and that no change is there in part. |
| INS-26 | Read the backup description in a backup file. Make sure that it has the five values. Calculate the checksum of each part and compare. |
| INS-27 | Store a login and a key. Make a backup without the option and one with it. Search the first file for the secret values. Make sure that they are absent. |
| INS-28 | Remove two workspaces with work. Make a backup. Do a backup recovery on a new machine. Make sure that git can read the two saved works from the mirrors. |
| INS-29 | Run the backup command with one `running` workspace. Make sure that the output names the volumes as absent from the backup file. |
| INS-30 | Change one byte of one part of a backup file. Run `mindhead recover` with that file. Make sure that it refuses the file and writes no file. |
| INS-31 | Start the controller. Start the backup recovery for the same directories. Make sure that it refuses and names the process. |
| INS-32 | Start the backup recovery for directories that contain a store. Make sure that a copy of the old directories is there and that the output gives its path. |
| INS-33 | Make a backup. Start a new workspace. Do a backup recovery. Make sure that the containers and the volumes of the new workspace stay and that the controller shows the workspace. |
| INS-34 | Start a workspace on the local host and one on a remote host. Run the backup command for a machine move. Make sure that the output lists only the local workspace. |
| INS-35 | Do the backup recovery of that backup file on a second machine. Make sure that the record of the local workspace is there, with the words "not moved", and that no removal starts. |
| INS-52 | Store a login and a key. Make a backup with the option for credentials. Search the backup file for the secret values. Make sure that they are absent. Do a backup recovery with the passphrase. Make sure that the login and the key are there. |
| INS-53 | Request credentials and give a passphrase of 11 characters, then an empty one. Make sure that the command refuses the two and writes no file. Give the passphrase as an argument. Make sure that the command refuses it. |
| INS-54 | Do a backup recovery with an incorrect passphrase. Make sure that the store, the settings and the saved work are there. Make sure that no credential file changes and that the output tells the person to sign in. Change one byte of the encrypted part and give the correct passphrase. Make sure that the result is the same. |
| INS-55 | Run the backup command for a machine move. Do a backup recovery of the file on the same machine. Make sure that its store contains the machine-move mark. |
| INS-56 | Do the backup recovery of that file on a second machine. Stop a workspace on a remote host from there. Make sure that the controller accepts the command. |
| INS-57 | On the old machine, run the command that cancels the machine move and give no confirmation. Make sure that the mark stays. Confirm. Make sure that the controller then accepts a stop command. |
| INS-36 | Calculate the SHA-256 checksum of each program file of a release. Compare each one with the published value. |
| INS-37 | Examine the signature of the checksum file with the command of INS-59. Make sure that the build certificate names the build service and the repository of the project. Change one checksum. Make sure that the examination then fails. |
| INS-58 | Search the public signature record for the signature of a release. Make sure that the record has it with its build certificate. |
| INS-59 | Read the text of a release on a new machine. Run the command that it gives. Make sure that the examination passes with no other data from the project. |
| INS-38 | List the product versions of all releases. Make sure that each one has the form and occurs one time. |
| INS-39 | Compare the schema version, the protocol version and the settings of two releases in sequence. Make sure that the change list names each difference. |
| INS-40 | Read the change list of a release that corrects a security fault. Make sure that it names the fault and the oldest release for a direct upgrade. |
| INS-41 | For a release, find the automatic run of its revision. Make sure that it passed. |
| INS-42 | Publish a newer release in a stand-in location. Run the controller for 24 hours. Make sure that the program file stays the same. |
| INS-64 | List the files of a release. Compare its license text with the published text of the MIT license. Make sure that the conditions are the same. |
| INS-65 | List the packages and the files of different makers in a release. Build each image and list its downloads. Make sure that the license notice has each of them, with its maker and its license. |
| INS-66 | Compare the two groups of the license notice with the lists of the procedure for INS-65. Make sure that each external part is in the correct group. |
| INS-67 | Add a package without a license to the source. Start the build of a release. Make sure that the build fails, names the package and makes no release. Repeat with a new download in an image definition. |
| INS-43 | Start the uninstallation with two hosts and three workspaces. Make sure that the list comes before the first delete and names each object of each host and each directory. |
| INS-44 | Put an unreadable file into a workspace. Start the uninstallation. Make sure that the volumes stay until a person gives a loss confirmation. |
| INS-45 | Remove two workspaces with work. Start the uninstallation with the option that deletes the saved work, and give no answer. Make sure that the mirrors stay. Answer, and make sure that the question gave the number 2. |
| INS-60 | Remove two workspaces with work. Do the uninstallation without the option. Make sure that it asks no question about saved work, that git can read the two saved works and that the output gives the path. |
| INS-46 | Do the uninstallation with two hosts. List the objects with the label `mindhead.managed` on each host. Make sure that the lists are empty. |
| INS-47, INS-61 | Start a workspace with a second controller on the same host. Do the uninstallation with the first controller. Make sure that the containers, the volumes and the images of the second workspace stay. Make sure that the output lists these images and that no other image of Mindhead stays. |
| INS-48, INS-49 | Make one host give no answer. Do the uninstallation. Make sure that the output lists the objects of that host and the engine command that deletes them. Make sure that it does not say "complete". |
| INS-62 | Do the uninstallation. Make sure that the last output names the local storage and gives the steps that delete it. |
| INS-63 | Change a view preference and write text without a send. Select "Sign out". Read the local storage for the address of the server. Make sure that it has no value of Mindhead. |
| INS-50 | Store a login. Do the uninstallation. Make sure that the last output names the provider and tells the person to end the login there. |
