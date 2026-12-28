# Commands to an engine and the frame protocol

Group: As-built
Identifier: TRN

## 1. Purpose

The controller runs containers on this machine and on remote hosts.
This specification tells you how a command gets to an engine.
It also tells you how the controller and the supervisor exchange data without an open port.

## 2. Scope

This specification includes:

- the commands of the controller to the engine of a host
- the quote rules, the SSH options and the time limits of these commands
- the frame protocol on the link between the controller and a supervisor
- the forwarded TCP connections on the link.

These subjects are in other specifications:

- the containers and the audit: `as-built/isolation.md` and `as-built/nested-engine.md`
- the responsibilities of each component: `as-built/components.md`
- the delivery of text to an agent: `as-built/delivery.md`
- logins: `as-built/logins.md`
- the preview of a forwarded port: `as-built/preview.md`
- the results of engine commands: `target/engine-results.md`.

No specification includes the local listener that opens a forwarded port on the machine of the person.
No specification includes the serial devices that use `device.open`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| link | The data connection between the controller and one supervisor. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| transport | The part of the controller that makes the command line for a host. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| control socket | The local socket of `ssh` that lets many commands use one connection. |
| slot | The number of one shared `ssh` connection to a host. |
| session number | The number that the controller gives to each link. |
| frame | One unit of data on the link. |
| channel | The number in a frame that identifies a terminal or a forwarded connection. |
| request | A JSON message on the link that needs a response. |
| forwarded connection | One TCP connection that goes through the link. |
| preview | The part of the window that shows a port of a workspace. |
| engine command | One call of the engine program on a host. |

## 4. Requirements

### Commands to a host

- **TRN-1** The controller must use the CLI of the engine, not the network API of the engine.
- **TRN-2** The controller must not install its own programs or services directly on a remote host.
- **TRN-3** If a host has SSH settings, the controller must run engine commands there through `ssh`.
- **TRN-4** If a host has no SSH settings, the controller must run engine commands directly on this machine.
- **TRN-5** For local Podman on macOS, the controller must run the Podman CLI through `podman machine ssh`.
- **TRN-6** The controller must send the seccomp profile and the build context to the engine through stdin.
- **TRN-7** For a remote shell, the controller must quote each word so that the shell receives it unchanged.

### SSH targets and SSH options

- **TRN-8** The controller must refuse an SSH target that does not match `^[A-Za-z0-9_][A-Za-z0-9_.@:%[\]-]*$`.
- **TRN-9** The controller must put `--` immediately before the SSH target on the `ssh` command line.
- **TRN-10** For all commands other than the host login, the controller must set `BatchMode=yes`.
- **TRN-11** The controller must set `ConnectTimeout=10`, `ServerAliveInterval=15` and `ServerAliveCountMax=3`.
- **TRN-12** The controller must set `ForwardAgent=no` and `ForwardX11=no`.
- **TRN-13** The controller must set `ClearAllForwardings=yes` and `PermitLocalCommand=no`.
- **TRN-14** The controller must not change the host key settings of the `ssh` configuration of the person.

### Shared SSH connections

- **TRN-15** The controller must set `ControlMaster=auto` and `ControlPersist=600`.
- **TRN-16** The controller must use a different control socket for each target, port, identity file and slot.
- **TRN-17** For a command without a session number, the controller must use slot 0.
- **TRN-18** For session number `n`, the controller must use slot `1 + floor(n / 8)`.
- **TRN-19** One SSH transport must run a maximum of 7 collected commands at the same time.
- **TRN-20** The host login must open the same control sockets as later commands, without `BatchMode=yes`.

A collected command is a command for which the controller waits and keeps the output.

### Time limits and results

- **TRN-21** If a command runs longer than its time limit, the controller must stop it and give exit code 124.
- **TRN-22** If a command with an idle limit writes no output for that time, the controller must stop it.
- **TRN-23** If the caller cancels a command, the controller must stop the command.
- **TRN-24** If a stopped process does not end in 1.5 seconds, the controller must kill it with `SIGKILL`.
- **TRN-25** After `SIGKILL`, the controller must not wait for the output of the command.
- **TRN-26** If the exit code is not 0, the controller must report an error, unless the caller permits failure.

The caller can set a value other than 1.5 seconds for one command.

### The link

- **TRN-27** The controller must open the link through the stdio of `<engine> exec -i`.
- **TRN-28** The link must not need a TCP port that listens on the host or in the workspace.
- **TRN-29** If the supervisor does not answer in 15 seconds, `mindhead connect` must end with an error.
- **TRN-30** The controller must refuse a supervisor that has a different protocol version.
- **TRN-31** If `hello` gets no response in 30 seconds, the controller must end the link process.
- **TRN-32** The controller must send `ping` every 30 seconds on an open link.
- **TRN-33** If `ping` gets no response in 20 seconds, the controller must end the link process.
- **TRN-34** After a link ends, the controller must try again unless it closed the link itself.
- **TRN-35** The controller must double the pause from 500 milliseconds to a maximum of 30 seconds.
- **TRN-36** The controller must refuse a supervisor request other than `device.open` or `agent.*`.

After a successful `hello`, the pause starts at 500 milliseconds again.

### Frames and requests

A frame has these parts in this sequence:

- a length of 4 bytes, which counts all bytes after it
- a kind of 1 byte
- a channel of 4 bytes
- the payload.

The numbers have the big-endian byte order.
A JSON frame has kind 0 and channel 0.

- **TRN-37** A receiver must rebuild the same frames from a byte stream with cuts at any position.
- **TRN-38** A sender must refuse a frame with a length of more than 32 MiB before it writes it.
- **TRN-39** If a frame length is less than 5 or more than 32 MiB, the receiver must drop the link.
- **TRN-40** If a request gets no response in its time limit, the caller must get an `Unanswered` error.
- **TRN-41** When a link closes, each end must end all its open requests with an error.
- **TRN-42** If a request handler fails, the receiver must send the error message in the response.

The default time limit of a request is 60 seconds.
A time limit of 0 means no limit.

### Forwarded connections

- **TRN-43** The controller must refuse a `device.open` channel that is below `0x80000000` or in use.
- **TRN-44** Each direction of a forwarded connection must end independently of the other direction.
- **TRN-45** If a forwarded connection breaks at one end, the other end must reset its socket.
- **TRN-46** Each busy connection must keep its unconfirmed data to its share of 1 MiB, minimum 32 KiB.
- **TRN-47** A connection that nobody reads must not stop other connections on the same link.
- **TRN-48** If more than 4 MiB wait for a socket write, the receiver must break the connection.
- **TRN-49** With a supervisor that does not confirm data, the controller must still forward connections.

The controller numbers its channels from 1.
The supervisor numbers its channels from `0x80000000`.
A busy connection has more than 16 KiB of unconfirmed data.
TRN-48 applies only if the other end confirms data.

## 5. Verification

| Requirement | Test |
| --- | --- |
| TRN-1 | No test |
| TRN-2 | No test |
| TRN-3 | No test |
| TRN-4 | `tests/unit/failed-start.test.ts:237` |
| TRN-5 | No test |
| TRN-6 | `tests/unit/spec.test.ts:17` shows the profile. No test for the build context. |
| TRN-7 | `tests/unit/misc.test.ts:26` |
| TRN-8 | `tests/unit/misc.test.ts:33` |
| TRN-9 | `tests/unit/misc.test.ts:40` |
| TRN-10 | `tests/unit/misc.test.ts:41` |
| TRN-11 | No test |
| TRN-12 | No test |
| TRN-13 | No test |
| TRN-14 | No test |
| TRN-15 | No test |
| TRN-16 | `tests/unit/misc.test.ts:36` shows the slot only |
| TRN-17 | `tests/unit/misc.test.ts:36` shows a separate socket only |
| TRN-18 | `tests/unit/misc.test.ts:37` |
| TRN-19 | No test |
| TRN-20 | `tests/unit/misc.test.ts:43` |
| TRN-21 | `tests/unit/misc.test.ts:233` |
| TRN-22 | `tests/unit/misc.test.ts:233` |
| TRN-23 | `tests/unit/cancel-start.test.ts:399` |
| TRN-24 | `tests/unit/cancel-start.test.ts:399` |
| TRN-25 | `tests/unit/misc.test.ts:233` |
| TRN-26 | `tests/unit/misc.test.ts:233` shows the permitted failure |
| TRN-27 | No test |
| TRN-28 | No test |
| TRN-29 | No test |
| TRN-30 | No test |
| TRN-31 | No test |
| TRN-32 | No test |
| TRN-33 | No test |
| TRN-34 | No test |
| TRN-35 | No test |
| TRN-36 | No test |
| TRN-37 | `tests/unit/protocol.test.ts:4` |
| TRN-38 | `tests/unit/protocol.test.ts:25` |
| TRN-39 | `tests/unit/protocol.test.ts:19` shows the upper limit |
| TRN-40 | `tests/unit/protocol.test.ts:37` |
| TRN-41 | `tests/unit/protocol.test.ts:56` |
| TRN-42 | `tests/unit/protocol.test.ts:37` |
| TRN-43 | No test |
| TRN-44 | `tests/unit/tunnel.test.ts:69` |
| TRN-45 | `tests/unit/tunnel.test.ts:151` |
| TRN-46 | `tests/unit/tunnel.test.ts:86`, `tests/unit/tunnel.test.ts:183` |
| TRN-47 | `tests/unit/tunnel.test.ts:133` |
| TRN-48 | `tests/unit/tunnel.test.ts:163` |
| TRN-49 | `tests/unit/tunnel.test.ts:176` shows the two ends of a tunnel |

## 6. Sources

| Requirement | Source |
| --- | --- |
| TRN-1 | `src/engine/transport.ts:2`, `src/engine/engine.ts:39` |
| TRN-2 | `src/engine/transport.ts:6`, `src/engine/probe.ts:8` |
| TRN-3 | `src/engine/probe.ts:23`, `src/engine/transport.ts:125` |
| TRN-4 | `src/engine/probe.ts:25`, `src/engine/transport.ts:68` |
| TRN-5 | `src/engine/probe.ts:48`, `src/engine/transport.ts:80` |
| TRN-6 | `src/engine/spec.ts:97`, `src/engine/engine.ts:55`, `src/engine/engine.ts:195` |
| TRN-7 | `src/engine/transport.ts:52`, `src/engine/transport.ts:127` |
| TRN-8 | `src/engine/transport.ts:99` |
| TRN-9 | `src/engine/transport.ts:127`, `src/engine/transport.ts:137` |
| TRN-10 | `src/engine/transport.ts:145`, `src/engine/transport.ts:136` |
| TRN-11 | `src/engine/transport.ts:146` |
| TRN-12 | `src/engine/transport.ts:153` |
| TRN-13 | `src/engine/transport.ts:155` |
| TRN-14 | `src/engine/transport.ts:143` |
| TRN-15 | `src/engine/transport.ts:149`, `src/engine/transport.ts:151` |
| TRN-16 | `src/engine/transport.ts:103`, `src/engine/transport.ts:150` |
| TRN-17 | `src/engine/transport.ts:126` |
| TRN-18 | `src/engine/transport.ts:126` |
| TRN-19 | `src/engine/transport.ts:109` |
| TRN-20 | `src/engine/transport.ts:135`, `src/cli/main.ts:682` |
| TRN-21 | `src/engine/transport.ts:193`, `src/engine/transport.ts:201` |
| TRN-22 | `src/engine/transport.ts:194` |
| TRN-23 | `src/engine/transport.ts:190` |
| TRN-24 | `src/engine/transport.ts:188` |
| TRN-25 | `src/engine/transport.ts:188`, `src/engine/transport.ts:196` |
| TRN-26 | `src/engine/transport.ts:205` |
| TRN-27 | `src/core/link.ts:218`, `src/engine/engine.ts:44` |
| TRN-28 | `src/guest/supervisor.ts:181`, `src/guest/main.ts:13` |
| TRN-29 | `src/guest/main.ts:16` |
| TRN-30 | `src/core/link.ts:257` |
| TRN-31 | `src/core/link.ts:255`, `src/core/link.ts:283` |
| TRN-32 | `src/core/link.ts:288` |
| TRN-33 | `src/core/link.ts:289` |
| TRN-34 | `src/core/link.ts:310` |
| TRN-35 | `src/core/link.ts:316` |
| TRN-36 | `src/core/link.ts:231` |
| TRN-37 | `src/shared/protocol.ts:56` |
| TRN-38 | `src/shared/protocol.ts:46` |
| TRN-39 | `src/shared/protocol.ts:69`, `src/core/link.ts:294`, `src/guest/supervisor.ts:185` |
| TRN-40 | `src/shared/protocol.ts:145` |
| TRN-41 | `src/shared/protocol.ts:174` |
| TRN-42 | `src/shared/protocol.ts:209` |
| TRN-43 | `src/core/link.ts:202` |
| TRN-44 | `src/shared/tunnel.ts:85`, `src/shared/tunnel.ts:138` |
| TRN-45 | `src/shared/tunnel.ts:115`, `src/shared/tunnel.ts:173` |
| TRN-46 | `src/shared/tunnel.ts:32`, `src/shared/tunnel.ts:129` |
| TRN-47 | `src/shared/tunnel.ts:19`, `src/shared/tunnel.ts:130` |
| TRN-48 | `src/shared/tunnel.ts:105` |
| TRN-49 | `src/shared/tunnel.ts:129`, `src/core/link.ts:192` |

## 7. Open items

- **The limit of commands for each connection is not complete.**
  The controller counts only the collected commands of one transport object, at `src/engine/transport.ts:110`.
  The git commands to a workspace also use slot 0, at `src/core/workspaces.ts:1340`, but the controller does not count them.
  A new probe of a host makes a new transport object with its own count, at `src/engine/probe.ts:29`.
  A person must decide if this limit must apply to the host.
- **The wait for a free slot has no limit.**
  The time limit and the cancel signal start only after the wait, at `src/engine/transport.ts:111`.
- **A stopped command can continue on the host.**
  The controller stops only the process on this machine, at `src/engine/transport.ts:186`.
- **The control socket folder is possibly not private.**
  Without `XDG_RUNTIME_DIR`, the folder has a known name in the temporary folder, at `src/core/paths.ts:21`.
  The code does not examine the owner or the mode of a folder that is there already, at `src/engine/transport.ts:142`.
- **A terminal client can get no message when a link closes.**
  If the controller closes a link during the pause, the terminal clients get no `closed` call.
  The call is only in the run loop, at `src/core/link.ts:310`, and `close` is at `src/core/link.ts:123`.
- **The documentation and the code disagree about the 1 MiB limit.**
  `docs/ARCHITECTURE.md` says that all connections of a workspace have a maximum of 1 MB in transit.
  Each busy connection gets a minimum of 32 KiB, at `src/shared/tunnel.ts:33`.
  Thus the total can be larger with more than 32 busy connections.
