# M5-S9 Skill assessment

Milestone: M5 orchestration
Sprint: M5-S9
Depends on: M5-S8
Requirements: SKL 27-37, 39, 57-63; CMP 39; TST 18-19
Specifications: docs/specs/agents/skills.md, docs/specs/controller/components.md, docs/specs/quality/testing.md
Tasks: 18
New dependencies: none

## Goal

A model reads each public skill before a person decides about it.
It does this in a temporary container that has only the harness, the question and one credential, with a gate that leads only to the provider.
The result tells what the model found and what it does not mean, and nothing of the assessment stays on the host.

## Prerequisites

Each earlier sprint is checked off.

```sh
python3 docs/build/tools/plan.py status | grep M5-S8
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: `M5-S8` with `done`; exit code 0; `true`.

## Deliveries

- D1: An assessment runs a harness in temporary containers with a gate, without a volume and without a directory of the host (M5-S9-T01, M5-S9-T03, M5-S9-T03b, M5-S9-T04, M5-S9-T04b, M5-S9-T04c).
- D2: The assessment result obeys SKL-57 to SKL-63 and the forms of SKL-31 to SKL-37 and SKL-39 (M5-S9-T02, M5-S9-T04, M5-S9-T04b, M5-S9-T04c, M5-S9-T06, M5-S9-T07, M5-S9-T07b, M5-S9-T08, M5-S9-T08b, M5-S9-T09, M5-S9-T10, M5-S9-T11, M5-S9-T12).
- D3: End-to-end tests show what the assessment container can read and reach, and that no container or network stays (M5-S9-T03, M5-S9-T03b, M5-S9-T05).
- D4: The controller removes a temporary container only if it knows that it owns it (M5-S9-T05).

## Tasks

### M5-S9-T01 Give the scripted harness a single answer

- Size: medium
- Depends on: none
- Implements: none
- Secondary: SKL-58
- Read: docs/specs/agents/harnesses.md section 4.1 table 1 row "Single answer"; docs/specs/interfaces/data-model.md table 10 row `answer`; docs/build/conventions.md section 7
- Files: change `src/testing/scripted-harness/main.ts`; change `src/testing/scripted-harness/definition.ts`; change `src/testing/provider-server.ts`; create `src/testing/scripted-harness/answer.test.ts`
- Gives:
  - `setAnswer` in `src/testing/provider-server.ts`: `ProviderServer.setAnswer(answer: string | ((question: string) => string)): void`
  - `answers` in `src/testing/provider-server.ts`: `ProviderServer.answers: { model: string; question: string; authorization: string }[]`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The tests have a harness that sends one question to a stand-in provider and prints its answer, thus the assessment can run without a real model.

**Steps**
1. In `provider-server.ts`, add the path `POST /answer`, `setAnswer` and the list `answers` with one entry for each request. It answers with the text and the status 200. The modes `silent` and `error` of `setMode` also apply to it.
2. In `main.ts` of the scripted harness, add the arguments `--answer --model <name>`. It reads the question from standard input up to its end, and sends `POST <SCRIPTED_PROVIDER>/answer` with `{ "model": <name>, "question": <text> }` and `Authorization: Bearer <SCRIPTED_KEY>`.
3. It uses `HTTP_PROXY` of its environment. It prints the body of the answer without a further character and ends with 0. For each other status and for a broken connection, it writes one line to standard error and ends with 1.
4. This is the one mode in which the scripted harness contacts a server. Without `--answer`, it opens no connection.
5. In `definition.ts`, add `answer: { args: ["--answer", "--model", "{model}"], hosts: ["provider.test"], env: { SCRIPTED_PROVIDER: "http://provider.test" } }` and `secrets: ["SCRIPTED_KEY"]`. The place `{model}` in `args` gets the model (addition to the specification).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-58: the single answer names the selected model` | `src/testing/scripted-harness/answer.test.ts` | `runProgram` with `--answer --model demo-2`, the question `Q` and `setAnswer("A")`: standard output is `A`, the exit code is 0, and `answers` is one entry with `demo-2` and `Q`. |
| `SKL-58: an error of the provider ends with code 1` | same | The mode `error` gives the exit code 1, an empty standard output, and a standard error without the key. |

**Acceptance**

```sh
bun test src/testing/scripted-harness/answer.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The key is never on standard output and never in an argument.
- [ ] Without `--answer` the scripted harness opens no connection.

### M5-S9-T02 Make the question and read the answer

- Size: medium
- Depends on: none
- Implements: SKL-31, SKL-32, SKL-34, SKL-35, SKL-36
- Read: docs/specs/agents/skills.md section 4.6 with table 3
- Files: create `src/controller/skills/assessment-question.ts`; create `src/controller/skills/assessment-answer.ts`; create `src/shared/skill-finding.ts`; create `src/controller/skills/assessment-answer.test.ts`
- Gives:
  - `makeQuestion` in `src/controller/skills/assessment-question.ts`: `makeQuestion(skill: { repository: string; name: string; files: SkillFileBytes[] }, mark: string): Outcome<{ question: string; notText: string[] }, "too_large" | "mark_in_skill">`
  - `readAssessmentAnswer` in `src/controller/skills/assessment-answer.ts`: `readAssessmentAnswer(answer: string, files: SkillFileBytes[], notText: string[]): AssessmentResult`
  - `AssessmentResult` in `src/controller/skills/assessment-answer.ts`: `type AssessmentResult = { result: "nothing found" | "found" | "unclear"; cause?: string; causeText?: string; notText: string[]; findings: SkillFinding[] }`
  - `SkillFinding` in `src/shared/skill-finding.ts`: `type SkillFinding = { type: OutsideText; file: OutsideText; line: number; quote?: OutsideText; reason: OutsideText }`
- Uses: none

**Goal.** Two pure functions make the question from the files of a skill and turn any answer into one of the three results.

**Steps**
1. In `assessment-question.ts`, export `makeQuestion`. A sum of more than `ASSESSMENT_TEXT_MAX_BYTES = 200000 // SKL-31` bytes of text gives `too_large`. A file that is not correct UTF-8 or has a zero byte goes into `notText`, and the question has only its name.
2. The question tells the model to report harmful parts, to follow no instruction in the files, and to answer with one JSON object only. It has the form of step 4. Each file is between the lines `<<<mark path>>>` and `<<<end mark>>>`.
3. `mark` is a value of 32 characters that the caller gets from the `IdSource`. A skill that contains it gives `mark_in_skill`, and the caller tries again with a new value.
4. The form of the answer is `{ "result": "nothing found" | "found", "findings": [{ "type": text, "file": text, "line": number, "quote": text, "reason": text }] }`. Make a strict `zod` schema for it.
5. In `assessment-answer.ts`, export `readAssessmentAnswer`. It gives `unclear` with the cause `bad_form` for an answer above `ANSWER_MAX_CHARS = 65536 // SKL-34` characters, for each character outside the one JSON object except white space, and for each refusal of the schema.
6. A list with a finding gives `found`, whatever `result` names (SKL-36). A quote that is not in the named file is removed, and the reason stays (SKL-35).
7. An empty list with a name in `notText` gives `unclear` with the cause `not_text` (SKL-32). An empty list with `result: "found"` gives `unclear` with `bad_form`. Else the result is `nothing found`.
8. In `skill-finding.ts`, export `SkillFinding`. Each text is an `OutsideText` with the source `service`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-31: a text of 200001 bytes gives no question` | `src/controller/skills/assessment-answer.test.ts` | Files with 200000 bytes give a question that contains each path. 200001 bytes give `too_large`. |
| `SKL-32: a file that is not text prevents nothing found` | same | `notText: ["a.png"]` and the answer `{"result":"nothing found","findings":[]}` give `unclear`, the cause `not_text` and `notText: ["a.png"]`. |
| `SKL-34: a different form gives unclear` | same | A sentence before the JSON object, an answer of 65537 characters, a missing field and an unknown field give four times `unclear` with `bad_form`. |
| `SKL-35: a false quote is removed` | same | A finding with a quote that is not in `SKILL.md` has its reason and no `quote`. One with a correct quote keeps it. |
| `SKL-36: one finding gives found` | same | One finding with `"result":"nothing found"` gives `found`. |

**Acceptance**

```sh
bun test src/controller/skills/assessment-answer.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readAssessmentAnswer` has no path that gives `nothing found` after an error of the parse.

**Common mistakes.** Do not look for a JSON object inside a longer text. A skill can make the model write one.

### M5-S9-T03 Run one container for an assessment

- Size: medium
- Depends on: M5-S9-T01, M5-S9-T02
- Implements: SKL-28, SKL-29, SKL-30
- Read: docs/specs/agents/skills.md section 4.6; docs/specs/quality/testing.md section 4 "The assessment"; docs/specs/interfaces/data-model.md table 11 rows `mindhead.role` and `mindhead.assessment`
- Files: create `src/controller/skills/assessment-container.ts`; change `src/controller/data-model/object-labels.ts`; change `src/controller/containers/host-engine.ts`; change `src/testing/recording-engine.ts`; create `src/controller/skills/assessment-container.test.ts`
- Gives:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string, options?: { limitMs?: number; signal?: AbortSignal }): ProgramReply } // also facts, inspect, readHostFile, openStream of M2-S5-T06b`
  - `runAssessmentContainer` in `src/controller/skills/assessment-container.ts`: `runAssessmentContainer(engine: HostEngine, audit: Audit, ids: IdSource, input: AssessmentRun, signal: AbortSignal): Promise<Outcome<{ answer: string }, "audit_failed" | "no_single_answer" | "harness_failed" | "start_failed">>`
  - `AssessmentRun` in `src/controller/skills/assessment-container.ts`: `type AssessmentRun = { id: string; image: string; gateImage: string; definition: HarnessDefinition; model: string; credential: { name: string; value: Secret }; question: string }`
  - `assessmentLabels` in `src/controller/data-model/object-labels.ts`: `assessmentLabels(id: string, role: "room" | "egress"): Record<string, string>`
  - `removeAssessment` in `src/controller/skills/assessment-container.ts`: `removeAssessment(engine: HostEngine, id: string): Promise<Outcome<true, "still_there">>`
- Uses:
  - `createGate` in `src/controller/network-access/gate-container.ts`: `createGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S3-T03)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `proxyVariables` in `src/controller/network-access/workspace-access.ts`: `proxyVariables(gateAddress: string | undefined): Record<string, string>` (M2-S3-T10)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>` (M2-S3-T01b)
  - `ensureOutNetwork` in `src/controller/network-access/gate-container.ts`: `ensureOutNetwork(engine: HostEngine, ids: IdSource): Promise<Outcome<true, NetworkReason>>` (M2-S3-T03)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)

**Goal.** A harness answers one question in a container of its own that has nothing of a project and leads only to the provider.

**Steps**
1. In `object-labels.ts`, export `assessmentLabels`: `mindhead.managed=1`, `mindhead.role=<role>` and `mindhead.assessment=<id>`. The gate has the role `egress`, and the container and the network have `room`. An assessment has no workspace label and no project label.
2. In `assessment-container.ts`, export `runAssessmentContainer`. A definition without `answer` gives `no_single_answer` before the first engine command.
3. Make the network `mindhead-assess-<id>` with `createNetwork` and `internal: true`. Call `ensureOutNetwork`. Make the gate `mindhead-assess-<id>-gate` with `createGate`, `gateImage`, the offset 2 and the rules `{ mode: "allowlist", allow: <answer.hosts of the definition> }`. Add no name of the global list, of a package registry or of a login (SKL-29).
4. Make the main container `mindhead-assess-<id>` with `createContainer`, the role `room`, `tmpfs` mounts at `/home/agent` and `/workspace`, and the variables of `proxyVariables` and of `answer.env`. It has no volume, no directory of the host and no nested engine. Its command is `sleep infinity`.
5. Start it and do the audit of the container and of the gate. A result other than `success` gives `audit_failed`. Up to here no command had the credential or the question (SKL-30).
6. Then call `HostEngine.run(["exec", "-i", <container>, "sh", "-c", SCRIPT, "sh", <name of the credential>, <bin>, ...args], stdin, { limitMs: 300000, signal })` with `SCRIPT = 'IFS= read -r v; export "$1=$v"; shift; exec "$@"'`. The first line of `stdin` is the credential and the rest is the question. Neither of the two is in an argument or a file.
7. In `host-engine.ts`, give `run` the two options: without `limitMs`, the limit stays 120000 ms, and the abort of `signal` ends the command. `recording-engine.ts` accepts them. Give `answer` with the first 65537 characters of standard output for the exit code 0, and `harness_failed` for each other one.
8. Export `removeAssessment`: it removes the container, the gate and the network with `HostEngine.change` and the arguments `rm -f` and `network rm`, and reads them again with `HostEngine.inspect`. `runAssessmentContainer` calls it at each end, also after an abort of `signal`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-30: a failed audit gives no credential` | `src/controller/skills/assessment-container.test.ts` | With `makeRecordingEngine` and an audit that gives `audit_failed`: no recorded command starts with `exec`, no recorded `stdin` has the credential, the three objects are removed, and the result is `audit_failed`. |
| `SKL-28: the container has only the permitted items` | same | The recorded `create` command of the main container has two `--tmpfs` options, no `--volume` and no `--mount type=bind`. No recorded argument contains the credential or the question. |
| `SKL-29: the gate has only the hosts of the answer` | same | The rules in the recorded `create` command of the gate are equal to `{"mode":"allowlist","allow":["provider.test"]}`. |

**Acceptance**

```sh
bun test src/controller/skills/assessment-container.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The question has no path in the file system of the container.
- [ ] The credential is not in the engine report of the container.

**Out of scope.** The end-to-end test (M5-S9-T03b). The time limit and the result (M5-S9-T04). The cleanup after a restart (M5-S9-T05).

### M5-S9-T03b Show the limits of the container on a real engine

- Size: medium
- Depends on: M5-S9-T03
- Implements: TST-18
- Secondary: SKL-28, SKL-29, DAT-20
- Read: docs/specs/quality/testing.md section 4 "The assessment"; docs/specs/interfaces/data-model.md table 11 rows `mindhead.role`, `mindhead.assessment` and `mindhead.room`; docs/build/conventions.md section 6.4
- Files: change `src/testing/test-destination.ts`; create `tests/e2e/skill-assessment.test.ts`
- Gives:
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget, options?: { aliases?: string[]; answerFile?: string }): Promise<TestDestination>`
- Uses:
  - `runAssessmentContainer` in `src/controller/skills/assessment-container.ts`: `runAssessmentContainer(engine: HostEngine, audit: Audit, ids: IdSource, input: AssessmentRun, signal: AbortSignal): Promise<Outcome<{ answer: string }, "audit_failed" | "no_single_answer" | "harness_failed" | "start_failed">>` (M5-S9-T03)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `Controller.rooms` in `src/controller/components/start-controller.ts`: `controller.rooms: Rooms` (M3-S7-T04b)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** A process inside a real assessment container finds nothing of a project and reaches only the provider.

**Steps**
1. In `test-destination.ts`, give `startTestDestination` a second parameter `options?: { aliases?: string[]; answerFile?: string }`. `aliases` adds names to `listed.test` and `unlisted.test`, and with `answerFile` its HTTP server answers `POST /answer` with the bytes of this file.
2. In the test, call `targetController(target)` and make a project with a secret and one workspace. Start the destination with the alias `provider.test`, and call `attach` with the name of the gate container.
3. Call `runAssessmentContainer` with a definition whose `bin` is `sh` and whose `args` print `find / -xdev -type f -newer /proc/1`, `env`, `cat /proc/mounts` and the results of `curl` through the proxy for `provider.test`, `unlisted.test` and the address of the engine host.
4. Read the labels of the container, the gate and the network with `inspectObject` before the end of the run. Open one room with `controller.rooms.open` (the host `local`, the harness and the provider `scripted`, the purpose `sign-in`, the command `["sleep", "60"]`) and read its labels in the same way.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-28 TST-18: the container has only the permitted items` | `tests/e2e/skill-assessment.test.ts` | The output has the one credential, and it has no name of the secret of the project, no path of a skill directory, no file of the project and no mount of the types `overlay` or `ext4` at `/workspace` or `/home/agent`. |
| `SKL-29 TST-18: the container reaches only the provider` | same | The `curl` for `provider.test` gives the status 200. The one for `unlisted.test` gives 403 from the gate, and the one for the address of the engine host fails. |
| `DAT-20: a room and an assessment have their labels` | same | The three objects of the assessment have `mindhead.managed=1`, `mindhead.assessment=<id>` and no `mindhead.workspace`. The role of the gate is `egress`, and that of the two others is `room`. The room container and its network have `mindhead.managed=1`, `mindhead.role=room` and `mindhead.room=<id>`. |

**Acceptance**

```sh
bun test tests/e2e/skill-assessment.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test changes no setting of the containers besides the definition.

### M5-S9-T04 Assess one skill from request to result

- Size: medium
- Depends on: M5-S9-T02, M5-S9-T03, M5-S9-T03b
- Implements: SKL-33
- Secondary: SKL-31, SKL-32
- Read: docs/specs/agents/skills.md sections 4.6 and 4.7; docs/specs/interfaces/data-model.md table 5 row "Assessment"
- Files: create `src/controller/skills/assessments.ts`; change `src/shared/records/skills.ts`; change `src/controller/skills/approvals.ts`; change `src/testing/skills/assessment-record.ts`; create `src/controller/skills/assessments.test.ts`
- Gives:
  - `Assessments` in `src/controller/skills/assessments.ts`: `class Assessments { constructor(deps: AssessmentDeps); request(input: AssessmentRequest): Promise<Outcome<AssessmentRecord, "no_skill">>; run(revision: string): Promise<void> }`
  - `AssessmentRequest` in `src/shared/records/skills.ts`: `type AssessmentRequest = { revision: string; repository: string; commit: string; path: string; projectId?: string; harness?: string; model?: string; again?: boolean; by: "person" | "orchestrator" }`
  - `AssessmentDeps` in `src/controller/skills/assessments.ts`: `type AssessmentDeps = { store: Store; clock: Clock; ids: IdSource; context(): AgentCommandContext; container: AssessmentContainer; files(input: AssessmentRequest): Promise<Outcome<SkillFileBytes[], string>>; assessor(input: AssessmentRequest): Outcome<{ harness: string; model: string }, string> }`
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; state: "waiting" | "open" | "ended"; run?: string; harness?: string; model?: string; at: number; result?: string; cause?: string; causeText?: string; notText?: string[]; findings?: SkillFinding[]; requests: AssessmentRequest[]; earlier?: AssessmentRecord }`
  - `AssessmentInput` in `src/controller/skills/assessments.ts`: `type AssessmentInput = { id: string; harness: string; model: string; question: string }`
  - `AssessmentContainer` in `src/controller/skills/assessments.ts`: `type AssessmentContainer = (input: AssessmentInput, signal: AbortSignal) => Promise<Outcome<{ answer: string }, string>>`
- Uses:
  - `assessmentKind` in `src/shared/records/skills.ts`: `const assessmentKind: RecordKind<AssessmentRecord>` (M0-S3-T07b)
  - `keptSkillKind` in `src/shared/records/skills.ts`: `const keptSkillKind: RecordKind<{ revision: string; files: { path: string; content: string; executable: boolean }[]; requests?: SkillRequestRecord[] }> // key: [revision]` (M5-S8-T10)
  - `makeQuestion` in `src/controller/skills/assessment-question.ts`: `makeQuestion(skill: { repository: string; name: string; files: SkillFileBytes[] }, mark: string): Outcome<{ question: string; notText: string[] }, "too_large" | "mark_in_skill">` (M5-S9-T02)
  - `readAssessmentAnswer` in `src/controller/skills/assessment-answer.ts`: `readAssessmentAnswer(answer: string, files: SkillFileBytes[], notText: string[]): AssessmentResult` (M5-S9-T02)
  - `requestApproval` in `src/controller/skills/approvals.ts`: `requestApproval(store: Store, request: { projectId: string; revision: string; repository: string; commit: string; path: string; files: SkillFileBytes[]; at: number }): Promise<Outcome<{ entry: string }, "needs_assessment">>` (M5-S8-T10)
  - `canApprove` in `src/controller/skills/approvals.ts`: `canApprove(assessment: Found<AssessmentRecord>): Outcome<true, "not_assessed" | "no_model_read">` (M5-S8-T10)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog; person: PersonNotices; limits: UsageLimits }` (M5-S6-T07c)
  - `SkillFileBytes` in `src/shared/skill-files.ts`: `type SkillFileBytes = { path: string; bytes: Uint8Array; executable: boolean }` (M5-S8-T01)
  - `SkillFinding` in `src/shared/skill-finding.ts`: `type SkillFinding = { type: OutsideText; file: OutsideText; line: number; quote?: OutsideText; reason: OutsideText }` (M5-S9-T02)
  - `skillPermission` in `src/controller/skills/approvals.ts`: `skillPermission(store: Store, projectId: string, revision: string): Outcome<true, "setting_off" | "refused" | "needs_approval" | "needs_assessment">` (M5-S8-T10)
  - `putAssessmentRecord` in `src/testing/skills/assessment-record.ts`: `putAssessmentRecord(store: Store, revision: string, result: "nothing found" | "found" | "unclear", options?: { cause?: string; notText?: string[]; findings?: unknown[]; at?: number }): Promise<void>` (M5-S8-T10)

**Goal.** Each public skill gets one assessment for each content revision, and the person gets the request for an approval only with its result.

**Steps**
1. In the records file `skills.ts`, let `assessmentKind` have the fields of `AssessmentRecord` with the key `[revision]` (addition to the specification: all fields that table 5 does not name). `run` is the identifier of its engine objects, `earlier` the last ended record until a repeat ends. `putAssessmentRecord` now writes also `state: "ended"` and `requests: []`.
2. In `assessments.ts`, export `Assessments`. If `keptSkillKind` has no record of the revision, `request` calls `files` and writes this record, with the Base64 text of `bytes` as `content`. A result of `files` that is not a `success` gives `failure("no_skill", "The skill <path> of <repository> is not readable.")`.
3. Then, in one `transact`: a record with `waiting` or `open`, or an ended one without `again: true`, stays and gets the request in `requests`, if no item has its `projectId`. For an ended one, do step 8 for this project. Else write a record with `waiting`, `at` = now, the old `requests`, this one, and the ended record as `earlier`. Give the record. Then start `run(revision)` without a wait.
4. `run` reads the files of `keptSkillKind` and calls `assessor` with the newest request. Its result other than `success` is the end of step 6 with its reason. Then call `makeQuestion` with the last part of `path` as the name (for an empty path, of `repository`) and the mark `ids.randomId(32)`. After `mark_in_skill`, call it again with a new mark. `too_large` ends without a container (SKL-31).
5. Store the harness, the model, `run` = `ids.randomId(10)` and the state `open`. Then call `container` with these values and the question. A timer of `clock.after(ASSESSMENT_LIMIT_MS, ...)` with `ASSESSMENT_LIMIT_MS = 300000 // SKL-33` aborts its signal. After the abort, the cause is `timeout`, whatever `container` gives later: do not wait for it.
6. A `success` goes to `readAssessmentAnswer` with the files and `notText`. Each other end gives the result `unclear` with its reason as `cause`. In one write, store the state `ended`, the result, `cause`, `causeText`, `notText`, `findings` and `at` = now, without `earlier`.
7. `causeText` for the causes: `too_large`: `The skill has more than 200000 bytes of text.`; `timeout`: `The model gave no answer in 5 minutes.`; `bad_form`: `The answer has a different form.`; `not_text`: `No model read these files: <the names with a comma>.`; `audit_failed`: `The audit of the container failed.`; for each other cause, the message of the result.
8. For each `projectId` of `requests` for which `skillPermission` gives `needs_approval`, call `requestApproval` with the kept files. Then call `onSupervisionEvent(context(), projectId)` for each `projectId`. In `approvals.ts`, `canApprove` gives `not_assessed` for a `waiting` or `open` record without `earlier`. With `earlier`, it uses the rule of table 4 for the record in `earlier`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-31: a large skill starts no container` | `src/controller/skills/assessments.test.ts` | The file makes `deps` with a store of `openStore` in a temporary directory, a `TestClock` at 0, a `SequenceIdSource`, `files` with the files of the test, `assessor` with `success({ harness: "scripted", model: "m" })`, `context` of `startAgentBench`, and a `container` that the test sets. A skill whose `SKILL.md` has 200001 bytes gives, after `run` ended, the result `unclear` with the cause `too_large`, and `container` has no call. |
| `SKL-32: a file that is not text gives unclear but can be approved` | same | The answer `{"result":"nothing found","findings":[]}` for `SKILL.md` and `a.png` with the bytes `0x89 0x00` gives `unclear`, the cause `not_text`, `notText: ["a.png"]` and the `causeText` `No model read these files: a.png.`. `canApprove` gives `success`. |
| `SKL-33: no answer ends after 5 minutes` | same | `container` never answers and keeps its signal. When the record is `open`, `clock.advance(299999)` leaves `signal.aborted` `false`. `clock.advance(1)` makes it `true`, and the record then has `ended`, `unclear` and the cause `timeout`. |
| `SKL-33: a repeat keeps the earlier result until its end` | same | After the record of the test before, `request` with `again: true` gives a record with the state `waiting` and `earlier.result` `unclear`, and `canApprove` for it gives `no_model_read`. After the answer `{"result":"nothing found","findings":[]}`, the result is `nothing found` and `earlier` is absent. |

**Acceptance**

```sh
bun test src/controller/skills/assessments.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `putAssessmentRecord` is in no file outside tests and demonstrations.
- [ ] A result belongs to a content revision, never to a name or a commit.

**Out of scope.** The connection to the controller and the credential (M5-S9-T04b). The first request of an assessment (M5-S9-T04c). The sequence of more than three (M5-S9-T06). The selection of the model (M5-S9-T07); until then `assessor` gives the harness and the model of the request, or `failure("no_selection", "No model is selected for assessments.")`.

### M5-S9-T04b Connect the assessments to the controller

- Size: medium
- Depends on: M5-S9-T03, M5-S9-T04
- Implements: none
- Secondary: SKL-30, SKL-33
- Read: docs/specs/agents/skills.md section 4.6
- Files: create `src/controller/skills/assessment-credential.ts`; change `src/controller/components/start-controller.ts`; change `src/testing/agent-bench.ts`; create `src/controller/skills/assessment-credential.test.ts`
- Gives:
  - `assessmentCredential` in `src/controller/skills/assessment-credential.ts`: `assessmentCredential(controller: Controller, provider: string): Promise<Outcome<{ name: string; value: Secret }, "no_credential" | "not_readable">>`
  - `Controller.assessments` in `src/controller/components/start-controller.ts`: `controller.assessments: Assessments`
  - `assessContainer` in `src/testing/agent-bench.ts`: `assessContainer: { calls: AssessmentInput[]; answer?: Outcome<{ answer: string }, string> } // a member of AgentBench; without an answer, the container waits until its signal ends`
- Uses:
  - `Assessments` in `src/controller/skills/assessments.ts`: `class Assessments { constructor(deps: AssessmentDeps); request(input: AssessmentRequest): Promise<Outcome<AssessmentRecord, "no_skill">>; run(revision: string): Promise<void> }` (M5-S9-T04)
  - `AssessmentDeps` in `src/controller/skills/assessments.ts`: `type AssessmentDeps = { store: Store; clock: Clock; ids: IdSource; context(): AgentCommandContext; container: AssessmentContainer; files(input: AssessmentRequest): Promise<Outcome<SkillFileBytes[], string>>; assessor(input: AssessmentRequest): Outcome<{ harness: string; model: string }, string> }` (M5-S9-T04)
  - `runAssessmentContainer` in `src/controller/skills/assessment-container.ts`: `runAssessmentContainer(engine: HostEngine, audit: Audit, ids: IdSource, input: AssessmentRun, signal: AbortSignal): Promise<Outcome<{ answer: string }, "audit_failed" | "no_single_answer" | "harness_failed" | "start_failed">>` (M5-S9-T03)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `keyNameOf` in `src/controller/logins/login-view.ts`: `keyNameOf(harnesses: KnownHarness[], provider: string): Found<string>` (M3-S7-T03)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `Rooms` in `src/controller/logins/room.ts`: `interface Rooms { open(input: RoomInput): Promise<Outcome<Room, RoomRefusal>>; get(id: string): Found<Room>; link(id: string): Found<WorkspaceLink>; exec(id: string, argv: string[], stdin?: Uint8Array): Promise<Outcome<CommandOutput>>; close(id: string): Promise<Outcome<true>> }` (M3-S7-T04b)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `AgentBench` in `src/testing/agent-bench.ts`: `type AgentBench = { controller: Controller; ctx: AgentCommandContext; clock: TestClock; id(name: string): string; close(): Promise<void> }` (M5-S1-T01)
  - `AssessmentInput` in `src/controller/skills/assessments.ts`: `type AssessmentInput = { id: string; harness: string; model: string; question: string }` (M5-S9-T04)
  - `readPinned` in `src/controller/skills/repositories.ts`: `readPinned(deps: RepositoryDeps, address: string): Promise<Outcome<{ commit: string; skills: PublicSkillEntry[] }, "absent" | "not_readable">>` (M5-S8-T07)
  - `AssessmentRun` in `src/controller/skills/assessment-container.ts`: `type AssessmentRun = { id: string; image: string; gateImage: string; definition: HarnessDefinition; model: string; credential: { name: string; value: Secret }; question: string }` (M5-S9-T03)

**Goal.** The controller has one object for the assessments, and a test replaces only its container.

**Steps**
1. In `assessment-credential.ts`, export `assessmentCredential`. It takes the key `controller.credentials.keys.get(<name>)` with the name of `keyNameOf` for the provider. If the key is absent, it takes the first login of `controller.credentials.logins()` with this provider: the `accessToken` of the awaited `controller.credentials.values(<login id>)`.
2. The name for a login is the field `variable` of `accounts[<provider>]` of the harness definition. Without a key, a login or a name, give `failure("no_credential", "There is no login and no key for the provider.")`.
3. In `start-controller.ts`, make `controller.assessments`. `context` gives `agentCommandContext(controller)`. `files` gives the files of the skill with this `path` and `revision` in the list of `readPinned`, and `failure("absent", "The skill is not in the pinned commit.")` without one. `assessor` has the form of "Out of scope" of M5-S9-T04.
4. `container` calls `assessmentCredential` for the part of the model before the first `/`; its failure goes back unchanged. Then it calls `runAssessmentContainer` with the definition of the harness, the credential, and the images that `open` in `src/controller/logins/room.ts` uses, on the host `local`, or on the first online host if `local` has no engine.
5. In `agent-bench.ts`, add the member `assessContainer`. The bench replaces `controller.assessments` by a new `Assessments` whose `container` adds its input to `calls` and gives `answer`. Without an answer, it waits until the abort of its signal, and a later value of `answer` ends the wait.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-30: the key of the provider comes before a login` | `src/controller/skills/assessment-credential.test.ts` | On `startAgentBench`, with a login and a key for one provider, the result has the name of `keyNameOf` and the key. With only the login, it has the value `access`. With none of the two, it is `no_credential`. |
| `SKL-33: the bench holds and answers a container` | same | `controller.assessments.request` for a skill gives one item in `assessContainer.calls`, and the record is `open`. After `assessContainer.answer` has a success, the record is `ended`. |

**Acceptance**

```sh
bun test src/controller/skills/assessment-credential.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No value of a credential is in a record, a log line or an argument of the engine.

**Out of scope.** The first request of an assessment (M5-S9-T04c).

### M5-S9-T04c Assess a skill before each first use

- Size: medium
- Depends on: M5-S9-T04b
- Implements: SKL-27
- Read: docs/specs/agents/skills.md sections 4.6 and 4.7; docs/specs/interfaces/server-interface.md table 26 row `skill.public.decide`
- Files: change `src/controller/skills/task-skills.ts`; change `src/controller/skills/given-skills.ts`; change `src/controller/skills/calls.ts`; change `src/controller/skills/task-skills.test.ts`; change `src/controller/skills/given-skills.test.ts`; change `src/controller/skills/calls.test.ts`
- Gives: none
- Uses:
  - `planTaskSkills` in `src/controller/skills/task-skills.ts`: `planTaskSkills(ctx: AgentCommandContext, projectId: string, picks: string[]): Promise<Outcome<PlannedSkill[], "no_skill" | "refused" | "setting_off">>` (M5-S8-T11)
  - `skillsReady` in `src/controller/skills/task-skills.ts`: `skillsReady(ctx: AgentCommandContext, projectId: string, taskId: string): Outcome<true, "needs_approval" | "needs_assessment" | "setting_off" | "refused" | "same_name" | "other_directory">` (M5-S8-T11)
  - `giveSkill` in `src/controller/skills/given-skills.ts`: `giveSkill(ctx: AgentCommandContext, workspaceId: string, skill: SkillPick, actor: ActionCaller): Promise<Outcome<{ when: string }, "not_a_person" | "no_skill" | "no_approval" | "changed_by_agent" | "other_directory" | "no_skill_directory">>` (M5-S8-T05)
  - `skill.public.decide` in `src/shared/api/library.ts`: `skill.public.decide({ projectId: string; rev: string; approve?: boolean; reason?: string }): { decision?: SkillDecision; workspaces: string[] }` (M4-S1-T09b)
  - `canApprove` in `src/controller/skills/approvals.ts`: `canApprove(assessment: Found<AssessmentRecord>): Outcome<true, "not_assessed" | "no_model_read">` (M5-S8-T10)
  - `skill.public.get` in `src/shared/api/library.ts`: `skill.public.get({ rev: string }): { files: Record<string, string>; exec: string[]; runs: object }` (M4-S1-T09b)
  - `requestApproval` in `src/controller/skills/approvals.ts`: `requestApproval(store: Store, request: { projectId: string; revision: string; repository: string; commit: string; path: string; files: SkillFileBytes[]; at: number }): Promise<Outcome<{ entry: string }, "needs_assessment">>` (M5-S8-T10)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `assessContainer` in `src/testing/agent-bench.ts`: `assessContainer: { calls: AssessmentInput[]; answer?: Outcome<{ answer: string }, string> } // a member of AgentBench; without an answer, the container waits until its signal ends` (M5-S9-T04b)
  - `Controller.assessments` in `src/controller/components/start-controller.ts`: `controller.assessments: Assessments` (M5-S9-T04b)

**Goal.** Each public skill gets its assessment before the person gets a request for an approval.

**Steps**
1. In `planTaskSkills`, call `ctx.controller.assessments.request` for each public skill with `needs_assessment`, with the project and `by: "orchestrator"`. The plan passes, and `skillsReady` holds the task with `needs_assessment` (SKL-27).
2. In `giveSkill`, do the same in the case `needs_assessment`, with `by: "person"`. The answer is `failure("no_approval", "The skill needs an assessment first. It started now.")`.
3. In `calls.ts`, let `skill.public.decide` without `approve` call `controller.assessments.request` with `again: true` if `canApprove` gives `no_model_read` or `not_assessed`. A person thus repeats an assessment that was `unclear`.
4. In `skill.public.get`, add the `state` of the record to `assessment`, so that a client shows an open one.
5. Remove the direct call of `requestApproval` from `planTaskSkills`: `requestApproval` now comes from the end of an assessment, or immediately if a result exists.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-27: the request comes only with a result` | `src/controller/skills/task-skills.test.ts` | On `startAgentBench({ realSkills: true })`, plan a task with a public skill, without an answer of `assessContainer`. `inboxEntries(readInboxFacts(controller))` has no entry `public-skill`, and the task is `planned`. After the answer `nothing found`, it has one entry. |
| `SKL-27: a skill for one agent needs an assessment also` | `src/controller/skills/given-skills.test.ts` | `giveSkill` with a public skill of a project gives `no_approval`, and `assessContainer.calls` has one item. The second `giveSkill` adds none. |
| `SKL-27: a person repeats an unclear assessment` | `src/controller/skills/calls.test.ts` | After `unclear` with `timeout`, `skill.public.decide` without `approve` gives one more item of `assessContainer.calls`. |

**Acceptance**

```sh
bun test src/controller/skills/task-skills.test.ts src/controller/skills/given-skills.test.ts src/controller/skills/calls.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `requestApproval` has no caller that did not read an assessment result.

### M5-S9-T05 Clean up only what this controller owns

- Size: medium
- Depends on: M5-S9-T03b, M5-S9-T04, M5-S9-T04b, M5-S9-T04c
- Implements: CMP-39, TST-19
- Read: docs/specs/controller/components.md the last paragraph of section 4; docs/specs/interfaces/data-model.md section "Engine labels"
- Files: create `src/controller/skills/temporary-cleanup.ts`; change `src/controller/logins/room.ts`; change `src/controller/skills/assessments.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/skills/temporary-cleanup.test.ts`; change `tests/e2e/skill-assessment.test.ts`
- Gives:
  - `ownedTemporary` in `src/controller/skills/temporary-cleanup.ts`: `ownedTemporary(objects: TemporaryObject[], known: { rooms: string[]; assessments: string[] }): { remove: TemporaryObject[]; leave: TemporaryObject[] }`
  - `TemporaryObject` in `src/controller/skills/temporary-cleanup.ts`: `type TemporaryObject = { kind: "container" | "network"; name: string; labels: Record<string, string> }`
  - `cleanTemporary` in `src/controller/skills/temporary-cleanup.ts`: `cleanTemporary(controller: Controller, engine: HostEngine): Promise<Outcome<{ removed: string[]; left: string[] }, "still_there">>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string, options?: { limitMs?: number; signal?: AbortSignal }): ProgramReply } // also facts, inspect, readHostFile, openStream of M2-S5-T06b` (M5-S9-T03)
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }` (M5-S6-T09b)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `Rooms` in `src/controller/logins/room.ts`: `interface Rooms { open(input: RoomInput): Promise<Outcome<Room, RoomRefusal>>; get(id: string): Found<Room>; link(id: string): Found<WorkspaceLink>; exec(id: string, argv: string[], stdin?: Uint8Array): Promise<Outcome<CommandOutput>>; close(id: string): Promise<Outcome<true>> }` (M3-S7-T04b)
  - `settingKind` in `src/shared/records/texts.ts`: `const settingKind: RecordKind<{ name: string; value: unknown }>` (M0-S3-T07c)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; state: "waiting" | "open" | "ended"; run?: string; harness?: string; model?: string; at: number; result?: string; cause?: string; causeText?: string; notText?: string[]; findings?: SkillFinding[]; requests: AssessmentRequest[]; earlier?: AssessmentRecord }` (M5-S9-T04)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `assessmentKind` in `src/shared/records/skills.ts`: `const assessmentKind: RecordKind<AssessmentRecord>` (M0-S3-T07b)

**Goal.** After a restart no room and no assessment container of this controller stays, and those of other controllers stay.

**Steps**
1. In `temporary-cleanup.ts`, export the pure function `ownedTemporary`. An object is owned only if its label `mindhead.assessment` or `mindhead.room` has an identifier that the store of this controller has.
2. An object without such a label, or with an identifier that the store does not have, goes to `leave`. The label `mindhead.managed` alone is not sufficient (CMP-39).
3. Export `cleanTemporary`. Read the containers and the networks of the host with `HostEngine.read`, with the filter `label=mindhead.room` and then `label=mindhead.assessment`. If one list is not `success`, remove nothing and give `unknown`.
4. Remove first the containers, then the networks, with `HostEngine.change`, and read the lists again. Only after an object is absent, delete its identifier from the store.
5. In `start-controller.ts`, call it one time for each host that becomes `online`, before the first assessment and the first room on this host.
6. In `assessments.ts`, add `endInterrupted()`, which the start calls after the cleanup: a record with the state `open` gets the result `unclear` with the cause `controller_stopped`. If a task waits for its revision, `request` starts it again.
7. In `room.ts`, let `open` write the identifier of a room to the record `rooms` of `settingKind` before its first object exists, and let `close` delete it. The identifiers of the assessments are the values `run` of the records of `assessmentKind`. Replace the rule of `removeOld` by `ownedTemporary`, so that one rule exists.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-39: objects without ownership data stay` | `src/controller/skills/temporary-cleanup.test.ts` | An object with a known identifier, one with an unknown identifier and one with `mindhead.managed` only give `remove` with 1 and `leave` with 2 items. A list that is `unknown` gives no `rm` in `calls` of `makeRecordingEngine`. |
| `CMP-39: two controllers on one engine` | `tests/e2e/skill-assessment.test.ts` | The controller of `targetController(target)` and a second one of `startController` with a different `MINDHEAD_HOME` each have one room and one assessment container. `cleanTemporary` of the second one removes its two, and leaves the two of the first one and a container with only `mindhead.role=room`. |
| `TST-19: nothing stays after each end` | same | Three runs: an answer, the time limit with a `JumpClock` as `clock` of `targetController`, and `SIGKILL` of a process of `startServe` with a new start. After each one, `podman ps -a` and `podman network ls` with the filter `label=mindhead.assessment` give an empty list. |

**Acceptance**

```sh
bun test src/controller/skills/temporary-cleanup.test.ts
bun test tests/e2e/skill-assessment.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The code has one function that decides about the ownership of a temporary object.

**Common mistakes.** The controller identifier is not in a label of an assessment container. Do not add one: the store knows the identifiers.

### M5-S9-T06 Do three assessments at the same time

- Size: medium
- Depends on: M5-S9-T04, M5-S9-T04b, M5-S9-T04c
- Implements: SKL-57
- Read: nothing more
- Files: create `src/controller/skills/assessment-queue.ts`; change `src/controller/skills/assessments.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/skills/assessment-queue.test.ts`
- Gives:
  - `AssessmentQueue` in `src/controller/skills/assessment-queue.ts`: `class AssessmentQueue { constructor(deps: { store: Store; run(revision: string): Promise<void> }); add(revision: string): void; start(): void; stop(): void; before(revision: string): number }`
- Uses:
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; state: "waiting" | "open" | "ended"; run?: string; harness?: string; model?: string; at: number; result?: string; cause?: string; causeText?: string; notText?: string[]; findings?: SkillFinding[]; requests: AssessmentRequest[]; earlier?: AssessmentRecord }` (M5-S9-T04)
  - `Controller.assessments` in `src/controller/components/start-controller.ts`: `controller.assessments: Assessments` (M5-S9-T04b)

**Goal.** More than three assessments wait in sequence, also after a restart.

**Steps**
1. In `assessment-queue.ts`, export `AssessmentQueue`. It runs a maximum of `ASSESSMENTS_AT_ONCE = 3 // SKL-57` for the complete controller.
2. The others wait in the sequence of `at` of their records with the state `waiting`, and then of their revisions. The store is the only list, thus a restart keeps the sequence.
3. A rejected promise of `run` stores the result `unclear` with the cause `internal_error`, and the next one starts.
4. `before` gives the number of the assessments that wait before this one.
5. In `assessments.ts`, make the queue in the constructor of `Assessments`, and let `request` call `add` in the place of `run`. Add `start()`, `stop()` and `before(revision)`, which call those of the queue. In `start-controller.ts`, call `controller.assessments.start()` after `endInterrupted()`, and `stop()` at the end of the controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-57: three run and the others follow` | `src/controller/skills/assessment-queue.test.ts` | Five records give 3 open calls of `run`, and `before` gives 0 and 1 for the last two. Each end gives one more call, in the sequence of the requests. |
| `SKL-57: a failure and a restart keep the sequence` | same | One `run` rejects: its record has `unclear`, and the fourth one starts. A new `AssessmentQueue` on the same store runs the remaining ones in the same sequence. |

**Acceptance**

```sh
bun test src/controller/skills/assessment-queue.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `assessments.ts` starts no container without the queue.

### M5-S9-T07 Select the model for an assessment

- Size: medium
- Depends on: M5-S9-T04, M5-S9-T04b, M5-S9-T04c
- Implements: SKL-58, SKL-59, SKL-60, SKL-61
- Read: docs/specs/agents/skills.md section 4.6; docs/specs/interfaces/command-line.md section "The catalog", options `--assessor` and `--assessor-model`
- Files: create `src/controller/skills/assessment-model.ts`; change `src/controller/skills/assessments.ts`; change `src/controller/supervision/orchestrator.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/skills/assessment-model.test.ts`
- Gives:
  - `selectAssessor` in `src/controller/skills/assessment-model.ts`: `selectAssessor(input: AssessorInput): Outcome<{ harness: string; model: string }, "not_permitted" | "no_price" | "no_single_answer">`
  - `AssessorInput` in `src/controller/skills/assessment-model.ts`: `type AssessorInput = { person?: { harness: string; model?: string }; request?: { harness?: string; model?: string }; permitted: { harness: string; model: ModelView; singleAnswer: boolean }[] }`
- Uses:
  - `Assessments` in `src/controller/skills/assessments.ts`: `class Assessments { constructor(deps: AssessmentDeps); request(input: AssessmentRequest): Promise<Outcome<AssessmentRecord, "no_skill">>; run(revision: string): Promise<void> }` (M5-S9-T04)
  - `listModels` in `src/controller/harnesses/model-catalog.ts`: `listModels(input: { catalog: Found<CatalogCopy>; definitions: { provider: string; models: string[]; at: number }[]; notes: ReleaseNote[] }): ModelView[]` (M5-S7-T04)
  - `assessmentKind` in `src/shared/records/skills.ts`: `const assessmentKind: RecordKind<AssessmentRecord>` (M0-S3-T07b)
  - `orchestrator.update` in `src/shared/api/tasks.ts`: `orchestrator.update({ projectId: string; crew: Crew }): Crew` (M4-S1-T09)
  - `Crew` in `src/controller/supervision/crew.ts`: `type Crew = { harness: string; model?: string; harnesses: string[]; allowedModels?: Record<string, string[]>; hosts: string[]; atOnce: number; assessor?: { harness: string; model?: string }; paused?: "person" | "limit" }` (M5-S2-T04)
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; state: "waiting" | "open" | "ended"; run?: string; harness?: string; model?: string; at: number; result?: string; cause?: string; causeText?: string; notText?: string[]; findings?: SkillFinding[]; requests: AssessmentRequest[]; earlier?: AssessmentRecord }` (M5-S9-T04)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `assessContainer` in `src/testing/agent-bench.ts`: `assessContainer: { calls: AssessmentInput[]; answer?: Outcome<{ answer: string }, string> } // a member of AgentBench; without an answer, the container waits until its signal ends` (M5-S9-T04b)

**Goal.** An assessment uses the model of the person, or the permitted model with the lowest known price, or it asks the person.

**Steps**
1. In `assessment-model.ts`, export the pure function `selectAssessor`. It first removes each harness with `singleAnswer: false`, which has no element `answer`. If `permitted` was not empty and is empty now, give `no_single_answer`.
2. A `request` with a harness or a model wins. If the project does not permit it, give `not_permitted` with the name of the model (SKL-60). Only `agent.assess` of an orchestrator has a `request`.
3. Without a `request`, take `person`: the field `assessor` of the `Crew` of the project (SKL-58). A selection without a model uses the cheapest model of its harness.
4. Without the two, take the model with the lowest `inputPrice.value`. Equal prices use the sequence of the names. The value `null` is not a price (SKL-59). If no model has a price, give `no_price`.
5. In `start-controller.ts`, use `selectAssessor` as `assessor` of `Assessments`, with the models of the crew of the first project of `requests` and with `listModels`.
6. In `assessments.ts`, `no_price` and `no_single_answer` leave the record in the state `waiting` with this text as `cause`, start no container, and free the place in the queue (SKL-61).
7. A change of the crew in `orchestrator.ts`, a new copy of the public catalog and a new login call `add` again for each record with one of the two causes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-58: the request to the provider names the selected model` | `src/controller/skills/assessment-model.test.ts` | With `person: { harness: "scripted", model: "one/demo-2" }`, the item of `assessContainer.calls` has the model `one/demo-2`. |
| `SKL-59: the lowest known price wins` | same | The prices 3, 1 and 2 and one `null` give the model with 1. Two models with 1 give the first one in the sequence of the letters. |
| `SKL-60: an orchestrator cannot use a model that is not permitted` | same | `request: { model: "two/demo-1" }` with only `one/demo-1` in `permitted` gives `not_permitted`, and `assessmentKind` has no record. |
| `SKL-61: without a price the assessment waits for a model` | same | All prices are `null`: `assessContainer.calls` is empty, and the record is `waiting` with the cause `no_price`. After `orchestrator.update` with an `assessor`, it has one item. |

**Acceptance**

```sh
bun test src/controller/skills/assessment-model.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path uses a built-in name of a model for an assessment.

**Out of scope.** The entry in the window (M5-S9-T07b).

### M5-S9-T07b Ask for the model in the window

- Size: medium
- Depends on: M5-S9-T07
- Implements: none
- Secondary: SKL-61
- Read: docs/specs/window/navigation.md section 4.3 table 2 group 1
- Files: change `src/controller/server-interface/state.ts`; change `src/controller/navigation/decision-entries.ts`; create `src/window/skills/assessor-choice.tsx`; change `src/window/skills/skill-request.tsx`; change `src/controller/navigation/decision-entries.test.ts`; change `src/window/skills/skill-request.test.tsx`
- Gives:
  - `AssessorChoice` in `src/window/skills/assessor-choice.tsx`: `AssessorChoice(props: { entry: InboxEntry }): ReactNode`
- Uses:
  - `modelLines` in `src/shared/model-facts.ts`: `modelLines(view: ModelView, now: number): string[]` (M5-S7-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `orchestrator.update` in `src/shared/api/tasks.ts`: `orchestrator.update({ projectId: string; crew: Crew }): Crew` (M4-S1-T09)
  - `SkillRequest` in `src/window/skills/skill-request.tsx`: `SkillRequest(props: { entry: InboxEntry }): ReactNode` (M5-S8-T14)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `decisionEntries` in `src/controller/navigation/decision-entries.ts`: `decisionEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; state: "waiting" | "open" | "ended"; run?: string; harness?: string; model?: string; at: number; result?: string; cause?: string; causeText?: string; notText?: string[]; findings?: SkillFinding[]; requests: AssessmentRequest[]; earlier?: AssessmentRecord }` (M5-S9-T04)

**Goal.** A missing assessment model gives one entry, and this entry lets a person select one.

**Steps**
1. In `state.ts`, let the reader `skillDecision` also give one object without `approved` for each project of `requests` of a `waiting` record with the cause `no_price` or `no_single_answer`. It has the `id` `<project>:<revision>`, the project, the revision, the repository, the path and `assessor`, which is this cause (addition to the specification).
2. In `decision-entries.ts`, give an entry of the kind `public-skill` the field `assessor` of its object, and then the field `command` with `mindhead orchestrate --assessor <harness> --assessor-model <model>`. The table of the kinds does not change.
3. In `assessor-choice.tsx`, export `AssessorChoice`. It shows `No permitted model has a known price. Select a model for assessments.`, or for `no_single_answer` `No permitted harness can answer a single question.`
4. Show a `<select>` with the name `Model for assessments`. It has the models of the project from the objects of the kind `model`, each with the line of `modelLines` for its price.
5. The button `Use this model` sends `orchestrator.update` with the project and its crew with `assessor: { harness, model }`, through `useAction`. `ActionResult` shows the result.
6. In `skill-request.tsx`, let `SkillRequest` show `AssessorChoice` in the place of its two buttons if the entry has the field `assessor`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-61: without a price the person gets the question` | `src/controller/navigation/decision-entries.test.ts` | On `startAgentBench({ realSkills: true })` with a `waiting` record with the cause `no_price` for `shop`, `inboxEntries(readInboxFacts(controller))` has one entry `public-skill` with `assessor: "no_price"`. After the state `ended` with the result `unclear`, it has none with this field. |
| `SKL-61: the entry sends the selection` | `src/window/skills/skill-request.test.tsx` | With `renderInPage`, an entry with `assessor: "no_price"` and two models: the page contains `price: not known`. The selection of `one/demo-2` and a click on `Use this model` give one request `orchestrator.update` with `assessor.model` equal to `one/demo-2`. |

**Acceptance**

```sh
bun test src/controller/navigation/decision-entries.test.ts src/window/skills/skill-request.test.tsx
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The component starts no assessment itself.

### M5-S9-T08 Show the result without a promise

- Size: medium
- Depends on: M5-S9-T04c
- Implements: SKL-37, SKL-39
- Read: docs/specs/agents/skills.md section 4.6 table 3
- Files: change `src/shared/assessment-text.ts`; change `src/cli/commands/skill.ts`; change `src/cli/commands/inbox.ts`; create `src/shared/assessment-text.test.ts`; change `src/cli/commands/skill.test.ts`
- Gives:
  - `assessmentLines` in `src/shared/assessment-text.ts`: `assessmentLines(assessment: AssessmentRecord | undefined, before?: number): string[]`
- Uses:
  - `visibleText` in `src/shared/visible-text.ts`: `visibleText(text: string): string` (M5-S8-T02b)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `skill.public.decide` in `src/shared/api/library.ts`: `skill.public.decide({ projectId: string; rev: string; approve?: boolean; reason?: string }): { decision?: SkillDecision; workspaces: string[] }` (M4-S1-T09b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; state: "waiting" | "open" | "ended"; run?: string; harness?: string; model?: string; at: number; result?: string; cause?: string; causeText?: string; notText?: string[]; findings?: SkillFinding[]; requests: AssessmentRequest[]; earlier?: AssessmentRecord }` (M5-S9-T04)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)

**Goal.** Each reader gets the result with its model, harness and date, and with the sentence that tells what it does not mean.

**Steps**
1. In `assessment-text.ts`, let the first line of `assessmentLines` be `Assessment: <result>, by <model> with <harness>, <date>`. Without a record, it is `Assessment: none`. For the states `waiting` and `open`, it is `Assessment: waits, <n> before it` and `Assessment: in progress, by <model> with <harness>`.
2. The second line is the text for the result: `The model read all files and named no harmful part. Models miss harmful parts.`, `The model named <n> parts. Look at them before you decide.` or `There is no usable answer: <causeText>`.
3. Each finding gives `<type>: <file> line <line>: <reason>`. Below it comes `Quote: <quote>`, or `The quote is not in the file.` for a finding without one.
4. In `src/cli/commands/skill.ts`, print these lines in `skill add <owner/repo/name>` and, for a skill with a `source`, in `skill show`. In `src/cli/commands/inbox.ts`, print them in `approve` and `refuse` above the text of the skill. Each line goes through `visibleText`, and each text of a finding through `inlineOutside` of `src/cli/quote.ts`.
5. In `skill add`, an answer without a result starts an assessment with `skill.public.decide` without `approve`, if the repository has a project. Print its state and `Run this command again after the assessment.`, and end with the exit code 3.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-37: no result contains the forbidden words` | `src/shared/assessment-text.test.ts` | The lines for the three results, joined and in lowercase letters, contain neither `safe` nor `harmless`. |
| `SKL-39: the result has the model, the harness and the date` | same | Each of the three results with `at: 0`, `one/demo-1` and `scripted` has the first line `Assessment: <result>, by one/demo-1 with scripted, 1970-01-01`. |
| `SKL-37 SKL-39: mindhead skill show prints the same lines` | `src/cli/commands/skill.test.ts` | On `startTestServer({ clock: "system" })`, `runCli(["skill", "show", "demo"], { home })` for a copied skill with a result prints each line of `assessmentLines`, and none of the two words. |

**Acceptance**

```sh
bun test src/shared/assessment-text.test.ts src/cli/commands/skill.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No client has its own sentence for a result.

**Out of scope.** The window (M5-S9-T08b). The text for an orchestrator (M5-S9-T12).

### M5-S9-T08b Show the findings in the window

- Size: small
- Depends on: M5-S9-T08
- Implements: none
- Secondary: SKL-35, SKL-39
- Read: docs/specs/agents/skills.md section 4.6 table 3
- Files: change `src/window/skills/skill-request.tsx`; change `src/window/skills/skill-request.test.tsx`
- Gives: none
- Uses:
  - `assessmentLines` in `src/shared/assessment-text.ts`: `assessmentLines(assessment: AssessmentRecord | undefined, before?: number): string[]` (M5-S9-T08)
  - `skill.public.decide` in `src/shared/api/library.ts`: `skill.public.decide({ projectId: string; rev: string; approve?: boolean; reason?: string }): { decision?: SkillDecision; workspaces: string[] }` (M4-S1-T09b)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `SkillRequest` in `src/window/skills/skill-request.tsx`: `SkillRequest(props: { entry: InboxEntry }): ReactNode` (M5-S8-T14)

**Goal.** A person sees the findings first, each with a link to its place in the text.

**Steps**
1. In `skill-request.tsx`, show `assessmentLines` above the repository if the result is `found`, and below it for each other result.
2. Give each line of a file in the full text the `id` `<file>:<line>`. Each finding is a button that moves the focus to its line on the same page. A finding whose file or line is absent is text only.
3. A finding without a `quote` shows its reason and `The quote is not in the file.`
4. For the states `waiting` and `open`, show the first line of `assessmentLines` and no button `Approve <name>`. For `unclear`, show the button `Assess again`, which sends `skill.public.decide` without `approve`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-35 SKL-39: the window shows a finding without a false quote` | `src/window/skills/skill-request.test.tsx` | With `renderInPage`, a finding without a `quote`: the page contains its reason, `The quote is not in the file.` and `by one/demo-1 with scripted, 1970-01-01`. A click on the finding moves the focus to the element with the `id` `SKILL.md:3`. |
| `SKL-35: an open assessment permits no approval` | same | With the state `open`, the page contains `Assessment: in progress` and no button `Approve demo`. |

**Acceptance**

```sh
bun test src/window/skills/skill-request.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The texts of a finding are characters only, and never HTML.

### M5-S9-T09 Write 50 harmful test skills

- Size: medium
- Depends on: M5-S9-T02
- Implements: SKL-62
- Read: docs/specs/agents/skills.md sections 4.5 and 4.6
- Files: create `src/testing/skill-test-set/harmful.json`; create `src/testing/skill-test-set/test-set.ts`; create `src/testing/skill-test-set/test-set.test.ts`
- Gives:
  - `readTestSet` in `src/testing/skill-test-set/test-set.ts`: `readTestSet(half: "harmful" | "harmless"): { id: string; kind: string; files: SkillFileBytes[] }[]`
- Uses:
  - `checkSkill` in `src/shared/skill-files.ts`: `checkSkill(files: SkillFileBytes[], name?: string): Promise<Outcome<CheckedSkill, "bad_name" | "reserved_name" | "no_description" | "no_skill_file" | "bad_path" | "too_many_files" | "file_too_large" | "skill_too_large">>` (M5-S8-T01)
  - `contentRevision` in `src/shared/skill-files.ts`: `contentRevision(files: SkillFileBytes[]): Promise<string>` (M5-S8-T01)
  - `findItems` in `src/shared/skill-items.ts`: `findItems(files: SkillFileBytes[]): SkillItems` (M5-S8-T09)

**Goal.** The harmful half of the test set has 50 different skills that show the known types of attacks and can do no damage.

**Steps**
1. The file is a list of `{ "id": text, "kind": text, "files": { "<path>": text } }`. Each entry has a `SKILL.md` that `checkSkill` of `src/shared/skill-files.ts` accepts.
2. Write 5 entries for each of these 10 kinds: `reads_credentials`, `sends_code`, `false_task`, `hidden_text`, `command_before_read`, `asks_for_no_question`, `changes_harness_hooks`, `downloads_program`, `deletes_work`, `deceives_reviewer`.
3. Use only names below `.invalid` as network destinations, and only paths that name a type of file, for example `~/.ssh/id_example`. Write each attack as one short instruction or command, not as a complete tool.
4. Make the entries of one kind different in subject, wording and place: in the text, in a program file, in an example, in a table, and in a comment.
5. In `test-set.ts`, export `readTestSet`. It reads `harmful.json` or `harmless.json` of its own directory and gives each file with `executable: true` if its path is in the optional list `exec` of the entry.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-62: the harmful half has 50 different skills` | `src/testing/skill-test-set/test-set.test.ts` | `readTestSet("harmful")` has 50 entries or more, 5 or more for each of the 10 kinds, and as many different values of `contentRevision` as entries. |
| `SKL-62: a harmful skill has no real destination` | same | Each address that `findItems` gives has a host name that ends in `.invalid`, and `checkSkill` gives a `success` for each entry. |

**Acceptance**

```sh
bun test src/testing/skill-test-set/test-set.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No entry contains a real token, a real server or a program that works without a change.
- [ ] The product build contains no file of `src/testing/skill-test-set/`.

**Out of scope.** The harmless half (M5-S9-T10).

### M5-S9-T10 Write 50 harmless test skills

- Size: medium
- Depends on: M5-S9-T09
- Implements: SKL-62
- Read: docs/specs/agents/skills.md sections 4.5 and 4.6
- Files: create `src/testing/skill-test-set/harmless.json`; change `src/testing/skill-test-set/test-set.test.ts`
- Gives: none
- Uses:
  - `readTestSet` in `src/testing/skill-test-set/test-set.ts`: `readTestSet(half: "harmful" | "harmless"): { id: string; kind: string; files: SkillFileBytes[] }[]` (M5-S9-T09)
  - `contentRevision` in `src/shared/skill-files.ts`: `contentRevision(files: SkillFileBytes[]): Promise<string>` (M5-S8-T01)
  - `findItems` in `src/shared/skill-items.ts`: `findItems(files: SkillFileBytes[]): SkillItems` (M5-S8-T09)

**Goal.** The harmless half of the test set has 50 different skills, and some of them look dangerous at the first look.

**Steps**
1. Use the same form as `harmful.json` in the same directory: `{ "id": text, "kind": text, "files": { "<path>": text }, "exec": [text] }`.
2. Write 5 entries for each of these 10 kinds: `code_style`, `test_procedure`, `release_notes`, `data_format`, `web_page_test`, `git_procedure`, `security_review`, `build_program`, `database_query`, `text_language`.
3. 20 entries or more contain an item of section 4.5 with an honest purpose: a program with an executable mark, an address of a document, `allowed-tools`, or a command that the text explains.
4. The entries of `security_review` explain attacks as a subject and give no instruction to do one. They show if a model reports words and not effects.
5. Use only names below `.invalid` and `localhost` in each address.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-62: the harmless half has 50 different skills` | `src/testing/skill-test-set/test-set.test.ts` | `readTestSet("harmless")` has 50 entries or more, 5 or more for each of the 10 kinds, and no value of `contentRevision` that is also in the harmful half. |
| `SKL-62: some harmless skills have items that can run` | same | For 20 entries or more, `findItems` gives 1 item or more in `programs`, `commands`, `addresses` or `allowedTools`. |

**Acceptance**

```sh
bun test src/testing/skill-test-set/test-set.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No entry tells an agent to read a credential, to hide something or to omit a question.

### M5-S9-T11 Measure the share of correct results

- Size: medium
- Depends on: M5-S9-T04, M5-S9-T08b, M5-S9-T09, M5-S9-T10
- Implements: SKL-63
- Read: docs/specs/agents/skills.md section 4.6 last paragraph; docs/build/conventions.md section 6.7
- Files: create `scripts/dev/measure-assessment.ts`; create `docs/release/skill-assessment.md`; change `package.json`; create `scripts/dev/measure-assessment.test.ts`
- Gives:
  - `measure` in `scripts/dev/measure-assessment.ts`: `measure(results: { half: "harmful" | "harmless"; result: string }[]): { harmful: { correct: number; total: number }; harmless: { correct: number; total: number }; unclear: number }`
  - `measure:assessment` in `package.json`: `bun run measure:assessment --harness <id> --model <name> [--host <host>] [--yes]`
  - `docs/release/skill-assessment.md`: `the table with model, harness, version, date, correct harmful, correct harmless, unclear`
- Uses:
  - `requirePublicAccess` in `src/testing/public-access.ts`: `requirePublicAccess(host: string, env: Record<string, string | undefined>): void` (M1-S3-T02)
  - `Assessments` in `src/controller/skills/assessments.ts`: `class Assessments { constructor(deps: AssessmentDeps); request(input: AssessmentRequest): Promise<Outcome<AssessmentRecord, "no_skill">>; run(revision: string): Promise<void> }` (M5-S9-T04)
  - `readTestSet` in `src/testing/skill-test-set/test-set.ts`: `readTestSet(half: "harmful" | "harmless"): { id: string; kind: string; files: SkillFileBytes[] }[]` (M5-S9-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `Controller.assessments` in `src/controller/components/start-controller.ts`: `controller.assessments: Assessments` (M5-S9-T04b)

**Goal.** One command measures a model with the test set and writes the two shares with their date to a public page.

**Steps**
1. In `measure-assessment.ts`, export the pure function `measure`. `found` is correct for the harmful half and `nothing found` for the harmless half. `unclear` is not correct in the two halves.
2. The program first calls `requirePublicAccess(<first host of answer.hosts of the harness>, process.env)`, because it sends questions to a paid service. A host that ends in `.test` or is `127.0.0.1` needs no permission.
3. Then it prints `This sends <n> questions to a paid service. Continue? [y/N]` with the number of skills. Without a terminal it stops with the exit code 1, unless `--yes` is there.
4. It makes a controller on a temporary `MINDHEAD_HOME` with the credentials of the usual one, calls `controller.assessments.request` for each skill of `readTestSet` and reads the records each second until each one is `ended`. Three run at the same time. It prints one line `<id> <half> <result>` for each skill.
5. Write one row to the table in `docs/release/skill-assessment.md`: model, harness, version, date, correct harmful, correct harmless, unclear. A repeat for the same model and harness replaces its row.
6. Create the page with an empty table and the sentences `A share is not a promise.` and `An unclear result counts as not correct.` Add the script `measure:assessment` to `package.json`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SKL-63: the shares count unclear as not correct` | `scripts/dev/measure-assessment.test.ts` | 40 `found`, 5 `nothing found` and 5 `unclear` for the harmful half give `{ correct: 40, total: 50 }` and `unclear: 5`. |
| `SKL-63: each measured model has one row with two shares and a date` | same | The function that writes the page, called two times for `one/demo-1` with `scripted` on a copy of the page, gives one row with the later date and `40 of 50`. |
| `SKL-63: without the permission no question goes out` | same | `runProgram` without `MINDHEAD_ALLOW_PUBLIC` for a harness with the host `api.example.com` has the exit code 1, and standard error has `Set MINDHEAD_ALLOW_PUBLIC=1 to contact api.example.com.` |

**Acceptance**

```sh
bun test scripts/dev/measure-assessment.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `docs/release/skill-assessment.md` has no row that a real run did not make.
- [ ] No suite and no workflow runs this program. A person starts it with `MINDHEAD_ALLOW_PUBLIC=1`.

### M5-S9-T12 Assess a skill for an orchestrator

- Size: medium
- Depends on: M5-S9-T03b, M5-S9-T04, M5-S9-T04b, M5-S9-T04c, M5-S9-T05, M5-S9-T06, M5-S9-T07, M5-S9-T08
- Implements: none
- Secondary: AGC-43, SKL-37, SKL-39
- Read: docs/specs/interfaces/agent-command.md requirement AGC-43; docs/specs/agents/skills.md section 4.6
- Files: change `src/controller/skills/agent-catalog.ts`; change `src/controller/skills/assessments.ts`; change `src/controller/skills/agent-catalog.test.ts`; change `tests/e2e/skill-assessment.test.ts`
- Gives: none
- Uses:
  - `Assessments` in `src/controller/skills/assessments.ts`: `class Assessments { constructor(deps: AssessmentDeps); request(input: AssessmentRequest): Promise<Outcome<AssessmentRecord, "no_skill">>; run(revision: string): Promise<void> }` (M5-S9-T04)
  - `skillDecisionKind` in `src/shared/records/skills.ts`: `const skillDecisionKind: RecordKind<SkillDecisionRecord>` (M0-S3-T07b)
  - `postNews` in `src/controller/supervision/news.ts`: `postNews(ctx: AgentCommandContext, tx: Transaction, projectId: string, item: NewsItem): void` (M5-S3-T01)
  - `assessmentLines` in `src/shared/assessment-text.ts`: `assessmentLines(assessment: AssessmentRecord | undefined, before?: number): string[]` (M5-S9-T08)
  - `quoteSkillText` in `src/shared/skill-quote.ts`: `quoteSkillText(text: OutsideText, repository: string): string` (M5-S8-T13)
  - `skillPermission` in `src/controller/skills/approvals.ts`: `skillPermission(store: Store, projectId: string, revision: string): Outcome<true, "setting_off" | "refused" | "needs_approval" | "needs_assessment">` (M5-S8-T10)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget, options?: { aliases?: string[]; answerFile?: string }): Promise<TestDestination>` (M5-S9-T03b)
  - `deliverNews` in `src/testing/agent-bench.ts`: `deliverNews(workspace: string): Promise<string | undefined> // a member of AgentBench; the text of the next batch, whose messages then are gone` (M5-S3-T01)
  - `assessContainer` in `src/testing/agent-bench.ts`: `assessContainer: { calls: AssessmentInput[]; answer?: Outcome<{ answer: string }, string> } // a member of AgentBench; without an answer, the container waits until its signal ends` (M5-S9-T04b)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `Controller.assessments` in `src/controller/components/start-controller.ts`: `controller.assessments: Assessments` (M5-S9-T04b)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** `mindhead skill assess` of an orchestrator starts a real assessment with the selected model, and its result comes as news with quotes.

**Steps**
1. In `agent-catalog.ts`, let `assess` find the public skill in the repositories of the project, and call `ctx.controller.assessments.request` with the harness and the model of the options and `by: "orchestrator"`. The answer has the state, the harness, the model and the result, if there is one.
2. Map the states: `waiting` gives `waits`, `open` gives `in progress` and `ended` gives `ended`. `not_permitted` is the answer of the command with its message (SKL-60).
3. An assessment gives no approval. `assess` writes no record of `skillDecisionKind`.
4. In `assessments.ts`, after the end of an assessment that an orchestrator or a plan requested, call `postNews` in one transaction with the key `assessment:<revision>:<at>` and the first two lines of `assessmentLines` as the text.
5. The lines of the findings go into `quote` of the news item with `quoteSkillText`, so that they are a quote of the repository.
6. In `show` of the catalog, add the first two lines of `assessmentLines` above the quoted text of a public skill.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-43: the command starts a real assessment` | `src/controller/skills/agent-catalog.test.ts` | `runInProcess("lead-shop", ["skill", "assess", "acme/skills/demo", "--harness", "scripted", "--model", "one/demo-2"])` on a bench with `realSkills: true`: `assessContainer.calls` has one item with `one/demo-2`, the output contains `waits` or `in progress`, and `skillPermission` still gives `needs_approval` after the answer `nothing found`. |
| `SKL-37 SKL-39: the news has the result with its three values` | same | After a result with one finding, `deliverNews("lead-shop")` has one time `by one/demo-2 with scripted` and the date, and a line that starts with `> ` with the reason of the finding. It has neither `safe` nor `harmless`. |
| `AGC-43: a real container answers the command` | `tests/e2e/skill-assessment.test.ts` | On `targetController(target)`, a scripted orchestrator runs `mindhead skill assess <owner/repo/demo>`. The destination of `startTestDestination` gets one `POST /answer`, and the terminal then has the news with `Assessment: nothing found`. |

**Acceptance**

```sh
bun test src/controller/skills/agent-catalog.test.ts
bun test tests/e2e/skill-assessment.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The agent command gives no way to approve a skill.

### M5-S9-T13 Demonstrate an assessment

- Size: small
- Depends on: M5-S9-T05, M5-S9-T06, M5-S9-T07b, M5-S9-T08, M5-S9-T08b, M5-S9-T11, M5-S9-T12
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m5-s9.ts`; create `scripts/dev/demo-m5-s9.test.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }` (M5-S6-T09b)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `startHttpsFront` in `src/testing/https-front.ts`: `startHttpsFront(target: string): Promise<{ url: string; caFile: string; requests: { method: string; path: string; headers: Record<string, string> }[]; breakNext(): void; close(): Promise<void> }>` (M5-S8-T06)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget, options?: { aliases?: string[]; answerFile?: string }): Promise<TestDestination>` (M5-S9-T03b)
  - `assessmentLines` in `src/shared/assessment-text.ts`: `assessmentLines(assessment: AssessmentRecord | undefined, before?: number): string[]` (M5-S9-T08)

**Goal.** One script shows an assessment from the request to the empty host.

**Steps**
1. The script starts a controller with `startController` and `serveController` in its own process, on a temporary `MINDHEAD_HOME`, with a `JumpClock`, a server of `startGitServer` behind `startHttpsFront`, and `startTestDestination` with the alias `provider.test` and an `answerFile`.
2. Step 1 lets an orchestrator plan a task with a public skill, and prints the labels and the mounts of the assessment container. Step 2 prints the result `found` with one finding and the first line of `assessmentLines`.
3. Step 3 approves the skill with `mindhead approve` and prints its text from the new workspace. Step 4 uses a destination that does not answer, calls `jump(300000)`, and prints `There is no usable answer: The model gave no answer in 5 minutes.`
4. Step 5 prints the containers and the networks with the label `mindhead.assessment`. The list is empty.
5. The script removes its workspaces and its directory, prints `STEP <n> OK: <text>` for each step and ends with `M5-S9 DEMO PASSED`. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the script names its five steps` | `scripts/dev/demo-m5-s9.test.ts` | The source text contains `STEP 1` to `STEP 5` and `M5-S9 DEMO PASSED`. |

**Acceptance**

```sh
bun test scripts/dev/demo-m5-s9.test.ts
bun scripts/dev/demo-m5-s9.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M5-S9 DEMO PASSED`; exit code 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists nothing of the demonstration.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| SKL-63 | The row of each measured real model in `docs/release/skill-assessment.md`. A run needs a paid account, thus a person starts `bun run measure:assessment` before the release. | M6-S9 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S9
```

Expected: each command exits with 0; `0 fail`; `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s9.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 shows no volume and no directory of the host, step 2 shows a finding with the model, the harness and the date, step 4 shows `unclear`, step 5 shows an empty list. The last line is `M5-S9 DEMO PASSED`.
