# Store

Domain: Controller
Identifier: STO

## 1. Purpose

The controller uses a store to keep its decisions across restarts.
The store keeps related records consistent, and ownership limits control of each workspace to one controller.

## 2. Scope

This specification includes:

- the sequence of changes in the store and in the memory of the controller
- changes to more than one record
- schema versions and migration
- bad records
- exclusive write access to the store and write time limits
- ownership of workspaces, adoption and recovery after the loss of a store.

These subjects are in other specifications:

- the discovery labels and their checks, in CMP-28 through CMP-30 and CMP-32 of Components
- the states of a workspace after adoption, in LFC-1 and LFC-2 of Lifecycle
- limits on project values from labels, in LFC-36 of Lifecycle
- results of engine commands, in ENG-1 through ENG-5 of Engine results
- saved work in a removal record, in SNP-24 and SNP-26 through SNP-28 of Snapshot
- storage of accounts and keys, in LGN-1 through LGN-3 of Logins.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| HTTP | The Hypertext Transfer Protocol. |
| CLI | The `mindhead` command on the machine of the person. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| record | One item in the store, with a kind and an identifier. |
| label | A name and a value that the engine keeps on a container. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| write | One operation that saves or deletes one record in the store. |
| change | All the writes and deletes that belong to one operation. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| transaction | A group of writes that the database saves fully or not at all. |
| schema version | The number that identifies the structure of the records in a store. |
| controller version | The newest schema version that a controller can use. |
| migration | The conversion of a store from one schema version to a newer one. |
| store copy | The copy of the store that the controller makes before a migration. Refer to STO-14 of Store. |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| controller identifier | The value that identifies one controller and its store. |
| controller identity file | A private file outside the store with the controller identifier, the machine and the state directory of the controller. |
| owner | The one controller that has permission to control a workspace. |
| ownership record | The data on the host that contains the controller identifier of the owner. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| machine move | A backup on one machine and a backup recovery on a different machine, after which only the new machine controls the workspaces. |
| publication setting | The project setting that tells if an agent can publish: `ask`, `allow` or `deny`. |
| link | The data connection between the controller and one supervisor. |
| write block limit | The maximum time for which one write can stop all other work of the controller. |
| write time limit | The maximum time between the start of a write and its result. |
| engine command | One call of the engine program on a host. |
| saved work | A snapshot that is in the mirror. |
| state directory | The directory in which the controller keeps the store, the server contact file and the logs. |

## 4. Concepts

### Records and changes

The store is a database on disk in the private state directory of the controller.
Each workspace has a record. Hosts and projects also have records.
The kind tells the controller what data to expect, and the identifier distinguishes records of the same kind.
The controller uses records in memory to answer requests and uses the disk to restore those records after a restart.

A change can have more than one write.
A move in the message queue changes the positions of several messages.
A removal deletes records of one workspace and adds a removal record for later reference.
A transaction saves all of these writes together or keeps all the old values.
A confirmation after a successful transaction tells a client that the change is permanent.
A database can report a success when the data is only in the memory of the operating system. A loss of power then deletes the change.
Thus the store waits until the disk has the data, and only then confirms the change.

Two clients can send requests at the same time.
The store can keep both changes to a record if each write uses the data from the most recent successful change.
Only one controller process writes to a store because two processes can have different values for the same record in memory.
Exclusive write access lasts for the life of that process and ends if the process stops.

A slow disk can delay the result of a write even if other controller operations can continue.
The write block limit is the maximum delay that one write can cause to other operations.
Its value of 10 milliseconds is shorter than the time between two frames on a screen with 60 frames per second.
The write itself can take longer, for example 33 milliseconds. The controller does its other work during this time, thus the limit still applies.
The write time limit is a limit on the total delay before the controller gives a result for the write.

### Versions and bad records

The schema version tells the controller which record formats the store uses.
A migration converts data in an older format to a format that the controller can use.
A store copy gives the person a recovery point if the conversion fails.
A store with no schema version can contain records from before the use of schema versions.
A newer schema version can describe data that an older controller cannot safely change.

A record is bad if its contents are invalid or if it refers to an item the controller cannot resolve.
For example, a workspace can refer to a harness that is no longer available to the controller.
The kind and identifier let a person locate the bad record, and the cause helps the person correct it.
A fault in one record can occur at startup, when a client connects or when the server prepares a state change.
The controller sets bad records apart from good records. The server can use good records and keep the original data of bad records for repair.

### Ownership and recovery

A host can have workspaces from more than one controller.
A controller identifier stays the same when its controller restarts.
The ownership record is on the host, outside the data that an agent can change.
It identifies the controller that can control the workspace, even if that controller is offline.
A person can stop a controller for many days, for example during a journey.
Thus the ownership has no end time. It changes only through a takeover, which a person starts.
The supervisor uses ownership to distinguish authorized commands and to route agent requests.

The engine retains the labels of the main container even if the controller loses its store.
The controller reads the workspace identifier and the workspace and project data from those labels.
It uses the identifiers and the checks in CMP-32 of Components to find the workspaces that it can adopt.

The controller identifier is in the store and also in the controller identity file.
Thus a controller without its store keeps its identity, and the ownership records on the hosts stay correct.
But a person can copy the Mindhead directories to a second machine or to a second directory.
Two controllers with the same identifier then give contrary commands to one workspace, and no supervisor sees the difference.
The machine and the state directory in the controller identity file show such a copy.
A machine move writes this file again for the new machine, and it is thus the correct method.

Adoption makes a local workspace record for discovery and leaves the ownership record unchanged.
A takeover is a separate operation that assigns ownership and recovers the workspace and project data from the host.
The person can do a takeover also when the owner has a link, because the person possibly cannot use the machine of that owner.
The loss of a store has an effect on all workspaces of its controller, thus one command can do the takeover of all of them.
Data on a host is not a safe source for a permission. An agent thus cannot publish without an approval after a recovery.
A workspace from before the use of ownership records can still have a local record.
For such a workspace, the controller can distinguish a record it kept before discovery from a record that adoption made.

## 5. Requirements

### Durability and sequence

- **STO-1** The controller must save a change in the store before it uses or shows the new values.
- **STO-2** If the store cannot save a change, the controller must continue to use the old values.
- **STO-3** If the store cannot save a requested change, the controller must send an error with the cause to the client.
- **STO-4** If the store cannot save a change that no client requested, the controller must show the failure in the window.
- **STO-5** After an unexpected stop or a loss of power, the store must retain each change that the controller confirmed.

### Atomic changes

- **STO-6** If one write of a change fails, the store must keep the old values of all records in that change.
- **STO-7** If the controller stops during a change, the store must contain all of that change or no part of it.
- **STO-8** When a client moves a message in a message queue, the controller must save all new positions in one transaction.
- **STO-9** When the controller removes a workspace, it must delete all records of that workspace in one transaction.
- **STO-10** The controller must save the removal record in the transaction that contains the deletes of STO-9.
- **STO-11** If two requests change different values of one record at the same time, the store must keep both changes.

### Schema version and migration

- **STO-12** The store must contain its schema version.
- **STO-13** If the schema version is older than the controller version, the controller must complete a migration before it answers clients.
- **STO-14** Before a migration starts, the controller must make a copy of the store.
- **STO-15** If a migration fails, the store must keep its old schema version and all its old records.
- **STO-16** If a migration fails, the controller must stop and show the cause and the location of the copy.
- **STO-17** If the schema version is newer than the controller version, the controller must not write to the store.
- **STO-18** If the schema version is newer than the controller version, the controller must stop and show the two versions.
- **STO-19** If a store with records has no schema version, the controller must do a migration that keeps all the records.
- **STO-55** After a successful migration, the controller must keep the three newest store copies and delete each older one.

INS-51 of Installation applies before STO-13. It stops the controller before a migration from a release that is too old.

### Bad records

- **STO-20** If bad records are the only fault, the controller must start and use all good records.
- **STO-21** The controller must keep a bad record without changes until a person deletes or corrects it.
- **STO-22** The controller must show the kind, the identifier and the cause for each bad record.
- **STO-23** If a client connects when there is a bad record, the controller must send the state of all other records.
- **STO-24** If a workspace record refers to an unknown harness, the controller must show the workspace and the harness name.
- **STO-42** The server must continue to serve clients if the controller finds an error in one record.

### Exclusive write access

- **STO-25** Before the controller reads a record, it must get exclusive write access to the store.
- **STO-26** If a different process has write access, the controller must stop with a message that identifies that process.
- **STO-27** If the process with write access stops unexpectedly, the next controller must get write access without help from a person.

### Time limits

The write block limit is 10 milliseconds, and the write time limit is 5 seconds.

- **STO-28** The controller must not let a write block its other work for more than 10 milliseconds.
- **STO-29** If a write is not complete after 5 seconds, the controller must cancel it and report a failure.

### Owner of a workspace

- **STO-30** The controller must have a unique controller identifier that stays the same after a restart.
- **STO-44** The controller must also keep its controller identifier in the controller identity file.
- **STO-45** If the store is absent, the controller must use the controller identifier of the controller identity file.
- **STO-46** If that file names a different machine or state directory, the controller must stop before it connects to a host.
- **STO-47** If the store and that file have different controller identifiers, the controller must stop and show the two values.
- **STO-56** For a stop under STO-46, the controller must name the machine move and the request for a new controller identifier.
- **STO-31** When the controller makes a workspace, it must write its controller identifier in the ownership record.
- **STO-32** The controller must keep the ownership record in a location where the agent cannot write.
- **STO-33** If the controller is not the owner of a workspace, it must not start, change, stop or remove the workspace.
- **STO-34** The controller must show the name, the host and the owner of each workspace that it does not own.
- **STO-35** The supervisor must refuse each command from a controller that is not the owner.
- **STO-36** The supervisor must send each agent request only to the owner.

The ownership has no time limit. Only a takeover changes the owner.

### Takeover and recovery

- **STO-37** The controller must do a takeover only on a command from a person, except for STO-40.
- **STO-38** If two controllers try to take over one workspace at the same time, only one controller must become the owner.
- **STO-48** If the owner has a link to the workspace, the client must show this before the person confirms the takeover.
- **STO-49** If the person confirms the takeover, the controller must do it although the owner has a link.
- **STO-50** After a takeover, the supervisor must close the link of the earlier owner.
- **STO-51** When a controller learns that it lost the ownership of a workspace, it must tell the person one time.
- **STO-52** On one command of a person, the controller must do a takeover of all workspaces of one owner.
- **STO-53** For this command, the controller must give one result for each workspace and continue after a failure.
- **STO-39** After a takeover, the controller must make the workspace record and the project record from the data on the host.
- **STO-54** For a project record from host data, the controller must use the publication setting `ask`, or `deny` if the host gives `deny`.
- **STO-40** With no ownership record, the controller must take ownership of a workspace that it recorded independently of adoption.
- **STO-41** For a workspace with valid labels and no local record, the controller must do adoption without a change of ownership.
- **STO-43** Before it controls an adopted workspace, the controller must complete a takeover.

## 6. Verification

Use a temporary store for each procedure. Use separate stores for controllers that share a host, except for STO-25 through STO-27.

| Requirement | Procedure |
| --- | --- |
| STO-1 | Pause a write before it completes. Read the state through a client. Make sure that the state has the old value. Release the write. Make sure that the new value appears after the write succeeds. |
| STO-2 | Make the disk refuse a write. Read the state before and after a restart. Make sure that it has the old value in each case. |
| STO-3 | Make the disk refuse a change that a client requests. Make sure that the client receives the error and its cause. |
| STO-4 | Make the disk refuse a change that a timer starts. Make sure that the window shows the failure. |
| STO-5 | Change several different records. Note each confirmation. Stop the process with `SIGKILL`. Restart the controller. Make sure that all confirmed changes remain. Repeat in a virtual machine, and switch off its power in the place of `SIGKILL`. |
| STO-6 | Make the second write in a change of three records fail. Make sure that all three records keep their old values. |
| STO-7 | Stop the process with `SIGKILL` at each write of a change in separate trials. Restart the controller after each trial. Make sure that the store has all the old values or all the new values. |
| STO-8 | Put ten messages in the message queue. Move a message. Make sure that all positions change to the new sequence. Repeat with a failure on the fifth write. Make sure that the old sequence stays. |
| STO-9 | Remove a workspace with more than one record. Make sure that the store has no records of that workspace. Repeat with a failure on a different delete in each trial. Make sure that all the old records stay after each failure. |
| STO-10 | Stop the process at each write of a removal in separate trials. After each trial, open the store. Make sure that the store has all workspace records or the removal record, and never both. |
| STO-11 | Send two concurrent requests that change different values of one record. Make sure that the store has both changes. |
| STO-12 | Make a new store. Read the schema version with a database tool. Make sure that the value agrees with the controller version. |
| STO-13 | Open a store from each older schema version. Send a client request during the migration. Make sure that the controller first answers after the migration and uses the converted records. |
| STO-14 | Pause a migration before its first conversion. Open the copy of the store. Make sure that the copy contains all old records and the old schema version. |
| STO-15 | Make a different step of a migration fail in each trial. After each trial, compare the store with its copy. Make sure that the records and schema version agree. |
| STO-16 | Make a migration fail. Make sure that the controller stops and its message gives the cause and the location of the copy. |
| STO-17, STO-18 | Start a controller with a store from a newer schema version. Make sure that the controller stops and reports both versions. Compare the contents of the store before and after the attempt. Make sure that the contents do not change. |
| STO-19 | Open a store with records from release `0.10.0` and no schema version. Make sure that migration adds a version and retains the data of all records. |
| STO-55 | Do five migrations, one after the other. Make sure that the three newest store copies stay. Make a sixth migration fail. Make sure that no store copy goes away. |
| STO-20 | For each record kind, put one record with unreadable data in a store that also has good records. Start the controller. Make sure that all good records are available. |
| STO-21 | Start and stop the controller with a bad record in the store. Compare the record bytes before and after. Make sure that the bytes do not change. |
| STO-22 | Add two bad records with different causes to the store. Start the controller. Make sure that a client shows the kind, identifier and cause of each. |
| STO-23 | Connect a client to a controller with a bad record and several good records. Make sure that the client receives the state of all good records. |
| STO-24 | Open a store with a workspace record that refers to a harness the controller does not know. Make sure that the window shows the workspace and the name of the harness. |
| STO-25 | Start two controllers at the same time on one store with different ports. Record the order of access and reads. Make sure that only the controller with exclusive write access reads records. |
| STO-26 | Start a second controller on the same store with a different port. Make sure that it stops and that its message identifies the first process. |
| STO-27 | Stop the process with write access with `SIGKILL`. Start a second controller. Make sure that it gets write access without manual intervention. |
| STO-28 | Set a disk delay of 20 milliseconds. Do 1,000 writes. Measure the longest time that one write blocks unrelated controller work. Make sure that it is not more than 10 milliseconds. |
| STO-29 | Pause a write for more than 5 seconds. Make sure that the controller reports a failure after 5 seconds. Release the write. Make sure that the store still has the old value. |
| STO-30 | Start two controllers with different stores. Record their controller identifiers. Restart each controller. Make sure that the identifiers differ from each other and stay the same across restarts. |
| STO-44, STO-45 | Read the controller identity file. Make sure that it has the controller identifier of the store. Delete the store and start the controller. Make sure that the controller identifier is the same. |
| STO-46, STO-56 | Copy the Mindhead directories to a different path and to a different machine. Start a controller from each copy. Make sure that it stops and connects to no host. Make sure that its message names the two repairs. |
| STO-47 | Change the controller identifier in the controller identity file. Start the controller. Make sure that it stops and shows the two values. |
| STO-31 | Make a workspace. Read the ownership record on the host. Make sure that it contains the controller identifier of the controller that made the workspace. |
| STO-32 | Try to change the ownership record from the agent's shell in the workspace. Make sure that the write fails and the ownership record does not change. |
| STO-33 | Start a second controller on a host with a workspace of the first controller. Request a start, change, stop and removal from the second controller. Confirm after each request that the workspace does not change. |
| STO-34 | Start a controller with an empty store on a host with a workspace of a different owner. Make sure that the window shows the workspace name, host and owner. |
| STO-35 | Send each supervisor command from a controller that is not the owner. Make sure that the supervisor refuses each command. |
| STO-36 | Keep the owner connection open. Attempt a second connection from a different controller. Send an agent request. Make sure that only the owner receives it. |
| STO-37 | Start a controller with an empty store on a host with a workspace of a different owner. Make sure that the ownership record stays the same after discovery. Request a takeover from the second controller. Make sure that ownership transfers only after the command from a person. |
| STO-38 | Use a different workspace with a disconnected owner for each trial. Start two takeover attempts at the same time. Do 100 trials. Make sure that each pair produces one owner and one refusal. |
| STO-48, STO-49 | Keep the link of the owner open. Request a takeover from a second controller. Make sure that the client shows the link of the owner before the confirmation. Confirm. Make sure that the second controller is the owner. |
| STO-50, STO-51 | Do the procedure for STO-48. Make sure that the link of the first controller closes. Make sure that its person gets one message with the name of the workspace. |
| STO-52, STO-53 | Use three workspaces of one owner on two hosts, and make one takeover fail. Give one command for all of them. Make sure that the answer has two successes and one failure with its cause. |
| STO-39 | Save the workspace and project data from the host. Remove the local store. Start the controller. Request a takeover. Make sure that the workspace and project records recover the host data, subject to LFC-36 of Lifecycle. |
| STO-54 | Put the publication settings `allow`, `ask` and `deny` in the label data of three projects. Do a recovery of each one. Make sure that the settings are `ask`, `ask` and `deny`. |
| STO-40 | Start with a legacy workspace that has no ownership record and has a local record. Start its controller. Make sure that it becomes the owner. Repeat with no local record. Make sure that discovery makes a record but grants no ownership. Restart that controller. Make sure that it still does not take ownership. |
| STO-41 | Start with valid labels for a workspace with no local record. Bring the host online. Make sure that the controller creates a workspace record without a change of ownership. Make sure that it sends no control commands to the workspace. |
| STO-43 | Adopt a workspace whose ownership record contains the same controller identifier. Request a stop without a takeover. Make sure that the workspace continues. Give the takeover command. Request a stop again. Make sure that the workspace stops. |
| STO-42 | Cause an error in one record when a client connects. Repeat when the controller prepares a state change. After each error, request state from a second client. Make sure that the same server process serves the good records. |
