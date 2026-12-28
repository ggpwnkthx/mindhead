# Containers

Domain: Isolation
Identifier: ISO

## 1. Purpose

An agent can run code that can damage the host. The controller does an audit of each workspace before it starts the agent.

## 2. Scope

This specification covers workspace containers and their startup audit.
For assessment containers, see SKL-28 to SKL-30 of Skills.

- For exceptions in the engine container, see NST-20 to NST-32 of Nested engine.
- For destination rules, see EGR-12 to EGR-32 of Network access.
- For renewal rooms, see LGN-32 of Logins.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| link | The data connection between the controller and one supervisor. |
| volume | A file system that the engine manages and keeps when a container stops. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| capability | A Linux permission for a privileged operation. |
| bounding set | The set that limits the capabilities that a program can get when it starts. |
| namespace | A Linux function that separates a set of kernel resources from other processes. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| mount | A file system at a path in a container. |
| `tmpfs` mount | A mount that keeps temporary files in memory. |
| socket | A communication endpoint for a service. |
| engine container | The container of a workspace that runs the nested engine. |
| room | A temporary container for sign-in or renewal. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| proxy | The service in the gate that examines requests and connects to destinations. |
| bind mount | A mount that gives a container access to a path on the host. |
| MiB | A mebibyte, or 1048576 bytes. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| assessment container | A temporary container for the assessment of a skill. |
| destination | A host name or an address, together with a port. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |

## 4. Concepts

### Process privileges

The containers share the Linux kernel with the host.
A namespace gives a process a separate view of resources such as processes or network interfaces.
A user namespace maps user and group numbers inside the namespace to numbers outside it.
Thus, user `0` inside can represent a user without privileges outside.

Linux divides root privileges into capabilities.
The effective set gives the permissions that a process can use now.
The bounding set limits the capabilities that a program can get from a file at execution.
An empty bounding set prevents this source of privileges.

The flag `no-new-privileges` prevents an increase in privileges at execution.
For example, the kernel ignores file capabilities and the bits that select the file owner or group.
Child processes inherit the flag.
The supervisor starts under `tini`, which collects the exit status of orphan processes.

### System calls

A system call asks the kernel to do an operation.
A seccomp profile selects calls by number and can limit their arguments.
The engine selects rules for the processor and kernel version.
The capabilities of the container also affect this selection.
Permission from the filter leaves other kernel checks in effect.

The Mindhead workspace profile returns an error by default with the capabilities of the main container and gate.
These groups give programs access to ordinary operations.

- File and directory operations include reads, writes and changes to permissions.
- Memory operations include allocation and access to files through memory.
- Process operations include program execution and signals.
- Threads can synchronize.
- Communication includes pipes and sockets for local and internet connections.
- On Linux `4.8` or later, the filter permits `ptrace` and the process memory calls `process_vm_readv` and `process_vm_writev`.

The profile limits changes to the isolation of a process.

- The filter permits `clone` only if the flags under mask `0x7e020000` are zero. This permits ordinary threads.
- For `clone3`, the filter returns error `38` so that libraries can try `clone`.
- The filter refuses namespace changes with `unshare` or `setns`.
- The filter refuses mount operations and changes to the root directory.
- The filter refuses changes to the host name or domain name.
- The filter refuses kernel module changes and system restarts.
- The filter refuses changes to the system clock.
- The filter refuses kernel program control with `bpf` and key control with `keyctl`.
- The filter refuses access to performance counters with `perf_event_open`.

The Mindhead engine profile adds the operations in NST-31 of Nested engine for namespace and file system setup.

### Files and limits

A volume keeps data separate from the read-only root file system.
The code volume holds the project files.
The home volume keeps the files of the agent.
A bind mount can expose arbitrary host files, such as a socket that gives control of the engine of the host.
A slash can turn a volume name into a path.
A colon separates mount arguments.

A `tmpfs` mount loses its files at container removal.
The option `nosuid` prevents privilege changes from executable files.
The option `nodev` prevents access to devices through device files.
One processor unit represents the capacity of one logical processor.

### Audit sequence

The controller compares the engine report with the limits for each role.
The main container and gate have no capabilities or host devices.
The engine lists added capabilities in `CapAdd` and the bounding set in `BoundingCaps`.
Without the latter field, `ALL` in `CapDrop` indicates removal of all initial capabilities.
For the engine container, NST-20 and NST-23 of Nested engine give the exceptions.

The first audit precedes checkout of project files.
If the workspace uses a nested engine, a second audit covers all containers of the workspace after engine startup.
A failure at either stage prevents agent startup.

The supervisor reads its own kernel status inside the main container.
It sends the fields to the controller on the link.
This report shows the restrictions that the kernel applies to the process that starts the agent.
Seccomp mode `2` indicates an active filter.
Each audit uses a new report, because the supervisor can change between two audits.

The filter is one of the main limits of a workspace.
A host without seccomp thus cannot run a workspace.
The host examination of Hosts tells if the kernel and the engine support seccomp.

Neither this mode nor the input path identifies the rules.
The controller can compare the actual profile contents with the Mindhead profile for the role.

## 5. Requirements

### Container settings

- **ISO-1** The controller must specify user and group `59000:59000` for each container.
- **ISO-2** The controller must remove all capabilities from the main container and the gate.
- **ISO-3** The controller must specify a read-only root file system for each container.
- **ISO-4** The controller must not request privileged mode for any container.
- **ISO-5** The controller must set `no-new-privileges` for the main container and the gate.
- **ISO-6** The controller must apply the Mindhead workspace profile to the main container and the gate.
- **ISO-7** The Mindhead workspace profile must block `unshare` for the agent.
- **ISO-8** The controller must not give host devices to the main container or the gate.
- **ISO-9** The main container must start the supervisor under `tini`.

TRN-6 of Transport tells how the profile of ISO-6 gets to the engine.

### Files and limits

- **ISO-10** The controller must refuse volume names that contain a slash.
- **ISO-11** The controller must refuse mount paths that contain a colon.
- **ISO-12** The controller must mount the code volume at `/workspace` in the main container.
- **ISO-13** The controller must mount the home volume at `/home/agent` in the main container.
- **ISO-14** The controller must use `tmpfs` for `/tmp` and `/var/tmp` in the main container.
- **ISO-15** The controller must limit the `tmpfs` mount at `/run` in the main container to 64 MiB.
- **ISO-16** The controller must permit program execution on `tmpfs` mounts.
- **ISO-17** The controller must set `nosuid,nodev` on each `tmpfs` mount.
- **ISO-18** The controller must apply the process limit of the workspace to the main container.
- **ISO-19** For a positive memory limit, the controller must specify that limit in MiB for the main container.
- **ISO-20** For a positive processor limit, the controller must specify that limit in processor units for the main container.

### Startup

- **ISO-43** Before a start makes an object, the controller must refuse a host that does not show support for seccomp.
- **ISO-44** After such a refusal, the controller must tell the person if the support is absent or not known.
- **ISO-21** Before checkout, the controller must audit the main container and any gate.
- **ISO-22** After the nested engine starts, the controller must do the audit of all workspace containers again before agent startup.
- **ISO-23** If the startup audit fails, the controller must not start the agent.
- **ISO-24** If the engine cannot find a container, the controller must fail the audit.

### Checks of the engine report

- **ISO-25** The controller must refuse a container unless `Privileged` equals `false`.
- **ISO-26** The controller must refuse a container unless `User` equals `59000:59000`.
- **ISO-27** In `CapAdd` or `BoundingCaps`, the controller must refuse capabilities that the role of the container does not permit.
- **ISO-28** If the engine report has no `BoundingCaps`, the controller must refuse a container unless `CapDrop` includes `ALL`.
- **ISO-29** The controller must refuse a main container or gate without `no-new-privileges`.
- **ISO-30** The controller must refuse each mount type except `volume` and `tmpfs`.
- **ISO-31** The controller must refuse mount sources or destinations that contain a socket name from the socket table.
- **ISO-32** The controller must refuse `host` mode for each namespace in the namespace table.
- **ISO-33** The controller must refuse a container unless `ReadonlyRootfs` equals `true`.
- **ISO-34** The controller must refuse any entry in `Devices` for the main container or the gate.

| Socket name |
| --- |
| `docker.sock` |
| `podman.sock` |
| `containerd.sock` |
| `crio.sock` |

| Namespace | Mode field |
| --- | --- |
| Process | `PidMode` |
| Interprocess communication | `IpcMode` |
| User | `UsernsMode` |
| Host name | `UTSMode` |
| Network | `NetworkMode` |

### Kernel checks

The kernel status has these fields.

| Field | Value |
| --- | --- |
| `CapEff` | Effective capabilities |
| `CapBnd` | Capabilities in the bounding set |
| `NoNewPrivs` | Restriction on new privileges |
| `Seccomp` | Mode of the system call filter |

- **ISO-35** The supervisor must report its kernel status from `/proc/self/status` to the controller.
- **ISO-36** For the main container, the controller must include the supervisor report in the audit.
- **ISO-41** For each audit, the controller must request a new supervisor report after the start of that audit.
- **ISO-42** If the supervisor does not give this report in 10 seconds, the controller must fail the startup audit.
- **ISO-37** The controller must refuse a supervisor report unless `CapEff` and `CapBnd` contain only zeros.
- **ISO-38** The controller must refuse a supervisor report unless `NoNewPrivs` equals `1`.
- **ISO-39** The controller must refuse a supervisor report unless `Seccomp` equals `2`.

### Profile identity

- **ISO-40** The controller must fail the audit unless each container has the exact Mindhead seccomp profile for its role.

## 6. Verification

### Container creation

- **ISO-1 to ISO-6, ISO-8** Start a workspace with a gate and nested engine.
  Record the creation options and the seccomp profile for each role.
  Expect `59000:59000` and a read-only root without privileged mode for all roles.
  For the main container and gate, expect no capabilities or host devices.
  Expect `no-new-privileges` and the complete Mindhead workspace profile for both.
- **ISO-7, ISO-9** Examine the process tree in the main container.
  Expect `tini` as the parent of the supervisor.
  Run `unshare -U true` as the agent.
  Expect a permission error.
- **ISO-10, ISO-11** Request a volume with the name `a/b`.
  Repeat with a valid name and the mount path `/a:b`.
  Expect refusal before container creation in each case.
- **ISO-12 to ISO-17** Examine the mounts of the main container.
  Expect the code volume at `/workspace` and the home volume at `/home/agent`.
  Expect `tmpfs` at each temporary path in ISO-14 and ISO-15 with a 64 MiB limit at `/run`.
  Check each `tmpfs` mount for `nosuid,nodev`.
  Execute a small program on each mount.
  Expect success.
- **ISO-18 to ISO-20** Set a limit of 512 processes and 1024 MiB of memory.
  Set the processor limit to 1.5 units.
  Start the workspace.
  Expect these limits in the engine report for the main container.

### Audit

- **ISO-21 to ISO-24** Record startup events with a gate and nested engine.
  Expect an audit of the main container and gate before checkout.
  Expect another audit of all containers after nested engine startup and before agent startup.
  Repeat with one container absent from the engine report at each stage in turn.
  Expect audit failure and no agent startup.
- **ISO-25 to ISO-34** Start with valid engine reports for each role.
  Expect acceptance.
  Repeat the audit with one change per trial from the list below.
  Expect refusal for each change.
  - Set `Privileged` to `true`.
  - Set `User` to `0:0`.
  - Add `SYS_ADMIN` to `CapAdd` or `BoundingCaps` in separate trials.
  - Omit `BoundingCaps` and the `ALL` entry in `CapDrop`.
  - Remove `no-new-privileges` from the main container or gate.
  - Add a bind mount.
  - Insert each socket name in turn in a mount source and then in a destination.
  - Set each namespace field in turn to `host`.
  - Set `ReadonlyRootfs` to `false`.
  - Add a device to the main container or gate.
- **ISO-35 to ISO-39** Compare the supervisor report with its process status in the kernel.
  Expect identical values for the four fields.
  Expect acceptance for zero capability sets with `NoNewPrivs=1` and `Seccomp=2`.
  Change each field in turn to a value outside these limits in the report alone.
  Expect audit failure each time.
- **ISO-41** Start a workspace with a nested engine.
  Change the kernel status of the supervisor report between the two audits.
  Expect two requests for the report.
  Expect failure of the second audit.
- **ISO-42** Hold back the supervisor report at each audit in turn.
  Expect failure of the startup audit after 10 seconds and no agent startup.
- **ISO-43, ISO-44** Start a workspace on a host without support for seccomp.
  Repeat on a host that gives no answer about seccomp.
  Expect refusal and no new object on the host each time.
  Expect a message that tells which of the two causes applies.
- **ISO-40** For each role, audit a container with the correct profile.
  Expect acceptance.
  Repeat with one rule different but the same profile name and filter mode.
  Repeat without evidence of profile identity.
  Expect refusal in both cases.
