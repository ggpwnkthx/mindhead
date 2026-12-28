# Reports of the hardening agents

## h-frame

h-frame done, commit fc9c6b5 on mindhead/h-frame (only docs/build changed). DID: new card lines Secondary/Gives/Uses + size limits + split rule (templates/task.md); plan.py check enforces them (35 error codes, grouped by card with a fix line; check --local <files> for parallel work), new commands names, carried [--open], milestones; tools/plan_test.py (33 mutation cases). AGENTS.md rewritten (103 lines). conventions.md: result type with 8 causes + externalText, 5.7 ground names, 6.5 all stand-ins, 6.7 public servers (MINDHEAD_ALLOW_PUBLIC), 7 scripted harness directives, 10 cross-milestone decisions. New: names.md (123 rows, 185 names, 82 wrong names flagged), spec-gaps.md (72 rows), milestones.md, review/hardening.md, review/carried-open.md (361 open rows). roadmap: 10 requirement moves, 7 carry sprints (M2-S11, M3-S15, M3-S16, M4-S12, M4-S13, M5-S12, M6-S8b; skeleton files without cards), 241 carried rows retargeted, early-parts table, person-check list for M6-S9. Rewritten as standard: M0-S1 (0 errors), M3-S5-T04 -> T04/T04b/T04c, M6-S7-T02 -> T02/b/c/d; machine identifier card moved to M2-S9-T02b (M6-S4 renumbered). CHECKED: plan_test.py 33 cases 0 failed; plan.py check runs in 0.6 s: 71 files, 4378 errors (expected work list): M0 100, M1 340, M2 563, M3 1082, M4 888, M5 757, M6 648. LEFT: the hardening of 70 sprint files; cards for the 7 carry sprints; after the merge run plan.py milestones and carried --open again and reconcile the 'to confirm after the merge' names (names.md wins, then the Gives of the giving card). Signatures of other sprints in the two worked cards are my proposals, not yet given by their cards.


## h-m0

h-m0 is done and committed: 5 sprint files, checker errors 243 -> 0 (--local and full). plan_test: 33 cases, 0 failed. docs/specs and src have no change.
Cards: M0-S2 12->13, M0-S3 14->23, M0-S4 14->15, M1-S1 14->14, M1-S2 15->17. All 69 old cards changed, 13 parts added. Splits: M0-S2-T01, M0-S3-T02/05/06/07/09/14, M0-S4-T01, M1-S2-T15. No carried-open row was for these sprints.
How checked: I read all 69 old cards in full, wrote the M0 cards again by hand, and read the M1 cards again after a scripted edit. I ran no card: no product code exists. Small trials on this machine: a RecordKind list passes the type check, the store worker starts in a compiled program, bun test runs a *.fixture.ts by its path.
Design repairs to review: (1) a removed workspace deletes only the rows of table 8; other records then refer to the removal record, which findMissingReferences accepts. (2) startController does host checks only with the option programs (dev script: --hosts). (3) HostOutcome/HostCause are replaced by Outcome. (4) No card runs grep to find a name now.
Additions to the specification (for spec-gaps.md): a workspace removal also deletes queueStatus, seenMark and credentialCopy (M0-S3-T09); the deletion of a removal record deletes the records that refer to it (T09b); names of the files that table 9 leaves open (T12). Not marked with these words in the cards: causes of bad records (M0-S2-T10), events request.failed, supervisor.log_absent, controller.fatal and controller.fatal_told (M0-S4), machine.engines (M1-S2-T15b), and "This machine-2" for a used name (M1-S2-T01).
Names that names.md lacks: Known/known/notKnown/showKnown (src/shared/known.ts), startController, Controller, Problems/createProblems, Logger, logEvents, ErrorBody/makeError, controllerFiles, writePrivateFile, openPrivateValues, HostRecords, HostStatus, HostService, mayStartOn, HostView.
Requested from other sprints: M3-S3-T01 must change, not create, src/shared/harness-definition.ts. M6-S4-T07 must change src/shared/tar.ts and its test. M6-S7-T02/02b/02c: listContainers and ContainerData come from M1-S1-T09, and readEngine/changeEngine have a different signature. M2-S1 defines a second EngineFacts (M1-S2-T02 has one). M3-S8 must use src/controller/components/start-controller.ts. M1-S5 demo: checkHost has a new signature and the text is "not known: Time limit". M6-S6 need not add maxWorkspaces to the host.
Not in the task: I removed the old sections "Coverage" of M1-S1 and M1-S2 (not in the template, wrong targets).
Weak points: a rule of hardening.md 9 keeps old titles, so the titles of the first parts M0-S2-T01, M0-S3-T02/05/06/07/09/14 and M1-S2-T15 are wider than their contents. Two types say "not known": Observed (M0-S3-T08, keeps the last value) and Known (M1-S2-T02); I kept the two.


## h-m2a

h-m2a: M2-S1 to M2-S5 hardened and committed on mindhead/h-m2a. Only the five sprint files changed.
Cards before -> after (all original cards changed): S1 15->16, S2 10->10, S3 12->16, S4 12->13, S5 15->22.
Checker: `check --local` 188 errors -> 0, 61 names to confirm after the merge. Plain `check` per file is NOT at 0 yet: S1 26, S2 9, S3 10, S4 11, S5 5, all [uses-nogive]: the M0/M1 cards in my branch have no Gives yet. Run it again after the merge. plan_test.py: 33 cases, 0 failed.
Read in full: all 64 original cards. The hardened cards were written from them with the requirement text. I read most of the generated S4 and S5 cards again, not all 77 a second time. No step was run as code.
Carried in: ISO-35 is in M2-S5-T14 (Secondary), with tests.
Additions that the specifications lack: helper container name; owner volume mindhead-<id>-owner at /mindhead/owner; proxy head, connect and tunnel buffer limits; gate limits 128 processes/256 MiB; gate check 2 s, rollback probe 10 s; record kind gateReplacement; terminal identifier form and size 1-1000; ports read each 2 s; 256 terminals/1024 ports/4096 characters; guest line 1 MiB; SIGKILL 1.5 s after term.close; text for a function that the controller lacks.
Needed, not in names.md: runHostCommand, HostRoute, EngineRefusal, ObjectKind, inspectObject, readEngineFacts, readSystemFacts, createImageBuilder, ensureWorkspaceImages, MindheadFiles, Store, openStore, runOperation, auditResult, workspace (record), makeTestCertificate, PRODUCT_VERSION, buildProgram, checkSource, stripControlCharacters.
For other sprints: createWorkspaceObjects has a parameter ids and returns targets. HostEngine has openStream. workspaceLink(engine, container, workspaceId, deps) opens the real link. TerminalClients is made in M2-S5-T10b/T12b: M2-S6-T14 must change it, not make it. M2-S6-T08 StateEvents overlaps SupervisorStatus (M2-S5-T13), same event form. setNetworkFault of M2-S7-T15 repeats updateNetworkFault (M2-S4-T10). M2-S8-T10 must call resumeReplacement. offerAllowlist (M2-S3-T11) overlaps networkOffer of M1-S5.
Not repaired: the overlaps above, because they are in files of other agents. AGENT_STATES (M2-S5-T13b) can move to the agent status file of M3-S4.


## h-m3a

M3-S1 to M3-S5 hardened, committed on mindhead/h-m3a (docs/build/m3-agent/sprint-01..05.md only).
1. Cards before -> after: S1 11->14, S2 15->24, S3 11->19, S4 12->18, S5 17->24. All cards changed. S2 and S5 are at the limit of 24.
2. Checker errors (check --local) before: 62, 97, 64, 49, 67 for the files one by one (346 in one run of all five). After: 1. plan_test: 33 cases, 0 failed. docs/specs and src: no change.
3. NOT repaired: M3-S3-T06 changes src/container/main.ts, "which no earlier card creates". names.md gives it to M2-S3-T02; my base does not have that. It goes away only if that sprint creates the file.
4. Read: all 66 original cards in full. Of the 99 final cards, I read files, Gives, goal, steps and tests of each one through `plan.py card`; many Uses lists (made by a script) and the last corrections in S5 I left to the checker. No code was run: the expected pass counts are computed from the test tables, not measured.
5. Splits: S1 T08,T10; S2 T02,T06,T07,T08,T09,T10,T13,T14; S3 T02,T03,T08,T09,T10; S4 T02,T05,T08,T09; S5 T01,T06,T07,T14 (T04/T04b/T04c: the finished text kept, only names, Uses and dependencies adapted).
6. Carried rows, all placed: DGN-4, DGN-16, STO-3, STO-13, STO-42 in S1; ENG-28 S2-T02b; HST-49 S2-T06b; TST-10 S3-T04; PRJ-21 S3-T03b; LNK-26 S4-T09b; LNK-22 S5-T01.
7. To confirm after the merge: 142. Most by giving card: M2-S7-T01, M0-S4-T01, M0-S4-T06, M2-S7-T11, M2-S7-T14, M2-S5-T04, M0-S2-T01. List: plan.py check --local on the five files.
8. Requested from others: M2-S7-T01 LifecycleDeps with store, clock, ids, logger, directories, hosts, projects, links, agentCommands; M2-S5-T07 WorkspaceLink.sendFrame and status(); M2-S5-T05 Supervisor.addHandler; M1-S5 ProjectService.add with caller; M0-S4 Controller.problems; M2-S7-T10 setupNotice in the workspace record; M2-S3-T02 creates src/container/main.ts. M4-S10 must replace the direct write of recordTurn; M5-S3 connects OrchestratorNews to NewsQueue; M5-S6 gives LimitInfo.
9. Additions to the specs (state, status): SHA-256 revision of state; objects.harness, problem, queues; agent fields runId, background, exitCode, signal, lastKnown; workspace fields operationId, createdAt, pinnedAt; terminal message `ended`; 2000 ms answer wait; 20000 characters of a turn text.
10. Additions (delivery): method queue.list; queue fields revision, lastSubmitAt, active, sendNowAt, cause; hold ends after 300 s; AGENT_MESSAGE deliveryId, maybe; field `typed` of term.open; TellRequest keep, limitTry. Decision to review: DLV-47 is enforced by one Authorization for each deliveryId plus the delivery record, without extra supervisor code (S5-T11).
11. names.md lacks: Controller, ControllerServices, startTestController, ServerContact, withCode, checkOrigin, makeCliBench, agent-status types, harnesses/definitions.ts, start-command.ts, Deliveries, MessageQueue, DeliveryScheduler, NewsQueue.
12. Frame faults and clashes: section 6 (new card = next number) contradicts "demonstration card is last", so new cards are lettered parts; names.md Handler.examine has Outcome<unknown>; runChange exists two times; checkSource clashes; my releaseGaps is now fixtureGaps (M6-S6 has that name). Wrong names in later sprints: M4-S5-T01 src/shared/api/terminal.ts (is terminals.ts), M4-S10 RecordReader/recordReaders, M3-S6 playFixture adapter and BuiltInHarness.


## h-m1

Hardened M1-S3, M1-S4, M1-S5 (docs/build only, committed on mindhead/h-m1). Check --local: 59+60+78 errors before, 0 now (146 to confirm after the merge); plan_test: 33 cases, 0 failed; no diff in docs/specs or src.
Cards: S3 15->18, S4 11->14, S5 15->24 (the maximum). Every card was changed. New parts: S3 T11b T12b T15b; S4 T05b T11b T11c; S5 T03b T05b T11b T12b T12c T14b T14c T15b T15c.
Reading: I read all 56 cards once in full, but in my compact source (a Uses entry shows only the name), not each as `plan.py card` prints it. I wrote them, so this was not an independent reading. Card code was not run; I tried only the risky parts (library bundle on Ubuntu 20.04, apt signature, git fsck/hooks/protocol, stand-in git server with cut and hang).
Faults repaired: patchelf broke node, docker-compose and podman (order fixed, wrapper scripts); image-files.d.ts was ignored by the type check (now image-modules.d.ts); S4-T11 now also changes start-controller.ts; S5-T04 `add` had no way to take host/network (`settings` added in T05b).
Carried rows with a target in S3-S5: placed (IMG-14, ENG-1, IMG-7, TST-4 in S5 as Secondary). None left.
To confirm, by giving card: M0-S2 T01 T10; M0-S3 T01 T02 T03 T09 T12; M0-S4 T01 T06 T08; M1-S1 T01 T03 T05-T08 T10-T13; M1-S2 T01 T02 T05 T08 T09 T10 T15.
Names I assumed, not in names.md: PROJECT, WORKSPACE (M0-S3-T02), Store/openStore, HostService and HostServiceDeps signatures, Controller.hosts (M1-S2-T15), Controller.problems (M0-S4-T08).
Requested from others: M5-S1 has a different type `Caller`, so S5 uses `ActionCaller` in src/controller/caller.ts. M3-S15 must turn on/off into Boolean values for `nested` and `newerImages`. M3-S3/M5-S7 replace `knownValues` parts; M3-S6 gives `harnessDestinations`.
S5 uses src/controller/git-flow/ (was git/), by conventions section 3 and as M2-S7 and M3-S9 do.
Additions for spec-gaps.md: 32-digit image hash; a bad workspace/project record counts as a use of every host; 60 s limit of git commands; 100 ms wait after a settings file event; model name max. 200 characters; exact texts for network offer, setup command, host removal, prune, move and main branch questions. The words "addition to the specification" are in their steps.
Not repaired: S3-T02 needs public access one time to make pins.json; arm64 builds are only checked by definition, not built.
Frame faults: none that blocks; names.md should get the names above.


## h-m2b

Hardened M2-S6 to M2-S10 (branch mindhead/h-m2b, 940e097). Cards before/after: S6 15/24, S7 15/21, S8 11/15, S9 14/18, S10 12/16 (67/94). All 67 original cards changed, 27 added as letter parts.
CHECKS: plan.py check --local on the 5 files: 351 errors before, 0 now. plan_test.py: 33 cases, 0 failed. docs/specs and src have no change. I read all 94 rendered cards; I repaired the faults that this reading showed and did not read those cards again after the last repairs. For M2-S10 I read the rendered text without the Uses lists. No small executor has tried a card.
LEFT: 275 items to confirm after the merge (S6 75, S7 85, S8 34, S9 29, S10 52); check WITHOUT --local gives these as errors now. 274 are Uses names that the giving card does not list on this branch, most from M2-S1-T08, M2-S5-T02/T04/T07, M1-S1-T12, M0-S3-T01/T02. 1 is names.md: startSupervisor is given to M2-S5-T05, M2-S6-T05b and M2-S9-T04 change it. I wrote the signatures from the step texts of the giving cards, they can differ from the hardened cards.
REQUESTED FROM OTHERS: openE2eTarget (M1-S1-T12); TestWorkspace with link and workspaceId (M2-S5-T14); HostStatus with containers (M1-S2-T09); ensureWorkspaceImages (M1-S3-T15). Nobody sends the link request rename: M3-S2 must do it.
NAMES.MD LACKS: src/testing link-pair.ts, exec-engine.ts, owner-directory.ts; runRecordedChange (runChange is the server's); runSteps, connectLifecycle, isControlled, checkControl, runControlled, readLabelData. CONFLICTS: openForward in M4-S9 has a different signature; adoptWorkspace in M3-S12/S13 is adoptWorkspaces here.
ADDITIONS THE SPECS LACK: S6: form of "not known" in a change answer, operation record kept 7 days, field generation, term.type limit 1 MiB, state and snapshot event field names, terminal queue 1 MiB. S7: lifecycle record fields, link open wait 60 s, explanation reads 6 s, no-conversation limit 10 s. S8: label data field names, 8 links at a time. S9: hello fields (controllerId, access, owner, ownerConnected), controller name = host name, event ownership, owner check 10 s, 4 takeovers at a time, workspace name file. S10: engine wait 45 s, no memory or processor limit of its own for the engine container.
CARRIED ROWS: all rows for my sprints are placed.
FRAME FAULTS: "new cards take the next free number" conflicts with the sequence rule and demo-last, so I used letter parts. Some M1 tables say "used by M2-S7" for HST-43/53/56, IMG-4/18/23/24/47, PRJ-13/18/24/25, ENG-11: please check these.
RISK: M2-S10-T11 (nested container with these limits) is not proved on an engine; the card tells the executor to ask and not to make a limit weaker.


## h-m3b

M3-S6 to M3-S10 are hardened and committed on mindhead/h-m3b.
CARDS before/after: S6 15/23, S7 13/20, S8 15/17, S9 14/24, S10 15/24 (72/108). All cards were changed.
CHECK errors before/after: S6 73/0, S7 66/0, S8 81/0, S9 65/1, S10 80/0. The goal of 0 is not reached for S9. The error: M3-S9-T10 changes src/agentcmd/main.ts, which no earlier card in this branch creates. hardening.md gives it to M3-S3-T06 (another agent); it must go away at the merge, please check. 506 names are "to confirm after the merge". plan_test.py: 33 cases, 0 failed. No change in docs/specs or src.
READ: all 72 original cards, and goal, steps, tests, acceptance of all 108 new cards. Only 5 cards were read in the final printed form of plan.py card (S6-T07, S6-T09, S7-T01, S8-T15, S10-T01). In the last pass Gives and Uses of the others were examined by the checker, not by eye. No card was given to a real executor.
CARRIED rows, all placed: PRJ-19 (S8-T06, T09), CLI-49 (S8-T12), GIT-6 (S9-T01), GIT-19 (S9-T03b).
ADDITIONS TO THE SPECIFICATION (the words are in the steps):
S6/S7: version record fields firstFoundAt, state, lock, approvedAt, approvedFor; record harnessAnswer; lock limit 300 s; supervisor option --room; harness field test; test container 2048 MiB, 2 processors, 512 processes; repeat of a waiting version after 1 h; HarnessView; command harness except; form of accounts and signIn; login.token with a harness identifier; room limit 30 min; gitStore in login.put; hasAccountToken.
S8: renew in AccountElement; renewal limit 120 s; renewedAt, problem, toSend; secretsGiven; secretsNotSent; secret.left; old, oldSecrets; command secret (list); provider projects and harnesses; MINDHEAD_PROVIDER_<ID>_KEY.
S9: record openPublication; commits, dirtyFiles, causes, not_known in repo.status and workspace.pull; at, state, decidedAt of a publication request; inbox.publication; approve --commit.
S10: partAt; approve --yes for addresses; form of externalAddresses; absentData; link method repo.submodule; submodule depth 8; data limit 20 min; checkpoint wait 30 s; restore --yes; paths in link search; failed in RestoreResult.
NEEDED from other sprints or names.md: HarnessSet.list() (M3-S3-T01); Controller members clock, ids, harnesses; most names of the git flow are not in names.md. M5-S1 must extend agentRequests, src/supervisor/agent-publish.ts, src/agentcmd/commands/publish.ts. M4-S7 replaces workingDiff. S9-T05b gives readOrigin, fetchOrigin, makeMirror of M1-S5 a runner parameter.
CONFLICTS that I could not repair: startAgent is a name of M2-S7-T11 and of M3-S3-T03, and runChange is also double; M2-S7-T06 uses protocol.ext.allow but runGit sets GIT_ALLOW_PROTOCOL, which overrides it; M3-S11 still uses captureWorkingTree/capture.ts and owns OmittedItem, but S10 now gives buildTrees and the types. FRAME: the checker wants numeric order, hardening.md section 6 wants the demonstration card last.


## h-m3b

Correction in M3-S7 committed on mindhead/h-m3b: no harness is named in M3-S6 to M3-S10 besides the one of the first complete case. M3-S7-T06 (test of LGN-8 LGN-9): the three names are replaced by your text. M3-S7-T05 also named a fourth harness, in step 3 and in the test of LGN-11 LGN-14; removed. Step 3 needed that name as a condition, so the rule is now: for the provider github, hasModels decides if the element of the harness has no keyVariable. PLEASE CONFIRM: this is equal to LGN-12 only while the harness of LGN-11 is the only one with a keyVariable for github. Checks: a search for the names in the five files finds nothing; plan.py check --local gives the same 1 error as before (M3-S9-T10, src/agentcmd/main.ts, goes away at the merge); plan_test.py 33 cases, 0 failed.


## h-m2b

M2-S11 (carry sprint) has its cards. Commit e7607b7 on mindhead/h-m2b, not pushed. Cards 0 -> 12 (T01 to T11 and T02b). All 23 carried rows that target M2-S11 have a card and a test with the requirement ID; plan.py carried shows none OPEN.
CHECKED: plan.py check --local on M2-S6 to M2-S11: 0 errors, 330 'to confirm after the merge' (54 of them in S11, all uses-nogive for cards of earlier sprints). plan_test.py: 33 cases, 0 failed. No diff in docs/specs or src. I read all 12 rendered cards; after that reading I changed two steps, a signature and a Uses entry in T02b and T04. No card was executed.
GAPS FOUND: no earlier card connected these M1 parts to the start, so S11 does it: settings file and build.caFile (T01), mayMakeWorkspace (T02), custom image (T03), running count of the refresher (T06). T02b adds a test helper, src/testing/e2e-lifecycle.ts.
ALSO CHANGED: M2-S7-T02c now says which build values it uses until S11-T01. M2-S10-T09b no longer tells the executor to change files outside its line Files.
FRAME FAULT: the skeleton of S11 had garbled Prerequisites and Deliveries (a template substitution went wrong); repaired. Other carry skeletons can have the same fault.
ADDITIONS THE SPECS LACK: the last 40 lines for the output of a container (T10).
LIMITS: IMG-4 is shown only for the processor type of the test machine; arm64 stays open. IMG-2 shows the one container program, because the agent command itself comes in M3/M5. names.md has no entry for the new names of S11 (productBuild, openE2eLifecycle, countRunningOfProject, workspaceOutputs, WorkspaceImages).


## h-m3d

Wrote M3-S15 (21 cards: T01-T15 with parts) and M3-S16 (21 cards: T01-T13 with parts); 41 + 50 carried rows, each with a test that starts with its id. Checked: plan.py check --local gives 0 errors, 222 names to confirm after the merge; plan_test.py 33 cases, 0 failed; docs/specs and src unchanged; only the two files committed. No card was run or read by a second person.
Names whose card text does not have them: makeFakeSsh (M3-S13-T02), startAccountServer (M3-S7-T04), startGitHostServer (M3-S10-T01), waitForText (M3-S3-T03), MESSAGE_COMMANDS entry is fine. All other 'to confirm' names are in the step text but not yet in a Gives line; I completed several parameter types myself, so the final pass must compare signatures. No card creates images/harness/Containerfile or src/controller/images/harness-image.ts (M3-S6-T05 changes them).
Additions to the specification: command 'mindhead host [host]'; method project.preview; project.add mainBranch and --main-branch; optional state fields host.report, workspace.notes, project.notes; problem rows of kind controller; log.read fields supervisorLog and explanation; host version field lastGoodImage.
Conflicts for a decision: M3-S13-T06 gives failure host-no-answer at the 30 s wait limit, ENG-32 wants not known: M3-S16-T06 changes it. The state signature in the Uses of M3-S5-T04c differs from M3-S1-T10. M4-S12 has the same garbled skeleton.
Limits of the tests: the second host is this machine over SSH with its other engine; LNK-41/42 use a clock and a slow reader, not 10 GB. Left: the final pass (names, counts in milestones.md).


## h-m3c

Hardened M3-S11 to M3-S14, committed on mindhead/h-m3c (4 sprint files only). Cards before/after: S11 15/24, S12 13/20, S13 14/17, S14 11/12; all original 53 cards changed. Checker errors with 'check --local': 277 before (69/70/47/91), 0 after. IMPORTANT: plain 'plan.py check' still shows 375 errors on this branch; they are the entries that --local lists as 'to confirm after the merge' (Uses names that other agents' sprints do not give yet). Rerun it after the merge. plan_test.py: 33 cases, 0 failed. docs/specs and src unchanged. Carried rows placed: SNP-27/28 (S12-T07b), EGR-42 (S14-T05b), TST-14 (S14-T05). No card was executed: signatures of other sprints and expected test counts are derived from the present plan text.
Needed from other sprints: M3-S10-T10 create OmittedItem/IgnoredFiles; M3-S2-T09 create src/shared/effect.ts with effectIdentifier and EffectItem; M2-S8-T05 lifecycle dependency continueRemoval; M3-S10-T09 give runSafeGit and buildTrees; M2-S10-T01 'create' images/engine/Containerfile (now 'create or change'). M5-S3 'host lost' duplicates M3-S13-T11.
Open: no card deletes Git LFS objects beside the mirrors. Additions to the specification and contradictions are in the agent's final message.


## h-m4a

M4-S1 to M4-S6 are hardened and committed, one commit per sprint (a68e9a7 to db1bc5f). Only docs/build/m4-window changed.
CARDS before -> after: S1 15->23, S2 12->15, S3 15->24, S4 13->16, S5 10->14, S6 15->20 (80 -> 112). All 80 original cards changed; the 32 new ones are splits (T..b, c, d).
CHECKER ERRORS before -> after: S1 88, S2 51, S3 47, S4 53, S5 51, S6 43 (333) -> 0 with `check --local`. plan_test.py: 33 cases, 0 failed. WITHOUT --local there are still about 120 errors: all are the "To confirm after the merge" names, whose giving cards in M0-M3 do not have the signature on this branch.
READ: all 80 original cards in full. I wrote the new text of all 112; I did not re-read every generated card a second time in its final form (in S6: 7 of 20). No executor has tried a card.
CARRIED ROWS: TRN-57 in M4-S5-T04, CMP-25 in M4-S5-T01b.
CONFIRM AFTER THE MERGE, most used givers: M3-S1-T03/T04/T08/T10, M0-S4-T01 (Controller, startController; I assume the fields clock and ids), M0-S3-T01/T02/T03/T14, M1-S1-T12, M3-S3-T03, M3-S4-T07, M1-S5-T05/T11/T12, M3-S2-T09/T13/T15, M3-S9-T09, M2-S5-T10, M3-S6-T01.
ADDITIONS THE SPECS LACK: field `needs` for mandatory functions (API-21); fields completedTurn, completedAt, turnOpen of the seen mark; drop limit 20 MiB; terminal close codes 4000-4003 and state socket codes 1008/1013; task fields reported, waits, acceptedAt; "Keep the workspace" uses workspace.start (no method ends a removal request); form of activity event identifiers and cursors (M4-S6-T01).
REQUESTED FROM OTHERS: M5-S2/S4 fill waits and acceptedAt; M5-S8 gives skillDecision without `approved` for a waiting skill.
CONFLICTS OUTSIDE MY FILES: record-status-fixtures.ts is created by both M3-S4 and M3-S6-T14 (M4-S6-T05 extends it); TerminalClients has two forms (M2-S5-T10, M2-S6); ERROR_CODES (M0-S4-T06) and ERROR_STATUS (M3-S1-T04) are duplicates; checkSource clashes (M3-S1, M0-S1-T10); M4-S10 uses recordReaders and src/supervisor/record-readers.ts (right: RECORD_READERS, src/supervisor/chat/record-reader.ts), agentViews and src/shared/server-types.ts; M4-S11 defines its own Announcer.
NAMES.MD: MethodDefinition lacks the fields that M4-S1-T07 adds; ParamsOf, ResultOf, MethodName are listed but not made; DraftField is a component in a .ts file.
NOT REPAIRED: the record field names and tool names of the first harness are not in the cards, because conventions 10.1 forbids values from memory. M4-S6-T05 records them from a real run and needs podman and the npm registry; if a field is absent it writes a question, and M4-S6-T05b can then need a decision.


## h-m5b

h-m5b: hardened M5-S6 to M5-S11 and wrote M5-S12. Committed on mindhead/h-m5b; only the 7 sprint files changed.
Cards before -> after: S6 14->22, S7 12->22, S8 15->24, S9 12->17, S10 11->18, S11 13->17, S12 0->14. Total 77->134; every one of the 77 was changed.
Checker: 415 errors before; `check --local` 0 errors after, 428 lines "to confirm after the merge". Plain `check` is NOT at 0: it still gives [uses-nogive] errors because cards of other sprints have no Gives yet. plan_test: 33 cases, 0 failed. No diff in docs/specs or src.
Reading: I read all 77 original cards in full. I read about 11 of the generated cards in full, and the steps of about 15 more; the rest I reviewed only in the source from which a script generated them. A second read of S6, S7, S9-S11 is worthwhile. No card was tried by an executor.
Additions that the specs lack (most are marked in the steps): S6 nextTryAt/interface in usage, waitsFor on tasks, limits in link events, 7 days longest limit period; S7 modelCatalog off, refused harness objects, definition in the agent run, refusedMove, record paths; S8 skillRefresh form, skillDeliveryKind, requests in kept skill; S9 {model} in answer.args, states/earlier/requests in Assessment; S10 savedCommand in term.type, startFailures, 60 s wait for a lost link, change time of items; S11 countFrom, lastWorkspaceId, harness/model in schedules, origin of a queue entry, 1000 missed times; S12 link request skill.guide, secretsNotSent in spawn, last state on the board, hold on tasks, skills on the workspace object, 1 MiB provider answer.
Names not in names.md: listed by `plan.py check --local`. Paths that I had to assume: src/controller/prompts/calls.ts (promptHandlers; M3-S10-T15 has the earlier command.run handler) and src/window/navigation/environment-view.tsx (M4-S12).
After the merge: `create` must become `change` for src/container/main.ts (M5-S7-T09), src/controller/harnesses/calls.ts (M5-S7-T06b), environment-view.tsx (M5-S12-T11) if the earlier cards create them; the checker shows it.
Not repaired: the addresses of the plan provider's usage question and of the suggested skill repositories are not known (cards write a question). SKL-63 (row of a real model) stays carried to M6-S9: needs a paid account.
Changed numbers: demonstration cards moved to stay last (S9-T13, S10-T12, S11-T13/T14); no other file names the old ones.
Fault of the frame: the skeletons M2-S11, M3-S15, M3-S16, M6-S8b have the Deliveries pasted into the grep command, as M5-S12 had.


## h-m5b

Removed the scratch directory docs/build/tools/__pycache__/ (Python cache made by running plan.py); nothing was left to commit, and the working tree is clean.


## h-m4b

h-m4b: task cards of M4-S7 to M4-S13 hardened (S7 to S11) or written (S12, S13). Branch mindhead/h-m4b, committed, not pushed. Only docs/build/m4-window/sprint-07.md to sprint-13.md changed.

CARDS before -> after: S7 15->24, S8 14->20, S9 15->20, S10 15->20, S11 15->23, S12 0->18, S13 0->21. All 74 old cards were rewritten. All carried rows for these sprints are taken.

CHECKS: plan.py check --local on the 7 files: 553 errors before, 0 after, 750 "to confirm after the merge". plan.py check WITHOUT --local still gives 750 errors, all [uses-nogive]: cards of other sprints have no such Gives entry on this branch (most: M4-S2 257, M4-S3 139, M3-S1 63, M4-S1 61). None points to M4-S7 to S13. Run it again after the merge: the signatures for those names are my form, taken from names.md or the steps of the giving card. plan_test.py: 33 cases, 0 failed. No diff in docs/specs or src.

READING: I read all 74 old cards in full before the rewrite. I did not read every finished card again in its generated form: after generation I read again 12 of the 21 cards of S13 (without their Gives and Uses) and one card of S10. The others are covered by the checker only. For S12 and S13 I read the requirement lines and the steps of most, not all, source cards. A second reader is useful there first.

REQUESTED FROM OTHER SPRINTS (no card gives them now): linkOf (src/controller/transport/workspace-link.ts, M2-S5-T07); onStateEvent (src/controller/transport/state-events.ts, M2-S6-T08). The local listener of a forward exists only in M6-S1: M4-S9-T04 makes openLocalForward for the preview, and M6-S1 must replace it.

DECISIONS TO REVIEW: S7/S8 handlers replace those of M3-S10-T13/T14 and M4-S5-T09 for repo.diff, checkpoint.restore, file.write. repo.log had no making card: S8-T12 makes it. S10-T03 replaces the search of M3-S10-T14. S11-T01 records faults in KNOWN_FAULTS, S11-T14 must empty it. S11-T08, S11-T14 and S13-T05 can change window or product files that Files does not list, because only the test finds them: with a limit and a question above it. S13-T01 step 3 and S13-T08 step 2 are conditional on what the earlier sprints left.

ADDITIONS THAT THE SPECIFICATIONS LACK:
S7/S8: repo.diff total, size; Workspace.changes; note.send left; note entryId; checkpoint.plan move.unknown; checkpoint.restore told; TestRun tree, cause, casesCut, noFailedTest, reportProblem, noEarlierResult, comparedWith; tests.list files; Workspace.lastTestRun; MINDHEAD_TEST_REPORT_DIR; viewed marks in the local storage.
S9: cookie names of the preview proxy (__mh<port>_, __mindhead_preview_<port>), parameter __mindhead.
S10: ActivityEvent kind gap; field key and entry 0 of kept text; cursor entry of the own words.
S12: method project.look; project.add defaultBranch; Host.load; Project.refresh and problems; Workspace.image, owner, explanation; effect.get for workspace.create (secrets that a host does not get); settings part saved-work.
S13: inbox kinds status-source and lost-ownership; harness-prompt question; Workspace.answeredAt; publication commits, commitsMore, commitsUnknown; link function name fs.write.version.

NAMES THAT names.md LACKS: about 95, each with path and signature in the Uses entries. Main ones: linkOf, onStateEvent, MessageQueue, sendNow, makeUndoPoint, Workspace and the other types of src/shared/api/types.ts, the record kinds (workspaceKind, projectKind, keptTextKind, ownWordsKind, activityEventKind, testRunKind, reviewNoteKind, removalKind, previewKind, failedStartKind), listActivity, Conversation, catchUp, LookTimer, RowList, openRecordFiles, linesBackward, linesForward, parseLine, ReadBudget, SignView, StaleMark, workspaceSigns, WorkspaceState, the page components, useArchive, registerEntry, serveController, readWindowFile, createProjectService, networkOffer, directoryLines, showKnown.


## h-m6b

M6-S6 to M6-S9 are hardened and committed on mindhead/h-m6b (only docs/build/m6-release/sprint-06, 07, 08, 08b, 09 changed).
CARDS before -> after (checker errors before -> after): S6 15->24 (65->0); S7 18->24 (114->0); S8 15->24 (55->0); S8b 0->9 (12->0); S9 14->24 (93->0). Every old card was changed.
CHECK: `plan.py check --local` on the five files: 0 errors, 488 "to confirm after the merge". WITHOUT --local the same 488 count as errors: names of M0-M5 and M6-S1..S5 that their cards on this branch do not give yet. plan_test.py: 33 cases, 0 failed. I executed no card.
READ: all 62 original cards in full. Of my rewritten cards I reread most of S9 after rendering, but only a sample of S6-S8b; the rest had the checker and my own writing as the only check.
SPLIT IN S9: T03b, T04b, T04c, T04d, T05b, T07b, T08b, T12b, T12c, T13b. All 39 carried rows (S6 1, S7 1, S8 1, S8b 12, S9 24) are in a card.
ADDITIONS TO THE SPEC: S6: close code 4003 (client limit), 10 starts at once per host (PRF-7). S7: field unencryptedAddress in the answer to hello (THR-8), setting automaticContacts (PRD-10), 32 MiB limit for external answers (PRD-16), inbox kind silent-service (PRD-15). S8: list of permitted licenses, item ids of the support table. S9: a level record stays valid for later commits that change only docs/ and the change list (else the commit of a record makes it invalid).
NAMES THAT names.md LACKS (main ones): Store/Transaction, createProblems, makeFakeSsh, TestSupervisor, LifecycleBench, ServerConnection, createApiClient, startGitHostServer, startAccountServer, ProviderServer, startHttpsFront, HostSettings/LoginSettings/ProjectSettings, *_COMMANDS lists, planTask/readCrew/runTaskQueue, OwnerGate, windowPages/fullState, PLATFORMS, SCHEMA_RELEASES, PROTOCOL, evaluateRevision, status-fixtures releaseGaps. Full list with giving card: plan.py check --local.
REQUESTED FROM OTHERS: M5-S12 uses ItemName for harness and model names (PRD-30); M6-S5 must not also create `serve --new-controller` (now M6-S8b-T03).
FRAME FAULTS: names.md has two different later forms of startScriptedWorkspace (M6-S1-T01, M6-S7-T02); conventions section 9 and M6-S6-T07 differ on the perf job command; three quote functions are not in names.md; M3-S8 and M0-S4 give different paths for start-controller.ts; releaseGaps is the name of two functions (scripts/perf-report.ts, status-fixtures/releases.ts).
NOT REPAIRABLE IN CARDS: the real-model and git-host tests, the examinations with a screen reader, the license dates and the signature need a person; M6-S9-T13b makes the checklist, and the release gate refuses without the results (signature: checked in the workflow).
LEFT: run plan.py check without --local after the merge and settle what remains of the 488.


## h-m4b

h-m4b: removed the scratch directory docs/build/tools/__pycache__/ (Python cache, untracked); all work was already committed, last commit f628e0a, working tree clean.


## h-m6a

M6-S1 to M6-S5 hardened, committed as a8c17e6 on mindhead/h-m6a. Not pushed.
Cards before -> after (all old cards changed): S1 15->17, S2 15->24, S3 15->18, S4 12->24, S5 15->24.
Checker errors before -> after: S1 49->0, S2 73->0, S3 44->0, S4 64->0, S5 78->0. 501 names stay "to confirm after the merge". plan_test.py: 33 cases, 0 failed. docs/specs and src: no diff.
Reading: every old card read in full before its rewrite. Finished cards of S1-S4 read again in full as the executor. S5: I wrote all cards, but read only T01 and T01b again in full; of the others only parts (header lines, and the steps of T09, T11, T12, T13b, T15b). A second reader should start with S5. No command of a card was run, the check is on text only.
Carried rows: IMG-34/38 in S4-T10/T10b, CLI-9 in S4-T06b, HST-26 in S4-T13, DGN-3 in S4-T14, CLI-63 in S5-T10b, CLI-64 (backup) in S5-T07b.
Additions that the specs lack: S1 5 s connect limit per loopback address, 10 tries for a system port, field ports of Workspace. S2 server.serialDevices, loss-not-confirmed for device.share, a project permission names each SSH host, 30 s port conflict retry, refusal wait_after_end, MINDHEAD_TEST_DEVICE_ROOT (tests). S3 5/50 MiB demo file limits, data-demo attribute and server option demo, effect.get unsupported in demo. S4 Host.examination, exit codes of doctor <workspace>, 5 MiB log part, host record field engineTrial, gate-check --route. S5 fields at and left of the machine move, startController options onMigration/migrations/automatic, line MINDHEAD-MIGRATION and MINDHEAD_TEST_MIGRATIONS (tests), file-not-writable for each backup failure, rule for the direct upgrade message.
Names needed that no card gives in this form: linkOf, onLinkStatus (M2-S8-T10); onStateEvent (M2-S6-T08); personNotices (M5-S2-T05); targetController (M3-S3-T02); startPreviewProxy option name (M4-S9); hostAccess (M1-S2-T08); currentImageNames (M1-S3-T12); LifecycleDeps.engineOf and StartContext fields (M2-S7-T01); Controller.effects (M3-S2-T09); ServerContactFile (M0-S3-T12); readLoginValues, readKeys, writeLoginValues, writeKeys (M3-S7-T02); splitRecords (M0-S2-T10); command logs in COMMANDS (M3-S15).
Not repaired, in files of others: buildProgram has two signatures (M0-S2-T02 and M6-S9-T01; S5-T01 extends the first); src/container/main.ts is made by no card; M3-S15 and M4-S12 had no cards when I looked; M3-S5-T04c uses a different signature of state; M4-S9 uses an openForward that does not exist; M6-S2-T03 changes the signature of handleDeviceOpen. S4-T09b wraps the logs command and depends on M3-S15.


## h-m5a

h-m5a: M5-S1 to M5-S5 hardened, committed on mindhead/h-m5a (73385ae). Not merged, not pushed.
CARDS before/after: S1 15/24, S2 15/24, S3 13/18, S4 14/22, S5 15/17 (72/105). All 72 original cards changed. All 105 cards read in full in their final form, by the writer; no second reader.
NEW PARTS: S1 T01b T02b T05b T06b T08b T08c T10b T11b T13b; S2 T01b T02b T05b T09b T10b T11b T12b T13b T13c; S3 T01b T03b T04b T10b T11b; S4 T01b T01c T01d T03b T06b T07b T11b T11c; S5 T13b T15b.
CHECK: check --local 342 errors before, 1 after, 350 to confirm after the merge. plan_test.py 33 cases, 0 failed. No change in docs/specs or src. Check without --local prints 351 (the same 1 + 350).
NOT AT 0: M5-S1-T02 [files-nocreate] src/agentcmd/main.ts. hardening.md section 8 gives its creation to M3-S3-T06, which still says "change". It ends when that writer corrects M3-S3-T06.
CARRIED ROWS: all placed.
REQUESTED FROM OTHER SPRINTS (signature that my cards use): registerSupervisorRequests, requestController with limit (M2-S5-T11); openLink (M2-S8-T10); lifecycleDeps, createWorkspace input id/base/harness/model/role/parentId/skills (M2-S7-T01); readInboxFacts (M4-S4-T01); appendTaskEvent with tx (M0-S3-T10); removeWorkspace with controller (M3-S12-T01); Controller with clock and ids (M0-S4); NewsQueue.addIn (M3-S5-T12); onStateChange (M4-S1-T01); harnessSet(controller) (M3-S3-T01); readIssue (M3-S10-T03); productEffects(controller) (M3-S2-T09); fetchWorkspaceHead with controller (M3-S9-T01); requestPublication with controller (M3-S9-T08); decideRequest with controller, decision in one transaction (M3-S9-T09); startTestRun (M4-S8-T09); LimitInfo (M3-S5-T08); lifecycleHandlers (M3-S2-T08).
ADDITIONS TO THE SPECIFICATION: task status words planned/started/done/dropped; the link answer of agent.* carries the Outcome; repo.status gives blob; question fields at/answeredAt/late; removal answer "continues" after 30 s; removalWaits; start problem after 30 min; goal field at, orchestratorId; TaskRecord options/hold/retry/goalId/candidateTest/acceptedAt; attempt fields stop/contact/delayTold; remindedAt; turnEndedAt with 1000 ms rule and 60 s watch period; 60 s after the last background command; limits and startLimit in the project record; limitEndedFor, limitEndsAt; atOnce default 4, range 1-100; --expect 20m/2h with 1-999; 60 s wait for the stop of an old workspace; 10 newest done tasks on the board; input authorization in memory, one use; task problem in the state; harness destinations in the state; typed host name confirms host lost; public skill approval only in the window until M5-S12; test exception needs 7 digits of the commit; savedAs; guide section word limits, evaluation form and scenario identifiers.
SPEC DISAGREEMENT: Git flow says refs/remotes/mindhead/<workspace name>, Agent command and Orchestrator guide say <name> of the task. The cards use the workspace name; the guide merges the reference that "mindhead take" prints. Please confirm.
NAME CLASH: confirmEffect of the CLI (M3-S2-T09) and a controller function in M4-S1-T13; my cards use the CLI one and productEffects(...).check.
NAMES that names.md lacks, by giving card: M0-S2-T03: Transaction; M0-S2-T11: runOperation; M0-S3-T02: WorkspaceRecord hostKind projectKind workspaceKind; M0-S3-T03: renameWorkspace reserveId; M0-S3-T04: nameFromText taskName; M0-S3-T05: deviceKind devicePermissionKind; M0-S3-T06: agentMessageKind attemptKind goalKind publicationRequestKind questionKind queueEntryKind reportKind taskKind testRunKind; M0-S3-T10: TaskRecord appendTaskEvent taskHistoryKind; M0-S4-T06: makeError; M0-S4-T08: Controller Problems; M0-S4-T09: runBackgroundTask; M1-S5-T01: runGit; M1-S5-T02: mirrorPath; M1-S5-T14: OPEN_NETWORK_TEXT networkOffer; M2-S5-T03: LinkSessionDeps; M2-S5-T11: registerSupervisorRequests; M2-S7-T01: createWorkspace lifecycleDeps; M2-S7-T08: handOver; M2-S7-T09: SyncAnswer syncWorkspace; M2-S7-T14: ShownState readWorkspaceViews; M2-S8-T01: stopWorkspace; M2-S8-T10: openLink; M2-S9-T06: takeOver; M2-S9-T07: planTakeover; M2-S9-T12: planTakeoverAll; M3-S1-T02: serveController; M3-S1-T10: state; M3-S2-T04: findProject selectWorkspace; M3-S2-T07: project.add; M3-S2-T08: lifecycleHandlers; M3-S2-T09: confirmEffect confirmResult confirmation.add effect.get productEffects; M3-S2-T12: inlineOutside quoteOutside; M3-S3-T01: BUILT_IN_HARNESSES harnessSet startController; M3-S3-T02: buildScripted writeScriptedDefinition; M3-S3-T03: startAgent waitForText; M3-S3-T10: checkForOrchestrator; M3-S4-T05: OrchestratorNews; M3-S4-T08: AgentView UNKNOWN_LIMIT_MS agentView; M3-S4-T09: StateNews newsForState; M3-S5-T08: LimitInfo; M3-S5-T10: sendNow; M3-S5-T12: NewsQueue; M3-S5-T13: quoteAgentText; M3-S9-T01: fetchWorkspaceHead; M3-S9-T08: requestPublication; M3-S9-T09: decideRequest; M3-S10-T03: readIssue; M3-S11-T11: removalRecordKind; M3-S12-T01: removeWorkspace; M4-S1-T01: onStateChange; M4-S1-T07: workspace.takeover; M4-S1-T09: inbox.address inbox.answer inbox.confirm inbox.publish orchestrator.begin orchestrator.issues orchestrator.pause orchestrator.remove orchestrator.reset orchestrator.update task.accept task.drop task.except; M4-S4-T01: InboxPage readInboxFacts; M4-S4-T03: InboxFacts; M4-S8-T09: startTestRun; 
LEFT: merge; correction of M3-S3-T06; the check of the 350 names against the hardened M0-M4 cards.

## h-m3c, final message in its terminal

      515 +Expected: `0 fail`; `1 pass`, `0 fail`; exit code 0.                                                  
     … +3 lines
● Committed. Now the final read-through of the rewritten cards, in chunks.
  Read 1 file, ran 7 shell commands
● All 72 S11–S13 and S14 cards now read consistently. Last checks, then the report.
  Ran 1 shell command
● Bash(cd /workspace; rm -rf docs/build/tools/__pycache__; python3 docs/build/tools/plan.py check
      docs/build/m3-agent/sprint-1[1234].md | grep -o "^    \[[a-z-]*\]" |…)
  ⎿        2     [names-md]
         373     [uses-nogive]
     4cde305 Harden the task cards of sprint M3-S14
     … +5 lines
  ⎿  1 file changed (binary, mode only, too large, or hidden by a rule or hook)
     docs/build/tools/__pycache__/plan.cpython-314.pyc (deleted)
  Running 1 shell command…
  ⎿  $ cd /workspace; python3 docs/build/tools/plan.py check docs/build/m3-agent/sprint-1[1234].md | grep -A1
     "names-md"; rm -rf docs/build/tools/__pycache__
* Enchanting… (26m 15s · ↓ 8.1k tokens · thought for 1s)
  ⎿  Tip: Use /btw to ask a side question without interrupting Claude
❯ 
