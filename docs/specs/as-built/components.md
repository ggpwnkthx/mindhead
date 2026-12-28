# The controller, the supervisor and the window

Group: As-built
Identifier: CMP

## 1. Purpose

Mindhead has three components that run at different places and end at different times.
This specification tells you the responsibilities of each component and the limits between them.
It also tells you how the agents continue without a controller or a window.

## 2. Scope

This specification includes:

- the responsibilities of the controller, the supervisor and the window
- the component that can start a connection to each other component
- the behavior when the controller or the window goes away
- the discovery of workspaces from container labels.

These subjects are in other specifications:

- commands to an engine and the frame protocol: `as-built/transport.md`
- containers and the audit: `as-built/isolation.md`
- the nested engine: `as-built/nested-engine.md`
- network access: `as-built/egress.md`
- the delivery of text to an agent: `as-built/delivery.md`
- logins: `as-built/logins.md`
- the internal structure of the store, and the owner of a workspace: `target/store.md`
- the states of a workspace: `target/lifecycle.md`
- the state in the window: `target/client-state.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| CLI | The `mindhead` command on the machine of the person. |
| agent command | The `mindhead` command in a workspace. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| link | The data connection between the controller and one supervisor. |
| store | The database in which the controller keeps its records. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| label | A name and a value that the engine keeps on a container. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| room | A temporary container for sign-in or renewal. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| lease | An ownership that ends at a specified time if the owner does not renew it. |
| repository | The git repository of the workspace, in `/workspace`. |
| full state | A complete copy of the state that the server sends to a window. |

## 4. Requirements

### The controller

- **CMP-1** The controller must keep the records of hosts, projects and workspaces in its store.
- **CMP-2** The controller must keep the secrets and logins of the person on the machine of the person.
- **CMP-3** The controller must push project branches to the origin from its mirror.
- **CMP-4** For each API method other than `login.code`, the server must call the controller.

### The supervisor

- **CMP-5** The supervisor must own the terminals of its workspace and their processes.
- **CMP-6** When a controller attaches to a terminal, the supervisor must send the current screen.
- **CMP-7** The supervisor must send changes of agent status, terminals, ports and repository to the controller.
- **CMP-8** The supervisor must listen for connections on the Unix socket `/run/mindhead/guest.sock`.
- **CMP-9** The agent command must send its requests to the supervisor through this socket.
- **CMP-10** The controller must clean the status data from a supervisor before it uses the data.

### The window and the server

- **CMP-11** If the person gives no listen address, the server must listen only on `127.0.0.1`.
- **CMP-12** Outside demo mode, the server must refuse an API call without the correct token.
- **CMP-13** Outside demo mode, the server must refuse a WebSocket without the correct token.
- **CMP-14** A sign-in code must work only one time and for a maximum of 10 minutes.
- **CMP-15** The server must send the full state when a window connects and after each state change.
- **CMP-16** The window must get the state of hosts, projects and workspaces from the server.
- **CMP-17** The window must keep its view preferences in the local storage of the browser.

### Which component starts a connection

- **CMP-18** The controller must start each link, and the supervisor must not start one.
- **CMP-19** On an open link, the controller and the supervisor must each be able to send requests.
- **CMP-20** The window must start each connection to the server.
- **CMP-21** The CLI must read the address and token of a server from `server.json`.
- **CMP-22** If no controller connects in 15 seconds, the supervisor must fail the agent command.

### The controller or the window goes away

- **CMP-23** When the controller stops, it must not stop the workspaces.
- **CMP-24** When a link closes, the supervisor must keep the terminals and their processes.
- **CMP-25** When a window closes a terminal socket, the controller must not end the terminal.
- **CMP-26** When a link opens again, the controller must attach again each terminal that a client uses.
- **CMP-27** The controller must create the main container with the restart policy `unless-stopped`.

### Discovery of workspaces

- **CMP-28** The controller must write the workspace record and the project record in a label of the main container.
- **CMP-29** The controller must not write the task prompt in that label.
- **CMP-30** When a host comes online, the controller must list the containers with `mindhead.managed=1`.
- **CMP-31** If a main container has no record in the store, the controller must adopt it from its label.
- **CMP-32** If a label does not pass the checks, the controller must not adopt the workspace.
- **CMP-33** The controller must not let a label of an unknown project set the publish mode `allow`.
- **CMP-34** The controller must not give an adopted project a second orchestrator.
- **CMP-35** At the first `hello` after adoption, the controller must take a valid, unused name from the supervisor.
- **CMP-36** When a host comes online, the controller must connect to its active workspaces.

The label is `mindhead.config`.
The checks include the identifiers, the project source, the name, the branch, the base commit and the harness.
An active workspace in CMP-36 is not archived, and its main container runs.
For a workspace in the store, adoption does not occur.

## 5. Verification

| Requirement | Test |
| --- | --- |
| CMP-1 | `tests/e2e/lifecycle.test.ts:509` shows that tasks stay after a restart |
| CMP-2 | No test |
| CMP-3 | No test |
| CMP-4 | `tests/unit/server.test.ts:43` |
| CMP-5 | No test |
| CMP-6 | `tests/e2e/lifecycle.test.ts:332` |
| CMP-7 | No test |
| CMP-8 | No test |
| CMP-9 | `tests/e2e/lifecycle.test.ts:353` |
| CMP-10 | `tests/unit/misc.test.ts:156` |
| CMP-11 | No test |
| CMP-12 | `tests/unit/server.test.ts:36` |
| CMP-13 | No test |
| CMP-14 | `tests/unit/server.test.ts:41` shows the single use. No test for the time limit. |
| CMP-15 | No test |
| CMP-16 | No test |
| CMP-17 | No test |
| CMP-18 | No test |
| CMP-19 | `tests/e2e/lifecycle.test.ts:353` |
| CMP-20 | No test |
| CMP-21 | No test |
| CMP-22 | No test |
| CMP-23 | `tests/e2e/lifecycle.test.ts:279` |
| CMP-24 | `tests/e2e/lifecycle.test.ts:509` |
| CMP-25 | `tests/e2e/lifecycle.test.ts:332` shows that output stays whole after a detach |
| CMP-26 | No test |
| CMP-27 | No test |
| CMP-28 | No test |
| CMP-29 | No test |
| CMP-30 | No test |
| CMP-31 | No test |
| CMP-32 | No test |
| CMP-33 | No test |
| CMP-34 | No test |
| CMP-35 | No test |
| CMP-36 | No test |

## 6. Sources

| Requirement | Source |
| --- | --- |
| CMP-1 | `src/core/controller.ts:49`, `src/core/store.ts:88` |
| CMP-2 | `src/core/store.ts:166`, `src/core/logins.ts:168` |
| CMP-3 | `src/core/controller.ts:450` |
| CMP-4 | `src/server/server.ts:68`, `src/server/server.ts:131` |
| CMP-5 | `src/guest/supervisor.ts:87`, `src/guest/main.ts:8` |
| CMP-6 | `src/guest/supervisor.ts:523` |
| CMP-7 | `src/guest/supervisor.ts:97`, `src/guest/supervisor.ts:198`, `src/guest/supervisor.ts:242` |
| CMP-8 | `src/guest/supervisor.ts:37`, `src/guest/supervisor.ts:181` |
| CMP-9 | `src/guest/cli.ts:113`, `src/guest/supervisor.ts:368` |
| CMP-10 | `src/core/link.ts:258`, `src/core/link.ts:320` |
| CMP-11 | `src/server/server.ts:78` |
| CMP-12 | `src/server/server.ts:121` |
| CMP-13 | `src/server/server.ts:111` |
| CMP-14 | `src/server/server.ts:84`, `src/server/server.ts:101` |
| CMP-15 | `src/server/server.ts:172`, `src/core/controller.ts:207` |
| CMP-16 | `src/web/store.ts:159` |
| CMP-17 | `src/web/store.ts:15` |
| CMP-18 | `src/core/link.ts:215`, `src/guest/supervisor.ts:181` |
| CMP-19 | `src/core/link.ts:231`, `src/guest/supervisor.ts:464` |
| CMP-20 | `src/server/server.ts:97` |
| CMP-21 | `src/cli/main.ts:187`, `src/server/server.ts:201` |
| CMP-22 | `src/guest/supervisor.ts:464` |
| CMP-23 | `src/core/controller.ts:102`, `src/core/workspaces.ts:1534` |
| CMP-24 | `src/guest/supervisor.ts:75`, `src/guest/supervisor.ts:192` |
| CMP-25 | `src/server/server.ts:163`, `src/core/link.ts:153` |
| CMP-26 | `src/core/link.ts:281` |
| CMP-27 | `src/engine/engine.ts:55` |
| CMP-28 | `src/core/workspaces.ts:545` |
| CMP-29 | `src/core/workspaces.ts:536` |
| CMP-30 | `src/core/workspaces.ts:716`, `src/engine/engine.ts:86` |
| CMP-31 | `src/core/workspaces.ts:718`, `src/core/workspaces.ts:766` |
| CMP-32 | `src/core/workspaces.ts:769`, `src/core/workspaces.ts:785` |
| CMP-33 | `src/core/workspaces.ts:777` |
| CMP-34 | `src/core/workspaces.ts:780` |
| CMP-35 | `src/core/workspaces.ts:613` |
| CMP-36 | `src/core/workspaces.ts:740` |

## 7. Open items

- **Two controllers have no owner or lease for a workspace.**
  Each controller adopts a workspace that it does not know, at `src/core/workspaces.ts:718`.
  Each controller then connects to it, at `src/core/workspaces.ts:747`.
  There is no lease and no examination of the owner in `src/core/workspaces.ts:713` or `src/core/workspaces.ts:766`.
  The supervisor sends events to all controllers, at `src/guest/supervisor.ts:242`.
  It sends agent requests to the last controller that connected, at `src/guest/supervisor.ts:467`.
  See `target/store.md`.
- **A second controller removes temporary containers of the first controller.**
  It removes each room and each assessment container that it does not know.
  The locations are `src/core/logins.ts:711` and `src/core/assessments.ts:310`.
- **The server has no process-level error handler.**
  The code has no handler for `uncaughtException` or `unhandledRejection`.
  The server command handles only `SIGINT` and `SIGTERM`, at `src/cli/main.ts:337`.
- **An empty token file sets authentication to off.**
  The server uses the content of the file for the token, at `src/server/server.ts:56`.
  An empty token is equal to an absent token in the comparison, at `src/server/server.ts:74`.
  A person who can reach the port can then use the API and the WebSockets.
