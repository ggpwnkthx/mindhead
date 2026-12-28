# Decisions of x-platform

This file records the decisions for Hosts, Images, Transport, Engine results, Components, Store and Projects.
The word "item" refers to a number in the open items. A number with "D" refers to the decisions.
The project owner decided the rows with the basis "Decision of the project owner".

## 1. Contradictions

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| Item 4 | Force is a loss confirmation. ENG-20 has no exception for force. | Decision of the project owner | ENG-20 |
| Item 97 | The default network mode of a new project is `public`. Each client offers `allowlist`, and `open` needs an explicit selection. | Decision of the project owner | PRJ-51, PRJ-52 and table 1 of Projects |
| Item 98 | A person can confirm that an `offline` host is lost. The records of its workspaces then go away, and a removal record stays for each. If the host answers again, its workspaces come back through adoption. | Decision of the project owner. Design rule 4 for the return of the host | HST-61 to HST-66, ENG-20 |
| Item 99 | No workspace starts on a host without seccomp, or on a host whose seccomp support is not known. | Decision of the project owner. Design rule 3 for the value not known | HST-56, HST-57 |
| Item 100, D-40 | A project has one orchestrator. | Decision of the project owner | CMP-34 |
| Item 102 | The store keeps the seen marks. The local storage keeps only view preferences and text that is not sent. | Decision of the project owner | CMP-17, CMP-40, CMP-41 |
| Item 104 | A controller also uses the protocol version of the release before it. It refuses all other versions and tells the person to start the workspace again. | Decision of the project owner | TRN-30, TRN-64, TRN-65 |
| Item 201 | Demo mode has its own server token, and the token rules have no exception. | Decision of the project owner | CMP-12, CMP-13, CMP-37, CMP-42 |

## 2. Transport and Engine results

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| Item 15 | Git transfers stay on slot 0, with a maximum of 3 for each host. The wait of a git transfer ends after 30 minutes. | Recommendation. Design rule 11 for the wait, because a clone of a large repository can take minutes | TRN-52, TRN-53, TRN-62, TRN-63 |
| Item 16 | The wait limit is 30 seconds for each collected command. | Recommendation | TRN-51 |
| Item 17 | The controller accepts that a stopped command can continue on the host. It reads the object before the next command. | Recommendation | ENG-17, ENG-19 |
| Item 41 | An unknown error text with an exit code that is not 0 gives the result not known. | Recommendation. Design rule 1 | ENG-7, ENG-36 |
| Item 42 | The check interval is 45 seconds for `version` and for the list. | Recommendation | ENG-25 |
| Item 43 | The record stays until each object is absent, also with force. This is option B and not the recommendation. | Item 4 gives force only the meaning of a loss confirmation. T16 of Lifecycle and design rule 1 agree with option B | ENG-20 |
| Item 44 | A host that answers `version` but gives no list stays `online`, with a warning. | Recommendation | ENG-28, ENG-37 |
| Item 45 | Each client shows the words "not known" and then the cause. | Recommendation | ENG-29, ENG-31 |
| D-8, D-9, D-53 | An operation has three results, and all specifications use the same words. If the host does not start the engine program, the result is not known. | Design rules 1 and 2 | ENG-1 to ENG-6, ENG-34, ENG-35 |

## 3. Hosts

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| Item 105 | Account logins do not go to a new remote host until the person permits them for that host. | Decision of the project owner | HST-54, HST-55 |
| Item 106 | A volume with a random value in a label identifies each engine. The controller refuses a second name for the same engine. | Recommendation | HST-18, HST-51 to HST-53 |
| Item 107 | The controller deletes its unused images and repository volumes before it forgets an `online` host. The client shows what stays. | Recommendation | HST-58 to HST-60 |
| Item 108 | The minimum of the free space is 5 gigabytes. | Recommendation | HST-44 |
| D-24 | Without a selection, the controller uses rootless Podman, then Docker, then Podman with root privileges. It stores the selected engine. | Least access. Design rule 1 for the stored engine | HST-11 to HST-13 |
| D-25 | The command `mindhead doctor` ends with code 0 if the engine answers and supports seccomp. | Item 99 makes seccomp necessary. The other functions are not | HST-32, HST-33 |
| D-26 | An engine below its minimum version stays in the list, but no workspace starts there. | Design rule 3. The same rule applies to a host without seccomp | HST-7, HST-8, PRD-26 of Product definition |
| D-47 | The controller reads the load at each host check. | The usual practice of continuous integration runners and cluster tools | HST-41 to HST-43 |

## 4. Images

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| Item 109 | A custom image changes only when a person requests it. All hosts use the stored digest. | Recommendation. Design rule 14 | IMG-14, IMG-46, IMG-47 |
| Item 110 | The rules for the contents of images stay in Images. | Recommendation | IMG-5, IMG-6 |
| Item 111 | A build uses only a package registry without a sign-in. | Recommendation | IMG-7, IMG-44 |
| Item 112 | The operating system image must be an Ubuntu image. | Recommendation | IMG-45 |
| Item 136, for images | A workspace whose agent works never moves to a newer image without a command. The client offers the move. The next start does it if the project permits newer images. The default of this project setting is `on`. | Decision of the project owner. The default keeps security corrections in use | IMG-27, IMG-33, IMG-48 to IMG-52, table 1 of Projects |
| D-29 | A host keeps two versions of a harness and the last good image. | The usual practice of release tools, which keep one version for a return | IMG-34, IMG-36, HRN-28 of Harnesses |
| D-33 | A build stops after 45 minutes, and a download of a custom image after 30 minutes. | Design rule 11. Continuous integration services use limits of the same order | IMG-25, IMG-26 |

## 5. Components and Store

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| D-1, D-7 | An adoption makes only a record. | Decision of the project owner | STO-37, STO-40, STO-41, STO-43 |
| D-2 | Only the owner changes a workspace. | Decision of the project owner. Design rule 7 | STO-33 |
| D-6 | The server sends updates and not the full state after each change. | Design rule 13 | CLS-1 and CLS-2 of Client state |
| Item 54 | The write block limit is 10 milliseconds. | Recommendation | STO-28 |
| Item 55 | The write time limit is 5 seconds. | Recommendation | STO-29 |
| Item 56 | A confirmed change stays after a loss of power. | Decision of the project owner | STO-5 |
| Item 57 | A workspace has one owner until a takeover. There is no lease. | Decision of the project owner | STO-33, STO-37 |
| Item 58 | The controller identifier is also in a private file. This file names the machine and the state directory, so that a copy cannot operate with the same identity. | Recommendation. Design rule 7 | STO-44 to STO-47, STO-56 |
| Item 59 | A person can do a takeover although the owner has a link. The client shows this first. | Recommendation | STO-48 to STO-51 |
| Item 60 | One command can do the takeover of all workspaces of one owner. | Recommendation | STO-52, STO-53 |
| Item 61 | After a recovery, the publication setting is `ask`, or `deny` if the host gives `deny`. | Recommendation | STO-54 |
| Item 62 | The controller keeps three store copies. | Recommendation | STO-55 |

## 6. Projects

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| Item 126 | A person can change the source address if the new repository contains the base commit of each workspace. | Recommendation | PRJ-53 to PRJ-55 |
| Item 127 | The controller refuses a repository without a commit. | Recommendation | PRJ-56 |
| Item 128 | The controller deletes the mirror of a removed project only if it has no saved work and only commits of the origin. The clients list the other mirrors. | Recommendation. Design rule 4 for the commits that are not in the origin | PRJ-49, PRJ-57 to PRJ-59 |
| Item 129 | The secrets of a project do not go to a host with the login policy off. A secret that the harness uses is a key and still goes there. | Recommendation. LGN-19 of Logins gives the exception | PRJ-60 to PRJ-62 |
| Item 130, D-20 | The publication setting can be `allow`. The default is `ask`, and the client tells the effect. | Recommendation | PRJ-63, table 1 of Projects |
| Item 131 | The minimum is 1024 MiB of memory and 256 processes. | Recommendation | PRJ-9, table 1 of Projects |
| Item 190, for the setting | A project can set the time limit of a test run from 1 to 60 minutes, with the default of 10 minutes. | Recommendation. Table 1 needs a row for each project setting | Table 1 of Projects |
| D-30 | With an incorrect global settings file at the start, the controller starts no new workspace. | Design rule 3 | PRJ-24, PRJ-25 |
| D-31 | A project name has a maximum of 100 characters. | One limit for all specifications | Table 1 of Projects |
| D-32 | The default process limit is 4096, and the nested engine is off. | Least access | Table 1 of Projects |
| D-45 | A secret cannot have a reserved name. | Design rule 3. Continuous integration services also reserve names | PRJ-31, table 4 of Projects |
| D-51 | Each project setting has an option in the CLI. | One option for each setting is the usual practice of command-line tools | Table 1 of Projects |

## 7. New technical names

The glossary needs these names. Section 3 of the specification in the third column has the definition.

| Name | Change | Specification |
| --- | --- | --- |
| host mark | New | Hosts |
| host-loss confirmation | New | Hosts, Engine results |
| git transfer | New | Transport |
| controller identity file | New | Store |
| view preference | New | Components |
| lease, forced removal | Out of use | Store, Engine results |

No item of these specifications stays open.
