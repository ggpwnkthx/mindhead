# Reports of the users (phase B)

Each user says what is stale outside its files, which mismatches the check does not show, and which additions the specifications lack. The last pass works through every 'for other owners' point.
## u-m4a

M4-S1 to M4-S6 are reconciled and committed on mindhead/u-m4a.
CHECK: plan.py check on the six files: 65 errors before, 0 after. plan_test.py: 33 cases, 0 failed. Full check: 2275 before, 2210 after. Only my six files changed.
READ: all 112 cards in full, which includes those that h-m4a named. I did not read the 35 changed cards again end to end after the edits; I read the changed lines and ran the check.
CHANGED: steps, tests or criteria in 35 cards; 11 more cards only in Uses.
HOLES: none left.
NEW GIVES: seedWorkspaces, connectSupervisor (M4-S1-T01); recordFacts, recordFact, RecordFactName (M4-S6-T05).
GIVEN AGAIN with new fields: CallDeps (M4-S1-T03, T04), ServerOptions (M4-S1-T03), ConfirmationRequestRecord (M4-S1-T13); firstRecordReader now takes recordFacts (M4-S6-T05b). Later parts, for example M6-S3 to S5 with ServerOptions, must copy these forms.
FOR ANOTHER OWNER: M3-S2-T09 writes the confirmation record with old field names (effectIdentifier, actor, CONFIRMATION_REQUEST); M0-S3-T07c gives parameters, effect, endsAt, by, confirmationRequestKind. The check does not show this.
DECISION TO REVIEW: the record facts of the first harness are in src/shared/record-facts.json, because the supervisor cannot import src/controller/.
ABSENT IN THE SPECIFICATIONS: state kinds problem and queues; field operation in the confirmation request; seen mark fields completedTurn, completedAt, turnOpen; needs in a request body; terminal close codes 4000 to 4003; the 20 MiB drop limit.


## u-m5a

u-m5a (M5-S1 to M5-S5, phase B): done, committed on mindhead/u-m5a. Only sprint-01.md to sprint-05.md changed.
Errors: 271 before, 0 after (check without --local; --local also 0; plan_test 33 cases, 0 failed). Whole plan 2275 -> 2004; no new error in any other file.
Cards with changed steps, tests or files: 59 of 105. One more (S4-T07b) changed only in Gives/Uses.
Cards read in final form: these 60. 29 with plan.py card, 31 in a compact view that shows steps, tests and Gives, but Uses only as name and giver. The other 45 were not read again in final form; 18 of them got only a synchronised Uses line.
linkOf decision: no card of mine uses linkOf. The cards that need a link use openLink of M2-S8-T10 (Found form), so no edit.
Holes: none. All old names had a replacement.
Found by reading, not by the check: StateTask (S2-T13b) had overwritten the TaskObject of M4-S3-T04b; it now extends it, the board row is in the field row, S3-T04 and S3-T04b follow. New names given for users: addTaskEvent (S1-T14), NewsQueue.addIn and waits (S1-T08), inboxNow (S3-T04), agentNotices and examineUnknown (S3-T03b).
For other owners: (1) M5-S10-T04 CreateInput lacks id, base, operation of M5-S2-T01. (2) M3-S2-T08 CreateInput dropped base. (3) M3-S5-T12 AGENT_MESSAGE (source string, time) contradicts agentMessageKind of M0-S3-T06b (source RecordActor, at). (4) M3-S9-T08 gives PublicationRequest with state in tasks.ts, but M0-S3-T06b has the record in messages.ts with decision and no state; my cards use state. (5) M3-S10-T01 and T01b still use the old form of pullRequestKind.
Additions that the specifications lack: evidence of task events as JSON text; workspace id as input of makeWorkspaceRecord; message id derived from the news key; orchestratorId on the project; removalWaits on the workspace; row and problem on the task state object.


## u-m12

u-m12: all sprint files of m1-hosts and m2-workspace use the final Gives lines. Committed on mindhead/u-m12 (10d5b9d).
Errors in my files (plan.py check without --local): 106 before, 0 after. m0-foundation: 0. plan_test.py: 33 cases, 0 failed. Whole plan now: 2169, all in M3-M6 files except 1 in milestones.md (card counts, a frame file, not touched).
Cards with changed steps or tests: 49 (M1-S3 6, M2 43); M2-S9-T05 changed only in "Done when".
Cards read in full: 239 = M1-S3 to S5 (56) and M2-S1 to S11 (183), with the cards that the hardening reports left unread. I read them with Uses as name + giver and looked up signatures where a step needed one, not each with the full output of "plan.py card". M1-S1 and M1-S2 (no errors): only the cards I had to look up.
Holes open: none. One found and closed: M2-S4-T10 says its caller checks the route at each host check, but no card did. M2-S7-T15 now makes checkWorkspaceRoutes, and M2-S8-T04 calls it.
Gives I changed, sync the users again: gateReplacement (M2-S4-T09b, now has workspaceId). New: lifecycleOf (M2-S7-T01), networkInputOf (M2-S7-T01c), LifecycleDeps.registry (M2-S7-T02c), checkWorkspaceRoutes (M2-S7-T15), HostServiceDeps.onOnline (M2-S8-T06b).
linkOf decision: followed. M2-S8-T10 already gives the Found form; no card of mine uses the Outcome form.
For M3: Gives of startController in M2-S7-T11 lacks "programs?" (its step now says to keep it; M3-S1-T08b has it). updateNetworkFault takes the time from systemClock, because it gets no clock. M2-S8-T04: one LFC-31 test has a new name ("a read that is not known changes nothing").
Specifications lack: the field lifecycle of a workspace, the record gateReplacement, and where the time of a network fault comes from.
Left: nothing in my files. No code exists for these cards, so the text is checked by plan.py and by reading only.


## u-m6

u-m6: all sprint files of docs/build/m6-release/ reconciled and committed on mindhead/u-m6. Not pushed, not merged.
Errors of plan.py check without --local: 602 before, 6 after. plan_test.py: 33 cases, 0 failed. These checks compare the plan only; no code of the cards was run.
Cards with changed steps, tests or other content besides the Uses sync: 128 of 213.
Cards read in full: all 213 one time, with S5-S8b in full. After my edits I did not read each card again; the check and a pattern search (server started, home given, old names) covered them.
Holes left (6 errors, both givers are in other branches):
- targetController: used by M6-S1-T01, T02, T05, T13 and M6-S2-T06b; M5-S6-T09b must give it (comes with u-m5).
- linkToWorkspace: used by M6-S1-T01; M3-S1-T08b must give it under this new name (your decision). M6 used the Outcome form of linkOf only there. No M6 card uses linkOf now; the others use openLink of M2-S8-T10.
Corrected on the way: Expected "0 pass" of six browser cards (S7-T10, S8-T04, T06, T13, S8b-T06, T07); header Tasks of S1 is 18; end-to-end cards without a server or a home.
New seams made in M6: FakeSsh.setRules (S6-T01c), startSlotsOf and waitStep (S6-T09), valuesOfStart (S7-T04), InboxFacts.systems (S7-T14), env of startAttackPair (S7-T02), browser() of WindowEnvironment (S8-T04), options.controller of openWindowOf (S8-T13).
Additions that the specifications lack:
- S1: 5 s connect limit, 10 tries for a system port, Workspace.ports. S2: 30 s port retry, wait_after_end, loss-not-confirmed for device.share, server.serialDevices.
- S3: sample file limits 5/50 MiB. S4: exit code of doctor <workspace>, Host.examination, HelloAnswer.version, 5 MiB log part, 24 h log window. S5: MachineMoveRecord.at/left.
- S6: close code 4003, 10 starts at one time on a host. S7: 32 MiB answer limit, setting automaticContacts, entry kind silent-service, unencryptedAddress in hello, newestVersion as {version, address}.
- S8: task hold experimental_not_permitted. S9: a record stays valid if only docs/ or the change list changed; LevelResult.harnessVersion; ExternalPart.text.


## u-m3a

Phase B for M3-S1 to M3-S8 is committed on mindhead/u-m3a; only my 8 files changed.
Check: plan.py on the 8 files: 206 errors before, 0 after. plan_test.py: 33 cases, 0 failed. The full check over all 71 files still shows 2064 errors in other parts on this branch.
Cards: 67 existing cards have changed text below Uses, 8 are new. All cards of S1 to S8 were read in full one time; after the last edits I read again only a part of the changed S7 and S8 cards.
New: M3-S1-T08c (statusOf, benchController), S1-T08d (PROJECT_FIELDS), S3-T01b, S3-T06b, S6-T11c, S7-T03c (harnessImages), S8-T09b (secrets of the setup command), S8-T14c (key of a provider).
Decisions done: linkToWorkspace everywhere. Mismatches 1 to 3 compared: CreateInput has base, operation and the new id; (2) and (3) use the M0 forms.
Holes in my files: none.
OTHER PARTS MUST FOLLOW:
- Now async, because PrivateValues is async: KeyStore, CredentialStore.values, loginViews, loginListOf, workspaceRuleSources, Secrets.all, secretsNotSent (used by M4-S12, M5-S12). Secrets.set and delete take ActionCaller.
- Changed forms: makeStartSteps has a third parameter extras (M3-S10, S11, S15, M6-S4); AgentRunRecord has its key fields and hasAccountToken (M5-S6-T06b, M5-S7-T02); newer Gives of LoginRecord, SelectionInput, ProviderDefinitionRecord.
- Names cited but never given by M3-S7: openRoom (M5-S9-T03b); readKeys, readLoginValues (M5-S6-T04, M5-S9-T04, M6-S4-T08, M6-S5-T05); writeKeys (M6-S5-T05); writeLoginValues (M3-S16-T07, T07b, T12b, M6-S5-T05). Use controller.rooms and controller.credentials.
- M4-S5-T01b cites TerminalClients of M2-S5-T10, the newest is M3-S2-T13. M5-S10-T04 has a CreateInput without id, base, operation; M2-S7-T02b lacks id and operation. M3-S16 makeKeepRules can use keepRulesOf of M3-S6-T11c.
- orchestrator.harness has no setting: M3-S3-T10 checks it, then set refuses it until M5-S2 stores it.
Additions that the specifications lack (marked in the steps): TELL_LIMIT_MS 30000, ROOM_LIMIT_MS, RENEWAL_LIMIT_MS, secretsGiven, old and oldSecrets, secret.left, secretsNotSent, projects and harnesses of a provider, HarnessView.accounts, lifecycle.harnessVersion, hasAccountToken, message ended.


## u-m3b

M3-S9 to M3-S16 reconciled, committed on mindhead/u-m3b. plan.py check of my 8 files: 568 errors before, 0 after; plan_test.py: 33 cases, 0 failed. Specs, src, frame files unchanged.
Cards changed beyond Uses: 108, 2 of them new. M3-S12-T07c: host state for the lifecycle. M3-S15-T07b: names of the current images.
Cards read in full: 163, all before my edits. After the edits: about 30 again in final form (S9, S10, S12, S13); of S14 to S16 only the changed lines. No second person read S15/S16.
Holes left as errors: none. subordinateFile was not made: S14-T07 tests engineImageDefinition.
Decision 1: no card of mine uses linkOf or linkToWorkspace.
Decision 2: PublicationRequest is now PublicationRequestRecord in messages.ts: the M0-S3-T06b record extended with state and decidedAt. pullRequestKind: S10-T01 and T02 now name the final fields; T01b does not use it.
Stale outside my files, not edited:
- M5-S11: pass count of remove-project.test.ts 11 -> 10 (NEW, from my move of the PRJ-46 test to S12-T09b)
- M5-S3/S4/S5: publicationRequestKind in tasks.ts; M5-S4: requestPublication with an actor
- M4/M6: removeWorkspaceRecords with 3 parameters; M5-S9: createWorkspaceNetwork -> createNetwork
- M6-S4: makeKeepRules as a Promise (mine is not); currentImageNames of M1-S3-T12 has no giver: use Controller.currentImages (M3-S15-T07b)
- M3-S6-T05b: the result type of ensureWorkspaceImages lost the field build (ImageResult), which S15-T06 needs
Specs lack: link row repo.submodule; record fields state/decidedAt, externalAddresses, absentData, savedWork, recoveryOf; project.preview with defaultBranch, mainBranch of project.add; report/notes and problem kind controller in state. The snapshot event has only reference, completeness and paths.


## u-m4b

M4-S7 to M4-S13 reconciled with the final Gives lines and committed on mindhead/u-m4b.
Errors in my files: 154 before, 3 after. All 3 are linkToWorkspace (M4-S7-T01b, M4-S7-T06c, M4-S9-T04c): they end when M3-S1-T08b has the new name. Full plan: 2210 before, 2060 after, no new error in a file of another owner.
Steps or tests changed: 82 of 148 cards (2 of them new).
Read: steps, tests and Gives of all 146 cards that existed. For S12 and S13 I read a shortened print without the "Done when" lines and the common test helpers of Uses, not the exact executor view. After my edits I read only some cards again.
Hole filled in my part: no card answered workspace.usage, workspace.blocked, workspace.allow and project.image. New cards M4-S12-T01b and M4-S12-T01c do.
S12 repeated things of M3 and now uses them: project.preview (M3-S15-T12), secret.left (M3-S8-T10), HarnessView (M3-S6-T15), WorkspaceNotes (M3-S15-T08).
Hole left: linkToWorkspace -> M3-S1-T08b. Order to know: workspace.takeover has its handler only in M5-S3; the window dialog of M4-S12-T05 shows a failure until then.
For the owner of M4-S1: OPEN_METHODS must name M4-S12 for the four methods above. M3-S2 says that project.image comes in M6-S8, but no card there has it.
Additions that the specifications lack: Workspace.egress, image, explanation; Host.load; Project.refresh, problems; optional values in workspace.usage; Inbox kinds status-source and lost-ownership; publication commits, commitsMore, commitsUnknown; Workspace.answeredAt, changes, lastTestRun; note entryId, side, sentAt; repo.diff total and size; test run fields (tree, cause, run, comparedWith); preview name and localPort; kept text key; own words id and cursor; link parameters harness and testCommand of search.
Checked: plan.py check, plan_test.py (33 cases, 0 failed), diff has only my 7 files. No card was executed.


## u-m5b

u-m5b: M5-S6 to M5-S12 reconciled and committed on mindhead/u-m5b. plan.py check on my 7 files: 302 errors before, 0 now; plan_test.py: 33 cases, 0 failed; only my 7 files changed. This is a check of the plan text: no card was executed.
CARDS: 134 before, 138 now. Steps, tests or expected results changed in 109; 4 new by splits of cards that were too large: M5-S6-T04b, M5-S6-T13c, M5-S9-T04b (connects the assessments to the controller), M5-S10-T04b (goal from a template). RENUMBERED: the old M5-S9-T04b is now T04c, the old M5-S10-T04b is now T04c.
READ: all 134 read in full before or during the repair. After the last edit I read again 32 cards of S7 to S12 with the largest changes; this found 4 defects that the check does not show (repaired). The other changed cards of S8 to S12 were not read a second time after their edit.
HOLES: none left. term.type is now given by M5-S10-T06, because M2-S6-T07 makes it in its steps but does not list it in Gives. readKeys/readLoginValues became Controller.credentials, openRoom became Controller.rooms, createWorkspaceNetwork became createNetwork, harnessSet became Controller.harnesses.
FOR OTHER OWNERS: (1) M6: 8 new uses-stale errors, because my cards give new forms: startAgentBench (M5-S8-T13), startTestDestination (M5-S9-T03b); HostEngine is now last given by M5-S9-T03, startController by M5-S6-T04b. M6-S7 also uses old forms of QuestionTimer, refreshCatalog, fetchCatalog, quoteForOrchestrator, ModelView. (2) M5-S1/S2: steps use harnessSet(controller); M3-S3-T01 and M5-S7-T01 give Controller.harnesses. (3) conventions.md section 7 names M5-S6-T07 for !refuse and !retry-ok; M5-S6-T06 makes them now. (4) names.md, roadmap and counts: 4 new cards, 2 renumbered. (5) linkToWorkspace is not in this branch yet; my cards use neither it nor linkOf.
ADDITIONS THAT THE SPECIFICATIONS LACK: limitLeftMs, limitedWorkspaces, account key; moveVersion/refusedMove, recordPaths; plannedSkills and skillProblem of a task; AssessmentRecord.run and the field assessor of a public-skill entry (no new inbox kind); savedCommand of term.type; startFailures; scheduleRun of a workspace; origin of a queue entry; HostEngine.run with limitMs and signal. TPL-7 is now tested as: no agent request reaches the methods (method_not_known), because the handlers have no caller to examine.
