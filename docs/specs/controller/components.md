# Components

Domain: Controller
Identifier: CMP

## 1. Purpose

Mindhead uses three components so that an agent can continue when the person closes the window or stops the controller.
This specification gives the responsibilities of each component and the rules for their connections.

## 2. Scope

This specification includes:

- the responsibilities of the controller, the supervisor and the window
- server access and the start and end of connections
- the data that the window can keep in the browser
- the discovery of workspaces from container labels
- the protection of temporary containers on a shared host.

These subjects are in other specifications:

- commands to hosts and the link protocol, in TRN-1 and TRN-27 through TRN-42 of Transport
- container isolation and the workspace mounts, in ISO-1 through ISO-20 of Containers
- the nested engine, in NST-1 through NST-5 of Nested engine
- workspace network access, in EGR-1 through EGR-4 of Network access
- the delivery of text to an agent, in DLV-1 through DLV-4 of Delivery
- the storage of account data and secrets, in LGN-1 and LGN-2 of Logins
- store changes, in STO-1 through STO-11 of Store
- ownership, adoption and takeover, in STO-30 through STO-41 and STO-43 of Store
- workspace states and label permissions, in LFC-1 through LFC-4 and LFC-36 of Lifecycle
- the full state and later updates, in CLS-1 and CLS-2 of Client state.

For the assessment of a skill, refer to SKL-27 through SKL-39 of Skills.
For the values of the agent state, refer to AST-1 of Agent status.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| HTTP | The Hypertext Transfer Protocol. |
| CLI | The `mindhead` command on the machine of the person. |
| API | Application programming interface. It is the set of operations that a program gives to other programs. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| demo mode | The mode that uses sample data for the product. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| session storage | The browser storage that keeps values for one tab until that tab closes. |
| view preference | A choice of a person about the display, for example the width of a panel. |
| seen mark | The time at which a person last examined an agent in the window. |
| agent command | The `mindhead` command in a workspace. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| workspace status | The data from the supervisor about the agent, terminals, ports and repository. |
| active workspace | A workspace that is not archived and has a main container that runs. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| link | The data connection between the controller and one supervisor. |
| socket | A communication endpoint for a service. |
| Unix socket | A socket that processes on the same system can open by path. |
| store | The database in which the controller keeps its records. |
| record | One item in the store, with a kind and an identifier. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| label | A name and a value that the engine keeps on a container. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| owner | The one controller that has permission to control a workspace. |
| controller identifier | The value that identifies one controller and its store. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task prompt | The first text that an agent gets. It gives the task. |
| room | A temporary container for sign-in or renewal. |
| assessment container | A temporary container for the assessment of a skill. |
| skill | A separate set of instructions and files for a specific operation. |
| repository | The git repository of the workspace, in `/workspace`. |
| full state | A complete copy of the state that the server sends to a window. |
| revision | A value that identifies a version of the state. |
| update | A message with the changes between two revisions. |
| task | A unit of work for an agent. |
| terminal | The text interface that gives input to a program and shows its output. |
| login | A credential for an account, or a set of credential files for a project. |
| control character | A character that can change how a terminal or display shows text. |
| nested engine | The rootless Podman service of one workspace. |
| loopback address | The address of the local network interface in a network namespace. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. |
| engine command | One call of the engine program on a host. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| base commit | The commit from which the branch of a workspace starts. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |

## 4. Concepts

### Components and data

The controller runs on the machine of the person.
It uses an engine on that machine or on a remote host to operate each workspace.
The store keeps a record for each host, project and workspace across controller restarts.
The controller keeps the secrets and logins apart from these records, on the same machine.
The mirror has its own copy of the commits and branches of a project.
A push from the mirror uses the access of the person on the machine of the controller.

The supervisor runs in the main container on the host.
It owns the terminals and their processes, so a break in a connection does not end the agent.
A terminal attachment gives a client the current screen and then the new output.
The process and its screen stay with the supervisor after the last client detaches.
The engine restart policy `unless-stopped` lets the engine restart the main container after a restart of the engine.
An explicit stop keeps the main container stopped.

The window runs in a browser tab.
It moves input from the person to the server and displays state from the server.
The full state gives the window a complete view before updates apply changes to that view.
The browser can keep view preferences in local storage for a later tab on the same site.
It can also keep text that the person typed but did not send, so that a reload does not delete this text.
A seen mark is different. It must be the same in each browser of the person, thus the store of the controller keeps it.

### Server access

The server runs in the controller process and serves the window and the CLI.
It accepts API requests over HTTP. It uses WebSockets for state and terminal data.
The default listen address is the loopback address `127.0.0.1`, and the default port is `4310`.
THR-36 of Threat model gives the rule for a listen address that is not a loopback address.
Demo mode uses sample data and has no connection to a real controller.
A page or a program on the same machine can try to use demo mode without a permission.
Thus demo mode has a server token of its own, and the rules for the server token are the same as in normal mode.
The start command of demo mode prints a sign-in link with a sign-in code of the demo server. Demo mode gives the details.

The server token identifies a client with access to the operations of the controller.
The controller keeps the token in private configuration data so a window can reconnect after a restart.
The server also puts its address and token in the server contact file for the local CLI.
API requests carry the token in the `Authorization` header with the prefix `Bearer `.
For a WebSocket, the client offers `mindhead` and then the token as the two subprotocol values.

A sign-in link carries a sign-in code in its `#code=` fragment. This also applies to demo mode.
The code gives access for one exchange, so the link contains no server token.
The CLI can get a new code through an authenticated call to `login.code`.
The browser sends the code to `POST /login` and gets the token if the code is valid.
The window keeps the token for a reload of its tab. The local storage keeps its values after the tab closes, thus the token does not go there.
The server can refuse a request without any change to the process or the other connections.

### Link and agent requests

The controller uses the standard input and output of an engine command to open the link.
The command connects the controller to the supervisor without a network port in the workspace.
The link carries requests in both directions and also carries status notices and terminal data.
The controller first sends `hello` to get a report from the supervisor.
The report includes the workspace name and the initial workspace status.

Workspace status has data about these items:

- the agent and its state
- the terminals and their sizes
- the ports with services that listen
- the changes in the repository.

The Unix socket at `/run/mindhead/guest.sock` gives the agent command a local path to the supervisor.
For an operation that needs the controller, the supervisor sends an agent request over the link to the owner.
If the link is down, the supervisor waits for the owner to connect before it sends the request.

The agent can change the workspace status that the controller receives.
The controller checks data types and ranges.
It drops invalid entries. It also removes the control characters of DLV-38 of Delivery from status messages.
The controller uses `unknown` for an agent state that it does not know.
It omits a port of `0` from the port list.

### Discovery and ownership

The engine keeps labels on containers even if the controller stops or loses its store.
The label `mindhead.managed=1` identifies containers that Mindhead manages.
A main container has `mindhead.role=workspace` and a workspace identifier in `mindhead.workspace`.
The `mindhead.config` label contains the workspace and project data for discovery.
The project data identifies the repository source, and the workspace data identifies the branch, base commit and harness.

These checks identify data that a controller can use for discovery:

- A workspace or project identifier has 6 to 32 characters from `a-z` and `0-9`.
- The workspace identifier in `mindhead.config` agrees with `mindhead.workspace`.
- The project source has one of these forms:
  - an absolute path without a null character or newline
  - a git URL with a scheme from this list and a nonempty part after `://` without white space:
    - `http`
    - `https`
    - `ssh`
    - `git`
  - an SSH source of the form `user@host:path` with no white space.
- A workspace name has 1 to 40 lowercase letters, digits or hyphens.
- A workspace name starts and ends with a letter or digit and has no adjacent hyphens.
- A branch name starts with a letter, digit or underscore and has at most 201 characters.
- The other branch characters are letters, digits or characters from `_./-`.
- The branch name contains none of `..`, `//` or `/.`, and ends in neither `/` nor `.`.
- No part of the branch name ends in `.lock`.
- A base commit has 40 to 64 lowercase hexadecimal digits.
- The controller knows the harness.

Adoption gives the controller a local record for a workspace that it finds.
An active workspace can have a different owner, whose permission does not come from the configuration label.
A takeover transfers control to a new owner.
A room or assessment container is temporary and belongs to the controller that makes it.
The controller identifier lets a controller distinguish its temporary containers from those of other controllers on the same host.

## 5. Requirements

### The controller

- **CMP-1** The controller must keep the records of hosts, projects and workspaces in its store.
- **CMP-2** The controller must keep the secrets and logins of the person on the machine of the person.
- **CMP-3** The controller must push project branches to the origin from its mirror.
- **CMP-4** Outside demo mode, the server must send each valid API call other than `login.code` to the controller.

### The supervisor

- **CMP-5** The supervisor must own the terminals of its workspace and their processes.
- **CMP-6** When the controller attaches to a terminal, the supervisor must send the current screen.
- **CMP-7** The supervisor must send each change in workspace status to the controller.
- **CMP-8** The supervisor must listen for connections on the Unix socket `/run/mindhead/guest.sock`.
- **CMP-9** The agent command must send its requests to the supervisor through the Unix socket of CMP-8.
- **CMP-10** The controller must apply the workspace status checks in section 4 before it uses data from a supervisor.

### The window and the server

- **CMP-11** If the person gives no listen address, the server must listen only on `127.0.0.1`.
- **CMP-12** The server must refuse an API call without the correct server token.
- **CMP-13** The server must refuse a WebSocket without the correct server token.
- **CMP-14** The server must accept each sign-in code at most one time and only for 10 minutes after issue.
- **CMP-16** The window must get the state of hosts, projects and workspaces from the server.
- **CMP-17** The window must keep its view preferences in the local storage of the browser.
- **CMP-40** In the local storage, the window must keep only view preferences and text that the person did not send.
- **CMP-43** The window must keep the server token only in the session storage of its tab.
- **CMP-41** The controller must keep the seen marks in its store.
- **CMP-37** The server must refuse API and WebSocket access if its token is absent or empty.
- **CMP-38** The server must continue to serve other requests after an error in one request.
- **CMP-42** At each start of demo mode, the server must make a new server token for that start only.

The number CMP-15 is out of use. CLS-1 and CLS-2 of Client state give the rules for the full state and the updates.
STO-42 of Store gives the rule for a fault in one record.

### Start of connections

- **CMP-18** The controller must start each link.
- **CMP-19** On an open link, the controller and the supervisor must each accept requests from the other.
- **CMP-20** The window must start each of its connections to the server.
- **CMP-21** The CLI must read the address and the server token from the server contact file.
- **CMP-22** If the owner does not connect in 15 seconds, the supervisor must return an error to the agent command.

TRN-36 of Transport limits the supervisor requests that CMP-19 lets the controller accept.

### Loss of connections

- **CMP-23** When the controller stops, it must not stop the workspaces.
- **CMP-24** When a link closes, the supervisor must keep the terminals and their processes.
- **CMP-25** When a window closes a terminal socket, the controller must not end the terminal.
- **CMP-26** When a link opens again, the controller must attach each terminal that a client still uses.
- **CMP-27** The controller must create the main container with the restart policy `unless-stopped`.

### Discovery of workspaces

STO-37, STO-40, STO-41 and STO-43 of Store give the rules for adoption and control.
LFC-36 of Lifecycle limits the project values that the controller takes from label data.
The numbers CMP-31 and CMP-33 are out of use.

- **CMP-28** The controller must put the workspace and project data for discovery in the `mindhead.config` label of the main container.
- **CMP-29** The controller must not put the task prompt in the `mindhead.config` label.
- **CMP-30** When a host comes online, the controller must list the containers with `mindhead.managed=1`.
- **CMP-32** The controller must refuse adoption if the label data does not pass the discovery checks in section 4.
- **CMP-34** The controller must not use adoption to give a project a second orchestrator.
- **CMP-35** After takeover of an adopted workspace, the controller must accept a valid, unused name from the first `hello` response.
- **CMP-36** When a host comes online, the controller must connect to each active workspace under its control on that host.

### Temporary containers

- **CMP-39** The controller must remove a room or assessment container only if it knows that it owns the container.

## 6. Verification

Use a temporary store and a host for tests. Use a real controller.

| Requirement | Procedure |
| --- | --- |
| CMP-1 | Add a host and a project. Create a workspace. Restart the controller. Make sure that all three records remain. |
| CMP-2 | Save a login and a secret for a project on a remote host. Make sure that the controller keeps the originals locally. |
| CMP-3 | Give a project a writable git origin. Publish a branch from a workspace. Make sure that the push comes from the mirror and updates the branch at the origin. |
| CMP-4 | Record calls to the controller. Send a valid API call for each method. Make sure that the controller gets each call except `login.code`. |
| CMP-5 | Open a terminal. Start a process in it. Examine the processes in the main container. Make sure that the supervisor owns the terminal and its process. |
| CMP-6 | Put text on a terminal screen before a client attaches. Attach the client. Make sure that the text appears without new terminal output. |
| CMP-7 | Change each type of workspace status in turn. Make sure that each change reaches the controller. |
| CMP-8 | Examine the Unix sockets in the main container. Make sure that the supervisor listens at `/run/mindhead/guest.sock`. |
| CMP-9 | Record the socket connections from an agent command. Run a command that needs the controller. Make sure that it sends the request through the Unix socket of CMP-8. |
| CMP-10 | Send a status report with an unknown agent state. Include the control character `U+0007` in a message. Include a port of `0`. Make sure that the controller uses `unknown`. Make sure that it omits the control character and the port. |
| CMP-11 | Start the server without a listen address. Examine its listen sockets. Make sure that it listens only on `127.0.0.1`. |
| CMP-12, CMP-13 | Send an API request and start a WebSocket with the correct token. Repeat with an incorrect token and with no token. Make sure that only the two requests with the correct token succeed. Do the procedure again in demo mode. |
| CMP-14 | Exchange a fresh sign-in code for the token. Use the same code again. Issue a second code. Use it after 10 minutes. Make sure that only the first exchange succeeds. |
| CMP-16 | Open a new browser session. Make a host, project and workspace available through the server. Make sure that all three appear in the window. |
| CMP-17 | Change a view preference. Make sure that the browser stores the value in local storage. Close the tab. Open a new tab on the same site. Make sure that the preference stays. |
| CMP-40 | Use each page of the window. Type text and do not send it. Change a view preference. Read the local storage. Make sure that it contains only view preferences and the text. |
| CMP-43 | Sign in and read the local storage, the cookies and the session storage. Make sure that only the session storage has the server token. Reload the page. Make sure that the window stays signed in. Open a new tab. Make sure that it shows the sign-in screen. |
| CMP-41 | Examine the result of an agent in one browser. Restart the controller. Open the window in a different browser. Make sure that the seen mark has the same time there. |
| CMP-18, CMP-19 | Record both ends of a new link. Make sure that only the controller starts the link. Send a request in each direction. Make sure that each receiver accepts the request. |
| CMP-20 | Open a window with no connections. Record its API and WebSocket connections. Make sure that the window starts each connection. |
| CMP-21 | Start the server on a port other than the default. Run an authenticated CLI command. Make sure that the command uses the address and token from the server contact file. |
| CMP-22 | Leave the supervisor up with no owner connection. Start an agent command that needs the owner. Make sure that the supervisor returns an error when the 15-second wait ends. |
| CMP-23 | Start a workspace. Record the container identifier and the process identifier of the agent. Stop the controller. Make sure that the same container and agent process continue to run. |
| CMP-24 | Break the link with a process active in a terminal. Connect again. Make sure that the same terminal and process still run. |
| CMP-25 | Close the terminal socket in one window with a process active in the terminal. Attach to the same terminal from another window. Make sure that the same process still runs. |
| CMP-26 | Break the link with a client still attached to a terminal. Restore the link. Make sure that the same client receives the screen and new output without a new attach request. |
| CMP-27 | Create a workspace. Read the restart policy of its main container from the engine. Make sure that the value is `unless-stopped`. |
| CMP-28, CMP-29 | Create a workspace with a unique task prompt. Read `mindhead.config` from its main container. Make sure that it contains workspace and project data and omits the task prompt. |
| CMP-30 | Connect a host with managed containers and unrelated containers. Record the list command. Make sure that it selects containers with `mindhead.managed=1`. |
| CMP-32 | Start with valid labels for an unknown workspace. Repeat with one discovery check invalid at a time. Make sure that each invalid case produces no workspace record. |
| CMP-34 | Give a project with an orchestrator a label for a second orchestrator. Do adoption. Make sure that the project still has only one orchestrator. |
| CMP-35 | Adopt a workspace. Do a takeover. Give its first `hello` response a valid, unused name. Make sure that the controller uses the name. Repeat with an invalid name and with a name in use. Make sure that the controller keeps the name from its record in both cases. |
| CMP-36 | Use a host with workspaces of two owners. Include active workspaces of each owner. Include an archived workspace and a stopped workspace. Bring the host online. Make sure that the controller opens links only to the active workspaces under its control. |
| CMP-37 | Start the server with absent token data. Repeat with empty token data. On each run, try an API request and a WebSocket without a token and with an empty token. Make sure that none succeeds. Do the procedure again in demo mode. |
| CMP-38 | Cause an error during one API request. Repeat for a WebSocket request. After each error, send a valid request on a separate connection. Make sure that the same process serves it. |
| CMP-42 | Start demo mode two times. Record the two server tokens. Make sure that they are different from each other and from the server token of a real installation. Send a request with the first token to the second server. Make sure that the server refuses it. |
| CMP-39 | On one host, make a room and an assessment container from each of two controllers. Make the second controller do cleanup. Make sure that both containers of the first controller remain. Repeat with ownership data absent. Make sure that the container with no ownership data also remains. |
