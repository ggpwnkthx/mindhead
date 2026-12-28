# Reports of the two closing agents, and notes of the orchestrator for the last pass

## Notes of the orchestrator

- `plan.py verify` in a tree without progress says of an earlier card "is done and must give it" although progress.md does not show it done. Make it read progress.md: only a card recorded as done "must give it".
- `gives-extends`: when the count is 0 after the repair of the cards, make it an error of check, as the tool agent proposes.
- `test-placeholder`: the card agent read the hits and says nearly all are values that the test itself makes (for example `<id>` of a made workspace). Make the warning exact: a placeholder is a fault only where the text between the angle brackets stands for a text or value that the card must decide. Then report the true count. Do not hide real ones.
- 154 steps give `failure("reason", ...)` without the text of the message (M0 8, M1 7, M2 33, M3 60, M4 7, M5 17, M6 22). Add this as a warning class with its count, and name it in the README section on the state of the plan as work for the preparation step. Repair those of M0 and M1, because the pilot starts there.
- conventions.md section 7 names M5-S6-T07 for `!refuse` and `!retry-ok`: it is M5-S6-T06.
- The ten cards that reading test 2 judged NOT DOABLE were rewritten. The card agent says that not each of its decisions has the words "addition to the specification": read these ten cards, and put each decision that the specification does not state into spec-gaps.md.
- A new card exists: M2-S7-T06b.
## f-tool

f-tool done, committed f0964c2 on mindhead/f-tool. No sprint file, names.md, milestones.md, spec-gaps.md or review/ touched.
TOOL (plan.py): card <id> now also prints 'Types of these signatures' (transitive, each once, file + giving card) and the earlier entries of a type that grows. New: verify <task|sprint> (text search of the build tree: FOUND with declaration lines, DIFFERENT with 'the file wins', ABSENT FILE, ABSENT NAME, plus FILE ONLY for commands/messages that are not export names; runs without src/); types; prepare-done <sprint> [--with-errors] (refuses if the sprint file fails check); question <task|sprint> <line> (numbers the entry in questions.md); next prints PREPARE <sprint> before each sprint except M0-S1; check <file> --warnings. Uses entry form '(<card>, source)' = taken from source by a preparation: check skips the Gives comparison and the 12-entry/80-line limits for it.
COUNTS: check still 61 errors (unchanged, none added). types: 43 names no card gives (M0 3, M1 1, M2 7, M3 4, M4 25, M5 17, M6 11). Warnings 402: test-placeholder 261 (M0 13, M1 18, M2 32, M3 92, M4 9, M5 44, M6 53); test-loose 113 (M0 4, M1 5, M2 12, M3 11, M4 47, M5 12, M6 22); gives-extends 28 (M2 21, M3 5, M6 2).
CHECKED: plan_test.py 55 cases, 0 failed (33 old + 6 warning cases + 16 for card/types/verify with a temporary tree/question/next/prepare-done); verify run over all 71 sprints without a crash.
AGENTS.md (116 lines): loop has 11 steps, step 3 = verify; PREPARE row and sprint-file exception; read rule (files of Files/Uses and their type imports; conventions 4, 5, 6.2); all 17 exempt names; three lines + optional Idea line; SPRINT-CHECK run by executor (Prerequisites, check, demonstration; then sprint-done; review after), failure = question + block of the failing task or the last task; MILESTONE-DEMO is for a person. Templates: task.md has the rules on placeholders, loose verbs, 'on a failure', helpers and members in Uses, the form '// adds to <card>' for a type that grows, (none) row; sprint.md has carried vs carried --open and 'A person:' steps. New prompts/prepare-sprint.md; README sections on the preparation and on what was tested; conventions 6.5/7 card references corrected, new 10.6.
DECISIONS TO CONFIRM: 'and the fields of' is a warning (gives-extends), not an error, because 28 entries exist and I may add no error; make it an error when the count is 0. Preparation may not change Gives, Files, test names or Acceptance (later sprints depend on them).
FOR THE LAST AGENT: milestones.md counts (1 frame error, run plan.py milestones after the sprint merge); names.md and review/ texts should mention verify/PREPARE/'source' entries and the new 11-step loop; review/hardening.md if it cites old AGENTS step numbers; re-run check/types for final counts after the sprint agent's branch merges; convert the 28 '(and the members of ...)' Gives entries to '// adds to <card>' in the sprint files (the Uses copies with them).


## f-cards

f-cards: sprint files repaired, committed on mindhead/f-cards (not pushed). Only docs/build/m*/sprint-*.md changed. No card was executed; checks are plan.py, plan_test.py and reading.
CHECK: 61 errors before, 1 after: milestones.md [counts], a frame file. Frame agent: run `plan.py milestones` after the merge. plan_test.py: 33 cases, 0 failed. NEW CARD: M2-S7-T06b (split of T06).
REPORT POINTS: I searched the points for other owners in user-reports and giver-reports and corrected the stale ones I found (startController programs, async usageCredential, input reasons of M4-S5-T01b, OPEN_METHODS -> M4-S12, imageAt, linkToWorkspace, onTerminalEnded, pass counts). No name has two files, no file has two creating cards. giver-reports was partly checked by search, not line by line.
NOT DONE, FRAME: conventions.md section 7 names M5-S6-T07 for !refuse and !retry-ok (it is T06); names.md, roadmap and counts need the new card.
RECORDS: 10 mismatches found, all corrected: snapshotRun, explanation, schedule-run key, schedule name, receiverId "person", egress settings (3 cards), librarySkillKind, skillRepositoryKind.directory, AssessmentRecord cause/notText and its test writer.
TEN CARDS: all ten rewritten from the specification; nobody has run a reading test on them again. My decisions (not each one has the words "addition to the specification" in its card, please review):
- M1-S3-T05 fixtures. M2-S7-T06/T06b helper container for the repository volume, its limits. M3-S9-T07 problem key and texts of an unknown push. M4-S2-T05 stand-in acceptToken. M4-S8-T04 told.why = the message, time as ISO UTC. M4-S13-T03 answeredAt, "not known" texts.
- M5-S2-T08 stop wait of 60 s, then go on; key kept:<id>, texts. M5-S9-T04 container gets { id, harness, model, question }; seven cause texts; `earlier` keeps the old result.
- M6-S5-T09 sealing in a worker thread that is also in the program file; prompts end in "passphrase: " (runWithAnswer of M3-S11-T12 now knows it); the package is added in T08. M6-S7-T02 order, cleanup, evidence form.
PATTERNS before -> after, M0/M1/M2/M3/M4/M5/M6:
a placeholders 300 -> 287: 19/24/37/95/11/51/63 -> 17/25/33/97/9/48/58. I read each in its context: nearly all are values that the test itself makes. M1 and M3 rose, because exact texts now contain a name. Repaired: 22 files with STEP lines; 37 runCli calls had no `home`.
b 36 -> 5: 3/0/21/6/0/4/2 -> 0/0/0/2/0/3/0; the 5 are false hits. Types above 300 characters name the left-out members in a comment.
c "the cause" 36 -> 17: 1/1/1/4/25/2/2 -> 1/1/1/4/8/1/1. c "the message" 70 -> 34: 2/6/9/20/8/9/16 -> 2/0/4/6/7/2/13. The rest are mostly test titles, or have the text in a step. d 0 -> 0.
Also found: M3-S14-T05b expected property names that the message of M2-S4-T04 never has (corrected).
LEFT: 154 `failure("reason", ...)` in steps without a text (8/7/33/60/7/17/22); not in the patterns, not repaired.
READ: about 105 cards in full, about 35 more only steps and tests. The others I only searched. sprint-01 of M0 keeps `STEP <n> OK`, because plan_test.py needs that text.
