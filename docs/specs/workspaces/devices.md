# Devices

Domain: Workspaces
Identifier: DEV

## 1. Purpose

An agent that writes a program for a microcontroller must load it on a real board and read the output.
The board is at the machine of the person, and the agent is in a container, possibly on a remote host.
This specification tells how an agent uses such a board, and how the person keeps control of it.

## 2. Scope

This specification includes:

- the search for serial devices on the machine of the person
- the identity of a device
- the device permission for a workspace or a project
- the network protocol through which a program uses the device
- the rule of one user at a time
- the behavior when the device or the link goes away
- the end of a device permission.

These subjects are in other specifications:

- the request that opens a connection from the workspace, and its data limits: TRN-36 and TRN-43 to TRN-49 of Transport
- the rule that no main container gets a device of the host: ISO-8 and ISO-34 of Containers
- the workspace ports that a person opens: PRT-7 to PRT-9 of Ports
- the removal of a project: Projects.

These subjects are not a part of the product, and no specification includes them:

- debug probes, for example JTAG adapters
- USB devices that are not serial devices
- devices at a remote host. A person with a board at a different machine can run Mindhead there.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| serial device | A device that sends and receives a sequence of bytes on a serial line, for example a board with a microcontroller. |
| device permission | The decision of a person that a workspace or a project can use a serial device. |
| link | The data connection between the controller and one supervisor. |
| workspace port | A port on which a program in a workspace listens. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| control line | One of the two lines `DTR` and `RTS` of a serial line. Many boards use them for a reset. |
| board with its own USB | A serial device whose own program controls its USB connection. |
| forwarded connection | One TCP connection that goes through the link. |
| device port | The port on the loopback address of a workspace that leads to a serial device. |
| additional identity | A second identity that a serial device shows when a different program runs on it. |
| device session | One connection of a program in a workspace to a serial device. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| control character | A character that can change how a terminal or display shows text. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| failure | The result when the answer shows that the operation did not occur. |
| record | One item in the store, with a kind and an identifier. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |

## 4. Concepts

### 4.1 Serial devices

Many boards with a microcontroller use a serial line: one wire for each direction, and some control lines.
On the computer, the line appears through USB as a file: `/dev/ttyUSB0` or `/dev/ttyACM0` on Linux, `/dev/cu.*` on macOS.
A program opens the file, sets the speed, and reads and writes bytes.

The usual speed is 115200 baud, with 8 data bits, no parity bit and 1 stop bit.

There are two types of board:

- **A board with a USB converter.** A separate chip changes USB into a serial line. The program on the board cannot change this chip.
- **A board with its own USB.** The microcontroller is the USB device itself. The program on the board decides what the computer sees.
  It can show itself as a keyboard or as a network card, and it can then type commands on the machine of the person.

### 4.2 Why a container gets no device

An engine can give a device of its host to a container. This method has three problems:

- The board is at the machine of the person. A container on a remote host cannot get it.
- A board with its own USB disappears at each restart and comes back as a new device. A container that runs does not get the new one.
- A device in the container makes the isolation of the workspace weaker.

Thus the controller opens the device on the machine of the person.
The data goes through the link of the workspace, on a forwarded connection that the supervisor starts.
The container does not change, and each host operates in the same way.

### 4.3 The protocol in the workspace

In the workspace, the device is a TCP port on `127.0.0.1` with the protocol of RFC 2217.
This protocol is Telnet with additional commands for a serial line.
The commands set the speed, the format and the control lines, and they report the state of the lines.

Many tools use the library `pyserial` and accept such an address in the place of a file name. An example is:

```sh
esptool --port rfc2217://localhost:2217 write-flash 0x0 merged.bin
```

A tool that accepts only a path in `/dev` cannot use the device.
The first device port is 2217, because many programs and examples use this number.

### 4.4 Control lines and the reset of a board

On most boards, the control lines `DTR` and `RTS` go to a small circuit that resets the microcontroller.
`RTS` alone holds it in reset. `DTR` alone starts the loader, the small program that accepts a new program.
The two lines together have no effect.

A tool that wants to start the loader changes the two lines at the same moment.
Through a network, the two changes come as two messages with a delay between them.
In this delay, the lines have a third state, and the board starts its normal program in the place of the loader.
Thus the controller waits a short time for the second change and then sets the two lines together.

The USB port in some chips of Espressif has no such circuit and needs a different sequence.
A tool cannot see this through a network, thus the controller does this sequence for it.

### 4.5 The identity of a device

The path of a device is not an identity. `/dev/ttyUSB0` is the name of the first device that a person connects.
Tomorrow, a different board can have this name.

Table 1: The identity of a device

| Data that the system gives | Identity |
| --- | --- |
| USB data with a serial number | The maker number, the product number, the serial number and the USB interface |
| USB data without a serial number | The maker number, the product number, the USB socket and the USB interface |
| No USB data | Only the path |

The second type is weaker. Two boards of the same type in the same socket look the same.
The permission then applies to each device of this type in this socket. Many cheap converters have no serial number, and the risk is small.
The third type gives no protection when the device goes away and a device with the same path comes back.

A board with its own USB can have an additional identity.
Its own program shows one identity, and its loader shows a different one.
After a reset, a device with a different identity appears in the same USB socket. It is the same board.
But a person can also remove the board and connect a different one in this socket.
An additional identity stays after the device session, because a board can stay in its loader. The next session must find it.

### 4.6 The device permission

A board on the desk of the person is a way out of the container:

- An agent can load each program on it. A board with its own USB can then attack the machine of the person.
- A board with a radio is a computer in the network of the person. It can contain the password of that network.
- Some changes have no way back, for example fuse bits and the encryption of the memory.

Thus only a person gives a device permission, for one workspace or for all workspaces of a project:

```sh
mindhead devices
mindhead device share <device> <workspace>
mindhead device share <device> --project <project>
mindhead device share <device> <workspace> --off
```

A workspace on a remote host sends its data through that host.
An administrator of the host can then use the device during a device session.

### 4.7 One user at a time

A serial line has no addresses. If two programs read it, each one gets a part of the data.
Thus a device has one device session at a time, although more than one workspace can have the device permission.

A program can hold a device for hours, and a different agent then waits.
A person can end only the device session. The device permission stays, and the program gets an error.
Many programs connect again immediately. Thus the same workspace must wait 30 seconds, and the other agent gets its turn.

Table 2: The states of a device for an agent, in the answer of `mindhead devices`

| State | Description |
| --- | --- |
| Free | A program can connect. |
| In use by this workspace | A program in this workspace has the device session. |
| In use by a different workspace | The answer gives the name of that workspace. |
| Not connected | The device is not at the machine of the person. |
| Failed | The device is there, but the last try to open it failed. The answer gives the cause. |
| Not known | The controller cannot read the list of devices, or the link is down. |

### 4.8 When something goes away

**The device.** A board with its own USB disappears for one or two seconds at each reset.
If the connection breaks each time, no tool can load a program.
Thus the device session stays for 20 seconds. This is sufficient for a person who must push a button on the board.
If the board comes back, the controller opens it with the same speed and the same control lines.
The program in the workspace sees only a pause.

**The link.** If the link closes, the forwarded connection breaks, and the program gets an error.
The controller ends the device session. The device is then free for others.
When the link is open again, the program must connect again.

**The program.** Some programs do not read their data. The data then waits in the controller.
The controller stops the read from the device at a limit, and the device or the system drops more data.

## 5. Requirements

### Search

- **DEV-1** The controller must find a serial device in less than 3 seconds after a person connects it.
- **DEV-2** The controller must look for `/dev/ttyUSB*` and `/dev/ttyACM*` on Linux, and `/dev/cu.*` on macOS.
- **DEV-3** The controller must accept the path of a different serial device from a person.
- **DEV-4** If the controller cannot read the list of devices, it must report that the list is not known.
- **DEV-5** The client must show the name, the path, the permissions and the present user of each device.
- **DEV-6** The client must show the name of a device as text from outside, without control characters.

### Identity

- **DEV-7** The controller must identify each device with the data of table 1.
- **DEV-8** If a device with only a path goes away, the controller must suspend its permission until a person confirms it.
- **DEV-9** The controller must accept an additional identity only during a device session, in the same USB socket and in 20 seconds.
- **DEV-10** The controller must not accept an additional identity if two new devices appear.
- **DEV-11** The client must show each additional identity of a device, and a person must have a command that deletes it.
- **DEV-43** The controller must keep an additional identity after the device session until a person deletes it.
- **DEV-44** Before the permission for a device without a serial number, the client must show which devices the permission includes.

DEV-8 does not apply during the 20 seconds of DEV-31.

### Permission

- **DEV-12** The controller must connect a workspace to a device only if a person gave the device permission.
- **DEV-13** The controller must refuse a device permission from an agent or an orchestrator.
- **DEV-14** Before the permission for a board with its own USB, the client must show the risk and get a confirmation.
- **DEV-15** If the device type is not known, the client must treat the device as a board with its own USB.
- **DEV-16** For a workspace on a remote host, the client must tell that the host administrator can use the device.
- **DEV-17** The controller must apply the permission of a project to its present and its later workspaces.
- **DEV-18** In a workspace, `mindhead devices` must show only the devices for which this workspace has a permission.

### The device in the workspace

- **DEV-19** The supervisor must listen on `127.0.0.1` at the device port of each permitted device.
- **DEV-20** The controller must give each device the lowest free device port from 2217, the same in all workspaces.
- **DEV-21** If a program in the workspace uses the device port, the controller must tell the person and the agent.
- **DEV-22** If one device port fails, the supervisor must still open the other device ports.
- **DEV-23** The controller must speak the protocol of RFC 2217 on the connection.
- **DEV-24** The controller must accept speeds from 50 to 12000000 baud, and formats with 5 to 8 data bits.
- **DEV-25** If the device refuses a value, the answer must contain the value that is in effect.
- **DEV-26** At the start of a device session, the controller must set 115200 baud, 8 data bits, no parity and 1 stop bit.
- **DEV-27** If a program changes the two control lines in 400 milliseconds, the controller must set the two lines together.
- **DEV-28** For the USB port in an Espressif chip, the controller must do the reset sequence that starts its loader.

### One user

- **DEV-29** The controller must refuse a second device session of a device, and keep the first one.
- **DEV-30** The controller must end a device session in less than 1 second after its connection ends.
- **DEV-45** On a command of a person, the controller must end a device session in less than 1 second.
- **DEV-48** When the controller ends a device session after DEV-45, it must keep the device permission.
- **DEV-46** After DEV-45, the controller must refuse a new device session of the same workspace for 30 seconds.
- **DEV-47** The controller must refuse the command of DEV-45 from an agent or an orchestrator.

### The device goes away

- **DEV-31** If the device goes away, the controller must keep the device session for 20 seconds.
- **DEV-32** If the device comes back in this time, the controller must set the same speed, format and control lines.
- **DEV-33** If the device does not come back in this time, the controller must break the connection.
- **DEV-34** If the program does not read, the controller must stop the read from the device at 1 MiB of data.

TRN-41 and TRN-45 of Transport tell what occurs to the connection when the link closes.

### Failures

- **DEV-35** If the controller cannot open a device, `mindhead devices` must show the cause to the person and the agent.
- **DEV-36** If the account of the person has no access to the device, the client must show the necessary group.
- **DEV-37** If a different program has the device, the client must show this cause.
- **DEV-38** The command `mindhead devices` must show each device with a state of table 2.

### End of a permission

- **DEV-39** When a person ends a device permission, the controller must end its device session in less than 1 second.
- **DEV-40** When a device permission ends, the supervisor must close the device port.
- **DEV-41** If the link is down when a permission ends, the controller must refuse later connections to that device.
- **DEV-42** When the controller removes a workspace, it must delete the device permissions of that workspace.

PRJ-46 of Projects deletes the permissions of a project.

## 6. Verification

Some procedures use a test device: a program that behaves as a serial line and records the settings and the control lines.
Do the procedures for a reset also with one real board of each type.

| Requirement | Procedure |
| --- | --- |
| DEV-1, DEV-2 | Connect a board on Linux and on macOS. Make sure that the client shows it in less than 3 seconds. |
| DEV-3 | Give the path of a test device that the search does not find. Make sure that a program in the workspace can use it. |
| DEV-4 | Make the device directory unreadable for the test controller. Make sure that the client shows not known and no empty list. |
| DEV-5 | Give a device to a workspace and a project, and open a session. Make sure that the client shows the four items. |
| DEV-6 | Use a test device with control characters in its product name. Make sure that the client shows the name without them. |
| DEV-7 | Connect two boards of the same type with serial numbers. Exchange their sockets. Make sure that each permission stays with its board. |
| DEV-8 | Give a permission for a device with only a path. Remove the device and connect a different one with the same path. Make sure that the workspace cannot connect before a person confirms. |
| DEV-9, DEV-11 | Start the loader of a board with its own USB. Make sure that the session continues and that the client shows the additional identity. Delete it. Make sure that it goes away. |
| DEV-43 | Do the procedure for DEV-9 without the deletion. End the session with the board in its loader. Start the controller again. Make sure that a new session finds the board. |
| DEV-44 | Give a permission for a converter without a serial number. Make sure that the client shows its type and its USB socket before the permission. |
| DEV-9 | End the session, then connect a different board in the same socket. Make sure that the workspace gets no access to it. |
| DEV-10 | Remove a test device during a session and add two new ones. Make sure that the session does not continue with one of them. |
| DEV-12, DEV-13 | Connect to port 2217 in a workspace without a permission. Send a permission from an agent. Make sure that the two requests fail. |
| DEV-14, DEV-15 | Give a permission for a board with its own USB and for a device with only a path. Do this in the window and with the CLI. Make sure that each client asks first. |
| DEV-16 | Give a permission to a workspace on a remote host. Make sure that the client shows the information about the administrator. |
| DEV-17 | Give a permission to a project, then make a new workspace. Make sure that the new workspace can use the device. |
| DEV-18 | Connect two boards and give one to a workspace. Run `mindhead devices` there. Make sure that it shows only that board. |
| DEV-19 | Give a permission. Make sure that a process listens on `127.0.0.1:2217` in the workspace and on no other address. |
| DEV-20 | Give three devices to two workspaces. Make sure that the ports are 2217 to 2219 and the same in each workspace. |
| DEV-21, DEV-22 | Start a program on port 2217 in the workspace. Give two devices. Make sure that the second device operates, and that the person and the agent get the conflict. |
| DEV-23 | Load a program on a real board with `esptool` and the address `rfc2217://localhost:2217`. Make sure that the load succeeds. |
| DEV-24, DEV-25 | Set 49, 50, 115200 and 12000000 baud on a test device. Make sure that only 49 does not change the value and that the answer gives the old value. |
| DEV-26 | Set 9600 baud, end the session and start a new one. Make sure that the test device has the five standard values. |
| DEV-27 | Send the two line changes with a delay of 100 milliseconds. Make sure that the test device records only one change. |
| DEV-28 | Load a program through the USB port of an ESP32-S3 on a remote host. Make sure that the loader starts without a button. |
| DEV-29 | Open a session, then connect from a second workspace. Make sure that the second connection breaks and that the first one still gets data. |
| DEV-30 | Kill the program in the workspace. Make sure that a different workspace can connect after 1 second. |
| DEV-45, DEV-46, DEV-48 | Open a session with a program that always connects again. End the session as a person. Make sure that a second workspace can connect in the next 30 seconds. After its session, make sure that the first workspace can connect again without a new permission. |
| DEV-47 | Send the command of DEV-45 from an agent. Make sure that the session continues. |
| DEV-31, DEV-32 | Remove a test device for 10 seconds during a session with 460800 baud. Make sure that the session continues with the same settings. |
| DEV-33 | Remove the device for 25 seconds. Make sure that the program gets an error after 20 seconds. |
| DEV-34 | Let the test device send 10 MiB, and do not read it. Make sure that the controller keeps a maximum of approximately 1 MiB. |
| DEV-35, DEV-37 | Open the device with a different program on the machine of the person. Connect from the workspace. Make sure that the two commands show the cause. |
| DEV-36 | Use an account that is not in the group of the device. Connect. Make sure that the client shows the name of the group. |
| DEV-38 | Cause each state of table 2. Make sure that `mindhead devices` shows it. |
| DEV-39, DEV-40 | End the permission during a session. Make sure that the program gets an error in less than 1 second. Make sure that no process listens on the port. |
| DEV-41 | Interrupt the link and end the permission. Restore the link. Make sure that a connection to the device fails. |
| DEV-42 | Remove a workspace with a permission. Make sure that the store has no permission for its identifier. |
