# Server interface

Domain: Interfaces
Identifier: API

## 1. Purpose

The window and the CLI share one server. Each client needs to know which operations are safe after a lost connection.

## 2. Scope

This specification covers the live protocol outside demo mode.
Components covers access rights. Client state covers recovery and display.
Store covers durable changes. Demo mode covers sample data.
No specification gives every parameter of each application method.

## 3. Terms

| Term | Definition |
| --- | --- |
| API | Application programming interface. It is the set of operations that a program gives to other programs. |
| API version | A number that identifies one contract between the server and a client. |
| HTTP | The Hypertext Transfer Protocol. |
| JSON | JavaScript Object Notation, a text format for data. |
| method | The name of an operation in a request. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| CLI | The `mindhead` command on the machine of the person. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| server contact file | A private file in the state directory of the controller that contains the address and the server token. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| web origin | The scheme, the host name and the port of an address together. A browser keeps pages of different web origins apart. |
| workspace | The containers, the volumes and the network of one agent. |
| state connection | The connection that carries state from the server to a window. |
| revision | A value that identifies a version of the state. |
| full state | A complete copy of the state that the server sends to a window. |
| update | A message with the changes between two revisions. |
| recovery point | A revision that the server identifies for the window to reach after a loss of continuity. |
| terminal | The text interface that gives input to a program and shows its output. |
| terminal connection | The connection that carries data between the terminal view and the server. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| MiB | A mebibyte, or 1048576 bytes. |
| record | One item in the store, with a kind and an identifier. |
| preview | The part of the window that shows a port of a workspace. |
| store | The database in which the controller keeps its records. |
| report | The message in which an agent gives its result. |
| link | The data connection between the controller and one supervisor. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| credential | Data that gives a program access to a service. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| loopback address | The address of the local network interface in a network namespace. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of an engine or an external system is. |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. |
| demo mode | The mode that uses sample data for the product. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |

## 4. Concepts

### Entry and credentials

The default address is `http://127.0.0.1:4310` under CMP-11 of Components.
`GET /health` identifies the service without access to data.
The server generates its token from 32 random bytes and each code from 18 random bytes.
The text form uses `base64url` without `=` characters.

The CLI gets credentials under CMP-21 of Components.
CMP-12 to CMP-14 and CMP-37 of Components give the rules for the token and the single exchange in 10 minutes.

| Route | Input | Success |
| --- | --- | --- |
| `POST /api/login.code` | Authenticated empty object | `{"result":{"code":"..."}}` |
| `POST /login` | `{"code":"..."}` from the address fragment `#code=...` | `{"token":"..."}` |
| `POST /api/<method>` | JSON object of parameters, for example `{}` for `state` | `{"result":...}` |
| `/ws/events` | WebSocket request | State connection |
| `/ws/terminal?workspace=<id>&terminal=<id>` | WebSocket request | Terminal connection |

The HTTP header is `Authorization: Bearer <token>` for API calls.
A WebSocket offers `mindhead` and the token in that order in `Sec-WebSocket-Protocol`.
Only `mindhead` identifies the protocol. An address fragment stays in the browser.

The server knows its permitted web origins from the addresses for the window.
The `Host` header identifies the destination. The `Origin` header identifies the page that started a browser operation.
A preview has a different web origin. A native CLI can omit `Origin`.
An absent `Origin` gives no proof of identity.

A preflight is a browser check for cross-site permission before a call.
A form submission can reach the server even if the browser cannot read the answer.
A body limit counts bytes before JSON conversion. A rate limit counts calls in an interval.
The output backlog is the number of bytes that wait for transmission.

### Calls and errors

A successful call without data gives `null` in `result`.
An error has an `error` text and a stable code. Its result type distinguishes refusal from an unknown effect.
One HTTP exchange pairs a call with its answer.

An operation identifier stays with the action across exchanges.
A change here is an application call that alters controller or workspace data.
The code exchange and terminal byte streams have separate rules.
A repeat can find an incomplete operation after a crash. Only a check of its effect can settle it.

| HTTP status | Meaning |
| --- | --- |
| `200` | Success |
| `400` | Invalid parameters or JSON |
| `401` | Invalid credentials or code |
| `403` | Forbidden source or destination |
| `404` | Unknown route or method |
| `405` | Incorrect HTTP verb |
| `409` | Conflict with a revision or operation identifier |
| `413` | Body above the size limit |
| `429` | Rate above the limit |
| `500` | Application failure, or a result that is not known after the start of the operation |

An error response can describe an application failure or a result that is not known after the start of the operation.
In either case, the result type and the operation identifier let the client select a safe next step.

### Compatibility and streams

An API version covers the calls and both WebSocket formats.
The client and server can support different sets of versions. Their intersection gives the safe choices.
Optional fields add information without a change to the effect of an operation.

CLS-1 to CLS-7 of Client state give the initial full state and the rules for updates.
The initial message has `type` equal to `state`. Each update identifies objects by kind and identifier.
The actions are addition, replacement and deletion. An explicit delete differs from an unchanged object. The recovery point tells the client when its copy is current again.

A notice with `type` equal to `announce` has no authority to change that copy.

A terminal connection carries binary input and output. Text messages carry JSON controls.
A `reset` contains the terminal screen in `snapshot` with `cols` and `rows`.
A resize from the client contains `cols` and `rows`.

A new connection starts a new stream. An old keystroke can answer an unrelated prompt.
CLS-19 to CLS-23 of Client state cover input controls. CMP-25 of Components covers disconnection.

## 5. Requirements

### Access

- **API-1** The server must use port `4310` by default and answer `GET /health` with only `mindhead`.
- **API-2** The client must use the credential forms in section 4 for each connection and call.
- **API-3** The server must implement the two code routes in section 4 with the stated JSON forms.
- **API-4** After sign-in, the window must remove the code from the browser history before it loads other resources.
- **API-5** The server must select only `mindhead` in a successful WebSocket handshake.
- **API-6** The server must refuse a request if its `Host`, or an `Origin` that it contains, is not a permitted address.
- **API-7** The server must not send a header that lets a page of a different web origin read an answer.
- **API-8** If the server cannot examine the addresses, it must refuse protected routes and the exchange of a code.
- **API-9** The server must tell the client not to cache an answer that contains the token or a code.

### Calls

- **API-10** The server must accept only `POST` with an `application/json` object on API routes.
- **API-11** Before the server starts an operation, it must examine the method and its parameters.
- **API-12** For each API call, the server must return a status of the status table and either `result` or `error`.
- **API-14** If an answer is lost or not correct, the client must record the result as not known.
- **API-15** The controller must record each change with its operation identifier before it starts, and the result after it ends.
- **API-16** For a repeated change, the controller must return the recorded result or examine the effect, without a second effect.
- **API-17** The controller must refuse an operation identifier that a different method or different parameters used.
- **API-18** The server must send text from outside only in data fields that name its source.

### Versions

- **API-19** The client and the server must agree on one API version before the first operation or terminal data.
- **API-20** Without a common API version, the server must refuse operations and name the versions that it supports.
- **API-21** Each receiver must ignore an unknown optional field and refuse an unknown mandatory function before it starts an operation.

### State

- **API-22** For each state connection, the client must send its last complete revision or tell that it has none.
- **API-23** The server must put the revision in each `state` message and the action for each object in each update.
- **API-24** After a new connection, the server must identify a recovery point.
- **API-25** If the state history starts again, the server must make this visible in the revision.
- **API-26** When the client gets `announce`, it must not change its state revision.

### Terminals

- **API-27** The server must connect each terminal connection to exactly one terminal of one workspace.
- **API-28** On each new terminal connection, the server must send a `reset` before the terminal output.
- **API-29** The server must send input and correct dimensions only to the terminal of that connection.
- **API-30** If terminal input fails, the server must close that connection and not send the input again.

### Capacity

- **API-31** The server must refuse a request body above 64 MiB, also without a length header.
- **API-32** For a message above 4 MiB or a backlog above 32 MiB, the server must close only that WebSocket.
- **API-33** Above the approved request rate, the server must refuse the call and give the time for a new try.

### Credential generation

- **API-34** The server must make each token and each code with the random bytes and the text format of section 4.
- **API-35** If the server cannot read the server token, it must refuse the sign-in and not make a new token.
- **API-36** The server must refuse two credential headers or an incorrect one before it compares the server token.

### Change results

- **API-37** The client must send an operation identifier with each change and keep it until the result is known.
- **API-38** After the start of a change, the server must tell a failure apart from a result that is not known.
- **API-39** The server must refuse a change that has no operation identifier.

DGN-19 and DGN-24 of Diagnostics give the fields of an error. DGN-5 of Diagnostics keeps credentials out of the logs.
The number API-13 is out of use.

## 6. Verification

Use an isolated server with a recorded controller and a browser.
Use valid credentials except for access checks. Repeat the access checks on both WebSocket routes.

| Requirement | Procedure |
| --- | --- |
| API-1 | Start without options. Read the public route on that port. Expect only the product name. |
| API-2 | Capture a CLI call and both browser upgrades. Expect the stated headers without a token in any address. |
| API-3 | Request a code. Exchange it. Expect the token in the stated field. Repeat at the same time with one fresh code. Expect one success. |
| API-4 | Open a code link. Examine history and subsequent requests. Expect no code. |
| API-5 | Offer both values. Expect only the protocol name in the answer header. |
| API-6 | Use a valid token. Change each header separately on calls and upgrades. Expect `403` even from a preview. |
| API-7 | Send a cross-site preflight and a form submission to `/login`. Expect no access grant or code use. |
| API-8 | Make the address list unreadable. Expect no exchange or access. Restore it. Expect authenticated CLI access without `Origin`. |
| API-9 | Exchange a code. Read the headers of the answer. Expect `Cache-Control: no-store`. |
| API-10 | Send a list and a form. Expect that no operation starts. Repeat with an empty object for `state`. Expect success. |
| API-11 | Supply an unknown method and a wrong field type separately. Expect no controller call. |
| API-12 | Induce each listed outcome. Expect the stated status and only the correct field. |
| API-14 | Cut a change answer in half. Expect a result that is not known without a second action. |
| API-15 | Stop before the start of the operation and after completion separately. Expect an intention first and an outcome second in the store. |
| API-16 | Lose a creation answer. Restart the controller. Repeat the call. Expect one workspace and its original identifier. |
| API-17 | Change the target on a retry. Expect `409` without a change. |
| API-18 | Put a delete instruction in a report. Expect a source and literal text without deletion. |
| API-19 | Connect different releases with one common version. Expect that version before the first operation. |
| API-20 | Offer disjoint sets and then no version. Expect refusal and upgrade information. |
| API-21 | Add an optional description. Expect success. Add an unknown mandatory condition. Expect no action. |
| API-22 | Open a fresh window. Reconnect after an update. Expect no revision first and the last complete revision second. |
| API-23 | Add an object. Change it. Delete it. Expect a numbered baseline and three distinct operations with the same identifier. |
| API-24 | Disconnect at a known revision. Change two records. Reconnect. Expect the revision after both changes as the recovery point. |
| API-25 | Replace the store with another copy at the same number. Reconnect. Expect a new baseline. |
| API-26 | Send a notice with a false revision. Expect no revision change. |
| API-27 | Mix identifiers of different workspaces. Expect refusal. Try an unknown socket route. Expect refusal. |
| API-28 | Attach twice to an active shell. Expect its screen and dimensions before new output each time. |
| API-29 | Use two shells. Type and resize in one. Expect changes there alone. Send negative dimensions. Expect no resize. |
| API-30 | Break the link during input. Expect disconnection and no duplicate input on recovery. |
| API-31 | Send a valid body of 64 MiB in parts. Expect that the operation starts. Add one byte. Expect `413`. |
| API-32 | Reach each limit separately. Expect an open connection. Add one byte. Expect only that connection to close. |
| API-33 | Reach the approved rate. Expect success. Send one more call. Expect `429` with `Retry-After`. Retry after that interval. Expect success. |
| API-34 | Record random source calls at first start and code issue. Expect 32 and 18 bytes respectively. Decode both values. Expect the original bytes. |
| API-35 | Deny access to a valid token file. Start the server. Expect no sign-in and unchanged file contents. |
| API-36 | Send a raw token without `Bearer`. Repeat with duplicate headers. Expect refusal even with the correct token. |
| API-37 | Interrupt a change after submission. Reconnect. Expect the same identifier until a definite answer arrives. |
| API-38 | Simulate a refusal and then a lost answer from a host. Expect different dispositions with the respective identifiers. |
| API-39 | Omit the identifier on a change. Expect a parameter error and no controller action. |

## 7. Open items

1. **The limit for the rate of calls.**
   - Option A: one limit for all clients together.
   - Option B: 120 calls in one second for each client, and 10 code exchanges in one minute for each source address.
   - Recommendation: option B. One client then cannot stop a different client.
2. **The exchange of the API version.**
   - Option A: a header in each request.
   - Option B: a separate call that gives the versions. Later requests name the selected version.
   - Recommendation: option B.
3. **The number of API versions that the server supports.**
   - Option A: one version.
   - Option B: two successive versions.
   - Recommendation: option B. A window that is open during an upgrade then continues to operate.
4. **Access from a different machine.**
   Open item 6 of Threat model has the same decision for a listen address that is not a loopback address.
   - Option A: a private tunnel to the loopback address.
   - Option B: a direct connection with encryption in the server.
   - Recommendation: option A.
5. **The time for which the server keeps an operation identifier.**
   - Option A: without a limit.
   - Option B: 30 days. The server then refuses an older identifier.
   - Recommendation: option B.
