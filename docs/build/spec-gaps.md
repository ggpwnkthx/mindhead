# Additions to the specifications

The plan does not change `docs/specs/`. Where a card had to add something that the specifications lack (a field, a message, a method, a limit value, a setting, a default), this file has one row for it.
A person who owns the specifications decides for each row: put it into the specification, or change the card. Until then the card keeps the value of this file.
A writer who finds one more addition adds a row here (`conventions.md` section 10.5). The card has the words "addition to the specification" in its step.

| What the plan adds | Where in the plan | Specification that lacks it | Value chosen |
| --- | --- | --- | --- |
| Proxy request-head size limit | M2-S3-T08 | isolation/network-access.md, near EGR-33/EGR-36 | `HEAD_LIMIT_BYTES = 65536`; above it "answer `400` and close" |
| Proxy request-head time limit | M2-S3-T08 | same | `HEAD_LIMIT_MS = 30_000` |
| Proxy connect limit and status | M2-S3-T08 (test also M2-S4-T03) | same, EGR-36 | `CONNECT_LIMIT_MS = 10_000`, "answer `502`" |
| Helper container name | M2-S1-T09 | interfaces/data-model.md table 12 | `mindhead-helper-<10 random characters>` |
| Volume of the ownership record and its mount | M2-S1-T08 to M2-S1-T10, M2-S9-T01; conventions.md section 10.2 | interfaces/data-model.md table 13 (near DAT-28, STO-31, STO-32) | A fourth volume `mindhead-<workspace id>-owner`, read-only in the main container at `/mindhead/owner`; `OWNER_FILE = "/mindhead/owner/owner.json"`. Only the helper container writes it |
| Label `mindhead.managed` on images | M1-S3-T01 (also M1-S1-T13) | data-model.md table 11, whose row covers containers, volumes and networks only | `--label` for `mindhead.managed=1`, `mindhead.image=<type>` |
| Engine image in M1 | M1-S3 Carried (IMG-17, TST-51 → M2-S10); built in M2-S10-T01 | hosts/images.md: no M1 requirement | type `"engine"` in `ImageType` (M1-S3-T01); `images/engine/Containerfile` |
| `modelCatalog` value `off` | M1-S5-T11, M1-S1-T12, M5-S7-T03 | controller/projects.md table 2 | "`modelCatalog` is an `http` or `https` address or `off`" |
| `defaultSkillRepos` as a boolean | M1-S5-T11, M1-S1-T12 | projects.md table 2 ("Skills gives the default") | "`true` or `false`", default `undefined` |
| Nested `build` object | M1-S5-T11, M1-S1-T12 | projects.md table 2 (dotted names `build.registry`) | `build: { registry: "http://127.0.0.1:9" }` |
| Terminal output queue | M2-S6-T09 | interfaces/link-messages.md LNK-25 ("the limit", no value) | `TERMINAL_QUEUE_LIMIT_BYTES = 1048576 // LNK-25` |
| Operation record lifetime | M2-S6-T04 | link-messages.md (repeat classes, table 1) | `OPERATION_KEEP_MS = 604800000` (7 days) |
| No-conversation limit | M2-S7-T13 | workspaces/lifecycle.md LFC-22 | `NO_CONVERSATION_LIMIT_MS = 10000` |
| Wait for the nested engine | M2-S10-T08 | isolation/nested-engine.md NST-6 | "each 500 milliseconds … After 45 seconds the answer is `ready: false`" |
| Owner check interval | M2-S9-T08 | controller/store.md STO-50 | "compare the record every 10 seconds" (no named constant) |
| Mirror name of a removed project | M3-S12-T11 | data-model.md table 9 row Mirror / PRJ-59 | `git config mindhead.projectName <name>` |
| Size in an Effect | M3-S12-T04 | interfaces/server-interface.md table 16 `Effect` | no field; text in `name`: `<role> volume, <size>` or `<role> volume, size not known` |
| `atOnce` default | M5-S2-T04, M5-S2-T13 | orchestration/supervision.md SUP-10; command-line.md `orchestrate <settings>` | `PARALLEL_TASKS_DEFAULT = 4`, "permitted from 1 to 100" |
| Delay notice for `--expect` | M5-S3-T02 | supervision.md (no requirement; tested as SUP-20) | "post one item of the kind `delay` when its attempt is `working` for longer than the estimate" |
| Permit for `send --force` | M5-S2-T12 | interfaces/agent-command.md AGC-27; server-interface.md has no operation | `permitInput(workspaceId, terminalId)` in memory; "No `agent.*` handler calls `permitInput`"; no operation of a person calls it either |
| Save/restore of a harness record | M5-S7-T09 | link-messages.md catalog (HRN-35, HRN-36) | supervisor arguments `record save <moveId>` / `record restore <moveId>` by engine command; copies in `.mindhead/moves/<moveId>` |
| Usage address of the first-case provider | M5-S6-T05 | agents/usage.md; product/definition.md table 5 | fixture `plan-interface.json`, test entry `plan-standin`; a question in `docs/build/questions.md` |
| List of suggested skill repositories | M5-S8-T08 | agents/skills.md SKL-51/52 | `listSuggestions()` from a constant list that "starts empty"; a question |
| `repo.diff` fields `total`, `size` | M4-S7-T02 | server-interface.md table 22 | "additional field `total: number`"; "additional field `size`" |
| `checkpoint.plan` `move.unknown` | M4-S8-T03 | table 22 | `{ ok: false, why, unknown: true }`; `unknown?: boolean` |
| `checkpoint.restore` `told` | M4-S8-T04 | table 22 | `told: { ok: boolean, why?: string }` |
| `TestRun.tree` | M4-S8-T05 | table 16 `TestRun` | "additional field `tree`: the `version` of `listChanges`" |
| `TestRun.noFailedTest` | M4-S8-T07, M4-S8-T10 | table 16, REV-38 | `noFailedTest: true` |
| `TestRun.casesCut`, `noEarlierResult`, `comparedWith` | M4-S8-T08 | table 16, REV-42/43 | `casesCut: boolean`; group `noEarlierResult`; identifier `comparedWith` |
| `tests.list` `files` | M4-S8-T09 | table 23 | "additional field `files` from `isForOlderFiles`" |
| `note.send` `left` | M4-S7-T10 | table 22 | "gives `left` as an additional field of the result" |
| Activity event kind for deleted events | M4-S10-T13 | window/chat.md table 1; table 16 `ActivityEvent` | kind `gap` with `from` and `to`; `KEPT_EVENTS_LIMIT = 5000` |
| File change notice | M4-S7-T05, M4-S7-T13 | link-messages.md; window/client-state.md CLS-54 | event `changes` with `version`, `files`, `additions`, `deletions`, `touched` (at most 100); field `changes` of `Workspace` |
| Place of the viewed mark | M4-S7-T05 | data-model.md tables 2–7; window/review.md REV-14 | "The local storage has only paths and hashes for a viewed mark" |
| Restore of one file from an undo point (REV-18) | M4-S7-T07 | server-interface.md table 10/22 | no new method; `checkpoint.plan` then `checkpoint.restore` for `n` (whole checkpoint) |
| Test report location | M4-S8-T07 | review.md (REV-38/39) | `/tmp/mindhead-tests/<run identifier>` in `MINDHEAD_TEST_REPORT_DIR`; files `.xml`, `.tap`, `.json` |
| Frame cookies | M4-S9-T05 | window/preview.md PRV-4 ("other data stays the same") | `HttpOnly; Path=/; SameSite=None; Secure; Partitioned`; cookie `__mindhead_preview_<port>` |
| Mandatory function of a call | M4-S1-T03 | server-interface.md API-21 | body field `needs: Text[]`; refusal `400`, `parameter-not-valid`, `details: { name: "needs", functions }` |
| State object for completed turns | M4-S1-T01, M4-S3-T04, M4-S4-T09 | server-interface.md table 4 | kind `seenMark`: `{ id, seenTurn, completedTurn, completedAt? }` |
| End of a removal request | M4-S4-T02 | server-interface.md tables 8/12; navigation.md needs list row 2 | no method; "Keep the workspace" sends `workspace.start` |
| API-46 with one version | M4-S1-T03 | server-interface.md API-46 | `API_VERSIONS: readonly number[] = [1]`; the test then uses versions 3 and 2 |
| INS-35 record field | M6-S5-T11, M6-S5-T12 | data-model.md (Machine move record); product/installation.md INS-35 | `MoveMark = { machineId: string; at: number; left: string[] }` |
| Engine label for the owning controller | M6-S5-T14 | data-model.md table 11 | none added: "No label has a controller identifier. Thus read the ownership record" |
| Method for the fault report | M6-S4-T09 | server-interface.md table 5 | none: `report-fault` runs "in its own process. It starts no server and sends no call" |
| INS-20 line and column | M6-S5-T05 | installation.md INS-20 | own finder `src/shared/json-position.ts` (line, column, words) |
| Forward connect limit | M6-S1-T02 | workspaces/ports.md | `CONNECT_TIME_LIMIT_MS = 5000` |
| Tries for a free port | M6-S1-T06 | ports.md table 1 / PRT-17 | `SYSTEM_PORT_TRIES = 10` |
| Serial read wait | M6-S2-T01 | workspaces/devices.md | "ends after 100 milliseconds" (`VTIME` 1, `VMIN` 0) |
| RFC 2217 command limit | M6-S2-T08 | devices.md DEV-23 | `COMMAND_LIMIT_BYTES = 64` |
| Sample agent interval | M6-S3-T04 | window/demo-mode.md DMO-31 | "moves two sample agents each 5 seconds" |
| Recording length | M6-S3-T11 | demo-mode.md | "for a maximum of 120 seconds" |
| Fault report log selection | M6-S4-T07 | quality/diagnostics.md DGN-33..38 | "the last 24 hours, and the maximum is 5 MiB of the newest entries" |
| `audit` / `doctor --deep` exit codes | M6-S4-T04, M6-S4-T06 | command-line.md table 11 (has 0–3, no mapping to checks) | 0 if each is `ok`, 1 for a `fail`, 2 for `not known` without a `fail` |
| Deep step limit | M6-S4-T05 | hosts/hosts.md HST-27..33 | "`engine.wait` for a maximum of 60 seconds" (step 4 only) |
| Name of the store after a downgrade | M6-S5-T06 | installation.md INS-23 | `<store>.before-downgrade-<time>` (with `-wal`, `-shm`) |
| Typed answer for cancel-move | M6-S5-T11 | installation.md INS-57 | "only for the typed word `no`" |
| ustar reader limits | M6-S4-T11 (writer use M6-S5-T07) | installation.md table 2 | `DESCRIPTION_LIMIT_BYTES = 16777216`, `MEMBER_LIMIT_BYTES = 68719476736` |
| Automatic contacts list and off value | M6-S7-T13 | product/definition.md PRD-9, PRD-10; projects.md table 2 | `AUTOMATIC_CONTACTS`: `origin_refresh`, `package_registry`, `model_catalog`, `usage`, `login_renewal`, `release_check`; setting `automaticContacts` with `on`/`off`, default `on` |
| STO-19 store of 0.10.0 | M0-S2-T09 | store.md STO-19 (no form of that store) | "A file with a `records` table and no `schema_version` has version `0`" |
| `store.owner` and SQLite side files | M0-S2-T06, M0-S3-T12 | data-model.md table 9 / DAT-34 ("no other file") | `store.owner` (mode `0600`) with `{ "pid": <number> }`; `-wal` file |
| STO-29 commit that cannot be cancelled | M0-S2-T05 | store.md STO-29 | "resolve with `unknown("timeout", ...)`"; else `failure("write_timeout", ...)` |
| Revision for a `queue` command with a position | M3-S5-T14; conventions.md section 10.4 | interfaces/command-line.md table 4, CLI-23 | No option is added. The command reads `queue.list` immediately before and sends the identifier of the entry with the revision that it read. (M3-S5-T14 had the option `--revision <n>`; the hardening pass removes it.) |
| `MINDHEAD_PERF_SHORT` | M6-S6-T01, T05, T10, T12, T13, T14; M6-S9-T14 | quality/performance.md PRF-2 | `sampleCount`: "one twentieth of it and a minimum of 3"; record `complete: false`; T12 "divides the times by 10" |
| Machine identifier: second source of the machine value | M2-S9-T02b; conventions.md section 10.2 | controller/store.md STO-44 to STO-47 | SHA-256 of the machine value and a random value of the file `machine-random`. The machine value is `/etc/machine-id`, or the variable `MINDHEAD_MACHINE_VALUE` (32 hexadecimal digits) when that file is absent or empty |
| Eighth cause of a result that is not known | M0-S1-T06; conventions.md section 5.1 | hosts/engine-results.md table 1 (seven causes, for engine commands only) | `no_answer`: a supervisor, a service or a process that is not an engine gave no answer |
| Field for the text of the engine in a result | M0-S1-T06; conventions.md section 5.1 | hosts/engine-results.md ENG-7 (the text must be kept; no field is named) | `externalText?: string` on a failure and on a result that is not known |
| One program for containers and its words | M2-S3-T02, M3-S3-T06, M5-S1-T02; conventions.md section 10.3 | controller/components.md CMP-8; hosts/images.md table 1 (one path `/opt/mindhead/bin/mindhead`, no statement that the supervisor and the agent command are one program) | `dist/mindhead-container`; the words `gate`, `gate-check`, `supervisor`, `connect`, `test-provider`, `record` go to the supervisor, each other word to the agent command |
| Switch for programs that contact a public server | M1-S3-T02; conventions.md section 6.7 | quality/testing.md TST-30, TST-31 (no statement on how the automatic run keeps such programs apart) | `MINDHEAD_ALLOW_PUBLIC=1`; without it the program stops with exit code 1 |
| Stand-in for a model service in a harness test | M3-S6-T08 | controller/harnesses.md (harness tests of a version; no program is named) | the word `test-provider` of the program for containers, `src/supervisor/test-provider/main.ts` |
| Directives of the scripted harness | M3-S3-T02 and the cards of conventions.md section 7 | quality/testing.md (the scripted harness is named, its language is not) | the table of conventions.md section 7: `$ `, `$ !ask`, `$ !exit`, `$ !fail`, `$ !helper`, `$ !usage`, `$ !refuse`, `$ !retry-ok`, and the options |
| Text of an input refusal for a person | M3-S5-T04b | agents/delivery.md DLV-16; interfaces/server-interface.md error `harness-prompt-open` (no message text) | `The harness asks: "<question>". Terminal: <terminal id>.` and `The agent state is not known. Terminal: <terminal id>.` |
| Sign-in room opened by the window | no card (M4-S3-T12 excludes it) | product/logins.md (rooms); window/navigation.md has no place that opens a room | Not built. A person opens a room with `mindhead login`. A question for the owner of the specifications |

72 rows.
