# Reconciliation of the cards after the hardening

Fourteen agents hardened the sprint files in parallel. Each made its own files pass `plan.py check --local`.
The check of the whole plan (`python3 docs/build/tools/plan.py check`) now gives about 3,300 errors. Nearly all are seams:
a card uses a name from a card of another agent, and the two cards do not agree.

Kinds at the start: uses-sig 1690, uses-nogive 1005, uses-stale 417, gives-twice 59, tests-count 58, uses-missing 52, files-nocreate 35, files-twice 17.

## The rule

1. The card that makes a thing decides its name, its file and its signature. A card that uses it takes them over.
2. `names.md` decided some names before the hardening. Where a giving card and `names.md` differ, the giving card wins if its steps really make that form. The last pass makes `names.md` again from the Gives lines. Do not edit `names.md` in this round.
3. A thing has exactly one card that creates it. Where two cards create the same file or give the same name, the earlier card in the order of `roadmap.md` creates it and the later card changes or extends it (`change`, not `create`).
4. A name that a later card needs, and that the steps of the giving card really make, gets a Gives line in the giving card. If a later card needs one more parameter or field and it fits the purpose of the giving card, the giving card gets it, with the step and the test for it.
5. A name that no card makes is a hole, not a seam. The owner of the earliest sprint where it fits adds it to a card or adds a card. If it fits no sprint of the owner, the using card makes it.
6. Never make a check pass by the removal of a Uses line that the steps need, or by a Gives line for a thing that the steps do not make.

## Two phases

- Phase A, givers. One agent for each part of the plan owns its sprint files. It works on the errors of ALL cards of the plan that point to a giving card in its files (`uses-nogive`, `uses-sig`, `uses-stale` with a giving card of its sprints), on the errors `gives-twice`, `files-twice`, `files-nocreate` in its files, and on the notes below for its sprints. It makes its Gives lines complete and final. It does not change the Uses lines of its own cards that point to other parts, and no file of another agent.
- Phase B, users. After phase A is merged, one agent for each part owns the same files. It makes each Uses line of its cards equal to the final Gives line of the giving card, reads each changed card to make sure that its steps and tests call the thing in that form, and corrects the steps and tests where they do not. It corrects `tests-count` and all that is left. A hole that is left is reported, with the card that should make it.

A script can copy signatures. A script cannot decide if the steps of a card still fit: read each card whose Uses changed in more than its form.

## Notes for the givers (from the reports; the full reports are in hardening-reports.md)

- No harness is named in the plan besides the one that the product runs in the first complete case (`claude`). Remove every other harness name, also as an identifier in a list or a test (found: M2-S8 `HARNESS_NAMES`, M5-S7 record paths, M6-S8 support levels and its tests, M4-S13 a sign-in text). Where a card needs a second harness, it uses a test definition (`scripted` or one that the test makes), or it reads the names from the table of the specification at run time.
- `src/container/main.ts` (the one program in the container that serves the supervisor and the agent command, conventions.md section 10): exactly one card creates it. names.md gives it to M2-S3-T02. Later cards (M3-S3-T06, M3-S9-T10, M5-S1-T02, M5-S7-T09) change it.
- `images/harness/Containerfile` and `src/controller/images/harness-image.ts` have no creating card (M3-S6-T05 changes them).
- `src/shared/effect.ts` (`effectIdentifier`, `EffectItem`): M3-S2-T09 creates it. `confirmEffect` is the name of two things (CLI in M3-S2-T09, controller in M4-S1-T13): give the controller one a different name.
- `record-status-fixtures.ts` is created by M3-S4 and by M3-S6-T14. `ERROR_CODES` (M0-S4-T06) and `ERROR_STATUS` (M3-S1-T04) are duplicates. `checkSource` clashes (M0-S1-T10, M3-S1). `runChange` exists two times. `startAgent` is a name of M2-S7-T11 and of M3-S3-T03. `releaseGaps` is two functions. `buildProgram` has two signatures (M0-S2-T02, M6-S9-T01). `EngineFacts` is defined in M1-S2-T02 and again in M2-S1. `start-controller.ts` has two paths (M0-S4, M3-S8): `src/controller/components/start-controller.ts` is right.
- `TerminalClients` is made in M2-S5 (T10b, T12b): M2-S6-T14 changes it. `StateEvents` of M2-S6-T08 overlaps `SupervisorStatus` (M2-S5-T13). `setNetworkFault` (M2-S7-T15) repeats `updateNetworkFault` (M2-S4-T10). `offerAllowlist` (M2-S3-T11) overlaps `networkOffer` of M1-S5. `adoptWorkspace` (M3-S12, M3-S13) is `adoptWorkspaces` in M2.
- M2-S7-T06 uses `protocol.ext.allow`, but `runGit` sets `GIT_ALLOW_PROTOCOL`, which overrides it.
- M3-S11 still uses `captureWorkingTree` and `capture.ts` and owns `OmittedItem`. M3-S10 gives `buildTrees`, `runSafeGit` and the types: M3-S11 uses those.
- "host lost" is built in M3-S13-T11 and again in M5-S3. M3-S13 makes it, M5-S3 extends it. M3-S13-T06 gave a failure at the 30 s limit where ENG-32 wants "not known": M3-S16-T06 changes it: make M3-S13-T06 right from the start.
- The handlers of `repo.diff`, `checkpoint.restore`, `file.write`, `repo.log` and the search: M4-S7, M4-S8 and M4-S10 replace thin forms of M3-S10 and M4-S5-T09. Say in the thin card that it is the thin form, and in the later card `change`.
- `openForward` in M4-S9 has a different signature than in M2-S6. M4-S9-T04 makes `openLocalForward` for the preview, and M6-S1 replaces it.
- M4-S10 used `recordReaders` and `src/supervisor/record-readers.ts`: right are `RECORD_READERS` and `src/supervisor/chat/record-reader.ts`. M4-S11 defines its own `Announcer`: M4-S2 or M4-S3 gives it.
- Names that many later cards need and that their giving cards do not list yet: `Store`, `Transaction`, `openStore`, `runOperation`, the record kinds, `Controller` with `clock`, `ids`, `problems`, `hosts`, `harnesses`, `effects`, `startController`, `makeError`, `LifecycleDeps`, `createWorkspace`, `linkOf`, `onStateEvent`, `onLinkStatus`, `openLink`, `openE2eTarget`, `TestWorkspace`, `serveController`, `state`, `NewsQueue`, `LimitInfo`, `MessageQueue`, `sendNow`.
- The reference of a task for the orchestrator: Git flow says `refs/remotes/mindhead/<workspace name>`, Agent command and Orchestrator guide say `<name>` of the task. The cards use the workspace name. Keep that and list it for spec-gaps.md.
- LGN-11 and LGN-12 (M3-S7-T05): the rule now reads "for the provider github, hasModels decides if the element of the harness has no keyVariable". Compare it with the text of LGN-11 to LGN-14 and correct the card if it is not equal.
- No card deletes the Git LFS objects that the controller keeps beside the mirrors when a project is removed: M3-S12 adds it.
- M3-S11 to M3-S14: the report of their agent lost its list of additions to the specification. The agent of these sprints lists each behavior, value or field in these cards that the specification does not state.

## Notes for phase B (added after phase A)

- Read `docs/build/review/giver-reports.md` first: the givers say which signatures to take, which names that you asked for exist under a different name, and which things are made nowhere.
- Where two givers of different parts still give the same name or create the same file (`gives-twice`, `files-twice` across parts), the card that is earlier in the order of `roadmap.md` keeps it. The owner of the later card changes its card: it uses or extends the earlier thing (`change`, not `create`), or gives its own thing a different name. The giver of M2 lists these for later parts: linkOf (M3-S1-T08b), runGit (M3-S9-T01), startAgent (M3-S3: the M2 thing is `runAgentStep`; the product start of M3 keeps the name `startAgent` in `src/controller/harnesses/start-agent.ts` only if no M2 card gives that name), runSteps (M3-S6), checkAddress (M3-S10), StateChange (M4-S1), TerminalConnection and TerminalOutput (M4-S5), fileHandlers, parseReport, openForward (M4-S9). `src/container/main.ts` is created by M2-S3-T02. `AGENT_STATES` is given by M2-S5-T13b in `src/shared/agent-status.ts`: M3-S3-T05 changes that file.
- The start of an agent is `src/controller/harnesses/start-agent.ts` (M3-S3). Cards that name `src/controller/lifecycle/agent-start.ts` take the M3-S3 path.
- `CreateInput` of `createWorkspace` has no `id` (M0-S3-T03 gives the identifier): M5-S2-T01 changes.
- Made nowhere: a way for an end-to-end test to reach the controller of a test target (`targetController`, `E2eTarget.controller`; used in M5-S6-T09b, M5-S12-T05, M6-S1, M6-S2-T15, M6-S4-T06). The owner of the first using card makes it in `src/testing/` with a Gives line, the others use it. `currentImageNames` belongs to M6-S4-T01. `ServerContactFile` is `readServerContact`/`writeServerContact` of M3-S1-T02. `docker-facts.ts` has no creator: use `MINIMUM_ENGINE_VERSIONS.docker` of M1-S2-T05.
- M6-S5-T11b expects `onHostOnline` to open links. It does not: a host check does.
