# M2-S8 Stop, restart and reconciliation

Milestone: M2 workspace
Sprint: M2-S8
Depends on: M2-S7
Requirements: CMP 28-30, 32, 34-36; LFC 25-27, 29-33, 36, 41, 47-51, 53
Specifications: docs/specs/controller/components.md, docs/specs/workspaces/lifecycle.md
Tasks: 11
New dependencies: none

## Goal

A person stops and restarts a workspace, and its files stay.
When a host answers, the controller compares the store with the containers of the host, corrects the store and continues what did not end.
A workspace that the controller finds through its labels gets a record, but no control.

## Prerequisites

`startWorkspace` of M2-S7 brings a workspace to `running`.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace M2-S7
```

Expected: exit code 0; `true`; `0 requirements without a test`.

## Deliveries

- D1: Stop and restart keep the volumes and obey LFC-25 to LFC-27 (M2-S8-T01, M2-S8-T02, M2-S8-T03, M2-S8-T05)
- D2: The reconciliation compares the store with the container list of a host and acts only on known results (LFC-29 to LFC-33, LFC-47 to LFC-49) (M2-S8-T04, M2-S8-T05, M2-S8-T06)
- D3: The controller finds workspaces by their labels and checks the label data before use (CMP-28 to CMP-36) (M2-S8-T07, M2-S8-T08, M2-S8-T09, M2-S8-T10)
- D4: Adoption makes a local record and leaves the owner unchanged (LFC-36, LFC-41, LFC-50, LFC-51, LFC-53) (M2-S8-T08, M2-S8-T09)

## Tasks

### M2-S8-T01 Stop a workspace on a command

- Size: medium
- Depends on: none
- Implements: LFC-26
- Read: docs/specs/workspaces/lifecycle.md section 4.5 last two paragraphs, and section 5 table 3 rows T7 and T9; docs/specs/quality/diagnostics.md requirements DGN-46 to DGN-48
- Files: create `src/controller/lifecycle/stop.ts`; create `src/controller/lifecycle/stop.test.ts`; create `tests/e2e/stop.test.ts`; change `src/controller/lifecycle/marks.ts`

**Goal.** A stop command ends the containers of a workspace, keeps its volumes, and stores `stopped` only after the engine showed it.

**Steps**
1. In `stop.ts`, export `stopWorkspace(deps: LifecycleDeps, workspaceId): Promise<Outcome<{ state: "stopped" }, string>>`. It runs in the lock of `src/controller/lifecycle/workspace-lock.ts`.
2. From `running`, do T7 with `changeState` of `src/controller/lifecycle/transitions.ts` and the stop cause `stop_command`, before the first engine command. From `stopped`, answer with `success` and send no command. From `error` and `removing`, answer with `failure("not_permitted", ...)`.
3. Close the link after T7 with the reason `stopped`, so that it does not open again. Before that, read the supervisor log with `supervisor.log`; an answer that does not come in 5 seconds does not hold the stop.
4. Call `stopContainers` of `src/controller/lifecycle/stop-containers.ts`. After `success`, do T9. After `failure` or `unknown`, keep `stopping` and return the text of the engine as an error (LFC-26).
5. A second stop command in the state `stopping` calls `continueStopping` of `src/controller/lifecycle/failed-start.ts`.
6. Let `archiveWorkspace` of `src/controller/lifecycle/marks.ts` get its stop through `stopWorkspace`, after it set the mark.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-26: a container that runs keeps the state stopping` | `src/controller/lifecycle/stop.test.ts` | The engine answers `stop` with an error, and the read shows a container that runs. The state is `stopping`, and the caller gets the text of the engine. |
| `LFC-26: no answer keeps the state stopping` | same | `stop` and `inspect` give no answer. The state is `stopping`, and the result is `unknown`. |
| `LFC-3: the store has stopping before the first engine command of a stop` | same | The engine holds its first command, and the test ends the controller child with `SIGKILL`. The store has `stopping`. |
| `LFC-26: a stop keeps the volumes and the network` | `tests/e2e/stop.test.ts` | A file is in `/workspace` and in `/home/agent`. After the stop, no container of the workspace runs, the state is `stopped`, and the volumes and the network are there. |

**Acceptance**

```sh
bun test src/controller/lifecycle/stop.test.ts
bun test tests/e2e/stop.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `stopWorkspace` removes no object.
- [ ] The three results of `stopContainers` have a test each.

**Out of scope.** The removal of a workspace (M3-S12).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T02 Restart a workspace

- Size: small
- Depends on: M2-S8-T01
- Implements: none
- Read: docs/specs/workspaces/lifecycle.md section 4.5 and section 5 table 3 row T6
- Files: create `src/controller/lifecycle/restart.ts`; create `src/controller/lifecycle/restart.test.ts`; change `tests/e2e/stop.test.ts`

**Goal.** A restart command replaces the containers of a workspace that runs, and the agent continues its conversation.

**Steps**
1. In `restart.ts`, export `restartWorkspace(deps, workspaceId): Promise<Outcome<{ state: "running" }, string>>`. From `stopped` and `error` it calls `startWorkspace` of `src/controller/lifecycle/start.ts`. From `creating`, `stopping` and `removing` it gives `failure("not_permitted", ...)`.
2. From `running`, first read the main container. An `unknown` read ends the restart with an error before a change of the stored state.
3. Then do T6, close the link, and call `stopContainers`. An answer other than `success` ends the start with `endFailedStart` of `src/controller/lifecycle/failed-start.ts`.
4. Then run the start steps with `replaceContainers(deps, workspaceId, "restart")` of `src/controller/lifecycle/read-before-start.ts`. The agent-start mark `started` makes the agent program continue.
5. Export `processesThatEnd(link): Promise<Outcome<string[]>>` with the request `others`, so that a client can show the list before a restart.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a restart goes from running through creating to running` | `src/controller/lifecycle/restart.test.ts` | The recorded transitions are T6 and T4. The state is never `stopped`. |
| `LFC-16: a restart tells the agent program to continue` | same | The `term.open` of the agent has the arguments of `resume()`. |
| `a restart without an answer to the read changes nothing` | same | The engine gives no answer to `inspect`. The state is `running`, and no `stop` went out. |
| `LFC-13: a restart keeps the files` | `tests/e2e/stop.test.ts` | A file in `/workspace` and a commit are there after the restart. The main container has a new identifier. |

**Acceptance**

```sh
bun test src/controller/lifecycle/restart.test.ts
bun test tests/e2e/stop.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `restartWorkspace` has no copy of the start sequence: it calls the same steps.

**Out of scope.** The move to a newer image (M5-S7).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T03 End a start for a stop command

- Size: medium
- Depends on: M2-S8-T01
- Implements: LFC-25
- Read: docs/specs/workspaces/lifecycle.md section 4.12, and section 5 table 3 row T5
- Files: change `src/controller/lifecycle/stop.ts`; change `src/controller/lifecycle/start.ts`; create `src/controller/lifecycle/stop-during-start.test.ts`; change `src/controller/lifecycle/workspace-lock.ts`

**Goal.** A stop command that comes during a start ends the start at once and leaves no failed start.

**Steps**
1. Give each start an `AbortController` that `WorkspaceLocks` of `src/controller/lifecycle/workspace-lock.ts` keeps. Export `endStart(workspaceId, cause: "stop_command" | "removal_command"): Promise<void>` from `start.ts`. It aborts the running step and waits until the sequence left the lock.
2. Each engine command and each link request of a step gets the abort signal. A command that the signal ended gives `unknown` with the cause `interrupted`.
3. After an abort by a command, `startWorkspace` does not call `endFailedStart`. It does T5 with the cause of the command, makes no explanation and writes no failed start.
4. In `stopWorkspace`, for the state `creating`: call `endStart`, then `stopContainers`, then T9. The start command that waited gets `failure("ended_by_command", ...)`.
5. An image build that a second start needs continues (IMG-24): abort only the wait of this start for the build.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-25: a stop during each step ends the start` | `src/controller/lifecycle/stop-during-start.test.ts` | For each step name in a separate trial, the test holds the step and sends a stop. The states are `creating`, `stopping` and `stopped`. The number of failed starts is 0, and there is no explanation. |
| `LFC-25: a container that a late create made is stopped` | same | The abort comes during `create`, and the container appears after it. `stopContainers` reads by label, stops it, and only then the state is `stopped`. |
| `LFC-25: a stop during a continued start` | same | The start continues after the end of a controller. The stop has the same result. |

**Acceptance**

```sh
bun test src/controller/lifecycle/stop-during-start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `stopContainers` finds the containers by the workspace label and not by a list of the start.
- [ ] The stop command does not wait for the time limit of the step.

**Out of scope.** The removal command during a start (M3-S12), which uses `endStart` with `removal_command`.

**Common mistakes.** Do not treat `interrupted` as a failure of the step: it gives a false failed start. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T04 Compare the store with a host

- Size: medium
- Depends on: M2-S8-T01
- Implements: LFC-29, LFC-30, LFC-31
- Read: docs/specs/workspaces/lifecycle.md section 4.8; docs/specs/hosts/engine-results.md section 4 "The list of containers" and "Host checks"
- Files: create `src/controller/lifecycle/reconcile.ts`; create `src/controller/lifecycle/reconcile.test.ts`; create `src/controller/lifecycle/host-events.ts`; change the workspace record below `src/shared/records/`; change the file of the host check below `src/controller/hosts/` or `src/controller/engine-results/`

**Goal.** At each host check the stored states agree with the containers that the engine reported, and a workspace that works gets only reads.

**Steps**
1. In `reconcile.ts`, export the pure function `planReconciliation(record: WorkspaceRecord, containers: ContainerReport[], hello: HelloFacts | null): ReconcileAction[]`. `ReconcileAction` is a union with `kind`. It starts with `{ kind: "none" }` and `{ kind: "main_ended"; exitCode: number | null; outOfMemory: boolean }`.
2. Export `reconcileHost(deps, hostId, list: Outcome<ContainerReport[]>): Promise<void>`. For `failure` and `unknown` it does nothing. For `success` it groups the containers by their workspace label and does the actions of each controlled workspace in its lock.
3. In the lock, read the record and the main container again before an action. If they changed, plan again. A workspace in the middle of a sequence has the lock, thus the reconciliation comes after it.
4. For a `running` workspace whose main container does not run or is absent, do T8 and store `{ exitCode, outOfMemory, endedAt }` with it (LFC-31). `docker inspect` and `podman inspect` give `State.ExitCode`, `State.OOMKilled` and `State.FinishedAt`. An absent container stores `exitCode: null`.
5. For a `running` workspace whose main container runs and has the stored supervisor instance, the plan is `none` (LFC-30).
6. In `host-events.ts`, export `connectLifecycle(deps)`. It calls `reconcileHost` with the container list of each host check. When a link of a `running` workspace ends, it reads the main container at once and reconciles this one workspace (LFC-29).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-29: the end of a link leads to a read of the main container` | `src/controller/lifecycle/reconcile.test.ts` | The test supervisor closes the link. The next engine command is an `inspect` of the main container. |
| `LFC-13 LFC-30: a workspace that works gets only reads` | same | Two reconciliations of a `running` workspace with the same supervisor instance. The engine got only `ps` and `inspect`. |
| `LFC-31: a main container that ended gives stopped with its exit code` | same | The list shows an end with the code 137 and a lack of memory. The state is `stopped`, and the record has the two values. |
| `LFC-31: a list that is not known changes nothing` | same | `failure` and `unknown` for the list. The store file has the same records. |

**Acceptance**

```sh
bun test src/controller/lifecycle/reconcile.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `planReconciliation` is pure and has the full decision. `reconcileHost` only does the actions.
- [ ] No action occurs for a workspace whose record is adopted, other than T8 and T17.

**Out of scope.** The other actions (T05 and T06).

**Common mistakes.** A workspace that is not in a successful list has no container. A workspace of a list that failed has an unknown container. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T05 Continue what did not end

- Size: medium
- Depends on: M2-S8-T04
- Implements: LFC-27, LFC-32, LFC-33
- Read: docs/specs/workspaces/lifecycle.md sections 4.8 and 4.10
- Files: change `src/controller/lifecycle/reconcile.ts`; change `src/controller/lifecycle/reconcile.test.ts`; change `src/controller/lifecycle/host-events.ts`

**Goal.** A stop that did not end continues without a command, and a container without permission to run gets a stop.

**Steps**
1. Add the actions `{ kind: "continue_stopping" }`, `{ kind: "stop_after_error" }` and `{ kind: "stop_archived" }` to `ReconcileAction` of `reconcile.ts`.
2. The state `stopping` gives `continue_stopping`. Its action calls `continueStopping` of `src/controller/lifecycle/failed-start.ts`, which does T9 or T10 by the stored cause.
3. The state `error` with one container of the workspace that runs gives `stop_after_error`: T13 with the cause `failed_start`, `stopContainers`, then T10. The explanation in the record stays the same (LFC-32).
4. The archived mark with one container that runs gives `stop_archived`: T7 for `running`, `stopContainers`, then T9. For the stored state `stopped`, stop the containers without a transition. This action has priority over all actions for a container that runs (LFC-33).
5. The state `removing` gives the action `{ kind: "continue_removal" }`. It calls `deps.continueRemoval(workspaceId)`, which gives `failure("not_available", ...)` until M3-S12. The state does not change.
6. At the start of the controller, call `reconcileHost` for each host after its first successful container list. A controller that ended during a stop thus continues it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-27: a stop continues when the engine accepts it` | `src/controller/lifecycle/reconcile.test.ts` | The state is `stopping` after an error of the engine. Then the engine accepts `stop`. After one host check the state is `stopped`. |
| `LFC-27: a new controller continues a stop` | same | The test ends the controller child in `stopping` and starts a new one. The state becomes `stopped` without a command. |
| `LFC-32: a container of a workspace in error is stopped` | same | The state is `error`, and the main container runs. The states are `stopping` and `error`, the container does not run, and the explanation is the same text. |
| `LFC-33: an archived workspace is stopped when its host answers` | same | The mark was set on a host without an answer. After the host answers, the containers do not run and the state is `stopped`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/reconcile.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The start and the host check use the same function. There is no second code path for a new controller.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T06 Decide about a container that runs again

- Size: medium
- Depends on: M2-S8-T05
- Implements: LFC-47, LFC-48, LFC-49
- Read: docs/specs/workspaces/lifecycle.md section 4.3, and section 4.8 from "A main container can run although"
- Files: change `src/controller/lifecycle/reconcile.ts`; change `src/controller/lifecycle/reconcile.test.ts`; create `tests/e2e/reconcile.test.ts`; change `src/controller/lifecycle/transitions.ts`; change the workspace record below `src/shared/records/`

**Goal.** A `stopped` workspace whose main container runs is connected, continued or stopped, by what the controller knows about its end.

**Steps**
1. Store with each T8 the value `stoppedBy: "itself"` and with each T9 the value `stoppedBy: "command"`.
2. For the state `stopped` and a main container that runs, open the link for one `hello` before the plan. If `hello` gives no answer, the plan is `none`, and the next host check tries again.
3. Add the action `{ kind: "connect" }`: an agent terminal is there. Do T17, store the supervisor instance and the mark `started`, and keep the link open (LFC-47).
4. Add the action `{ kind: "continue_agent" }`: no agent terminal and `stoppedBy: "itself"`. Do T17, then T6, and run the start (LFC-48).
5. Add the action `{ kind: "stop_again" }`: no agent terminal and `stoppedBy: "command"`. Stop the containers and keep the state `stopped` (LFC-49).
6. For the state `running` and a supervisor instance that differs from the stored one, the plan is `{ kind: "new_instance" }`: do T6 and run the start.
7. A record with the mark of a snapshot run gives `none` for all of these actions. M3-S11 sets this mark.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-47: a stopped workspace with an agent terminal becomes running` | `src/controller/lifecycle/reconcile.test.ts` | The state is `stopped`, and the test supervisor has an agent terminal. The state is `running`, and the engine got no `stop`. |
| `LFC-48: a container that the engine started again continues its agent` | same | The first list shows an end, the second one a container that runs with a new supervisor instance. The transitions are T8, T17, T6 and T4, and the agent program gets `resume()`. |
| `LFC-49: a container that runs after a stop command is stopped` | same | The containers are stopped, no `term.open` went out, and the state is `stopped`. |
| `LFC-47: no answer to hello decides nothing` | same | The container runs, and the supervisor does not answer. The state stays, and the engine got no `stop`. |
| `LFC-48: a killed main container continues on a real engine` | `tests/e2e/reconcile.test.ts` | The test ends the main process of the container with `podman kill --signal KILL`, starts it with `podman start`, and does two host checks. The log of the test agent has `--continue`. |
| `LFC-49: a stopped workspace that a person starts with the engine` | same | After `stopWorkspace` and `podman start`, one host check stops the container again. |

**Acceptance**

```sh
bun test src/controller/lifecycle/reconcile.test.ts
bun test tests/e2e/reconcile.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `stop_archived` still comes before these actions.
- [ ] `planReconciliation` has one test case for each action.

**Common mistakes.** `podman kill` counts as an explicit stop for the restart policy. The test starts the container itself. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T07 Write and check the label data

- Size: medium
- Depends on: none
- Implements: CMP-28, CMP-29, CMP-32
- Read: docs/specs/controller/components.md section 4 "Discovery and ownership"; docs/specs/interfaces/data-model.md table 11
- Files: create `src/shared/label-data.ts`; create `src/shared/label-data.test.ts`; change the file of the labels below `src/controller/containers/`

**Goal.** The label `mindhead.config` has the data that a controller without a record needs, and a reader accepts only correct data.

**Steps**
1. In `src/shared/label-data.ts`, export the type `LabelData = { version: 1; workspace: {...}; project: {...} }`. `workspace` has `id`, `name`, `branch`, `base`, `harness`, `role`, `parent`, `supervisorInstance` and `createdAt`. `project` has `id`, `name`, `source`, `mainBranch`, `publication`, `networkMode`, `destinations`, `ports`, `image`, `processLimit`, `memoryLimit`, `processorLimit` and `nestedEngine`.
2. Export `writeLabelData(workspace: WorkspaceRecord, project: ProjectRecord): string`. It builds the object field by field and does not copy a record. The task prompt, the setup command and the names of secrets are not in it (CMP-29). A source address with a user name or a password is refused with a `Bug`, because PRJ-2 refused it before.
3. Export `readLabelData(labels: Record<string, string>, knownHarnesses: string[]): Outcome<LabelData, LabelFault>`. Limit the text to 65536 characters, parse it as JSON, and check it with a `zod` schema that drops unknown names.
4. Do each discovery check of Components section 4 as one function with its own `LabelFault` value: `workspace_id`, `project_id`, `id_disagrees`, `source`, `workspace_name`, `branch`, `base`, `harness`. A label that is absent or not readable gives `not_readable`.
5. Use `writeLabelData` for the label of the main container in the options of `src/controller/containers/`. Keep all texts of the result of `readLabelData` as data: no text of it goes into a command without the check above.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-28: the label has the workspace and project data` | `src/shared/label-data.test.ts` | `readLabelData(writeLabelData(...))` gives the same values for each field. |
| `CMP-29: the label has no task prompt` | same | The task prompt is a unique text. The label text does not contain it, also not in a part. |
| `CMP-32: each check that fails refuses the data` | same | Start with correct labels. For each check, one or more incorrect values: an identifier of 5 characters, a different `mindhead.workspace`, a source with a newline, `file:///x`, a name with `--`, a branch with `..` and one with `.lock`, a base with 39 digits, an unknown harness. Each one gives its own fault. |
| `CMP-32: the three source forms are accepted` | same | An absolute path, `https://example.org/a.git` and `git@example.org:a/b.git`. |

**Acceptance**

```sh
bun test src/shared/label-data.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] One module writes and reads the label. No other file parses `mindhead.config`.
- [ ] An additional unknown field in the label is not a fault: a newer controller can write one.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/containers src/shared/records src/controller/projects`, use it, and do not make a second one.

### M2-S8-T08 Adopt a workspace that the host shows

- Size: medium
- Depends on: M2-S8-T04, M2-S8-T07
- Implements: CMP-30, CMP-34, LFC-36, LFC-51
- Read: docs/specs/workspaces/lifecycle.md section 4.9; docs/specs/controller/components.md section 4 "Discovery and ownership"; docs/specs/controller/projects.md table 1
- Files: create `src/controller/lifecycle/adoption.ts`; create `src/controller/lifecycle/adoption.test.ts`; change `src/controller/lifecycle/host-events.ts`; change the workspace record below `src/shared/records/`

**Goal.** A workspace without a record gets a record from its labels, and nothing on the host changes.

**Steps**
1. In `adoption.ts`, export `adoptWorkspaces(deps, hostId, list: ContainerReport[]): Promise<AdoptionResult[]>`. `connectLifecycle` of `host-events.ts` calls it after `reconcileHost`, each time a host comes `online` and at each host check. The list is that of the containers with the label `mindhead.managed=1` (CMP-30).
2. Take each main container whose workspace identifier has no record and no removal in progress. Read its data with `readLabelData` of `src/shared/label-data.ts`. A fault makes no record; log it one time for each container with the cause.
3. Make the project record from the label data if the project identifier is unknown. Keep an existing project record without a change.
4. Limit each project value: the publication setting is `ask`, or `deny` if the label has `deny`; the list of ports is empty; the network mode is `public`, or `allowlist` with its destinations if the label has it; the process limit is at most 4096; the project setting for the nested engine is `off` (LFC-36). The workspace record keeps its own value `on` if the host has its engine container.
5. Make the workspace record with `adopted: true`, the agent-start mark `asked` (LFC-51), no supervisor instance, and T2 or T3 by the state of the main container. Write the two records in one transaction.
6. If the label has the role of an orchestrator and the project has one, make the record with the normal role and log this (CMP-34).
7. If the name is in use, add a number as DAT-4 tells. Send no engine command that changes an object.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-30: the list selects the managed containers` | `src/controller/lifecycle/adoption.test.ts` | The engine has managed and other containers. The recorded `ps` has the filter `label=mindhead.managed=1`, and no other container gets a record. |
| `CMP-32: data that fails a check makes no record` | same | A branch with `..` in the label. The store has no new record, and the log has one line with the cause after three host checks. |
| `LFC-36: a permission in the label is not taken` | same | The label has the publication setting `allow`, two ports and the network mode `open`. The stored project has `ask`, no port and `public`. |
| `LFC-51: an adopted workspace has the mark asked` | same | The record has `asked`, `adopted: true` and no supervisor instance. |
| `CMP-34: a project keeps one orchestrator` | same | The project has an orchestrator, and the label names a second one. The project still has one. |
| `LFC-13 CMP-30: an adoption changes nothing on the host` | same | The engine got only reads. |

**Acceptance**

```sh
bun test src/controller/lifecycle/adoption.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] Each limited value has a line in one table in the code, with `// LFC-36`.
- [ ] The adoption of one workspace that fails does not stop the others.

**Out of scope.** The takeover (M2-S9).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T09 Limit the changes of an adopted workspace

- Size: medium
- Depends on: M2-S8-T06, M2-S8-T08
- Implements: LFC-41, LFC-50, LFC-53, CMP-35
- Read: docs/specs/workspaces/lifecycle.md sections 4.3 and 4.9; docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: create `src/controller/lifecycle/after-takeover.ts`; create `src/controller/lifecycle/after-takeover.test.ts`; change `src/controller/lifecycle/transitions.ts`; change `src/controller/lifecycle/transitions.test.ts`; change `src/controller/lifecycle/reconcile.ts`; change the workspace record below `src/shared/records/`

**Goal.** An adopted workspace only follows its container in the store, and the first contact after a takeover starts no agent.

**Steps**
1. In `transitions.ts`, let `changeState` read the field `adopted`. For an adopted workspace it permits only T8, T17 and T18, and gives `failure("adopted", ...)` for each other transition.
2. In `planReconciliation` of `reconcile.ts`, an adopted workspace gives only the actions `main_ended` (T8) and `{ kind: "main_runs" }` (T17). It opens no link and sends no engine command.
3. The message of the refusal is `take over the workspace first`. A start, a stop, a restart and an archive do their transition before the first command that changes an object. Thus they give this error without a change of their code. Add one test for each of the four.
4. In `after-takeover.ts`, export `firstContact(deps, workspaceId, hello: HelloAnswer): Promise<Outcome<{ agent: "running" | "none" }>>`. The takeover of M2-S9 calls it after it changed the owner. It removes `adopted` from the record.
5. With an agent terminal, `firstContact` stores the supervisor instance of `hello` and the mark `started`. Without one, it stores `agentHeld: true` and no instance, and starts nothing. Thus a later start first tells the harness to continue (LFC-21). `planReconciliation` gives `none` for a workspace with `agentHeld`. A start command removes the value and does the start (LFC-50); from the stored state `running` it uses T6, as a restart does.
6. Never take `supervisorInstance` from the label data: `readLabelData` gives it, and only a log line can use it (LFC-41).
7. If `hello` has a workspace name that obeys table 1 of Data model and that no other workspace has, store it (CMP-35). Else keep the name of the record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-53: an adopted workspace follows only its container` | `src/controller/lifecycle/transitions.test.ts` | All 18 transitions for an adopted record. Only T8, T17 and T18 succeed. |
| `LFC-53: the four commands refuse an adopted workspace` | `src/controller/lifecycle/after-takeover.test.ts` | A start, a stop, a restart and an archive give `adopted` with its message. The engine got no command that changes an object. |
| `LFC-53: a host check of an adopted workspace sends only reads` | same | The container ends. The state is `stopped`, and the engine got only reads. The same when it runs again: `running`. |
| `LFC-41: the supervisor instance of the label is not used` | same | The label has an instance that differs from `hello`. After `firstContact` with an agent terminal, no start occurs, and the stored instance is that of `hello`. |
| `LFC-50: no agent starts before a command` | same | `hello` has no agent terminal. After two reconciliations no `term.open` went out. A start command opens the agent terminal with `resume()`. |
| `CMP-35: the first hello gives the name` | same | A valid, unused name is stored. An invalid name and a name in use are not. |

**Acceptance**

```sh
bun test src/controller/lifecycle/transitions.test.ts src/controller/lifecycle/after-takeover.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `grep -n supervisorInstance src/controller/lifecycle/adoption.ts` prints nothing.
- [ ] `firstContact` is the only place that removes `adopted`.

**Out of scope.** The change of the owner on the host (M2-S9).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T10 Connect to the workspaces under control

- Size: small
- Depends on: M2-S8-T04, M2-S8-T08
- Implements: CMP-36
- Read: docs/specs/controller/components.md section 4 "Link and agent requests"
- Files: change `src/controller/lifecycle/host-events.ts`; create `src/controller/lifecycle/host-events.test.ts`; create `src/controller/lifecycle/control.ts`

**Goal.** When a host comes online, the controller opens a link to each active workspace that it controls, and to no other one.

**Steps**
1. In `host-events.ts`, export `onHostOnline(deps, hostId): Promise<void>`. The sequence is: container list, `reconcileHost`, `adoptWorkspaces`, then the links. A list that is not known ends the sequence, and the next host check starts it again.
2. Export the pure function `shouldConnect(view: { record: WorkspaceRecord; mainRuns: boolean; controlled: boolean }): boolean`. It is `true` only for a controlled, not archived workspace with the stored state `running` whose main container runs.
3. In this sprint, `controlled` is `!record.adopted`. Read it through one function `isControlled(deps, workspaceId): Promise<Outcome<boolean>>` in `src/controller/lifecycle/control.ts`, because M2-S9 adds the ownership record there. `failure` and `unknown` mean no link.
4. Open at most 8 links at the same time. A link that does not open does not hold the others.
5. When a host goes `offline`, keep the links: they have their own pause and repair.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-36: only active workspaces under control get a link` | `src/controller/lifecycle/host-events.test.ts` | The host has a `running` workspace, a `stopped` one, an archived one and an adopted one that runs. The test counts one `exec`, for the first. |
| `CMP-36: one link that fails does not hold the others` | same | The first of three workspaces gives no `hello`. The other two are connected. |
| `CMP-36: a list that is not known opens no link` | same | The engine answers `version` and gives no list. No `exec` starts. The next host check with a list opens the links. |

**Acceptance**

```sh
bun test src/controller/lifecycle/host-events.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `isControlled` is the only place that decides about control.

**Out of scope.** The ownership record (M2-S9).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S8-T11 Add the demonstration of stop and adoption

- Size: small
- Depends on: M2-S8-T02, M2-S8-T03, M2-S8-T06, M2-S8-T09, M2-S8-T10
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s8.ts`

**Goal.** One script shows the deliveries of the sprint with two controllers on one engine.

**Steps**
1. Create `scripts/dev/demo-m2-s8.ts` with a temporary `MINDHEAD_HOME`, a local project and `src/testing/test-agent.sh` as the agent. Step 1 starts a workspace, writes a file, stops it and prints `stopped` and the volume names.
2. Step 2 restarts the workspace and prints the file and the log line `--continue` of the test agent.
3. Step 3 sends a stop during a start and prints the states and the number of failed starts, `0`.
4. Step 4 starts the main container of a stopped workspace with `podman start`, does one host check, and prints that no container runs.
5. Step 5 ends a controller child during a stop, starts a new one, and prints `stopped`.
6. Step 6 starts a second controller with an empty `MINDHEAD_HOME` on the same engine and prints the adopted workspace, its state and the publication setting `ask`. It also prints that the engine got only reads from this controller.
7. Print `STEP <n> OK: <text>` for each step and `M2-S8 DEMO PASSED` at the end. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s8.ts
bun run trace M2-S8
bun run check
```

Expected: six lines `STEP <n> OK` and the last line `M2-S8 DEMO PASSED`; the trace prints `0 requirements without a test`; `bun run check` exits with 0.

**Done when**
- [ ] The script leaves no container, volume or network of its controllers.
- [ ] No step sleeps: each wait has an event and a time limit.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| LFC-25 | A removal command ends a start and records no failed start. | M3-S12 |
| LFC-27 | A new controller continues an incomplete removal without a command. | M3-S16 |
| LFC-41 | After a real takeover of a workspace whose label data has an old supervisor instance, the agent process stays. | M2-S9 |
| LFC-50 | After a real takeover without an agent terminal, no agent starts before a command. | M2-S9 |
| LFC-51 | The removal of an adopted workspace after a takeover makes a snapshot. | M3-S16 |
| CMP-34 | The adoption of a second orchestrator is tested with a real orchestrator of the project. | M5-S12 |
| CMP-35 | The first `hello` after a real takeover gives the name. | M2-S9 |
| CMP-36 | With workspaces of two owners on one host, the controller connects only to its own. | M2-S9 |
| LFC-53 | The two clients show the state of the container of an adopted workspace after a host check. | M4-S13 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S8
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s8.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 2 shows the same file before and after the restart. Step 6 shows an adopted workspace. The last line is `M2-S8 DEMO PASSED`.
