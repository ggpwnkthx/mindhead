# Additions to the specifications

For a person who owns `docs/specs/`.

The specifications leave some details open: a field, a message, a method, a limit value, a setting, a default, an exact text. A card cannot leave them open, so the plan chose a value for each.
This file has one row for each choice: what it is, the value, and the cards that make it. The plan never changes `docs/specs/`.

What you must do: put each row into its specification, before the build or at the latest before the sprint of its first card. If you do not agree with a value, change the card and this row in place of the specification.
If you do neither, the tests of the plan will disagree with the specifications: the code obeys the card, and a reader of the specification finds a different product or a gap.
The rows of the last section need a decision between two texts. Read them first.

How to read a row: names in backticks are the exact names in the code. The card (`python3 docs/build/tools/plan.py card <id>`) has the full form of a longer record.
A writer or an answer to a question that finds one more addition adds a row to the section of its specification (`conventions.md` section 10.5).

## agents/agent-status.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Length of the turn text that the supervisor sends | the last 20000 characters | M3-S4-T09b |
| Length of a status message of an agent | 4096 characters | M2-S5-T13b |
| Time to the end of a limit in the agent status | `limitLeftMs`, optional number, at the moment of the sending | M5-S6-T07 |

## agents/delivery.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Text of an input refusal (DLV-16) | `The harness asks: "<question>". Terminal: <terminal id>.` and `The agent state is not known. Terminal: <terminal id>.` | M3-S5-T04b |
| Time limit of `agent.tell` for one text | `TELL_LIMIT_MS = 30000` | M3-S5-T01b |
| Prompt that a harness gets as typed text at its start | field `typed: { deliveryId, text }` of `term.open` | M3-S5-T06b |
| End of a hold on a queue entry | after 300000 ms, or `on: false`. The hold is in memory and belongs to one client | M3-S5-T07b |
| Proof that an authorization of a person works one time (DLV-47) | one `Authorization` for each `deliveryId` in the controller; the supervisor has no own check | M3-S5-T11 |
| Wait of a delivery for the checkpoint before it | at most 30 seconds, then the delivery continues | M3-S10-T12 |

## agents/harnesses.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Time limit for the container that makes the lock file of a version | 300000 ms | M3-S6-T05 |
| Limits of a harness test container | 2048 MiB, 2 processors, 512 processes | M3-S6-T07 |
| Program option for a container without an ownership record | `supervisor --room <controller identifier>` | M3-S6-T07 |
| Element `test` of a built-in definition | variables, permission arguments and the text of a continued conversation | M3-S6-T07 |
| Stand-in for a model service in a harness test | the word `test-provider` of the program for containers, `src/supervisor/test-provider/main.ts` | M3-S6-T08 |
| Repeat of the tests of a version that waits | at the next check or after 3600000 ms | M3-S6-T09 |
| Harness version in the start data of a workspace | `harnessVersion` of `lifecycle` | M3-S6-T11b |
| Start of the tests without the wait, from the command line | `mindhead harness except <name> <version>` | M3-S6-T15b |
| Form of the elements `accounts` and `signIn` | a map from a provider identifier to an `AccountElement` or a `SignInElement` | M3-S7-T04 |
| Form of the element for the renewal of a login | `renew` of `AccountElement`, `AccountFields` with `scopes`, `refreshReusable` | M3-S8-T01 |
| Form of `skillRefresh` | `{ when: "now" \| "command" \| "start"; command?: string }` | M5-S8-T05 |
| Element `answer` for one question without a terminal | `{ args, hosts, env }`, with `{model}` as the place of the model | M5-S9-T01 |
| Paths of the conversation record for a move (HRN-35, HRN-36) | `recordPaths(definition)`; a definition without a known path gives `[]` | M5-S7-T09 |
| Save and restore of the record before a move | supervisor words `record save <moveId> <path>...` and `record restore <moveId>` through an engine command; copies in `.mindhead/moves/<moveId>` | M5-S7-T09 |
| Move of all idle agents from the command line | `mindhead restart --idle` | M5-S7-T10b |

## agents/logins.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| End of a sign-in room without a use | `ROOM_LIMIT_MS = 1800000` | M3-S7-T04b |
| Time limit of a renewal | `RENEWAL_LIMIT_MS = 120000` | M3-S8-T01 |
| Variable of the key of an own provider | `MINDHEAD_PROVIDER_<IDENTIFIER>_KEY`, capital letters and `_` for `-` | M3-S8-T14c |
| Projects and harnesses of an own provider | `projects` and `harnesses`, each a list or `all`, default `all` | M3-S8-T14 |
| Which name a login has if the provider is a harness identifier | `keyNameOf`: the first secret of the first harness that fits | M3-S7-T03 |
| Sign-in room opened by the window | Not built. A person opens a room with `mindhead login` | M4-S3-T12 (out of scope) |

## agents/prompts.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Time of the last change of a template and a saved command | optional field `at` | M5-S10-T01 |
| Fields of the state objects of a template and a saved command | `body`, `fields`; `command`, `onStart` | M5-S10-T02 |
| Mark of a typed saved command | `savedCommand: boolean` of `term.type` | M5-S10-T06 |
| Wait for a link that closes during a saved command | `RUN_LINK_WAIT_MS = 60000` | M5-S10-T08 |
| Failures of commands at the start of a workspace | `startFailures` of the workspace record | M5-S10-T09 |
| Maximum of missed times that the controller counts | `MISSED_TIMES_MAX = 1000`, shown as `1000 or more` | M5-S11-T06 |
| Source of a queue entry of a schedule | `origin: { scheduleId, scheduleRun }` | M5-S11-T11 |

## agents/skills.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| List of suggested skill repositories (SKL-51, SKL-52) | `SUGGESTIONS` is empty until a person gives the list | M5-S8-T08 |
| Input of an assessment container | it gets `{ id, harness, model, question }` and no repository | M5-S9-T04, M5-S9-T04b |
| Texts for the causes of the result `unclear` | seven sentences, in step 7 of the card | M5-S9-T04 |
| A repeat of an assessment | the record has `earlier`, the last ended record, until the repeat ends. An approval uses `earlier` in this time | M5-S9-T04 |
| Skill of a task agent that the controller gives | link request `skill.guide` | M5-S12-T08 |

## agents/usage.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Usage address and answer form of the plan of the first complete case | Not known. A fixture `plan-interface.json` stands for it, and the card writes a question | M5-S6-T05 |
| Account of a provider without a login record | the word `key` | M5-S6-T04b |
| Provider in use without a credential | no question; the problem `There is no credential for <provider>.` | M5-S6-T04b |
| Longest limit period without a figure | `LIMIT_PERIOD_MAX_MS = 604800000` | M5-S6-T07b |
| End of a probe whose agent state is not known | `PROBE_UNKNOWN_LIMIT_MS = 900000` | M5-S6-T09 |
| Largest answer of a usage interface | `USAGE_ANSWER_MAX_BYTES = 1048576` | M5-S12-T06 |

## orchestration/orchestrator-guide.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Headings and largest length of each section of the guide | the eleven headings and the word limits of the cards | M5-S5-T01, M5-S5-T05 |
| Form of the evaluation plan, its scenario names and the place of its records | `evaluation-plan.json`; `docs/release/guide-trials/<revision>/` | M5-S5-T13, M5-S5-T13b, M5-S5-T14 |

## controller/components.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| One program for containers | `dist/mindhead-container`. The words `gate`, `gate-check`, `supervisor`, `connect`, `test-provider` and `record` go to the supervisor, each other word to the agent command | M2-S3-T02, M3-S3-T06, M5-S1-T02 |
| Links that the controller opens at the same time for one host | 8 | M2-S8-T10 |
| Socket for the agent command before M5-S1 | the answer `{"ok":false,"e":"not available"}`; a line above 1 MiB closes the connection | M2-S5-T05b |
| Agent request for a function that the controller lacks | the cause `The supervisor needs the function <name>. Install the newest version of Mindhead.`, and no new try | M2-S5-T09b |
| Kill of a terminal process after `term.close` | `SIGKILL` 1500 ms after `SIGHUP` | M2-S5-T12 |
| Read of the open ports | each 2 seconds | M2-S5-T13 |

## controller/projects.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| `modelCatalog` can switch the catalog off | an `http` or `https` address, or `off` | M1-S5-T11, M5-S7-T03 |
| Type of `defaultSkillRepos` | Boolean, default absent | M1-S5-T11 |
| Form of `build.registry` and the other `build` settings | one object `build` | M1-S5-T11 |
| Setting `automaticContacts` (PRD-10) | an object with an optional Boolean for each contact, absent is `true` | M6-S7-T13 |
| Largest model name | 200 characters | M1-S5-T05 |
| Wait after a change of the settings file | 100 ms | M1-S5-T12 |
| Texts of the network offer | `Agents reach the internet, but not the network of the host.` and `Agents reach only these names.` | M1-S5-T14 |
| Texts of the first setup command | steps 3 and 4 of the card | M1-S5-T14b |
| Texts of a refused origin and of the question for the main branch | steps 2 and 3 of the card | M1-S5-T04 |
| Default of tasks at the same time in the orchestrator settings | `PARALLEL_TASKS_DEFAULT = 4`, permitted 1 to 100 | M5-S2-T04, M5-S2-T13 |

## controller/store.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Form of the store of version 0.10.0 (STO-19) | a file with a table `records` and no `schema_version` has the version 0 | M0-S2-T09 |
| Commit that nobody can cancel (STO-29) | `unknown("timeout", ...)`; else `failure("write_timeout", ...)` | M0-S2-T05 |
| Second source of the machine value (STO-44 to STO-47) | `/etc/machine-id`, or `MINDHEAD_MACHINE_VALUE` with 32 hexadecimal digits; the identifier is the SHA-256 of it and the file `machine-random` | M2-S9-T02b |
| Interval of the owner check (STO-50) | 10000 ms | M2-S9-T08 |
| Name of a controller | the host name of the machine, at most 100 characters | M2-S9-T02 |
| Place of the workspace name for a takeover | the file `workspace-name` in the directory of the delivery record | M2-S9-T08c |
| Takeovers at the same time | 4 | M2-S9-T12 |
| Records that go away with a workspace | also `queueStatus`, `seenMark` and `credentialCopy` | M0-S3-T09 |
| Records that go away with a removal record | each record that refers to the workspace | M0-S3-T09b |

## hosts/engine-results.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Eighth cause of a result that is not known | `no_answer`: a supervisor, a service or a process that is not an engine gave no answer | M0-S1-T06 |
| Field for the text of the engine (ENG-7) | `externalText` on a failure and on a result that is not known | M0-S1-T06 |

## hosts/hosts.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Texts of the examination for facts that are not known | four sentences and one next step | M1-S2-T12 |
| Second host with the name `This machine` | `This machine-2` | M1-S2-T01 |
| Record that is not readable, at the removal of a host | it counts as a use of each host | M1-S4-T09 |
| Texts of a host removal | step 6 of the card | M1-S4-T11 |
| Time limit of a nested container in the deep examination | `engine.wait` for at most 60 seconds | M6-S4-T05 |
| Mark that one container start tests the engine | `engineTrial` of the host record | M6-S4-T13 |

## hosts/images.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Length of the content hash in an image name | the first 32 hexadecimal digits of the SHA-256 | M1-S3-T03 |
| Engine image type in M1 | type `engine`; `images/engine/Containerfile` comes in M2 | M1-S3-T01, M2-S10-T01 |
| Custom image without a program for trusted certificates (IMG-17) | the build ends with `programs_absent update-ca-certificates or update-ca-trust` | M1-S4-T05 |
| Texts of the image removal and of the move to a newer image | the lines of the two cards | M1-S4-T03, M1-S4-T08 |

## hosts/transport.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Time limit of a git command that moves no data | 60000 ms | M1-S5-T01 |

## interfaces/agent-command.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Permission of a person for `send --force` (AGC-27) | `permitInput` keeps it in memory, for one use. No operation of a person calls it yet | M5-S2-T12 |
| Words for the status of a task | `planned`, `started`, `done`, `dropped` | M5-S1-T01 |
| A removal request that takes longer | after 30000 ms the answer is `continues` | M5-S1-T10 |
| Start of an agent that counts as a problem | `START_PROBLEM_MS = 1800000` | M5-S1-T12 |
| Range of `--expect` | 1 to 999, with `m` or `h` | M5-S2-T02b |
| Tasks that the board shows after their end | the 10 newest | M5-S2-T10 |
| Secrets that a new agent does not get | `secretsNotSent` in the answer of a start | M5-S12-T03 |
| Last known state on the board | field `last`: `unknown (last: working, 5m ago)` | M5-S12-T04 |
| Name of the saved work in the answer of a removal | `savedAs`: `refs/mindhead/<workspace identifier>/head` | M5-S4-T10 |
| Commit that a test exception names | at least 7 digits of the candidate commit | M5-S4-T07 |

## interfaces/command-line.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Command that shows a host | `mindhead host [host]` | M3-S15-T02b |
| Command that lists the secrets | `mindhead secret`, with `NAME`, `RANGE` and `CHANGED` | M3-S8-T12 |
| Approval of a publication without a terminal | `approve <entry> --commit <full commit>` | M3-S9-T12b |
| Approval of external addresses without a question | `approve --yes`, for this kind of entry only | M3-S10-T04b |
| Restore without a question | `restore --yes` | M3-S10-T13b |
| Main branch at the addition of a project | `project add --main-branch <name>` | M3-S15-T12b |
| Exit codes of `audit` and `doctor --deep` | 0 if each check is `ok`, 1 for a `fail`, 2 for a `not known` without a `fail` | M6-S4-T03d, M6-S4-T04, M6-S4-T06 |
| Confirmation of `host lost` | the person types the exact name of the host | M5-S3-T11b |
| Wait of a command for a started operation | `ANSWER_WAIT_MS = 2000`, then the state shows the result | M3-S2-T10 |
| Option of `host login` for the number of connections | `--workspaces <n>`, 1 to 100, default 8 | M3-S13-T08b |

## interfaces/data-model.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Form of the operation identifier | time in 12 hexadecimal digits, then 20 random hexadecimal digits | M0-S3-T01 |
| `projectId` of a host cleanup | optional, without a reference | M0-S3-T02 |
| File names that table 9 leaves open | `controllerFiles`: `store.db`, `server.json`, `model-catalog.json`, `machine-random` and the others | M0-S3-T12 |
| Files beside the store (DAT-34) | `store.owner` with `{ "pid": <number> }` and the write-ahead log | M0-S2-T06, M0-S3-T12 |
| Name of a helper container (table 12) | `mindhead-helper-<10 random characters>` | M2-S1-T09, M2-S7-T06b, M3-S6-T05 |
| Volume of the ownership record (table 13) | `mindhead-<workspace id>-owner`, read-only at `/mindhead/owner`; only the helper container writes it | M2-S1-T08, M2-S1-T09, M2-S9-T01 |
| Labels on images (table 11) | `mindhead.managed=1` and `mindhead.image=<type>` | M1-S3-T01 |
| Fields of the label `mindhead.config` | `role`, `supervisorInstance`, `values` | M2-S8-T07 |
| Record of a gate replacement | kind `gateReplacement`, key: the workspace | M2-S4-T09b |
| Start data of a workspace | optional field `lifecycle` | M2-S7-T01 |
| Fields of a workspace record for clients | `operationId`, `createdAt`, `pinnedAt` (in the place of `pinned`) | M3-S2-T08 |
| Saved work, snapshot run and recovery of a workspace | `savedWork` with `valid`, `snapshotRun`, `recoveryOf` | M3-S11-T09, M3-S11-T09b, M3-S11-T14b |
| Network fault and explanation of a workspace | `networkFault: { cause, at }`, with the time of the controller clock; `explanation` | M0-S3-T02b, M2-S4-T10 |
| Large data that a workspace lacks | `absentData`: a list or `not_known` | M3-S10-T05 |
| External addresses of a project | `externalAddresses` with a state and paths for each address | M3-S10-T04 |
| Names of the secrets that a project gave | `secretsGiven` | M3-S8-T09 |
| Version of a harness | `firstFoundAt`, `state`, `lock`, `approvedAt`, `approvedFor` | M3-S6-T04 |
| Last answer of the package registry | record kind `harnessAnswer` | M3-S6-T04 |
| Account token in an agent run | `hasAccountToken` | M3-S7-T12 |
| Login record | `renewedAt`, `problem`, `toSend` | M3-S8-T03 |
| Queue records | `revision`, `lastSubmitAt`, `active`, `sendNowAt`, `cause` | M3-S5-T07 |
| Agent message record | `deliveryId`, `maybe` | M3-S5-T12 |
| Record of a push without an answer | kind `openPublication`, key: workspace and branch | M3-S9-T07 |
| Publication request | `state`, `decidedAt` | M3-S9-T08 |
| Confirmation request | `operation` | M4-S1-T13 |
| Seen mark | `completedTurn`, `completedAt`, `turnOpen` | M4-S4-T09 |
| Review note | `side`, `at`, `sentAt`, `entryId` | M4-S7-T08 |
| Preview | `name`, `localPort` | M4-S9-T04b |
| Kept text | `key`, the identity of its source | M4-S10-T01 |
| Own words | `id`, `cursor`, `current`; the entry 0 has only the cursor | M4-S10-T05b |
| Question | `answeredAt`, `late`; the receiver can be `person` | M5-S1-T06 |
| Place of the orchestrator, and a removal that waits | `orchestratorId` of the project, `removalWaits` of the workspace | M5-S1-T10 |
| Goal | `at`, the two values of `progress` | M5-S2-T01 |
| Task and attempt | `options`, `hold`, `goalId`, `position` and the other fields of the card | M5-S2-T02 |
| Retry of a task | `retry`, with `keepOld` | M5-S2-T07, M5-S2-T08 |
| Limit of starts of a project | `startLimit: { renewedAt, attemptsBefore }` | M5-S2-T05 |
| Supervision of an attempt | `delayTold`, `stop`, `contact`; `remindedAt` of a question and a report; `turnEndedAt` of a workspace | M5-S3-T01b, M5-S3-T02, M5-S3-T03, M5-S3-T04 |
| Limits that the orchestrator knows | `limits` of the project, `limitEndedFor` of the workspace | M5-S3-T06, M5-S3-T07 |
| Acceptance of a task | `candidateTest`, `acceptedAt` | M5-S4-T06 |
| Move of an agent to a different harness version | `moveVersion`, `refusedMove` of the workspace | M5-S7-T09b |
| Skill of the library | `description`, `at` and the fields of `source` | M5-S8-T02 |
| Skills that a workspace has now | record kind `skillDelivery` | M5-S8-T04 |
| Directory of a skill repository | `directory` | M5-S8-T07 |
| Kept skill | `requests`, the open requests for an approval | M5-S8-T10 |
| Assessment | `state`, `cause`, `causeText`, `notText`, `requests`, `run`, `earlier`; key: the revision | M5-S8-T10, M5-S9-T04 |
| Schedule | `name`, `harness`, `model`, `countFrom`, `lastWorkspaceId` | M5-S11-T02 |
| Run of a schedule | `state`, `rule`, `workspaceId`, `endedAt`; `scheduleRun` of the workspace | M5-S11-T04 |
| Machine move | `at`, `left` (INS-35) | M6-S5-T11 |
| Size of the saved work in a removal record | `bytes` is absent if git gives no number | M3-S11-T12 |
| Decision of a person for a removal that continues after a restart | `removal` of the workspace record; `removing` of the project record with `workspaces` or `records` | M3-S12-T07, M3-S12-T09, M3-S12-T10 |
| Mirror and report in a removal record | `mirror`, `report`, `confirmedLoss` | M3-S11-T11 |
| Name in the mirror of a removed project | `git config mindhead.projectName <name>` | M3-S12-T11 |
| No label names the owning controller | none added: the uninstallation reads the ownership record | M6-S5-T14 |

## interfaces/link-messages.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Limits of `term.open` | a terminal identifier `^[a-z0-9-]{1,64}$`, columns and rows from 1 to 1000 | M2-S5-T02b |
| Largest lists of a state event | 256 terminals, 1024 ports, then `cut: true` | M2-S5-T13b |
| Form of the answer of a change | `ChangeAnswer`, also for "not known" | M2-S6-T04 |
| Life of an operation record | `OPERATION_KEEP_MS = 604800000` | M2-S6-T04 |
| Generation of a terminal | whole number `generation`, from 1 | M2-S6-T06 |
| Largest text of `term.type` | 1048576 bytes | M2-S6-T07 |
| Terminal output that waits (LNK-25) | `TERMINAL_QUEUE_LIMIT_BYTES = 1048576` | M2-S6-T09 |
| Fields of the snapshot event | `{ ok: true, ref, complete, omitted }` or `{ ok: false, message }` | M2-S6-T13 |
| Fields of `hello` | parameter `controllerId`; answer `access`, `version` or `HelloRefused` | M2-S9-T04, M6-S4-T03b |
| Event for a new owner | `ownership` | M2-S9-T08 |
| Complete list of credential copies | `login.put` with `gitStore`; a copy that is not in the list goes away | M3-S7-T07 |
| Request for the files of a submodule | `repo.submodule`, 300 seconds, class change | M3-S10-T06 |
| Answer of the requests `agent.*` | the `Outcome` with its three kinds | M5-S1-T01 |
| Change of the working tree (CLS-54) | event `changes`: `version`, `files`, `additions`, `deletions`, `touched` (at most 100) | M4-S7-T05, M4-S7-T13 |
| `repo.snapshot` during a snapshot run | the refusal `busy` with `A snapshot runs already.`; the answer to a repeat after the end has the report | M3-S11-T02 |
| Parameters of `repo.init` for a recovery | `prepare`, `recovery` | M3-S11-T14 |
| Place of the copied commits of a running workspace in the mirror | the references `refs/mindhead/<workspace id>/incoming/<operation id>/` | M3-S11-T02b, M3-S11-T02c |

## interfaces/server-interface.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Mandatory functions of a client (API-21) | body field `needs`; the refusal is `parameter-not-valid` with `details: { name: "needs", functions }` | M4-S1-T03 |
| API-46 with one version | `API_VERSIONS = [1]`; the test uses 3 and 2 | M4-S1-T03 |
| Revision of the state until M4-S1 | the SHA-256 of the objects | M3-S1-T10 |
| State lists `harness`, `problem` and `queues` | one entry for each harness, problem and queue | M3-S3-T10, M3-S4-T05, M4-S1-T01 |
| Titles of terminals | `Agent`, `Setup`, `Shell`, `Command` | M3-S1-T10 |
| Message at the end of a terminal | type `ended` | M3-S2-T13 |
| Close codes of a terminal connection | `TERMINAL_CLOSE`, 4000 to 4003 | M4-S5-T02 |
| Close codes of the state connection | 1008 without a correct start, 1013 above the backlog limit | M4-S1-T01c, M4-S1-T04 |
| Close code for too many clients | `CLIENT_LIMIT_CLOSE_CODE = 4003` with a reason | M6-S6-T04 |
| Method `queue.list` | class `read`, with the revision of the queue | M3-S5-T07b |
| Fields of a harness (table 4) | `HarnessView` with `VersionView` and `accounts` | M3-S6-T15, M3-S7-T05 |
| `secretsNotSent` in the result of `workspace.create` (PRJ-62) | a list, absent if it is empty | M3-S8-T10 |
| Method `secret.left` | class `read`: the secrets that a start would leave out | M3-S8-T10 |
| `old` in the answers of the secret methods | the names of the workspaces with the old value | M3-S8-T11 |
| `repo.status` | `commits`, `dirtyFiles`, `causes`, `not_known`, `branch`, `openFiles`, `blob` | M3-S9-T02b, M5-S4-T01c |
| Method `inbox.publication` | class `read`: the commits and files of a request | M3-S9-T09b |
| `workspace.pull` | `dirtyFiles` and `not_known` | M3-S9-T13 |
| `workspace.pr` | `partAt`, the time of a part that was read before | M3-S10-T02 |
| Method `project.preview` and `mainBranch` of `project.add` | class `read`: the branches and the offers before the addition | M3-S15-T12 |
| Optional fields of the state objects | `report` of a host, `notes` of a workspace and a project | M3-S15-T02, M3-S15-T08, M3-S15-T10 |
| Problem kind `controller` | a row of the list `problem` | M3-S15-T09 |
| `log.read` | `supervisorLog`, `explanation` | M3-S15-T05 |
| `repo.diff` (table 22) | `total` of all changed files, `size` of one file | M4-S7-T02 |
| `note.send` | `left`, the notes that did not fit | M4-S7-T10, M4-S7-T10b |
| `checkpoint.plan` | `move.unknown: true` | M4-S8-T03 |
| `checkpoint.restore` | `told: { ok, why }`; `why` is the message of the refusal | M4-S8-T04 |
| Test run (table 16) | `tree`, `cause`, `noFailedTest`, `reportProblem`, `casesCut`, `noEarlierResult`, `comparedWith` | M4-S8-T05, M4-S8-T07, M4-S8-T08 |
| `tests.list` | `files`: the run is for older files | M4-S8-T09 |
| Activity event `gap` | `from`, `to`: events that the controller no longer has | M4-S10-T13 |
| `Host.load`, `Project.refresh`, `Project.problems`, `Workspace.egress`, `image`, `explanation` | optional fields | M4-S12-T01 |
| `workspace.usage` | `cpu`, `memoryBytes` and `bytes` are absent if not known | M4-S12-T01b |
| Time of the last answer of a workspace | `Workspace.answeredAt` | M4-S13-T03 |
| Commits of a publication entry | `commits` with `commitsMore`, or `commitsUnknown` with the cause | M4-S13-T10 |
| Task object | `row`, `waits`, `problem`, `waitsFor` | M5-S2-T13b, M5-S6-T08 |
| Usage object | the fields of `UsageView`, `limitedWorkspaces` | M5-S6-T02, M5-S6-T11 |
| Workspace object | `moveWaitsFor`, `skills`, `skillExceptions`, `ports` | M5-S7-T10, M5-S12-T11, M6-S1-T05 |
| Skill methods | `workspaces` of the agents that lose a repository; `assessment` of `skill.public.get`; `assessor` of an undecided skill | M5-S8-T11b, M5-S8-T12, M5-S9-T07b |
| Schedule object | `next`, `cause`, `lastResult` | M5-S11-T03 |
| Device list that is not known | `serialDevices: { known, cause }` of the object `server` | M6-S2-T05b |
| `device.share` without a confirmation | `loss-not-confirmed` | M6-S2-T06b |
| Host object during a deep examination | `examination` | M6-S4-T05b |
| `hello` of an address without encryption (THR-8) | `unencryptedAddress: true` | M6-S7-T03 |
| Size of an ignored volume in an `Effect` (table 16) | no field: the `name` has `<role> volume, <size>` | M3-S12-T04 |
| End of a removal request | no method: "Keep the workspace" sends `workspace.start` | M4-S4-T02 |
| Fault report | no method: `report-fault` works in its own process without a server | M6-S4-T09 |
| Restore of one file from an undo point (REV-18) | no method: `checkpoint.plan` and `checkpoint.restore` for the whole checkpoint | M4-S7-T07 |

## isolation/containers.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Limits of the helper container for the repository volume | 256 processes, no network, a `tmpfs` at `/tmp` | M2-S7-T06b |

## isolation/nested-engine.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Wait for the nested engine (NST-6) | a question each 500 ms, `ready: false` after 45000 ms | M2-S10-T08 |
| Limits of the engine container | the process limit is the larger of the minimum and the limit of the workspace; no own memory or processor limit | M2-S10-T04 |

## isolation/network-access.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Request head at the proxy (EGR-33) | at most 65536 bytes and 30000 ms, then `400` | M2-S3-T08 |
| Connection of the proxy (EGR-36) | 10000 ms, then `502` | M2-S3-T08 |
| Bytes that wait in a tunnel | `TUNNEL_BUFFER_BYTES = 1048576` | M2-S4-T03 |
| Check of the gate | `GATE_CHECK_LIMIT_MS = 2000` | M2-S4-T05 |
| Check of the old gate after a failed replacement | each 500 ms, at most 10 seconds | M2-S4-T08 |
| Check of a route through the gate | option `gate-check --route <host> <port>` | M6-S4-T03b |

## orchestration/supervision.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Interval of the supervision | 60000 ms, and each change of an agent | M5-S3-T01b |
| Notice for a task above its estimate | one item `delay`, tested as SUP-20 | M5-S3-T02 |
| Wait after the last background command of an agent | 60000 ms | M5-S3-T03 |
| Stop of the old workspace at a retry (SUP-40) | the task waits at most 60000 ms | M5-S2-T08 |
| Texts about a kept old workspace (SUP-41) | the key `kept:<workspace identifier>` and the texts of steps 5 and 6 | M5-S2-T08 |
| Task for a harness of the level `experimental` that nobody permitted | the hold `experimental_not_permitted` | M6-S8-T05 |

## product/definition.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Automatic contacts (PRD-9) | `origin_refresh`, `package_registry`, `model_catalog`, `usage`, `login_renewal`, `release_check` | M6-S7-T13 |
| Largest answer of an external service (PRD-16) | 32 MiB | M6-S7-T11 |
| Platform that the controller cannot name (PRD-24) | told as experimental, with the name `not known` | M6-S8-T03 |
| Validity of a test record for a level | it stays valid if later commits change only the change list and `docs/` | M6-S9-T04b |

## product/installation.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Line and column of a settings error (INS-20) | an own finder, `src/shared/json-position.ts` | M6-S5-T05 |
| Store after a downgrade (INS-23) | `store.db.before-downgrade-<time>` with its side files | M6-S5-T06 |
| Limits of the archive reader (table 2) | description 16 MiB, member 64 GiB | M6-S4-T11 |
| Typed answer for the end of a move (INS-57) | only the word `no` | M6-S5-T11 |
| Encryption of the credentials (INS-52) | in a worker thread that is also in the program file; the part `credentials.age` | M6-S5-T09 |
| Passphrase prompts and refusals (INS-53) | `New passphrase: `, `The same passphrase: ` and the texts of steps 6 to 8 | M6-S5-T09 |
| Line for a program that starts the upgrade | `MINDHEAD-MIGRATION <from> <to>` if standard error is not a terminal | M6-S5-T04b |

## quality/diagnostics.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Log events | `request.failed`, `supervisor.log_absent`, `controller.fatal`, `controller.fatal_told`, `machine.engines` | M0-S4-T07, M0-S4-T10, M0-S4-T11, M1-S2-T15b |
| Log in a fault report (DGN-33 to DGN-38) | the last 24 hours, at most 5 MiB of the newest entries, and one line for the others | M6-S4-T07 |
| Time for the reads of an explanation | 6000 ms | M2-S7-T05 |
| Output of each container in an explanation | the last 40 lines | M2-S11-T10 |

## quality/performance.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Short run of the measurements (PRF-2) | `MINDHEAD_PERF_SHORT=1`: one twentieth of the samples, at least 3, and `complete: false` | M6-S6-T01 |
| Starts at the same time on one host (PRF-7) | `STARTS_AT_ONCE = 10` | M6-S6-T09 |

## quality/testing.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Switch for programs that contact a public server | `MINDHEAD_ALLOW_PUBLIC=1`; without it the program stops with the exit code 1 | M1-S3-T02 |
| Language of the scripted harness | the table of `conventions.md` section 7 | M3-S3-T02, M3-S4-T11, M5-S6-T06 |
| Home of a command line test without a home | a new empty temporary directory | M3-S2-T01 |
| Device directories in a test | `MINDHEAD_TEST_DEVICE_ROOT` | M6-S2-T05b |

## window/chat.md, window/navigation.md and window/client-state.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Largest file of a drop on the window | `DROP_LIMIT_BYTES = 20971520`, with its text | M4-S5-T09c |
| Needs entries (table 3 of Navigation) | `status-source`, `lost-ownership`, with one next step each | M4-S13-T02, M4-S13-T02b |
| Needs entry for a service without an answer | `silent-service` | M6-S7-T14 |
| Words for a workspace that does not answer | `Last known state: `, `Cause: `, `Last answer: ` with an ISO time in UTC, and `not known` for an absent value | M4-S13-T03 |
| Place of the viewed mark and of a draft | the local storage: only paths and hashes for a viewed mark | M4-S7-T05, M4-S13-T07 |

## window/demo-mode.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Interval of the sample agents (DMO-31) | two agents move each 5 seconds | M6-S3-T04 |
| Files that a sample page can get | 5 MiB for one file, 50 MiB in all | M6-S3-T09 |
| Mark for the window | the attribute `data-demo="true"` of the page | M6-S3-T12 |
| Length of a terminal recording | at most 120 seconds | M6-S3-T11 |

## window/preview.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Cookies of the frame (PRV-4) | `__mindhead_preview_<port>` with `HttpOnly; Path=/; SameSite=None; Secure; Partitioned`; the cookies of a server get the prefix `__mh<port>_` | M4-S9-T05 |
| Texts of a refused picture | `This is not a PNG picture.` and the text with the three limits | M4-S9-T13 |

## window/review.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Place of a test report (REV-38, REV-39) | `/tmp/mindhead-tests/<run identifier>` in `MINDHEAD_TEST_REPORT_DIR`; `.xml`, `.tap`, `.json`, at most 16 MiB | M4-S8-T07 |
| Texts to the agent after a restore (REV-33) | steps 1 and 2 of the card, with an ISO time in UTC | M4-S8-T04 |

## workspaces/devices.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Wait of a serial read | 100 ms | M6-S2-T01, M6-S2-T01b |
| Largest command of RFC 2217 (DEV-23) | `COMMAND_LIMIT_BYTES = 64` | M6-S2-T08 |
| Hosts of a permission for a project | each host with SSH, because a later workspace can start there | M6-S2-T07 |
| Refusal after a person ended a session | `wait_after_end` with the seconds | M6-S2-T12 |
| New try after a port conflict | `PORT_CONFLICT_RETRY_MS = 30000` | M6-S2-T13c |

## workspaces/git-flow.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Way of the mirror to the repository volume | a helper container that waits, and `git push` through `exec` | M2-S7-T06, M2-S7-T06b |
| Text and problem of a push whose result is not known (GIT-29) | `It is not known if <branch> is at the origin. Look at the branch before you publish again.`, key `open-publication:<workspace>:<branch>` | M3-S9-T07 |
| Level of submodules | at most 8 | M3-S10-T06 |
| Time for all large data of a start | 20 minutes; a transfer that moves continues | M3-S10-T07 |

## workspaces/lifecycle.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| End of an agent that means "no conversation" (LFC-22) | an exit code other than 0 in `NO_CONVERSATION_LIMIT_MS = 10000` | M2-S7-T13 |
| Wait for the first link of a start | 60000 ms | M2-S7-T01b |

## workspaces/ports.md

| What the plan adds | Value chosen | Cards |
| --- | --- | --- |
| Limit of one connection to a loopback address | `CONNECT_TIME_LIMIT_MS = 5000` | M6-S1-T02 |
| Tries for a port that the system selects (PRT-17) | `SYSTEM_PORT_TRIES = 10` | M6-S1-T06 |

## Two texts that disagree, and rules that need a decision

| Where | The problem | What the plan does |
| --- | --- | --- |
| workspaces/git-flow.md against interfaces/agent-command.md and orchestration/orchestrator-guide.md | The reference of the work of a task is `refs/remotes/mindhead/<workspace name>` in the first, and `<name>` of the task in the other two. The names differ after a retry (`api-2`) | The cards use the workspace name. The guide merges the reference that `mindhead take` prints (M2-S7-T08, M5-S4-T03) |
| interfaces/command-line.md: CLI-23 against table 4 | CLI-23 needs a revision for a change by position. The command catalog has no option for it | The command reads `queue.list` immediately before, and sends the identifier with its revision (M3-S5-T14) |
| interfaces/data-model.md table 2 against the package check | The time of the last answer of the registry is in the record of a version, but there is one answer for all versions of a harness | A record kind of its own (M3-S6-T04) |
| workspaces/lifecycle.md: LFC-14 with LFC-20 | If the controller ends after it stored a new supervisor instance and before the continue command, the task prompt can be given again | The cards obey the text. A person must decide if the prompt can be repeated (M2-S7-T13) |
| interfaces/agent-command.md: AGC-27 | `send --force` needs a permission of a person, and no operation lets a person give it | The function is there and nothing calls it (M5-S2-T12) |
| window/navigation.md against agents/logins.md | A sign-in room has no place in the window | Not built (M4-S3-T12) |
| agents/harnesses.md: HRN-64 against controller/projects.md | HRN-64 examines the harness of an orchestrator, and no table of settings has a place for it | `project.update` examines `orchestrator.harness` and stores no value (M3-S3-T10) |
| agents/prompts.md: TPL-7 | The rule examines the caller of a template method, but an agent request never reaches these methods | The test shows that the answer is `method_not_known` (M5-S10-T02) |
