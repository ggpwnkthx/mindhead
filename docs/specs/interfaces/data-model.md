# Data model

Domain: Interfaces
Identifier: DAT

## 1. Purpose

The controller needs stable identities across host failures and name changes.
A person needs to trace a task to its work even after removal.

## 2. Scope

This specification gives the logical records and the engine metadata.
STO-1 to STO-23 of Store cover durability and bad records. STO-30 to STO-43 of Store cover ownership.

Lifecycle covers state transitions. Snapshot covers saved work. Logins covers credential protection.
No specification fixes the physical tables of the database.

## 3. Terms

| Term | Definition |
| --- | --- |
| store | The database in which the controller keeps its records. |
| record | One item in the store, with a kind and an identifier. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| controller identifier | The value that identifies one controller and its store. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| owner | The one controller that has permission to control a workspace. |
| ownership record | The data on the host that contains the controller identifier of the owner. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| workspace | The containers, the volumes and the network of one agent. |
| project | A repository source and the settings for the workspaces that use it. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| attempt | One start of an agent for a task, also if the start fails. |
| dependency | A task that must be `done` before a different task can start. |
| queue entry | One message in a message queue, with its position and delivery data. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| delivery record | The list of delivery identifiers, their times and their submission states in the workspace. |
| report | The message in which an agent gives its result. |
| revision | A value that identifies a version of the state. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| login | A credential for an account, or a set of credential files for a project. |
| credential revision | A value that identifies a version of a login copy. |
| provider | A service with an account or a key that a harness can use. |
| skill | A separate set of instructions and files for a specific operation. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| saved work | A snapshot that is in the mirror. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| forward | The local port that leads to a port of a workspace. |
| preview | The part of the window that shows a port of a workspace. |
| volume | A file system that the engine manages and keeps when a container stops. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| nested engine | The rootless Podman service of one workspace. |
| room | A temporary container for sign-in or renewal. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| SSH | Secure Shell, a protocol for access to a remote machine. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| label | A name and a value that the engine keeps on a container. |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. |
| goal | The result that the person wants for a project. |
| turn | The work of an agent in response to one input. |
| repository | The git repository of the workspace, in `/workspace`. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| task queue | The tasks that wait for a start. |
| conversation | The history that a harness keeps and can continue after a new start. |
| credential | Data that gives a program access to a service. |
| engine container | The container of a workspace that runs the nested engine. |
| control character | A character that can change how a terminal or display shows text. |

## 4. Concepts

### Identity

A record key combines its kind and identifier. A reference uses the key of another record.
A name is a display value. A position identifies a place in a list. Neither permanently identifies an object.

Some records use a composite key. For example, two branches of one orchestrator can each have a pull request.

The controller assigns new short identifiers of 10 hexadecimal digits from `0-9` and `a-f`.
Discovery accepts the wider range in CMP-32 of Components.
A collision can occur even with random identifiers. A reservation gives only one creation the right to use a key.
A revision identifies a particular version of a record. An operation identifier connects an intention with its outcome.

| Value | Form | Uniqueness |
| --- | --- | --- |
| Local host identifier | `local` | One per store |
| Remote host, project, workspace or task identifier at creation | Short identifier | Per kind in the store |
| Project or workspace identifier at discovery | 6 to 32 characters from `a-z` and `0-9` | Per kind in the store |
| Workspace name | 1 to 40 characters from `a-z`, `0-9` and `-`. No adjacent or outer hyphens. | All workspaces in the store |
| Task name | Same form as a workspace name | Active names in one project under SUP-8 and SUP-9 of Supervision |
| Project or host name | Nonempty text without control characters. Open item 1 gives limits. | Per kind in the store |
| Library skill name | 1 to 64 characters from `a-z`, `0-9` and `-`. No initial hyphen. | In the library |
| Public skill | `owner/repo/name`, at most 512 characters | Per repository revision |
| Custom provider identifier | 1 to 31 characters from `a-z`, `0-9` and `-`. No initial hyphen. | Among providers |
| Branch at discovery | At most 201 characters under CMP-32 of Components | Per repository |

A proposed workspace name can start with words of the task prompt.
Conversion to lowercase and replacement of separators by single hyphens give the base name.
A numeric suffix such as `-2` distinguishes a duplicate. The suffix takes space in the limit.

### Controller records

The controller is the sole writer for every row in this table.
The window and supervisor submit requests or observations. A supervisor observation can change without a change to the stored intention.
The controller keeps credential metadata apart from private values under LGN-1 to LGN-3 of Logins.

| Kind | Key or relation | Contents |
| --- | --- | --- |
| Host | Local or remote host identifier | Name and engine choice. SSH target and login permission for a remote host. |
| Project | Project identifier | Repository source and default host. Agent defaults and access policies. |
| Workspace | One host and one project | Branch and base commit. Harness and role. Stored state and start progress. Parent workspace if applicable. |
| Goal | Project and orchestrator | Active instructions and progress outside the conversation |
| Task | Project and task identifier | Prompt and status. Dependency references separate from reasons. Current attempt if any. |
| Attempt | Task and attempt number | Selected resources and start result. Workspace reference if creation reached that step. |
| Task history | Task and event identifier | Time and actor with the change or evidence |
| Removal record | Former workspace identifier | Prior name and state. Actor and reason with time. Task and recovery details if applicable. |
| Operation | Operation identifier | Target and intended effect. Outcome or unresolved status. |
| Queue entry | Workspace and entry identifier | Text and source. Position and priority. Delivery identifier and submission status. |
| Agent message | Recipient workspace and message identifier | Text and time with a delivery group for combined notices |
| Inbox item | Source workspace and recipient | Question or report. Publication or skill request. Answer and delivery times where applicable. |
| Conversation history | Workspace and turn | Submitted messages and final words with their sources |
| Review note | Workspace and file version | Path and line with side of the difference. Comment and delivery time. |
| Test run | Workspace and run identifier | Command and candidate revision. Progress or outcome with evidence. |
| Pull request | Workspace and branch | Remote number and address with last known state |
| Forward | Workspace and remote port | Local port and desired access |
| Preview | Workspace and port | Last selected address |
| Device | Device identifier | Local path and port. Project or workspace grants. |
| Login | Provider or named credential set | Scope and credential revision with a reference to private data |
| Secret | Global or project scope and name | Reference to a private value |
| Usage | Provider | Service observations and times with preference |
| Skill repository | Repository identity | Pinned revision and project grants |
| Library skill | Library name | Files and execution permissions with distribution scope |
| Skill decision and retained copy | Project and exact content | Approval status and the approved files |
| Assessment and assessment request | Exact content | Examiner and progress or result |
| Template | Name and scope | Prompt text with parameters |
| Saved command | Name and scope | Shell text for explicit execution |
| Schedule | Project and schedule identifier | Prompt and agent choice. Enabled state and run times. |
| Setting | Setting name | Controller preference or policy value |

A removal replaces live relations with historical evidence. A removal record has its own lifetime.
STO-9 and STO-10 of Store give the transaction. SNP-27 and SNP-28 of Snapshot give the recovery fields.
An unresolved reference to a live object differs from an explicit historical reference.

### Engine labels

An engine keeps name and value pairs on objects. Labels support discovery even if the controller loses its local records.
A label is a claim about identity. The separate ownership record under STO-31 of Store establishes control.

| Label | Objects | Purpose |
| --- | --- | --- |
| `mindhead.managed=1` | All Mindhead containers, volumes and networks | Select managed objects |
| `mindhead.workspace` | Dedicated containers, volumes and network | Join objects of one workspace by identifier |
| `mindhead.project` | Workspace objects and shared repository volume | Identify the project by identifier |
| `mindhead.role` | Containers | Distinguish `workspace`, `engine`, `egress`, `helper` and `room` |
| `mindhead.role` | Shared outlet network or room network | Identify `egress` or `room` |
| `mindhead.config` | Main container | Discovery data under CMP-28 and CMP-29 of Components |
| `mindhead.subnet` | Networks | Identify the allocated address range |
| `mindhead.room` | Sign-in container and network | Identify the temporary room |
| `mindhead.renews` | Renewal room and network | Identify the provider for renewal |
| `mindhead.assessment` | Assessment container and network | Identify the temporary assessment |

The main container and dedicated network use `mindhead-<id>` in separate engine name spaces.
The gate adds `-gate`. The engine container adds `-engine`.
A helper transfers project data. The role `room` also identifies an assessment container.

A later rename changes no engine identifier. CMP-35 of Components gives the source of a newer name.

### Files on the host

| Volume | Location and contents | Authority for changes |
| --- | --- | --- |
| `mindhead-<id>-code` | `/workspace` with repository files and git data. Checkpoint references stay here. | Workspace programs edit files. The supervisor controls checkpoint references. |
| `mindhead-<id>-home` | `/home/agent` with personal files and harness history | Agent programs control their own files. Each harness controls its conversation. |
| Same home volume | Delivery record and test history. Login and skill copies with revision data. | Supervisor for managed data. A harness can change its own credential copy under LGN-4 of Logins. |
| `mindhead-<id>-engine` | `/storage` with nested images and container data | Nested engine |
| `mindhead-repo-<project id>` | `/mindhead/repo` with project commits | Controller through a helper on that host |

ISO-12 and ISO-13 of Containers give the main mounts. NST-8 to NST-10 of Nested engine give the engine mounts.
These files have a different lifetime from the mirror on the machine of the person.
A stop keeps the volumes. A removal deletes dedicated volumes.
An edit to a distributed copy gives no authority to change its source.

## 5. Requirements

### Identity

- **DAT-1** The controller must apply the identity table at creation and refuse explicit identifiers outside its limits.
- **DAT-2** The controller must reserve each new record key before use without replacement of an earlier object.
- **DAT-3** The controller must keep object identifiers stable across renames and restarts.
- **DAT-4** The controller must keep generated names in range after it adds a suffix.
- **DAT-5** The controller must refuse an empty name after conversion of an explicit task name.
- **DAT-6** The controller must preserve separate components of a composite key without ambiguous joins.
- **DAT-7** The controller must reserve former workspace identifiers for the lifetime of their historical references.

### Relations and authority

- **DAT-8** The controller must restrict record writes to its own process for all kinds in section 4.
- **DAT-9** The controller must preserve the relations and data of each applicable row in the controller table.
- **DAT-10** The controller must refuse a new workspace record unless it identifies exactly one valid host and one valid project.
- **DAT-11** The controller must link tasks to attempts by identifier independently of workspace names.
- **DAT-12** The controller must save reasons for a task separately from dependency identifiers.
- **DAT-13** The controller must keep each position in the message queue unique per workspace and revision.
- **DAT-14** The controller must retain the source of external text separately from executable actions.
- **DAT-15** The controller must change a record revision on each effective change and identify deletions by key and revision.
- **DAT-16** The controller must separate approval by project and content from assessment by content.
- **DAT-17** The controller must exclude credential values from ordinary records and references.
- **DAT-18** The controller must keep prior observations separate from unknown current values.
- **DAT-19** After removal, the controller must link retained task history to the removal record instead of a live workspace.

### Labels

- **DAT-20** The controller must apply the engine table to each new object under CMP-28 and CMP-29 of Components.
- **DAT-21** The controller must use the object names in section 4 independently of display names.
- **DAT-22** The controller must exclude secrets and credentials from all engine labels.
- **DAT-23** The controller must refuse destructive action on objects with inconsistent identity labels.
- **DAT-24** The controller must not infer authority from a label alone.
- **DAT-25** The controller must keep a shared repository volume during removal if another workspace still uses it.

### Volume contents

- **DAT-26** The controller must select the repository volume by project and host for the mount at `/mindhead/repo`.
- **DAT-27** The supervisor must keep managed files in the listed volumes across container replacement.
- **DAT-28** The controller must restrict changes to shared project commits to its helper.
- **DAT-29** The supervisor must separate managed revisions from edits to distributed files.

## 6. Verification

Use two projects on two hosts. Give each project two workspaces.
Use a temporary engine and store for collision and fault procedures.

| Requirement | Procedure |
| --- | --- |
| DAT-1 | Create each kind at both length limits. Expect valid values. Exceed each limit. Expect refusal for explicit identifiers. |
| DAT-2 | Force simultaneous creations with the same random value. Expect different keys or refusal without overwrite. |
| DAT-3 | Rename a workspace and its host. Restart the controller. Expect unchanged keys and references. |
| DAT-4 | Create two workspaces from the same 40 character name. Expect distinct valid names with the suffix inside the limit. |
| DAT-5 | Request a task with punctuation alone. Expect refusal before a start. |
| DAT-6 | Use branches with slashes and similar prefixes. Expect distinct pull requests after reload. |
| DAT-7 | Remove a workspace. Force its identifier on a new one. Expect no reuse. |
| DAT-8 | Request each change from a client. Expect only controller writes. Attempt a direct supervisor write. Expect no change. |
| DAT-9 | Populate each row with distinct values. Reload the store. Compare fields and linked objects with that row. |
| DAT-10 | Omit each parent separately. Expect refusal. Specify two hosts. Expect refusal. |
| DAT-11 | Retry with a different workspace name. Expect two distinct attempts under the same task. |
| DAT-12 | Name a prior task as a reason alone. Expect its identifier in the history without a dependency. |
| DAT-13 | Move two entries concurrently. Expect unique positions after each change. Repeat in another workspace. Expect independent positions. |
| DAT-14 | Insert a shell command in a report and skill description. Expect source data without execution. |
| DAT-15 | Edit one note. Delete it. Expect two successive changes for its key only. |
| DAT-16 | Approve one revision in one project. Expect no grant for another project or revision with the same assessment. |
| DAT-17 | Set distinct credentials. Examine ordinary records and keys. Expect no credential values. |
| DAT-18 | Break a provider query. Expect the dated value and an unknown current result. |
| DAT-19 | Remove a task workspace. Follow its history. Expect the former identifier and recovery evidence without a live link. |
| DAT-20 | Create each object type. Read engine metadata. Expect every applicable pair. |
| DAT-21 | Create a workspace with a nested engine. Rename it. Expect the stated names with the original identifier. |
| DAT-22 | Create a project with a login and secret. Examine all labels. Expect neither value. |
| DAT-23 | Change a volume project label. Request removal. Expect no deletion and one notice with cause and remedy. |
| DAT-24 | Copy valid labels to an unrelated object. Request deletion. Expect no deletion without independent ownership evidence. |
| DAT-25 | Remove one of two workspaces on one host. Expect the other to retain project access. |
| DAT-26 | Start two projects on two hosts. Expect a distinct repository volume at `/mindhead/repo` per project and host. |
| DAT-27 | Make a checkpoint and a test run. Replace the containers. Expect both histories and delivery data. |
| DAT-28 | Try to write from two workspaces. Expect refusal. Refresh through the helper. Expect both to see the new commit. |
| DAT-29 | Edit a skill copy. Compare it with the recorded revision. Expect a local difference without a library change. |

## 7. Open items

1. **Host and project names.** Options are 64 or 128 characters. Recommend 128 characters with uniqueness independent of case.
2. **Removal history.** Options are permanent records or expiry with the last historical reference. Recommend permanent records until explicit deletion by a person.
3. **Other generated identifiers.** Options are short identifiers or 32 hexadecimal digits for new message and operation identifiers. Recommend 32 digits to reduce collisions.
