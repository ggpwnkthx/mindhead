# Open items

This file lists the decisions that the specifications need.
Section 7 of each specification gives the full text of its open items.
A number in this file does not change. When a decision closes an item, remove the item and do not use its number again.
A new item gets the next free number, which is 97.

## 1. Contradictions between specifications

These contradictions are not settled. A person must decide.

| Number | Requirements | Contradiction | Options | Recommendation | Full text |
| --- | --- | --- | --- | --- | --- |
| 2 | LFC-28, T14, SNP-23, SNP-24 | A removal command can come during a start. T14 occurs only after a snapshot or a loss confirmation. No requirement tells what occurs to the start before T14. | A: the controller ends the start, then the supervisor makes the snapshot. B: if the agent did not start, no snapshot is necessary, and SNP-24 gets an exception. C: a new stored state shows that a snapshot is in progress. | B | Lifecycle |
| 4 | ENG-20, T16, SNP-18, SNP-19, SNP-21 | ENG-20 has an exception for a forced removal. T16 has no exception. The snapshot requirements know only a loss confirmation from a person. | A: force is a loss confirmation, and only a person can give it. B: force is a different permission, and T16 and SNP-18 get an exception. | A | Snapshot |
| 5 | SUP-14, SNP-18, item 68 | SUP-14 completes a removal before the replacement starts. If the snapshot fails, SNP-18 keeps the old workspace until a person answers. The two requirements then stop the task. | A: SUP-14 applies always, and the task waits for the person. B: SUP-14 gets an exception for a failed snapshot. | B | Snapshot |
| 8 | LFC-17, SUP-12, SUP-15 | LFC-17 continues an interrupted start. SUP-15 does not tell if this is a new attempt. | A: the same attempt continues. B: each start that continues is a new attempt. | A | Lifecycle |
| 95 | EGR-44, LFC-2, LFC-7, LFC-8 | EGR-44 does not permit the state `running` after a failed gate replacement without a route. Table 3 of Lifecycle has no transition for this failure. | A: a gate replacement is a restart. B: table 3 gets a transition from `running` to `error`. C: the state stays `running`, and the clients show the network failure separately. | C | Network access |
| 96 | T2, LFC-8, CMP-36 | The controller opens no link to an adopted workspace. LFC-8 then gives `unreachable`, although the main container runs. | A: LFC-8 applies only to a workspace that the controller controls. B: LFC-8 applies always. C: the controller opens a link that only reads. | A | Lifecycle |

T2, T14 and T16 are transitions in table 3 of Lifecycle.

## 2. Subjects that no specification includes

| Subject | Specifications that refer to the subject |
| --- | --- |
| The local listener that opens a forwarded port on the machine of the person | Transport, Preview |
| The serial devices that use `device.open` | Transport |
| The results of the git commands that move commits through `exec -i` | Engine results |
| The assessment of a skill and the assessment containers, except for CMP-39, TST-18 and TST-19 | Containers, Components, Tests |
| The screenshot editor, except for PRV-34 and PRV-35 | Preview |
| The record of a harness and how the controller reads it | Chat |
| The text format of messages and steps in the chat | Chat |
| The search and the Timeline view | Chat |
| The state of an agent in its harness, for example `working` or `idle` | Lifecycle |
| The signs, for example a color, for the states of workspaces in the window | Lifecycle |
| The decision to put a workspace into a newer image | Lifecycle |
| The permission of a person to publish a branch, except for the test in TST-16 | Snapshot |

## 3. Open items for the project owner

The contradictions of section 1 are not in these tables again.
Components, Nested engine and Chat have no open items.

### Isolation

#### Containers

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 10 | The git references that a workspace can read in the shared volume of a project | A: all references of the project. B: only the references that the checkout needs. | B |
| 11 | The supervisor report for the second audit | A: use the first report again. B: get a new report. | B |

#### Network access

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 14 | The IPv6 ranges that the proxy refuses | A: only the ranges in EGR-30 and EGR-31. B: accept only `2000::/3` with three exclusions, and apply the IPv4 checks to all mapped forms. | B |

### Hosts

#### Transport

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 15 | The git commands on slot 0, which TRN-19 does not count | A: the limit of 7 includes them. B: git gets its own slot. C: git stays on slot 0, with a limit of 3 for each host. | C |
| 16 | The value of the wait limit | A: 30 seconds for each command. B: the time limit of the command includes the wait. | A |
| 17 | A stopped command that continues on the host | A: accept this, and read the object before the next command. B: set a time limit on the host also. | A |

#### Engine results

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 41 | The result of an unknown error text with an exit code that is not 0 | A: failure. B: not known. | B |
| 42 | The check interval | A: 45 seconds for `version` and the list. B: a longer interval for the list. | A |
| 43 | A forced removal when a command gives failure or not known | A: delete the record, keep a list of the objects, and remove them later. B: keep the record in the state `error`. C: delete the record only. | A |
| 44 | A host that answers `version` but gives no container list | A: the state `online` with a warning. B: a new host state. | A |
| 45 | The words for a not-known value in the clients. Decide this together with item 91. | A: the words "not known" and then the cause. B: a different sentence for each cause. | A |

### Workspaces

#### Lifecycle

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 46 | A main container that ends by itself | A: it stays `stopped`. B: the controller starts it again, a maximum of N times. | A |
| 47 | A container that runs for a `stopped` workspace | A: the controller connects, and the state becomes `running`. B: the controller stops the container. | A |
| 48 | An adopted workspace without an agent terminal | A: the controller starts no agent. B: the controller starts the agent, if it is the owner. | A |
| 49 | A removal that the end of the controller interrupts | A: the next controller continues the removal. B: the next controller shows `error` and waits for a person. | A |
| 50 | A step of a start that gives not known | A: it is a failed step. B: the controller waits for the host and continues. | A |
| 51 | The archived mark | A: a mark. B: a seventh stored state. | A |
| 52 | The state `stopping` in the window | A: a state with its own name and sign. B: the state before the stop, with the detail "Stopping". | A |
| 53 | The time limits of LFC-28 and LFC-38 | A: 1 second and 8 seconds. B: different values, after measurements. | A |

#### Snapshot

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 63 | Nested repositories | A: save files and commits. B: save only files. C: report them. | A, and C if they are not readable |
| 64 | Ignored files | A: report them. B: save them below a size limit. C: wait for a loss confirmation. | A |
| 65 | The large-file limit | A: no limit. B: 100 megabytes. C: 1 gigabyte. | C |
| 66 | Unreadable files | A: report them. B: first try to get the permission. | A |
| 67 | Other branches and stashes | A: save them. B: report them. | A |
| 68 | A failed snapshot when a task needs a new workspace. Item 5 is the same decision. | A: the task waits. B: the task continues in a new workspace. | B |
| 69 | The time for which the mirror keeps saved work | A: until a person deletes it. B: 90 days. | A, with a list of sizes |
| 70 | Work in other volumes | A: exclude it and document this. B: report the size before a removal. | B |
| 71 | The recovery of saved work | A: a person uses git. B: a command makes a new workspace. | B |
| 94 | The snapshot of a workspace in the state `error` | A: the controller starts the main container for the snapshot, unless the audit failed. B: the snapshot fails, and the person decides. | A |

### Controller

#### Store

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 54 | The write block limit | 5, 10 or 50 milliseconds. | 10 milliseconds |
| 55 | The write time limit | 5 or 30 seconds. | 5 seconds |
| 56 | A loss of power | A: a confirmed change stays. B: the last changes can disappear, and writes are faster. | A, if the writes obey the write block limit |
| 57 | The type of ownership | A: an owner until a takeover. B: a lease. | A |
| 58 | The location of the controller identifier | A: only the store. B: also a separate private file. | B, with a rule against two controllers with the same identifier |
| 59 | A takeover from a connected owner | A: refuse it. B: show the condition and let the person continue. | B |
| 60 | The quantity in one takeover | A: one workspace. B: also all workspaces of one owner. | B |
| 61 | The permission to publish after a recovery | A: `ask`, or `deny` if the data on the host gives this. B: ask the person during the takeover. | A |
| 62 | The number of copies of the store | The last copy, three copies, or all copies. | Three copies |

### Agents

#### Delivery

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 24 | The detection of a harness prompt of Claude Code | A: keep the check of the screen. B: use prompt events of the harness, if they include all its prompts. | A, until the events include all prompts |

#### Logins

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 27 | The Google refresh token for Gemini CLI | A: send it to Gemini CLI. B: keep it in the controller and renew the access in a room. | B, if Gemini CLI accepts new access tokens without a refresh token |

### Orchestration

#### Supervision

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 72 | The start limit | 30 starts, or a different limit. | 30 starts |
| 73 | The place when the loss of a host is not certain | Keep it, or release it after a delay. | Keep it |
| 74 | Work after a usage limit | Continue automatically, or wait for approval. | Continue automatically |
| 75 | Acceptance after absent or failed tests | Block it, or permit an exception. | Block it, with exceptions that the person records |
| 76 | The number of orchestrators | One for each project, or one for each goal. | One for each goal |

#### Orchestrator guide

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 77 | The maximum length of the guide | 1000 or 1500 words. | 1500 words |
| 78 | Small fixes | Agents do all fixes, or the orchestrator does small fixes. | Agents do all fixes, except merge conflicts |
| 79 | The procedures that move into skills | Only the assessment of public skills, or all specialist procedures. | All specialist procedures |
| 80 | The models for the evaluation | All supported models, or a representative set. | One model for each harness |
| 81 | The number of trials for each scenario and model | Three or ten. | Ten |
| 82 | The necessary success | Every trial, or a minimum fraction. | Nine of ten trials, with no unauthorized publication |

### Window

#### Client state

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 83 | The reference workload | 60 workspaces, 240 tasks and 2 windows, or 120 workspaces, 480 tasks and 4 windows. | The first option |
| 84 | The byte limit and the time limits for CLS-38 and CLS-39 | The recommended values, or larger values after measurements. | 100 KiB per second, 250 ms to display, 100 ms to feedback |
| 85 | The display budget and the limit for output that waits | The recommended values, or values from measurements. | 4 ms per display frame and 256 KiB for each terminal view |
| 86 | The retry intervals | A fixed interval, or a delay that increases to a limit. | 1, 2, 4, 8, then 10 seconds |
| 87 | The time limit to detect a silent connection | 15 seconds, or a longer limit. | 15 seconds |
| 88 | The recovery method | A full state after each loss, or a limited history of updates. | A limited history |
| 89 | How the window finds changes to open files | Notices for each file, or periodic checks. | Notices, with periodic checks where necessary |
| 90 | The time limit for a new read of a file | 2 seconds for a visible tab and 10 seconds for a hidden tab, or one limit. | The two limits |
| 91 | The words for the states of workspaces and hosts. Decide this together with item 45. | A: short words for a person, for example "Setting up". B: the names of the states. | A |

#### Preview

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 38 | The method that keeps the cookies of other sites out of a preview | A: a different host name for each preview. B: the preview proxy removes the `Cookie` header. C: the preview proxy passes only the cookies that the workspace server set. | A, and C for browsers that cannot resolve the names |

### Quality

#### Tests

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 30 | The start of the end-to-end suites and the screen reader suite in an automatic run | A: never. B: the end-to-end suite before each release, and the screen reader suite when a person starts it. C: both suites for each change. | B |
| 92 | The digest of the operating system image | A: use the tag. B: pin the digest and change it in each release. | A, and the status page tells this |
| 93 | The hash of a new harness version | A: trust the integrity value of the registry. B: pin the version and the hash in each release. | A |

## 4. Numbers that are out of use

A requirement or a rule closed each of these items.

| Number | Item | Decision |
| --- | --- | --- |
| 1 | Adoption and control | T2, T3, STO-37, STO-40, STO-41 and STO-43 |
| 3 | A container that runs in the state `error` | Table 1 of Lifecycle, T13 and LFC-32 |
| 6 | Two groups of specifications | There is only one group. |
| 7 | Reconciliation by a controller that is not the owner | STO-33 |
| 9 | The identity of the seccomp profile | ISO-40 |
| 12 | The network properties before network reuse | EGR-41 and EGR-42 |
| 13 | A failed gate replacement. Item 95 stays open. | EGR-43 |
| 18 | The directory of the control sockets | TRN-54 and TRN-55 |
| 19 | The message to a terminal client when a link closes | TRN-57 |
| 20 | The limit of 1 MiB | TRN-46 |
| 21 | The rooms of a different controller | CMP-39 |
| 22 | An error in one request | CMP-38 |
| 23 | An empty server token | CMP-37 |
| 25 | An attempt without a confirmed `Enter` | DLV-41, DLV-43 and DLV-44 |
| 26 | Old output that looks like previous text | DLV-42 |
| 28 | A change to the login policy of a host | LGN-40 and LGN-42 |
| 29 | A new access token that expires earlier | LGN-41 |
| 31, 32 | End-to-end tests that depend on each other | TST-39 |
| 33 | The git configuration of the developer | TST-37 |
| 34 | Incorrect statements on the status page | TST-50 |
| 35 | Test results without a date | TST-49 |
| 36 | Temporary directories that stay | TST-41 |
| 37 | The scroll behavior in a browser | TST-38 |
| 39 | A pick with the arrow keys and a screen reader | PRV-36 |
| 40 | The verification of PRV-12 | Section 6 of Preview |
