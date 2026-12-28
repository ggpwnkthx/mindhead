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
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| nested engine | The rootless Podman service of one workspace. |
| room | A temporary container for sign-in or renewal. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| SSH | Secure Shell, a protocol for access to a remote machine. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| label | A name and a value that the engine keeps on a container. |
| goal | The result that the person wants for a project. |
| turn | The work of an agent in response to one input. |
| repository | The git repository of the workspace, in `/workspace`. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| conversation | The history that a harness keeps and can continue after a new start. |
| credential | Data that gives a program access to a service. |
| engine container | The container of a workspace that runs the nested engine. |
| control character | A character that can change how a terminal or display shows text. |
| assessment container | A temporary container for the assessment of a skill. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| Mindhead container | A container that has the label `mindhead.managed`. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| base commit | The commit from which the branch of a workspace starts. |
| run identifier | The value that identifies one agent run. |
| content revision | The SHA-256 hash of the paths, the contents and the executable marks of all files of a skill. |
| executable mark | The data that tells that a program can start a file directly. |
| test run | One execution of a test command in a workspace, with its result. |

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
| Project name | 1 to 100 characters without control characters, as table 1 of Projects tells | All projects in the store |
| Host name | Nonempty text without control characters. Open item 1 gives the limit. | All hosts in the store |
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
| Library skill | Library name | Files and executable marks with distribution scope |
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

- **DAT-1** The controller must refuse an identifier or a name that does not obey the identity table.
- **DAT-2** The controller must reserve each new record key before use and never replace a different record with it.
- **DAT-3** The controller must not change an identifier after a rename or a restart.
- **DAT-4** The controller must keep a name with a suffix in the limits of the identity table.
- **DAT-5** If a task name is empty after the conversion of its characters, the controller must refuse it.
- **DAT-6** The controller must keep the parts of a composite key separate.
- **DAT-7** The controller must not use the identifier of a removed workspace again when a record refers to it.

### Relations and authority

- **DAT-8** The controller must be the only component that writes the records of section 4.
- **DAT-9** The controller must keep the relations and the contents of each row in the table of the controller records.
- **DAT-10** The controller must refuse a new workspace record unless it names exactly one host and one project.
- **DAT-11** The controller must connect a task to its attempts by identifier and not by the name of a workspace.
- **DAT-12** The controller must keep the reasons for a task separate from its dependencies.
- **DAT-13** The controller must give each entry of a message queue a different position.
- **DAT-14** The controller must keep the source of each text from outside together with the text.
- **DAT-15** The controller must give a record a new revision for each change and for its deletion.
- **DAT-16** The controller must keep an approval for each project and an assessment for each content revision.
- **DAT-17** The controller must put a reference to a credential into a record, and never the credential.
- **DAT-18** If the controller cannot read a value again, it must keep the earlier value with its time and mark it.
- **DAT-19** After a removal, the controller must connect the task history to the removal record.

### Labels

- **DAT-20** The controller must put the labels of section 4 on each object that it makes on an engine.
- **DAT-21** The controller must make the names of engine objects from the identifier and not from the display name.
- **DAT-22** The controller must not put a secret or a credential into a label.
- **DAT-23** If the labels of an object do not agree with its identity, the controller must not remove the object.
- **DAT-24** The controller must not control a workspace only because of a label.
- **DAT-25** The controller must not remove a repository volume that a different workspace uses.

### Volume contents

- **DAT-26** The controller must mount the repository volume of the project at `/mindhead/repo`.
- **DAT-27** The supervisor must keep the files that it controls in the volumes of section 4, also after a restart.
- **DAT-28** The controller must change a repository volume only through its helper container.
- **DAT-29** The supervisor must keep the revision of each file that it gave separate from later changes to that file.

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
| DAT-13 | Move two entries at the same time. Expect unique positions after each change. Repeat in another workspace. Expect independent positions. |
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
| DAT-25 | Remove one of two workspaces on one host. Expect the other to keeps project access. |
| DAT-26 | Start two projects on two hosts. Expect a distinct repository volume at `/mindhead/repo` per project and host. |
| DAT-27 | Make a checkpoint and a test run. Replace the containers. Expect both histories and delivery data. |
| DAT-28 | Try to write from two workspaces. Expect refusal. Refresh through the helper. Expect both to see the new commit. |
| DAT-29 | Edit a skill copy. Compare it with the recorded revision. Expect a local difference without a library change. |

## 7. Open items

1. **The largest length of a host name.**
   - Option A: 64 characters.
   - Option B: 100 characters, the same as for a project name.
   - Recommendation: option B, without a difference between capital letters and small letters.
2. **The time for which the controller keeps a removal record.**
   - Option A: until a person deletes it.
   - Option B: until the last reference to it goes away.
   - Recommendation: option A.
3. **The form of identifiers for messages and operations.**
   - Option A: a short identifier.
   - Option B: 32 hexadecimal digits.
   - Recommendation: option B. Two identifiers are then not equal by accident.
