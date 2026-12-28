# M3-S12 Removal

Milestone: M3 agent
Sprint: M3-S12
Depends on: M3-S11
Requirements: PRJ 41-50, 57-59; TST 17; LFC 28, 43, 58-59; SNP 17-24, 30, 48-49, 53-54
Specifications: docs/specs/controller/projects.md, docs/specs/quality/testing.md, docs/specs/workspaces/lifecycle.md, docs/specs/workspaces/snapshot.md
Tasks: 13
New dependencies: none

## Goal

A person removes a workspace or a project with one command, and no work goes away without a snapshot or an answer of the person.
After a removal, the host has no container, volume or network of the workspace.
The exit demonstration of M3 passes on the local host with rootless Podman.

## Prerequisites

M3-S11 gives the snapshot, the snapshot run and the removal record.
The second command looks for the names of earlier sprints that the cards of this sprint use.
If it prints a name, a person corrects the name in this file before the first task.

```sh
bun run check
for n in saveWork saveRunningWork runForSnapshot endInterruptedRuns makeRemovalRecord replaceWorkspaceByRemoval removalAnswer effectIdentifier adoptWorkspace startWorkspace stopWorkspace runOperation runEngineCommand forEachTarget runProgram runWithAnswer; do grep -rqE "export (async )?(function|const) $n\b" src || echo "missing $n"; done
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0; the second command prints nothing; `true`.

## Deliveries

- D1: A removal runs only when the conditions of SNP-17 to SNP-24, SNP-48, SNP-49, SNP-53 and SNP-54 hold, or a person confirms the loss (M3-S12-T01, M3-S12-T02, M3-S12-T03, M3-S12-T04, M3-S12-T05).
- D2: The removal sequence obeys LFC-28, LFC-43, LFC-58 and LFC-59 (M3-S12-T06, M3-S12-T08).
- D3: A removal that stops in the middle continues without a loss of work (M3-S12-T07).
- D4: After a removal, no container, volume or network of the workspace is on the host (M3-S12-T01, M3-S12-T07).
- D5: The removal of a project obeys PRJ-41 to PRJ-50 and PRJ-57 to PRJ-59 (M3-S12-T09, M3-S12-T10, M3-S12-T11, M3-S12-T12).
- D6: `sh scripts/demo/m3.sh` passes on the local host with the first engine (M3-S12-T13).

## Tasks

### M3-S12-T01 Remove a workspace after a complete snapshot

- Size: medium
- Depends on: none
- Implements: SNP-17, TST-17
- Read: docs/specs/workspaces/snapshot.md section 4.6; docs/specs/workspaces/lifecycle.md section 5, table 3, rows T14 to T16
- Files: create `src/controller/lifecycle/removal/remove-workspace.ts`; create `src/controller/lifecycle/removal/remove-workspace.test.ts`; create `src/controller/lifecycle/removal/delete-objects.ts`; create or change `src/server/methods/workspace.ts`; create or change `src/cli/commands/rm.ts`; create `tests/e2e/removal.test.ts`

**Goal.** `mindhead rm <workspace>` saves the work, deletes all objects of the workspace and leaves a removal record. This is the simple case: the workspace runs or is stopped, and its snapshot is complete.

**Steps**
1. In `remove-workspace.ts`, export `removeWorkspace(id: string, answer: { effect?: string; loss?: boolean }, actor: Actor, operationId: string): Promise<Outcome<Removal, RemovalRefusal>>` with `type RemovalRefusal = "not_found" | "not_owner" | "loss-not-confirmed" | "effect-changed" | "not_a_person" | "snapshot-failed" | "objects_stay"`. It runs through `runOperation` (M0-S2). `Actor` is in `src/shared/actor.ts`.
2. Call `saveWork(id, operationId)` of `src/controller/snapshot/save-work.ts`. In this card, continue only for `success` with the report result `complete`. Return `failure("snapshot-failed", ...)` in all other cases.
3. Store the state `removing` through the transition function of `src/controller/lifecycle/` (T14), before the first engine command that deletes.
4. In `delete-objects.ts`, export `deleteWorkspaceObjects(workspace: WorkspaceRecord): Promise<Outcome<true, "objects_stay">>`. It deletes the containers with the label `mindhead.workspace=<id>`, then the volumes of the workspace, then its network, each with `runEngineCommand` (M1-S1).
5. After each deletion, read the object. Continue only if the engine says that it is absent. A `failure` or `unknown` gives the same kind back, with the name of the object. Do not delete the repository volume.
6. Before the first volume, examine again that each reference of `savedWork.report.refs` is in the mirror with its commit (SNP-17). If not, delete no volume.
7. Call `replaceWorkspaceByRemoval` and return `removalAnswer(record)`.
8. `mindhead rm <workspace>` asks `Remove <name>? [y/N]` (CLI-47), calls the method `workspace.remove` after `y`, and prints the mirror path, the git reference and the omitted items.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-17: no container, volume or network stays after a removal` | `tests/e2e/removal.test.ts` | Start two workspaces with a commit, remove the two with `mindhead rm` and the answer `y`, through `runWithAnswer` of `src/testing/run-with-answer.ts`. The engine lists for containers, volumes and networks with the two workspace labels are empty. The printed reference has the commit. |
| `SNP-17: a copy that stops keeps the volumes` | `src/controller/lifecycle/removal/remove-workspace.test.ts` | The copy to the mirror ends in the middle. The test engine got no `volume rm`, and the workspace record stays. |
| `SNP-17: a reference that is absent in the mirror keeps the volumes` | same | The reference is deleted between the snapshot and the deletion. No `volume rm` was sent. |
| `SNP-17: an engine without an answer keeps the record` | same | `volume rm` gives no answer. The result is `unknown`, and the workspace record stays. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/remove-workspace.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The workspace record goes away only after the engine said that each object is absent (ENG-20).
- [ ] `deleteWorkspaceObjects` is the only function that deletes volumes of a workspace.

**Common mistakes.** `No such volume` is a success of the read with the value absent. A connection error is not.

### M3-S12-T02 Decide if a removal can continue

- Size: small
- Depends on: M3-S12-T01
- Implements: SNP-18, SNP-19, SNP-21, SNP-24, SNP-48
- Read: docs/specs/workspaces/snapshot.md section 4.7 and section 5 "Conditions for a removal"
- Files: create `src/controller/lifecycle/removal/decide.ts`; create `src/controller/lifecycle/removal/decide.test.ts`; change `src/controller/lifecycle/removal/remove-workspace.ts`; change `tests/e2e/removal.test.ts`

**Goal.** One pure function decides each removal, and its default is a refusal.

**Steps**
1. In `decide.ts`, export `type RemovalFacts = { agentStart: "none" | "asked" | "started"; repository: "present" | "absent" | "not_known"; snapshot: { kind: "complete" } | { kind: "incomplete" } | { kind: "failed" } | { kind: "none" }; confirmation: { effect: string; actor: Actor } | null; presentEffect: string }`.
2. Export `decideRemoval(facts: RemovalFacts): Outcome<"no_work" | "saved" | "confirmed", RemovalRefusal>`.
3. `agentStart: "none"` gives `no_work` (SNP-48). `repository: "absent"` gives `no_work`. The value `not_known` is not `absent`: it needs a snapshot or a confirmation.
4. A complete snapshot gives `saved`.
5. A confirmation whose actor is not a `person` gives `failure("not_a_person", ...)`, also if the snapshot is complete (SNP-21).
6. A failed, an incomplete or an absent snapshot without a confirmation gives `failure("loss-not-confirmed", ...)`. With a confirmation of a person for `presentEffect`, it gives `confirmed`. With a different effect, it gives `failure("effect-changed", ...)`.
7. In `removeWorkspace`, call `decideRemoval` before the state `removing`. Replace the simple condition that was there. An `unknown` of `saveWork` counts as a failed snapshot.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-18: a failed snapshot needs a loss confirmation` | `src/controller/lifecycle/removal/decide.test.ts` | Without a confirmation, the result is `failure` `loss-not-confirmed`. |
| `SNP-19: an incomplete snapshot needs a loss confirmation` | same | The same result for `incomplete`. |
| `SNP-21: only a person can confirm a loss` | same | A confirmation of an agent, an orchestrator and an automatic operation gives `failure` `not_a_person`. |
| `SNP-24: each removal has a snapshot, a confirmation or no work` | same | A loop over all combinations of the facts. A `success` occurs only with one of the three reasons. |
| `SNP-48: a workspace that never had an agent needs no snapshot` | same | The mark `none` gives `no_work` for each other fact. |
| `SNP-18 SNP-19: the containers and volumes stay without an answer` | `tests/e2e/removal.test.ts` | One workspace with a damaged `.git` and one with an unreadable file. After `mindhead rm`, the engine still has the containers and the volumes of the two. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `decideRemoval` reads no store and no engine.
- [ ] No other function of `src/controller/lifecycle/removal/` compares an actor or a loss.

### M3-S12-T03 Show the loss and accept a loss confirmation

- Size: medium
- Depends on: M3-S12-T02
- Implements: SNP-20, SNP-22, SNP-49
- Read: docs/specs/workspaces/snapshot.md section 4.7; docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: create `src/controller/lifecycle/removal/removal-effect.ts`; create `src/controller/lifecycle/removal/removal-effect.test.ts`; create or change `src/server/methods/effect.ts`; change `src/server/methods/workspace.ts`; change `src/cli/commands/rm.ts`; change `tests/e2e/removal.test.ts`

**Goal.** The person sees the failure or each omitted item before the answer, and the answer is valid only for that list.

**Steps**
1. In `removal-effect.ts`, export `removalEffect(id: string, operationId: string): Promise<Outcome<Effect, "not_found" | "not_owner">>`, with the type `Effect` of the server interface. It calls `saveWork`, puts the omitted items into `losses`, and puts the cause of a failed snapshot into `failure`.
2. `items` has one entry for each container, volume and network of the workspace, with the action `delete`. Calculate `effect` with `effectIdentifier` of `src/shared/effect.ts`.
3. Answer the server method `effect.get` for `method: "workspace.remove"` with this function. Each other method name gives an error in this sprint.
4. In `removeWorkspace`, take the snapshot again if the workspace runs, calculate the present effect, and give it to `decideRemoval`. An older confirmation thus gives `effect-changed` (SNP-22).
5. `mindhead rm <workspace>` without `--force` shows the failure or each omitted item with its path and cause, names the option `--force`, and ends without `workspace.remove`. It does not ask.
6. `mindhead rm <workspace> --force` shows the same list, asks `Remove <name> and lose this? [y/N]` in the place of the usual question, and sends `loss: true` with the effect identifier only after `y`. If the answer is `effect-changed`, it shows the new list and asks again. Without a terminal, it follows CLI-53.
7. The method `workspace.remove` sets the actor `{ kind: "person", via }` from the client type of the call. An agent request never gets to this method.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-20: the effect has the failure or all omitted items` | `src/controller/lifecycle/removal/removal-effect.test.ts` | A failed snapshot gives `failure`. Two omitted items give two losses with their paths and causes. |
| `SNP-22: a new omitted item makes the confirmation invalid` | same | Confirm one item, add an unreadable file, send the removal. The result is `failure` `effect-changed`, and no object is deleted. |
| `SNP-49: force from an agent is refused` | same | `removeWorkspace` with `loss: true` and an agent as the actor gives `failure` `not_a_person`. |
| `SNP-20 SNP-49: force shows the list and then removes` | `tests/e2e/removal.test.ts` | A workspace with two unreadable files. `mindhead rm` prints the two and keeps the volumes. `mindhead rm --force` with the answer `y` prints them again and removes the workspace. The removal record has the two items and `lossConfirmed`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/removal-effect.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `loss: true` is sent at one place of the command line, after the question.
- [ ] `--force` has no effect on `decideRemoval` other than the confirmation.

**Out of scope.** The general form of effects and confirmation requests for all methods (M4-S1).

**Common mistakes.** Do not read `--force` as "yes". The person must see the list first, also with `--force`.

### M3-S12-T04 Show ignored files and volume sizes

- Size: small
- Depends on: M3-S12-T03
- Implements: SNP-53, SNP-54
- Read: docs/specs/workspaces/snapshot.md section 4.2 and section 4.6, the last two paragraphs
- Files: create `src/controller/lifecycle/removal/volume-sizes.ts`; create `src/controller/lifecycle/removal/volume-sizes.test.ts`; change `src/controller/lifecycle/removal/removal-effect.ts`; change `src/cli/commands/rm.ts`; change `src/shared/effect.ts`; change `tests/e2e/removal.test.ts`

**Goal.** Before a removal, the person sees the ignored files and the size of the home volume and of the volume of the nested engine.

**Steps**
1. In `volume-sizes.ts`, export `readVolumeSizes(workspace: WorkspaceRecord): Promise<{ name: string; role: "home" | "nested engine"; bytes: number | null }[]>`. It runs `du -s --block-size=1 <mount path>` with `<engine> exec` in the container that has the volume, with the time limit of a read.
2. If the container does not run, the command fails, or there is no answer, `bytes` is `null`. The removal can continue (ENG-29).
3. For a workspace in `stopped` or `error`, read the home volume during the snapshot run. Add an optional function parameter `whileRunning` to `runForSnapshot` of `src/controller/snapshot/snapshot-run.ts`, and call it after the snapshot and before the stop.
4. In `removalEffect`, add one item of the kind `volume` for each size, with the text `<role> volume, <size>` or `<role> volume, size not known` in `name`. Add one item of the kind `ignored files` with the number and the total size, and one item for each of the first 100 ignored paths.
5. The sizes and the ignored paths are not in `losses`. Make sure that `effectIdentifier` of `src/shared/effect.ts` uses the kind, the identifier and the action of an item but not its `name`, and that it leaves out items of the kind `ignored files`. Thus a home volume that becomes larger does not make a confirmation invalid.
6. `mindhead rm` prints the ignored paths with the total size and the volumes with their sizes. Then it asks `Remove <name>? [y/N]`, also without a loss, because the volumes go away (CLI-47). It sends `workspace.remove` without `loss` only after `y`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-54: a size that cannot be read is not known` | `src/controller/lifecycle/removal/volume-sizes.test.ts` | The test engine refuses, and then gives no answer. The two results are `null`, and the effect says `size not known`. |
| `SNP-53: ignored files do not need a confirmation` | same | An effect with two ignored files and no loss has the same identifier as before the files changed. |
| `SNP-53 SNP-54: the command shows the ignored files and the volume sizes` | `tests/e2e/removal.test.ts` | An ignored `.env` and 5 MiB in `/home/agent`. The output of `mindhead rm` has `.env`, the total size and a home volume of 5 MiB or more, before the question. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/volume-sizes.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No size `0` is shown for a read that failed.
- [ ] The names of ignored files are printed through the quote function for text from outside.

### M3-S12-T05 Save changes that come during the removal

- Size: medium
- Depends on: M3-S12-T04
- Implements: SNP-23
- Read: docs/specs/workspaces/snapshot.md section 4.6, and the text before SNP-17 in section 5
- Files: change `src/controller/lifecycle/removal/remove-workspace.ts`; create `src/controller/lifecycle/removal/final-snapshot.ts`; create `src/controller/lifecycle/removal/final-snapshot.test.ts`; change `tests/e2e/removal.test.ts`

**Goal.** A file that the agent writes after the first snapshot is in the saved work, because the last snapshot comes when no agent process can run.

**Steps**
1. In `final-snapshot.ts`, export `finalSnapshot(workspace: WorkspaceRecord, confirmed: { effect: string } | null, operationId: string): Promise<Outcome<SavedWork | null, "snapshot-failed" | "effect-changed" | "container_failed">>`.
2. After the state `removing`, stop all containers of the workspace, the engine container first. Continue only when the engine shows that none runs.
3. If the workspace was `stopped` or `error` before the removal and its `savedWork` is valid, return that saved work. No process could change the files.
4. Else call `runForSnapshot` of `src/controller/snapshot/snapshot-run.ts`. It starts only the main container, and no agent. It gives the final saved work, and it stops the container again.
5. If the new report has a loss that the confirmed effect does not have, give `failure("effect-changed", ...)`. If the new snapshot fails and the person confirmed no failed snapshot, give `failure("snapshot-failed", ...)`. In the two cases, `removeWorkspace` does the transition T15 to `error` and deletes no volume.
6. If the person confirmed a failed snapshot, skip the final snapshot and return `null` (the text before SNP-17).
7. In `removeWorkspace`, put `finalSnapshot` between the state `removing` and `deleteWorkspaceObjects`, and use its result for the removal record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-23: a file from after the first snapshot is in the saved work` | `tests/e2e/removal.test.ts` | A process of the agent writes a file with a new number each 100 ms. Remove the workspace. The saved work has a number above the one of the first snapshot. |
| `SNP-23: a new loss during the removal gives the state error` | `src/controller/lifecycle/removal/final-snapshot.test.ts` | The second report has a new omitted item. The state is `error`, and no `volume rm` was sent. |
| `SNP-23: a final snapshot that fails gives the state error` | same | The run gives `failure`, then `unknown`. The state is `error` in the two cases, and the volumes stay. |
| `SNP-23: a stopped workspace with valid saved work needs no second run` | same | The test engine gets no `start` after the first snapshot run. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No volume is deleted between the end of the last agent process and the end of the final snapshot.
- [ ] `savedWork.valid` is `true` only if no main container ran after the snapshot, except the snapshot run itself.

**Common mistakes.** The engine can start a container again by its restart rule. Use the stop command of the engine, which ends this, and read the state after it.

### M3-S12-T06 Remove a workspace during a start or a stop

- Size: medium
- Depends on: M3-S12-T05
- Implements: LFC-28, LFC-43
- Read: docs/specs/workspaces/lifecycle.md section 4.12 and table 3
- Files: change `src/controller/lifecycle/removal/remove-workspace.ts`; create `src/controller/lifecycle/removal/remove-during-start.test.ts`; change `tests/e2e/removal.test.ts`

**Goal.** A removal command ends a start. Without an agent, the workspace goes away at once. With possible work, the start stops first and a snapshot run follows.

**Steps**
1. At the start of `removeWorkspace`, read the stored state and the agent-start mark in one store read.
2. With the mark `none`: cancel the start operation (the cancel function of `startWorkspace`, M2-S7), store `removing` immediately, and then wait for the end of the engine command in progress. Do no snapshot. Then delete the objects.
3. The state `removing` must be in the store less than 1 second after the command, also if an engine command of the start hangs. Do not wait for that command before the store write.
4. With the mark `asked` or `started` in the state `creating`: do T5 to `stopping`, stop the containers, do T9 to `stopped`, then continue as for a `stopped` workspace.
5. In the state `stopping`: wait for the end of the stop in progress. If the engine does not answer, treat the snapshot as failed and ask for a loss confirmation.
6. If `decideRemoval` refuses after step 4, the workspace stays `stopped`. Record no failed start (LFC-25).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-28: a removal before the agent start shows removing in 1 second` | `src/controller/lifecycle/removal/remove-during-start.test.ts` | For each step of a first start, the test engine holds its answer and a removal comes. The stored state is `removing` before the test clock moves 1000 ms. No `repo.snapshot` was sent, and the record goes away. |
| `LFC-43: a removal during a restart goes through stopping and stopped` | same | With the mark `started`, the recorded states are `stopping`, `stopped`, `removing`. |
| `LFC-43: without a confirmation the workspace stays stopped` | same | The snapshot fails. The state is `stopped`, and the number of failed starts is 0. |
| `LFC-43: the saved work has the file from before the restart` | `tests/e2e/removal.test.ts` | Write a file, run `mindhead restart`, and send `mindhead rm` during the restart. The saved work has the file. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/remove-during-start.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Two sequences never change the containers of one workspace at the same time (LFC-5).
- [ ] The first test does not wait for real time.

**Common mistakes.** The mark can change from `none` to `asked` while the removal waits. Read it again in the same transaction that stores `removing`.

### M3-S12-T07 Continue a removal after a failure or a restart

- Size: medium
- Depends on: M3-S12-T06
- Implements: SNP-17, SNP-24
- Read: docs/specs/workspaces/snapshot.md section 4.6, the paragraph about a failure after the snapshot; docs/specs/workspaces/lifecycle.md table 3, rows T14 to T16
- Files: change `src/controller/lifecycle/removal/remove-workspace.ts`; change `src/controller/lifecycle/removal/delete-objects.ts`; create `src/controller/lifecycle/removal/continue-removal.ts`; create `src/controller/lifecycle/removal/continue-removal.test.ts`; change `tests/e2e/removal.test.ts`

**Goal.** A removal that stops at any point continues, does not delete unsaved work, and leaves no object on the host.

**Steps**
1. Store the decision of the person in the operation record: the confirmed effect, the actor, and the reason. Store it together with the state `removing`.
2. In `continue-removal.ts`, export `continueRemovals(hostId: string): Promise<void>`. For each workspace of the host in `removing`, it continues with `finalSnapshot` or with the deletion, by the operation record. Call it when a new controller starts and when a host answers again, after `endInterruptedRuns`.
3. If a volume of the workspace is already absent, do no snapshot run. Use the stored `savedWork` if it is valid, else do T15.
4. If an engine command of the deletion gives `failure`, do T15 to `error` with the name of the object and the cause. If it gives `unknown`, keep `removing` and try again at the next successful host check.
5. For a second `mindhead rm` of a workspace in `error` with valid saved work, use that saved work and do no new snapshot.
6. `deleteWorkspaceObjects` accepts an object that is already absent. It has the same result for a repeat.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-17: a removal continues after a new controller start` | `src/controller/lifecycle/removal/continue-removal.test.ts` | End the controller at each engine command and at each store write of a removal. After a new start, the record is absent, the removal record exists, and `volume rm` came only after the reference was in the mirror. |
| `SNP-24: a second removal uses the valid saved work` | same | `network rm` fails, the state is `error`. A second removal sends no `repo.snapshot` and ends. |
| `SNP-24: a start makes the old saved work invalid` | same | After the failure, start the workspace and remove it again. A new snapshot comes. |
| `SNP-17: an answer that is lost keeps the state removing` | same | `volume rm` gives no answer. The state stays `removing`. After the next host check, the removal ends. |
| `SNP-24: a workspace in each state leaves the host by the rules` | `tests/e2e/removal.test.ts` | Remove a workspace in `running`, `stopped` and `error`, and one that never had an agent. Each of the first three has a saved work, the last one has none, and no object stays. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/continue-removal.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `continueRemovals` needs no command of a person.
- [ ] The confirmation of the person survives a restart and applies only to its effect identifier.

### M3-S12-T08 Forget the workspaces of a lost host

- Size: medium
- Depends on: M3-S12-T07
- Implements: LFC-58, LFC-59
- Read: docs/specs/workspaces/lifecycle.md section 4.13 and table 3, row T18
- Files: create `src/controller/hosts/lost-host.ts`; create `src/controller/hosts/lost-host.test.ts`; change `src/controller/lifecycle/` (the adoption)

**Goal.** One controller function replaces the workspace records of an offline host by removal records, and the workspaces come back as adopted workspaces if the host answers again.

**Steps**
1. In `lost-host.ts`, export `forgetWorkspacesOfLostHost(hostId: string, actor: Actor, operationId: string): Promise<Outcome<Removal[], "not_offline" | "not_a_person" | "not_found">>`.
2. Give `failure("not_offline", ...)` unless the state of the host is `offline`. Give `failure("not_a_person", ...)` for each other actor.
3. For each workspace record of the host, also for an adopted one and in each stored state, call `makeRemovalRecord` of `src/controller/snapshot/removal-record.ts` with `hostLost: true` and `lossConfirmed: true`. Use the stored `savedWork`, or `null`.
4. Replace all records in one store transaction with `replaceWorkspaceByRemoval`. Send no engine command. Cancel the operations in progress for these workspaces.
5. In the adoption (M2-S8, `adoptWorkspace`), permit a workspace whose identifier has a removal record. Keep the removal record (DAT-37). The adopted record has the agent-start mark `asked`.
6. Make sure that no cleanup deletes the objects of a workspace because it has a removal record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-58: a removal record replaces each workspace of the host` | `src/controller/hosts/lost-host.test.ts` | An `offline` host with a workspace in each stored state and an adopted one. No workspace record of the host stays, each one has a removal record, and the test engine got no command. |
| `LFC-58: the records stay for a host that is online` | same | The result is `failure` `not_offline`, and all records stay. |
| `LFC-59: a host that is added again gets its workspaces back` | same | Remove the host record, let the test engine answer, and add the host again. Each workspace is there with the word `adopted`, and the engine got no command that deletes. |

**Acceptance**

```sh
bun test src/controller/hosts/lost-host.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The transition T18 occurs only in `forgetWorkspacesOfLostHost`.
- [ ] A failure in the middle leaves all records or none.

**Out of scope.** The command `mindhead host lost` and what it shows before the answer (M3-S13).

### M3-S12-T09 Remove a project without workspaces

- Size: medium
- Depends on: M3-S12-T08
- Implements: PRJ-41, PRJ-45, PRJ-46, PRJ-50
- Read: docs/specs/controller/projects.md section 4.7; docs/specs/interfaces/data-model.md table 8, row Project
- Files: create `src/controller/projects/remove-project.ts`; create `src/controller/projects/remove-project.test.ts`; create or change `src/server/methods/project.ts`; create or change `src/cli/commands/project.ts`

**Goal.** `mindhead project rm <project>` deletes the record of a project with all its private data, and refuses a project that has a workspace.

**Steps**
1. In `remove-project.ts`, export `removeProject(id: string, answer: { agents: boolean; effect: string; loss?: boolean }, actor: Actor, operationId: string): Promise<Outcome<{ mirror: string | null; saved: string[]; stay: { name: string; cause: string }[] }, "has_workspaces" | "workspace_stays" | "effect-changed" | "not_a_person" | "loss-not-confirmed" | "not_found">>`.
2. Without `agents`, give `failure("has_workspaces", ...)` if the store has a workspace record of the project, also an archived one. The message names each workspace.
3. In one store transaction, delete the project record, its tasks, its schedules, its skill decisions, and its login and device permissions. Keep the removal records of its workspaces.
4. Before this transaction, store the intention. After it, delete the secrets of the project from the key file with the function of M3-S8. If the process ends between the two, the next start deletes the secrets that belong to no project.
5. The function never runs git with the origin and never writes into the directory of the person.
6. Answer `effect.get` for `method: "project.remove"` with one item for each object. Add the method `project.remove`. The command `mindhead project rm <project>` shows the effect, asks, and sends the effect identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-41: a project with workspaces is refused with their names` | `src/controller/projects/remove-project.test.ts` | A project with one workspace and one archived workspace. The message has the two names, and nothing is deleted. |
| `PRJ-45: the store has all records of the project or none` | same | End the process at each write of the removal. After each trial, the store has the record with its tasks and schedules, or none of them. |
| `PRJ-46: no secret and no permission of the project stays` | same | A project with a secret, a login permission and a device permission. After the removal, a search of the store and of the private files finds no value and no name of them. |
| `PRJ-50: the origin and the directory of the person stay the same` | same | Checksums of a project directory and of the branches of its origin are the same before and after. |

**Acceptance**

```sh
bun test src/controller/projects/remove-project.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A secret file that cannot be changed gives a failure that the client shows. It is not ignored.
- [ ] The test for PRJ-46 makes the task, schedule and device records directly in the store, because later sprints make their functions.

**Out of scope.** `--agents` (T10), the mirror (T11), the repository volumes (T12).

### M3-S12-T10 Remove a project with its workspaces

- Size: medium
- Depends on: M3-S12-T09
- Implements: PRJ-42, PRJ-43, PRJ-44
- Read: docs/specs/controller/projects.md section 4.7, the last two paragraphs
- Files: change `src/controller/projects/remove-project.ts`; change `src/controller/projects/remove-project.test.ts`; change `src/cli/commands/project.ts`; create `tests/e2e/project-removal.test.ts`

**Goal.** `mindhead project rm <project> --agents` removes the orchestrator first, then each workspace with its snapshot, and keeps the project if one workspace stays.

**Steps**
1. In the first transaction, store the mark `removing` on the project record. While it is set, `workspace.create` and each start of a workspace of the project give an error that names the removal.
2. Remove the workspace with the role `orchestrator` first with `removeWorkspace` of `src/controller/lifecycle/removal/remove-workspace.ts`. Continue with the others only after its record is absent.
3. Remove the other workspaces one after the other. Each one obeys `decideRemoval`. One confirmation of the person contains the losses of all workspaces: calculate the effect of the project from the effects of `removalEffect` for each workspace.
4. If one workspace gives `failure` or `unknown`, continue with the others. Then delete the mark `removing`, keep the project, and return `failure("workspace_stays", ...)` with the name and the cause of each one.
5. If all workspaces are absent, do the removal of the project record.
6. After a restart of the controller, a project with the mark `removing` whose operation was interrupted loses the mark and keeps its record. The client shows that the removal did not end.
7. The command shows the workspaces, the losses, the ignored files and the volume sizes, and asks one time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-42: the orchestrator goes first and no workspace starts` | `src/controller/projects/remove-project.test.ts` | A record with the role `orchestrator`, an open task and two workspaces. The first removal is the one of the orchestrator. A `workspace.create` during the removal gives an error. |
| `PRJ-43 PRJ-44: a workspace whose snapshot fails keeps the project` | `tests/e2e/project-removal.test.ts` | Two workspaces, one with a damaged `.git`. `mindhead project rm --agents` without a loss confirmation ends with a code that is not 0. The damaged workspace and the project stay, and the output has the cause. |
| `PRJ-44: a workspace without an answer keeps the project` | `src/controller/projects/remove-project.test.ts` | The engine gives no answer for one workspace. The project record stays, and the message has the name of the workspace. |

**Acceptance**

```sh
bun test src/controller/projects/remove-project.test.ts
bun test tests/e2e/project-removal.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The removal of a project has no second path that deletes volumes.
- [ ] A workspace that was made after the person saw the list makes the effect identifier different.

### M3-S12-T11 Keep or delete the mirror of a removed project

- Size: medium
- Depends on: M3-S12-T10
- Implements: PRJ-49, PRJ-57, PRJ-58, PRJ-59
- Read: docs/specs/controller/projects.md section 4.7
- Files: create `src/controller/projects/removed-mirrors.ts`; create `src/controller/projects/removed-mirrors.test.ts`; change `src/controller/projects/remove-project.ts`; change `src/server/methods/project.ts`; change `src/cli/commands/removed.ts`; change `tests/e2e/project-removal.test.ts`

**Goal.** The mirror goes away only if it has nothing that the origin does not have. Each other mirror stays and is in a list.

**Steps**
1. In `removed-mirrors.ts`, export `examineMirror(path: string): Promise<Outcome<{ savedWorks: number; onlyOrigin: boolean; bytes: number }, "git_failed">>`.
2. `savedWorks` is the number of prefixes `refs/mindhead/<id>/` with a reference `snapshot`.
3. `onlyOrigin` is `true` only if `git rev-list --all --not <the references of the origin branches and tags>` ends with exit code 0 and prints nothing, and the Git LFS store of the project has no data that came from a workspace.
4. In `removeProject`, after the record is absent, delete the mirror only for `success` with `savedWorks: 0` and `onlyOrigin: true`. For `failure` or `unknown`, keep the mirror (PRJ-58).
5. Before the project record goes away, write its name into the mirror with `git config mindhead.projectName <name>`. Export `listRemovedMirrors()`: it reads the directory of the mirrors and gives each mirror that no project record has, with the name of this value. If the mirror stays, return its path and each saved git reference.
6. Add the method `project.removed` and the command `mindhead removed --projects`, with the columns name, path, size and number of saved works. `mindhead project rm` prints the path and each reference after the removal (PRJ-49).
7. When the last saved work of such a mirror is deleted with `mindhead removed rm --work`, examine the mirror again with the same rule.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-57: a mirror with only commits of the origin goes away` | `src/controller/projects/removed-mirrors.test.ts` | After the removal, the path does not exist. |
| `PRJ-58: a mirror with other contents or not known stays` | same | One mirror has an additional commit on a different reference. One has a damaged object file. The two stay. |
| `PRJ-59: the list has the path, the size and the number` | same | Two removed projects with one and two saved works give two rows with the correct numbers and sizes above 0. |
| `PRJ-49 PRJ-59: the answer is enough to read the saved work` | `tests/e2e/project-removal.test.ts` | `mindhead project rm --agents` for a project with one workspace with a new file. With only the printed path and reference, `git show` prints the file. `mindhead removed --projects` lists the mirror with its size. |

**Acceptance**

```sh
bun test src/controller/projects/removed-mirrors.test.ts
bun test tests/e2e/project-removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The path that is deleted comes from `pathInside(<data directory>, ...)` of `src/controller/installation/directories.ts`.
- [ ] A git command that fails never leads to the deletion of a mirror.
- [ ] The name in the list is text of the person and not of the agent: only `removeProject` writes `mindhead.projectName`.

### M3-S12-T12 Delete the repository volumes of a removed project

- Size: small
- Depends on: M3-S12-T11
- Implements: PRJ-47, PRJ-48
- Read: docs/specs/interfaces/data-model.md, the table row "Host cleanup"
- Files: create `src/controller/projects/repository-volumes.ts`; create `src/controller/projects/repository-volumes.test.ts`; change `src/controller/projects/remove-project.ts`; change `tests/e2e/project-removal.test.ts`

**Goal.** The repository volume of a removed project goes away on each host, on an offline host later.

**Steps**
1. In `repository-volumes.ts`, export `scheduleRepositoryVolumeRemoval(projectId: string): Outcome<string[], "write_failed">`. It writes one host cleanup record for each host that the project used, in the same transaction that deletes the project record. It returns the host identifiers.
2. Export `runHostCleanups(hostId: string): Promise<Outcome<{ removed: string[]; stay: { name: string; cause: string }[] }, "store_failed">>`. For each host cleanup of the host, it runs `volume rm` for the repository volume of the project and reads that it is absent. Then it deletes the host cleanup record.
3. An absent volume is a success. A `failure` or `unknown` keeps the record and goes into `stay` with its cause.
4. Call `runHostCleanups` for each `online` host at the end of `removeProject`, and for a host when it becomes `online` again (PRJ-48).
5. Delete a volume only if its labels name this controller and this project. A volume of a different controller stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-47: no host has the repository volume after the removal` | `tests/e2e/project-removal.test.ts` | The engine list of volumes with the project label is empty after `mindhead project rm --agents`. |
| `PRJ-48: an offline host loses the volume when it is online again` | `src/controller/projects/repository-volumes.test.ts` | Two test hosts, one `offline`. After the removal, only the first one got `volume rm`. After the next host check of the second one, it got the command also, and no host cleanup record stays. |
| `PRJ-47: a volume that cannot be deleted is shown with its cause` | same | The test engine refuses `volume rm`. The answer names the volume and the cause, and the record stays. |

**Acceptance**

```sh
bun test src/controller/projects/repository-volumes.test.ts
bun test tests/e2e/project-removal.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A host cleanup survives a restart of the controller.
- [ ] A removed host has no host cleanup record.

### M3-S12-T13 Add the demonstrations of the sprint and of M3

- Size: medium
- Depends on: M3-S12-T12
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s12.ts`; create `scripts/demo/m3.sh`

**Goal.** One script shows the removals of this sprint, and `sh scripts/demo/m3.sh` does the exit demonstration of M3 on the local host.

**Steps**
1. Create `scripts/dev/demo-m3-s12.ts` with these steps: a removal of a workspace with a commit; `mindhead rm` of a workspace with an unreadable file, which stays; the same with `--force` and the answer `y`; `mindhead removed`; `mindhead project rm --agents`; the engine lists of containers, volumes and networks, which are empty.
2. Create `scripts/demo/m3.sh` with the steps 1 to 6 of the exit demonstration. It uses the `mindhead` command, `git`, the engine program and the answer helper of step 4.
3. The first argument of `m3.sh` is a test target of the form of conventions.md section 6.4. The default is `podman@local`. In this sprint, each other target prints `target not supported before M3-S13` and exits with 2.
4. Each command that asks a question gets its answer through `bun src/testing/run-with-answer.ts y -- <command>`, because a command without a terminal ends with code 3 (CLI-53). The script makes a temporary `MINDHEAD_HOME` and a bare repository as the origin. It enables the scripted harness through the test configuration.
5. After step 6, the script examines that the origin has the commit `hi`, that the removal answer names the saved branch, and that the engine has no object with the controller label. It then prints the text of the manual step 7.
6. The script prints `STEP <n> OK: <text>` for each step and `M3 DEMO PASSED` as the last line of the automatic part. A `trap` ends the server and removes the engine objects, also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s12.ts
sh scripts/demo/m3.sh podman@local; echo "exit $?"
bun run check
```

Expected: the last line `M3-S12 DEMO PASSED`; `STEP 1 OK` to `STEP 6 OK`, `M3 DEMO PASSED` and `exit 0`; exit code 0.

**Done when**
- [ ] `podman ps -a --filter label=mindhead.managed=1` lists no container of the demonstration after each script.
- [ ] `m3.sh` runs with `sh` and has no `bash` syntax.

**Common mistakes.** Do not wait with a fixed `sleep` for the agent. Ask `mindhead status --json` again until the state is `idle`, with a maximum of 120 seconds.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| SNP-20 | The window shows the failure or all omitted items before it asks for the loss confirmation. | M4-S12 |
| SNP-53 | The window shows the ignored files before a removal. | M4-S12 |
| SNP-54 | The window shows the size of each other volume before a removal. | M4-S12 |
| PRJ-59 | The window lists the mirrors of removed projects. | M4-S12 |
| SNP-21 | An agent request with a loss confirmation is refused at the agent command. The controller function refuses it now. | M5-S12 |
| PRJ-42 | A real orchestrator with open tasks is removed first and starts nothing. A record with the role shows it now. | M5-S12 |
| PRJ-46 | The permission for a real serial device goes away with the project. A record in the store shows it now. | M6-S8b |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S12
sh scripts/demo/m3.sh podman@local
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`; `m3.sh` prints `M3 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s12.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 2 shows the unreadable file and the option `--force`, and the workspace stays. Step 6 shows three empty lists. The last line is `M3-S12 DEMO PASSED`.
