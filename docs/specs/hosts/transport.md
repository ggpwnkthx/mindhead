# Transport

Domain: Hosts
Identifier: TRN

## 1. Purpose

The controller runs containers on this machine and on remote hosts.
This specification tells you how a command gets to an engine.
It also tells you how the controller and the supervisor exchange data without an open port.

## 2. Scope

This specification includes:

- the route of a command from the controller to the engine of a host
- the quote rules, the SSH options and the shared SSH connections
- the limits that make the controller stop a command
- the link between the controller and a supervisor, and its frame protocol
- the forwarded connections on the link.

These subjects are in other specifications:

- the result of a command and the use of that result: Engine results
- the containers, the seccomp profiles and the audit: Containers and Nested engine
- the responsibilities of the controller and the supervisor: Components
- the delivery of text to an agent: Delivery
- the preview of a forwarded port: Preview
- the local listener that opens a forwarded port on the machine of the person: Ports
- the serial devices that use `device.open`: Devices
- the time limit of each request: Link messages.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| engine command | One call of the engine program on a host. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| build context | The archive of files from which an engine makes an image. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| control socket | The local socket of `ssh` that lets many commands use one connection. |
| slot | The number of one shared `ssh` connection to a host. |
| session number | The number that the controller gives to each link. |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. |
| collected command | A command to a host for which the controller waits and keeps the output. |
| git transfer | A command that moves commits, Git LFS data or submodules between the machine of the controller and a workspace through `exec -i`. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| time limit | The maximum time between the start and the end of a command or a request. |
| idle limit | The maximum time during which a command can give no output. |
| wait limit | The maximum time that a collected command can wait before it starts. |
| link | The data connection between the controller and one supervisor. |
| pause | The time between the end of a link and the next try to open it. |
| protocol version | The number that identifies the rules of the frame protocol. |
| frame | One unit of data on the link. |
| channel | The number in a frame that identifies a terminal or a forwarded connection. |
| request | A JSON message on the link that needs a response. |
| response | A JSON message on the link that gives the answer to one request. |
| event | A JSON message on the link that needs no response. |
| unanswered request | A request that gets no response before its time limit or before the link closes. |
| terminal client | A window or a command that shows a terminal of a workspace through the controller. |
| forwarded connection | One TCP connection that goes through the link. |
| unconfirmed data | The data of a forwarded connection that one end sent and the other end did not confirm. |
| busy connection | A forwarded connection with more than 16 KiB of unconfirmed data. |
| share | The unconfirmed data that one connection can have: 1 MiB divided by the number of busy connections, but at least 32 KiB. |
| preview | The part of the window that shows a port of a workspace. |
| terminal | The text interface that gives input to a program and shows its output. |
| image | The initial files for a container. |
| MiB | A mebibyte, or 1048576 bytes. |
| volume | A file system that the engine manages and keeps when a container stops. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| socket | A communication endpoint for a service. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| SSH host key | The key with which an SSH server shows its identity. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| Git LFS data | The contents of the files that Git LFS keeps outside the normal objects. |
| submodule | A nested repository that a commit names with an address and a commit identifier. |

## 4. Concepts

### The engine and its command line

A container engine is a program that makes, starts, stops and removes containers on one machine.
Mindhead uses the engine that a host has: Podman or Docker.
Each engine has a command-line program, `podman` or `docker`, with almost the same commands.
Examples are `podman create`, `docker inspect` and `podman exec`.

An engine can also have a network API.
Mindhead does not use it, for these reasons:

- Access to the API of an engine can give full control of the host.
- Podman without root privileges needs no service, thus frequently no API is there.
- The command line is almost the same for the two engines, and for a local and a remote host.

Thus a remote host needs only an SSH server and an engine.
Mindhead puts containers, volumes, networks and images on the host, but no program outside the engine.

Some engine commands need the contents of a file, for example a seccomp profile or a build context.
The engine can read this data from its standard input, thus the controller writes no file on the host.

### The route to a host

There are three routes to an engine:

- **Local**: the controller starts the engine program in a process on its own machine.
- **SSH**: the controller starts the `ssh` program, and `ssh` starts the engine program on the remote host.
- **Podman machine**: on macOS, Podman keeps its containers in a virtual Linux machine.
  The command `podman machine ssh` starts a command in that machine.

The third route is necessary because the Podman program on macOS is only a client of the virtual machine.
That client cannot send a seccomp profile.
In the virtual machine, Podman operates the same way that it does on each Linux host.

### Quote rules for a remote shell

A local process gets a list of words for its arguments.
`ssh` and `podman machine ssh` are different: they send one line of text, and a shell on the other side reads it.
That shell divides the line at spaces and gives a special meaning to characters, for example `$`, `;`, `*` and quotes.

Without quotes, one word can become two words, and a name can become a command.
Thus the controller puts single quotes around each word that contains a character with a possible special meaning.
A single quote in the word becomes `'\''`.
For example, the words `echo` and `it's` become the line `echo 'it'\''s'`.

### SSH without questions

The controller uses the `ssh` program and the SSH configuration of the person.
Thus the keys, the host names and the known hosts of the person apply without a second configuration.
The controller keeps no password for a host.

No person can answer a question of `ssh` when the controller sends a command.
The option `BatchMode=yes` makes `ssh` fail immediately, and not wait for a password or a passphrase.
Some hosts always need an answer, for example a code from a phone.
For these hosts, the person uses the host login in a terminal.
The host login opens the shared connections, and later commands use them without a question.

`ssh` reads its options before the SSH target.
A target that starts with `-` can look like an option, for example one that starts a program on this machine.
The pattern for the target and the word `--` prevent this.

An SSH host key identifies the remote machine.
A new or changed key can show an attack, thus only the person decides to accept a key.

### SSH functions that are off

SSH can carry more than one command.
It can give the remote machine access to the SSH agent, the display and the ports of the person.
The SSH configuration of the person can set these functions to on for all connections.

A remote host does not need them for Mindhead.
With a forwarded SSH agent, an administrator of the host can use the keys of the person.
A forwarded port in the configuration can also conflict with the same port of a different connection.
The option `PermitLocalCommand=no` prevents a command on this machine at each new connection.

### Shared SSH connections

A new SSH connection needs a key exchange and a login, and these can take seconds.
`ssh` can keep one connection open and send many commands through it. Each command is then one session.
The first `ssh` process makes a control socket, which is a local socket file.
Later processes with the same socket path use that connection.
The connection stays open for 600 seconds after the last session.

An SSH server usually permits a maximum of 10 sessions on one connection.
Each link uses one session during the full time that the workspace runs.
Thus the controller divides the sessions between more than one connection, and gives each connection a slot:

| Slot | Use |
| --- | --- |
| 0 | Commands without a session number: a maximum of 7 collected commands and 3 git transfers at the same time |
| 1 | The links with the session numbers 0 to 7 |
| 2 | The links with the session numbers 8 to 15 |
| `1 + floor(n / 8)` | The link with the session number `n` |

A new link gets the lowest session number that is free.
A git transfer is not a collected command, and it can take many minutes.
Thus slot 0 has 3 sessions for git transfers, and long transfers do not delay the short commands.
If 7 collected commands or 3 git transfers run, the next one of that type waits until one of them ends.
A collected command waits for a maximum of 30 seconds. This wait is not a part of its time limit.
The caller thus knows the maximum total time, and the time limit measures only the host.

A person who can open the control socket can send commands to the host without a login.
Thus the directory of the control sockets needs the same protection as a private key.
The controller keeps this directory with the temporary runtime data of the user account, where other accounts can possibly make files.

### How the controller stops a command

A command can take too long, become silent or become unnecessary.
The controller can stop it for these reasons:

- The command reached its time limit.
- The command reached its idle limit. The idle limit is 3 minutes and applies to git transfers. They can take hours but always show progress.
- The caller cancelled the command, for example because a person removed the workspace.

The controller first asks the local process to end, with the signal `SIGTERM`.
If the process does not end, the signal `SIGKILL` ends it immediately.
A process that the command started can continue to run and keep the output open.
Thus the controller does not wait for the end of the output after `SIGKILL`.

The controller stops the process on its own machine.
The command on a remote host possibly continues.
Therefore the controller cannot tell if the engine did the command.
A time limit on the host is not a solution. It needs a program that some hosts do not have, and a broken connection stays a problem.
The controller thus reads the object before the next command, as ENG-17 and ENG-19 of Engine results tell.
Engine results gives the result of such a command and the action that follows.

### The link

The controller and the supervisor exchange data during the full time that a workspace runs.
A port on the host or in the workspace lets other programs connect.
Thus the link uses the command that each engine already has for a process in a container: `exec`.

With the option `-i`, `<engine> exec` connects its standard input and output, the stdio, to the process in the container.
The controller starts `mindhead connect` in the main container in this way.
That program connects to a local socket of the supervisor and copies the bytes in both directions.
The full path of the data is thus:

1. the controller
2. the local process, which is `ssh` for a remote host
3. `<engine> exec -i` on the host
4. `mindhead connect` in the main container
5. the supervisor.

Each link has its own `exec -i` process.
If the link breaks, the supervisor, the terminals and the agent continue to run.

### Start, check and repair of a link

After the process starts, the controller sends the request `hello`.
The response contains the protocol version and the condition of the workspace, for example its terminals and its open ports.
The link is open when the controller accepts this response.

The protocol version is `1`.
A workspace can be older than the controller, because its image does not change when the person updates Mindhead.
If the two programs use different rules, each can read the data of the other incorrectly.
A restart of the workspace gives it the supervisor that agrees with the controller, but it ends the turn of the agent.
Thus a controller also knows the rules of the release before it. It uses the protocol version that the supervisor gives in `hello`.
The workspaces then continue after an upgrade, and the person selects the time of each restart.

`ssh` finds a dead network connection, but it does not find an engine that hangs.
Thus the controller also sends the request `ping` at regular intervals.

When a link ends, the controller waits for a pause and opens the link again.
The pause doubles after each failure: 0.5, 1, 2, 4, 8, 16 and then 30 seconds.
A terminal client stays connected to the controller during the pause.
When the link is open again, the terminal client gets the full screen of the terminal.
If the controller closes the link, for example because the workspace stopped, no more data comes.

### Frames

The link carries a stream of bytes, and the stream has no message limits of its own.
One read can give a part of a message, or the end of one message and the start of the next.
Thus the two ends put all data into frames.

Table 1: The parts of a frame, in sequence

| Part | Size | Contents |
| --- | --- | --- |
| Length | 4 bytes | The number of bytes after this part: the payload size plus 5 |
| Kind | 1 byte | A value from table 2 |
| Channel | 4 bytes | The terminal or the forwarded connection. It is 0 for kind 0. |
| Payload | The other bytes | The data |

The length and the channel are unsigned numbers with the big-endian byte order.
For example, a frame of kind 1 on channel 3 with the payload `ok` has these bytes: `00 00 00 07 01 00 00 00 03 6f 6b`.

Table 2: The kinds of frames

| Kind | Payload | Direction |
| --- | --- | --- |
| 0 | A JSON message from table 3, in UTF-8 | The two directions |
| 1 | The output of a terminal | Supervisor to controller |
| 2 | The input for a terminal | Controller to supervisor |
| 3 | The data of a forwarded connection | The two directions |
| 4 | The end of a forwarded connection. An empty payload ends one direction. A payload of 1 byte shows that the connection broke. | The two directions |
| 5 | A confirmation: the number of bytes that the receiver wrote to its socket, in 4 big-endian bytes | The two directions |

A workspace is not trusted, because an agent can run each program in it.
A false length can make the controller keep data without a limit.
Thus a frame has a maximum length, and a false length ends the link.

### Requests, responses and events

The JSON messages have three types.
The field `t` gives the type.

Table 3: The JSON messages

| Type | Fields | Example |
| --- | --- | --- |
| Request | `id`: a number that the sender selects. `m`: the method. `p`: the parameters. | `{"t":"req","id":7,"m":"ping","p":{}}` |
| Response, success | `id`: the number of the request. `ok`: `true`. `r`: the answer. | `{"t":"res","id":7,"ok":true,"r":"pong"}` |
| Response, error | `id`: the number of the request. `ok`: `false`. `e`: the error text. | `{"t":"res","id":7,"ok":false,"e":"bad port"}` |
| Event | `e`: the name. `d`: the data. | `{"t":"evt","e":"terminals","d":[]}` |

The two ends can send requests and events.
Each end numbers its own requests, and responses can come in a different sequence from the requests.
Examples of controller requests are `hello`, `ping`, `term.attach` and `tcp.open`.
The supervisor has two types of request: `device.open`, and requests that start with `agent.`.
A request that starts with `agent.` carries a `mindhead` command of the agent.

An error response and an unanswered request are different.
An error response shows that the other end refused the request or that the work failed.
For an unanswered request, the other end possibly did the work, or can do it later.
Thus it is not safe to send such a request again without a check.

The usual time limit of a request is 60 seconds, and a caller can set a different value.
The value 0 means that the request has no time limit.
Link messages gives the time limit of each request.

### Forwarded connections

A forwarded connection lets a program on the machine of the person use a server in a workspace.
Each end of the link has a TCP socket.
The data that one end reads from its socket becomes frames, and the other end writes that data to its own socket.

The controller opens a connection with the request `tcp.open`, which gives the channel and the port.
The supervisor opens a connection with `device.open`, for a serial device on the machine of the person.
The two ends select channels independently.
The controller numbers its channels from 1, and the supervisor numbers its channels from `0x80000000`.
Thus the two ends do not use the same number for two connections.

A TCP connection has two directions, and each direction can end alone.
A client can send its last byte and then wait for the answer.
A connection can also break. The program at the other end then needs an error.
If not, a part of a download looks like the full file.

All connections and terminals of a workspace use one link.
Without a limit, a large download that nobody reads fills the memory and delays the terminals.
Thus each end sends only a limited quantity of data before it gets a confirmation.
The busy connections divide 1 MiB between them, and each connection can always use 32 KiB.
With more than 32 busy connections, the total is thus more than 1 MiB.

The two ends tell each other if they confirm data.
Each end does this in the list of functions that it gives in `hello`, as LNK-37 of Link messages tells.
An end whose list does not have this function does not confirm data.

## 5. Requirements

### Commands to a host

- **TRN-1** The controller must use the command-line program of the engine, not the network API of the engine.
- **TRN-2** The controller must not install its own programs or services directly on a remote host.
- **TRN-3** If a host has SSH settings, the controller must run engine commands there through `ssh`.
- **TRN-4** If a host has no SSH settings, the controller must run engine commands directly on this machine.
- **TRN-5** For local Podman on macOS, the controller must run the `podman` program through `podman machine ssh`.
- **TRN-6** The controller must send each seccomp profile and the build context to the engine through standard input.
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
- **TRN-54** The controller must keep the control sockets in a directory that only its own user account can open.
- **TRN-55** If that directory is a symbolic link or has a different owner, the controller must not start `ssh`.
- **TRN-17** For a command without a session number, the controller must use slot 0.
- **TRN-18** For session number `n`, the controller must use slot `1 + floor(n / 8)`.
- **TRN-19** The controller must run a maximum of 7 collected commands at the same time on slot 0 of a host.
- **TRN-62** The controller must run a maximum of 3 git transfers at the same time on slot 0 of a host.
- **TRN-63** The controller must end the wait of a git transfer after 30 minutes.
- **TRN-51** The controller must end the wait of a collected command at the wait limit of 30 seconds.
- **TRN-52** If the caller cancels a collected command or a git transfer that waits, the controller must end the wait.
- **TRN-53** If a wait ends because of TRN-51, TRN-52 or TRN-63, the controller must not send the command.
- **TRN-20** The host login must open the same control sockets as later commands, without `BatchMode=yes`.

### Limits of a command

- **TRN-50** If a command reaches its time limit, the controller must stop the command.
- **TRN-22** If a git transfer gives no output for the idle limit of 3 minutes, the controller must stop the command.
- **TRN-23** If the caller cancels a command, the controller must stop the command.
- **TRN-24** If a stopped process does not end in 1.5 seconds, the controller must kill it with `SIGKILL`.
- **TRN-25** After `SIGKILL`, the controller must not wait for the output of the command.
- **TRN-61** The controller must give each collected command one of the three results in ENG-1 of Engine results.

The caller can set a value other than 1.5 seconds for one command.
ENG-3 and ENG-32 of Engine results give the result of a command that the controller stopped.
TRN-61 also applies to a command that does not call the engine, for example a command that reads the free memory.

### The link

- **TRN-27** The controller must open the link through the stdio of `<engine> exec -i`.
- **TRN-28** The link must not need a TCP port that listens on the host or in the workspace.
- **TRN-29** If the supervisor does not answer in 15 seconds, `mindhead connect` must end with an error.
- **TRN-30** The controller must refuse a supervisor that has neither its own protocol version nor that of the release before it.
- **TRN-64** With a supervisor of the earlier protocol version, the controller must obey the rules of that version on the link.
- **TRN-65** After a refusal under TRN-30, each client must tell the person to start the workspace again.
- **TRN-31** If `hello` gets no response in 30 seconds, the controller must end the link process.
- **TRN-32** The controller must send `ping` every 30 seconds on an open link.
- **TRN-33** If `ping` gets no response in 20 seconds, the controller must end the link process.
- **TRN-34** After a link ends, the controller must try again unless it closed the link itself.
- **TRN-35** After each failed try, the controller must double the pause, from 500 milliseconds to a maximum of 30 seconds.
- **TRN-56** After a successful `hello`, the controller must start with a pause of 500 milliseconds again.
- **TRN-57** When the controller closes a link, also during a pause, it must tell each terminal client that the link closed.
- **TRN-36** The controller must refuse a supervisor request other than `device.open` or `agent.*`.

### Frames and requests

- **TRN-58** A sender must write each frame in the format of table 1, with a kind from table 2.
- **TRN-59** A sender must write each JSON message with the fields of table 3.
- **TRN-37** A receiver must rebuild the same frames from a byte stream with cuts at any position.
- **TRN-38** A sender must refuse a frame with a length of more than 32 MiB before it writes it.
- **TRN-39** If a frame length is less than 5 or more than 32 MiB, the receiver must drop the link.
- **TRN-60** If the payload of a frame of kind 0 is not correct JSON, the receiver must drop the link.
- **TRN-40** If a request reaches its time limit, the sender must tell its caller that the request is unanswered.
- **TRN-41** When a link closes, each end must tell its callers that all open requests are unanswered.
- **TRN-42** If the receiver cannot do a request, the receiver must send an error response with the error text.

### Forwarded connections

- **TRN-43** The controller must refuse a `device.open` channel that is below `0x80000000` or in use.
- **TRN-44** If one direction of a forwarded connection ends, each end must keep the other direction open.
- **TRN-45** If a forwarded connection breaks at one end, the other end must reset its socket.
- **TRN-46** An end must not send data that increases the unconfirmed data of a connection above its share.
- **TRN-47** If nobody reads one connection, each end must continue to carry the data of the other connections.
- **TRN-48** If more than 4 MiB wait for a socket write, the receiver must break the connection.
- **TRN-49** With a supervisor that does not confirm data, the controller must still forward connections.

TRN-46 and TRN-48 apply only if the other end confirms data.

The numbers TRN-21 and TRN-26 are out of use. ENG-1 to ENG-6 of Engine results give the results of a command.

## 6. Verification

Some procedures use a test `ssh`: a program that takes the place of `ssh`, records its arguments and gives a set answer.
Some procedures use a test supervisor or a test controller.
Such a program obeys tables 1 to 3 and gives a set answer to each request.

| Requirement | Procedure |
| --- | --- |
| TRN-1 | Block all network ports and API sockets of the engine for the controller. Do a start and a removal of a workspace. Make sure that the two operations succeed. |
| TRN-2 | Make a list of the files, processes and services of a remote host outside the engine. Add the host, then start and remove a workspace. Make sure that a second list shows no program or service of Mindhead. |
| TRN-3, TRN-4 | Send an engine command to a host with SSH settings and to the local host. Make sure that only the first command starts the test `ssh`. |
| TRN-5 | On macOS with Podman, start a workspace. Make sure that each engine command starts with `podman machine ssh`. |
| TRN-6 | Start a workspace on a remote host, with an image that is not there. Make sure that the engine gets the seccomp profile and the build context. Make sure that the host has no copy of them outside the engine. |
| TRN-7 | Send `printf` with these words to a remote shell: an empty word, `two words`, `it's`, `$(id)`, `a;b`, `*`, `\` and a word with a line break. Make sure that the output has the same words. |
| TRN-8 | Add hosts with the targets `-oProxyCommand=x`, `a b`, `x;y`, `$(id)` and an empty text. Make sure that the controller refuses each target and starts no `ssh`. |
| TRN-9 to TRN-13, TRN-15 | Send a command to a remote host. Make sure that the arguments of the test `ssh` contain each option, and that `--` comes immediately before the target. |
| TRN-14 | Do the procedure for TRN-9. Make sure that no argument sets a host key option. Then connect to a host with an unknown key, with the default SSH configuration. Make sure that the controller does not accept the key. |
| TRN-16 | Send commands to hosts that are different only in the target, the port or the identity file. Make sure that each command has a different `ControlPath`. |
| TRN-17, TRN-18 | Open links with the session numbers 0, 7 and 8, and send a command without a session number. Make sure that links 0 and 7 have the same `ControlPath`, and that link 8 and the command have two other values. |
| TRN-19 | Set the test `ssh` to give no answer. Send 8 collected commands to one host, and examine the host again between them. Make sure that only 7 processes start. |
| TRN-20 | Record the `ControlPath` values of later commands and links. Do the host login. Make sure that it uses the same values and does not set `BatchMode=yes`. |
| TRN-22 | Run a git transfer that gives output each 2 minutes, for 10 minutes. Make sure that it continues. Stop its output. Make sure that the controller stops the command after 3 minutes and that the result is not known. |
| TRN-23 | Cancel a command that runs. Make sure that its local process ends. |
| TRN-24, TRN-25 | Run a command that ignores `SIGTERM` and starts a second process that keeps the output open. Let the command reach its time limit. Make sure that the first process ends after 1.5 seconds and that the caller then gets a result immediately. |
| TRN-27, TRN-28 | Open a link. Make sure that the process list of the host shows `exec -i`. Make sure that the host and the workspace have no new TCP port that listens. |
| TRN-29 | Run `mindhead connect` in a container without a supervisor. Make sure that it ends after 15 seconds, with an error text and an exit code that is not 0. |
| TRN-30, TRN-64, TRN-65 | Use a controller with the protocol version 3 whose earlier release had the version 2. Set the test supervisor to the versions 3, 2, 1 and 4, one at a time. Make sure that a request succeeds with 3 and 2. Make sure that no link opens with 1 and 4, and that the client tells the person to start the workspace again. |
| TRN-31 | Set the test supervisor to give no response to `hello`. Make sure that the link process ends after 30 seconds. |
| TRN-32, TRN-33 | Open a link. Make sure that the test supervisor gets `ping` each 30 seconds. Then give no response. Make sure that the link process ends 20 seconds after the last `ping`. |
| TRN-34, TRN-35 | Set the link process to end immediately, 8 times. Make sure that the pauses are 0.5, 1, 2, 4, 8, 16, 30 and 30 seconds. Then close the link from the controller, and make sure that no new process starts. |
| TRN-36 | Send the request `workspace.remove` from the test supervisor. Make sure that the response is an error and that nothing changes. |
| TRN-37 | Send a sequence of frames one byte at a time, and then with cuts at random positions. Make sure that the receiver gets the same frames each time. |
| TRN-38 | Send a request with parameters of more than 32 MiB. Make sure that the caller gets an error. Make sure that no byte goes to the link and that the link stays open. |
| TRN-39 | Send a frame with the length 4, and on a new link a frame with a length of 32 MiB plus 1 byte. Make sure that the receiver drops each link. |
| TRN-40, TRN-42 | Send a request that gets no response and a request that fails. Make sure that the first caller gets the information that the request is unanswered. Make sure that the second caller gets the error text of the other end. |
| TRN-41 | Send a request, then close the link before the response. Do this from each end. Make sure that the caller immediately gets the information that the request is unanswered. |
| TRN-43 | Send `device.open` with the channel 5, and two times with the channel `0x80000000`. Make sure that the first and the last request get an error. |
| TRN-44 | Connect through a forwarded connection to a server that answers only after the client ends its direction. Make sure that the client gets the full answer. |
| TRN-45 | Reset the socket of the server in the workspace after a part of the answer. Make sure that the client gets that part and then a connection reset. |
| TRN-46 | Open 12 connections that send without a limit, and confirm the data at a steady rate. Make sure that the total of the unconfirmed data becomes 1 MiB or less and stays there. |
| TRN-47 | Start a large download and do not read it. Make sure that a second connection on the same link gets its answer. |
| TRN-48 | Send more than 4 MiB on a connection whose socket accepts no data, and ignore the confirmations. Make sure that the receiver breaks the connection. |
| TRN-49 | Remove the function for confirmations from the `hello` response of the test supervisor. Make sure that a request and an answer go through a forwarded connection. |
| TRN-50 | Run a command that takes longer than its time limit. Make sure that its local process ends. |
| TRN-51, TRN-53 | Do the procedure for TRN-19. Make sure that command 8 gives a result after 30 seconds, and that no process starts for it later. |
| TRN-52, TRN-53 | Do the procedure for TRN-19. Cancel command 8. Make sure that the caller gets a result immediately, and that no process starts for the command later. |
| TRN-54 | Open a shared connection. Use a different user account. Make sure that it cannot list the directory of the control sockets or connect to a socket in it. |
| TRN-55 | Before the controller starts, make the directory with a different user account. Do this again with a symbolic link in the place of the directory. Make sure that each command gives an error and that no `ssh` process starts. |
| TRN-56 | Do the procedure for TRN-34. Let one `hello` succeed, then end the link. Make sure that the next pause is 0.5 seconds. |
| TRN-57 | Open a terminal of a workspace. Close the link when it is open, and again during a pause. Make sure that the terminal client gets the message each time. |
| TRN-58, TRN-59 | Record the bytes of a link with a request, a response, an event, terminal data and a forwarded connection. Make sure that each byte agrees with tables 1 to 3. |
| TRN-60 | Send a frame of kind 0 with the payload `{`. Make sure that the receiver drops the link. |
| TRN-61 | Do the procedures for ENG-3 to ENG-6 of Engine results with a command that does not call the engine. Make sure that each result is not known. |
| TRN-62 | Start 4 git transfers to one host that do not end. Send a collected command. Make sure that only 3 git transfers start and that the collected command gets its answer. |
| TRN-53, TRN-63 | Do the procedure for TRN-62 with a test clock. Make sure that transfer 4 gives a result after 30 minutes, and that no process starts for it later. |
