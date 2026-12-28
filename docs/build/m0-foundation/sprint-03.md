# M0-S3 Data model

Milestone: M0 foundation
Sprint: M0-S3
Depends on: M0-S2
Requirements: DAT 1-19, 30-43
Specifications: docs/specs/interfaces/data-model.md
Tasks: 14
New dependencies: none

## Goal

Each record kind of the data model has a checked schema, a key and its references, and passes a round trip through the store.
The controller makes identifiers, removes records by table 8, and knows the location and mode of each of its files.

## Prerequisites

M0-S2 is done.

```sh
bun run check
bun test src/controller/store
```

Expected: each exits with 0.

## Deliveries

- D1: Each record kind of Data model has a schema in `src/shared/records/` and a store round trip test (M0-S3-T02, M0-S3-T05, M0-S3-T06, M0-S3-T07).
- D2: Identifiers obey the forms of table 1, and a record with a bad identifier is refused (M0-S3-T01, M0-S3-T03, M0-S3-T04).
- D3: A record that refers to an absent record becomes a bad record entry, not a crash (M0-S3-T11).
- D4: The controller files of DAT-34 to DAT-36 have their location and mode in one module each for paths, private writes and harness definitions (M0-S3-T12, M0-S3-T13).
- D5: The removal of an object deletes and keeps the records of table 8 (M0-S3-T09, M0-S3-T10).

## Tasks

### M0-S3-T01 Check identifiers and names

- Size: small
- Depends on: none
- Implements: DAT-1, DAT-39
- Read: docs/specs/interfaces/data-model.md section 4 "Identity" with table 1
- Files: create `src/shared/records/identifiers.ts`; create `src/shared/records/identifiers.test.ts`

**Goal.** One module has a schema for each form of table 1 and makes new identifiers from `IdSource`.

**Steps**
1. Export zod schemas `ShortId` (10 of `0-9a-f`), `HostId` (`ShortId` or `local`), `DiscoveryId` (6 to 32 of `a-z0-9`), `LongId` (32 of `0-9a-f`), `OperationId` (`LongId`).
2. Export name schemas, one for each name row of table 1: `WorkspaceName`, `TaskName`, `ProjectName`, `HostName`, `LibrarySkillName`, `PublicSkillName`, `HarnessId`, `ProviderId`, `BranchName` (at most 201 characters).
3. For template names, saved command names and secret names export `z.string().min(1)`. TPL-1, TPL-2 and PRJ-31 narrow them later.
4. Export `newShortId(ids: IdSource): string` and `newLongId(ids: IdSource): string` from `ids.randomBytes`.
5. Export `newOperationId(ids: IdSource, clock: Clock): string`: 12 hexadecimal digits of `clock.now()` and 20 random ones.
6. Each schema message names the rule, for example `workspace name: 1 to 40 of a-z, 0-9 and -`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-1: each form accepts its limit values` | `src/shared/records/identifiers.test.ts` | For each schema of steps 1 and 2 a value at each limit passes. |
| `DAT-1: each form refuses one above the limit and a bad character` | same | Both fail for each schema, and the message names the rule. |
| `DAT-39: 10000 identifiers have the form and differ` | same | With `systemIdSource`, 5000 long and 5000 operation identifiers match table 1 and are all different. |
| `DAT-39: the random digits come from the identifier source` | same | With `SequenceIdSource` the results are the same in two runs. |

**Acceptance**

```sh
bun test src/shared/records/identifiers.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file has a regular expression for an identifier of table 1.
- [ ] `systemIdSource` uses `crypto.getRandomValues` (M0-S1).

### M0-S3-T02 Define the host, project and workspace records

- Size: medium
- Depends on: M0-S3-T01
- Implements: DAT-9, DAT-10, DAT-40
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" tables 2 and 3
- Files: create `src/shared/records/{common,hosts,projects,all-kinds}.ts`; create `src/controller/data-model/create.ts`; create `src/controller/data-model/core-records.test.ts`

**Goal.** A host, a project and a workspace can be stored and read with all fields and references.

**Steps**
1. `common.ts`: `Timestamp` (integer, 0 or more) and `Explanation` (`{ text: string }`).
2. `hosts.ts`: kinds `controllerIdentity` [`"controller"`]: controllerId, schemaVersion. `machineMove` [`"machine"`]: oldMachineId. `host` [hostId]: name, sshTarget?, sshPort?, identityFile?, engine?, loginPolicy `on|off`, workspaceMaximum?, hostMark?, lastCheckAt?.
3. Also `harnessVersion` [harnessId, version]: tests (name to `pass|fail`), current, publishedAt?, exception, integrity?, registryAnswerAt?. `harnessOnHost` [hostId, harnessId]: versions, lastGoodVersion?, failureCause?, lastGoodImage?. `hostCleanup` [hostId, object].
4. `projects.ts`: `project` [projectId]: name, source, settings (`z.record(z.string(), z.unknown())`, M1-S5 narrows it), imageDigest?, imageDigestAt?, approvedAddresses, refreshedAt?, refreshFailure?.
5. `workspace` [workspaceId]: name, projectId, hostId, branch, baseCommit, role `independent|orchestrator|task`, parentId?, startSettings, state `creating|running|stopping|stopped|error|removing`, archived, pinned, agentStartMark `none|asked|started`, supervisorInstance?, explanation?, snapshotRun, networkFault?. `refs` gives its project and host.
6. `all-kinds.ts`: `export const ALL_RECORD_KINDS` with these kinds and `OPERATION`.
7. `create.ts`: `createWorkspaceRecord(store, input)` refuses with `failure("invalid", ...)` unless `input` names exactly one host and one project that exist. `createHostRecord` refuses a name that differs only in capital letters and names the first host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: each record of tables 2 and 3 keeps its contents` | `src/controller/data-model/core-records.test.ts` | One record of each kind of this card with all fields set; after a new open each equals its input. |
| `DAT-10: a workspace needs exactly one host and one project` | same | Without host, without project and with a list of two hosts: refused, no record. |
| `DAT-40: a host name differs in more than capital letters` | same | `Build`, then `build`: refused with `Build` in the message. |

**Acceptance**

```sh
bun test src/controller/data-model/core-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each schema is `z.strictObject` and has no default value.
- [ ] `src/shared/records/` imports only `zod` and `src/shared/`.

### M0-S3-T03 Reserve new keys and never reuse identifiers

- Size: small
- Depends on: M0-S3-T02
- Implements: DAT-2, DAT-3, DAT-7
- Read: docs/specs/interfaces/data-model.md section 4 "Identity"
- Files: create `src/controller/data-model/reserve.ts`; create `src/controller/data-model/reserve.test.ts`; change `src/controller/data-model/create.ts`

**Goal.** A new record gets a key that no record has and that no old reference names, inside the transaction that writes it.

**Steps**
1. Export `reserveId(tx: Transaction, ids: IdSource, isUsed: (id: string) => boolean): Outcome<string, "exhausted">`. It tries up to 10 new short identifiers.
2. Export `identifierInUse(tx, kind, id): boolean`: true if a record of the kind has it, or if a `removalRecord`, `taskHistory` or `attempt` record names it. Until those kinds exist, take the list of referring kinds as a parameter with a default empty list.
3. Add `insert(tx, kind, parts, value): Outcome<true, "key_in_use">`, which never replaces a record.
4. Add `createProjectRecord` and use `reserveId` and `insert` in the create functions, all in one `transact`.
5. No function changes the key of a record. `renameWorkspace` and `renameHost` write the `name` field only.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-2: two requests with the same random value get two identifiers` | `src/controller/data-model/reserve.test.ts` | An `IdSource` that gives one value two times: two projects, two identifiers, both records complete. |
| `DAT-2: insert does not replace a record` | same | A second `insert` of one key fails and the first value stays. |
| `DAT-3: a rename and a new open keep the identifiers` | same | Rename workspace and host; identifiers and references are the same. |
| `DAT-7: the identifier of a removed workspace is not used again` | same | A referring record names it; the source gives it again; the new workspace has another one. |

**Acceptance**

```sh
bun test src/controller/data-model/reserve.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No create function reads a key outside the transaction that writes it.

### M0-S3-T04 Make workspace and task names

- Size: small
- Depends on: M0-S3-T03
- Implements: DAT-4, DAT-5
- Read: docs/specs/interfaces/data-model.md section 4 "Identity"
- Files: create `src/controller/data-model/names.ts`; create `src/controller/data-model/names.test.ts`

**Goal.** A name comes from the first words of a task prompt and stays in the limits of table 1, also with a suffix.

**Steps**
1. Export `nameFromText(text: string): string`: small letters, each group of other characters becomes one `-`, no `-` at an end, at most 40 characters.
2. Export `uniqueWorkspaceName(text: string, taken: ReadonlySet<string>): Outcome<string, "empty">`. If the name is taken, add `-2`, `-3` ...; cut the base so that the result has at most 40 characters and no two hyphens together.
3. For an empty result from a task prompt give `failure("empty", ...)`; the caller decides another name.
4. Export `taskName(input: string): Outcome<string, "empty">` with step 1. An empty result is a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-4: a suffix keeps the name at 40 characters` | `src/controller/data-model/names.test.ts` | A 40-character name is taken; the second ends with `-2`, has at most 40 and passes `WorkspaceName`. |
| `DAT-4: a cut before a suffix leaves no double hyphen` | same | A base whose cut ends in `-` gives a name that passes `WorkspaceName`. |
| `DAT-5: a task name that becomes empty is refused` | same | `taskName("!!!")` gives `failure` `empty`. |

**Acceptance**

```sh
bun test src/controller/data-model/names.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The functions read and write no store.

### M0-S3-T05 Define the records of runs, removals and devices

- Size: medium
- Depends on: M0-S3-T02
- Implements: DAT-9, DAT-6
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 3
- Files: create `src/shared/records/{runs,connections}.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/workspace-records.test.ts`

**Goal.** The other records of table 3 exist, and composite keys stay separate.

**Steps**
1. `runs.ts`: `agentRun` [workspaceId, runId]: harnessVersion, model, startedAt, endedAt?. `auditResult` [workspaceId, time]: checks (name to `ok|fail|not_known`). `failedStart` [workspaceId, time]: explanation.
2. `runs.ts`: `removalRecord` [workspaceId]: name, projectId, hostId, lastState, actor, reason, removedAt, taskId?, savedWorkRef?, omitted (texts), confirmedLoss?, hostLost.
3. `connections.ts`: `forward` [workspaceId, workspacePort]: localPort, closedByPerson. `preview` [workspaceId, workspacePort]: address. `publishedBranch` [workspaceId, branch]: commit. `pullRequest` [workspaceId, branch]: number, address, state, stateAt.
4. `connections.ts`: `device` [deviceIdentity]: name, devicePort, additionalIdentities. `devicePermission` [deviceIdentity, scope `project|workspace`, scopeId]: decision, suspended.
5. Set `refs` to the workspace, project or device that the key names. A `removalRecord` has no `refs`.
6. Add each kind to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: each other record of table 3 keeps its contents` | `src/controller/data-model/workspace-records.test.ts` | One record of each kind of this card; after a new open each equals its input. |
| `DAT-6: branches a/b and a-b give two pull request records` | same | Both stored for one workspace; after a new open two records with the correct branches. |

**Acceptance**

```sh
bun test src/controller/data-model/workspace-records.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No key is one text that joins two values.

### M0-S3-T06 Define the task and message records

- Size: medium
- Depends on: M0-S3-T02
- Implements: DAT-9, DAT-11, DAT-12, DAT-13
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 4
- Files: create `src/shared/records/{tasks,messages}.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/queue.ts`; create `src/controller/data-model/task-records.test.ts`

**Goal.** The records of table 4 exist, tasks refer to workspaces by identifier, and queue positions differ.

**Steps**
1. `tasks.ts`: `goal` [projectId, goalId]: text, progress. `task` [projectId, taskId]: name, prompt, status (text), position, dependencies (task ids), reasons (task ids), currentAttempt?. `attempt` [taskId, number]: hostId, harness, model, skills, result?, workspaceId?.
2. `tasks.ts`: `taskHistory` [taskId, number]: time, actor, type, evidence?. `question` [senderId, questionId]: text, receiver, answer?, delivered. `report` [senderId, number]: text, receiver, time, received. `publicationRequest` [workspaceId, requestId]: commit, branch, title, body, decision?, actor?, reason?.
3. `messages.ts`: `queueEntry` [workspaceId, entryId]: text, source, position, time, sendNow, deliveryId?, deliveryStatus. `queueStatus` [workspaceId]: paused. `agentMessage` [receiverId, messageId]: text, source, time, group?. `keptText` [workspaceId, number]: author, type, time, text, olderAbsent.
4. `messages.ts`: `ownWords` [workspaceId, turn]: text, time. `activityEvent` [workspaceId, number]: type, time, actor, data. `seenMark` [workspaceId]: turn, time. `reviewNote` [workspaceId, noteId]: file, line, version, lineText, text, deliveryStatus.
5. `messages.ts`: `testRun` [workspaceId, runId]: command, commit, uncommitted, state, startedAt, endedAt?, failedTests, output.
6. `queue.ts`: `appendQueueEntry(store, workspaceId, entry)` sets `position` to one more than the highest of this workspace inside `transact`. A move uses `moveToPosition` of `src/controller/store/changes.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: each record of table 4 keeps its contents` | `src/controller/data-model/task-records.test.ts` | One record of each kind; after a new open each equals its input. |
| `DAT-11: two attempts name their workspaces by identifier` | same | Rename the first workspace, add a second attempt: each attempt leads to the correct record. |
| `DAT-12: a reason is not a dependency` | same | A task with a reason and no dependency keeps both lists separate. |
| `DAT-13: moves at the same time keep different positions` | same | Three entries, two moves without `await`: positions differ; another workspace is unchanged. |

**Acceptance**

```sh
bun test src/controller/data-model/task-records.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record of this card refers to a workspace by its name.

**Common mistakes.** Status texts that later sprints own (`status`, `deliveryStatus`, `state`) are `z.string()` here.

### M0-S3-T07 Define the credential, skill and settings records

- Size: medium
- Depends on: M0-S3-T02
- Implements: DAT-9, DAT-16, DAT-17
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" tables 5 and 6
- Files: create `src/shared/records/{credentials,skills,texts}.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/other-records.test.ts`

**Goal.** The records of tables 5 and 6 exist. A credential record holds a reference and never a value.

**Steps**
1. `credentials.ts`: `login` [loginId, providerId]: name, projects, harnesses, expiresAt?, revision, valueRef. `providerDefinition` [providerId]: name, protocol, address, models. `secret` [scope (projectId or `all`), name]: changedAt, valueRef. `credentialCopy` [loginId, workspaceId]: hostId, revision, copiedAt.
2. `credentials.ts`: `usage` [providerId, period]: figure?, source, time, endsAt?, status `limited|near|ok|unknown`, limitTries, lastTryAt?. `usageInterface` [providerId]: permitted.
3. `valueRef` is `{ file: "logins" | "keys"; key: string }`. No record of this card has another field for a private value.
4. `skills.ts`: `librarySkill` [name]: source, contentRevision, projects, files (path, content, executable). `skillRepository` [address]: pinnedCommit, projects. `keptSkill` [contentRevision]: files. `skillDecision` [projectId, contentRevision]: approval, actor, time, reason. `givenSkill` [workspaceId, name]: contentRevision, giver. `assessment` [contentRevision]: harness, model, date, result?, findings, progress?.
5. `texts.ts`: `template` [id]: name, projects, text. `savedCommand` [id]: name, projects, text, atStart. `schedule` [id]: projectId, cron?, at?, action, text, workspaceId?, on, offCause?. `scheduleRun` [scheduleId, time]: result, cause?, missed. `setting` [name]: value. `confirmationRequest` [requestId]: method, parameters, effectId, endsAt, decision?, actor?, reason?.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: each record of tables 5 and 6 keeps its contents` | `src/controller/data-model/other-records.test.ts` | One record of each kind; after a new open each equals its input. |
| `DAT-16: an approval belongs to one project, an assessment to one revision` | same | A decision for project A is absent for project B; an assessment of revision 1 is absent for revision 2. |
| `DAT-17: a login and a secret record refuse a value field` | same | A `put` with an extra field `value` or `token` gives `failure` `invalid`. |

**Acceptance**

```sh
bun test src/controller/data-model/other-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ALL_RECORD_KINDS` has one entry for each row of tables 2 to 6 that exists as a record, `operation` included.

### M0-S3-T08 Keep revisions, sources and last values

- Size: medium
- Depends on: M0-S3-T06, M0-S3-T07
- Implements: DAT-14, DAT-15, DAT-18, DAT-32, DAT-33
- Read: docs/specs/interfaces/data-model.md section 4 "Values that the controller can read again"
- Files: create `src/shared/observed.ts`; create `src/shared/observed.test.ts`; change `src/shared/records/{tasks,messages,skills}.ts`; create `src/controller/data-model/revisions.test.ts`

**Goal.** Text from outside keeps its source, each change has a revision, and a read value has its time and can be not known.

**Steps**
1. In `src/shared/observed.ts` export the zod schema `SourcedText = { text: string; source: OutsideSource }`. Use it for `text` of `report`, `question` and `agentMessage`, and add `description: SourcedText` to `librarySkill`.
2. Export `type Observed<T> = { readonly known: true; value: T; readAt: number } | { readonly known: false; last?: { value: T; readAt: number }; cause: string }`.
3. Export `NOT_READ` (not known, no last value) and `observe<T>(previous: Observed<T>, outcome: Outcome<T>, clock: Clock): Observed<T>`. A success gives a known value; a failure or not known keeps the last value and its time and marks it.
4. Values of table 7 are never records. Code holds them as `Observed<T>`, and starts each with `NOT_READ`.
5. The revision is the one that the store gives to each change and delete (`Committed.changes`). Add no second counter.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-14: a text from outside is stored with its source` | `src/controller/data-model/revisions.test.ts` | A report with a shell command keeps `source` `agent` after a new open. |
| `DAT-15: each change and deletion gives a new revision to that record only` | same | Change, then delete a review note: two rising revisions; another note keeps its own. |
| `DAT-18: a failed read keeps the earlier value with its time and a mark` | `src/shared/observed.test.ts` | Success, then `unknown`: `known` false, `last` has value and first time. |
| `DAT-32: a read value has the time of its read` | same | With `TestClock` at 1000, `readAt` is 1000. |
| `DAT-33: a value that was not read is not known` | same | `NOT_READ` has `known` false and no value. |

**Acceptance**

```sh
bun test src/controller/data-model/revisions.test.ts src/shared/observed.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function makes `0`, `""` or `[]` from a value that is not known.

### M0-S3-T09 Remove the records of a removed object

- Size: medium
- Depends on: M0-S3-T05, M0-S3-T06, M0-S3-T07
- Implements: DAT-30, DAT-19, DAT-37, DAT-38
- Read: docs/specs/interfaces/data-model.md section 4 "The end of a record" with table 8
- Files: create `src/controller/data-model/remove.ts`; create `src/controller/data-model/remove.test.ts`

**Goal.** Each row of table 8 is one function with one transaction.

**Steps**
1. Export `removeWorkspaceRecords(store, workspaceId, removal)`: delete the first group of row "Workspace" and put the `removalRecord`; keep task history, failed starts, kept text and own words.
2. Export `removeProjectRecords`, `removeHostRecords`, `removeLostHostRecords(store, hostId, removalFor)`, `removeLoginRecords`, `removeScheduleRecords`, each by its row. A project removal refuses with `failure("in_use", ...)` while it has workspaces.
3. Each uses one `transact` with `Transaction.list` and `delete`.
4. A task history reaches a removed workspace through `removalRecord` [workspaceId]. Keep the attempt unchanged.
5. Export `deleteRemovalRecord(store, workspaceId, options: { work: boolean; lossConfirmed: boolean }, deleteSavedWork: (ref: string) => Promise<Outcome<true>>)`. With `work` and no confirmation give `failure("loss_not_confirmed", ...)`. Delete the record only after `deleteSavedWork` succeeded.
6. No function deletes a removal record by time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-30: each row of table 8 deletes and keeps its records` | `src/controller/data-model/remove.test.ts` | For each row, make all named records, remove: first group absent, second present. |
| `DAT-19: the history of a task leads to the removal record` | same | After a removal, the attempt workspace identifier finds the record with `savedWorkRef`. |
| `DAT-37: a removal record stays for two years` | same | Advance the clock two years, open again: present. A person delete removes it. |
| `DAT-38: saved work goes only after a loss confirmation` | same | Without `work` the stand-in function is not called; `work` without confirmation is refused; with it, called one time. |

**Acceptance**

```sh
bun test src/controller/data-model/remove.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A `deleteSavedWork` that fails or gives not known leaves the removal record.

### M0-S3-T10 Cut a task history at its limit

- Size: small
- Depends on: M0-S3-T06
- Implements: DAT-42, DAT-43
- Read: docs/specs/interfaces/data-model.md section 5 "Relations and authority"
- Files: create `src/controller/data-model/task-history.ts`; create `src/controller/data-model/task-history.test.ts`; change `src/shared/records/tasks.ts`

**Goal.** A task keeps at most 10000 events and marks a cut history.

**Steps**
1. Export `TASK_HISTORY_MAXIMUM = 10000 // DAT-42`.
2. Add `historyCut?: boolean` to `task` and `testException: boolean` to `taskHistory`.
3. Export `appendTaskEvent(store, taskId, event)`: in one `transact`, add the event with the next number. Above the maximum, delete the oldest event with `testException` false and set `historyCut` on the task.
4. Event numbers are never used again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-42: 10000 events are all there` | `src/controller/data-model/task-history.test.ts` | Put 10000 with one `transact`, the second a test exception: all present, no cut mark. |
| `DAT-43: one more deletes the oldest but not a test exception` | same | Add one: event 1 is absent, event 2 stays, the mark is set. Add one more: event 3 is absent. |

**Acceptance**

```sh
bun test src/controller/data-model/task-history.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 10000 is written in one place.

### M0-S3-T11 Report references to absent records

- Size: small
- Depends on: M0-S3-T07
- Implements: DAT-31
- Read: docs/specs/interfaces/data-model.md section 4 "The end of a record"
- Files: create `src/controller/data-model/missing-references.ts`; create `src/controller/data-model/missing-references.test.ts`

**Goal.** After each start the controller can list each record that refers to an absent record.

**Steps**
1. Export `findMissingReferences(store, kinds: readonly RecordKind<unknown>[]): readonly BadRecord[]` with `BadRecord` of `src/controller/store/load-records.ts`.
2. For each good record call `refs`. For each key without a record give one entry with the cause `refers to absent <kind> <parts>`.
3. A key of a bad record is not absent: its cause is `refers to bad <kind> <parts>`.
4. The records stay in `list`. The function writes nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-31: a workspace of a deleted project is a problem and stays` | `src/controller/data-model/missing-references.test.ts` | Delete the project row with `bun:sqlite`, open: one entry for the workspace; it and all other workspaces are listed. |
| `DAT-31: a removal record is not a fault` | same | A task history that names a removed workspace gives no entry. |

**Acceptance**

```sh
bun test src/controller/data-model/missing-references.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ALL_RECORD_KINDS` gives the kinds in the tests.

### M0-S3-T12 Give each controller file its path and mode

- Size: medium
- Depends on: M0-S3-T01
- Implements: DAT-34, DAT-35
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person" with table 9
- Files: create `src/controller/data-model/controller-files.ts`; create `src/controller/data-model/private-file.ts`; create `src/controller/data-model/controller-files.test.ts`; change `src/controller/store/store.ts`

**Goal.** One module gives the path of each file of table 9, and one function writes a private file.

**Steps**
1. Export `controllerFiles(dirs: MindheadDirectories)` with one path or path function for each row of table 9 that has a fixed directory: `store`, `storeCopy(time, version)`, `controllerIdentity`, `serverContact`, `logFile(name)`, `modelCatalogCopy`, `globalSettings` (`config.json`), `harnessDefinitions` (`harnesses.json`), `loginFile`, `keyFile`, `mirror(projectId)`, `gitExtras(projectId)`, `skillRepository(id)`, `controlSockets`. Backup file and fault report have the path that the person gives.
2. Export `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>`: write a new temporary file with mode `0600` in the same directory, `chmod` it, sync and rename.
3. Export `makePrivateDirectory(path)` with mode `0700`.
4. The store sets mode `0600` on `store.db`, its `-wal` file, its copies and `store.owner`.
5. A store file name comes from `controllerFiles`; `openStore` still takes only the state directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-34: each file of table 9 is in the directory of its row` | `src/controller/data-model/controller-files.test.ts` | Each path starts with the state, configuration, data or control socket directory of the table. |
| `DAT-35: no other account can read a file with the file mask 000` | same | With `process.umask(0)`: a private file, the store, its WAL and a copy have mode `0600`. |
| `DAT-35: a second write keeps the mode and replaces the contents` | same | The new contents, mode `0600`, no temporary file left. |

**Acceptance**

```sh
bun test src/controller/data-model/controller-files.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test restores the file mask.

### M0-S3-T13 Read the harness definitions file

- Size: medium
- Depends on: M0-S3-T12
- Implements: DAT-36
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person" table 10; docs/specs/agents/harnesses.md section 4 table 1
- Files: create `src/shared/harness-definition.ts`; create `src/controller/data-model/harness-file.ts`; create `src/controller/data-model/harness-file.test.ts`

**Goal.** Each name of table 10 is read with its type, and one bad definition does not affect the others.

**Steps**
1. In `harness-definition.ts` export a zod object `HarnessDefinitionInput` with exactly the names and types of table 10. Only `id` is mandatory here (M5-S7 adds the rules). Unknown names are refused.
2. Export `readHarnessDefinitions(path: string): Promise<Outcome<{ definitions: HarnessDefinitionInput[]; refused: { item: string; name: string; message: string }[] }, "not_readable" | "not_a_list">>`.
3. An absent file is `success` with empty lists. A file that exists and cannot be read is `failure("not_readable", ...)`.
4. Check each item alone. `refused` names the identifier (or the position) and the element with the wrong type.
5. The text of the file is data: the function runs nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-36: a definition with each name of table 10 is accepted` | `src/controller/data-model/harness-file.test.ts` | All values come back equal. |
| `DAT-36: a value of a wrong type refuses only that definition` | same | `args: "x"` in one of two: one definition, one refusal that names `args`. |
| `DAT-36: an absent file is empty and an unreadable one is a failure` | same | Absent: success; a directory at the path: `failure` `not_readable`. |

**Acceptance**

```sh
bun test src/controller/data-model/harness-file.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The names of table 10 are in `harness-definition.ts` only.

**Out of scope.** The built-in definitions, merge and effects (M3-S3, M3-S6, M5-S7).

### M0-S3-T14 Guard the writers and add the demonstration

- Size: medium
- Depends on: M0-S3-T09, M0-S3-T11, M0-S3-T13
- Implements: DAT-8, DAT-41
- Read: docs/build/conventions.md section 8
- Files: create `src/controller/data-model/one-writer.test.ts`; create `scripts/dev/demo-m0-s3.ts`; create `src/shared/client-storage.ts`; create `src/shared/client-storage.test.ts`

**Goal.** Only the controller can write records, a client has one guarded way to the local storage, and one script shows the sprint.

**Steps**
1. The test reads each `.ts` and `.tsx` file below `src/`, without test files and `src/testing/`.
2. It refuses an import of `bun:sqlite` outside `src/controller/store/`, and an import of `controller/store` or `controller/data-model` from `src/supervisor/`, `src/window/` or `src/agentcmd/`.
3. In `client-storage.ts` export `createClientStorage(backend: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void })` with `setViewPreference(name, value: string)` (key `view.<name>`), `setUnsentText(field, text)` (key `draft.<field>`), their readers and `clear()`. It has no function that writes another key.
4. The demonstration opens a temporary store. Step 1 adds a host, a project and two workspaces. Step 2 refuses a host name in other capitals. Step 3 removes the first workspace and prints its removal record. Step 4 deletes the project row with `bun:sqlite` after the store closed, then opens and prints the missing references of the second workspace. Step 5 writes a harness file with one bad item and prints both lists.
5. It prints `STEP <n> OK: <text>` and `M0-S3 DEMO PASSED`, exits with 1 at the first failure and removes its directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-8: only the controller store opens the database` | `src/controller/data-model/one-writer.test.ts` | The scan of steps 1 and 2 finds no import. |
| `DAT-41: the client storage writes only preferences and unsent text` | `src/shared/client-storage.test.ts` | With a stand-in backend, after each writer each key starts with `view.` or `draft.`; `clear` removes them all. |

**Acceptance**

```sh
bun test src/controller/data-model/one-writer.test.ts src/shared/client-storage.test.ts
bun scripts/dev/demo-m0-s3.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and `M0-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script makes no file outside its temporary directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| DAT-41 | The window uses `createClientStorage` only, and a browser test reads the local storage after each view. | M4-S13 |
| DAT-11 | A retry of a task with a renamed workspace gives two correct attempts. | M5-S2 |
| DAT-16 | A start with a skill in a second project asks for a new approval. | M5-S12 |
| DAT-17 | A login, a key and a secret with known texts are absent from the store and its copies. | M3-S16 |
| DAT-31 | A client shows each missing reference as a problem. | M3-S15 |
| DAT-33 | A client shows load values after a restart as not known. | M3-S15 |
| DAT-34 | Each file, made by its usual operation, is in its directory and there is no other file. | M6-S8b |
| DAT-36 | An agent starts with a custom harness, and the client shows a refused definition. | M5-S7 |
| DAT-38 | The git reference of the saved work is deleted or kept in the mirror. | M3-S16 |
| DAT-43 | `mindhead show --history` tells that older events are absent. | M5-S2 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun test src/controller/data-model src/shared
bun run trace M0-S3
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m0-s3.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 names the first host. Step 4 shows `refers to absent project`. Step 5 shows one refused definition. The last line is `M0-S3 DEMO PASSED`.
