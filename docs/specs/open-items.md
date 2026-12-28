# Open items

This file lists the decisions that the specifications need.
Section 7 of each specification gives the full text of its open items.
A number in this file does not change. When a decision closes an item, remove the item and do not use its number again.
A new item gets the next free number, which is 254.

The file [decisions](decisions.md) lists the decisions that are in the requirements, but that the project owner did not make.

## 1. Contradictions between specifications

These contradictions are not settled. A person must decide.

| Number | Requirements | Contradiction | Options | Recommendation | Full text |
| --- | --- | --- | --- | --- | --- |
| 2 | LFC-28, T14, SNP-23, SNP-24 | A removal command can come during a start. T14 occurs only after a snapshot or a loss confirmation. No requirement tells what occurs to the start before T14. | A: the controller ends the start, then the supervisor makes the snapshot. B: if the agent did not start, no snapshot is necessary, and SNP-24 gets an exception. C: a new stored state shows that a snapshot is in progress. | B | Lifecycle |
| 4 | ENG-20, T16, SNP-18, SNP-19, SNP-21 | ENG-20 has an exception for a forced removal. T16 has no exception. The snapshot requirements know only a loss confirmation from a person. | A: force is a loss confirmation, and only a person can give it. B: force is a different permission, and T16 and SNP-18 get an exception. | A | Snapshot, Command line |
| 5 | SUP-14, SNP-18, item 68 | SUP-14 completes a removal before the replacement starts. If the snapshot fails, SNP-18 keeps the old workspace until a person answers. The two requirements then stop the task. | A: SUP-14 applies always, and the task waits for the person. B: SUP-14 gets an exception for a failed snapshot. | B | Snapshot |
| 8 | LFC-17, SUP-12, SUP-15 | LFC-17 continues an interrupted start. SUP-15 does not tell if this is a new attempt. | A: the same attempt continues. B: each start that continues is a new attempt. | A | Lifecycle |
| 95 | EGR-44, LFC-2, LFC-7, LFC-8 | EGR-44 does not permit the state `running` after a failed gate replacement without a route. Table 3 of Lifecycle has no transition for this failure. | A: a gate replacement is a restart. B: table 3 gets a transition from `running` to `error`. C: the state stays `running`, and the clients show the network failure separately. | C | Network access |
| 96 | T2, LFC-8, CMP-36 | The controller opens no link to an adopted workspace. LFC-8 then gives `unreachable`, although the main container runs. | A: LFC-8 applies only to a workspace that the controller controls. B: LFC-8 applies always. C: the controller opens a link that only reads. | A | Lifecycle |
| 97 | T-6 of Threat model, table 1 of Projects | The two specifications recommend a different default network mode for a new project. | A: `open`. B: `public`. C: `allowlist` with the destinations of the harness and of the package registries. | B for the first complete case, with a client that offers C | Projects, Threat model |
| 98 | HST-49, T16, ENG-20 | A host that never answers cannot show that its objects are absent. Its workspace records then stay, and the person cannot remove the host. | A: a person confirms that the host is lost, and the controller keeps removal records. B: the records stay, and the person can hide them. | A, together with items 4 and 43 | Hosts |
| 99 | ISO-39, ISO-40 | ISO-39 has a condition for a host without seccomp. ISO-40 needs the exact seccomp profile on each host. | A: the controller refuses a start on such a host. B: the controller permits the start with a warning. | A | Hosts |
| 100 | CLI-14, CMP-34, item 76 | CLI-14 and CMP-34 know one orchestrator for each project. Item 76 recommends one for each goal. | A: one for each project, and item 76 closes. B: one for each goal, and CLI-14 and CMP-34 change. | A for the first complete case | Supervision |
| 101 | PRD-3, table 2 of Product definition, the catalog of Command line | PRD-3 needs a command for each use case with the mark `C`. The catalog has no command for some of them. | A: the catalog gets a command for each operation. B: the person does the takeover and the approvals in the window only. | A | Command line, Installation, Diagnostics |
| 102 | CMP-17, NAV-23, NAV-24, NAV-47 | CMP-17 permits only view preferences in the local storage. The seen marks and the text that is not sent also need a location. | A: the store of the controller has both. B: the store has the seen marks, and CMP-17 also permits the text that is not sent. | B | Navigation |
| 103 | SNP-43, SNP-44, REV-15 | Snapshot has no group for the checkpoint before the undo of a change. It is not clear when the supervisor can delete it. | A: it is an undo point. B: it is an automatic checkpoint. | A | Review |
| 104 | TRN-30, INS-17 | TRN-30 refuses a supervisor with a different protocol version. Each such upgrade then stops the contact with all `running` workspaces. | A: keep TRN-30. B: the controller also uses the protocol version of the release before it, and TRN-30 changes. | B | Installation |
| 201 | CMP-12, CMP-13, CMP-37, DMO-13, DMO-15 | Components lets demo mode answer without the server token. Demo mode needs the same rules for a request as normal mode, and a page on the same machine can otherwise use it. | A: demo mode needs its own server token, which the start command puts into the link, and CMP-12, CMP-13 and CMP-37 lose their exception. B: demo mode accepts each request from a loopback address, and Demo mode gets an exception. | A | Demo mode |

T2, T14 and T16 are transitions in table 3 of Lifecycle.

## 2. Subjects that no specification includes

| Subject | Specifications that refer to the subject |
| --- | --- |
| The signs, for example a color, for the states in the window | Lifecycle, Agent status |
| The tables of the database | Data model |
| The screenshot editor, except for PRV-34 and PRV-35 | Preview |
| How the supervisor reads the record of a harness for the chat | Chat |
| The text format of messages and steps in the chat | Chat |
| The languages of the window | Accessibility |
| The search in the files of a repository | Search |
| Packages for the package managers of operating systems | Installation |
| The price and the license of the product | Product definition |

These subjects are outside the product, thus no specification includes them:

- UDP ports, and devices that are not serial devices
- the speed and the security of a model service or of a git host.

## 3. Open items for the project owner

The contradictions of section 1 are not in these tables again.
If two specifications have the same item, only one table has it:

- The publication setting `allow` is in the table of Projects. Git flow has the same item.
- The listen address is in the table of Threat model. Server interface has the same item.
- The reference workload is item 83. Performance has the same item.
- The names of new commands belong to item 101.

Components, Nested engine, Delivery and Chat have no open items.

### Isolation

#### Containers

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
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

#### Hosts

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 105 | The login policy of a new remote host, for HST-39 | A: account logins go to each new host. B: account logins stay away from a new remote host until the person permits them. | B, because an administrator of the host can read the logins |
| 106 | One machine with two names, for HST-6 | A: the controller compares only the SSH target and the port. B: the controller also puts a label with a random value on one volume, and reads it through each host. | B. An SSH configuration frequently has more than one name for a machine |
| 107 | The objects that stay after the removal of a host, for HST-49 | A: the controller removes its images and repository volumes from an `online` host, and shows what it cannot remove. B: the controller removes nothing and shows a list. | A. These objects contain no work, and the person has no other tool to find them |
| 108 | The minimum of the free space, for HST-44 | A: 5 gigabytes. B: 10 percent of the file system. | A. A workspace image and a repository need this space, and the size of the disk has no effect on that |

#### Images

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 109 | The update of a custom image, for IMG-14 | A: the controller gets new contents only when a person requests it. B: the controller asks the container registry at each first start of a workspace. | A. All agents of a project then have the same tools, and a change has a clear cause |
| 110 | Requirements for the contents of images | A: the rule stays in Images. B: the rule moves to Containers, because it is a security limit. | A. The image builder makes the images, and one specification then has all rules for it |
| 111 | A package registry that needs a sign-in, for IMG-7 | A: Mindhead supports only a package registry without a sign-in for a build. B: the build gets the login through a build secret, which the engine does not keep in the image. | A for the first version, because the two engines have different functions for a build secret |
| 112 | A different operating system image | A: the setting permits only images of the same distribution, and the build tells this. B: the setting goes away, and a person uses a custom image. | A. A company can then use its own copy of the Ubuntu image |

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

#### Git flow

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 113 | Git LFS, for GIT-50 | A: Mindhead tells about the absent data and does nothing more. B: the controller gets the LFS files for the base commit and sends them to the workspace. | A first, and option B later |
| 114 | Submodules, for GIT-50 | A: Mindhead tells about the absent data and does nothing more. B: the controller keeps a mirror for each submodule of the same git host. | A |
| 115 | The interval of the refresh, for GIT-2 | A: 2 minutes for each project with a `running` workspace. B: 2 minutes only for the project that the person looks at, and 15 minutes for the others. | A. One small request in 2 minutes is a low load for a git host |
| 116 | The number of issues, for GIT-44 | A: the newest 50 issues, with a mark if there are more. B: all issues, page by page. | B. A person who looks for an old issue cannot find it with option A |
| 117 | Hooks of the person during a publication, for GIT-8 | A: no hook runs. B: a person can name a program that examines the commits before each publication. | A. The checks of the git host still apply |
| 252 | A project from a directory of the person, whose branches can be private | A: the client shows the names of the branches and a warning when a person adds the project. B: the mirror gets only the main branch and the branches that the person selects. | A |

#### Ports

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 118 | The connection limit, for PRT-35 | A: 128 connections for each workspace, with a maximum of 8 MiB in one direction. B: 256 connections, with a maximum of 12 MiB. C: 1024 connections, with a maximum of 36 MiB. | B. A browser opens some hundred connections only with many tabs, and the memory stays small |
| 119 | A true limit for all connections together, for PRT-38 | A: the rule of Transport stays, and the total can be above 1 MiB. B: a connection sends only if the total of the workspace is below 1 MiB. | A. With option B, connections that nobody reads can stop all the others |
| 120 | The move of a different forward, for PRT-21 | A: the controller moves it immediately, and the client tells the person. B: the client asks the person first. | A. The person requested the number, and the message shows the effect |
| 121 | Forwards for a person on a different machine | A: this stays a limit of the product, and the client tells it. B: the server passes the data of a preview to the window. | A. Option B needs a sign-in for each request to a workspace server |

#### Devices

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 122 | A device without a serial number, for DEV-7 | A: the permission applies to each device of the same type in the same USB socket. B: the permission applies until the device goes away outside a session, and the person then confirms it again. | A. Many cheap converters have no serial number, and the risk is small with the same type in the same socket |
| 123 | The time for which an additional identity stays, for DEV-9 | A: it stays until a person deletes it. B: it goes away at the end of the device session. | A. A board can stay in its loader after a session, and the next session must find it |
| 124 | Devices at a remote host | A: only devices at the machine of the person are possible. B: the controller also uses devices of a remote host, through a temporary container with that device. | A. A person with a board at a different machine can run Mindhead there |
| 125 | The end of a device session by a person | A: the person ends the device permission or stops the program. B: a command ends only the device session, and the permission stays. | B, because the person does not lose the permission |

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

#### Projects

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 126 | A change of the source address | A: the source address cannot change. B: a person can change it, and the controller accepts it only if the new origin contains the base commits of all workspaces. | B |
| 127 | An origin without a commit | A: the controller refuses the project and tells the person to make a first commit. B: the controller makes an empty first commit in the mirror. | A. It is simple, and the person knows each commit of the origin |
| 128 | The mirror after a removal, for PRJ-49 | A: the mirror always stays. B: the controller deletes a mirror without saved work, and the others stay. | B, together with a command that lists the mirrors and their size |
| 129 | Secrets of a project on a host without logins, for PRJ-35 | A: the secrets of the project go to the host. B: they do not go there, and the client tells the person before the start. | B. The person set this policy because the administrator of the host is not trusted |
| 130 | The value `allow` of the publication setting | A: the value stays. B: the value goes away, and each publication needs an approval. | A, with the default `ask` |
| 131 | The minimum of the memory limit and of the process limit, for table 1 | A: each positive value is permitted. B: the minimum is 1024 MiB of memory and 256 processes. | B, because a harness and a small build need this quantity |

### Agents

#### Logins

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 27 | The Google refresh token for Gemini CLI | A: send it to Gemini CLI. B: keep it in the controller and renew the access in a room. | B, if Gemini CLI accepts new access tokens without a refresh token |

#### Harnesses

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 132 | The place of the harness tests | A: the project does the tests and publishes a list of approved versions. B: the controller of the person does the tests, with status fixtures from the Mindhead release. C: option A, and option B for custom definitions. | B. The harness tests need no real provider, and the result applies to the actual host |
| 133 | A version whose status fixtures are absent | A: the status test starts the new version with the stand-in and makes the conditions of the fixtures again. B: a new version waits until a Mindhead release has its status fixtures. | A for approval, and status fixtures of the approved versions in each release |
| 134 | A pinned version that fails the harness tests | A: the controller refuses it. B: the controller uses it after a person confirms the failed tests, and shows a permanent mark. | B. A pin is frequently the repair for a fault in a newer version |
| 135 | More checks for new versions | A: only at each start of the controller and on command. B: also every 24 hours. | B, because a controller can operate for weeks |
| 136 | The start of a move | A: a move occurs automatically under the conditions of table 3. B: a move occurs only after a person requests it for one agent or for all agents. C: a setting of the person, with option A at first. | C |
| 137 | The limits for the public catalog | A: 20 seconds and 20 MiB for the answer, and 300 characters for each description. B: no limit for the size. | A |
| 138 | The number of built-in definitions | A: keep all definitions of section 4.2. B: keep the definitions with a structured source and complete status fixtures. | B |
| 139 | The integrity value of a package | A: use a new version immediately after its tests pass. B: wait 3 days after the publication of a version, so that others can find the damage first. | B, with an exception that a person can give for one version |

#### Agent status

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 140 | The time limits of this specification | Contradiction limit of 3, 10 or 30 seconds. Signal limit of 15, 30 or 60 seconds. Status time limit of 1 or 2 seconds. Unknown limit of 1, 5 or 15 minutes. | 10 seconds, 30 seconds, 1 second and 5 minutes |
| 141 | A harness without a structured source | A: a person can use it, and gives an input authorization for each message. B: Mindhead does not offer it. C: silence and the usual input field together are sufficient for automatic delivery, with a setting of the person. | A. The harness stays useful for direct work, and no message goes into a question |
| 142 | The answer to a harness prompt by an orchestrator | A: only a person can answer a harness prompt. B: an orchestrator can answer the prompts of its own agents. | A. A harness prompt appears only if the usual settings of the harness changed |

#### Usage

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 143 | Interfaces that are not documented | A: ask them, with the mark of USG-3. A setting for each provider can switch this off. B: ask them only after a person switches this on. C: do not ask them. | A, if the terms of each provider permit it |
| 144 | A usage limit without an end time | A: the controller starts one task after 15 minutes, and doubles the time after each refusal, up to 60 minutes. B: the orchestrator decides for each task. C: the tasks wait for a person. | A. The clients must show the time of the next try as a try, and not as an end time |
| 145 | The place of an agent that a usage limit stopped | A: the agent keeps its place below the limit of parallel tasks. B: the controller releases the place, and tasks of other providers can start. | A. The container still uses memory, and the agent continues without a new start |
| 146 | The limits for `near` and for the questions | A: keep these values. B: a setting of the person for the value of `near`. | A |
| 147 | The estimated cost of an agent or a task | A: Mindhead shows only the figures of a provider and the prices of the model catalog. B: Mindhead also shows an estimate for each task from the number of tokens in the record of the harness. | A for the first version |
| 148 | A maximum amount for a project | A: no maximum. B: the person sets a maximum amount for a project, and the controller stops new tasks at that amount. | A until item 5 has a decision, because a maximum needs a dependable amount |

#### Skills

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 149 | The setting `allow` without an assessment | A: the project can have `allow` without an assessment, after a clear text about the risk. B: `allow` operates only with the assessment on. C: there is no setting `allow`. | B. An assessment misses harmful skills, but it is better than no look |
| 150 | The public repositories that come with Mindhead | A: Mindhead contains the addresses and a commit for some known repositories, and gets them at its first start. B: Mindhead shows the addresses as suggestions, and gets a repository only after a person selects it. | B. No connection to the internet then occurs without a person, and nobody thinks that the project examined the skills |
| 151 | The limits for a public repository | Data of one commit: 100 MiB, 500 MiB or no limit. Transfer: 2 or 10 minutes. Skills: 200, 1000 or no limit. Assessments at the same time: 1 or 3. | 500 MiB, 10 minutes, 1000 skills and 3 assessments |
| 152 | The model for an assessment | A: the person selects it. B: the controller always uses the strongest model that the project permits. C: the orchestrator selects it. | A, with option C only among the models that the person permits |
| 153 | An assessment for skills of the library | A: no assessment, because the addition is a decision of the person. B: a person can request an assessment before the copy. | B |
| 154 | A changed skill of the library for agents that already operate | A: each agent gets the new files immediately, unless the agent changed its copy. B: an agent gets the new files at its next start. | A. The person controls the library and frequently repairs a skill during a task |
| 155 | A task whose skill cannot go in | A: the agent starts without the skill, and SKL-43 applies. B: the task waits until the orchestrator changes the plan. | B for a skill of the task, and option A for a skill of the project |
| 156 | The quality of the assessment | A: show the result with the text of table 3 only. B: also keep a set of harmful and harmless skills, and publish the measured share for each model. | B before a decision for item 1 |

#### Prompts

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 157 | An old missed time | A: always do it. B: do it only if the newest missed time is less than 24 hours old. C: never do it, and tell the person. | B |
| 158 | A scheduled time when the agent of the last schedule run still works | A: start a second workspace. B: give the result `skipped`, and tell the person. C: wait for the end of the first one. | B. The two agents usually do the same work |
| 159 | Schedules that send a text to an agent | A: a schedule can start work and can send a text. B: a schedule can only start work. | A, but only after the start of work is complete with tests, because of design rule 15 |
| 160 | Schedules for one time | A: only cron expressions. B: also one date and time, after which the schedule switches itself off. | B. "Start this at 22:00" is a usual wish of a person |
| 161 | The limits for schedules and commands | Interval: 1, 10 or 60 minutes. Schedules in one project: 20, 50 or no limit. Failed runs: 3, 5 or never. Kept runs: 20 or 100. Output: 2000 or 10000 lines. | 10 minutes, 50 schedules, 5 failed runs, 20 kept runs and 10000 lines |
| 162 | The time zone of a schedule | A: the time zone of the machine with the controller. B: the person selects a time zone for each schedule. | A. The controller operates on the machine of the person |
| 163 | A changed template in a schedule | A: the schedule keeps a copy of the text from its creation. B: the schedule uses the present text of the template at each scheduled time. | A. A change to a template must not change work that starts without a person |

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

### Interfaces

#### Command line

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 164 | The start of program mode | A: the option `--json` starts it. B: the CLI starts it when its output goes to a pipe. | A. Text output into a pipe then stays the same |
| 165 | The exit codes | A: one code for each error. B: `1` for a failure and `2` for a result that is not known. | B. A script can then examine the effect before it tries again |
| 166 | A confirmation without a terminal, for CLI-47 | A: the CLI refuses the operation. B: the person confirms the operation in the window. | B. A script can then wait for the person |

#### Server interface

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 167 | The limit for the rate of calls | A: one limit for all clients together. B: 120 calls in one second for each client, and 10 code exchanges in one minute for each source address. | B. One client then cannot stop a different client |
| 168 | The exchange of the API version | A: a header in each request. B: a separate call that gives the versions. | B |
| 169 | The number of API versions that the server supports | A: one version. B: two successive versions. | B. A window that is open during an upgrade then continues to operate |
| 170 | The time for which the server keeps an operation identifier | A: without a limit. B: 30 days. | B |
| 253 | The exact parameters of each method | A: Server interface gets a table of names and types for each method. B: each release gives a description of the methods that a program can read, and the tests compare the server with it. | B. The description and the server can then not disagree |

#### Agent command

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 171 | The default time for a wait | A: 90 seconds for an answer and for the result of a child. B: 95 seconds for the two. | A |
| 172 | The exit code for a result that is not known | A: code `1` with a different text. B: a separate code `2`. | B. A script can then examine the effect before it tries again |
| 173 | The command that changes a task, for SUP-3 of Supervision | A: a separate command. B: an option of `spawn`. | A. It prevents an accidental replacement of a task |
| 174 | An acceptance without a merge | A: permitted for all tasks. B: permitted only for tasks without changes to the code. | B. It protects work that is not published |

#### Link messages

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 175 | The time limit of an agent request | A: one limit for all requests. B: 60 seconds, but 600 seconds for a transfer of commits and for a publication. | B |
| 176 | The exchange of the supported functions | A: `hello` contains one list from each end, with the mandatory functions. B: each message has its own flags. | A |
| 177 | The recovery after a gap | A: a new `hello` on a new link. B: a separate request for the state. | A |
| 178 | The receipt for a report | A: a separate confirmation. B: a field in the next call. | A. The last report of an agent has no next call |

#### Data model

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 179 | The largest length of a host name | A: 64 characters. B: 100 characters, the same as for a project name. | B, without a difference between capital letters and small letters |
| 180 | The time for which the controller keeps a removal record | A: until a person deletes it. B: until the last reference to it goes away. | A |
| 181 | The form of identifiers for messages and operations | A: a short identifier. B: 32 hexadecimal digits. | B. Two identifiers are then not equal by accident |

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

#### Navigation

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 182 | The sequence of the needs list, for NAV-14 | A: the groups of table 2, and the oldest entry first in each group. B: only the time, with the oldest entry first. C: option A, but the entries of an orchestrator come first, because more agents wait for it. | A. A short answer lets an agent continue immediately, and the sequence is easy to understand |
| 183 | The text of a notification, for NAV-25 | A: the name of the agent and the type of the entry. B: also the first words of the question or the message. | A, with option B as a setting |
| 184 | Notifications for finished work | A: only the entries of the needs list cause a notification. B: a second setting also sends a notification when an agent completes its turn. | B, with this setting off at the start |
| 185 | Notifications without an open window | A: only an open window sends notifications. B: the controller also sends them to a service that the person selects. | A for the first version, because option B sends data to a service outside the machine |
| 187 | Entries that the person cannot repair now, for NAV-10 | A: count these entries. B: show them, but do not count them until the loss of contact continues for 5 minutes. | B. A short loss of the network does not need the person |

#### Review

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 188 | The largest diff, for REV-11 | A: 4 MiB for the full diff, with a list of the files that are absent or cut. B: no limit for the full diff, and the window reads the diff of one file at a time. | B when it is available, because a person can then examine each file |
| 189 | A move of the branch without an answer from the origin, for REV-32 | A: the window shows the condition, and the person decides. B: the controller refuses the move. | A. The undo point keeps the commits, thus the person can go back |
| 190 | The time limit of a test run, for REV-36 | A: 10 minutes for all projects. B: 10 minutes, and a project can set a value of up to 60 minutes. | B, because the tests of a large project can take longer |
| 191 | The number of tests in one result, for REV-44 | A: 500 tests, with the failed tests first, and the last 32 KiB of the output. B: all tests, in a file that the window reads part by part. | A. A comparison with an incomplete test report is then not possible, as section 4.8 tells |
| 192 | A test run that the agent cannot influence | A: tests run only in the workspace of the agent. B: a person or the orchestrator can also start the tests in a new workspace with the same commit. | A for the first version, and option B for the examination before an acceptance |
| 193 | Tests for the comparison, for REV-46 | A: the person starts the tests of each agent. B: one control in the comparison starts the tests of all its agents. | B, because results for different commands or old files are not comparable |

#### Search

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 194 | The time for which the controller keeps the text of a removed workspace, for SRC-12 | A: 90 days after the removal. B: until a person deletes it or removes the project. C: no time. | A, with a value that the person can change |
| 195 | The own words of a stopped workspace, for SRC-5 and SRC-19 | A: the search examines only the kept text and shows the search gap. B: the supervisor sends the own words to the controller after each turn, and the controller keeps the newest 16 MiB of each workspace. C: the controller starts the main container of the stopped workspace for the search. | B. A search then also operates after a removal |
| 196 | The number of kept messages, for SRC-10 | A: 400 messages for each workspace, with at most 20000 characters for each one. B: all messages, with a limit of 5 MiB for each workspace. | B, because an orchestrator can get more than 400 messages in one goal |
| 197 | The commands and their output | A: the search does not examine them. B: a person can also select the tool calls as a source. | A. The output is large, it can contain secret values, and the filter of the Timeline view finds words in it |
| 198 | Records of the other harnesses, for SRC-7 | A: the search and the chat must read the same records. B: the two sets are independent. | A, because one reader for each harness is sufficient |

#### Demo mode

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 199 | The use of demo mode | A: demo mode is for tests and for developers of Mindhead only. B: demo mode is also a function for a new person, who looks at the product before the installation of an engine. | B. The requirements are the same, and the sample data then needs an examination by a person who does not know the product |
| 200 | Recorded or generated data, for DMO-16 | A: only generated data. B: recorded data for terminals and conversations, and generated data for all other data. | B, with a secret scan of all recorded data |
| 202 | Browser data at the same port, for DMO-10 | A: demo mode uses different names for all values in the browser. B: demo mode uses a different loopback host name, for example `demo.localhost`. | A, because it also operates in a browser that does not know the host name |
| 203 | An answer to the input of a terminal, for DMO-25 | A: the terminal shows the typed characters, and a message after Enter. B: the terminal refuses all input. | A. The tests of the terminal view need input |

### Quality

#### Tests

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 30 | The start of the end-to-end suites and the screen reader suite in an automatic run | A: never. B: the end-to-end suite before each release, and the screen reader suite when a person starts it. C: both suites for each change. | B |
| 92 | The digest of the operating system image | A: use the tag. B: pin the digest and change it in each release. | A, and the status page tells this |

#### Accessibility

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 204 | The accessibility target, for ACC-1 | A: WCAG 2.2, level AA. B: WCAG 2.1, level AA. Some laws name this version, but it has no criteria for the size of a control or for covered focus. C: WCAG 2.2, level AAA. It needs a contrast of 7:1, which changes most colors of the window. | A. It contains level AA of WCAG 2.1, except one criterion that is not in use any more |
| 205 | The method for the terminal, for ACC-32 | A: the text copy is always there, and only a screen reader finds it. B: the text copy is there only after the person switches on a setting for screen readers. C: a button opens the text copy as a usual text page. | A, if the measurements of Performance permit it |
| 206 | The smallest text | A: no text is smaller than 12 CSS pixels, and all sizes change with the text size of the browser. B: the window has a text size setting of its own, from 100 % to 200 %. | A and B together |
| 207 | The quantity of announcements, for ACC-27 | A: table 1, with the two switches of ACC-31. B: only errors and the loss of the state connection. | A. An agent that waits for an answer is the most important information of the window |
| 208 | The examination by a person, for ACC-50 | A: a member of the project does it. B: a person who uses a screen reader each day does it, at least one time in each year. | A for each release, and option B also |
| 209 | The screen reader suite in a release | A: a failure of the suite stops the release. B: a failure does not stop the release, because the suite sometimes fails without a fault of the product. | A, with one repetition of a test that failed |

#### Performance

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 210 | The reference machine and the reference host | A: 4 processors, 8 gibibytes of memory and a solid-state disk for each. B: the machine of the build service, with its properties in each measurement record. | A for a release, and option B for the automatic run of each change |
| 211 | The values of table 2 | A: accept the recommendations of table 2. B: first measure each value on the reference machine, then set each limit to two times the measured value. | A for L-4, L-7 and L-8, because measured facts show the fault |
| 212 | The part of the operations to which a time limit applies | A: 95 of each 100 operations, as section 4.2 says. B: 99 of each 100 operations. | A. The block limit applies to each step in the two options |
| 213 | The workspace maximum, for PRF-28 to PRF-30 | A: a setting for each host, with the workspace capacity as the default value. B: no maximum. | A, with the warning of option B also |
| 214 | A limit for the total number of workspaces of one controller | A: no limit. B: a maximum of 200 workspaces, and the controller refuses a new workspace above it. | A |
| 215 | The write block limit and the block limit | A: keep the two values. B: use one value of 10 milliseconds for each step. | A. A step that makes the text of a full state needs more than 10 milliseconds |

#### Diagnostics

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 216 | The log size limit and the log age limit, for DGN-8 and DGN-9 | A: 50 MiB and 14 days. B: 200 MiB and 30 days. | A |
| 217 | The supervisor log limit, for DGN-11 | A: 1 MiB, in the memory of the supervisor. B: 4 MiB, in the home volume. | A. The log then goes away with the container, and the controller reads it before a stop |
| 218 | The examination time limit, for DGN-30 | A: 30 seconds. B: 60 seconds. | A |
| 219 | The text of a person in the log at the level `debug`, for DGN-7 | A: never. B: only with a second setting that the person switches on, and never in a fault report. | A |
| 220 | Names in a fault report, for DGN-35 | A: placeholders, unless the person requests the real names. B: real names, with a warning. | A |
| 221 | The number of explanations that the controller keeps, for DGN-40 | A: the 200 newest. B: all explanations of the last 30 days. | A |
| 222 | The owner of the list of error codes, for DGN-19 | A: Server interface has the list, and this specification has only the form. B: this specification has the list. | A |
| 223 | The clock check, in table 3 | A: a difference of 60 seconds or more gives `fail`. B: the check gives only a warning. | B, because no requirement depends on the clock of a host |

### Product

#### Product definition

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 224 | The use of Mindhead by a team | A: each person has a controller. B: one controller serves many persons, with an account and rights for each person. | A. Option B needs accounts, rights and a record of who did each action, and these change most specifications |
| 225 | The minimum versions of the operating systems, for table 5 | A: each Linux distribution with a kernel of version 5.15 or later and cgroup version 2. B: a list of distributions and releases, each with its own test target. | B for the level `supported`, because the level tests need a real test target |
| 226 | The minimum versions of the engines, for PRD-26 | A: Podman 4.9 and Docker 27.1. B: Podman 5.0 and Docker 28.0. | A, if the end-to-end suite passes on these versions |
| 227 | The minimum version of the browser | A: the two newest main versions of the Chromium engine at the date of each release. B: one fixed version for each release. | A |
| 228 | The harness of the first complete case | A: Claude Code only, and Codex as the second harness. B: Claude Code and Codex together. | A. The two harnesses give defined signals for a turn, but one complete harness shows the level tests first |
| 229 | The git host of the first complete case | A: GitHub. B: GitLab. C: Gitea. | A, because most persons use it |
| 230 | The window on a phone, for UC-21 | A: the window on a phone is `experimental` until the browser tests include a phone. B: UC-21 goes out of the product. | A |
| 231 | A check for a new release of Mindhead | A: the controller does no check. B: the controller reads the newest version number from the release location, and PRD-10 can set this to off. | B, with the default value off |
| 232 | The language of the window and of the messages | A: English only. B: English and other languages. | A, until the first complete case is complete |
| 233 | The accounts for the real-model test, for PRD-33 | A: the project owner gives accounts with a cost limit to the automatic run. B: a person runs the real-model test by hand before each release and records the result. | B first, then option A |

#### Threat model

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 234 | A fault in the kernel, for T-2 | A: accept the risk and tell the person to use a virtual machine as the host for work on hostile input. B: also set the nested engine to off for each new project until the person switches it on. | B |
| 235 | The key or the login copy in the workspace, for T-6 | A: accept the risk. B: the gate adds the credential to each request, and the workspace contains no credential. | A for the first complete case |
| 236 | Credentials on the disk, for T-37 | A: accept the risk and tell the person to use the disk encryption of the operating system. B: keep the credentials in the secret store of the operating system, where one is available. C: encrypt the files with a passphrase that the person types at each start. | B, with option A on a machine without a secret store |
| 237 | Ports on loopback addresses, for T-30 | A: accept the risk. B: the preview needs a secret value in its address. | A for a forwarded port, and option B for the preview |
| 238 | A listen address that is not a loopback address, for T-34 | A: keep THR-8 only. B: the server refuses such an address unless the person names a proxy with encryption in a setting. C: the server has encryption of its own. | B |
| 239 | A login copy after a container ends without a normal stop, for T-31 | A: accept the risk. B: the supervisor keeps each login copy in a `tmpfs` mount, so that no copy stays in a volume. | B, if each harness can read its login through a link to that mount |
| 240 | Access to the engine of a host, for T-31 | A: accept this, and show it when a person adds a host with more than one user. B: support only rootless engines for shared hosts, where each person has an engine of their own. | B for the level `supported` |
| 241 | A public skill that passes the assessment, for T-22 | A: the default skill setting of a project is "ask", and a person approves the exact contents. B: the default is "allow" with an assessment. | A |
| 242 | The request limit, for THR-19 | A: 600 agent requests in one minute for each workspace. B: 120 agent requests in one minute. | A, because an orchestrator sends many requests in a short time |
| 243 | A shared git login, for T-6 and T-10 | A: accept this, with a warning when the person shares the login. B: the controller shares only a token that the git host limits to one repository. | A, and option B where the git host has such tokens |

#### Installation

| Number | Item | Options | Recommendation |
| --- | --- | --- | --- |
| 244 | The releases from which a direct upgrade is possible, for INS-15 | A: each release of the same main version and of the main version before it. B: each release of the last 12 months. | A |
| 245 | Credentials in a backup file, for INS-27 | A: never. B: on request, with encryption by a passphrase of the person. C: on request, without encryption. | B |
| 246 | How the old machine stops after a machine move, for INS-14 | A: the backup command for a machine move writes a mark into the old store. B: the new machine gets a new controller identifier and does a takeover of all workspaces. | A, because it needs no host that answers at the time of the machine move |
| 247 | The signature of a release, for INS-37 | A: a signature with a key that the project keeps offline. B: a signature with a short-lived certificate of the build service and a public record. | B, because no person keeps a secret key |
| 248 | A program file that a build service can make again with the same bytes | A: not necessary. B: necessary, so that a different person can examine a release. | B, after the first complete case |
| 249 | The saved work at an uninstallation, for INS-45 | A: the uninstallation keeps the data directory unless the person selects its deletion. B: the uninstallation deletes the data directory after the answer of INS-45. | A |
| 250 | The images on a host at an uninstallation, for INS-46 | A: the uninstallation removes an image only if no container of a different owner uses it. B: the uninstallation keeps all images and lists them. | A |
| 251 | The view preferences in the browser | A: the uninstallation tells the person how to delete it. B: the window deletes it when the person selects "Sign out". | The two options together |

## 4. Numbers that are out of use

A requirement or a rule closed each of these items.

| Number | Item | Decision |
| --- | --- | --- |
| 1 | Adoption and control | T2, T3, STO-37, STO-40, STO-41 and STO-43 |
| 3 | A container that runs in the state `error` | Table 1 of Lifecycle, T13 and LFC-32 |
| 6 | Two groups of specifications | There is only one group. |
| 7 | Reconciliation by a controller that is not the owner | STO-33 |
| 9 | The identity of the seccomp profile | ISO-40 |
| 10 | The branches in the repository volume | GIT-17, and D-18 of the decisions |
| 12 | The network properties before network reuse | EGR-41 and EGR-42 |
| 13 | A failed gate replacement. Item 95 stays open. | EGR-43 |
| 18 | The directory of the control sockets | TRN-54 and TRN-55 |
| 19 | The message to a terminal client when a link closes | TRN-57 |
| 20 | The limit of 1 MiB | TRN-46 |
| 21 | The rooms of a different controller | CMP-39 |
| 22 | An error in one request | CMP-38 |
| 23 | An empty server token | CMP-37 |
| 24 | The detection of a harness prompt of Claude Code | AST-9 to AST-13. Text on a screen can only hold a message back. |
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
| 93 | The hash of a new harness version | HRN-15, HRN-19 and TST-48, and D-46 of the decisions |
| 186 | The definition of the Inbox | The glossary, and D-52 of the decisions |
