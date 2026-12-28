# M6-S3 Demo mode

Milestone: M6 release
Sprint: M6-S3
Depends on: M6-S2
Requirements: DMO 1-40
Specifications: docs/specs/window/demo-mode.md
Tasks: 15
New dependencies: none

## Goal

A person looks at the whole window with sample data, without an engine, a login or a project.
Demo mode uses the server and the window of the product and replaces only the controller.
It touches nothing of a real installation, and it never reports a success that did not occur.

## Prerequisites

```sh
bun run check
bun run trace CMP-4
bun run trace CMP-42
bun run trace PRV-1
```

Expected: exit code 0; at least one test for CMP-4 (a valid call goes to the controller, M3-S1), CMP-42 and PRV-1 (the preview proxy, M4-S9).

The command that starts demo mode is `mindhead serve --demo` (table 1 of Command line). There is no command `mindhead demo`.

## Deliveries

- D1: `mindhead serve --demo` starts a server with its own token and prints a sign-in link (M6-S3-T01, M6-S3-T02, M6-S3-T03).
- D2: Demo mode reads and writes nothing of a real installation (M6-S3-T03, M6-S3-T12, M6-S3-T13).
- D3: Demo mode uses the same window code and the same catalog (M6-S3-T01, M6-S3-T06, M6-S3-T07, M6-S3-T08, M6-S3-T09).
- D4: The sample data has each state, each needs list entry and no private data (M6-S3-T04, M6-S3-T05, M6-S3-T11).
- D5: Terminals and the preview obey DMO-23 to DMO-26, DMO-33, DMO-34 and DMO-39 (M6-S3-T10, M6-S3-T14).
- D6: A test controls the clock, the changes, a refusal, a delay and a loss of connection (M6-S3-T04, M6-S3-T15).

## Tasks

### M6-S3-T01 Start demo mode with one sample workspace

- Size: medium
- Depends on: none
- Implements: DMO-1, DMO-13
- Read: docs/specs/window/demo-mode.md section 4.1
- Files: create `src/server/backend.ts`; change the file of `src/server/` that starts the server; create `src/controller/demo-mode/sample-controller.ts`; create `src/controller/demo-mode/start-demo.ts`; create `src/controller/demo-mode/start-demo.test.ts`; change `src/cli/commands/serve.ts`

**Goal.** `mindhead serve --demo` serves the window with one sample project and one sample workspace, through the server code of the product.

**Steps**
1. In `backend.ts`, export `interface ServerBackend` with `call(method: string, params: unknown, context: { operationId?: string; request: string }): Promise<Outcome<unknown, string>>`, `objects(): Record<string, unknown[]>`, `onChange(run: (changes: StateChange[]) => void): () => void` and `attachTerminal(workspaceId: string, terminalId: string, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>`.
2. `bun run trace CMP-4` shows where a valid call goes to the controller. Make the server take a `ServerBackend` as a parameter there, and make the real controller implement it. Move no other behavior. If the server has such a parameter already, use its type and export it under the name `ServerBackend`.
3. The sign-in, the examination of the origin, the revisions, the updates and the check of the parameters stay in `src/server/`. They do not know which backend they have.
4. In `sample-controller.ts`, export `createSampleController(options: SampleOptions): ServerBackend` with `type SampleOptions = { clock: Clock; ids: IdSource; changes: "on" | "off" }`. For now, `objects()` gives one local host, one project and one `running` workspace, and `call` answers `state` only.
5. In `start-demo.ts`, export `startDemoMode(options: SampleOptions & { port: number; serve: StartServer }): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>`. `serve` is the start function of `src/server/`, which the caller passes in, because `src/controller/` cannot import `src/server/`.
6. In `serve.ts`, add the option `--demo`. It calls `startDemoMode` and does not start the real controller, open the store or read a settings file. `--demo` with `--listen`, `--encrypted-route` or `--new-controller` is an incorrect command (CLI-6).
7. Set the field `demo: true` in the server object of the state (table 4 of Server interface). Normal mode has `demo: false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-13: the server gives the sample objects through the usual calls` | `src/controller/demo-mode/start-demo.test.ts` | A real server on a free port gives the workspace to a call of `state` and to a state connection. The answer passes the schema of the product. |
| `DMO-1: demo mode starts without an engine, a login and a network` | same | `dist/mindhead serve --demo --port <free port>` runs with a `PATH` that has no program and an empty `HOME`. `GET /health` answers `mindhead`, and `/` gives the window. |

**Acceptance**

```sh
bun test src/controller/demo-mode/start-demo.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/` has no `if` on demo mode except the field `demo`.
- [ ] The real controller and the sample controller implement the same type.

**Out of scope.** The default port (T02). The sign-in link (T03).

**Common mistakes.** Do not write a second server for demo mode. A test in demo mode must examine the product (section 4.1).

### M6-S3-T02 Give demo mode its own address and port

- Size: small
- Depends on: M6-S3-T01
- Implements: DMO-2, DMO-3, DMO-4
- Read: docs/specs/window/demo-mode.md section 4.5, the last paragraph
- Files: change `src/controller/demo-mode/start-demo.ts`; create `src/controller/demo-mode/address.test.ts`; change `src/cli/commands/serve.ts`

**Goal.** Demo mode listens on `127.0.0.1:4320`, and stops with an error if the port is in use.

**Steps**
1. Export `DEMO_PORT = 4320 // DMO-3` from `start-demo.ts`. `serve --demo` uses it if `--port` is absent.
2. Pass the listen address `127.0.0.1` as a fixed value. `startDemoMode` has no parameter for the address (DMO-2). A setting and an environment variable for the listen address have no effect.
3. If the port is in use, `startDemoMode` gives `failure("port_in_use", ...)` and does not try a different port. The CLI prints `Demo mode did not start. Cause: a different program uses port <n>. Next step: run "mindhead serve --demo --port <other number>".` and ends with the code 1 (DMO-4).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-3: the default port is 4320` | `src/controller/demo-mode/address.test.ts` | With a `serve` function of the test that records its options, `startDemoMode` without a port from the person gets 4320 and `127.0.0.1`. |
| `DMO-2: demo mode listens on a loopback address only` | same | With a free port, `/proc/net/tcp` has one new listener, on `127.0.0.1`. A connection to an other address of the machine is refused. |
| `DMO-4: a used port gives an error and no other port` | same | A server of the test holds the port. The process of `serve --demo --port <n>` ends with 1, prints the number, and no new listener is there. |

**Acceptance**

```sh
bun test src/controller/demo-mode/address.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 4320 is in one constant.
- [ ] The check for a second server of CLI-8 does not run for `--demo`.

### M6-S3-T03 Give demo mode a token of its own

- Size: small
- Depends on: M6-S3-T02
- Implements: DMO-11, DMO-35, DMO-36, DMO-37
- Read: docs/specs/window/demo-mode.md section 4.1, the last two paragraphs; docs/specs/controller/components.md requirements CMP-14 and CMP-42
- Files: change `src/controller/demo-mode/start-demo.ts`; create `src/controller/demo-mode/token.test.ts`; change `src/cli/commands/serve.ts`

**Goal.** Each start of demo mode has a new token, and the printed link gives the window access to it.

**Steps**
1. Make the token at each start with the function of the product that makes a server token (`bun run trace API-34`). Keep it in memory only. Write no server contact file.
2. Print the sign-in link with the function of `serve` that prints it in normal mode: the link has a sign-in code and not the token. Print the line `Demo mode. All data is sample data.` before it (DMO-36).
3. Use the token check of the server without a change. Each call and each WebSocket without this token is refused (DMO-37).
4. On a refused token, log the reason only. Do not log, store or echo the token that the client sent (DMO-11). `startDemoMode` does not read the server contact file of the real installation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-35: two starts have different tokens` | `src/controller/demo-mode/token.test.ts` | The token of the first start gets `401` at the second one. |
| `DMO-36: the printed link gives access one time` | same | The code of the link gives a token that is accepted. A second exchange of the code is refused. The link does not contain the token. |
| `DMO-37: a call and a WebSocket without the token are refused` | same | A call without a header gets `401`. The upgrade for the state and for a terminal is refused. |
| `DMO-11: a token of a real installation is not kept` | same | A client sends a known value as its token. The output of the process and all new files below the temporary directories do not contain the value. |

**Acceptance**

```sh
bun test src/controller/demo-mode/token.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file has the token of demo mode.
- [ ] Demo mode has no exception in the token check.

### M6-S3-T04 Make the sample data from one description

- Size: medium
- Depends on: M6-S3-T01
- Implements: DMO-6, DMO-16, DMO-31
- Read: docs/specs/window/demo-mode.md sections 4.2 and 4.6
- Files: create `src/controller/demo-mode/sample-data.ts`; create `src/controller/demo-mode/sample-project.ts`; create `src/controller/demo-mode/sample-data.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; change `src/controller/demo-mode/start-demo.ts`

**Goal.** The sample data is a description in the product, is checked at the start, and is the same for each start with the same clock.

**Steps**
1. In `sample-data.ts`, export `type SampleData = { objects: Record<string, unknown[]>; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }` and `makeSampleData(now: number, ids: IdSource): SampleData`. It gives each time as `now` minus a duration, and each identifier from `ids`.
2. In `sample-project.ts`, describe three fictional projects: `teashop` (a web shop), `weather-station` (firmware) and `notes-api` (a service), with the hosts `This machine` and `garden-server`, and with 6 to 12 short files for each project. Write the text of the files by hand.
3. Export `checkSampleData(data: SampleData): Outcome<true, "sample_data_not_valid">`. It examines each object with the schema that the server uses for the state (the zod schemas of `src/shared/`). The message names the object kind, the identifier and the field (DMO-16).
4. `startDemoMode` calls `checkSampleData` before the server listens, and gives its failure. Allow the caller to pass `data`, so that a test can pass a damaged one.
5. The sample controller makes a deep copy of the data at its start and changes only the copy (DMO-6). It saves nothing.
6. With `changes: "on"`, a timer of `clock` moves two sample agents each 5 seconds: one between `working` and `idle`, one through its progress. With `"off"`, no timer starts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-31: two starts with one clock give the same state` | `src/controller/demo-mode/sample-data.test.ts` | With `TestClock` at one time, new `SequenceIdSource` objects and `changes: "off"`, the results of two sample controllers are equal as JSON. After `advance(60000)`, no change was sent. |
| `DMO-6: a new start has the initial data` | same | One controller changes a name. A second one has the initial name. |
| `DMO-16: data with an incorrect form stops the start` | same | A workspace with the state `runing` gives `failure` with the kind, the identifier and the field `state`, and no port is open. |
| `DMO-31: with changes on, a sample agent moves with the clock` | same | After `advance(5000)`, one change of an agent state was sent. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-data.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `makeSampleData` calls no clock and no random source of its own.
- [ ] The check uses the schemas of the product, not a copy.

### M6-S3-T05 Complete the sample data

- Size: medium
- Depends on: M6-S3-T04
- Implements: DMO-28, DMO-29, DMO-30
- Read: docs/specs/window/navigation.md table 2; docs/specs/workspaces/lifecycle.md table 1; docs/specs/window/client-state.md tables 1 and 2
- Files: create `src/controller/demo-mode/sample-workspaces.ts`; create `src/controller/demo-mode/sample-tasks.ts`; create `src/controller/demo-mode/sample-inbox.ts`; create `src/controller/demo-mode/sample-coverage.test.ts`; change `src/controller/demo-mode/sample-data.ts`

**Goal.** The sample data shows each state and each needs list entry of the product, and the rare values that a page must survive.

**Steps**
1. In `sample-workspaces.ts`, describe one workspace for each state of table 1 of Lifecycle (seven states), one adopted, one archived, one with a network fault, and one `running` workspace for each agent state of table 2 of Client state. Give each one a name of its work, for example `fix-checkout-total`.
2. Give the hosts the three states `online`, `connecting` and `offline`, and one `online` host with `containersKnown: false`.
3. In `sample-tasks.ts`, describe one goal of `teashop` with one task for each task status of the schema in `src/shared/records/`, with dependencies between some of them.
4. In `sample-inbox.ts`, describe one entry for each of the 20 rows of table 2 of Navigation, in its group, with the action of its row.
5. Add the special values (DMO-30): a workspace name of 60 characters, a project without workspaces and without tasks, one failed checkpoint list, one usage figure that is not known, one port list that is not known and one device list that is not known.
6. In the test, take the lists of states from the schemas (`schema.options` of a zod enumeration), so that a new state fails the test until the sample data has it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-28: each state of a workspace, a host and a task is there` | `src/controller/demo-mode/sample-coverage.test.ts` | For each value of the three enumerations of the product, at least one sample object has it. The conditions adopted, archived, network fault and containers not known are there. |
| `DMO-28: each agent state is there` | same | Each value of the enumeration of agent states has a `running` sample workspace. |
| `DMO-29: each entry of the needs list is there` | same | For each entry kind of the schema of the Inbox, one sample entry exists. The count of kinds is 20. |
| `DMO-30: the special values are there` | same | A name with 60 characters, an empty list, a failure and a value that is not known are found by the test. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-coverage.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No list of states is copied into the test.
- [ ] `checkSampleData` passes for the complete data.

**Common mistakes.** Do not invent a state for the demo. Each object must be one that the product can have.

### M6-S3-T06 Answer each read from the sample data

- Size: medium
- Depends on: M6-S3-T05
- Implements: DMO-13, DMO-14, DMO-15
- Read: docs/specs/window/demo-mode.md section 4.3 with table 1; docs/specs/interfaces/server-interface.md tables 5 to 14, columns "Method" and "Class"
- Files: create `src/controller/demo-mode/operations.ts`; create `src/controller/demo-mode/sample-reads.ts`; create `src/controller/demo-mode/sample-reads.test.ts`; create `src/testing/server-interface-cases.ts`; create `src/server/server-interface.test.ts`; change `src/controller/demo-mode/sample-controller.ts`

**Goal.** Each method of the catalog has a defined behavior in demo mode, and the same tests of the server interface pass in both modes.

**Steps**
1. In `operations.ts`, export `SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">` with one entry for each method of the catalog. Each method with the class `Read` is `read`, with the exceptions `login.found` and `login.models`, which are `unsupported`.
2. These methods are `change`: `agent.seen`, `record.delete`, `setting.put`, `log.level`, `search.forget`, `project.update`, `workspace.rename`, `workspace.pin`, `removal.delete`, `queue.add`, `queue.update`, `queue.hold`, `queue.move`, `queue.delete`, `queue.clear`, `queue.putBack`, `queue.pause`, `file.write`, `note.add`, `note.delete`, `inbox.answer`, `inbox.skill`, `inbox.address`, `skill.update`, `template.put`, `template.delete`, `command.put`, `command.delete`, `schedule.put`, `schedule.delete`, `usage.bias`, `usage.resetBias`, `usage.interface`, `preview.open`, `preview.close`. Each other method is `unsupported`.
3. In `sample-reads.ts`, export `answerRead(method: string, params: unknown, data: SampleData): Outcome<unknown, string>`. Answer each `read` method from the sample data. An absent object gives `object-not-known`. `search` finds words in the sample conversations. `log.read` gives an empty list with `more: false`.
4. `call` of the sample controller answers a method without an entry in `SAMPLE_OPERATIONS` with `failure("not-available-in-demo", ...)`. The test below makes this impossible for a method of the catalog.
5. In `server-interface-cases.ts`, export `serverInterfaceCases(start: () => Promise<{ url: string; token: string; stop(): Promise<void> }>): void`. It registers tests for: a correct call, an unknown method, a call with GET, damaged JSON, a missing parameter, a parameter of an incorrect type, a call without a token, a call without `Mindhead-Version`, and a state connection with a full state.
6. Call it in `server-interface.test.ts` for a server with the real controller and `fake-engine`, and for a server in demo mode. Each case compares the status, the error code and the fields of the answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-14: each method of the catalog has one type in demo mode` | `src/controller/demo-mode/sample-reads.test.ts` | The keys of `SAMPLE_OPERATIONS` are exactly the methods of the catalog. |
| `DMO-14: each read gives a result with the correct form` | same | For each `read` method, a call with correct parameters gives a `result` that passes the result schema of the method. |
| `DMO-13 DMO-15: the same requests get the same form of answer in both modes` | `src/server/server-interface.test.ts` | The nine cases of `serverInterfaceCases` pass in both modes with equal status values and error codes. Name each test with this text and the case. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-reads.test.ts src/server/server-interface.test.ts
bun run trace DMO-13
bun run check
```

Expected: `3 pass`, `0 fail`; tests in `src/server/server-interface.test.ts`; exit code 0.

**Done when**
- [ ] No method gives a success without an effect.
- [ ] The check of parameters is not in `src/controller/demo-mode/`.

### M6-S3-T07 Change the sample data with revisions

- Size: medium
- Depends on: M6-S3-T06
- Implements: DMO-17, DMO-18
- Read: docs/specs/window/demo-mode.md section 4.3; docs/specs/interfaces/server-interface.md requirements API-23 and API-37
- Files: create `src/controller/demo-mode/sample-changes.ts`; create `src/controller/demo-mode/sample-changes.test.ts`; change `src/controller/demo-mode/sample-controller.ts`

**Goal.** A change that reports a success is in the memory of the sample controller, goes to each window with a revision, and is there in each later read.

**Steps**
1. Export `applyChange(method: string, params: unknown, data: SampleData, clock: Clock, ids: IdSource): Outcome<{ result: unknown; changes: StateChange[] }, string>`. Write one small function for each method with the type `change` in `src/controller/demo-mode/operations.ts`, except `file.write` and the preview methods.
2. Each function changes the memory first, makes its result from the changed memory, and gives the changed state objects as `changes`. A method without a state object gives an empty list and changes what a read method gives.
3. Give the same error codes as the product: `revision-old` for an old queue revision, `name-in-use` for a used name, `object-not-known` for an absent object.
4. Send `changes` through `onChange` before `call` returns. The server makes the revision, the update and the kept updates (DMO-17). The sample controller makes no revision.
5. Keep the result for each operation identifier. A repeat gives the first result and no second change (API-37).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-18: each change is there in a later read` | `src/controller/demo-mode/sample-changes.test.ts` | One row for each `change` method has its parameters and a read method or a state object that shows the effect. The test does the call and then the read. A `change` method without a row fails the test. |
| `DMO-17: each change arrives as an update with a revision` | same | Two state connections of a real server in demo mode get the update of a new name with a start and an end revision. After a reconnect with the last revision, the client gets only the later updates. |
| `DMO-18: a repeat has no second effect` | same | Two calls of `queue.add` with one operation identifier give one queue entry and equal results. |
| `DMO-18: a refused change changes nothing` | same | A rename to a used name gives `name-in-use`, and the objects are equal to those before. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-changes.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each `change` method has one function and one row in the test.
- [ ] The sample controller has no code for revisions.

**Out of scope.** `file.write` (T09). The preview (T14).

### M6-S3-T08 Refuse what demo mode cannot do

- Size: small
- Depends on: M6-S3-T06
- Implements: DMO-19, DMO-20
- Read: docs/specs/window/demo-mode.md section 4.3; docs/specs/interfaces/server-interface.md table 27
- Files: change `src/controller/demo-mode/sample-controller.ts`; create `src/controller/demo-mode/unsupported.ts`; create `src/controller/demo-mode/unsupported.test.ts`

**Goal.** An operation that needs a real controller fails with a clear message and changes nothing.

**Steps**
1. In `unsupported.ts`, export `refuseOperation(method: string): Outcome<never, "not-available-in-demo">`. The message has the three parts: `Mindhead did not <operation>.`, `Cause: demo mode has sample data and cannot do this operation.` and `Next step: start Mindhead without --demo to do it.`
2. Take `<operation>` from one table with a short text for each `unsupported` method, for example `workspace.create` is `start an agent` and `inbox.publish` is `publish the branch`. The purpose text of the catalog entry is the default for a method without an entry in the table.
3. `call` checks the type of the method before it touches the data, and returns this refusal for `unsupported`. The server gives it the code `not-available-in-demo` with the status 500 and the outcome `failure`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-19: each unsupported operation fails and changes nothing` | `src/controller/demo-mode/unsupported.test.ts` | For each `unsupported` method, a call gives the code `not-available-in-demo`. The objects before and after all calls are equal, and `onChange` sent nothing. |
| `DMO-20: the message names the operation and demo mode` | same | For each `unsupported` method, the text contains its operation and `demo mode`. No text contains the method name with a point. |

**Acceptance**

```sh
bun test src/controller/demo-mode/unsupported.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No `unsupported` method can give `success`.
- [ ] Each message has the cause and the next step.

### M6-S3-T09 Save files in demo mode

- Size: small
- Depends on: M6-S3-T07
- Implements: DMO-21, DMO-22
- Read: docs/specs/window/demo-mode.md requirements DMO-21 and DMO-22; docs/specs/interfaces/server-interface.md rows `file.read` and `file.write`
- Files: create `src/controller/demo-mode/sample-files.ts`; create `src/controller/demo-mode/sample-files.test.ts`; change `src/controller/demo-mode/sample-controller.ts`

**Goal.** A person saves a sample file, sees it again in a new window, and gets a conflict when two windows save.

**Steps**
1. Export `createSampleFiles(files: Record<string, Record<string, string>>): { list(workspaceId, path), read(workspaceId, path), write(workspaceId, path, text, version) }`. Each function returns `Outcome` with the codes `object-not-known`, `file-not-readable`, `path-not-permitted` and `file-conflict`.
2. The version of a file is the first 16 hexadecimal characters of the SHA-256 of its contents and a counter that grows with each write. Thus an equal text that was saved two times has two versions.
3. `write` compares the save version with the present version. If they differ, it gives `failure("file-conflict", ...)` and changes nothing (DMO-22). If they agree, it stores the text and returns the path and the new version (DMO-21).
4. Refuse a path with `..` or a start with `/` with `path-not-permitted`. Accept a maximum of 5 MiB for one file and 50 MiB for all files.
5. After a write, `repo.status` and `repo.diff` of the workspace show the file as changed, with the initial text as the base.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-21: a saved file has its text and a new version` | `src/controller/demo-mode/sample-files.test.ts` | After `file.write`, `file.read` of a second client gives the text and the version of the result, which differs from the first one. |
| `DMO-22: a write with an old version is a conflict` | same | Two clients read one version. The first write succeeds. The second gives `file-conflict`, and the text of the first one stays. |
| `DMO-21: the change list shows the saved file` | same | `repo.status` has the path, and `repo.diff` has the old and the new line. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-files.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file of the machine is read or written.
- [ ] The conflict answer has the same fields as in the product.

### M6-S3-T10 Play the terminals of demo mode

- Size: medium
- Depends on: M6-S3-T07
- Implements: DMO-23, DMO-24, DMO-25, DMO-26, DMO-39
- Read: docs/specs/window/demo-mode.md section 4.4
- Files: create `src/controller/demo-mode/sample-terminals.ts`; create `src/controller/demo-mode/sample-terminals.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; create `tests/browser/demo-terminal.test.ts`

**Goal.** Each sample terminal has its own screen, shows typed characters, and tells after Enter that no program runs.

**Steps**
1. Export `createSampleTerminals(terminals: SampleTerminal[], clock: Clock, changes: "on" | "off")` with `attach(workspaceId: string, terminalId: string, client: TerminalClient): Outcome<TerminalConnection, "object-not-known">`. A `SampleTerminal` has `workspaceId`, `terminalId`, `cols`, `rows` and `chunks: { at: number; data: string }[]`.
2. Keep one `Terminal` of `@xterm/headless` with `@xterm/addon-serialize` for each terminal identifier, as the supervisor does. A new client gets the present screen and then the output of this terminal only (DMO-23, DMO-24).
3. With `changes: "on"`, write the chunks at their times. With `"off"`, write all chunks at the start.
4. Input: write each printable character to the screen of its terminal. Backspace removes the last typed character. Enter writes a new line, the text `No program runs in demo mode. Mindhead did not run this command.` and a new prompt line `$ ` (DMO-25, DMO-39). `Ctrl-C` clears the typed line.
5. Drop escape sequences of the input, and keep a maximum of 1024 typed characters for each line.
6. A resize changes the size of that terminal only.
7. Import nothing from `node:child_process` and do not use `Bun.spawn` in `src/controller/demo-mode/` (DMO-26).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-23: input goes to its own terminal only` | `src/controller/demo-mode/sample-terminals.test.ts` | Clients of three terminals are open. Input in one changes only its screen. |
| `DMO-24: each terminal has its own size and output` | same | A resize of one terminal to 100 by 30 leaves the other sizes. A chunk of one terminal is not in the others. |
| `DMO-39 DMO-25: typed characters show, and Enter gives the message` | same | After 10 characters, the screen has them and not the message. After Enter, it has the message. |
| `DMO-26: no code of demo mode can start a program` | same | No file below `src/controller/demo-mode/` contains `child_process`, `Bun.spawn` or an import of `src/controller/engine-results/` or `src/controller/transport/`. |
| `DMO-25 DMO-39: a person types in the browser and sees the message` | `tests/browser/demo-terminal.test.ts` | The test types `ls` in a terminal of demo mode. The characters show. After Enter, the message shows. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-terminals.test.ts
bun test tests/browser/demo-terminal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The terminal connection uses the same frames as in the product.
- [ ] The message is in one constant.

### M6-S3-T11 Record terminals and scan them for secrets

- Size: medium
- Depends on: M6-S3-T10
- Implements: DMO-27, DMO-40
- Read: docs/specs/window/demo-mode.md section 4.2
- Files: create `scripts/record-demo.ts`; create `scripts/scan-sample-data.ts`; create `scripts/scan-sample-data.test.ts`; create `src/controller/demo-mode/recordings/checkout.json`; change `src/controller/demo-mode/sample-data.ts`; change `package.json` (script `lint`)

**Goal.** The terminals and conversations of the sample data come from a recorded session, and a secret or a private name in the sample data stops each check of the project.

**Steps**
1. `scripts/record-demo.ts <workspace> <file>` reads the screen and the output of the agent terminal of a workspace through the server for a maximum of 120 seconds. It writes `{ "recordedAt", "harness", "cols", "rows", "chunks": [{ "at", "data" }], "conversation": [...] }` with `data` in Base64.
2. Make `recordings/checkout.json` with it from a workspace of the scripted harness whose prompt runs `ls`, `git log --oneline` and a test program of the project `teashop`. A person replaces it later with a session of the harness of the first complete case. Import the file as JSON in `sample-data.ts`, so that the product build contains it.
3. In `scan-sample-data.ts`, export `scanText(path: string, text: string): Finding[]`. It finds: a private key header, `ghp_`, `github_pat_`, `glpat-`, `sk-`, `xox`, `AKIA` with 16 more characters, a JSON web token, `Bearer ` with 16 or more characters, and a value of 20 or more characters after `token`, `secret`, `password` or `key` with `:` or `=`.
4. It also finds private data: an e-mail address outside `example.com`, `example.org` and `example.net`; a path `/home/<name>` or `/Users/<name>` with a name other than `agent`; and an IPv4 address outside `127.0.0.0/8`, `192.0.2.0/24`, `198.51.100.0/24` and `203.0.113.0/24`.
5. The main part reads each file of `src/controller/demo-mode/`, decodes the Base64 of the recordings, removes the terminal sequences, scans the texts, prints each finding as `<path>: <kind>` without the found value, and ends with 1 for one finding or more.
6. Add `&& bun scripts/scan-sample-data.ts` to the script `lint`. Thus `bun run check` and each release, which needs a passed check, stop at a finding (DMO-40).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-40: a false key in a recording is found` | `scripts/scan-sample-data.test.ts` | A copy of the recording with a key text in a Base64 chunk gives a finding and the exit code 1. The output does not contain the key. Make the key text from parts in the test. |
| `DMO-40: a key that is cut over two chunks is found` | same | The same key in the end of one chunk and the start of the next one gives a finding. |
| `DMO-27: private names, addresses and paths are found` | same | An address of a real mail domain, `/home/maria/x` and `10.0.0.5` give findings. `sam@example.com`, `/home/agent/x` and `192.0.2.7` give none. |
| `DMO-27 DMO-40: the sample data has no finding` | same | The main part ends with 0 for the tree. |

**Acceptance**

```sh
bun test scripts/scan-sample-data.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun run lint` runs the scan.
- [ ] The recording is a text file below 1 MiB.
- [ ] `scripts/record-demo.ts` is not in the product build.

### M6-S3-T12 Show demo mode in the window

- Size: medium
- Depends on: M6-S3-T03
- Implements: DMO-5, DMO-10, DMO-38
- Read: docs/specs/window/demo-mode.md section 4.5; docs/specs/controller/components.md requirements CMP-17, CMP-40 and CMP-43
- Files: create `src/window/demo-mode/demo-mark.tsx`; create `src/window/demo-mode/browser-names.ts`; create `src/window/demo-mode/browser-names.test.ts`; create `tests/browser/demo-mode.test.ts`; change the frame of the window that all pages and the sign-in screen have; change the module of the window that uses the browser storage

**Goal.** Each page says that it is demo mode, and the values of demo mode in the browser stay apart from those of a real installation.

**Steps**
1. The window must know the mode before the sign-in. Let the server put `data-demo="true"` on the `html` element of the page that it serves in demo mode, from the field `demo` of the backend. The window reads this one attribute.
2. In `demo-mark.tsx`, export `DemoMark(props: { demo: boolean })`. In demo mode it shows the text `Demo mode. All data is sample data.` at the top of the frame, on each page and on the sign-in screen, with the role `status`. At 320 pixels of width, the text wraps and is not cut (DMO-5).
3. In `browser-names.ts`, export `browserName(name: string, demo: boolean): string`, which gives `demo-<name>` in demo mode and `name` otherwise.
4. Use it in the one module that reads and writes `localStorage` and `sessionStorage`. `grep -rn 'localStorage\|sessionStorage\|document.cookie' src/window` shows the uses. Move each direct use into that module (DMO-38).
5. In demo mode, the module reads, lists and deletes only names that start with `demo-`. In normal mode, it ignores these names. "Sign out" in demo mode deletes only the names of demo mode (DMO-10).
6. Set no cookie in demo mode without the prefix. A cookie ignores the port, thus the prefix is the only separation. This includes the name of the preview cookie if the preview sets one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-38: each name of demo mode has the prefix` | `src/window/demo-mode/browser-names.test.ts` | The storage module in demo mode writes only names with `demo-`, and a clear leaves a name without the prefix. |
| `DMO-10: the names of a real installation are not read` | same | A value of normal mode is in the storage. The module in demo mode gives absent for it and does not change it. |
| `DMO-5: each page and the sign-in screen show demo mode` | `tests/browser/demo-mode.test.ts` | For each page address of the address table of the window and for the sign-in screen, at 1280 and at 320 pixels, the text is visible in the page. |
| `DMO-10 DMO-38: demo mode at the port of a real installation leaves its values` | same | A real server runs at a port, the window signs in and changes a view preference, and the server ends. Demo mode runs at the same port and uses each page. The values from before are equal, and each new name starts with `demo-`. |

**Acceptance**

```sh
bun test src/window/demo-mode/browser-names.test.ts
bun test tests/browser/demo-mode.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `localStorage` and `sessionStorage` are in one module of `src/window/`.
- [ ] The window has no other difference between the two modes.

### M6-S3-T13 Keep demo mode apart from a real installation

- Size: medium
- Depends on: M6-S3-T11
- Implements: DMO-7, DMO-8, DMO-9
- Read: docs/specs/window/demo-mode.md section 4.5
- Files: create `src/controller/demo-mode/separation.test.ts`; create `src/testing/import-graph.ts`; create `src/testing/import-graph.test.ts`; change `src/controller/demo-mode/start-demo.ts`

**Goal.** Tests show that demo mode cannot reach the store, the credentials, an engine or a different machine.

**Steps**
1. In `import-graph.ts`, export `importsOf(entry: string): Promise<Set<string>>`. It follows the relative imports of a TypeScript file with `Bun.Transpiler` (`scanImports`) and gives all files that the entry needs.
2. Correct each import of `src/controller/demo-mode/` that reaches `src/controller/store/`, `src/controller/logins/`, `src/controller/projects/`, `src/controller/transport/`, `src/controller/engine-results/`, `src/controller/hosts/` or `src/controller/installation/`. Move a type or a pure function that both need to `src/shared/`.
3. Write the log of demo mode to standard error and to no file. Demo mode makes no directory.
4. In the test, make a real installation in a temporary `HOME`: a store that a running real controller holds, a settings file, a login file and a server contact file. Record the contents hash and the change time of each file.
5. Put scripts with the names `podman`, `docker`, `ssh`, `ssh-add`, `git` and the `bin` name of each built-in harness definition first in `PATH`. Each one adds a line to a file. Set `SSH_AUTH_SOCK` to a socket of the test that counts its connections.
6. Start `dist/mindhead serve --demo` with this environment. Call each method of the catalog one time with correct parameters. Read `/proc/<pid>/net/tcp`, `/proc/<pid>/net/tcp6` and `/proc/<pid>/fd` after each tenth call.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-7: demo mode has no import of the store or the credentials` | `src/controller/demo-mode/separation.test.ts` | `importsOf` for `start-demo.ts` has no file of the directories of step 2. |
| `DMO-7: a real installation is unchanged` | same | After all methods, each hash and each change time is equal, the real controller still answers, no new file is below `HOME`, and no open file of the process is below it. |
| `DMO-8: no program and no SSH agent is used` | same | The record file of the scripts does not exist, and the socket of the test got no connection. |
| `DMO-9: the process has no connection to a different machine` | same | Each socket of the process has a loopback address at both ends. |
| `DMO-7: the import graph follows relative imports` | `src/testing/import-graph.test.ts` | Three files in a temporary directory that import each other give the complete set. |

**Acceptance**

```sh
bun test src/controller/demo-mode/separation.test.ts src/testing/import-graph.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Demo mode needs no lock and no directory.
- [ ] The test runs with a real controller at the same time.

### M6-S3-T14 Show a sample page in the preview

- Size: medium
- Depends on: M6-S3-T08, M6-S3-T12
- Implements: DMO-33, DMO-34
- Read: docs/specs/window/demo-mode.md requirements DMO-33 and DMO-34; docs/specs/window/preview.md section 4.1
- Files: create `src/controller/demo-mode/sample-page.ts`; create `src/controller/demo-mode/sample-page.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; change the file that starts the preview proxy; create `tests/browser/demo-preview.test.ts`

**Goal.** The preview of demo mode shows a small shop page through the preview proxy of the product.

**Steps**
1. In `sample-page.ts`, export `startSamplePage(): Promise<Outcome<{ port: number; stop(): void }>>`. It is a server on `127.0.0.1` and a free port with the page `/`, `/style.css` and `/app.js` of the project `teashop`. All contents are texts in this file. The page has a button that changes a number, one link to `/cart` and one error in the console.
2. The page has no address of a different machine: no external font, script, image or link (DMO-34). Send `Content-Security-Policy: default-src 'self'`.
3. Make the preview proxy take the function that opens a connection to the workspace as a parameter (`bun run trace PRV-1` shows its test). In the product, this is the forwarded connection. In demo mode, it is a connection to the sample page (DMO-33).
4. `preview.open` of the sample controller accepts the ports of the sample port list that have the program `teashop`, starts the sample page one time, and returns the address of the proxy. Each other port gives `not-available-in-demo`. `preview.close` stops the proxy.
5. Use the host name, the secret value and the cookie rules of the proxy without a change, with the name of the cookie from `browserName` or its equal on the server: the prefix `demo-`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-33: the preview goes through the proxy of the product` | `src/controller/demo-mode/sample-page.test.ts` | A request to the address of `preview.open` gives the page with the script of the preview in its `head`. A request without the secret value of the preview is refused. |
| `DMO-34: the sample page names no different machine` | same | The three texts contain no `http://`, `https://` or `//` address. |
| `DMO-33 DMO-34: the window shows the sample page` | `tests/browser/demo-preview.test.ts` | The preview shows the text of the shop. The requests that the browser recorded have only loopback addresses and names below `localhost`. The console error of the page is in the list of the preview. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-page.test.ts
bun test tests/browser/demo-preview.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Demo mode has no second proxy.
- [ ] The sample page has no file on the disk.

### M6-S3-T15 Give tests control and add the demonstration

- Size: medium
- Depends on: M6-S3-T09, M6-S3-T13, M6-S3-T14
- Implements: DMO-12, DMO-32
- Read: docs/specs/window/demo-mode.md section 4.6 and requirement DMO-32; docs/build/conventions.md section 8
- Files: create `src/controller/demo-mode/faults.ts`; create `src/controller/demo-mode/faults.test.ts`; change `src/controller/demo-mode/start-demo.ts`; change the function of `src/cli/` that sends a call; create `tests/browser/demo-faults.test.ts`; create `scripts/dev/demo-m6-s3.ts`

**Goal.** A browser test causes a refusal, a delay and a loss of connection, a command tells that it talks to demo mode, and one script shows the deliveries.

**Steps**
1. In `faults.ts`, export `createFaults(clock: Clock): { refuseNext(method: string, code: string): void; delayNext(method: string, ms: number): void; loseConnections(): void; before(method: string): Promise<Outcome<true, string>> }`. `call` of the sample controller awaits `before` first.
2. `startDemoMode` takes `faults` as an optional part of its options and connects `loseConnections` to the function of the server that closes all WebSockets. The CLI passes no `faults`. No call, option or environment variable of the product reaches it.
3. Let the answer of the version agreement (`/api/hello`) contain the field `demo`. If it is `true`, the CLI prints `Demo mode. All data is sample data.` as its first line (DMO-12). With `--json`, print it to standard error and add the field `demo: true` to the JSON.
4. Create `scripts/dev/demo-m6-s3.ts`. Step 1 starts `dist/mindhead serve --demo` and prints the link. Step 2 exchanges the code and prints the counts of projects, workspaces and entries of the needs list. Step 3 renames an agent and prints the name from a second read. Step 4 requests a new agent and prints the refusal. Step 5 calls without a token and prints the status 401.
5. The script prints `STEP <n> OK: <text>` after each step and `M6-S3 DEMO PASSED` as its last line, and ends the server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-32: a test causes a refusal, a delay and a loss` | `src/controller/demo-mode/faults.test.ts` | `refuseNext` refuses exactly one call. `delayNext` holds the call until `advance`. `loseConnections` closes the state connection, and a new one gets the updates after its revision. |
| `DMO-12: the CLI tells that the server is in demo mode` | same | A server contact file of the test names a demo server and its token. The first line of `mindhead ls` is the text of step 3. With `--json`, standard output is one JSON value with `demo: true`. |
| `DMO-32: the window shows each of the three conditions` | `tests/browser/demo-faults.test.ts` | A refused rename shows its error. A delayed one shows that it is in progress. After the loss, the stale mark shows and then goes away. |

**Acceptance**

```sh
bun test src/controller/demo-mode/faults.test.ts
bun test tests/browser/demo-faults.test.ts
bun scripts/dev/demo-m6-s3.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; five lines `STEP <n> OK` and `M6-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The product has no hidden command for the faults.
- [ ] The demonstration needs no engine.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| DMO-40 | The release workflow runs `bun scripts/scan-sample-data.ts` before it makes a release, and a finding stops the release. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| DMO-27 | A person reads all names, addresses and paths of the sample data and of the recordings before a release. The scan finds only the forms of M6-S3-T11. |
| DMO-1 | A person starts demo mode on a machine without an engine and without a network and opens each page. The test of M6-S3-T01 uses an empty `PATH` and an empty home directory. |

## Sprint check

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M6-S3
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s3.ts
dist/mindhead serve --demo
```

Expected: `STEP 1 OK` to `STEP 5 OK` and `M6-S3 DEMO PASSED`. The last command prints a sign-in link. Open it in a Chromium browser: each page shows `Demo mode. All data is sample data.` Type `ls` in a terminal: the text that no program runs shows after Enter. `Ctrl-C` ends the server.
