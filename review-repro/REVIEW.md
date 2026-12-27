# Issue 77 second review at 4528442

**Hold the merge. 5 high, 9 medium, 1 low.** The first two occurred with real controller, protocol, supervisor and PTY code. Neither needs a guess about Claude Code.

I ran bun install first. The branch tests passed (93 tests, 616 assertions) with `bun test tests/unit/{delivery,claude-prompts,at-prompt}.test.ts`. Run `bun test ./review-repro/repro.test.ts` for 19 additional checks (24 assertions). These assert observed behavior, including bugs, so passing reproductions demonstrate the problems. Logs are alongside the test. The fixture uses a local echo program, simulated container and link, controlled checkpoints and shortened timings. No live Claude Code. Synthetic hook order and screen layouts below prove what Mindhead does given those inputs, never that a particular Claude release produces them. No tracked changes or commits.

## High

### 1. B/C — Two launches leave one terminal protected by the other's status

src/core/workspaces.ts:993–1028,1146–1165, src/guest/supervisor.ts:302–315,450–479,584–590. Ran “two launches” and “owed twice”. High confidence.

After the agent exits, two simultaneous unforced sends both see no agent, pass the running check, then yield while preparing the launch. Both open distinct agent terminals. The first reports blocked at startup. Launching the second resets the shared status. Both calls select the first running terminal, and both texts and Enters go in despite its prompt. The screen watcher also abandons the older terminal. In the variant with a first task still owed, both new terminals receive Build the API and Enter.

Serialize launch per workspace through registration, recheck after waits, reject a second live agent in the guest and check the identity of the active terminal before each write. Concurrent callers should join a single launch and queue their messages.

### 2. C/B — A waiting goal carries force across a launch

src/core/orchestrators.ts:145–176,230–238, src/core/workspaces.ts:1146–1165, src/server/api.ts:121–130, src/web/start.tsx:135, src/web/pages/project-issues.tsx:59, src/cli/main.ts:752–755. Ran “second force”. High confidence.

With an established conversation and an exited harness, submit two forced goals together. A launches the harness, encounters Trust this folder and returns later. B was already submitted before the launch. When its job runs, the new terminal looks established to say(). B returns sent, with B and Enter recorded and A still queued. The boolean also spans issue lookup and a possible project reset. The caller cannot bind confirmation to a terminal.

Capture the terminal identity when the request or confirmation originates, before any waiting. Honor force only for that exact running terminal. With no such terminal or a changed one, keep the goals in order and require fresh confirmation.

### 3. A — A rule in a multiline draft hides a recognized dialog

src/guest/status.ts:296–320,447–460. Ran “draft rule”. High confidence in parser behavior, medium in real layout.

Show a Bash permission dialog, then its full Send or clear warning, a rule, ❯ pasted, an embedded line of horizontal rules, > quote and the bottom rule. The parser chooses the embedded rule as the top, misses the warning above the actual box and takes the quote for an input marker. Five identical looks clear both up and the hook entry while the permission is still visible. This uses the fixture layout with extra draft lines. Whether Claude renders them unprefixed needs a live check.

Check warning candidates above all plausible box starts before accepting a box. Treat ambiguous boundaries conservatively. Include long drafts and narrow wrapped variants in regression tests.

### 4. A — A notification for a different prompt is discarded

src/guest/status.ts:191–216,249–258,275–279. Ran “pending notification dropped”. High confidence in state transition, conditional on overlapping prompts.

A Bash permission is pending. A permission_prompt notification says the network needs approval. Bash finishes. Since pending discarded the entire notification, state becomes working, even if the network request is unanswered. This matters for notification-only prompts without a recognized screen footer. A recognized screen already latched in up still protects it.

Keep independent notification evidence until box recovery unless a correlation to the same request is established. Test both unrelated and duplicate notifications.

### 5. A — Another harness's completion overrides a known dialog

src/guest/supervisor.ts:339–348, src/guest/status.ts:174–175,230–237,275–278,296–309. Ran “other harness completion”. High confidence for mixed hooks, conditional on a second hook source.

Show the fixture's recognized Claude dialog. A Codex agent-turn-complete event on that supervisor sets idle directly because blocked is false for Claude. atPrompt goes false until the next screen look even though up is still true. The supervisor accepts the source without matching the active harness. A secondary CLI or delayed foreign event would have to emit that hook. This was injected, not observed live.

Filter status hooks by active source and launch where possible. Keep unrelated test observation separate. Ensure all paths publishing Claude status honor up and pending.

## Medium

### 6. A — Equal permissions can be consumed by an unrelated completion

src/guest/status.ts:191–205,249–254,413–420. Ran “permission identity”, “same two calls one denial and one unrelated completion” and control “repeated prompt after denial”. High confidence in matching, conditional on hook mix.

Two equal requests and one failure alone correctly leave one pending. Add an earlier identical already-authorized call. After one denial, completion of that earlier call removes the remaining unanswered permission. Ordinary PreToolUse IDs are ignored, PermissionRequest even drops a supplied ID, and done falls back to equal input despite different IDs. A recognized up protects the screen, but the hook guard is gone. The fixture version normally omits permission IDs.

Preserve IDs when present and track concurrent candidate calls by helper and input from PreToolUse. When the mapping is ambiguous, wait for box evidence or completion of all candidates.

### 7. A — Failure is cleared without a new turn

src/guest/status.ts:183–190,224–228,340–350, src/core/queue.ts:436–442. Ran “failed then late completion”. High confidence in transition, conditional on delivery order.

StopFailure followed by a late main PostToolUseFailure sets working and clears failed. The quiet check can then publish idle and release the queue. The helper exception only works with agent_id. A delayed Stop can also replace failure. This contradicts SECURITY.md:371–372.

Associate completions with the turn they belong to and keep failure sticky until evidence of a new turn. Check the queue after the quiet timeout.

### 8. B — News can be sent twice or an edit erased during fallback

src/core/messenger.ts:74–96, src/core/queue.ts:101–107,247–270,300–305,456–459, src/core/workspaces.ts:1185–1195. Ran “news can be resent while sending”. High confidence. Edit variant read only.

Make typed.json unwritable and block the fallback at a checkpoint. Messenger exposes a maybe row before the fallback settles, without reserving it in going. Send now succeeds concurrently. Messenger uses the raw batch ID, manual delivery uses an ID with a text hash. Observed two copies of [Mindhead] news, each with Enter. Editing instead leaves the same row ID, which the successful fallback deletes unconditionally.

Reserve the row through settlement, use one stable delivery identity across paths and expose manual action only after uncertainty is final. Make the transfer between messages and queued atomic across controller crashes.

### 9. C — An early sign-in state can replay a known typed task

src/core/workspaces.ts:980–986,1033–1036,1053–1069,1148–1152, src/core/harnesses.ts:304–324. Ran “login repeats task” with synthetic signedOut and fresh timing. High confidence in logic, actual timing depends on harness.

After typed=true, let a fresh non-resumed harness show sign-in within a minute and exit still signed out. The next send uses begun=false and launches with the original prompt. Build the API and Enter go in again. The same heuristic is used by startOver. A login failure may justify offering a retry, but the recorded delivery gives no proof that no work occurred.

Give the recorded typed flag precedence when selecting the original task. Resume or request an explicit replay if the conversation is missing.

### 10. B/C — Direct sends can beat the first task

src/core/workspaces.ts:331–336,1146–1165, src/guest/supervisor.ts:302–315,382–409. Ran “direct beats first task”. High confidence.

Hold the initial task checkpoint after workspace startup returns. Send later at once and let its checkpoint finish first. The PTY receives later and Enter, then Build the API and Enter. agent.tell checks untold, term.type does not. This can also reorder a new orchestrator's goals.

Queue direct sends while the task is owed. Have the guest return a deferred result for that terminal until typeTask finishes, covering stale controller state.

### 11. C — Project serialization does not preserve actual goal order

src/core/orchestrators.ts:145–165,174–177,230–238, src/core/workspaces.ts:1132–1142. Ran “issue overtaken” and “timeout then moved to second”. High confidence.

An issues request waits for open issues before joining the project line. A later plain goal goes first. Separately, stall A's checkpoint until it returns unsure. B can complete before A's still-running checkpoint. Observed second and Enter followed by first and Enter. The promise chain orders return values and recovers from rejection, but an unresolved delivery can outlive its job.

Reserve order before fetching issues. Put successors behind unresolved deliveries in durable order. Advance on definitive refusal or failure and avoid carrying force into a replacement terminal.

### 12. B — A mismatched queue ID sends another workspace's message

src/server/api.ts:77, src/core/queue.ts:247–260,456–459. Ran “wrong workspace”. High confidence. Requires mismatched RPC parameters or a stale client, not the usual matching UI pair.

Queue private in workspace B. Call queue.send with A's workspaceId and B's message ID. A gets private and Enter, B's item disappears. An ID can also move via takeOut/putIn at queue.ts:315–327.

Reject a workspace mismatch before setting sending. Revalidate ownership before applying a late result to a transferred item.

### 13. B — Undo can resurrect an evicted delivery

src/core/queue.ts:166–203,408–422, src/core/workspaces.ts:1192–1196, src/guest/deliveries.ts:47–55,64–68. Ran “undo after eviction” using the branch's accelerated receipt loop. High confidence, uncommon interval.

Lose the reply after the queued text went in. Remove the row, record 501 other deliveries, then putBack and flush. The ID disappeared from asksAbout during removal. Both copies of old and Enter were recorded. This requires a sufficiently delayed Undo or replayed request. A continuously queued ID survives as tested upstream. I found no unbounded accumulation of completed IDs under ordinary continuous operation.

Retain uncertain receipts for the supported undo window, or restore unresolved removals as maybe when a receipt might have expired. Bound the undo protocol explicitly.

### 14. B — Retrying a short half-typed message doubles it

src/guest/terminals.ts:265–291,355–359. Ran “short text doubled”. High confidence.

Allow yes, refuse its Enter, verify yes is visible, then retry normally. The writes are yes, yes, Enter. shows requires four letters or digits, so even a fully visible short text fails. Conversely, matching the last 40 alphanumerics anywhere can mistake old output for a draft and submit Enter alone. The latter is read only. SECURITY acknowledges possible duplication but describes the visible suffix too broadly.

Match the current editable region and exact normalized draft where available. If uncertain, surface a manual recovery choice instead of guessing whether to paste or submit.

## Low

### 15. E — Remaining documentation promises exceed the checks

Read both sections against current code. High confidence. Reproductions above cover the linked cases.

- docs/SECURITY.md:285–297,338–347 and docs/INTERFACE.md:268–277,288–289. Qualify refusal and force by terminal identity and detection. See 1–5. Terminal.parsed drains xterm but does not synchronously reclassify Claude's visible screen before each write (src/guest/terminals.ts:269–297, src/guest/supervisor.ts:584–590). The later polling caveat matters even between text and Enter. HalfTyped throws on ordinary immediate sends without creating a queued copy (src/core/workspaces.ts:1136–1141,1203–1204). Say where the user must retain or resend the text. Describe the suffix heuristic from 14, including forced retries.
- docs/SECURITY.md:299–325 and docs/INTERFACE.md:279–286,310–318. Limit durability to persisted entries and available receipts. A fresh immediate text exists only in memory until a timeout calls keep, so a controller crash before that can leave no retry record. The fallback can succeed normally without leaving a maybe row. An unsure row becomes editable/removable once going clears even before receipt confirmation. See 8–13. Archiving drops pending news (src/core/workspaces.ts:871–875). The first-task marker is written before Enter without the ordinary careful handshake (src/guest/supervisor.ts:402–405, src/guest/deliveries.ts:70–74).
- docs/SECURITY.md:361–382. Replace exact elapsed claims with sample counts. Five observations span four intervals, about 1.2 seconds from the first. Any non-box look sets hidden, even an unknown screen, bypassing the three-second grace. A notification can wait three seconds on a continuously visible box. A recognized dialog followed by unknown screens can stay up even after tool completion. See src/guest/status.ts:296–320 and findings 3–7. The two-second upper bound and unconditional failure persistence do not hold.
- docs/INTERFACE.md:249–253,305–315,332. Qualify one per turn and pause. A changed idle timestamp or the 120-second stale limit releases a turn without observed work, and a controller restart forgets the in-memory turn. first entries bypass a manual pause (src/core/queue.ts:59,67,76–84,141–144,393–404). Say that pause applies to ordinary queued entries. The task-first claim fails in 10.

## Coverage and negative results

A had findings 3–7. The unknown-screen control stayed held and queue.view named the terminal. Actual scrollback outside the viewport is excluded by src/guest/terminals.ts:240–244. SessionEnd has no clearing branch. The branch's narrow and draft samples passed. B had findings 1, 2, 8, 10, 12–14. I found no separate permanently stuck sending flag in the ordinary restart, stop or archive paths. C had findings 1, 2, 9–11. The existing failed-resume and rejected-goal tests passed. D had **no finding** after reading hashOf, inTurn and callers, and reached with useCombobox. I did not run a browser. E had finding 15 and the cross-references above.
