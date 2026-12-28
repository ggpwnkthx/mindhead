# Ports

Domain: Workspaces
Identifier: PRT

## 1. Purpose

An agent starts programs that listen on a port, for example a web server or a database.
A person wants to use such a program with a browser or with a tool on the machine of the person.
This specification tells how a port of a workspace becomes available there, and nowhere else.

## 2. Scope

This specification includes:

- the search for the ports that listen in a workspace
- the permission to open a forward
- the selection of the local port, and conflicts
- the addresses on which a forward listens
- the end of a forward
- the limits for connections and data.

These subjects are in other specifications:

- the frames, the confirmations and the break of a forwarded connection: TRN-43 to TRN-49 of Transport
- the preview of a web page and its own local port: PRV-1 to PRV-11 of Preview
- the project port list and its check: PRJ-9 of Projects
- the ports of nested containers in the network of the workspace: NST-2 of Nested engine
- the ports that lead to a serial device: DEV-19 to DEV-22 of Devices
- the connections from a workspace to other machines: Network access.

UDP ports are not a part of the product. No specification includes them.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| forward | The local port that leads to a port of a workspace. |
| local port | The port of a forward on the machine of the person. |
| forwarded connection | One TCP connection that goes through the link. |
| preview | The part of the window that shows a port of a workspace. |
| project port list | The project setting with the workspace ports that open without a command. |
| nested container | A container that the nested engine creates. |
| nested engine | The rootless Podman service of one workspace. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| workspace port | A port on which a program in a workspace listens. |
| device port | The port on the loopback address of a workspace that leads to a serial device. |
| link | The data connection between the controller and one supervisor. |
| loopback address | The address of the local network interface in a network namespace. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| terminal | The text interface that gives input to a program and shows its output. |
| busy connection | A forwarded connection with more than 16 KiB of unconfirmed data. |
| unconfirmed data | The data of a forwarded connection that one end sent and the other end did not confirm. |
| connection limit | The maximum number of open forwarded connections of one workspace. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| control character | A character that can change how a terminal or display shows text. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| device permission | The decision of a person that a workspace or a project can use a serial device. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| record | One item in the store, with a kind and an identifier. |
| workspace server | A program in a workspace that answers HTTP requests on a port. |

## 4. Concepts

### 4.1 Workspace ports

A program that waits for connections listens on a port. A port has a number from 1 to 65535.
Each workspace has its own network, thus two workspaces can use the same number at the same time.
The nested engine shares this network. A port that a nested container publishes is thus also a workspace port.

The kernel gives a list of the ports that listen, in `/proc/net/tcp` and `/proc/net/tcp6`.
The supervisor reads these files at short intervals.
From the process that owns the port, it also gets the name of the program, for example `vite` or `postgres`.
The name comes from the workspace. It helps the person but is not a fact.

Some ports belong to Mindhead or to the engine and not to the work of the agent:

- port 2375 of the nested engine
- the device ports
- the name server of Docker at the address `127.0.0.11`.

### 4.2 The route of a connection

A forward is a listener on the machine of the person.
When a program connects to it, the controller opens a forwarded connection on the link of the workspace.
The supervisor then connects to the program in the workspace. The path is the same for a local and a remote host.

The host opens no port. Thus nobody in the network of the host can reach the program.
A program in the workspace can listen only on the loopback address there, and the forward still reaches it.

### 4.3 The loopback address on the machine of the person

A listener on the loopback address accepts only connections from the same machine.
IPv4 has the address `127.0.0.1` and IPv6 has the address `::1`. The name `localhost` can lead to the two.
A browser tries one of them first.
If Mindhead has only one address and a different program has the other one, the browser can reach the incorrect program.
Thus a local port is free only if the two addresses are free.

On macOS, a program can listen on `127.0.0.1:3000` although a different program listens on all addresses at port 3000.
The system gives no error, and the first program then gets the connections of the second one.
A test connection shows if a program answers there.

Each account and each program on the machine of the person can use a forward.
The program behind it is the work of an agent, and it is not trusted.

The person can use the window from a different machine, for example a phone.
A forward is not available there, because it listens only on the machine of the controller.

### 4.4 The permission to open a forward

Programs on the machine of the person expect their own services at known ports.
Assume that a tool of the person sends data to a database at `localhost:5432`.
If an agent can open a forward on this port, it can get the data and the password.
Thus only a person opens a forward. There are two methods:

- for one port, in the window or with `mindhead forward <workspace> [<port>[:<local port>]]`
- for all workspaces of a project, with the project port list.

With the project port list, a forward opens when a program listens on one of these ports.
The command `mindhead ports [<workspace>]` shows the workspace ports and their forwards.

### 4.5 The selection of the local port

The best local port is the same number as in the workspace, because links that a program prints then operate.
Two workspaces frequently use the same number, and only one can have it.
A number with a clear relation is easier to remember than a random one.

Table 1: The sequence of the selection

| Step | Local port |
| --- | --- |
| 1 | The local port that this workspace port had before |
| 2 | The same number as the workspace port |
| 3 | The number plus 10000, 20000, 30000, 40000 and 50000, if the result is not more than 65535 |
| 4 | A free number that the operating system gives |

Some programs accept only one address, for example the return address of a sign-in.
The person then requests an exact local port: `mindhead forward shop 3000:3000`.
If the forward of a different workspace has this number, the two forwards change.

A person can keep the address of a forward, for example in a bookmark or in a configuration.
Thus the store keeps the local port, and the same number comes back after a restart.
A different program can have the number at that time.
A silent change of the number leads the person to this other program, and the person does not know why.

### 4.6 The end of a forward

A forward can close for two types of reason.
A person can close it. It then stays closed, also if the project port list contains the port.
Or the workspace is not there: it stopped, or the person archived it. The forward then comes back with the workspace.

If only the link is down, the program in the workspace continues, and the link usually comes back in seconds.
The listener stays open during this time, and a new connection waits for a short time.
The open connections end, because their data cannot continue on a new link.

### 4.7 The quantity of data

All terminals and all forwarded connections of a workspace use one link.
Data that one end sent and the other end did not confirm is in the memory of a program or of the network.
TRN-46 of Transport limits this data for each connection.
Its share is 1 MiB divided by the number of busy connections, but at least 32 KiB.

This rule gives no fixed limit of 1 MiB for the workspace:

- With more than 32 busy connections, each one still has 32 KiB. Thus 64 busy connections have 2 MiB.
- The share becomes smaller when a new connection becomes busy, but the data that is already on its way stays.
  Assume that nobody reads. The first connection sends 1 MiB, the second one 512 KiB, the third one 341 KiB.
  With 32 such connections, the total is approximately 4.1 MiB.

For `n` open connections, the unconfirmed data in one direction is thus always less than 4 MiB plus `n` times 32 KiB.
This is a limit only if `n` has a limit. A program that opens connections without an end otherwise uses all the memory.
Thus a workspace has a connection limit.

Table 2: The limit of the unconfirmed data in one direction

| Open connections | Limit |
| --- | --- |
| 1 | 1 MiB, the share of one connection |
| 32 | 5 MiB |
| 64 | 6 MiB |
| 256 | 12 MiB |

## 5. Requirements

### Search for ports

- **PRT-1** The supervisor must find each TCP port that listens in the network of the workspace in less than 3 seconds.
- **PRT-2** For each workspace port, the supervisor must report the number, the program name and the type of its address.
- **PRT-3** The supervisor must not report the ports of Mindhead and of the engine in section 4.1.
- **PRT-4** If the supervisor cannot read the list of ports, it must report that the list is not known.
- **PRT-5** If the supervisor cannot find the program name, it must report the port without a name.
- **PRT-6** The client must show the program name as text of the workspace, without control characters.

### Permission

- **PRT-7** The controller must open a forward only for a command of a person or for the project port list.
- **PRT-8** The controller must refuse a request to open a forward that comes from an agent.
- **PRT-9** When a program listens on a port of the project port list, the controller must open the forward.
- **PRT-10** If a person opens a forward for a workspace that does not run, the controller must give an error.

### Addresses

- **PRT-11** A forward must listen only on `127.0.0.1` and `::1` of the machine of the controller.
- **PRT-12** If the server has a different listen address, a forward must still listen only on the addresses of PRT-11.
- **PRT-13** If the machine has no IPv6, a forward must listen only on `127.0.0.1`.
- **PRT-14** The controller must not open a port on a host for a forward.
- **PRT-15** For a forwarded connection, the supervisor must try `127.0.0.1` and then `::1` in the workspace.
- **PRT-16** If no program answers in the workspace, the controller must break the connection and show the cause.

### The local port

- **PRT-17** If a person requests no local port, the controller must use the first free number of table 1.
- **PRT-18** The controller must use a local port only if the number is free on the two loopback addresses.
- **PRT-19** On macOS, the controller must not use a local port on which a different program answers.
- **PRT-20** If a different program has the requested local port, the controller must give an error and keep the old forward.
- **PRT-21** If a different forward has the requested local port, the controller must give that forward a new number from table 1.
- **PRT-22** After PRT-21, the client must show the workspace and the new address of the moved forward.
- **PRT-23** If the machine refuses a local port below 1024, the error must tell that an administrator permission is necessary.
- **PRT-24** The client must show the address of each open forward.

### Restart and end

- **PRT-25** The controller must store the workspace port and the local port of each forward.
- **PRT-26** After a restart of the workspace or the controller, the controller must open each stored forward again.
- **PRT-27** If the stored local port is not free, the controller must use a different one and tell the person.
- **PRT-28** If one forward cannot open, the controller must continue with the other forwards and show the cause.
- **PRT-29** After a person closes a forward, the controller must open it again only on a command of a person.
- **PRT-30** When a workspace stops or a person archives it, the controller must close its forwards.
- **PRT-31** When a workspace is `unreachable`, the controller must keep the listeners of its forwards open.
- **PRT-32** If the link is down, a new connection must wait for a maximum of 10 seconds and then break.
- **PRT-33** When the link closes or a forward closes, the controller must break the open connections of the forward.
- **PRT-34** When the controller removes a workspace, it must delete the stored forwards of that workspace.

### Limits

- **PRT-35** The controller must refuse a new forwarded connection of a workspace above the connection limit.
- **PRT-36** At the connection limit, the controller must keep the open connections and the terminals in operation.
- **PRT-37** When the controller refuses a connection because of the limit, it must tell the person one time.
- **PRT-38** For `n` open connections, the unconfirmed data in one direction must stay below 4 MiB plus `n` times 32 KiB.

TRN-46 and TRN-48 of Transport give the limits for one connection.
TRN-47 of Transport tells that a connection without a reader does not stop the others.

## 6. Verification

The procedures use a workspace on the local host and one on a remote host, each with small test servers.

| Requirement | Procedure |
| --- | --- |
| PRT-1 | Start a server on port 3000 on `127.0.0.1`, one on `::1` and one in a nested container. Make sure that the client shows each port in less than 3 seconds. |
| PRT-2 | Start servers with Node, Python and a database. Make sure that the number, the name and the type of the address are correct. |
| PRT-3 | Start a workspace with a nested engine and a device permission. Make sure that the list does not contain port 2375 and the device port. |
| PRT-4 | Make `/proc/net/tcp` unreadable for a test supervisor. Make sure that the client shows not known and no empty list. |
| PRT-5, PRT-6 | Start a server with a name that contains a control character, and one whose process data is unreadable. Make sure that the client shows the two ports. Make sure that it shows no control character. |
| PRT-7, PRT-8 | Start a server on port 5432. Send the request for a forward from the agent. Make sure that no process on the machine of the person listens on 5432 for the workspace. |
| PRT-9 | Put 3000 in the project port list. Start a server on 3000. Make sure that the forward opens without a command. |
| PRT-10 | Stop a workspace. Open a forward for it. Make sure that the client shows an error. |
| PRT-11, PRT-12 | Start Mindhead with `--listen 0.0.0.0` and open a forward. Connect from a second machine. Make sure that the connection fails. Make sure that `127.0.0.1` and `::1` operate. |
| PRT-13 | Use a machine without IPv6. Open a forward. Make sure that `127.0.0.1` operates and that no error comes. |
| PRT-14 | Make a list of the ports of the remote host. Open a forward. Make sure that the list stays the same. |
| PRT-15 | Start a server only on `::1` in the workspace. Open a forward. Make sure that a request gets its answer. |
| PRT-16 | Open a forward, then stop the server in the workspace. Connect. Make sure that the connection breaks and that the client shows the cause. |
| PRT-17 | Open port 3000 of three workspaces. Make sure that the local ports are 3000, 13000 and 23000. |
| PRT-18 | Start a program of the person on `::1` at port 3000. Open port 3000 of a workspace. Make sure that the local port is 13000. |
| PRT-19 | On macOS, start a program on all addresses at port 3000. Open port 3000 of a workspace. Make sure that the local port is 13000. |
| PRT-20 | Open a forward. Start a program of the person on port 8080. Request 8080 for the forward. Make sure that the client shows an error and that the old address operates. |
| PRT-21, PRT-22 | Open port 3000 of two workspaces. Request 3000 for the second one. Make sure that it gets 3000, and that the client shows the new address of the first one. |
| PRT-23 | Request the local port 80 without the permission. Make sure that the error names the permission. |
| PRT-24 | Open three forwards. Make sure that the window and `mindhead ports` show the three addresses. |
| PRT-25, PRT-26 | Open a forward. Restart the workspace, then the controller. Make sure that the address is the same each time. |
| PRT-27 | Open a forward and stop the controller. Start a different program on its local port. Start the controller. Make sure that the client shows the old and the new number. |
| PRT-28 | Store three forwards. Make the first one fail at the start of the controller. Make sure that the other two open and that the client shows the cause of the first. |
| PRT-29 | Close a forward of the project port list. Start the server in the workspace again. Make sure that no forward opens. |
| PRT-30 | Open forwards for two workspaces. Stop one and archive the other. Make sure that no process listens on the local ports. |
| PRT-31, PRT-32 | Interrupt the link for 5 seconds. Connect during this time. Make sure that the answer comes. Interrupt it for a longer time. Make sure that the connection breaks after 10 seconds. |
| PRT-33 | Start a download. Close the forward. Make sure that the program gets a connection reset and not a normal end. |
| PRT-34 | Remove a workspace with a forward. Make sure that the store has no record of the forward. |
| PRT-35 to PRT-37 | Open connections up to the limit, and then 10 more. Make sure that the 10 connections break and that one message comes. Make sure that a terminal and an open connection still answer. |
| PRT-38 | Open 32 downloads one after the other, and do not read them. Do the same with 256. Make sure that the unconfirmed data is less than 5 MiB and 12 MiB. |

## 7. Open items

1. **The connection limit, for PRT-35.**
   - Option A: 128 connections for each workspace, with a maximum of 8 MiB in one direction.
   - Option B: 256 connections, with a maximum of 12 MiB.
   - Option C: 1024 connections, with a maximum of 36 MiB.
   - Recommendation: option B. A browser opens some hundred connections only with many tabs, and the memory stays small.
2. **A true limit for all connections together, for PRT-38.**
   - Option A: the rule of Transport stays, and the total can be above 1 MiB.
   - Option B: a connection sends only if the total of the workspace is below 1 MiB.
   - Recommendation: option A. With option B, connections that nobody reads can stop all the others.
3. **The move of a different forward, for PRT-21.**
   - Option A: the controller moves it immediately, and the client tells the person.
   - Option B: the client asks the person first.
   - Recommendation: option A. The person requested the number, and the message shows the effect.
4. **Forwards for a person on a different machine.**
   With the window on a different machine, a forward is not reachable from there.
   - Option A: this stays a limit of the product, and the client tells it.
   - Option B: the server passes the data of a preview to the window.
   - Recommendation: option A. Option B needs a sign-in for each request to a workspace server.
