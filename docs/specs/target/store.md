# Store and workspace ownership

Group: Target
Identifier: STO

## 1. Purpose

The controller keeps its records in a store.
If the store loses a change or accepts two writers, the controller makes incorrect decisions about the work of agents.
This specification gives the rules for the store and for the owner of each workspace.

## 2. Scope

This specification includes:

- the sequence of a change in the store and in the memory of the controller
- changes to more than one record
- the schema version and the migration of a store
- bad records
- the access of one controller process to a store
- the time that a write can block the controller
- the owner of a workspace, and the recovery of workspaces after the loss of a store.

This specification does not include:

- the states of a workspace: refer to `target/lifecycle.md`
- the results of engine commands: refer to `target/engine-results.md`
- the snapshot before removal: refer to `target/snapshot.md`
- the files for accounts and keys: refer to `as-built/logins.md`
- the label from which adoption makes a record: refer to `as-built/components.md`
- the state of a workspace after adoption: refer to T2 and T3 in `target/lifecycle.md`.

This specification replaces this as-built requirement:

- STO-37 replaces CMP-31: adoption makes only a record, and only a takeover gives control of the workspace.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| engine command | One call of the engine program on a host. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| record | One item in the store, with a kind and an identifier. |
| write | One operation that saves or deletes one record in the store. |
| change | All the writes and deletes that belong to one operation. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| transaction | A group of writes that the database saves fully or not at all. |
| schema version | The number that identifies the structure of the records in a store. |
| controller version | The newest schema version that a controller can use. |
| migration | The conversion of a store from one schema version to a newer one. |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| controller identifier | The value that identifies one controller and its store. |
| owner | The one controller that has permission to control a workspace. |
| ownership record | The data on the host that contains the controller identifier of the owner. |
| lease | An ownership that ends at a specified time if the owner does not renew it. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| write block limit | The maximum time for which one write can stop all other work of the controller. |
| write time limit | The maximum time between the start of a write and its result. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |

## 4. Requirements

### 4.1 Durability and sequence

- **STO-1** The controller must save a change in the store before it uses or shows the new values.
- **STO-2** If the store cannot save a change, the controller must continue to use the old values.
- **STO-3** If the store cannot save a requested change, the controller must send an error with the cause to the client.
- **STO-4** If the store cannot save a change that no client requested, the controller must show the failure in the window.
- **STO-5** After an unexpected stop of the controller, the store must contain each change that the controller confirmed to a client.

### 4.2 Atomic changes

- **STO-6** If one write of a change fails, the store must keep the old values of all records in that change.
- **STO-7** If the controller stops during a change, the store must contain all of that change or no part of it.
- **STO-8** When a client moves a message in a message queue, the controller must save all new positions in one change.
- **STO-9** When the controller removes a workspace, it must delete all records of that workspace in one change.
- **STO-10** The controller must save the removal record in the same change that contains the deletes of STO-9.
- **STO-11** If two requests change different values of one record at the same time, the store must keep both changes.

### 4.3 Schema version and migration

- **STO-12** The store must contain its schema version.
- **STO-13** If the schema version is older than the controller version, the controller must complete a migration before it answers clients.
- **STO-14** Before a migration starts, the controller must make a copy of the store.
- **STO-15** If a migration fails, the store must keep its old schema version and all its old records.
- **STO-16** If a migration fails, the controller must stop and show the cause and the location of the copy.
- **STO-17** If the schema version is newer than the controller version, the controller must not write to the store.
- **STO-18** If the schema version is newer than the controller version, the controller must stop and show the two versions.
- **STO-19** If a store with records has no schema version, the controller must do a migration that keeps all the records.

### 4.4 Bad records

- **STO-20** If the store contains a bad record, the controller must start and use all the other records.
- **STO-21** The controller must keep a bad record without changes until a person deletes or corrects it.
- **STO-22** The controller must show the kind, the identifier and the cause for each bad record.
- **STO-23** If a client connects when there is a bad record, the controller must send the state of all other records.
- **STO-24** If a workspace record refers to an unknown harness, the controller must show the workspace and the harness name.

### 4.5 One writer

- **STO-25** Before the controller reads a record, it must get exclusive write access to the store.
- **STO-26** If a different process has the write access, the controller must stop with a message that identifies that process.
- **STO-27** If the process with the write access stops unexpectedly, the next controller must get the access without a person.

### 4.6 Time limits

- **STO-28** One write must not block the other work of the controller for more than the write block limit.
- **STO-29** If a write is longer than the write time limit, the controller must report a failure and cancel the write.

### 4.7 Owner of a workspace

- **STO-30** The controller must have a controller identifier that is unique and that stays the same after a restart.
- **STO-31** When the controller makes a workspace, it must write its controller identifier in the ownership record.
- **STO-32** The controller must keep the ownership record in a location where the agent cannot write.
- **STO-33** If the controller is not the owner of a workspace, it must not start, change, stop or remove the workspace.
- **STO-34** The controller must show the name, the host and the owner of each workspace that it does not own.
- **STO-35** The supervisor must refuse each command that comes from a controller that is not the owner.
- **STO-36** The supervisor must send each agent request only to the owner.

### 4.8 Takeover and recovery

- **STO-37** The controller must do a takeover only after a command from a person, unless STO-40 applies.
- **STO-38** If two controllers start a takeover of one workspace at the same time, only one controller must become the owner.
- **STO-39** After a takeover, the controller must make the workspace record and the project record from the data on the host.
- **STO-40** If a stored workspace without an ownership record does not come from adoption, the controller must become the owner.

## 5. Verification

Each test uses a temporary store, unless the table gives a different condition.
There is no test for these requirements now.

| Requirement | Test or procedure |
| --- | --- |
| STO-1 | Hold a write before its end. Read the state through a client. Make sure that the state has the old value. |
| STO-2 | Make the disk refuse a write. Make sure that the state before and after a restart has the old value. |
| STO-3 | Make the disk refuse a write that a client requests. Make sure that the client receives the error and its cause. |
| STO-4 | Make the disk refuse a write from a timer. Make sure that the window shows the failure. |
| STO-5 | Send many changes and stop the process with `SIGKILL`. Start it again. Compare the store with the confirmed changes. |
| STO-6 | Make the second write of a change with three writes fail. Make sure that the three records have their old values. |
| STO-7 | Stop the process with `SIGKILL` at each write of a change. Make sure that the store has all the old or all the new values. |
| STO-8 | Move a message in a message queue of ten, and make the fifth write fail. Make sure that the old sequence stays. |
| STO-9 | Make a different delete fail in each of many removals. Make sure that all the workspace records stay. |
| STO-10 | Stop the process at each write during a removal. Make sure that the store has the removal record only if it does not have the workspace record. |
| STO-11 | Send two requests that change different values of one record. Make sure that the store has both changes. |
| STO-12 | Make a new store. Read its schema version with a database tool. |
| STO-13 | Open a store from each older version. Make sure that the first answer to a client has the converted records. |
| STO-14 | Start a migration. Make sure that the copy opens and has all the old records. |
| STO-15 | Do the migration many times, and make a different step fail each time. Compare the store with its copy. |
| STO-16 | Make a migration fail. Examine the exit code and the message. |
| STO-17 | Open a store with a newer schema version. Compare the contents of the store before and after the start. |
| STO-18 | Open a store with a newer schema version. Examine the exit code and the message. |
| STO-19 | Open a store that release 0.10.0 made. Make sure that all its records are available. |
| STO-20 | For each kind, put one record with invalid JSON in the store. Make sure that all the other records are available. |
| STO-21 | Start and stop the controller with a bad record in the store. Compare the bytes of the record. |
| STO-22 | Put two different bad records in the store. Examine the list that a client receives. |
| STO-23 | Connect a client to a controller with each type of bad record. Make sure that the client receives the state and the process continues. |
| STO-24 | Delete the definition of a harness that a workspace uses. Examine the workspace in the window. |
| STO-25 | Start two controllers on one store with different ports, at the same time. Make sure that only one reads records. |
| STO-26 | Start a second controller on a store with a different port. Examine its exit code and its message. |
| STO-27 | Stop the first controller with `SIGKILL`. Make sure that a second controller starts. |
| STO-28 | Do 1,000 writes on a disk with a delay of 50 milliseconds. Measure the longest time without an answer to a different request. |
| STO-29 | Hold a write for more than the limit, then release it. Make sure that the client has an error and the store has the old value. |
| STO-30 | Start two controllers with different stores, then start each again. Compare the controller identifiers. |
| STO-31 | Make a workspace. Read its ownership record on the host. |
| STO-32 | Try to change the ownership record from a shell in the workspace. Make sure that the owner stays the same. |
| STO-33 | Start a controller with an empty store on a host with a workspace of a different owner. Try each operation. |
| STO-34 | Start a controller with an empty store on that host. Examine the list in the window. |
| STO-35 | Connect two controllers to one supervisor. Send each command from the controller that is not the owner. |
| STO-36 | Connect the owner first and a different controller second. Send an agent request. Make sure that only the owner receives it. |
| STO-37 | Start a controller with an empty store, and wait for five minutes. Make sure that the ownership record stays the same. |
| STO-38 | Start 100 pairs of takeovers at the same time. Make sure that each pair has one owner and one refusal. |
| STO-39 | Delete the store, start the controller, and do a takeover. Compare the workspace and the project with the old values. |
| STO-40 | Delete the ownership record. Start one controller with the workspace record and one without it. Make sure that only the first controller becomes the owner. |

## 6. Present behavior

The descriptions below agree with the code at commit `aaf803a`.
Tests with a temporary store showed the results for a failed write, the write time, two processes and bad records.

### 6.1 Changes

- A write changes the memory first and the disk second (`src/core/store.ts:72`).
  After a failed write, the state shows a value that the disk does not have. A restart then brings the old value back.
- A delete uses the same sequence (`src/core/store.ts:78`).
- The code does not set a busy timeout (`src/core/store.ts:118`), and the value is 0.
  If a different process has the lock, a write fails immediately.
- No change to more than one record is a transaction.
  The message queue writes each position separately (`src/core/queue.ts:165`).
  A removal does many separate deletes (`src/core/workspaces.ts:1505-1522`).
  If the process stops between two of these writes, a part of the change stays in the store.
- Each write waits for the disk in the only thread of the controller.
  In the test, one write blocked the controller for 32 milliseconds on average.

### 6.2 Schema version and bad records

- The store has no schema version (`src/core/store.ts:120`).
  An older controller opens newer data without a message and can write old structures into it.
- Conversions of old records occur at each start, without a copy of the store (`src/core/controller.ts:191`).
- The store reads all records when it opens (`src/core/store.ts:59-62`).
  One record with invalid JSON stops the start.
- A workspace record with an unknown harness causes an error when the controller makes its state (`src/core/logins.ts:281`).
  The error occurs when a window connects (`src/server/server.ts:174`) or after a change (`src/core/controller.ts:212`).
  Nothing catches this error. In the test, the server stopped with exit code 1 when a window connected.

### 6.3 Two processes and two controllers

- Two processes on one store do not see the changes of each other, because each process reads the records only at its start.
  Only the port and a request to `/health` prevent this condition (`src/cli/main.ts:191`, `src/cli/main.ts:332`).
  A second port and a slow health answer are sufficient to start a second process.
- A workspace has no owner.
  A controller does an adoption of each workspace with a label that its store does not contain (`src/core/workspaces.ts:718`, `src/core/workspaces.ts:766`).
  An empty store and the store of a different person give the same result.
- The supervisor accepts each connection that sends `hello` and takes it for a controller (`src/guest/supervisor.ts:253`).
  It sends an agent request to the controller that connected last (`src/guest/supervisor.ts:467`).
  The connection for a device uses the same rule (`src/guest/supervisor.ts:597`).
- Adoption gives a useful recovery after the loss of a store.
  It also does not accept a full permission to publish from the label (`src/core/workspaces.ts:778`).
  A new implementation must keep these two properties.

## 7. Open items

1. **Write block limit (STO-28).**
   The options are 5, 10 and 50 milliseconds.
   The recommendation is 10 milliseconds, because it is less than the time between two images on a screen with 60 images per second.
2. **Write time limit (STO-29).**
   The options are 5 seconds and 30 seconds.
   The recommendation is 5 seconds, because the person then sees a disk failure quickly.
3. **Loss of power (STO-5).**
   Option A: a confirmed change also stays after a loss of power. Each change then waits for the disk.
   Option B: the last changes can disappear after a loss of power, and writes are faster.
   The recommendation is option A, if the writes do not block the controller.
4. **Type of ownership (STO-33).**
   Option A: the owner stays the owner until a takeover.
   Option B: the owner has a lease.
   The recommendation is option A, because a person can stop a controller for many days.
5. **Location of the controller identifier (STO-30).**
   Option A: only the store contains it. After the loss of the store, a takeover is necessary for each workspace.
   Option B: a second file also contains it. The controller then stays the owner after the loss of the store.
   The recommendation is option B, with a rule that a copied file must not make two owners.
6. **Takeover from a connected owner (STO-37).**
   Option A: the controller refuses the takeover until the owner disconnects.
   Option B: the controller shows that the owner is connected and lets the person continue.
   The recommendation is option B, because the owner can be on a machine that the person cannot reach.
7. **Quantity in one takeover (STO-37).**
   Option A: one command for each workspace.
   Option B: also one command for all workspaces of one owner.
   The recommendation is option B, because the loss of a store affects all workspaces.
8. **Permission to publish after a recovery (STO-39).**
   Option A: the controller uses `ask`, or `deny` if the data on the host says `deny`. This is the present behavior.
   Option B: the controller asks the person for the value during the takeover.
   The recommendation is option A, because the data on the host is not a safe source for a permission.
9. **Copies of the store (STO-14).**
   The options are to keep the last copy, the last three copies, or all copies.
   The recommendation is three copies.
