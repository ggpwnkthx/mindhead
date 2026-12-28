# Open items

This file lists the decisions that the specifications need.
Section 7 of each specification gives the full text of its open items.
A number in this file does not change. When a decision closes an item, remove the item and do not use its number again.
The entry "None" in a table shows that the specification gives no options or no recommendation.

## 1. Contradictions between specifications

These contradictions are not settled.

| Number | Requirements | Contradiction | Options | Recommendation |
| --- | --- | --- | --- | --- |
| 2 | LFC-28, T14, SNP-23, SNP-24 | A removal command can come during a start. T14 occurs only after a snapshot or a loss confirmation. No requirement tells what occurs to the start before T14. | A: the controller ends the start, then the supervisor makes the snapshot. B: if the agent did not start, no snapshot is necessary. This is the present behavior, and SNP-24 then needs an exception. C: a new stored state shows that a snapshot is in progress. | B |
| 4 | ENG-20, T16, SNP-18, SNP-19, SNP-21 | ENG-20 has an exception for a forced removal. T16 has no exception. The snapshot requirements know only a loss confirmation from a person. | A: force is a loss confirmation, and only a person can give it. B: force is a different permission, and T16 and SNP-18 get an exception. | A |
| 5 | SUP-14, SNP-18, item 68 | SUP-14 completes a removal before the replacement starts. If the snapshot fails, item 68 recommends a new workspace, and the old workspace stays. | A: SUP-14 applies always, and the task waits for the person. B: SUP-14 gets an exception for a failed snapshot. | B |
| 8 | LFC-17, SUP-12, SUP-15 | LFC-17 continues an interrupted start. SUP-15 does not tell if this is a new attempt. | A: the same attempt continues. B: each continued start is a new attempt. | A |

These contradictions are settled, and their numbers stay out of use.

- Item 1: adoption makes only a record, and a takeover gives control. Refer to T2, T3, STO-37 and STO-40.
- Item 3: a container can run in the state `error` after a failed removal. Refer to table 1 of `target/lifecycle.md` and to T13.
- Item 6: `README.md` tells when a target requirement replaces an as-built requirement.
- Item 7: only the owner changes the containers of a workspace, also during reconciliation. Refer to STO-33.

## 2. Subjects that no specification includes

| Subject | Specification that refers to the subject |
| --- | --- |
| The local listener that opens a forwarded port on the machine of the person | `as-built/transport.md`, `as-built/preview.md` |
| The serial devices that use `device.open` | `as-built/transport.md` |
| The assessment containers | `as-built/isolation.md` |
| The screenshot editor, except for PRV-34 and PRV-35 | `as-built/preview.md` |
| The record of a harness and how the controller reads it | `as-built/chat.md` |
| The text format of messages and steps in the chat | `as-built/chat.md` |
| The search and the Timeline view | `as-built/chat.md` |
| The state of an agent in its harness, for example `working` or `idle` | `target/lifecycle.md` |
| The words and signs for the states of workspaces and hosts in the window | `target/lifecycle.md`, `target/engine-results.md` |

## 3. Open items for the project owner

### `as-built/isolation.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 9 | The audit cannot identify the seccomp profile. | None | None |
| 10 | Which parent references in the repository volume can each workspace read? | None | None |
| 11 | Is a new supervisor report necessary for the second audit? | Use the first report again, or get a new report. | None |

### `as-built/egress.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 12 | Which network properties must the controller examine before it uses a network again? | None | None |
| 13 | How can the controller keep access if the replacement of the gate fails? | None | None |
| 14 | Which IPv6 ranges must the proxy exclude after normalization? | None | None |

### `as-built/transport.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 15 | The limit of commands does not include all commands on a connection. | Apply the limit to one transport object, or to the host. | None |
| 16 | The wait for a free slot has no limit. | None | None |
| 17 | A stopped command can continue on the host. | None | None |
| 18 | The control socket folder is possibly not private. | None | None |
| 19 | A terminal client can get no message when a link closes. | None | None |
| 20 | The documentation and the code disagree about the 1 MiB limit. | Correct `docs/ARCHITECTURE.md`, or change the code. | None |

### `as-built/components.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 21 | A second controller removes the rooms and assessment containers of the first controller. | None | None |
| 22 | The server has no process-level error handler. | None | None |
| 23 | An empty token file sets authentication to off. | None | None |

The first open item of that file is about two controllers and the owner. STO-30 to STO-40 give the target behavior.

### `as-built/delivery.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 24 | The detection of a harness prompt depends on the screen text of Claude Code. | None | None |
| 25 | A failure between the record write and Enter leaves a delivery record for text without Enter. | None | None |
| 26 | An earlier line of output can match the end of text without Enter. | None | None |

### `as-built/logins.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 27 | The controller sends the Google refresh token to Gemini CLI. | None | None |
| 28 | A change to the login policy of a host does not clear tokens from active processes. | None | None |
| 29 | A new access token can expire up to 60 seconds before the current token. | None | None |

### `as-built/testing.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 30 | Which tests must a CI system run? | The unit suite, the end-to-end suite, the type check, or a combination. | None |
| 31 | The test at `tests/e2e/lifecycle.test.ts:647` cannot pass. This conclusion comes from the code. | None | None |
| 32 | The lifecycle tests share workspaces, and one failure can cause others. | None | None |
| 33 | The unit suite reads the git configuration in the home folder. | None | None |
| 34 | The status page says that there is no chat view and no element selection. The product has the two functions. | None | None |
| 35 | The status page says that the end-to-end tests pass, but gives no date. | None | None |
| 36 | The end-to-end suites do not remove their temporary home directories. | None | None |

### `as-built/chat.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 37 | No test shows the scroll behavior in a browser. | Add a browser test, or accept the unit tests. | None |

### `as-built/preview.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 38 | The cookies of `localhost` go to the workspace server. | Remove the cookies in the preview proxy, or use a different host name for each preview. | None |
| 39 | A pick with the arrow keys gives no feedback to a screen reader. | None | None |
| 40 | No test shows PRV-12 for the script. | None | None |

### `target/engine-results.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 41 | The result of an unknown error text with an exit code that is not 0 | A: failure. B: not known. | B |
| 42 | The check interval | A: 45 seconds for the host check and the list. B: a longer interval for the list. | A |
| 43 | A forced removal when a command gives failure or not known | A: delete the record, keep a list of the objects, and remove them later. B: keep the record in the state `error`. C: delete the record only. | A |
| 44 | A host that answers `version` but gives no container list | A: the state `online` with a warning. B: a new host state. | A |
| 45 | The words for the three results in the clients | None | None |

### `target/lifecycle.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 46 | A main container that ends by itself | A: it stays `stopped`. B: the controller starts it again, a maximum of N times. | A |
| 47 | A container that runs for a `stopped` workspace | A: the controller connects, and the state becomes `running`. B: the controller stops the container. | A |
| 48 | An adopted workspace without an agent terminal | A: the controller starts no agent. B: the controller starts the agent, if it is the owner. | A |
| 49 | A removal that the end of the controller interrupts | A: the next controller continues the removal. B: the next controller shows `error` and waits for a person. | A |
| 50 | A step of a start that gives not known | A: it is a failed step. B: the controller waits for the host and continues. | A |
| 51 | The archived mark | A: a mark. B: a seventh stored state. | A |
| 52 | The name of the state `stopping` in the window | None | None |
| 53 | The time limits of LFC-28 and LFC-38 | 1 second and 8 seconds, or different values. | None |

### `target/store.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 54 | The write block limit | 5, 10 or 50 milliseconds. | 10 milliseconds |
| 55 | The write time limit | 5 or 30 seconds. | 5 seconds |
| 56 | A loss of power | A: a confirmed change stays. B: the last changes can disappear, and writes are faster. | A, if writes do not block the controller |
| 57 | The type of ownership | A: an owner until a takeover. B: a lease. | A |
| 58 | The location of the controller identifier | A: only the store. B: also a second file. | B |
| 59 | A takeover from a connected owner | A: refuse it. B: show the condition and let the person continue. | B |
| 60 | The quantity in one takeover | A: one workspace. B: also all workspaces of one owner. | B |
| 61 | The permission to publish after a recovery | A: `ask`, or `deny` if the data on the host says this. B: ask the person during the takeover. | A |
| 62 | The number of copies of the store | The last copy, three copies, or all copies. | Three copies |

### `target/snapshot.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 63 | Nested repositories | A: save files and commits. B: save only files. C: report them. | A, and C if they are not readable |
| 64 | Ignored files | A: report them. B: save them below a size limit. C: wait for a loss confirmation. | A |
| 65 | The large-file limit | A: no limit. B: 100 megabytes. C: 1 gigabyte. | C |
| 66 | Unreadable files | A: report them. B: first try to get the permission. | A |
| 67 | Other branches and stashes | A: save them. B: report them. | A |
| 68 | A failed snapshot after a task ends | A: the task waits. B: the task continues in a new workspace. | B |
| 69 | The time for which the mirror keeps saved work | A: until a person deletes it. B: 90 days. | A, with a list of sizes |
| 70 | Work in other volumes | A: exclude it and document this. B: report the size before a removal. | B |
| 71 | The recovery of saved work | A: a person uses git. B: a command makes a new workspace. | B |

### `target/supervision.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 72 | The start limit | 30 starts, or a different limit. | 30 starts |
| 73 | The place when the loss of a host is not certain | Keep it, or release it after a delay. | Keep it |
| 74 | Work after a usage limit | Continue automatically, or wait for approval. | Continue automatically |
| 75 | Acceptance after absent or failed tests | Block it, or permit an exception. | Block it, with exceptions that the person records |
| 76 | The number of orchestrators | One for each project, or one for each goal. | One for each goal |

### `target/orchestrator-guide.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 77 | The maximum length of the guide | 1000 or 1500 words. | 1500 words |
| 78 | Small fixes | Agents do all fixes, or the orchestrator does small fixes. | Agents do all fixes, except merge conflicts |
| 79 | The procedures that move into skills | Only the assessment of public skills, or all specialist procedures. | All specialist procedures |
| 80 | The models for the evaluation | All supported models, or a representative set. | One model for each harness |
| 81 | The number of trials for each scenario and model | Three or ten. | Ten |
| 82 | The necessary success | Every trial, or a minimum fraction. | Nine of ten trials, with no unauthorized publication |

### `target/client-state.md`

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 83 | The reference workload | 60 workspaces, 240 tasks and 2 windows, or 120 workspaces, 480 tasks and 4 windows. | The first option |
| 84 | The byte limit and the time limits for CLS-38 and CLS-39 | The recommended values, or values from a baseline test. | 100 KiB per second, 250 ms to display, 100 ms to feedback |
| 85 | The display budget and the limit for output that waits | The recommended values, or values from measurements. | 4 ms per display frame, less than 256 KiB |
| 86 | The retry intervals | A fixed interval, or a delay that increases to a limit. | 1, 2, 4, 8, then 10 seconds |
| 87 | The time limit to detect a silent connection | 15 seconds, or a longer limit. | 15 seconds |
| 88 | The recovery method | A full state after each loss, or a limited history of updates. | A limited history |
| 89 | How the window finds changes to open files | Notices for each file, or periodic checks. | Notices, with periodic checks where necessary |
| 90 | The time limit for a new read of a file | 2 seconds for a visible tab and 10 seconds for a hidden tab, or one limit. | The two limits |
