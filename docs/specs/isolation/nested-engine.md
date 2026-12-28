# Nested engine

Domain: Isolation
Identifier: NST

## 1. Purpose

An agent can use containers to build software or to do tests. A separate engine keeps the socket of the engine of the host out of the workspace.

## 2. Scope

This specification covers the nested engine and its connection to the agent.
For common container controls and the audit, see ISO-1 to ISO-44 of Containers.
For destination rules, see EGR-12 to EGR-32 of Network access.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| engine container | The container of a workspace that runs the nested engine. |
| nested container | A container that the nested engine creates. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| volume | A file system that the engine manages and keeps when a container stops. |
| image | The initial files for a container. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| capability | A Linux permission for a privileged operation. |
| bounding set | The set that limits the capabilities that a program can get when it starts. |
| namespace | A Linux function that separates a set of kernel resources from other processes. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| socket | A communication endpoint for a service. |
| rootless service | A service that runs without root privileges in its container. |
| loopback address | The address of the local network interface in a network namespace. |
| subordinate identifier | A user or group number for use in a user namespace. |
| AppArmor and SELinux | Two access control systems of Linux. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| mount | A file system at a path in a container. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| destination | A host name or an address, together with a port. |
| engine image | The image from which the controller makes an engine container. |
| image builder | The part of the controller that makes images through the engine of a host. |

## 4. Concepts

### Service boundary

The engine of the host starts a separate engine container for one workspace.
Inside this container, `tini` starts a rootless service with the command `podman system service --time=0 tcp://127.0.0.1:2375`.
The service stays available between requests.
It controls nested containers without access to the socket of the engine of the host.

The main container and the engine container share network interfaces and ports through one network namespace.
Docker and Podman clients use their environment variables to reach the service on the shared loopback address.
The supervisor checks the service from the main container before the second audit.

The image builder prepares the initial files and their permissions before container creation.
The nested engine interprets source paths for mounts in the engine container.
The same code volume at the same path gives both containers access to the same files.
The home volume of the agent stays separate.

The service separates persistent data from temporary data.

- `HOME=/storage/home` for the service account
- `/storage/containers` for images and nested containers
- `TMPDIR=/storage/tmp` for temporary files
- `XDG_RUNTIME_DIR=/run/engine` for temporary service data

The process limit of the engine container covers the service and its nested containers together.

### User namespaces and file capabilities

A user namespace translates user and group identifiers between a nested container and its parent.
Root in a default nested container maps to the service account in the engine container.
Other users and groups get subordinate identifiers.

An outer user namespace limits the available numbers to its own map.
The two ranges in NST-15 omit root and the service account.
Without an outer user namespace, the numbers refer directly to host accounts.
The high range in NST-16 reduces the risk of a conflict with a host account.

A capability gives a process one type of privilege.
The bounding set limits the capabilities that executable files can give a process.
Two programs install the maps for a new namespace.

- `newuidmap` uses `SETUID` to install the user map.
- `newgidmap` uses `SETGID` to install the group map.

The suffix `+ep` puts the file capability in the permitted and effective sets at execution.
The flag `no-new-privileges` prevents this increase in privileges.
The engine container omits the flag so the two programs can install the maps.
The absence of `setuid` and `setgid` bits prevents identity changes through those bits.

### Devices and access controls

The device `/dev/net/tun` lets a process create a virtual network interface.
The device `/dev/fuse` lets a process operate a file system in user space.

The nested engine needs access to system paths to prepare mounts for nested containers.
For example, hidden paths under `/proc` can prevent a new mount of the process file system.
Docker and Podman use different options to expose paths that they normally hide.
AppArmor and SELinux can restrict these operations independently of Linux capabilities.

### System calls

The kernel uses seccomp to filter requests from processes.
The Mindhead engine profile starts with the rules of the Mindhead workspace profile.
Both profiles return an error for calls without permission.
Both permit ordinary file access and memory operations.
Both permit local and internet sockets.

On Linux `4.8` or later, both permit `ptrace` for process inspection.
They also permit `process_vm_readv` and `process_vm_writev` on these kernels.

The workspace profile restricts `clone` to flags with zero bits under mask `0x7e020000`.
It returns error `38` for `clone3` and refuses the other calls in the table in NST-31.
The engine profile removes these restrictions for four tasks.

- Process creation and resource isolation in namespaces
- Mount setup and selection of the root file system
- Changes to the host name
- Changes to the domain name

The kernel still checks privileges in the applicable namespace.
Both profiles refuse the operations below for these containers.

- Kernel program control through `bpf` or key control through `keyctl`
- Kernel module changes or system restarts
- Clock changes or performance counters through `perf_event_open`
- File system setup through `fsopen`, `fsconfig`, `fsmount` or `fspick`

## 5. Requirements

### Service and access

- **NST-1** The controller must run the nested engine in a container that is separate from the main container.
- **NST-2** The controller must put the engine container in the network namespace of the main container.
- **NST-3** The nested engine must listen only on the loopback address `127.0.0.1` at port `2375`.
- **NST-4** The nested engine must use `--time=0` to set the idle timeout to off.
- **NST-5** If the workspace has a nested engine, the controller must set `DOCKER_HOST` and `CONTAINER_HOST` to `tcp://127.0.0.1:2375` in the main container.
- **NST-6** Before the controller does the audit again, it must get confirmation from the supervisor that the nested engine answers.
- **NST-7** The controller must not mount the socket of the engine of the host in the engine container.
- **NST-8** The controller must not mount the home volume of the agent in the engine container.
- **NST-9** The controller must mount the code volume of the main container at `/workspace` in the engine container.
- **NST-10** The controller must mount a separate volume for the workspace at `/storage` in the engine container.
- **NST-11** The nested engine must use `/storage/home` as its home directory.
- **NST-12** The controller must set the process limit of the engine container to the greater of 2048 and the workspace limit.

ISO-1 and ISO-12 of Containers give the user, the group and the code volume of the main container.

### User and group privileges

- **NST-13** The nested engine must map root in a default nested container to user `59000` in the engine container.
- **NST-14** The engine image must use the same subordinate identifiers for users and groups.
- **NST-15** If the engine of the host uses a user namespace, the controller must select subordinate identifiers `1–58999` and `59001–65535`.
- **NST-16** If the engine of the host uses no user namespace, the controller must select 65536 subordinate identifiers from `2000000000`.
- **NST-17** The image builder must clear the `setuid` and `setgid` bits on regular files in the root file system.
- **NST-18** The image builder must give `newuidmap` only the file capability `cap_setuid+ep`.
- **NST-19** The image builder must give `newgidmap` only the file capability `cap_setgid+ep`.
- **NST-20** The controller must add only `SETUID` and `SETGID` to the empty bounding set of the engine container.
- **NST-21** The controller must not set `no-new-privileges` for the engine container.
- **NST-22** The controller must refuse all added capabilities other than `SETUID` and `SETGID` for the engine container.

### Devices and system paths

- **NST-23** The controller must give only the host devices `/dev/net/tun` and `/dev/fuse` to the engine container.
- **NST-24** The controller must refuse all other host device paths in `Devices` for the engine container.
- **NST-25** On Docker, the controller must set `systempaths=unconfined` for the engine container.
- **NST-26** On Podman, the controller must set `unmask=ALL` for the engine container.
- **NST-27** If the host uses AppArmor, the controller must set `apparmor=unconfined` for the engine container.
- **NST-28** The controller must set the SELinux label to off for the engine container.

### System calls

- **NST-29** The controller must apply the Mindhead engine profile to the engine container.
- **NST-30** The Mindhead engine profile must have the default action `SCMP_ACT_ERRNO`.
- **NST-31** The Mindhead engine profile must add unconditional permission only for the 14 system calls in the table.
- **NST-32** The Mindhead engine profile must block `bpf` and `keyctl` with the capabilities of the engine container.

TRN-6 of Transport tells how the profile of NST-29 gets to the engine.

| Function | System call |
| --- | --- |
| Processes and namespaces | `clone` |
| Processes and namespaces | `clone3` |
| Processes and namespaces | `unshare` |
| Processes and namespaces | `setns` |
| File systems | `mount` |
| File systems | `umount` |
| File systems | `umount2` |
| File systems | `pivot_root` |
| File systems | `chroot` |
| File systems | `mount_setattr` |
| File systems | `move_mount` |
| File systems | `open_tree` |
| Names | `sethostname` |
| Names | `setdomainname` |

## 6. Verification

### Service and storage

- **NST-1 to NST-5** Start a workspace with a nested engine.
  Examine both containers.
  Expect a separate engine container with `59000:59000` and the same network namespace as the main container.
  Expect `--time=0` and a service listener only at `127.0.0.1:2375`.
  Check both variables in NST-5 in the main container.
  Expect `tcp://127.0.0.1:2375` for each.

  Run `docker info` there.
  Run `podman info` there.
  Expect both clients to reach the service.
- **NST-6** Delay the response to the supervisor during startup.
  Expect no second audit until the supervisor confirms a response.
- **NST-7 to NST-11** Examine the mounts in two workspaces with nested engines.
  Expect a distinct volume at `/storage` for each workspace.
  Expect no socket of the engine of the host in the two engine containers.
  Expect no home volume of the agent there.

  Read `HOME` in each service process.
  Expect `/storage/home`.
  Create a file in `/workspace` in each main container.
  Expect the same file at the same path in its engine container.
- **NST-12** Start workspaces with limits of 512 and 4096 processes.
  Expect engine container limits of 2048 and 4096 respectively.

### Privileges and devices

- **NST-13** Create a file as root in a default nested container on the code volume.
  Read its owner in the engine container.
  Expect user `59000`.
- **NST-14 to NST-16** Build the image with and without a user namespace for the engine of the host.
  Examine the subordinate identifiers of the service account in each image.
  Expect identical user and group ranges in each case.
  Expect `1–58999` and `59001–65535` with the namespace and `2000000000–2000065535` without it.
- **NST-17 to NST-19** Examine the permission bits of all regular files in the image.
  Expect no `setuid` or `setgid` bits.
  Read the file capabilities of both map programs with `getcap`.
  Expect only `cap_setuid+ep` for `newuidmap` and only `cap_setgid+ep` for `newgidmap`.
- **NST-20 to NST-24** Examine a new engine container.
  Expect only `SETUID` and `SETGID` in the bounding set and no `no-new-privileges` flag.
  Expect only `/dev/net/tun` and `/dev/fuse` as host devices.

  Add `SYS_ADMIN` to a copy of the report.
  Submit it for audit.
  Repeat with an extra host device instead.
  Expect refusal each time.
- **NST-25 to NST-28** Record the creation options on Docker and Podman with AppArmor active.
  Expect `systempaths=unconfined` on Docker and `unmask=ALL` on Podman.
  Expect `apparmor=unconfined` and `label=disable` on both.

### System calls

- **NST-29 to NST-32** Record the seccomp profile at engine container creation.
  Expect a profile with default action `SCMP_ACT_ERRNO`.
  Compare its unconditional permissions with those of the workspace profile.
  Expect exactly the 14 additional calls in NST-31.

  Evaluate the rules for `bpf` and `keyctl` with only `SETUID` and `SETGID`.
  Expect refusal for both calls.
