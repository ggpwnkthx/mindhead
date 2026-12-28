# The nested engine

Group: As-built
Identifier: NST

## 1. Purpose

An agent can use containers to build software or do tests. A separate engine keeps the socket of the host engine out of the workspace.

## 2. Scope

This specification covers the nested engine and its connection to the agent.
See [Isolation](isolation.md) for common container settings and the startup audit.
See [Network access](egress.md) for destination rules.

## 3. Terms

- A workspace is the environment for one agent.
- The controller is the Mindhead component that starts the containers.
- The host engine is Docker or Podman on the host.
- The main container runs the agent and its supervisor.
- The audit checks the isolation of the containers.
- The supervisor is the program that checks service availability for the controller.
- The nested engine is the rootless Podman service for one workspace.
- A rootless service runs without root privileges in its container.
- The engine container runs the nested engine.
- A nested container is a container that the nested engine creates.
- A namespace separates a set of kernel resources from other processes.
- The loopback address identifies the local network interface inside a network namespace.
- A socket is a communication endpoint for a service.
- A volume is a file system that the host engine manages.
- An image supplies the initial files for a container.
- A subordinate identifier is a user or group number for use inside a user namespace.
- A capability is a Linux permission for a privileged operation.
- The bounding set limits the capabilities that a program can get when it starts.
- A seccomp profile specifies which system calls the kernel permits.
- AppArmor and SELinux are Linux access controls.

## 4. Requirements

### Service and access

- **NST-1** The controller must run the nested engine in a separate container under user and group `59000:59000`.

- **NST-2** The controller must put the engine container in the network namespace of the main container.

- **NST-3** The nested engine must listen only on the loopback address `127.0.0.1` at port `2375`.

- **NST-4** The nested engine must use `--time=0` to disable the idle timeout.

- **NST-5** With the nested engine active, the controller must set `DOCKER_HOST` and `CONTAINER_HOST` to `tcp://127.0.0.1:2375` in the main container.

- **NST-6** Before the controller repeats the audit, the controller must get confirmation from the supervisor that the nested engine answers.

- **NST-7** The controller must not mount the socket of the host engine in the engine container.

- **NST-8** The controller must not mount the home volume of the agent in the engine container.

- **NST-9** The controller must mount the same code volume at `/workspace` in the main container and the engine container.

- **NST-10** The controller must mount a separate volume for the workspace at `/storage` in the engine container.

- **NST-11** The nested engine must use `/storage/home` as its home directory.

- **NST-12** The controller must set the process limit of the engine container to the greater of 2048 and the workspace limit.

### User and group privileges

- **NST-13** The nested engine must map root in a default nested container to user `59000` in the engine container.

- **NST-14** The engine image must use the same subordinate identifiers for users and groups.

- **NST-15** If the host engine uses a user namespace, the controller must select subordinate identifiers `1–58999` and `59001–65535`.

- **NST-16** If the host engine uses no user namespace, the controller must select 65536 subordinate identifiers from `2000000000`.

- **NST-17** The image build must clear the `setuid` and `setgid` bits on regular files in the root file system.

- **NST-18** The image build must give `newuidmap` only the file capability `cap_setuid+ep`.

- **NST-19** The image build must give `newgidmap` only the file capability `cap_setgid+ep`.

- **NST-20** The controller must add only `SETUID` and `SETGID` to the empty bounding set of the engine container.

- **NST-21** The controller must not set `no-new-privileges` for the engine container.

- **NST-22** The controller must reject added capabilities other than `SETUID` and `SETGID` for the engine container.

### Devices and system paths

- **NST-23** The controller must assign only `/dev/net/tun` and `/dev/fuse` as additional devices to the engine container.

- **NST-24** The controller must reject all other host device paths in `Devices` for the engine container.

- **NST-25** On Docker, the controller must set `systempaths=unconfined` for the engine container.

- **NST-26** On Podman, the controller must set `unmask=ALL` for the engine container.

- **NST-27** If the host uses AppArmor, the controller must set `apparmor=unconfined` for the engine container.

- **NST-28** The controller must disable the SELinux label for the engine container.

### System calls

- **NST-29** The controller must send `seccomp-engine.json` through standard input for the engine container.

- **NST-30** The seccomp profile for the engine must use `SCMP_ACT_ERRNO` as its default action.

- **NST-31** The seccomp profile for the engine must add unconditional permission only for the 14 system calls in the table below.

- **NST-32** The seccomp profile for the engine must block `bpf` and `keyctl` with the capabilities of the engine container.

The table gives the additional calls relative to the workspace profile.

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

## 5. Verification

| Requirement | Test |
| --- | --- |
| NST-1 | `tests/unit/spec.test.ts:20`, `tests/e2e/lifecycle.test.ts:183` |
| NST-2 | `tests/e2e/lifecycle.test.ts:188` |
| NST-3 | No test |
| NST-4 | No test |
| NST-5 | No test |
| NST-6 | No test |
| NST-7 | `tests/unit/spec.test.ts:23` |
| NST-8 | No test |
| NST-9 | `tests/e2e/lifecycle.test.ts:178`, `tests/e2e/lifecycle.test.ts:181` |
| NST-10 | No test |
| NST-11 | No test |
| NST-12 | No test |
| NST-13 | `tests/e2e/lifecycle.test.ts:183` |
| NST-14 | No test |
| NST-15 | No test |
| NST-16 | No test |
| NST-17 | No test |
| NST-18 | No test |
| NST-19 | No test |
| NST-20 | `tests/unit/spec.test.ts:25` |
| NST-21 | `tests/unit/spec.test.ts:26` |
| NST-22 | `tests/unit/spec.test.ts:84` |
| NST-23 | No test |
| NST-24 | No test |
| NST-25 | `tests/unit/spec.test.ts:27` |
| NST-26 | `tests/unit/spec.test.ts:27` |
| NST-27 | No test |
| NST-28 | No test |
| NST-29 | `tests/unit/spec.test.ts:18` |
| NST-30 | `tests/unit/spec.test.ts:58` |
| NST-31 | `tests/unit/spec.test.ts:56` |
| NST-32 | `tests/unit/spec.test.ts:57` |

## 6. Sources

| Requirement | Source |
| --- | --- |
| NST-1 | `src/core/workspaces.ts:576`, `src/core/workspaces.ts:580`, `images/engine.Containerfile:35`, `images/engine.sh:8` |
| NST-2 | `src/core/workspaces.ts:592`, `src/engine/spec.ts:136` |
| NST-3 | `images/engine.sh:8` |
| NST-4 | `images/engine.sh:8` |
| NST-5 | `src/core/workspaces.ts:551`, `src/engine/spec.ts:21` |
| NST-6 | `src/core/workspaces.ts:468`, `src/core/workspaces.ts:599`, `src/core/workspaces.ts:600`, `src/core/workspaces.ts:601` |
| NST-7 | `src/core/workspaces.ts:583`, `src/core/workspaces.ts:590`, `src/engine/spec.ts:151` |
| NST-8 | `src/core/workspaces.ts:583`, `src/core/workspaces.ts:590` |
| NST-9 | `src/core/workspaces.ts:555`, `src/core/workspaces.ts:586` |
| NST-10 | `src/core/workspaces.ts:584` |
| NST-11 | `images/engine.sh:3` |
| NST-12 | `src/core/workspaces.ts:593` |
| NST-13 | `images/engine.Containerfile:35`, `images/engine.sh:8` |
| NST-14 | `images/engine.Containerfile:22`, `images/engine.Containerfile:23` |
| NST-15 | `src/engine/images.ts:45`, `src/engine/images.ts:48`, `src/engine/images.ts:131` |
| NST-16 | `src/engine/images.ts:45`, `src/engine/images.ts:48`, `src/engine/images.ts:131` |
| NST-17 | `images/engine.Containerfile:26` |
| NST-18 | `images/engine.Containerfile:27` |
| NST-19 | `images/engine.Containerfile:28` |
| NST-20 | `src/engine/spec.ts:66`, `src/engine/spec.ts:95`, `src/engine/spec.ts:96` |
| NST-21 | `src/engine/spec.ts:123`, `src/engine/spec.ts:127` |
| NST-22 | `src/engine/audit.ts:14`, `src/engine/audit.ts:34`, `src/engine/audit.ts:36` |
| NST-23 | `src/engine/spec.ts:100`, `src/engine/spec.ts:101` |
| NST-24 | `src/engine/audit.ts:57`, `src/engine/audit.ts:58` |
| NST-25 | `src/engine/spec.ts:99` |
| NST-26 | `src/engine/spec.ts:99` |
| NST-27 | `src/engine/spec.ts:104` |
| NST-28 | `src/engine/spec.ts:98` |
| NST-29 | `src/engine/engine.ts:6`, `src/engine/spec.ts:97`, `src/engine/spec.ts:125` |
| NST-30 | `images/seccomp-engine.json:2` |
| NST-31 | `images/seccomp-engine.json:1240`, `images/seccomp-engine.json:1255` |
| NST-32 | `images/seccomp-engine.json:2`, `images/seccomp-engine.json:1011`, `images/seccomp-engine.json:1218` |
