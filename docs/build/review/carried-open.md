# Carried rows without a target card

Made by `python3 docs/build/tools/plan.py carried --open`. Do not edit by hand: make it again.
Each row is a part of a requirement that an earlier sprint could not show.
The target sprint needs a card that shows it: the requirement goes into `Secondary` of that card
and into the start of a test name. `docs/build/review/hardening.md` section 6 gives the procedure.
If the last column names a card, that card probably shows the row already: add the requirement to its
`Secondary` and to the name of the test that shows it. Else add a card.
361 rows are open, of 403 carried rows.

## M2-S5 Supervisor and link (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| ISO-35 | M2-S2 | The supervisor reads `/proc/self/status` and gives the report on the link. M2-S2 uses `execKernelReport` as the stand-in. | M2-S5-T14 |

## M2-S7 Workspace start (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| GIT-1 | M1-S5 | A real start of a workspace does the refresh. | M2-S7-T01 |

## M2-S8 Stop, restart and reconciliation (11 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DGN-47 | M0-S4 | A stop of a real workspace copies the supervisor log. | M2-S8-T01 |
| ENG-16 | M1-S1 | The stored state of a workspace stays `stopping` after a refused stop. | none: add a card |
| HST-45 | M1-S2 | A main container that ended outside Mindhead gets the shown state `stopped` after one host check. | none: add a card |
| HST-47 | M1-S2 | The test with a real workspace in the state `running`. | none: add a card |
| IMG-27 | M1-S4 | A real workspace gets the current image at its next start. | none: add a card |
| IMG-48 | M1-S4 | A real workspace keeps its image with the project setting `off`. | none: add a card |
| IMG-49 | M1-S4 | A real start is refused after the image went away. | none: add a card |
| IMG-50 | M1-S4 | A first start and a restart command of a real workspace. | none: add a card |
| PRJ-14 | M1-S5 | A restart of a real workspace keeps its values. | none: add a card |

## M2-S10 Nested engine (12 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| IMG-17 | M1-S3 | The engine image trusts the certificates. | none: add a card |
| TST-51 | M1-S3 | The definition of the engine image. | none: add a card |
| ISO-41 | M2-S2 | The second audit after a real nested engine started. | none: add a card |
| EGR-9 | M2-S3 | The proxy variables in the engine container. | none: add a card |
| EGR-10 | M2-S3 | The exclusions in the engine container. | none: add a card |
| LNK-14 | M2-S5 | The answer of a real supervisor with a nested engine. | none: add a card |

## M2-S11 Carried parts of the workspace (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DGN-15 | M0-S4 | The output of each container of a workspace on request. | none: add a card |
| DGN-50 | M0-S4 | The real supervisor writes no secret and no work of the person. | none: add a card |
| ENG-1 | M1-S1 | A call to a supervisor gives one of the three results: one success, one refusal and one without an answer. | none: add a card |
| ENG-11 | M1-S1 | A start of a workspace sends no `network create` and no `build` after a read without an answer. | none: add a card |
| ENG-35 | M1-S1 | A supervisor without an answer. | none: add a card |
| HST-43 | M1-S2 | A start of a workspace continues without a load value. | none: add a card |
| HST-53 | M1-S2 | A request for a workspace on such a host makes no object. | none: add a card |
| HST-56 | M1-S2 | A request for a workspace on such a host makes no container. | none: add a card |
| IMG-2 | M1-S3 | The supervisor and the agent command are below `/opt/mindhead`. | none: add a card |
| IMG-4 | M1-S3 | A start of a workspace on `x86_64` from these images. The build of `arm64` images is partly deferred. | none: add a card |
| IMG-18 | M1-S3 | A start of a workspace with an absent certificate file shows the path. | none: add a card |
| IMG-23 | M1-S3 | Two starts of real workspaces at the same time cause one build. | none: add a card |
| IMG-24 | M1-S3 | The end of one of these starts does not stop the build. | none: add a card |
| IMG-8 | M1-S4 | The supervisor operates in the older system. | none: add a card |
| IMG-47 | M1-S4 | A start of a workspace stops, and no container starts. | none: add a card |
| GIT-2 | M1-S5 | A real `running` workspace starts the interval. | none: add a card |
| GIT-3 | M1-S5 | A real workspace starts while the origin is stopped. | none: add a card |
| PRJ-13 | M1-S5 | The container of a real workspace has the limit. | none: add a card |
| PRJ-18 | M1-S5 | A real start is refused with the cause. | none: add a card |
| PRJ-24 | M1-S5 | A workspace that starts with a bad file gets the last values. | none: add a card |
| PRJ-25 | M1-S5 | A request for a workspace gets the error with the path. | none: add a card |
| DAT-26 | M2-S1 | The commits of the origin in the repository volume. | none: add a card |
| DAT-28 | M2-S1 | The refresh after a new commit in the origin writes through the helper container. | none: add a card |

## M3-S1 Server core (11 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| STO-3 | M0-S2 | The server sends the error with its cause (`store-not-writable`) to the client. | none: add a card |
| STO-13 | M0-S2 | No client request is answered before the migration ends. | none: add a card |
| STO-42 | M0-S2 | The server serves a second client after an error in one record. | none: add a card |
| DGN-4 | M0-S4 | The server puts the identifier of an error answer into the log entries of the request. | none: add a card |
| DGN-16 | M0-S4 | The server answers each error of the list in this form. | none: add a card |

## M3-S2 Command line basics (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| ENG-28 | M1-S2 | `mindhead status` prints the lines of `src/shared/host-view.ts`. | M3-S2-T02 |
| HST-49 | M1-S4 | `mindhead host rm` prints the names. | M3-S2-T06 |

## M3-S3 Scripted harness and agent start (11 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| TST-10 | M1-S1 | The lifecycle tests with the scripted harness run on each test target. | none: add a card |
| PRJ-21 | M1-S5 | The agent gets the exit code. | none: add a card |

## M3-S4 Agent status (12 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| LNK-26 | M2-S6 | The text of a completed turn goes into the store with the agent as its source, and has no effect on a workspace. | none: add a card |

## M3-S5 Delivery and message queue (17 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| LNK-22 | M2-S6 | The answer of `agent.tell` tells all, a part or none. | M3-S5-T01 |

## M3-S7 Logins (13 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| EGR-14 | M2-S3 | The domains of a real harness and the hosts of a real login in the list. | none: add a card |

## M3-S8 Renewal and secrets (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| PRJ-19 | M1-S5 | Requests of a real agent, also for a secret. | M3-S8-T06 |
| CLI-49 | M3-S2 | `secret set` uses the secret input. | M3-S8-T12 |

## M3-S9 Git flow and publication (14 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| GIT-6 | M1-S5 | A commit with an incorrect tree from a real workspace. | M3-S9-T01 |
| GIT-19 | M2-S7 | A handover takes the commits through the mirror (the fetch of M3-S9) and sends them only to the code volume of the receiver. | none: add a card |

## M3-S12 Removal (13 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| ENG-20 | M1-S1 | The record of a workspace stays after a removal, also with `--force`, that leaves a volume. | M3-S12-T01 |
| LFC-5 | M2-S7 | A start and a removal at the same moment do not mix their engine commands. | M3-S12-T06 |
| LFC-25 | M2-S8 | A removal command ends a start and records no failed start. | M3-S12-T06 |
| SNP-27 | M3-S11 | The removal of a workspace writes the git reference and the omitted items in the removal record. | none: add a card |
| SNP-28 | M3-S11 | A removal without saved work writes this fact in the removal record. | none: add a card |

## M3-S13 Remote host over SSH (14 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| HST-9 | M1-S2 | The client shows `ssh <target>` for a real unknown SSH host key. | M3-S13-T03, M3-S13-T09 |

## M3-S14 Second engine: rootful Docker (11 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| EGR-42 | M2-S4 | The comparison of the option `isolated` on a real Docker engine. | none: add a card |
| TST-14 | M2-S4 | The lifecycle tests on a Docker engine. | M3-S14-T05 |

## M3-S15 Command line output for hosts, projects and workspaces (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| STO-22 | M0-S2 | A client shows kind, identifier and cause of each bad record. | none: add a card |
| DAT-31 | M0-S3 | A client shows each missing reference as a problem. | none: add a card |
| DAT-33 | M0-S3 | A client shows load values after a restart as not known. | none: add a card |
| DGN-12 | M0-S4 | The CLI shows a supervisor log as text from outside with its workspace. | none: add a card |
| DGN-13 | M0-S4 | The command `mindhead logs`. | none: add a card |
| DGN-14 | M0-S4 | A command changes the level of a running controller. | none: add a card |
| DGN-39 | M0-S4 | The CLI opens the explanation of a workspace in `error` with one command. | none: add a card |
| HST-14 | M1-S2 | `mindhead host` prints the cause for each engine. | none: add a card |
| HST-22 | M1-S2 | The clients print the warning of `HostView`. | none: add a card |
| HST-42 | M1-S2 | `mindhead host` prints each load value with its time. | none: add a card |
| HST-44 | M1-S2 | The client shows the warning before a start. | none: add a card |
| HST-48 | M1-S2 | `mindhead host` prints the time of the last good check. | none: add a card |
| HST-57 | M1-S2 | The client shows the cause with the code `seccomp-absent`. | none: add a card |
| INS-13 | M1-S2 | The CLI prints the absent program and its use at its start. | none: add a card |
| IMG-39 | M1-S3 | `mindhead` shows the type and the last line during a start. | none: add a card |
| IMG-40 | M1-S3 | `mindhead` shows the text of `buildFailureText`. | none: add a card |
| IMG-41 | M1-S3 | `mindhead` shows the last 40 lines. | none: add a card |
| IMG-42 | M1-S3 | `mindhead` shows that the cause is not known. | none: add a card |
| HST-50 | M1-S4 | `mindhead host rm` prints the projects. | none: add a card |
| HST-60 | M1-S4 | `mindhead host rm` prints the lines of `hostRemovalLines`. | none: add a card |
| IMG-13 | M1-S4 | `mindhead` shows the line of `customImageLine` for a project. | none: add a card |
| IMG-32 | M1-S4 | `mindhead restart` shows the processes and asks. | none: add a card |
| IMG-33 | M1-S4 | `mindhead status` marks the workspace. | none: add a card |
| GIT-4 | M1-S5 | `mindhead` shows the cause and the time. | none: add a card |
| GIT-51 | M1-S5 | `mindhead project add` shows the branches and asks. | none: add a card |
| PRJ-6 | M1-S5 | `mindhead project add` asks for the main branch. | none: add a card |
| PRJ-11 | M1-S5 | `mindhead project set` prints the setting, the value and the permitted values. | none: add a card |
| PRJ-23 | M1-S5 | The clients show the setting and the cause. | none: add a card |
| PRJ-26 | M1-S5 | The clients show the unknown name. | none: add a card |
| PRJ-51 | M1-S5 | `mindhead project add` offers the mode. | none: add a card |
| PRJ-63 | M1-S5 | `mindhead project set` shows the text. | none: add a card |
| ISO-44 | M2-S1 | The command line shows which of the two causes applies. | none: add a card |
| EGR-46 | M2-S3 | The command line offers the mode `allowlist` when a person makes a project. | none: add a card |
| EGR-43 | M2-S4 | The command line shows the notice with the failure and the rules in effect. | none: add a card |
| EGR-44 | M2-S4 | The command line shows `running` and the network fault. | none: add a card |
| TRN-65 | M2-S5 | The command line tells the person to start the workspace again. | none: add a card |
| LFC-7 | M2-S7 | `mindhead ls` shows `unreachable`. | none: add a card |
| LFC-55 | M2-S7 | `mindhead ls` shows the network fault and its cause. | none: add a card |
| LFC-39 | M2-S7 | A client shows the error text of the failed step to the person. | none: add a card |
| STO-34 | M2-S9 | `mindhead ls` shows the name, the host and the owner. | none: add a card |
| HST-24 | M2-S10 | `mindhead host` shows the condition and its repair. | none: add a card |

## M3-S16 Carried parts of agents, git and removal (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-17 | M0-S3 | A login, a key and a secret with known texts are absent from the store and its copies. | none: add a card |
| DAT-38 | M0-S3 | The git reference of the saved work is deleted or kept in the mirror. | none: add a card |
| CMP-2 | M0-S4 | For a project on a remote host, the originals of login and secret stay on the machine of the person. | none: add a card |
| ENG-2 | M1-S1 | The recorded limits of all engine commands of a start and a removal of a workspace. | none: add a card |
| ENG-20 | M1-S1 | The host-loss confirmation of a person ends the record. | none: add a card |
| ENG-32 | M1-S1 | A collected command that reaches its wait limit of 30 seconds (TRN-51). | none: add a card |
| ENG-35 | M1-S1 | A git host without an answer. | none: add a card |
| ENG-35 | M1-S1 | A package registry without an answer. | none: add a card |
| TRN-4 | M1-S1 | Only a host with SSH settings starts `ssh` (together with TRN-3). | none: add a card |
| HST-6 | M1-S2 | Two real SSH targets with the same port. | none: add a card |
| HST-8 | M1-S2 | A real remote host without a connection. | none: add a card |
| IMG-2 | M1-S3 | The harness is below `/opt/mindhead`. | none: add a card |
| IMG-5 | M1-S3 | A real login and a project secret are absent from all images. | none: add a card |
| IMG-6 | M1-S3 | A real login and a project secret are absent from labels and history. | none: add a card |
| IMG-16 | M1-S3 | The harness package comes from `build.registry`. | none: add a card |
| TST-51 | M1-S3 | The definitions of the harness image. | none: add a card |
| HST-58 | M1-S4 | The removal of a real second host. | none: add a card |
| IMG-46 | M1-S4 | Two workspaces on two hosts have the same contents. | none: add a card |
| IMG-34 | M1-S4 | `keptVersions` has the versions of HRN-28. | none: add a card |
| IMG-36 | M1-S4 | The controller sets `lastGood` when an image of a harness starts a workspace. | none: add a card |
| GIT-8 | M1-S5 | The same test for a publication and for pull requests. | none: add a card |
| GIT-9 | M1-S5 | `takeCommits` from the repository of a real workspace. | none: add a card |
| GIT-53 | M1-S5 | A hook for a push in the git configuration of the person does not start at a publication. | none: add a card |
| DAT-22 | M2-S1 | The procedure with a login and a secret of a project. | none: add a card |
| DAT-23 | M2-S1 | The message of a removal that a person requested, one time, with the cause and the next step. | none: add a card |
| LNK-21 | M2-S6 | A client tells the person to look at the terminal after an input without an answer. | none: add a card |
| LNK-41 | M2-S6 | A snapshot of a repository with much Git LFS data sends its progress at least every 30 seconds. | none: add a card |
| LNK-42 | M2-S6 | A snapshot without progress for 3 minutes is a failed snapshot, and no volume goes away. | none: add a card |
| LFC-3 | M2-S7 | The store has `removing` before the first engine command of a removal. | none: add a card |
| LFC-23 | M2-S7 | The supervisor types the task prompt for a harness without a prompt argument, and the event `told` sets the mark. | none: add a card |
| GIT-17 | M2-S7 | A publication request puts no commit of an agent into the repository volume. | none: add a card |
| GIT-21 | M2-S7 | In a recovery of saved work, the branch starts at the saved commit. | none: add a card |
| LFC-27 | M2-S8 | A new controller continues an incomplete removal without a command. | none: add a card |
| LFC-51 | M2-S8 | The removal of an adopted workspace after a takeover makes a snapshot. | none: add a card |
| STO-33 | M2-S9 | A removal from a controller that is not the owner changes nothing. | none: add a card |
| CLI-10 | M3-S2 | `host add` with a real remote host, and a workspace on it that gets no account login. | none: add a card |
| CLI-11 | M3-S2 | `host login` opens the shared connections. | none: add a card |
| CLI-19 | M3-S2 | The controller does the removal, and the saved work is in the mirror. | none: add a card |
| CLI-50 | M3-S2 | `read` shows a report of an agent with visible signs. | none: add a card |
| CLI-54 | M3-S2 | A removal with a failed snapshot removes the workspace and records the loss. | none: add a card |
| CLI-55 | M3-S2 | A real snapshot with an omitted item keeps the workspace. | none: add a card |
| HRN-6 | M3-S3 | The harness of the first complete case does not update itself. | none: add a card |
| AST-28 | M3-S4 | The result of the harness tests of a real version decides. | none: add a card |
| AST-30 | M3-S4 | An automatic delivery in the state `unknown` writes no text. | none: add a card |
| HRN-25 | M3-S6 | The same procedure with a real remote host as the second host. | none: add a card |
| HST-54 | M3-S7 | Start one workspace on a real remote host before and after the permission. | none: add a card |
| LGN-34 | M3-S8 | A renewal in a room on a real remote host. | none: add a card |
| GIT-11 | M3-S9 | Search a real remote host for the login after a start and a publication. | none: add a card |
| SNP-31 | M3-S10 | The full procedures for SNP-2 to SNP-10, SNP-12 to SNP-15 and SNP-38 run for a checkpoint and a snapshot in one test table. | none: add a card |
| SNP-26 | M3-S11 | `mindhead rm` prints the mirror path, the git reference and the omitted items after a real removal. The controller part has its test here. | none: add a card |

## M4-S5 Terminal (10 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| TRN-57 | M2-S5 | The terminal in the window shows that the link closed. | none: add a card |

## M4-S8 Review: checkpoints, test runs and comparison (14 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-27 | M2-S1 | The files of table 14 that later sprints write: checkpoint, test run and message. | none: add a card |
| CMP-7 | M2-S5 | The events of the test runs. The agent state comes in M3-S4 and the repository changes come in M4-S7. | none: add a card |

## M4-S12 Pages for hosts, projects and removal, and the Environment view (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DGN-39 | M0-S4 | The window opens the explanation in one action. | none: add a card |
| ENG-28 | M1-S2 | The window shows that the containers of a host are not known. | none: add a card |
| ENG-29 | M1-S2 | The usage values and the blocked connections of a workspace use `showKnown` in each client. | none: add a card |
| ENG-30 | M1-S2 | The window shows no zero and no empty list for a workspace value that is not known. | none: add a card |
| ENG-31 | M1-S2 | The cause comes after the words in the window. | none: add a card |
| HST-42 | M1-S2 | The window shows each load value with its time. | none: add a card |
| INS-12 | M1-S2 | The window opens without an engine and shows the step that adds a remote host. | none: add a card |
| IMG-39 | M1-S3 | The window shows the type and the last line during a start. | none: add a card |
| IMG-13 | M1-S4 | The window shows the digest and its time. | none: add a card |
| IMG-33 | M1-S4 | The window marks the workspace and offers the move. | none: add a card |
| GIT-4 | M1-S5 | The window shows the cause and the time. | none: add a card |
| GIT-51 | M1-S5 | The window shows the branches before the addition. | none: add a card |
| GIT-52 | M1-S5 | The two clients show the text of `directoryLines`. | none: add a card |
| PRJ-6 | M1-S5 | The window asks for the main branch. | none: add a card |
| PRJ-17 | M1-S5 | The clients show the problems of a project. | none: add a card |
| PRJ-51 | M1-S5 | The window offers the mode. | none: add a card |
| PRJ-63 | M1-S5 | The window shows the text. | none: add a card |
| EGR-46 | M2-S3 | The window offers the mode `allowlist` when a person makes a project. | none: add a card |
| EGR-44 | M2-S4 | The window shows `running` and the network fault. | none: add a card |
| STO-34 | M2-S9 | The window shows the name, the host and the owner. | none: add a card |
| STO-48 | M2-S9 | The window shows the link of the owner before the confirmation of a takeover. | none: add a card |
| HST-24 | M2-S10 | The window shows the condition and its repair. | none: add a card |
| HRN-7 | M3-S3 | The window shows the fact at the selection of a harness. | none: add a card |
| HRN-66 | M3-S3 | The window shows the notice about the terms. | none: add a card |
| AST-41 | M3-S4 | The window shows the three values. | none: add a card |
| HRN-18 | M3-S6 | The window shows the time of the last registry answer and the cause of a later failure. | none: add a card |
| HRN-23 | M3-S6 | The window shows the version, the test and the cause of a failed harness test. | none: add a card |
| HRN-26 | M3-S6 | The window shows a host that does not use the current version, with its version and the cause. | none: add a card |
| HRN-31 | M3-S6 | The window shows the pin and the newest version. | none: add a card |
| HST-39 | M3-S7 | The window shows the login policy when a person adds a remote host. | none: add a card |
| HST-40 | M3-S7 | The window tells that keys still go to the host. | none: add a card |
| HST-55 | M3-S7 | The window asks if account logins can go to the host. | none: add a card |
| LGN-45 | M3-S7 | The window tells before a sign-in that only a key operates. | none: add a card |
| PRJ-38 | M3-S8 | The window lists the workspaces with the old value after a change of a secret. | none: add a card |
| PRJ-61 | M3-S8 | The window names the secrets that do not go to the host before a start. | none: add a card |
| GIT-16 | M3-S9 | The window shows the git host and the command after a refused login. | none: add a card |
| GIT-44 | M3-S10 | The window marks an incomplete list of issues. | none: add a card |
| GIT-46 | M3-S10 | The window shows the list of issues as not known. | none: add a card |
| GIT-55 | M3-S10 | The window lets the person get each page of issues. | none: add a card |
| SNP-62 | M3-S11 | The window shows each saved work with its workspace, its time and its size. | none: add a card |
| SNP-20 | M3-S12 | The window shows the failure or all omitted items before it asks for the loss confirmation. | none: add a card |
| SNP-53 | M3-S12 | The window shows the ignored files before a removal. | none: add a card |
| SNP-54 | M3-S12 | The window shows the size of each other volume before a removal. | none: add a card |
| PRJ-59 | M3-S12 | The window lists the mirrors of removed projects. | none: add a card |
| HST-34 | M3-S13 | The window shows the command `mindhead host login <name>` for a refused login. | none: add a card |
| HST-63 | M3-S13 | The window shows each workspace, its saved work and the possible loss before the confirmation. | none: add a card |
| SNP-58 | M3-S13 | The window shows the last saved commit and its time for each workspace of a lost host. | none: add a card |
| NAV-36 | M4-S3 | The Environment view exists and shows the network and the isolation. | none: add a card |

## M4-S13 Carried parts of the window (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| STO-4 | M0-S2 | The window shows the failure of a change that no client requested (listener of M0-S2-T04). | none: add a card |
| STO-23 | M0-S2 | A client that connects gets the state of all good records. | none: add a card |
| STO-24 | M0-S2 | The window shows the workspace and the harness name. | none: add a card |
| DAT-41 | M0-S3 | The window uses `createClientStorage` only, and a browser test reads the local storage after each view. | none: add a card |
| DGN-22 | M0-S4 | The window removes the message of an ended problem. | none: add a card |
| TST-58 | M1-S1 | The workflow `e2e.yml` also runs `bun run test:browser`. | none: add a card |
| EGR-43 | M2-S4 | The window shows the notice with the failure and the rules in effect. | none: add a card |
| LNK-13 | M2-S5 | The window refuses to save a file without the version check. | none: add a card |
| LNK-39 | M2-S5 | The window tells the person one time to start the workspace again. | none: add a card |
| LNK-29 | M2-S6 | `repo.discard` and `repo.restore` make a real undo point and then change the files. | none: add a card |
| LFC-7 | M2-S7 | The window shows `unreachable`. | none: add a card |
| LFC-8 | M2-S7 | The two clients show `unreachable` for a link that is down. | none: add a card |
| LFC-9 | M2-S7 | The two clients show the stored state, the cause and the time of the last answer. | none: add a card |
| LFC-52 | M2-S7 | The two clients show the state of the main container and the word "adopted". | none: add a card |
| LFC-55 | M2-S7 | The window shows the network fault and its cause. | none: add a card |
| ENG-23 | M2-S7 | The two clients show no `stopped` for a list that is not known. | none: add a card |
| LFC-53 | M2-S8 | The two clients show the state of the container of an adopted workspace after a host check. | none: add a card |
| STO-51 | M2-S9 | The person sees the message in the needs list one time. | none: add a card |
| CMP-16 | M3-S1 | The window gets the three kinds of objects through the server in a new browser session. | none: add a card |
| CMP-41 | M3-S1 | A second browser shows the same seen mark. | none: add a card |
| API-2 | M3-S1 | The state connection of the window offers `mindhead` and the token. The terminal connection of the CLI is in M3-S2. | none: add a card |
| API-12 | M3-S1 | The status `413` occurs for a body above the size limit. | none: add a card |
| CLI-7 | M3-S2 | The address that the browser opens shows the window. | none: add a card |
| AST-27 | M3-S4 | The window shows one notice for the agent run. | none: add a card |
| AST-31 | M3-S4 | The window shows the question. | none: add a card |
| AST-36 | M3-S4 | The change is in the window in less than 1 second. | none: add a card |
| AST-43 | M3-S4 | The needs list of the window has the agents of table 4. | none: add a card |
| CLI-23 | M3-S5 | An entry that the window deleted makes the position of the CLI old. | none: add a card |
| GIT-26 | M3-S9 | The window tells about changes without a commit with each publication and pull. | none: add a card |
| GIT-30 | M3-S9 | The window shows a number of commits as not known. | none: add a card |
| GIT-33 | M3-S9 | The window shows the commits, the changed files, the branch and the title before it accepts an approval. | none: add a card |
| GIT-42 | M3-S10 | The window shows the push and the pull request as two results. | none: add a card |
| GIT-43 | M3-S10 | The window shows a part of the pull request state as not known. | none: add a card |
| SNP-68 | M3-S10 | Undo a change of a file with `repo.discard` and `repo.restore`, and find its undo point after 50 automatic checkpoints. | none: add a card |
| CLI-25 | M3-S10 | `search` also finds the kept text and gives the hits of Search with their limits. | none: add a card |
| API-43 | M4-S1 | `file.list` of a directory with 5001 files tells that items are absent. | none: add a card |
| API-42 | M4-S1 | The kind `inboxEntry` has each entry of table 2 of Navigation. | none: add a card |
| API-42 | M4-S1 | The kind `preview` has the address and the condition of each preview. | none: add a card |
| NAV-47 | M4-S3 | A review note and a commit message use `DraftField` and come back after a reload. | none: add a card |
| CHT-35 | M4-S6 | The search reads the same records with the same readers (SRC-52). | none: add a card |

## M5-S1 Agent command (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| LNK-32 | M2-S6 | `agent.wait` and `agent.answered` answer after 20 seconds that there is no result. | M5-S1-T06, M5-S1-T11 |
| LNK-36 | M2-S6 | The controller keeps the report of a child agent until `agent.got`. | M5-S1-T11 |
| NAV-10 | M4-S4 | A real agent asks a question, and `inbox.answer` gives the answer to it. | M5-S1-T06, M5-S1-T10 |

## M5-S2 Goals, tasks and attempts (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-11 | M0-S3 | A retry of a task with a renamed workspace gives two correct attempts. | M5-S2-T02 |
| DAT-43 | M0-S3 | `mindhead show --history` tells that older events are absent. | M5-S2-T10 |
| LFC-46 | M2-S7 | A task has one attempt after an interrupted start, and the count for the start limit does not change. | M5-S2-T06 |
| HRN-64 | M3-S3 | `mindhead spawn` with such a harness is refused. | M5-S2-T01 |
| HRN-65 | M3-S3 | A planned task with such a harness is refused. | M5-S2-T01 |

## M5-S3 News and interruptions (13 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| CLI-53 | M3-S2 | An approval of the entry does the operation, and a refusal does not. | M5-S3-T10, M5-S3-T11 |
| AST-33 | M3-S4 | A real orchestrator gets the detail text as a quote. | none: add a card |
| AST-45 | M3-S4 | The orchestrator gets the notice, and the window shows the notice for an agent without one. | none: add a card |
| DLV-29 | M3-S5 | News of a real task go to the orchestrator in one delivery. | M5-S3-T01 |
| DLV-36 | M3-S5 | A report of an agent is a quote in the news. | M5-S3-T01 |
| NAV-10 | M4-S4 | A real start limit of a project and a failed turn of an orchestrator make their entries. | none: add a card |

## M5-S4 Acceptance and task decisions (14 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| GIT-23 | M2-S7 | The agent command `mindhead sync` calls the refresh and prints its answer. | M5-S4-T12 |
| GIT-20 | M2-S7 | A handover that an agent requests with the agent command is refused unless the agent is the parent agent or the orchestrator of the two workspaces. | M5-S4-T01 |
| GIT-24 | M2-S7 | The answer of the agent command `mindhead sync` for a failed refresh contains the cause and the age of the commits. | M5-S4-T12 |
| API-45 | M4-S1 | `task.drop`, `orchestrator.reset` and `orchestrator.remove` use `confirmEffect`. | none: add a card |
| NAV-34 | M4-S3 | The acceptance waits for a real orchestrator, through `task.accept`. | none: add a card |

## M5-S6 Usage (14 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DLV-45 | M3-S5 | A real end of a usage limit and a limit try start one delivery. | M5-S6-T09 |
| NAV-10 | M4-S4 | A real usage limit makes its entry with its end time. | M5-S6-T11 |
| SUP-29 | M5-S3 | The end time comes from the provider status and not only from the agent status. | M5-S6-T07, M5-S6-T11 |
| SUP-30 | M5-S3 | A limit without an end time ends through limit tries, and the notice has the time of the next one. | M5-S6-T07 |
| SUP-31 | M5-S3 | Do the procedure with the real provider status and a limit without an end time. | M5-S6-T09 |
| SUP-58 | M5-S3 | Do the procedure with a limit without an end time. | M5-S6-T09 |

## M5-S7 Models and moves of agents (12 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-36 | M0-S3 | An agent starts with a custom harness, and the client shows a refused definition. | none: add a card |
| IMG-51 | M1-S4 | A new version during a turn of an agent starts no move. | none: add a card |
| IMG-52 | M1-S4 | An idle workspace of a project with the setting `off` stays. | M5-S7-T08 |
| CLI-16 | M3-S2 | `model` lists the models and changes the model of an agent. | none: add a card |
| API-42 | M4-S1 | The kind `model` has the facts about models. | none: add a card |
| NAV-44 | M4-S3 | The settings parts for models and custom harnesses exist. | none: add a card |

## M5-S8 Skill library (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-29 | M2-S1 | The record of the delivered skills with their content revision. No file is delivered before that sprint. | M5-S8-T03 |
| NAV-10 | M4-S4 | A real public skill that waits makes its entry, and `inbox.skill` ends it. | M5-S8-T10 |
| AGC-40 | M5-S1 | The list comes from the real skill library and the real approvals. | M5-S8-T13 |
| AGC-41 | M5-S1 | The search reads the real library and the public repositories of the project. | M5-S8-T13 |
| AGC-42 | M5-S1 | The text and the files come from the real library. | M5-S8-T13 |

## M5-S9 Skill assessment (12 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-20 | M2-S1 | The labels of a room and of an assessment container. The network label is in M2-S3-T01. | none: add a card |
| AGC-43 | M5-S1 | The command starts a real assessment with the selected model. | none: add a card |

## M5-S10 Templates and saved commands (11 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| CLI-52 | M3-S2 | `run` ends with the exit code of the saved command. | none: add a card |
| CLI-26 | M3-S10 | The two saved commands come from `mindhead command put`, and the rules TPL-18 to TPL-24 apply. | none: add a card |
| NAV-44 | M4-S3 | The settings part for templates and saved commands exists. | none: add a card |

## M5-S11 Schedules (13 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| NAV-44 | M4-S3 | The settings part for schedules exists. | none: add a card |
| NAV-10 | M4-S4 | A failed schedule run and a schedule that the controller switched off make their entries. | M5-S11-T08 |
| CLI-59 | M5-S3 | The entries for failed schedule runs and schedules that are off. | none: add a card |

## M5-S12 Window parts of orchestration and carried parts (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DAT-16 | M0-S3 | A start with a skill in a second project asks for a new approval. | none: add a card |
| ENG-1 | M1-S1 | A question to a provider gives one of the three results. | none: add a card |
| ENG-35 | M1-S1 | A provider without an answer. | none: add a card |
| CMP-34 | M2-S8 | The adoption of a second orchestrator is tested with a real orchestrator of the project. | none: add a card |
| STO-36 | M2-S9 | A real agent command goes only to the owner. | none: add a card |
| HRN-4 | M3-S3 | An orchestrator with the agent command asks for a change of a definition. | none: add a card |
| AST-40 | M3-S4 | The board of an orchestrator shows the last known state. | none: add a card |
| AST-42 | M3-S4 | The board of an orchestrator has the three values for each task. | none: add a card |
| DLV-48 | M3-S5 | An agent, its orchestrator and its parent send an authorization with the agent command. | none: add a card |
| HRN-58 | M3-S6 | The agent command and the orchestrator send an exception, and the controller refuses it. | none: add a card |
| PRJ-62 | M3-S8 | The answer of the agent command `spawn` names these secrets. | none: add a card |
| GIT-36 | M3-S9 | A real orchestrator sends an approval, and the controller refuses it. | none: add a card |
| GIT-59 | M3-S10 | An agent and an orchestrator send an approval through the agent command, and the controller refuses it. | none: add a card |
| SNP-63 | M3-S11 | The agent command gives no way to delete saved work, and the controller refuses an agent request that tries it. | none: add a card |
| SNP-21 | M3-S12 | An agent request with a loss confirmation is refused at the agent command. The controller function refuses it now. | none: add a card |
| PRJ-42 | M3-S12 | A real orchestrator with open tasks is removed first and starts nothing. A record with the role shows it now. | none: add a card |
| HST-62 | M3-S13 | An agent request that tries to confirm a lost host is refused at the agent command. The controller function refuses it now. | none: add a card |
| NAV-9 | M4-S3 | The causes of waits come from real tasks that wait for a dependency, a full host and an `offline` host. | none: add a card |
| NAV-44 | M4-S3 | The Usage page and the usage preferences have their one place in the window. | none: add a card |
| NAV-44 | M4-S3 | The settings part for skills exists. | none: add a card |
| NAV-36 | M4-S3 | The Environment view shows the skills of the agent. | none: add a card |
| SRC-9 | M4-S10 | Keep the texts of questions, answers and reports with `keepText`, and find each one with `search`. | none: add a card |
| SRC-35 | M4-S10 | Show a real question, answer and report of an agent as a step of the kind Mindhead. | none: add a card |
| SRC-9 | M4-S10 | Keep the texts of tasks with `keepText`, and find one with `search`. | none: add a card |
| ACC-25 | M4-S11 | The charts of the Usage page have a `DataText` with the same values. | none: add a card |
| AGC-19 | M5-S2 | `--skill` puts the real files of a skill into the workspace of the task. | none: add a card |
| AGC-21 | M5-S2 | The activity of an agent whose provider is at a usage limit has the provider and the end time. | none: add a card |
| CLI-58 | M5-S3 | Before `approve`, the CLI shows the data of SKL-22 for a public skill. | none: add a card |
| CLI-60 | M5-S3 | An approval of a public skill applies only to the content revision that the CLI showed. | none: add a card |
| GDE-39 | M5-S5 | The controller gives the skills `find-skills` and `mindhead` to each orchestrator. | none: add a card |

## M6-S2 Devices (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| LNK-11 | M2-S5 | The window tells that a function is not available. | M6-S2-T06 |
| AGC-39 | M5-S1 | The user of a device comes from a real device session. | M6-S2-T13 |

## M6-S3 Demo mode (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| CMP-42 | M3-S1 | Demo mode makes a new server token at each start. The procedures of CMP-12, CMP-13 and CMP-37 run again in demo mode. | M6-S3-T03 |

## M6-S4 Diagnostics (12 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| DGN-3 | M0-S4 | Each event of table 2, caused through its subsystem, gives its entry. | none: add a card |
| IMG-34 | M1-S4 | The command `mindhead prune`. | M6-S4-T10 |
| IMG-38 | M1-S4 | `mindhead prune` prints the lines of `pruneLines`. | M6-S4-T10 |
| HST-26 | M2-S10 | After a deep examination that succeeds, the value is possible. | none: add a card |
| CLI-9 | M3-S2 | `doctor --deep` starts a test container. | none: add a card |

## M6-S6 Performance (15 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| CLS-38 | M4-S2 | The traffic of the reference workload with real supervisors, on the reference machine. | M6-S6-T02 |

## M6-S7 Threat model verification (18 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| CLI-65 | M6-S4 | `token replace` closes each connection with the old token (THR-7) before it prints the new sign-in link. | none: add a card |

## M6-S8b Carried parts of the release milestone (0 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| INS-10 | M0-S1 | Record each file write of the controller during the end-to-end suite and show that each path is in a location of table 1 or came from a command. | none: add a card |
| DAT-34 | M0-S3 | Each file, made by its usual operation, is in its directory and there is no other file. | none: add a card |
| LNK-2 | M2-S5 | The operations of the catalog rows that have `notReady`. The device methods are the last ones. | none: add a card |
| LNK-3 | M2-S5 | The data or the receipt of the catalog rows that have `notReady`. | none: add a card |
| STO-35 | M2-S9 | Each method that a later sprint adds is refused for a controller that is not the owner. | none: add a card |
| STO-56 | M2-S9 | The two repairs that the message names exist as commands. | none: add a card |
| PRJ-46 | M3-S12 | The permission for a real serial device goes away with the project. A record in the store shows it now. | none: add a card |
| API-40 | M4-S1 | Each method of `LATER_METHODS` has a handler, and the list is empty. Each sprint between that builds a method removes its name, or the first test of M4-S1-T11 fails. `token.replace` is the last one. | none: add a card |
| API-42 | M4-S1 | The kinds `forward` and `device` have their live condition. | none: add a card |
| CLS-37 | M4-S2 | The window meets the requirements of Client state in demo mode through the same client path. | none: add a card |
| NAV-36 | M4-S3 | The Environment view shows the devices of the workspace (the panel of M6-S2-T14). | none: add a card |

## M6-S9 Release (14 cards now)

| Requirement | From | What is left | Card that names it in its text |
| --- | --- | --- | --- |
| CLI-42 | M3-S2 | The field names agree with those of the release before. | none: add a card |
| AST-50 | M3-S4 | The release check compares the tested versions with the fixtures in the release. | none: add a card |
| ACC-36 | M4-S5 | A real screen reader says that the input is not available. | none: add a card |
| ACC-35 | M4-S5 | The transcript of a real screen reader has at most 10 lines for one announcement. | none: add a card |
| CHT-35 | M4-S6 | A real run of the harness of the first complete case is compared with its chat, in the real-model test. | none: add a card |
| PRV-36 | M4-S9 | Do the pick with a real screen reader and find each element in its transcript. | none: add a card |
| ACC-49 | M4-S11 | The screen reader suite does each task of table 2. Its package `tests/screenreader/` does not exist before that sprint. | M6-S9-T08 |
| ACC-1 | M4-S11 | A person examines each criterion with the result `not examined`, also on the pages that M5 and M6 add. | none: add a card |
| ACC-50 | M4-S11 | A person does the tasks with a screen reader and adds the nine rows of the first release. | M6-S9-T13 |
| ACC-56 | M4-S11 | A daily user of a screen reader does the tasks and adds the nine rows. | M6-S9-T13 |
| GDE-33 | M5-S5 | A person does the trials of the plan with real models for the guide revision of the release. | none: add a card |
| GDE-36 | M5-S5 | The records of the real trials have the exact model version. | none: add a card |
| GDE-37 | M5-S5 | The command histories of the real trials are compared with the criteria. | none: add a card |
| GDE-38 | M5-S5 | The fractions of the real trials are in the release record. | none: add a card |
| GDE-43 | M5-S5 | 10 real trials exist for each scenario and model. | none: add a card |
| GDE-44 | M5-S5 | The release procedure runs `bun scripts/guide/check-evaluation.ts` and stops at `RELEASE REFUSED`. | none: add a card |
| GDE-45 | M5-S5 | The release procedure examines the origin of each real trial for a publication without a permission. | none: add a card |
| SKL-63 | M5-S9 | The row of each measured real model in `docs/release/skill-assessment.md`. A run needs a paid account, thus a person starts `bun run measure:assessment` before the release. | none: add a card |
| DMO-40 | M6-S3 | The release workflow runs `bun scripts/scan-sample-data.ts` before it makes a release, and a finding stops the release. | none: add a card |
| INS-1 | M6-S5 | The release workflow makes the program file of each platform, and a check lists the files of the release. | none: add a card |
