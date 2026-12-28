# Hosts

Domain: Hosts
Identifier: HST

## 1. Purpose

A workspace can run on the machine of the person or on a different machine that the person can reach through SSH.
This specification tells how a person adds, examines and removes such a machine.
It also tells what the controller must know about a host before it starts a workspace there.

## 2. Scope

This specification includes:

- the addition of a host and the selection of its engine
- the host examination and the deep examination
- the sign-in to a host whose SSH server asks a question
- the login policy of a host, and what a person sees of it
- the load and the capacity of a host
- the changes between the states of a host
- the removal of a host, and the confirmation that a host is lost.

These subjects are in other specifications:

- the route of a command, the SSH options and the shared connections: TRN-1 to TRN-25, TRN-50 to TRN-55 and TRN-61 to TRN-63 of Transport
- the results of engine commands, the host checks and the definition of the host states: ENG-1 to ENG-37 of Engine results
- the words for the host states in the window: CLS-46 and CLS-47 of Client state
- the logins that go to a workspace: LGN-17 to LGN-23, LGN-40 and LGN-42 of Logins
- the containers of a workspace, and the audit: ISO-1 to ISO-44 of Containers and NST-1 to NST-32 of Nested engine
- the images that a host needs: IMG-20 to IMG-27 and IMG-44 to IMG-52 of Images
- the removal of a workspace: LFC-25 to LFC-28 of Lifecycle and SNP-17 to SNP-26, SNP-48 to SNP-54 and SNP-58 to SNP-60 of Snapshot
- the default host of a project: Projects.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| host examination | The set of checks that the controller does on a host. It uses no earlier answer. |
| deep examination | A host examination that also starts temporary containers and a nested container. |
| login | A credential for an account, or a set of credential files for a project. |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. |
| host mark | A volume on a host with a random value in a label. The value identifies the engine of that host. |
| host-loss confirmation | The loss confirmation with which a person tells that a host does not come back. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| saved work | A snapshot that is in the mirror. |
| secret | A value with a name that Mindhead gives to a process as an environment variable and does not show. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| engine command | One call of the engine program on a host. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| nested engine | The rootless Podman service of one workspace. |
| image | The initial files for a container. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| volume | A file system that the engine manages and keeps when a container stops. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| key | A secret value that gives a program access to a service. |
| record | One item in the store, with a kind and an identifier. |
| failure | The result when the answer shows that the operation did not occur. |
| host fact | One value that a host examination reads, for example the engine version. |
| subordinate identifier | A user or group number for use in a user namespace. |
| AppArmor and SELinux | Two access control systems of Linux. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| helper image | The image for the gate and for temporary Mindhead containers. It contains no harness. |
| engine image | The image from which the controller makes an engine container. |
| engine container | The container of a workspace that runs the nested engine. |
| nested container | A container that the nested engine creates. |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. |
| terminal | The text interface that gives input to a program and shows its output. |
| link | The data connection between the controller and one supervisor. |
| SSH host key | The key with which an SSH server shows its identity. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| load value | A value that tells how busy a host is, for example the free memory. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| success | The result when the answer shows that the operation occurred, and the controller read the full answer. |
| control socket | The local socket of `ssh` that lets many commands use one connection. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| label | A name and a value that the engine keeps on a container. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |

## 4. Concepts

### 4.1 What a host is

A host is a machine with an engine, Podman or Docker, that runs the containers of workspaces.
The local host is the machine of the controller. It is always in the store.
Each other host is a remote machine that the controller reaches through SSH.

A remote host needs only an SSH server and an engine.
Mindhead puts containers, volumes, networks and images there, and no program outside the engine.
Thus a person can add a machine without an installation on it.

The person must have an account on the host, and this account must have permission to use the engine.
On many machines with Docker, this permission is equal to root privileges.
Each account with this permission can read all data of the workspaces there. Mindhead cannot prevent this.

### 4.2 The addition of a host

A person adds a host in the window or with this command:

```sh
mindhead host add <user@host> [--name <name>] [--port <port>] [--identity <file>] [--engine podman|docker] [--logins on|off]
```

The part `<user@host>` is the SSH target. It can also be a name from the SSH configuration of the person.
The option `--identity` gives the file with the private key for this host.
The controller stores the values and not the contents of the key file.

A host in the store has a name that is easy to read, and an identifier that does not change.
Records of workspaces use the identifier. Thus a person can change the name at any time.

Two SSH targets can lead to the same machine, because an SSH configuration can have more than one name for it.
The controller then sees each workspace two times.
The host mark shows this condition. It is an empty volume with the fixed name `mindhead-host`.
Its label `mindhead.host` contains a random value of 32 hexadecimal digits.
The fixed name lets an engine have only one host mark, also if two controllers use the engine.
The two controllers then read the same value.
The host mark belongs to no controller, and it stays on the host after the removal of the host.

### 4.3 The host examination

The controller examines a host when a person adds it, when the controller starts, and after each failure.
The host examination has two reads.
The first read is one small shell command that reads facts of the operating system.
The second read asks the engine for its own data.
The two reads change nothing on the host.
The controller makes only the host mark there, if it is absent.

Table 1: The host facts

| Host fact | Use |
| --- | --- |
| Engine name and engine version | The engine options that Network access and Containers select |
| Rootless engine, or an engine with root privileges | The selection of the engine |
| User namespace on or off | The subordinate identifiers of NST-15 and NST-16 of Nested engine |
| Processor type: `x86_64` or `arm64` | The selection of the downloads for an image |
| Number of processors and quantity of memory | The capacity that a person sees |
| Support for seccomp, AppArmor and SELinux | The options and the audit of the containers. Without seccomp, no workspace starts. |
| The conditions of table 2 | The possibility of a nested engine |
| The location of the volumes | The read of the free space |
| The value of the host mark | The detection of one engine with two names |
| The end of processes at logout | The warning of HST-22 |

A fact can be not readable. A file can be absent, or the account can have no permission to read it.
An empty answer is not the same as "off" or "no".
Thus each fact has the additional value "not known".

### 4.4 The selection of the engine

A host can have the two engines. The controller uses only one of them.
A rootless engine is the best selection, because its containers cannot become root on the host.
Podman with root privileges is the last selection.
Docker comes before it, because Docker is more common there and usually has its own service.

The selection must stay the same.
Assume that Podman does not answer for a moment, and the controller uses Docker in its place.
Docker has none of the containers, and it gives a correct empty list.
The controller then believes that each workspace of the host stopped.
Thus the controller stores its selection, and a failure of that engine is a failure of the host.

The system call filter is one of the main limits of a workspace, and the engine makes it with seccomp.
A host without seccomp stays in the list of hosts, but no workspace starts there.

### 4.5 A host for a nested engine

A nested engine needs functions of the kernel that some hosts do not have or do not permit.

Table 2: The conditions for a nested engine

| Condition | Repair if the host does not meet it |
| --- | --- |
| The kernel permits user namespaces: `user.max_user_namespaces` is not 0. | Set this kernel value to a higher number. |
| AppArmor does not restrict user namespaces, or has a profile for Podman. | Install the profile of the distribution, or set the restriction to off. |
| The device `/dev/net/tun` is available, and each account can open it. | Load the kernel module `tun`. |
| The device `/dev/fuse` is available, and each account can open it. | Load the kernel module `fuse`. |

Some engines run in a virtual machine, for example Docker on macOS.
The first read then sees the machine outside, and its answers say nothing about the virtual machine.
Only the deep examination can give the answer there.

### 4.6 The deep examination

The host examination tells what a host has. It does not show that a workspace operates there.
The deep examination does a trial with temporary containers. It can take some minutes, because it also makes the images.

Table 3: The steps of the deep examination

| Step | What it shows |
| --- | --- |
| 1 | The host can make the helper image and the engine image. |
| 2 | A main container and an engine container start with the options of a workspace. |
| 3 | The two containers pass the audit. |
| 4 | The nested engine answers. |
| 5 | The nested engine makes an image. |
| 6 | A nested container runs and shares files at `/workspace`. |
| 7 | Root in the nested container is not root in the engine container. |

A person starts it with `mindhead doctor <host> --deep`.
The command `mindhead doctor <host>` shows only the host facts.
Without a name, the command examines all hosts.

### 4.7 The sign-in to a host

The controller cannot answer a question of SSH.
Some SSH servers always ask one, for example for a code or for a passphrase.
The person then uses the host login: `mindhead host login <name> [--workspaces <n>]`.
This command opens the shared connections in the terminal of the person, and the person answers there.
Later commands of the controller use the open connections.

One connection carries a limited number of links. Transport gives the slots.
Thus the number of connections depends on the number of workspaces that run at the same time.
The host login opens slot 0 and one more slot for each 8 workspaces.
The connections close 600 seconds after the last use, and the person must then sign in again.

SSH also asks a question when it sees an SSH host key for the first time.
Only the person can decide if the key is correct.
The person connects one time with the `ssh` command and examines the key there.

### 4.8 The login policy

An administrator of a host can read each login that is in a workspace there.
Thus account logins do not go to a new remote host until the person permits them for that host.
The client asks the question during the addition. Without an answer, the login policy is off.
The person can change it later with `mindhead host set <name> --logins on` or `--logins off`.
LGN-17 to LGN-19 of Logins tell what the workspaces on such a host get.
API keys still go there, because an agent cannot work without them.
PRJ-60 to PRJ-62 of Projects tell which secrets of a project do not go there.

### 4.9 Load and capacity

Many workspaces can start on one host. If the host has no free memory or no free space, a start fails.
A person or an orchestrator that selects a host needs its present load.

Table 4: The load values

| Load value | Description |
| --- | --- |
| Processor load | The load average of the last minute |
| Free memory | The memory that programs can still get |
| Free space for volumes | The free space on the file system on which the engine keeps its volumes |
| Starts in progress | The number of workspaces that start on this host now |
| Failed starts | The number of starts that failed on this host in the last hour |

The first three values come from the host, and each one can be not known.
The last two values come from the controller.
A load value is correct only for a short time. Thus it needs the time of its read.

### 4.10 The states of a host

A host is `online`, `connecting` or `offline`. Engine results gives the definitions.
A host that is `online` can have a container list that is not known. This is a condition and not a fourth state.

An answer of the engine tells only that the engine operates. It does not tell that the containers are the same.
A container can end one second after a good host check, and the engine then still answers.
Thus each host check also reads the container list, and the controller compares it with the stored states.
ENG-25 to ENG-27 of Engine results give the intervals and the reads.

When a host becomes `offline`, its workspaces can continue to work.
Their shown state is `unreachable`, and nothing in the store changes.

Some systems end all processes of an account when its last connection closes.
A rootless engine then loses its containers when the SSH connection ends.
On Linux with systemd, the command `loginctl enable-linger <account>` prevents this.

### 4.11 The removal of a host

The record of a host contains the route to its workspaces.
Without the record, the controller cannot reach their volumes, and the work in them is lost for the person.
Thus a host stays in the store until it has no workspace.
A person first removes each workspace, and the snapshot then saves the work.

A host can go away for all time, for example after a failure of its disk.
Such a host never shows that its containers and volumes are absent, thus a usual removal of its workspaces cannot end.
The person then confirms that the host is lost. This is a loss confirmation for all workspaces of the host.
No snapshot is possible, and the list of omitted items is not known.
The client shows the saved work that the controller already has, and tells that all later work is lost.
The person can remove the host after this.

A person can make an error, and a lost host can answer again.
Its workspaces then come back through adoption, and the person decides what to do with them.

After the last workspace, a host still has images and the repository volumes of projects.
They use disk space, but each commit in them is also in the mirror.
The person has no other tool to find them, thus the controller deletes them before it forgets the host.
Workspaces of a different controller can be on the same host. They do not belong to this removal.

### 4.12 The settings of a host

Table 5: The settings of a host

| Setting | Option of `mindhead host set` | Default |
| --- | --- | --- |
| Name | `--name` | A name from the SSH target |
| Engine | `--engine` | The first engine of the sequence in HST-11 |
| Login policy | `--logins` | `on` for the local host, and `off` for a remote host |
| Workspace maximum | `--max-workspaces` | The value that Performance gives |

PRF-28 to PRF-30 of Performance give the rules for the workspace maximum.

## 5. Requirements

### Addition

- **HST-1** The controller must keep the local host in the store at all times.
- **HST-2** If a new host has a port outside 1 to 65535, the controller must refuse the host.
- **HST-3** If the controller cannot read the identity file of a new host, the controller must refuse the host.
- **HST-4** If a person gives no name for a host, the controller must make the name from the SSH target.
- **HST-5** The controller must refuse a host name that a different host has.
- **HST-6** If a stored host has the same SSH target and port, the controller must refuse the new host.
- **HST-7** When a person adds a host, the controller must store the host before it does the host examination.
- **HST-8** If the first host examination fails, the controller must keep the host and show the cause.
- **HST-9** If SSH does not know the SSH host key, the client must show the `ssh` command that shows the key.
- **HST-51** If a successful host examination finds no host mark, the controller must make one.
- **HST-52** If a new host has the host mark of a stored host, the controller must refuse it and name both.
- **HST-53** If the host mark of a host is not known, the controller must refuse a new workspace on that host.

TRN-8 of Transport gives the permitted SSH targets.
For HST-52, a host is new until its first successful host examination. The refusal deletes the record of HST-7.

### The engine

- **HST-10** If a person selects an engine for a host, the controller must use only that engine.
- **HST-11** Without a selection by a person, the controller must select the first engine that answers in this sequence:

  1. rootless Podman
  2. Docker
  3. Podman with root privileges.
- **HST-12** After the first successful host examination, the controller must store the selected engine.
- **HST-13** If the stored engine does not answer, the controller must not use the other engine of that host.
- **HST-14** If no engine answers, the client must show the cause for each engine.
- **HST-15** If a host has a workspace in the store, the controller must refuse a change of its engine.

### Host examination

- **HST-16** In a host examination, the controller must read each host fact of table 1.
- **HST-17** If the controller cannot read a host fact, it must give the value not known for that fact.
- **HST-18** Except for the host mark, the controller must not change an object or a file in a host examination.
- **HST-19** The controller must stop the read of the operating system after 25 seconds.
- **HST-20** The controller must stop the read of each engine after 30 seconds.
- **HST-21** When a host answers after the state `offline`, the controller must do a host examination before it uses the host.
- **HST-22** If a host with a rootless engine ends processes at logout, the client must show a warning with the repair.
- **HST-56** If seccomp support of a host is absent or not known, the controller must refuse to start a workspace there.
- **HST-57** If a host does not support seccomp, the client must show this cause for each refused start.

### The nested engine

- **HST-23** For a nested engine on the host, the controller must give the value possible, not possible or not known.
- **HST-24** If a nested engine is not possible, the client must show the condition of table 2 and its repair.
- **HST-25** If a nested engine is not possible, the controller must refuse such a workspace before it makes an object.
- **HST-26** If the engine runs in a virtual machine, the controller must give not known until a deep examination succeeds.

### Deep examination

- **HST-27** For `mindhead doctor <host> --deep`, the controller must do the steps of table 3 in sequence.
- **HST-28** The controller must use the same container options in a deep examination as for a workspace.
- **HST-29** The controller must report success, failure or not known for each step of table 3.
- **HST-30** At the end of a deep examination, the controller must remove each container, volume and network that it made.
- **HST-31** If the controller cannot remove such an object, it must show the name of the object.
- **HST-32** Without `--deep`, `mindhead doctor` must end with the exit code 0 only if the engine answers and supports seccomp.
- **HST-33** With `--deep`, `mindhead doctor` must end with the exit code 0 only if each step of table 3 succeeds.

### Sign-in

- **HST-34** If the SSH server refuses the login, the client must show the command `mindhead host login <name>`.
- **HST-35** The host login must open slot 0 and one more slot for each 8 workspaces of `--workspaces`, with the default 8.
- **HST-36** If one connection does not open, the host login must end with an error and the number of open connections.
- **HST-37** The host login must not store or show the answers of the person.
- **HST-38** After a successful host login, the controller must do a host examination.

TRN-20 of Transport gives the control sockets of the host login.

### Login policy

- **HST-39** When a person adds a remote host, the client must show if account logins go to that host.
- **HST-40** When a person sets the login policy to off, the client must tell that keys still go to the host.
- **HST-54** The controller must set the login policy of a new remote host to off until a person permits account logins.
- **HST-55** When a person adds a remote host, the client must ask if account logins can go to that host.

LGN-40 and LGN-42 of Logins tell what the controller does after a change of the login policy.
THR-37 of Threat model gives a second message for the addition of a remote host.

### Load and capacity

- **HST-41** At each host check of an `online` host, the controller must read the load values of that host.
- **HST-42** The client must show each load value with the time of its read.
- **HST-43** If a load value is not known, the controller must not refuse a start because of that value.
- **HST-44** If the free space for volumes is below 5 gigabytes, the controller must warn the person before a start.

ENG-29 to ENG-31 of Engine results apply to a load value that is not known.

### States

- **HST-45** After each host check that gives a container list, the controller must do reconciliation for that host.
- **HST-46** The controller must do the host checks of different hosts independently.
- **HST-47** When a host with a `running` workspace becomes `offline`, the controller must tell the person one time, with the cause.
- **HST-48** For an `offline` host, the client must show the time of the last successful host check.

### Removal

- **HST-49** The controller must refuse the removal of a host that has a workspace in the store, and name these workspaces.
- **HST-50** The controller must refuse the removal of a host that a project uses, and name the projects.
- **HST-58** Before the controller forgets an `online` host, it must delete the Mindhead images and its repository volumes there.
- **HST-59** In this step, the controller must not delete an object that a container or a different controller uses.
- **HST-60** After the removal of a host, the client must show each object that stays there, with the cause.

HST-49 also applies to an archived workspace.
For HST-59, a repository volume whose project is not in the store belongs to a different controller.
If the host is `offline`, HST-60 applies to each object that the controller knows there.

### Loss of a host

- **HST-61** The controller must accept a host-loss confirmation only for an `offline` host.
- **HST-62** The controller must refuse a host-loss confirmation that does not come from a person through a client.
- **HST-63** Before the confirmation, the client must show each workspace of the host, its saved work and the possible loss.
- **HST-64** After the confirmation, the controller must delete the workspace records of that host and keep a removal record for each.
- **HST-65** The controller must write the saved work and the confirmed loss in each such removal record.
- **HST-66** If a lost host answers again, the controller must do adoption of its workspaces and must not delete their objects.

After the confirmation, HST-49 permits the removal of the host. HST-50 still applies.

## 6. Verification

Some procedures use a test engine and a test `ssh`: programs that record their arguments and give a set answer.
Do the procedures for the deep examination on a host with a real engine.

| Requirement | Procedure |
| --- | --- |
| HST-1 | Start the controller with an empty store. Make sure that the local host is in the list. Request its removal. Make sure that the controller refuses it. |
| HST-2, HST-3 | Add a host with port 0, one with port 65536 and one with an identity file that is absent. Make sure that the store has none of them. |
| HST-4, HST-5 | Add `a@build.example` without a name. Make sure that its name contains `build`. Add a different host with the same name. Make sure that the controller refuses it. |
| HST-6 | Add the same SSH target and port two times, with different names. Make sure that the controller refuses the second host. |
| HST-7, HST-8 | Set the test `ssh` to give no connection. Add a host. Make sure that the host is in the list as `offline` with the cause. |
| HST-9 | Add a host whose key is not in the known hosts. Make sure that the client shows `ssh <target>`. |
| HST-51 | Add a host. Make sure that the engine has the volume `mindhead-host` with a value in the label `mindhead.host`. Add the same host in a second controller. Make sure that the value stays the same. |
| HST-52 | Give one machine two names in the SSH configuration. Add the two names. Make sure that the store has only the first host and that the message names it. |
| HST-53 | Set the test engine to give no answer to the read of the host mark. Request a workspace on the host. Make sure that the engine makes no object. |
| HST-10 | Add a host with the two engines and `--engine docker`. Make sure that the controller sends no `podman` command after the first read. |
| HST-11 | Set the test engine to each combination of the three engines. Make sure that the controller selects the first engine of the sequence that answers. |
| HST-12, HST-13 | Do a host examination that selects Podman. Then let only Docker answer. Make sure that the host is `offline` and that no stored state of a workspace changes. |
| HST-14 | Let the two engines give different errors. Make sure that the client shows the two errors. |
| HST-15 | Make a workspace on a host. Request the other engine. Make sure that the controller refuses the change. |
| HST-16 | Do a host examination on a real host. Compare each host fact of table 1 with a manual read. Make sure that they agree. |
| HST-17 | Let the first read give an error for `/dev/fuse` and an empty text for one kernel value. Make sure that the two host facts have the value not known. |
| HST-18 | Make a list of the engine objects and the files of the account. Do two host examinations. Make sure that the first one adds only the volume `mindhead-host` and that the second one changes nothing. |
| HST-19, HST-20 | Set the test `ssh` to give no answer to one read at a time. Make sure that the read ends after 25 or 30 seconds, with the result not known. |
| HST-21 | Disconnect a host, change its engine version, and connect it again. Make sure that the client shows the new version before a start is possible. |
| HST-22 | Use a host with rootless Podman and without the `linger` function. Make sure that the client shows the warning and the command `loginctl enable-linger`. |
| HST-56, HST-57 | Set the test engine to report no seccomp support, and then to give no value for it. Request a workspace each time. Make sure that the engine makes no container and that the client names seccomp. |
| HST-23, HST-24 | Set each condition of table 2 to a bad value, one at a time. Make sure that the value is not possible and that the client shows the repair. |
| HST-25 | Use a host on which a nested engine is not possible. Request a workspace with a nested engine. Make sure that the engine makes no object. |
| HST-26 | Add a host with Docker on macOS. Make sure that the value is not known. Do a deep examination. Make sure that the value is possible. |
| HST-27, HST-29 | Do a deep examination on a good host. Make sure that the client shows seven results. Block the connection in step 5. Make sure that the result of step 5 is not known. |
| HST-28 | Record the container options of a deep examination and of a workspace. Make sure that the isolation options are the same. |
| HST-30 | Do a deep examination that fails in step 5. Make sure that the host has no container, volume or network of the examination. |
| HST-31 | Set the test engine to refuse one `volume rm` command. Make sure that the client shows the name of the volume. |
| HST-32 | Run `mindhead doctor` on a good host, on a host that does not answer, and on a host without seccomp. Make sure that only the first exit code is 0. |
| HST-33 | Do a deep examination that succeeds, one that fails in step 5, and one that loses the connection. Make sure that only the first exit code is 0. |
| HST-34 | Set the test `ssh` to answer `Permission denied`. Make sure that the client shows the command with the correct host name. |
| HST-35 | Run the host login with no option and with `--workspaces 20`. Make sure that it opens 2 and 4 connections. |
| HST-36 | Let the third connection fail. Make sure that the exit code is not 0 and that the error gives the number 2. |
| HST-37 | Answer a question of SSH with a known text. Look for this text in the store, the logs and the output. Make sure that it is absent. |
| HST-38 | Do a host login for an `offline` host. Make sure that the host becomes `online` without a second command. |
| HST-39 | Add a remote host in the window and with the CLI. Make sure that each client shows the login policy. |
| HST-40 | Set the login policy to off. Make sure that the answer names the keys. |
| HST-54, HST-55 | Add a remote host and give no answer to the question about account logins. Start a workspace there. Make sure that it gets no account login. Permit account logins for the host. Start a second workspace. Make sure that it gets the login. |
| HST-41, HST-42 | Use memory on the host. Do two host checks. Make sure that the client shows the new free memory and a new time. |
| HST-43 | Set the test engine to give no free memory value. Start a workspace. Make sure that the start continues and that the client shows not known. |
| HST-44 | Fill the file system of the volumes until 4 gigabytes are free. Request a workspace. Make sure that the client shows the warning first. Make 6 gigabytes free. Make sure that no warning comes. |
| HST-45 | End a main container with the engine and not with Mindhead. Do one host check. Make sure that the shown state changes to `stopped`. |
| HST-46 | Let one host give no answer. Make sure that the host checks of a second host keep their interval. |
| HST-47, HST-48 | Disconnect a host with a `running` workspace for four host checks. Make sure that one message comes, and that the client shows the time of the last good check. |
| HST-49 | Request the removal of a host with one workspace and one archived workspace. Make sure that the controller refuses it and gives the two names. |
| HST-50 | Set a host as the default host of a project. Remove the host. Make sure that the controller refuses it and names the project. |
| HST-58, HST-59 | Use a host with a repository volume and an image of each of two controllers. Start a container of the second controller. Remove the host from the first controller. Make sure that the volume and the container of the second controller stay, with their image. Make sure that the other objects are absent. |
| HST-60 | Set the test engine to refuse one `volume rm` command. Remove the host. Make sure that the client shows the name of the volume and the cause. |
| HST-61, HST-62 | Send a host-loss confirmation for an `online` host. Send one for an `offline` host from an agent. Make sure that the controller refuses the two and that no record changes. |
| HST-63 to HST-65 | Disconnect a host with two workspaces, one with saved work. Confirm that the host is lost. Make sure that the client first shows the two names, the git reference and the possible loss. Make sure that the store has two removal records with these data and no workspace record. Remove the host. Make sure that the controller accepts it. |
| HST-66 | Do the procedure for HST-63 and do not remove the host. Connect it again. Make sure that the containers and the volumes stay and that the clients show the workspaces as adopted. |
