# Decisions for the domain Workspaces

This record gives each decision for Lifecycle, Snapshot, Git flow, Ports and Devices.
A number in the first column is a number of the open items. A number with `D-` is a number of the decisions.
"Recommendation" in the column of the basis is the recommendation of the open item.

## 1. Contradictions between specifications

The project owner gave these decisions.

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 2 | A removal command ends a start. With the agent-start mark `none`, no snapshot is necessary. With a different mark, the containers stop, and the removal continues with a snapshot run. | Project owner. Design rule 4. | T5, T9, T14, LFC-25, LFC-28, LFC-42, LFC-43, SNP-48 |
| 4 | Force is a loss confirmation. Only a person can give it, after the client showed the list. There is no other exception to the snapshot rules. | Project owner. Design rule 4. | T14, SNP-20 to SNP-22, SNP-49 |
| 5, 68 | If the snapshot of a task workspace fails, the old workspace stays, and the replacement starts in a new workspace. The person and the orchestrator get one message. | Project owner. Design rules 10 and 12. | SNP-55 to SNP-57 |
| 8 | A start that continues after an interruption is the same attempt. | Project owner | LFC-46 |
| 95 | A workspace without a route stays `running`. Each client shows a separate network fault. | Project owner. Design rule 1. | LFC-54, LFC-55 |
| 96 | LFC-8 applies only to a controlled workspace. An adopted workspace shows its container state and the word "adopted". | Project owner | LFC-8, LFC-52, LFC-53 |
| 98 | A loss confirmation for a host deletes its workspace records. A removal record keeps the saved work and tells what is lost. If the host comes back, adoption finds the workspaces. | Project owner. Design rule 4. | T18, LFC-58, LFC-59, SNP-58 to SNP-60 |
| 103 | The checkpoint before the undo of a change is an undo point. | Project owner | SNP-44, SNP-68 |

## 2. Lifecycle

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 46 | A main container that ended stays `stopped`. If the engine starts it again, the controller continues the agent. | Recommendation | LFC-31, LFC-48 |
| 47 | The controller connects to a `stopped` workspace whose container runs with an agent, and the state becomes `running`. After a stop command and without an agent, the controller stops the container. | Recommendation, with one limit: a person stopped the workspace, and no agent must start again. | T17, LFC-47, LFC-49 |
| 48 | After a takeover, the controller starts an agent only for a command. | Recommendation | LFC-50 |
| 49 | A new controller continues a removal and a stop without a command. | Recommendation. Design rule 6. | LFC-27 |
| 50 | A step that gives not known ends the start as a failed start. An interrupted start on a host without an answer waits for the host. | Recommendation. Design rule 1. | T5, LFC-44, LFC-45 |
| 51, D-39 | The archived mark is a mark and not a state. `unarchive` removes only the mark. | Recommendation | LFC-56, LFC-57 |
| 52 | The window shows `stopping` as a state of its own. CLS-42 of Client state has the rule. | Recommendation | CLS-42 |
| 53 | The limits are 1 second for the state `removing` and 8 seconds for the explanation. | Recommendation | LFC-28, LFC-38 |
| D-1 | An adoption makes only a record. This decision stays. | Design rule 7 | T2, T3, LFC-53 |
| D-4 | The controller stops a container of a workspace in `error`. This decision stays, except during a snapshot run. | Design rule 3 | T13, LFC-32 |
| New | An adopted workspace gets the agent-start mark `asked`, because nobody knows if an agent worked there. | Design rules 1 and 4 | LFC-51 |
| New | A later start keeps the mark `started`. An interrupted later start thus never gives the task prompt a second time. | Design rule 5 | LFC-14, LFC-19 |

## 3. Snapshot

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 63 | A snapshot has the files and the commits of each nested repository. One that the supervisor cannot save is an omitted item. | Recommendation | SNP-11, SNP-45 |
| New | A checkpoint does not contain a nested repository. The report names it, and a restore does not change it. | Design rule 15 | SNP-31, SNP-67 |
| 64 | The report names ignored files. The removal continues. | Recommendation | SNP-15, SNP-53 |
| 65 | The large-file limit is 1 GB for each file. A larger file is an omitted item. | Recommendation. Design rule 11. | SNP-14, SNP-46 |
| 66 | The supervisor reports an unreadable file and does not change its permission. | Recommendation | SNP-6, SNP-13 |
| 67 | A snapshot has the commits of other branches, tags and stashes. | Recommendation | SNP-16 |
| 69 | Saved work stays until a person deletes it. A list shows the sizes. | Recommendation. Design rule 4. | SNP-61 to SNP-63, SNP-69 |
| 70 | The client shows the size of the other volumes before a removal. | Recommendation | SNP-54 |
| 71 | A person can make a new workspace from saved work with one command. | Recommendation | SNP-64 to SNP-66 |
| 94 | A workspace in `error` also gets a snapshot run. If the audit fails, the snapshot fails. | Recommendation. Design rule 3. | SNP-39, SNP-52 |
| D-3 | Only a person can confirm a loss of work. This decision stays. | Design rule 4 | SNP-21, SNP-49, SNP-63 |
| New | The store has the information that a run is a snapshot run. A new controller stops such a run. | Design rule 6 | SNP-50, SNP-51 |
| New | A snapshot has the Git LFS data that the mirror does not have. No filter of the repository runs. | Design rules 4 and 9 | SNP-38, SNP-47 |

## 4. Git flow

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 113 | The controller gets the Git LFS data with the credentials of the machine of the person. It tells the absent paths. The limit is 10 GB for each workspace. | Project owner. Continuous integration runners do the same. Design rule 11. | GIT-50, GIT-56, GIT-60 to GIT-65 |
| 114 | The controller gets the submodules with the same credentials and tells the absent paths. | Project owner. Continuous integration runners do the same. | GIT-50, GIT-57, GIT-60 to GIT-62 |
| New | A person approves each address that the repository names, one time for each project. A hostile repository can otherwise read a private repository of the person. | Design rules 3 and 9 | GIT-58, GIT-59 |
| 115 | A refresh occurs every 2 minutes for each project with a `running` workspace. | Recommendation | GIT-2 |
| 116 | The controller reads issues in pages of 50, and a person can get each page. | Recommendation | GIT-44, GIT-55 |
| 117 | No hook of the person runs. | Recommendation | GIT-8, GIT-53 |
| 252 | Before a person adds a directory, the client shows its branches and tells that all agents can read them. | Recommendation | GIT-51, GIT-52 |
| D-18 | The repository volume has only commits of the origin. A handover goes through the controller on request of the person, the parent agent or the orchestrator. | Project owner | GIT-17 to GIT-20 |
| D-19 | An agent publishes only below `mindhead/` and never to the main branch. This decision stays. | Least access. Coding agents on git hosts have the same limit. | GIT-37, GIT-38 |
| D-20 | The publication setting `allow` stays. The limits for the branch also apply to it. | Recommendation of the same item in Projects | GIT-54 |
| D-53 | One requirement of Engine results gives the three results. GIT-27 stays out of use. | Design rule 2 | ENG-1 |

## 5. Ports

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 118 | The connection limit is 256 for each workspace. | Recommendation. Design rule 11. | PRT-35 |
| 119, D-50 | There is no fixed limit for all connections together. The limit depends on the number of open connections. | Recommendation. Design rule 12. | PRT-38 |
| 120 | The controller moves a different forward immediately, and the client tells the person. | Recommendation | PRT-21, PRT-22 |
| 121 | A forward operates only on the machine of the controller, and the window tells this. | Recommendation. Remote development over SSH has the same limit. | PRT-11, PRT-39 |
| D-22 | An agent cannot open a port or give a device permission. This decision stays. | Least access | PRT-8, DEV-13 |

## 6. Devices

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 122 | The permission for a device without a serial number applies to its type in its USB socket. The client shows this first. | Recommendation | DEV-7, DEV-44 |
| 123 | An additional identity stays until a person deletes it. | Recommendation | DEV-43 |
| 124 | Only devices at the machine of the person are possible. | Recommendation. Design rule 15. | Section 2 of Devices |
| 125 | A person can end a device session and keep the permission. The same workspace must then wait 30 seconds. | Recommendation. Design rule 11 for the time. | DEV-45 to DEV-48 |
| D-23 | A board with its own USB needs a separate confirmation. This decision stays. | Design rule 3 | DEV-14, DEV-15 |
| D-44 | A person can delete an additional identity. This decision stays. | Recommendation of item 123 | DEV-11 |
