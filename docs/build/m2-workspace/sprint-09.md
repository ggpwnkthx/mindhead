# M2-S9 Ownership and takeover

Milestone: M2 workspace
Sprint: M2-S9
Depends on: M2-S8
Requirements: STO 30-41, 43-54, 56; DAT 24
Specifications: docs/specs/controller/store.md, docs/specs/interfaces/data-model.md
Tasks: 14
New dependencies: none

## Goal

Each workspace has an ownership record on its host, and only the controller that this record names can control the workspace.
A person can do a takeover of one workspace or of all workspaces of an owner, and gets the workspace and project data back from the host.
A controller that lost its store keeps its identifier.

## Prerequisites

M2-S8 adopts a workspace that the host shows.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace M2-S8
```

Expected: exit code 0; `true`; `0 requirements without a test`.

## Deliveries

- D1: The ownership record is on the host outside the data of the agent, and the supervisor refuses a command from a controller that is not the owner (STO-30 to STO-36, STO-44 to STO-47, STO-56) (M2-S9-T01, M2-S9-T02, M2-S9-T03, M2-S9-T04, M2-S9-T05, M2-S9-T11)
- D2: A takeover assigns the workspace to a new owner and recovers the workspace and project data (STO-37 to STO-41, STO-43, STO-48 to STO-54) (M2-S9-T06, M2-S9-T07, M2-S9-T08, M2-S9-T09, M2-S9-T10, M2-S9-T12)
- D3: A controller without its store keeps its identifier from the controller identity file, and one command does the takeover of all its workspaces (M2-S9-T02, M2-S9-T12, M2-S9-T13)

## Tasks

### M2-S9-T01 Write the ownership record with a workspace

- Size: medium
- Depends on: none
- Implements: STO-31, STO-32
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/interfaces/data-model.md table 14 row "Ownership record"
- Files: create `src/controller/store/ownership-record.ts`; create `src/controller/store/ownership-record.test.ts`; create `src/shared/ownership.ts`; change the volumes and mounts of the main container below `src/controller/containers/`; create `tests/e2e/ownership.test.ts`; change `src/controller/lifecycle/start-steps.ts`

**Goal.** Each new workspace has a record on its host that names its owner, in a place that its agent can only read.

**Steps**
1. In `src/shared/ownership.ts`, export `OWNER_FILE = "/mindhead/owner/owner.json"` and the `zod` schema `OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }`.
2. Add the volume `mindhead-<workspace identifier>-owner` with the labels `mindhead.managed`, `mindhead.workspace` and `mindhead.project` to the objects of a workspace. Mount it read-only at `/mindhead/owner` in the main container. No other container of the workspace has it.
3. In `ownership-record.ts`, export `readOwnership(deps, hostId, workspaceId): Promise<Outcome<Found<OwnershipRecord>>>` and `writeOwnership(deps, hostId, workspaceId, record, expectedRevision: number | "absent"): Promise<Outcome<{ revision: number }, "changed">>`.
4. Each function runs one temporary container of the helper image with `--rm -i --network none`, the options of the other helper containers, and only this volume at `/mindhead/owner`. The script is a constant and gets its values through standard input, not as a part of its text.
5. The write takes `flock` on `/mindhead/owner/lock`, reads the present revision, and ends with the exit code 3 if it differs from the expected one. Else it writes a temporary file, syncs it, and renames it. The exit code 3 gives `failure("changed", ...)`.
6. An absent volume or an absent file gives `found: false`. A file that does not agree with the schema gives `unknown` with the cause `bad_answer`, never `found: false`.
7. In the step `containers` of a first start, call `writeOwnership` with `"absent"` before the main container is made. After an `unknown` or a `changed` answer, read the record. A record with the own identifier is a `success`. Another result ends the start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-31: a new workspace names its controller as owner` | `tests/e2e/ownership.test.ts` | After `createWorkspace`, `readOwnership` gives the controller identifier of the store and the revision 1. |
| `STO-32: the agent cannot change the ownership record` | same | In a terminal of the workspace, a write to the file, a removal of it and a new file in `/mindhead/owner` all fail. The record is the same. |
| `STO-31: a write with an old revision is refused` | `src/controller/store/ownership-record.test.ts` | The script runs with a temporary directory in the place of the volume. The second write with the same expected revision gives `changed`. |
| `STO-31: a damaged record is not known` | same | The file has the text `{`. The result is `unknown`, not `found: false`. |
| `STO-31: no answer to the write is examined` | same | The engine gives no answer. A read with the own identifier gives `success`; a read without an answer ends the start and makes no main container. |

**Acceptance**

```sh
bun test src/controller/store/ownership-record.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The volume is in `cleanup()` of the end-to-end target and in the list of volumes that a workspace has.
- [ ] No text of the record goes into a shell command.

**Out of scope.** The removal of the volume with its workspace (M3-S12, which removes each volume with the workspace label).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T02 Keep the controller identifier in two places

- Size: small
- Depends on: none
- Implements: STO-30, STO-44, STO-45
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/interfaces/data-model.md table 9 row "Controller identity file"
- Files: create `src/controller/store/controller-identity.ts`; create `src/controller/store/controller-identity.test.ts`; change the start sequence of the controller of M0-S4

**Goal.** The controller has one identifier that stays the same after a restart and after the loss of the store.

**Steps**
1. In `controller-identity.ts`, export `type IdentityFile = { controllerId: string; machine: string; stateDirectory: string }` with a `zod` schema. Use the module of M0-S3 that gives the path and the mode `0600` of the controller identity file.
2. Export `decideIdentity(store: Found<string>, file: Outcome<Found<IdentityFile>>, newId: () => string): IdentityDecision`. It is pure. Only the store: write the file with its identifier. Only the file: put its identifier into the store. The two with the same value: nothing. None: make a new identifier of 32 hexadecimal digits for the two.
3. A file that is not readable or not correct gives `{ stop: "file_not_readable", ... }`. It never leads to a new identifier.
4. Write the file with a temporary file, a sync and a rename. For a new identifier, write the store first and then the file.
5. Call the decision in the start sequence after the store is open and before a host gets a command. The rest of the controller gets the identifier from this place only.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-30: the identifier stays the same after a restart` | `src/controller/store/controller-identity.test.ts` | Two controllers with different directories have different identifiers. After a restart of each, the values are the same. |
| `STO-44: the file has the identifier of the store` | same | The two values agree, and the mode of the file is `0600`. |
| `STO-45: a controller without its store keeps its identifier` | same | The test deletes the store and starts the controller. The new store has the old identifier. |
| `STO-45: a file that is not readable stops the controller` | same | The file has the text `{` and the store is absent. The start stops with the path, and no new identifier is written. |

**Acceptance**

```sh
bun test src/controller/store/controller-identity.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `decideIdentity` has a test for each of the four combinations and for the file that is not readable.

**Out of scope.** The comparison of the machine and the directory (T03).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/store src/controller/installation src/controller/components src/shared/records`, use it, and do not make a second one.

### M2-S9-T02b Make the machine identifier

- Size: medium
- Depends on: M2-S9-T02
- Implements: none
- Secondary: STO-46
- Read: docs/specs/product/installation.md section 4.7; docs/specs/controller/store.md requirements STO-44 to STO-47 and STO-56
- Files: create `src/controller/installation/machine-id.ts`; create `src/controller/installation/machine-id.test.ts`; change `src/controller/store/controller-identity.ts`; change the start sequence of the controller

**Goal.** The machine identifier is the same after each start on one machine, and different after a copy of the directories to a second machine.

**Steps**
1. In `machine-id.ts`, export `readMachineValue(env: Record<string, string | undefined>, path = "/etc/machine-id"): Promise<Outcome<Secret, "no_machine_value">>`. Read the file and remove the line end. If the file is absent or empty, take the environment variable `MINDHEAD_MACHINE_VALUE` (for a container; the build container and the tests set it). The value must be 32 hexadecimal digits. With neither source, and for each other text, give `failure`.
2. Export `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>`.
3. The random value has 128 bits from the `IdSource`, as 32 hexadecimal digits, in the file `machine-random` of the state directory. If the file is absent, write it with a temporary name, the mode `0600`, a sync and a rename. If it is there and has a different form, give `random_not_usable` and do not replace it.
4. The identifier is the SHA-256, as 64 hexadecimal digits, of the machine value (32 characters) and then the random value (32 characters), with `Bun.CryptoHasher`.
5. Use it in the controller identity file of `src/controller/store/controller-identity.ts` as the machine. No release has a different form of this value, thus write no conversion.
6. Calculate it in the start sequence after the exclusive write access to the store and before the first connection to a host. A failure ends the start with the code 1 and `Mindhead cannot read the machine value in /etc/machine-id. Next step: give this machine a value, for example with "systemd-machine-id-setup", or set MINDHEAD_MACHINE_VALUE to 32 hexadecimal digits.` There is no third source and no default value.
7. Never store, print, log or send the machine value. The log can have the identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-46: the same machine gives the same identifier` | `src/controller/installation/machine-id.test.ts` | Two calls with one state directory and one machine value give the same 64 digits. The file `machine-random` has the mode `0600`. |
| `STO-46: a copied state directory on a different machine gives a different identifier` | same | The test copies the state directory and gives a second machine value. The identifiers differ, and the start of a controller from the copy stops with the message of STO-56 before a connection to a host. |
| `STO-46: an unreadable machine value stops the start` | same | An absent, an unreadable, an empty and a short file each give `no_machine_value`. The start ends with 1 and the cause, `fake-engine` got no command, and no file `machine-random` is there. |
| `STO-46: the machine value is not in a file or a message` | same | After a start, the value is absent from each file of the Mindhead directories, the output and the log. |

**Acceptance**

```sh
bun test src/controller/installation/machine-id.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `/etc/machine-id` is named in `machine-id.ts` only, except for the message.
- [ ] No environment variable or option replaces the machine value.

**Common mistakes.** Tests give `readValue` or a path. Do not add a default for a container without a machine value.

### M2-S9-T03 Stop a copied controller

- Size: small
- Depends on: M2-S9-T02b
- Implements: STO-46, STO-47, STO-56
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/store/controller-identity.ts`; change `src/controller/store/controller-identity.test.ts`

**Goal.** A copy of the Mindhead directories on a different machine or path cannot act with the identity of the original.

**Steps**
1. Get the machine identifier from `machineIdentifier` of `src/controller/installation/machine-id.ts` (M2-S9-T02b). Do not calculate a second form here.
2. Extend `decideIdentity`: if the file names a different machine or a different state directory, the decision is `{ stop: "copied", fileMachine, fileDirectory, presentDirectory }`. Compare the real path of the directory, so that a symbolic link gives no false stop.
3. If the store and the file have different identifiers, the decision is `{ stop: "identifiers_differ", storeValue, fileValue }`. This check comes before the check for a copy.
4. If `machineIdentifier` gives `failure` with `no_machine_value`, stop with `machine_not_known`: a check without its data fails.
5. Write the three messages in the error message form of M0-S4. The message for `copied` names the machine move, and the request for a new controller identifier, as its two next steps (STO-56). It tells that the two controllers would give contrary commands to one workspace.
6. The controller process ends with an exit code other than 0 before it starts a host check, an engine command or the server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-46 STO-56: a copy in a different directory stops` | `src/controller/store/controller-identity.test.ts` | The test copies the directories to a second path and starts a controller there. It ends with an error, the message names the two repairs, and `engine-calls.log` of the test isolation is absent. |
| `STO-46: a copy on a different machine stops` | same | The file has a different machine value. The result is the same. |
| `STO-47: two different identifiers stop the controller` | same | The message contains the two values. |
| `STO-46: a machine identifier that is not readable stops the controller` | same | The start ends with the cause, and no host gets a command. |

**Acceptance**

```sh
bun test src/controller/store/controller-identity.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The stop changes neither the store nor the file.
- [ ] The check runs at each start, not only for a new store.

**Out of scope.** The commands of the two repairs (M6-S5).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/store src/controller/diagnostics src/controller/components`, use it, and do not make a second one.

### M2-S9-T04 Refuse a controller that is not the owner

- Size: medium
- Depends on: M2-S9-T01
- Implements: STO-35, STO-36
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/interfaces/link-messages.md section 4 "The start of a session"
- Files: create `src/supervisor/owner-gate.ts`; create `src/supervisor/owner-gate.test.ts`; change `src/testing/linked-workspace.ts`; change the handler of `hello` and the request dispatch below `src/supervisor/`; change the reader of `hello` below `src/controller/transport/`; change the test supervisor below `src/testing/`

**Goal.** The supervisor does work only for the owner and sends agent requests only to the owner.

**Steps**
1. In `src/supervisor/owner-gate.ts`, export `class OwnerGate` with the constructor `(readRecord: () => Promise<Outcome<Found<OwnershipRecord>>>)` and `check(controllerId: string): Promise<Outcome<true, "not_owner" | "no_record">>`. `OwnershipRecord` and `OWNER_FILE` come from `src/shared/ownership.ts`.
2. The request `hello` gets the parameter `controllerId`. The gate reads the file again for each request of a link and compares. A read with `failure` or `unknown` refuses (design rule 3).
3. For a controller that is not the owner, `hello` answers with success and `{ access: "none", owner: { controllerId, controllerName } | null, ownerConnected: boolean }`, and without a workspace status. For the owner it adds `access: "owner"` to the present answer.
4. Each other request of a link without access gets an error response with the text `not_owner: <controller identifier of the owner>`. Put the check into the one dispatch function, before the search for the method. No event and no terminal data goes to such a link.
5. Send each agent request only on the newest link whose controller is the owner at that moment. Without one, wait as CMP-22 gives it.
6. In the controller, map `access: "none"` to `failure("not_owner", ...)` for the caller of the link and keep the owner data. Do not repeat the connection with the usual pause.
7. Let `makeLinkedWorkspace` of `src/testing/linked-workspace.ts` write an ownership record for its controller, because the end-to-end tests of the link need the access. Let the test supervisor answer `access: "owner"` if a test gives no other value.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-35: each request of a different controller is refused` | `src/supervisor/owner-gate.test.ts` | For each method that the supervisor has registered, a link with a different identifier gets `not_owner`, and no handler ran. The test reads the list of methods from the dispatch table. |
| `STO-35: a record that is absent or not readable refuses all` | same | `found: false`, `failure` and `unknown` in turn. The own request is refused each time. |
| `STO-36: an agent request goes only to the owner` | same | Two links are open, the second one from a different controller. A request from the agent socket arrives only at the first one. |
| `STO-35: hello gives a different controller no status` | same | The answer has the owner and `ownerConnected: true`, and no terminal, port or file name. |

**Acceptance**

```sh
bun test src/supervisor/owner-gate.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The dispatch function has one call of the gate. No handler checks the owner by itself.
- [ ] A new method is refused for others without additional code.

**Common mistakes.** The identifier in `hello` is a statement of a program that can use the engine. The gate protects against a second honest controller, not against a person with engine access. Do not add a password. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T05 Control only the own workspaces

- Size: medium
- Depends on: M2-S9-T01, M2-S9-T04
- Implements: STO-33
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/lifecycle/control.ts`; create `src/controller/lifecycle/control.test.ts`; change `src/controller/lifecycle/reconcile.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/stop.ts`; change `src/controller/lifecycle/restart.ts`

**Goal.** The controller sends no command that changes a workspace of a different owner.

**Steps**
1. In `control.ts`, add `checkControl(deps, workspaceId): Promise<Outcome<true, "adopted" | "not_owner" | "no_record">>`. It needs a record that is not adopted and an ownership record with the own identifier. Let `isControlled` of this file use it, so that one function decides.
2. Export `runControlled<T>(deps, workspaceId, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T>>): Promise<Outcome<T>>`. It takes the lock of `src/controller/lifecycle/workspace-lock.ts`, calls `checkControl`, and then does the work. Use it for a start, a stop, a restart and each action of the reconciliation other than T8 and T17. `failure` and `unknown` end the sequence before the first command that changes something.
3. The first start of a workspace is the one exception: `createWorkspace` writes the ownership record in its step `containers`, before the main container. Give `runControlled` the option `firstStart: true` for a record in `creating` with the agent-start mark `none`. There, `no_record` permits the work, and `not_owner` still refuses it.
4. `archiveWorkspace` of `src/controller/lifecycle/marks.ts` gets its stop through `stopWorkspace`, thus it needs no check of its own. Only the mark in the local store changes without control.
5. For the result `not_owner`, call `deps.onNotOwner(workspaceId, owner)` one time for each sequence. T08 gives this function its work.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-33: a different controller changes nothing` | `src/controller/lifecycle/control.test.ts` | A second controller with a record of the workspace requests a start, a stop, a restart and an archive. Each one gives an error with the owner, and the engine got no command that changes an object. |
| `STO-33: a reconciliation leaves the workspace of a different owner` | same | The state is `error`, the container runs, and the owner is a different one. No `stop` goes out. |
| `STO-33: an owner that is not known refuses` | same | The read of the record gives no answer. The stop gives an error with the cause. |
| `STO-33: a first start works without a record and not with a different owner` | same | A record in `creating` with the mark `none` and no ownership record starts. The same with the record of a different controller is refused. |

**Acceptance**

```sh
bun test src/controller/lifecycle/control.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `grep -rn 'locks.run' src/controller/lifecycle` shows only `control.ts` and the reconciliation actions T8 and T17.

**Out of scope.** The removal (M3-S12), which also uses `runControlled`.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T06 Take over one workspace

- Size: medium
- Depends on: M2-S9-T05
- Implements: STO-37, STO-38, STO-43
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: create `src/controller/store/takeover.ts`; create `src/controller/store/takeover.test.ts`; change `tests/e2e/ownership.test.ts`

**Goal.** A command of a person makes this controller the owner, and of two controllers at the same time only one succeeds.

**Steps**
1. In `takeover.ts`, export `takeOver(deps, command: { workspaceId: string; by: "person"; expected: { controllerId: string; revision: number } | "absent" }): Promise<Outcome<{ earlierOwner: string | null }, TakeoverRefusal>>`. `TakeoverRefusal` is `"owner_changed" | "not_adopted" | "no_workspace"`.
2. Run it with `runOperation` of `src/controller/store/`: the intention is in the store before the write on the host. It works in the lock of the workspace.
3. Call `writeOwnership` of `src/controller/store/ownership-record.ts` with the own identifier and the expected revision. `changed` gives `failure("owner_changed", ...)` with the present owner.
4. After an `unknown` write, read the record. The own identifier with a revision above the expected one is a `success`. A different owner is `owner_changed`. A read without an answer stays `unknown`, and the workspace stays adopted.
5. After a `success`, open the link and call `firstContact` of `src/controller/lifecycle/after-takeover.ts`. If the main container does not run, only remove `adopted` from the record and set `agentHeld`.
6. If a controller finds an open takeover operation at its start, it reads the ownership record and continues or ends the operation by the same rules.
7. No timer, no host check and no request of an agent calls `takeOver`. Its `by` has only the value `person`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-38: two takeovers at the same time give one owner` | `src/controller/store/takeover.test.ts` | 100 trials with two controllers, a temporary directory for each trial and the real write script. Each pair gives one `success` and one `owner_changed`, and the record names the winner. Run 10 trials at a time. |
| `STO-37: discovery changes no owner` | same | A controller with an empty store adopts the workspace and does three host checks. The record on the host has the same bytes. After `takeOver` it names the new controller. |
| `STO-38: a lost answer of the write is examined` | same | The engine gives no answer after the write. The read shows the own identifier, and the result is `success`. A read without an answer gives `unknown`. |
| `STO-43: an adopted workspace of the own identifier needs a takeover` | same | The record on the host has the own identifier, and the local record is adopted. A stop is refused. After `takeOver` the stop succeeds. |
| `STO-37: a takeover keeps the agent` | `tests/e2e/ownership.test.ts` | A second controller takes over a workspace that runs. The process identifier of the test agent is the same, and the second controller gets the terminals. |

**Acceptance**

```sh
bun test src/controller/store/takeover.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `takeOver` has one caller for each command of a person.
- [ ] The write on the host is the one moment at which the owner changes.

**Out of scope.** The confirmation (T07), the message to the earlier owner (T08) and the recovery of the records (T09).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T07 Show the link of the owner before a takeover

- Size: small
- Depends on: M2-S9-T04, M2-S9-T06
- Implements: STO-48, STO-49
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/store/takeover.ts`; change `src/controller/store/takeover.test.ts`

**Goal.** A person learns before the confirmation that the owner is connected, and a confirmed takeover then goes on.

**Steps**
1. Export `planTakeover(deps, workspaceId): Promise<Outcome<{ owner: { controllerId; controllerName } | null; revision: number | "absent"; ownerConnected: Outcome<boolean>; effect: string }>>`. It opens a link for one `hello` and reads `ownerConnected`. Without a main container that runs, `ownerConnected` is `success(false)`; without an answer it is `unknown`.
2. `effect` is a text for the person. It names the workspace, the owner and one of the three conditions of `ownerConnected`. The caller of `takeOver` must give the `expected` value of this plan (STO-48).
3. `takeOver` has no check of `ownerConnected`: a confirmed takeover goes on although the owner has a link (STO-49).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-48: the plan shows the link of the owner` | `src/controller/store/takeover.test.ts` | The owner has a link. `planTakeover` gives `ownerConnected` `true`, and `effect` names the owner. No record changed. Without an answer, `effect` says that it is not known. |
| `STO-49: a confirmed takeover works with a link of the owner` | same | The second controller is the owner after `takeOver` with the `expected` value of the plan. |
| `STO-48: a plan that is old is refused` | same | The owner changed after the plan. `takeOver` gives `owner_changed` with the present owner. |

**Acceptance**

```sh
bun test src/controller/store/takeover.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `planTakeover` changes nothing on the host and nothing in the store.

**Out of scope.** The confirmation of a client (M4-S3 and M5-S3). The message to the earlier owner (T08).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T08 Tell the earlier owner about the loss

- Size: medium
- Depends on: M2-S9-T05, M2-S9-T07
- Implements: STO-50, STO-51
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/supervisor/owner-gate.ts`; change `src/supervisor/owner-gate.test.ts`; create `src/controller/lifecycle/lost-ownership.ts`; create `src/controller/lifecycle/lost-ownership.test.ts`; change `src/controller/lifecycle/host-events.ts`; change the workspace record below `src/shared/records/`

**Goal.** The link of the earlier owner closes after a takeover, and its person learns one time that the workspace is lost for it.

**Steps**
1. In `src/supervisor/owner-gate.ts`, after a `hello` of the new owner, send the event `ownership` with `{ owner }` on each link of a different controller and then close this link (STO-50). Also compare the record every 10 seconds, so that the links close when the new owner does not connect.
2. In `lost-ownership.ts`, export `ownershipLost(deps, workspaceId, owner)`. Call it for the event `ownership`, for a `hello` with `access: "none"`, and for `not_owner` of `checkControl`.
3. It sets `adopted: true` and `lostOwnership` in the record in one transaction, and adds one message with the name of the workspace, the new owner and the next step. If `lostOwnership` is already there, it does nothing (STO-51). It stops no container.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-50: the link of the earlier owner closes` | `src/supervisor/owner-gate.test.ts` | The first link gets the event `ownership` and then its end. A terminal request on it before the end gets `not_owner`. |
| `STO-50: the link closes also when the new owner does not connect` | same | The record changes on the disk. After 10 seconds of the test clock the old link is closed. |
| `STO-51: the person gets one message` | `src/controller/lifecycle/lost-ownership.test.ts` | The event, a new `hello` and a host check all tell the loss, and the controller restarts between them. The store has one message with the name of the workspace. |

**Acceptance**

```sh
bun test src/supervisor/owner-gate.test.ts src/controller/lifecycle/lost-ownership.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The earlier owner sends no command to the workspace after the event.
- [ ] `ownership` is an event of the supervisor and not an agent request.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T09 Recover the records from the host

- Size: medium
- Depends on: M2-S9-T06
- Implements: STO-39, STO-41, STO-54
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/workspaces/lifecycle.md section 4.9
- Files: create `src/controller/store/recovery.ts`; create `src/controller/store/recovery.test.ts`; change `src/controller/store/takeover.ts`; change `src/controller/lifecycle/adoption.ts`; change `tests/e2e/ownership.test.ts`

**Goal.** A controller without its records gets a usable workspace and project after the takeover, with no permission that the host data gives.

**Steps**
1. In `recovery.ts`, export `recoverRecords(deps, workspaceId): Promise<Outcome<{ projectMade: boolean }, "label_data" | "origin_not_available">>`. `takeOver` calls it after the write of the ownership record and before `firstContact`.
2. Read the label data again with `readLabelData` of `src/shared/label-data.ts`. Update the workspace record with the branch, the base commit, the harness and the role. A workspace with a record that is newer than the label keeps the values of the record.
3. If this controller has no project record other than the one of the adoption, make the project usable: get the mirror from the source address with the function of M1-S5, and write the base git reference.
4. Export the pure function `publicationAfterRecovery(value: unknown): "ask" | "deny"`. Only `deny` gives `deny`; each other value gives `ask` (STO-54). Use it here and in `src/controller/lifecycle/adoption.ts`.
5. If the origin gives no answer, keep the ownership, keep the records, and add a problem with the cause to the project. The next refresh tries again. Do not delete a project without a mirror.
6. A project record that a person made before the takeover stays without a change, also its publication setting.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-39: the records come back from the host` | `src/controller/store/recovery.test.ts` | The test saves the label data, deletes the store and starts the controller. After the takeover, the name, the branch, the base commit, the harness, the source address and the main branch agree with the label data. |
| `STO-54: the publication setting after a recovery` | same | `allow`, `ask`, `deny`, an absent value and an unknown word give `ask`, `ask`, `deny`, `ask` and `ask`. |
| `STO-41: an adoption changes no ownership` | same | Correct labels and no local record. The record is made, the ownership record has the same bytes, and the supervisor got no request. |
| `STO-39: an origin without an answer keeps the workspace` | same | The mirror cannot be made. The owner is the new controller, and the project has a problem with the cause. |
| `STO-39 LFC-41 LFC-50: a real workspace continues after a lost store` | `tests/e2e/ownership.test.ts` | The store of the controller is deleted. After adoption and takeover, the test agent has the same process identifier. A second workspace without an agent terminal gets no agent before a start command. |
| `STO-39 CMP-35: the name of the supervisor is used` | same | The workspace got a new name with `rename` before the loss. After the takeover, the record has this name. |

**Acceptance**

```sh
bun test src/controller/store/recovery.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `publicationAfterRecovery` is the only code that reads the publication setting of label data.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T10 Take a legacy workspace with a record

- Size: medium
- Depends on: M2-S9-T08
- Implements: STO-40
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery", last paragraph
- Files: change `src/controller/lifecycle/control.ts`; change `src/controller/lifecycle/control.test.ts`; change `src/controller/lifecycle/host-events.ts`; change `src/controller/lifecycle/adoption.ts`; change the workspace record below `src/shared/records/`

**Goal.** A workspace without an ownership record gets this controller as its owner only if the controller made the record itself.

**Steps**
1. Give each workspace record the field `origin: "made" | "adopted"`. `createWorkspace` writes `made`, and the adoption writes `adopted`. The value never changes, also not after a takeover. A migration gives `made` to a record without the field that is not adopted.
2. In `control.ts`, export `claimLegacyWorkspace(deps, workspaceId): Promise<Outcome<{ claimed: boolean }>>`. `onHostOnline` of `src/controller/lifecycle/host-events.ts` calls it before the reconciliation.
3. It claims only if `readOwnership` gave `success` with `found: false`, `origin` is `made`, and `adopted` is `false`. It writes the record with `expectedRevision: "absent"`.
4. `failure` and `unknown` of the read give no claim. The result `changed` of the write means that a different controller was faster: call `ownershipLost` of `src/controller/lifecycle/lost-ownership.ts`.
5. A main container without the mount `/mindhead/owner` keeps running. Its supervisor refuses each request, because it cannot read a record. Show the problem that the workspace needs a start, which makes the mount.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-40: a record that the controller made gives the ownership` | `src/controller/lifecycle/control.test.ts` | The host has no ownership record. After `onHostOnline`, it has one with the own identifier. |
| `STO-40: an adopted record gives no ownership` | same | No local record at first. After the adoption, two host checks and a restart of the controller, there is still no ownership record. |
| `STO-40: a read without an answer gives no ownership` | same | The engine gives no answer. No write went out. |
| `STO-40 DAT-24: a container with labels made by hand is not controlled` | same | A stop is refused because the ownership record is absent. |

**Acceptance**

```sh
bun test src/controller/lifecycle/control.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The three conditions of step 3 are in one `if`, with `// STO-40`.

**Common mistakes.** Do not take `found: false` from a read that failed. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T11 Show the owner of a workspace

- Size: small
- Depends on: M2-S9-T05
- Implements: STO-34
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/lifecycle/workspace-view.ts`; change `src/controller/lifecycle/workspace-view.test.ts`; change `src/controller/lifecycle/adoption.ts`

**Goal.** The data for each client has the name, the host and the owner of each workspace that this controller does not own.

**Steps**
1. Read the ownership record of each adopted workspace with `readOwnership` of `src/controller/store/ownership-record.ts`, at the adoption and at each host check of its host. Keep the answer in memory with its time, as an `Outcome`.
2. Add `owner: Outcome<{ controllerId: string; controllerName: string } | null>` to `WorkspaceView` in `workspace-view.ts`. `null` means that the engine said that there is no record.
3. A read with `failure` or `unknown` stays so in the view, with its cause. It never becomes `null` and never the own identifier.
4. Add `own: boolean` for a record that names this controller. An adopted workspace with `own: true` still needs a takeover.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-34: a workspace of a different owner has its name, host and owner` | `src/controller/lifecycle/workspace-view.test.ts` | A controller with an empty store adopts a workspace of a second controller. The view has the three values. |
| `STO-34: an owner that is not known is shown as not known` | same | The read gives no answer. `owner` is `unknown` with the cause. |
| `STO-34: no ownership record is a fact` | same | The engine says that the volume is absent. `owner` is `success(null)`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/workspace-view.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The view has no default for the owner.

**Out of scope.** The texts of the clients (M3-S2 and M4-S3).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T12 Take over all workspaces of one owner

- Size: small
- Depends on: M2-S9-T09, M2-S9-T11
- Implements: STO-52, STO-53
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery", paragraph "A takeover is a separate operation"
- Files: create `src/controller/store/takeover-all.ts`; create `src/controller/store/takeover-all.test.ts`

**Goal.** One command of a person takes over each workspace of an owner on all hosts, with one result for each of them.

**Steps**
1. In `takeover-all.ts`, export `planTakeoverAll(deps, controllerId: string): Promise<{ plans: TakeoverPlan[]; hostsNotKnown: { hostId: string; cause: string }[] }>`. It takes each workspace whose `owner` in `readWorkspaceViews` of `src/controller/lifecycle/workspace-view.ts` is this identifier, also the own identifier, and calls `planTakeover` of `src/controller/store/takeover.ts` for it.
2. A host without an answer goes into `hostsNotKnown`. The answer never says that this host has no workspace.
3. Export `takeOverAll(deps, plans): Promise<{ workspaceId: string; result: Outcome<{ earlierOwner: string | null }, string> }[]>`. It has one entry for each plan, in the same sequence.
4. Run at most 4 takeovers at the same time. A `failure` or an `unknown` of one does not stop the others (STO-53).
5. A repeat of the command after an interruption takes over only the workspaces whose owner is still the earlier one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-52: one command takes all workspaces of an owner` | `src/controller/store/takeover-all.test.ts` | Three workspaces of one owner on two hosts, and one of a different owner. After the command, the three have the new owner and the fourth one did not change. |
| `STO-53: one failure does not stop the others` | same | The write for one workspace fails. The answer has two successes and one failure with its cause. |
| `STO-52: a host without an answer is named` | same | One host gives no answer. `hostsNotKnown` has it with the cause. |
| `STO-52: the own identifier after a lost store` | same | The controller has its identifier from the identity file and only adopted records. The command makes all of them controlled. |

**Acceptance**

```sh
bun test src/controller/store/takeover-all.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `takeOverAll` calls `takeOver` and has no write of its own.

**Out of scope.** The commands `mindhead takeover` and `mindhead takeover --owner` (M5-S3).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S9-T13 Add the demonstration of the takeover

- Size: small
- Depends on: M2-S9-T03, M2-S9-T08, M2-S9-T09, M2-S9-T10, M2-S9-T12
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s9.ts`; change `src/controller/lifecycle/host-events.test.ts`

**Goal.** One script shows the deliveries of the sprint with two controllers on one engine.

**Steps**
1. Create `scripts/dev/demo-m2-s9.ts` with two controllers A and B, each with a temporary `MINDHEAD_HOME`, and one engine. Step 1 makes two workspaces with A and prints their ownership records.
2. Step 2 tries to change the record from a terminal of the workspace and prints the error.
3. Step 3 lets B adopt the two workspaces, requests a stop from B, and prints the refusal with the owner A.
4. Step 4 prints the plan of a takeover with `the owner has a link`, confirms it, and prints the new owner and the unchanged process identifier of the agent.
5. Step 5 prints the one message of A about the lost workspace, and that the link of A closed.
6. Step 6 deletes the store of B, starts B again, prints the same controller identifier, and takes over all workspaces of B with one command. It prints one result for each.
7. In `host-events.test.ts`, add the test for two owners on one host with `checkControl` of `src/controller/lifecycle/control.ts`.
8. Print `STEP <n> OK: <text>` for each step and `M2-S9 DEMO PASSED` at the end. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-36: the controller connects only to its own workspaces on a shared host` | `src/controller/lifecycle/host-events.test.ts` | The host has active, archived and stopped workspaces of two owners. When it comes online, a link opens only for the active workspaces of the own identifier. |

**Acceptance**

```sh
bun test src/controller/lifecycle/host-events.test.ts
bun scripts/dev/demo-m2-s9.ts
bun run trace M2-S9
bun run check
```

Expected: each test of the table passes with `0 fail`; six lines `STEP <n> OK` and the last line `M2-S9 DEMO PASSED`; the trace prints `0 requirements without a test`; `bun run check` exits with 0.

**Done when**
- [ ] The script leaves no container, volume or network of A and B.
- [ ] B has two workspaces before step 6: it takes over the second one after step 5.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| STO-33 | A removal from a controller that is not the owner changes nothing. | M3-S16 |
| STO-34 | `mindhead ls` shows the name, the host and the owner. | M3-S15 |
| STO-34 | The window shows the name, the host and the owner. | M4-S12 |
| STO-35 | Each method that a later sprint adds is refused for a controller that is not the owner. | M6-S8b |
| STO-36 | A real agent command goes only to the owner. | M5-S12 |
| STO-48 | The window shows the link of the owner before the confirmation of a takeover. | M4-S12 |
| STO-51 | The person sees the message in the needs list one time. | M4-S13 |
| STO-56 | The two repairs that the message names exist as commands. | M6-S8b |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S9
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s9.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 3 shows a refusal with the owner. Step 6 shows two results of one command. The last line is `M2-S9 DEMO PASSED`.
