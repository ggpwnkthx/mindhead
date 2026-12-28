# Workspace containers and the audit

Group: As-built
Identifier: ISO

## 1. Purpose

An agent can run code that can damage the host. The controller does an audit of each workspace before it starts the agent.

## 2. Scope

This specification includes the containers of a workspace and the audit at startup.
For the exceptions for the nested engine, refer to `as-built/nested-engine.md`.
For the destination rules, refer to `as-built/egress.md`.
For the rooms, refer to `as-built/logins.md`.
No specification includes the assessment containers.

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

## 4. Requirements

### Container settings

- **ISO-1** The controller must specify user and group `59000:59000` for each container.
- **ISO-2** The controller must remove all capabilities from the main container and the gate.
- **ISO-3** The controller must specify a read-only root file system for each container.
- **ISO-4** The controller must not request privileged mode for any container.
- **ISO-5** The controller must set `no-new-privileges` for the main container and the gate.
- **ISO-6** The controller must send `seccomp-workspace.json` through stdin for the main container and the gate.
- **ISO-7** The seccomp profile for the workspace must block `unshare` for the agent.
- **ISO-8** The controller must not give host devices to the main container or the gate.
- **ISO-9** The main container must start the supervisor under `tini`.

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

- **ISO-21** Before checkout, the controller must do an audit of the main container and of the gate, if there is one.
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
- **ISO-31** The controller must refuse mount sources or destinations that contain a socket name from the socket table below.
- **ISO-32** The controller must refuse `host` mode for each namespace in the table below.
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

The supervisor reports these fields.

| Field | Value |
| --- | --- |
| `CapEff` | Effective capabilities |
| `CapBnd` | Capabilities in the bounding set |
| `NoNewPrivs` | Restriction on new privileges |
| `Seccomp` | Mode of the system call filter |

- **ISO-35** The supervisor must report its kernel status from `/proc/self/status` to the controller.
- **ISO-36** For the main container, the controller must include the available supervisor report in the audit.
- **ISO-37** The controller must refuse a supervisor report unless `CapEff` and `CapBnd` contain only zeros.
- **ISO-38** The controller must refuse a supervisor report unless `NoNewPrivs` equals `1`.
- **ISO-39** If the host supports seccomp, the controller must refuse a supervisor report unless `Seccomp` equals `2`.

## 5. Verification

| Requirement | Test |
| --- | --- |
| ISO-1 | `tests/unit/spec.test.ts:20` |
| ISO-2 | `tests/unit/spec.test.ts:21`, `tests/unit/spec.test.ts:25` |
| ISO-3 | `tests/unit/spec.test.ts:22` |
| ISO-4 | `tests/unit/spec.test.ts:23` |
| ISO-5 | `tests/unit/spec.test.ts:26` |
| ISO-6 | `tests/unit/spec.test.ts:18` |
| ISO-7 | `tests/e2e/lifecycle.test.ts:156`, `tests/unit/spec.test.ts:48` |
| ISO-8 | No test |
| ISO-9 | No test |
| ISO-10 | `tests/unit/spec.test.ts:34` |
| ISO-11 | `tests/unit/spec.test.ts:36` |
| ISO-12 | `tests/e2e/lifecycle.test.ts:181` |
| ISO-13 | No test |
| ISO-14 | No test |
| ISO-15 | No test |
| ISO-16 | `tests/e2e/lifecycle.test.ts:154` |
| ISO-17 | No test |
| ISO-18 | No test |
| ISO-19 | No test |
| ISO-20 | No test |
| ISO-21 | No test |
| ISO-22 | No test |
| ISO-23 | No test |
| ISO-24 | No test |
| ISO-25 | `tests/unit/spec.test.ts:71` |
| ISO-26 | `tests/unit/spec.test.ts:72` |
| ISO-27 | `tests/unit/spec.test.ts:73`, `tests/unit/spec.test.ts:75` |
| ISO-28 | `tests/unit/spec.test.ts:74` |
| ISO-29 | `tests/unit/spec.test.ts:76` |
| ISO-30 | `tests/unit/spec.test.ts:78` |
| ISO-31 | No test |
| ISO-32 | `tests/unit/spec.test.ts:79`, `tests/unit/spec.test.ts:80` |
| ISO-33 | `tests/unit/spec.test.ts:81` |
| ISO-34 | `tests/unit/spec.test.ts:82` |
| ISO-35 | No test |
| ISO-36 | `tests/e2e/lifecycle.test.ts:161` |
| ISO-37 | `tests/unit/spec.test.ts:91`, `tests/unit/spec.test.ts:93` |
| ISO-38 | `tests/unit/spec.test.ts:90`, `tests/unit/spec.test.ts:93` |
| ISO-39 | `tests/unit/spec.test.ts:92` |

## 6. Sources

| Requirement | Source |
| --- | --- |
| ISO-1 | `src/engine/spec.ts:18`, `src/engine/spec.ts:65` |
| ISO-2 | `src/engine/spec.ts:66`, `src/engine/spec.ts:123` |
| ISO-3 | `src/engine/spec.ts:69` |
| ISO-4 | `src/engine/spec.ts:64`, `src/engine/spec.ts:123` |
| ISO-5 | `src/engine/spec.ts:127` |
| ISO-6 | `src/engine/spec.ts:129`, `src/engine/engine.ts:7` |
| ISO-7 | `images/seccomp-workspace.json:1036`, `images/seccomp-workspace.json:1041` |
| ISO-8 | `src/engine/spec.ts:93`, `src/engine/spec.ts:123` |
| ISO-9 | `src/core/workspaces.ts:543`, `images/init.sh:5` |
| ISO-10 | `src/engine/spec.ts:54`, `src/engine/spec.ts:151` |
| ISO-11 | `src/engine/spec.ts:55`, `src/engine/spec.ts:144` |
| ISO-12 | `src/core/workspaces.ts:555` |
| ISO-13 | `src/core/workspaces.ts:556` |
| ISO-14 | `src/core/workspaces.ts:558`, `src/core/workspaces.ts:559` |
| ISO-15 | `src/core/workspaces.ts:560`, `src/engine/spec.ts:146` |
| ISO-16 | `src/engine/spec.ts:148` |
| ISO-17 | `src/engine/spec.ts:148` |
| ISO-18 | `src/engine/spec.ts:70`, `src/core/workspaces.ts:563` |
| ISO-19 | `src/engine/spec.ts:71`, `src/core/workspaces.ts:563` |
| ISO-20 | `src/engine/spec.ts:72`, `src/core/workspaces.ts:563` |
| ISO-21 | `src/core/workspaces.ts:447`, `src/core/workspaces.ts:456`, `src/core/workspaces.ts:458` |
| ISO-22 | `src/core/workspaces.ts:467`, `src/core/workspaces.ts:468`, `src/core/workspaces.ts:480` |
| ISO-23 | `src/core/workspaces.ts:370`, `src/core/workspaces.ts:371`, `src/core/workspaces.ts:482`, `src/core/workspaces.ts:494` |
| ISO-24 | `src/core/workspaces.ts:799`, `src/core/workspaces.ts:800`, `src/core/workspaces.ts:805` |
| ISO-25 | `src/engine/audit.ts:23` |
| ISO-26 | `src/engine/audit.ts:26` |
| ISO-27 | `src/engine/audit.ts:30`, `src/engine/audit.ts:34`, `src/engine/audit.ts:36` |
| ISO-28 | `src/engine/audit.ts:35`, `src/engine/audit.ts:36` |
| ISO-29 | `src/engine/audit.ts:39`, `src/engine/audit.ts:41` |
| ISO-30 | `src/engine/audit.ts:48` |
| ISO-31 | `src/engine/audit.ts:15`, `src/engine/audit.ts:48` |
| ISO-32 | `src/engine/audit.ts:51`, `src/engine/audit.ts:52` |
| ISO-33 | `src/engine/audit.ts:55` |
| ISO-34 | `src/engine/audit.ts:57`, `src/engine/audit.ts:58` |
| ISO-35 | `src/guest/supervisor.ts:265`, `src/guest/supervisor.ts:663`, `src/guest/supervisor.ts:667` |
| ISO-36 | `src/core/workspaces.ts:801`, `src/core/workspaces.ts:802` |
| ISO-37 | `src/engine/audit.ts:68` |
| ISO-38 | `src/engine/audit.ts:68` |
| ISO-39 | `src/engine/audit.ts:69`, `src/core/workspaces.ts:802` |

## 7. Open items

- The audit accepts each `seccomp=` value without `unconfined`, and shows it with the name of the Mindhead profile. How can the audit identify the profile? See `src/engine/audit.ts:44`.
- All workspaces of a project on one host mount the same read-only repository volume. The volume includes parent references. Which references can each workspace read? See `src/core/workspaces.ts:512-557`.
- The second audit uses the first supervisor report again. Is a new report necessary for this audit? See `src/core/link.ts:269` and `src/core/workspaces.ts:801-802`.
