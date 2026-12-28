# Demo mode

Domain: Window
Identifier: DMO

## 1. Purpose

Demo mode lets a person use the window without an engine, a login or a project.
It also gives the tests a state that is the same each time.
The window must operate as in the real product.
It must never tell a person that something occurred when it did not occur.

## 2. Scope

This specification includes:

- the start and the end of demo mode
- the separation of demo mode from a real installation
- the parts of the product that demo mode uses, and the part that it replaces
- the contents and the behavior of the sample data
- the answer to an operation that demo mode cannot do
- the terminals, the files and the preview in demo mode.

This specification does not include:

- the client path of demo mode in the window. Refer to CLS-37 of Client state.
- the server token, the web origin and the other rules for access. Refer to CMP-11 to CMP-14, CMP-37, CMP-42 and CMP-43 of Components. Demo mode obeys them without an exception.
- the operations of the server and the form of their errors. Refer to API-10 to API-12 and API-40 of Server interface.
- the command that starts demo mode and its flags. Refer to CLI-7 of Command line.
- the tests that use demo mode. Refer to TST-20 to TST-22 and TST-45 of Tests.
- the size and the speed of the reference workload. Refer to PRF-1 of Performance.

## 3. Terms

| Term | Definition |
| --- | --- |
| demo mode | The mode that uses sample data for the product. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| store | The database in which the controller keeps its records. |
| engine | Podman or Docker on a host. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| workspace | The containers, the volumes and the network of one agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| terminal | The text interface that gives input to a program and shows its output. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| save version | The base version, or the file version that the person approves for a write. |
| conflict | A change to the base version of a file that does not match the file draft. A deletion is also a change. |
| revision | A value that identifies a version of the state. |
| full state | A complete copy of the state that the server sends to a window. |
| update | A message with the changes between two revisions. |
| preview | The part of the window that shows a port of a workspace. |
| provider | A service with an account or a key that a harness can use. |
| credential | Data that gives a program access to a service. |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| loopback address | The address of the local network interface in a network namespace. |
| browser test | A test that uses a real browser. |
| task | A unit of work for an agent. |
| reference workload | The approved conditions for the performance tests. |
| login | A credential for an account, or a set of credential files for a project. |
| conversation | The history that a harness keeps and can continue after a new start. |
| preview proxy | The HTTP server in front of a forward that adds the script. |
| CLI | The `mindhead` command on the machine of the person. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| server interface | The set of requests, answers and messages between the server and its clients. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |
| sample controller | The part of demo mode that has the sample data and answers in the place of the controller. |
| real installation | The controller, the store, the workspaces and the logins with which a person works. |
| unsupported operation | An operation of the server interface that demo mode cannot do. |
| session | The time from the start of demo mode to its end. |
| test engine | An engine for tests that gives a set answer to each engine command. |

## 4. Concepts

### 4.1 One product with a different source of data

The product has a chain of parts: the window, the server interface, the server, the controller, and the supervisors on the hosts.
Demo mode keeps the first three parts and replaces the controller with the sample controller.

The place of the cut is important.
If demo mode has its own server or its own code in the window, each behavior is there two times.
The two versions become different, and a fault in one of them says nothing about the other one.
A test in demo mode then examines demo mode and not the product.

With the cut below the server, these parts are the same as in the real product:

- the sign-in, the server token and the examination of the web origin, without an exception
- the sequence of revisions, updates and full states
- the loss and the recovery of a connection
- the rules for a request and the form of an error.

Demo mode is for the tests of Mindhead and also for a new person.
This person can look at the product before the installation of an engine. The sample data must thus be clear without knowledge of the product.

Demo mode has a server token of its own, which it makes at each start.
The start command prints a sign-in link with a sign-in code, the same as in normal mode. The link does not contain the token.
A page from a different web origin or a different account on the machine thus gets no access.

### 4.2 Two sources for the sample data

Recorded data comes from a real session with a harness, for example the bytes of a terminal.
It has the correct form, but it can contain private data. A new version of the product can also need new recorded data.

Generated data comes from a description in the product.
It can show rare conditions, for example a workspace that is `unreachable`. It can be different from the output of a real program.

Terminals and conversations are recorded data, because the output of a harness is difficult to generate correctly.
All other data is generated. A secret scan examines all recorded data before a release.

In both cases, the data goes through the same server interface.
The examination of its form is thus the same as for real data.

### 4.3 Operations with an effect

Table 1. The types of operations in demo mode

| Type | Example | Behavior in demo mode |
| --- | --- | --- |
| Read | Show a diff, search, read older messages | It gives the sample data. |
| Change of the sample data | Save a file, answer a question, rename an agent | It changes the memory of the sample controller. |
| Unsupported operation | Start an agent, connect a host, sign in to a provider, publish a branch | It fails with a message that names demo mode. |

There is no fourth type.
An operation that reports a success and does nothing is a false statement.
The person then loses confidence in the real product, because the same button reported a success there.
A test that uses such an operation passes and proves nothing.

### 4.4 Terminals

A terminal in demo mode has no program behind it.
The sample controller has a screen for each terminal, and it plays the sample output on that screen.
It shows the characters that the person types. After Enter, it shows a message that no program runs.
The tests of the terminal view thus have input to examine.

Each terminal has its own identifier and its own screen.
If the sample controller sends the input of one terminal to all of them, the text appears in the terminal of a different agent.
In the real product, that is a serious fault. The person cannot know that only demo mode has it.

### 4.5 Separation from a real installation

A person can start demo mode on the machine with their real installation.
The two programs can then share more than it seems:

- The browser keeps the local storage and the cookies for a web origin. A cookie ignores the port.
- The controller keeps its store and its credentials in the home directory of the person.
- A command of the person can go to the server that listens on the default port.
- The SSH agent and the engine of the machine answer each program of the person.

Demo mode has a different default port, `4320`, and the real server has `4310`.
A different port gives a different web origin. If a person gives both programs the same port one after the other, the web origin is the same.
Demo mode thus uses different names for all its values in the browser. The values of the two programs then stay apart.

### 4.6 Time and repetition

The sample data contains times, for example "5 minutes ago".
If the times are fixed, the data becomes older each day. If they start at the present time, two pictures of the same page are different.
A test thus needs a clock that it can set.

Some sample agents change during the session, so that a person sees how the window moves.
A test needs a state that changes only when the test tells it to.

## 5. Requirements

### Start and end

- **DMO-1** The command `mindhead serve --demo` must start demo mode without an engine, a host, a login or a network.
- **DMO-2** In demo mode, the server must listen only on a loopback address.
- **DMO-3** Without a port from the person, the server must listen on port `4320` in demo mode.
- **DMO-4** If the port is in use, the server must show an error and must not start on a different port.
- **DMO-5** The window must show on each page and on the sign-in screen that it is in demo mode.
- **DMO-6** After a new start, the sample controller must have the initial sample data and no changes from an earlier session.
- **DMO-35** At each start, demo mode must make a new server token of its own.
- **DMO-36** The command `mindhead serve --demo` must print a sign-in link that gives access to this server token.
- **DMO-37** In demo mode, the server must refuse each call and each WebSocket without this server token.

### Separation from a real installation

- **DMO-7** Demo mode must not read, write or lock the store, the settings or the credentials of a real installation.
- **DMO-8** Demo mode must not send a command to an engine, a host, an SSH agent or a harness.
- **DMO-9** Demo mode must not open a connection to a different machine.
- **DMO-10** In demo mode, the window must not read or change local storage values and cookies of a real installation.
- **DMO-38** In demo mode, the window must start the name of each value in the browser with `demo-`.
- **DMO-11** Demo mode must not keep, show or send a server token of a real installation that a client gives.
- **DMO-12** If a CLI command reaches a server in demo mode, the CLI must show this before the result.

### The same product

- **DMO-13** In demo mode, the server must use the same program code for the server interface as in normal mode.
- **DMO-14** The sample controller must answer each operation of the server interface with a result or a defined error.
- **DMO-15** The server must examine each request in demo mode with the same rules for its contents as in normal mode.
- **DMO-16** The server must refuse sample data that does not agree with the form of the server interface.
- **DMO-17** In demo mode, the server must send each change of the state with revisions, as in normal mode.

### Operations

CLS-36 of Client state tells where the window shows the error of an unsupported operation.

- **DMO-18** If an operation reports a success, a subsequent read must show its effect until the end of the session.
- **DMO-19** For an unsupported operation, the sample controller must send the error `not-available-in-demo` and change nothing.
- **DMO-20** The message of this error must name the operation and tell that demo mode cannot do it.
- **DMO-21** When a person saves a file, the sample controller must keep the text and give it a new version.
- **DMO-22** If a file is different from the save version, the sample controller must refuse the write with a conflict.

### Terminals

- **DMO-23** The sample controller must send the input of a terminal only to the screen of that terminal.
- **DMO-24** The sample controller must keep a separate size and a separate output for each terminal.
- **DMO-25** If a person submits a command in a terminal, the terminal must show that no program runs in demo mode.
- **DMO-39** A terminal must show the characters that the person types before Enter.
- **DMO-26** The sample controller must not start a program on the machine for the input of a person.

### Sample data

- **DMO-27** The sample data must not contain a credential, a name, an address or a path of a real person.
- **DMO-40** The project must examine all recorded data with a secret scan, and a found secret must stop the release.
- **DMO-28** The sample data must contain each state of a workspace, of a host and of a task.
- **DMO-29** The sample data must contain each entry of table 2 of Navigation.
- **DMO-30** The sample data must contain a long name, an empty list, a failure and a value that is not known.
- **DMO-31** With a fixed clock and the changes switched off, two starts must give the same state.
- **DMO-32** A test must be able to cause a refusal, a delay and a loss of connection in the sample controller.

### The preview

- **DMO-33** The preview must show a sample page through the same preview proxy as in normal mode.
- **DMO-34** The sample page must not load data from a different machine.

## 6. Verification

Do the tests of the server interface in normal mode with a test engine, and in demo mode. Use the same tests for both.

| Requirement | Procedure |
| --- | --- |
| DMO-1 | Start demo mode on a machine without an engine and without a network. Open each page. |
| DMO-2 | List the addresses on which the process listens. Try to connect from a different machine. |
| DMO-3 | Start demo mode without a port. Read the port. |
| DMO-4 | Use port `4320` with a different program. Start demo mode. Look for the error and for no new port. |
| DMO-5 | Open the sign-in screen and each page, also at a width of 320 pixels. Look for the text about demo mode. |
| DMO-6 | Save a file, rename an agent and answer a question. Start demo mode again. Compare the state with the initial data. |
| DMO-7 | Record the file accesses of the process during a session. Make sure that no path of the real installation is in the record. |
| DMO-8 | Put test programs with the names of the engine, SSH and each harness on the path. Use each control. Make sure that no test program starts. |
| DMO-9 | Record the network connections of the process and of the browser. Look for addresses that are not loopback addresses. |
| DMO-10 | Sign in to a real installation at one port and stop it. Start demo mode at the same port. Compare the browser data before and after. |
| DMO-11 | Send the server token of a real installation. Search the output, the memory of the window and all new files for it. |
| DMO-12 | Send a CLI command to the server in demo mode. Read the first line of the output. |
| DMO-13, DMO-14, DMO-15 | Do the same tests of the server interface in both modes, with correct and incorrect requests. Compare the forms of the answers. |
| DMO-16 | Put one record with an incorrect form into the sample data. Look for the error at the start. |
| DMO-17 | Do the browser tests for CLS-1 to CLS-9 of Client state in demo mode. |
| DMO-18 | Do each operation that changes data. After each success, read the value in a second window. |
| DMO-19, DMO-20 | Do each unsupported operation. Compare the state before and after, and read the message. |
| DMO-21 | Save a file and close the window. Open the file in a new window. Compare the text and the version. |
| DMO-22 | Open one file in two windows. Save it in both. Look for the conflict in the second window. |
| DMO-23 | Open the terminals of three agents in three windows. Type in one of them. Compare the three screens. |
| DMO-24 | Change the size of one window. Compare the size and the output of the other terminals. |
| DMO-25, DMO-26 | Type a command and submit it. Read the terminal, and list the processes of the machine. |
| DMO-27 | Search the sample data with the secret scanner. Let a person read all names, addresses and paths. |
| DMO-28, DMO-29, DMO-30 | Compare the sample data with a list of all states, entries and special conditions. |
| DMO-31 | Set the clock and switch the changes off. Start demo mode two times. Compare the full states. |
| DMO-32 | Cause each of the three conditions from a browser test. Look for each one in the window. |
| DMO-33 | Open the preview and record the requests. Make sure that the preview proxy gets them. |
| DMO-34 | Open the sample page and record its requests. Look for addresses that are not loopback addresses. |
| DMO-35, DMO-37 | Start demo mode two times. Use the token of the first start at the second. Send calls and a WebSocket request without a token. Make sure that the server refuses all of them. |
| DMO-36 | Open the link that the command prints. Make sure that the window has access. Open it again in a different browser. Make sure that the sign-in screen shows a refusal. |
| DMO-38 | Use each page of demo mode. List the local storage and the cookies. Make sure that each name starts with `demo-`. |
| DMO-39 | Type 10 characters without Enter. Make sure that the terminal shows them and no message. Press Enter. Look for the message. |
| DMO-40 | Put a false key into the recorded data. Make sure that the scan finds it and that the release stops. |
