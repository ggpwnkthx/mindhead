# M4-S13 Carried parts of the window

Milestone: M4 window
Sprint: M4-S13
Depends on: M4-S12
Requirements: none
Specifications: none
Tasks: 21
New dependencies: none

## Goal

Show the parts of earlier requirements that the sprints M4-S1 to M4-S10 could not take: client state, needs list, review, preview and search.
This sprint implements no new requirement. `python3 docs/build/tools/plan.py carried` lists the rows that it takes (`-> M4-S13`).

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> M4-S13 '
sh scripts/demo/m4.sh --check --no-tests
```

Expected: `bun run check` exits with 0; the second command prints the number of carried rows for this sprint; the last line of the third command is `M4 DEMO READY`.

## Deliveries

- D1: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement (M4-S13-T01, M4-S13-T02, M4-S13-T02b, M4-S13-T03, M4-S13-T03b, M4-S13-T03c, M4-S13-T04, M4-S13-T05, M4-S13-T06, M4-S13-T07, M4-S13-T08, M4-S13-T08b, M4-S13-T09, M4-S13-T09b, M4-S13-T10, M4-S13-T10b, M4-S13-T11, M4-S13-T11b, M4-S13-T12, M4-S13-T13).
- D2: Each new page and view is in the page list of the accessibility tests, and `sh scripts/demo/m4.sh` still passes (M4-S13-T09, M4-S13-T14).

## Tasks

### M4-S13-T01 Show the problems of the controller

- Size: medium
- Depends on: none
- Implements: none
- Secondary: STO-4, DGN-22, EGR-43, LNK-39
- Read: docs/specs/quality/diagnostics.md, the line of DGN-22; docs/specs/controller/store.md, the line of STO-4; docs/specs/isolation/network-access.md, the line of EGR-43; docs/specs/interfaces/link-messages.md, the line of LNK-39
- Files: create `src/window/navigation/problem-list.tsx`; create `src/controller/server-interface/problem-objects.ts`; change `src/window/navigation/shell.tsx`; change `src/controller/server-interface/state.ts`; create `src/window/navigation/problem-list.test.tsx`; create `src/controller/server-interface/problem-objects.test.ts`
- Gives:
  - `ProblemList` in `src/window/navigation/problem-list.tsx`: `ProblemList(): ReactNode`
  - `problemObjects` in `src/controller/server-interface/problem-objects.ts`: `problemObjects(controller: Controller): { id: string; what: string; cause: string; next: string; workspaceId?: string }[]`
- Uses:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `announce` in `src/window/accessibility/announcer.tsx`: `announce(text: string, kind: "polite" | "assertive"): void` (M4-S5-T08)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `Controller.problems` in `src/controller/components/start-controller.ts`: `problems: Problems` (M0-S4-T08)
  - `gateNotice` in `src/controller/network-access/gate-notice.ts`: `gateNotice(problems: Problems, ids: IdSource, workspaceName: string): (notice: GateNotice) => Promise<Outcome<true, string>>` (M3-S15-T09b)
  - `LINK_REFUSED_TEXT` in `src/shared/link/protocol.ts`: `const LINK_REFUSED_TEXT: string` (M2-S5-T08)

**Goal.** The window shows each present problem of the controller one time, and removes it when the problem ends.

**Steps**
1. In `problem-objects.ts`, export `problemObjects`. It gives each entry of `controller.problems.present()` with its key as `id`, and `workspaceId` if the key ends in the identifier of a workspace. The reader `server` in `STATE_READERS` uses it for `problems`.
2. A failed replacement of a gate is there already: `gateNotice` raises `gate:<workspaceId>`, and its `next` has the rules in effect (EGR-43).
3. Raise two more in `state.ts`. `store-change`: a refused store write without a client (STO-4), at the listener that the store calls for it; end it at the next write that succeeds. `link:<workspaceId>`: the link state `refused`, with `LINK_REFUSED_TEXT` as the cause and the next step "Start the workspace again." (LNK-39); end it when the link opens.
4. In `problem-list.tsx`, export `ProblemList`, and draw it in `Shell` above the page. Each problem shows what, cause and next step through `VisibleText`, and a link to its agent. A change of the state replaces the list, so that an ended problem goes away.
5. Call `announce` one time for each new `id`, not for a change of its text.
6. "Hide" folds a problem to one line until its `id` ends. A problem that comes back after its end is not folded.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-4: a failed change without a client is in the window` | `src/window/navigation/problem-list.test.tsx` | A problem with the cause "the disk is full" is on each of the pages Overview, Inbox and Settings. |
| `DGN-22: an ended problem goes away` | same | After an update without the problem, its text is not on the page. After it comes back, it is there again and not folded. |
| `EGR-43: a failed replacement tells the rules in effect` | `src/controller/server-interface/problem-objects.test.ts` | A call of the function that `gateNotice(problems, ids, "red")` gives, with the rules `allowlist` of `a.example`, for a failed replacement with the message `no space`, makes one object with `no space` in `cause` and with `a.example` in `next`. After `problems.end` with its key, there is none. |
| `LNK-39: an older supervisor is told one time` | same | Three refused links of one workspace give one object with the next step "Start the workspace again." |

**Acceptance**

```sh
bun test src/window/navigation/problem-list.test.tsx src/controller/server-interface/problem-objects.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Two equal problems have one object.

### M4-S13-T02 Make the notices of agents as entries

- Size: medium
- Depends on: none
- Implements: none
- Secondary: AST-27, AST-31, AST-43, STO-51
- Read: docs/specs/agents/agent-status.md table 4 and the lines of AST-27, AST-31 and AST-43; docs/specs/controller/store.md, the line of STO-51
- Files: change `src/controller/navigation/decision-entries.ts`; change `src/controller/navigation/failure-entries.ts`; change `src/shared/inbox.ts`; change `src/controller/navigation/inbox-facts.ts`; change `src/controller/navigation/failure-entries.test.ts`; change `src/controller/navigation/decision-entries.test.ts`
- Gives: none
- Uses:
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `failureEntries` in `src/controller/navigation/failure-entries.ts`: `failureEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T03)
  - `decisionEntries` in `src/controller/navigation/decision-entries.ts`: `decisionEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T02)
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)
  - `ProblemObject` in `src/shared/api/state.ts`: `type ProblemObject = { kind: "agent-status"; workspaceId: string; cause: string; at: number }` (M3-S4-T05)

**Goal.** Each agent that waits for the person, that lost a source of its state, or that has a new owner is in the needs list one time.

**Steps**
1. In `inbox.ts`, add the kinds `status-source` and `lost-ownership` to `INBOX_KINDS` with the group 3 (additions to the specification).
2. `failureEntries` makes `status-source` from each object of the kind `problem` with the `kind` `agent-status`, with its workspace, its cause and its time. The notices of an earlier run are not in the state, thus their entry goes away.
3. It makes `lost-ownership` from each problem of the object `server` whose `id` starts with `ownership:`. The rest of the `id` is the workspace, and `cause` is the field `what`, which names the new owner. The entry ends with the problem: after a takeover or a new start of the controller. In `inbox-facts.ts`, add its key to `since`.
4. `decision-entries.ts`: the entry `harness-prompt` gets the field `question`, which is `message` of the agent status as text from outside. Without a `message`, the field is absent.
5. Compare the result of `inboxEntries` with table 4 of Agent status: `waiting`, `signed-out` and `limited` have an entry, for an agent with and without an orchestrator as the table says. Correct the condition if it differs.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-27: one stopped source is one entry` | `src/controller/navigation/failure-entries.test.ts` | Two reads of a state with one object `problem` of the kind `agent-status` give one entry `status-source` with the same `id`. With an object of a second run in its place, there is one entry with the new cause and time. |
| `AST-31: the entry has the question as text from outside` | `src/controller/navigation/decision-entries.test.ts` | `waiting` with `message` "make test" gives `question` with this text and the source `agent`. Without `message`, the field is absent. |
| `AST-43: the needs list has the agents of table 4` | same | The test reads table 4 of the specification. For each state with "on the needs list", an agent in this state gives one entry. For each other state, it gives none. |
| `STO-51: the loss of the ownership is told one time` | `src/controller/navigation/failure-entries.test.ts` | A `server` object with the problem `ownership:w1` and the text "The controller laptop took over the workspace red." gives one entry with `w1` and this text. Without the problem, there is none. |

**Acceptance**

```sh
bun test src/controller/navigation/failure-entries.test.ts src/controller/navigation/decision-entries.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An entry keeps its `id` for as long as its condition is there.

### M4-S13-T02b Show the notices of agents in the needs list

- Size: small
- Depends on: M4-S13-T02
- Implements: none
- Secondary: AST-27, AST-31, STO-51
- Read: docs/specs/agents/agent-status.md, the lines of AST-27 and AST-31
- Files: change `src/window/navigation/decision-entries.tsx`; change `src/window/navigation/failure-entries.tsx`; change `src/window/navigation/decision-entries.test.tsx`; change `src/window/navigation/failure-entries.test.tsx`
- Gives: none
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void` (M4-S4-T01b)
  - `InboxPage` in `src/window/navigation/inbox-page.tsx`: `InboxPage(props: { entry?: string }): ReactElement` (M4-S4-T01b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The person reads the question of an agent, and the cause of a lost source or a lost workspace, in the needs list.

**Steps**
1. The window component of `harness-prompt` shows the question as a quote through `VisibleText`, with the link to the terminal. Without a question, it shows "The agent waits for an answer in its terminal."
2. The window components of the two new kinds show `cause` of the entry, the name of its workspace and one next step: "Look at the terminal of the agent." for `status-source`, and "To use it again, take it over on the page of the hosts." for `lost-ownership` (addition to the specification).
3. Register the kinds `status-source` and `lost-ownership` with `registerEntry` in `failure-entries.tsx`. The second one has a link to the hosts, where the person can take over the workspace again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-31: the question of the harness is in the entry` | `src/window/navigation/decision-entries.test.tsx` | `message` "make test" shows this text as a quote. Without `message`, the page has "The agent waits for an answer in its terminal." |
| `AST-27: the stopped source has its cause` | `src/window/navigation/failure-entries.test.tsx` | The entry shows the agent and the cause "The agent status of this run is less certain: the harness sends no events." |
| `STO-51: the loss of the ownership names the new owner` | same | The entry shows "The controller laptop took over the workspace red." and a link to `#/settings/hosts`. It has no button that sends a call. |

**Acceptance**

```sh
bun test src/window/navigation/decision-entries.test.tsx src/window/navigation/failure-entries.test.tsx
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two files draw no text of an agent without `VisibleText`.

### M4-S13-T03 Give the stored state and the last answer

- Size: medium
- Depends on: none
- Implements: none
- Secondary: LFC-8, LFC-9, LFC-52, LFC-55
- Read: docs/specs/workspaces/lifecycle.md, the lines of LFC-7, LFC-8, LFC-9, LFC-52 and LFC-55
- Files: create `src/shared/workspace-words.ts`; change `src/controller/server-interface/state.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/record-objects.test.ts`; create `src/shared/workspace-words.test.ts`
- Gives:
  - `workspaceWords` in `src/shared/workspace-words.ts`: `workspaceWords(workspace: Workspace): { state: string; details: string[] }`
  - `Workspace.answeredAt` in `src/shared/api/state.ts`: `answeredAt?: number // milliseconds of the last answer; absent if no answer came since the start of the controller`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `workspaceObject` in `src/controller/server-interface/state.ts`: `workspaceObject(controller: Controller, view: WorkspaceView): Workspace` (M3-S1-T10)
  - `WorkspaceNotes` in `src/shared/workspace-notes.ts`: `type WorkspaceNotes = { networkFault?: string; owner?: { id: string; name: string } | "none"; ownerCause?: string; linkRefused: boolean; olderImage: boolean; building?: { type: string; line: string } }` (M3-S15-T08)
  - `ShownState` in `src/shared/shown-state.ts`: `type ShownState = { state: StoredState | "unreachable"; stored: StoredState; cause: string | null; lastAnswerAt: number | null; adopted: boolean; networkFault: { cause: string } | null }` (M2-S7-T14)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** An agent that Mindhead cannot reach shows what was true at the last answer, and a network fault stays a separate fact.

**Steps**
1. In `workspace-words.ts`, export the pure function `workspaceWords`. For `controlled: false`, `state` is `adopted`, and `details` starts with "Containers: running" or "Containers: stopped" for this value of `shown`. For `shown` `unreachable`, it starts with "Containers: not known: <cause>". For all other workspaces, `state` is `shown`.
2. For `controlled` `true` and `shown` `unreachable`, `details` has the three texts "Last known state: <state>", "Cause: <cause>" and "Last answer: <time>" in this sequence. `<state>` is the field `state`, and `<time>` is `new Date(answeredAt).toISOString()`. In each text of this card, an absent `cause` or `answeredAt` gives the words `not known`.
3. After them, for `route: "fail"`, `details` has "Network fault: <cause>", also if `shown` is `unreachable`. The cause is `notes.networkFault` of the workspace, or `not known`. For `route: "not known"`, it has "Network: not known". For `route: "ok"`, it has no such text.
4. In `src/shared/api/state.ts`, add the optional field `answeredAt` to the schema of `Workspace` (addition to the specification). In `workspaceObject` of `state.ts` of the server interface, `shown` is `shown.state` of the view, `state` is the stored state of the record, `cause` is `shown.cause`, and `answeredAt` is `shown.lastAnswerAt`. A value `null` gives an absent field.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-8: a link that is down is unreachable` | `src/controller/server-interface/record-objects.test.ts` | `startTestController` with `seed()`, whose workspace has the state `running`, and a host check whose list has its running main container. No link is open. The object of `STATE_READERS.workspace(controller)` has `shown` `unreachable`, `state` `running` and `cause` `The link is down.`. |
| `LFC-9: the three facts of the last answer are shown` | `src/shared/workspace-words.test.ts` | `workspaceWords` of a workspace with `controlled: true`, `shown: "unreachable"`, `state: "running"`, `cause: "the link closed"`, `route: "ok"` and `answeredAt: Date.UTC(2026, 0, 2, 10)`: `details` is `Last known state: running`, `Cause: the link closed`, `Last answer: 2026-01-02T10:00:00.000Z`. Without `answeredAt`, the last text is `Last answer: not known`. |
| `LFC-52: an adopted workspace has its container state and the word adopted` | same | `controlled: false` with `shown: "running"` gives `adopted` and `Containers: running`. With `shown: "unreachable"` and no `cause`, the text is `Containers: not known: not known`. |
| `LFC-55: a network fault is a detail of its own` | same | `running` with `route: "fail"` and `notes.networkFault` `the gate stopped` gives `running` and `Network fault: the gate stopped`. |

**Acceptance**

```sh
bun test src/controller/server-interface/record-objects.test.ts src/shared/workspace-words.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `workspaceWords` never gives an empty text for a fact that is not known.

**Common mistakes.** `readWorkspaceViews` of M2-S7 is in `src/controller/lifecycle/workspace-view.ts`. The reader already uses it for `shown`.

### M4-S13-T03b Show the stored state and the last answer in the window

- Size: small
- Depends on: M4-S13-T03
- Implements: none
- Secondary: LFC-7, LFC-52, LFC-55, ENG-23
- Read: docs/specs/controller/lifecycle.md, the lines of LFC-7, LFC-9, LFC-52 and LFC-55
- Files: change `src/window/client-state/workspace-state.tsx`; change `src/window/client-state/workspace-state.test.tsx`
- Gives: none
- Uses:
  - `workspaceWords` in `src/shared/workspace-words.ts`: `workspaceWords(workspace: Workspace): { state: string; details: string[] }` (M4-S13-T03)
  - `workspaceSigns` in `src/window/client-state/workspace-state.tsx`: `workspaceSigns(workspace: Workspace, unseenResult: boolean): { sign: Sign; cause?: string }[]` (M4-S2-T09)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** Each page that names an agent shows a state that is not known as not known.

**Steps**
1. `WorkspaceState` shows the signs as before, and each entry of `details` as text next to them. A time shows in the local form of the person.
2. For an adopted workspace, `WorkspaceState` uses the texts of `workspaceWords` in the place of its own three texts for the containers.
3. For `unreachable`, show no agent state. The text "stopped" shows only for `shown: "stopped"`, or as "Containers: stopped".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-7: a container state that is not known is unreachable` | `src/window/client-state/workspace-state.test.tsx` | `state: "running"` with `shown: "unreachable"` shows "unreachable" and no agent state. |
| `LFC-55: a network fault is separate from the state` | same | `running` with `route: "fail"` and `notes.networkFault` `the gate stopped` shows "running" and "Network fault: the gate stopped" as two texts. |
| `LFC-52 ENG-23: an adopted workspace has the word and its containers` | same | `controlled: false` with a container state that is not known shows "adopted" and "Containers: not known", and not the word "stopped". |

**Acceptance**

```sh
bun test src/window/client-state/workspace-state.test.tsx
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window has no own list of these texts.

### M4-S13-T03c Show adopted and unreachable workspaces in the command line

- Size: small
- Depends on: M4-S13-T03
- Implements: none
- Secondary: LFC-8, LFC-9, LFC-52, ENG-23
- Read: docs/specs/controller/lifecycle.md, the lines of LFC-8, LFC-9 and LFC-52; docs/specs/hosts/engine-results.md, the line of ENG-23
- Files: change `src/cli/commands/workspaces.ts`; change `src/cli/commands/workspaces.test.ts`
- Gives: none
- Uses:
  - `workspaceWords` in `src/shared/workspace-words.ts`: `workspaceWords(workspace: Workspace): { state: string; details: string[] }` (M4-S13-T03)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** The window and `mindhead ls` use the same words for a workspace that is adopted or that gives no answer.

**Steps**
1. `mindhead ls` prints `state` in the column `STATE`. Below the table, it prints one line `<name>: <detail>; <detail>` for each workspace with `details`. With `--json`, the objects stay as they are.
2. A failed or unknown container list gives `unreachable`, or "Containers: not known" for an adopted workspace. The text "stopped" shows only if the engine said so.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-8 LFC-9: the command prints the last known state` | `src/cli/commands/workspaces.test.ts` | `ls` with one `unreachable` workspace has `unreachable` in its row, and the line `red: Last known state: running; Cause: the link closed; Last answer: 2026-01-02T10:00:00.000Z`. |
| `LFC-52 ENG-23: a list that is not known shows no stopped` | same | With an unknown list, the output for one own and one adopted workspace has `unreachable` and `Containers: not known`, and not the word `stopped`. |

**Acceptance**

```sh
bun test src/cli/commands/workspaces.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two clients have no own list of these texts.

### M4-S13-T04 Follow an adopted workspace and a bad record

- Size: medium
- Depends on: none
- Implements: none
- Secondary: LFC-53, STO-23, STO-24
- Read: docs/specs/controller/lifecycle.md, the line of LFC-53; docs/specs/controller/store.md, the lines of STO-23 and STO-24
- Files: create `src/window/navigation/bad-records.tsx`; change `src/window/navigation/overview-page.tsx`; change `src/controller/server-interface/state.ts`; change `src/controller/server-interface/record-objects.test.ts`; create `src/window/navigation/bad-records.test.tsx`; create `tests/e2e/adopted-state.test.ts`
- Gives:
  - `BadRecords` in `src/window/navigation/bad-records.tsx`: `BadRecords(): ReactNode`
- Uses:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `OverviewPage` in `src/window/navigation/overview-page.tsx`: `OverviewPage(): ReactElement` (M4-S3-T04c)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** One damaged record hides no other object, and an adopted workspace shows what its host says.

**Steps**
1. The state always contains the objects of all good records. The reader of each kind in `STATE_READERS` handles each record alone. A record that a reader cannot convert goes to the kind `badRecord` with its kind, identifier and cause, and the others stay.
2. In `bad-records.tsx`, export `BadRecords`, and draw it on `OverviewPage`: "Mindhead cannot read this record: <kind> <identifier>: <cause>" for each object `badRecord`. Without one, show nothing.
3. A workspace with a harness that `HarnessSet` does not have stays an object of the kind `workspace` with the name of the harness. `WorkspaceState` shows "The harness <name> is not known." next to its state.
4. In the end-to-end test, make an adopted workspace with a second `MINDHEAD_HOME` on the same engine. Stop its main container with the engine, and wait for the next host check through `host.probe`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-23: a client gets the state of all good records` | `src/controller/server-interface/record-objects.test.ts` | A store with three workspaces, one of them with a damaged value, gives two objects `workspace` and one `badRecord` with the identifier of the third. |
| `STO-24: an unknown harness shows its name` | `src/window/navigation/bad-records.test.tsx` | A workspace with the harness `nope` is on the page with its name and "The harness nope is not known." |
| `STO-23: the window names the bad record` | same | The page has the kind, the identifier and the cause, and the two good workspaces. |
| `LFC-53: an adopted workspace follows the host check` | `tests/e2e/adopted-state.test.ts` | Before the stop, `mindhead ls` of the second controller prints `Containers: running`. After it and `host.probe`, it prints `Containers: stopped`. The stored state changed one time, through the host check. |

**Acceptance**

```sh
bun test src/controller/server-interface/record-objects.test.ts src/window/navigation/bad-records.test.tsx
bun test tests/e2e/adopted-state.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No reader throws for a record that another kind can still show.

### M4-S13-T05 Give a new browser session its state

- Size: small
- Depends on: none
- Implements: none
- Secondary: CMP-16, CMP-41, API-2, CLI-7
- Read: docs/specs/interfaces/server-interface.md section 4 "Connections"; docs/specs/interfaces/command-line.md, the line of CLI-7; docs/specs/overview/components.md, the lines of CMP-16 and CMP-41
- Files: create `src/testing/window-session.ts`; create `tests/browser/session-state.test.ts`
- Gives:
  - `openWindow` in `src/testing/window-session.ts`: `openWindow(options: { home: string; link: string }): Promise<{ page: Page; sockets: { url: string; protocols: string[] }[]; close(): Promise<void> }>`
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)

**Goal.** A real server gives a browser its whole state, and two browsers see the same marks.

**Steps**
1. In `window-session.ts`, export `openWindow`. It opens a new browser context without storage, with the browser of `findBrowser`, at a sign-in link of a real server. It records each WebSocket of the page with its protocols, and waits for the heading "Overview".
2. The test calls `startController` with a temporary `MINDHEAD_HOME` and then `serveController` with the port 0. It does not run `mindhead serve` with `runCli`, which waits for the end of the program. It adds one host, one project and one workspace through `createApiClient`.
3. For CLI-7, run `mindhead --tab` with `runCli`, the same home and a `BROWSER` program of the test that writes its argument to a file. Open the address of this file with `openWindow`.
4. For CMP-41, open two windows with two links. The first one opens the agent with a completed turn, which sends `agent.seen`.
5. If a test fails because of the product, correct the product in the file that the failure names, at most 2 files, and write their paths into the commit message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-16: a new browser session gets hosts, projects and workspaces` | `tests/browser/session-state.test.ts` | The page has the names of the host, the project and the workspace. The local storage was empty before. |
| `API-2: the state connection offers the two protocols` | same | The socket `/ws/events` has the protocols `mindhead` and one that contains the token. The address of the socket does not contain the token. |
| `CLI-7: the address that the browser opens shows the window` | same | The address in the file of the test shows the heading "Overview" without a further sign-in. |
| `CMP-41: a second browser shows the same seen mark` | same | Before the first window opens the agent, the two show it in the list of finished turns. After it, the entry is gone in the second one without a reload. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/session-state.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test leaves no process of the server.

### M4-S13-T06 Mark what an answer leaves out

- Size: small
- Depends on: none
- Implements: none
- Secondary: API-12, API-42, API-43
- Read: docs/specs/interfaces/server-interface.md table 2, table 4 and the lines of API-12, API-42 and API-43
- Files: create `src/testing/state-catalog.ts`; create `src/controller/server-interface/limits-of-answers.test.ts`; create `src/controller/navigation/inbox-table.test.ts`
- Gives:
  - `tableRows` in `src/testing/state-catalog.ts`: `tableRows(file: string, table: string): Promise<string[][]>`
- Uses:
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `Previews` in `src/controller/preview/previews.ts`: `class Previews { constructor(deps: PreviewDeps); open(workspaceId: string, port: number, fallback?: boolean): Promise<Outcome<PreviewPlace, string>>; close(workspaceId: string, port: number): Promise<Outcome<null, string>>; list(): PreviewState[]; origins(workspaceId: string): readonly string[] }` (M4-S9-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)

**Goal.** The state has each object of table 4, and an answer with a limit says that it has one.

**Steps**
1. In `state-catalog.ts`, export `tableRows`. It reads one Markdown table of a specification file by its caption and gives the cells of each row.
2. The test of `inboxEntry` makes facts for each row of table 2 of Navigation, and compares the kinds of the entries with the rows. The rows that a later sprint makes are a list in the test, with the sprint of each one.
3. The test of `preview` opens and closes one preview in a `Previews` with a test forward, and reads the kind `preview` of the state. Its objects are the entries of `Previews.list`, which have `port`, `state` and `origin`.
4. The test of `file.list` uses a test supervisor whose `fs.list` gives 5000 entries with `cut: true`.
5. The test of the size sends a body of 67108865 bytes to `file.write` of a real server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-12: a body above the limit has the status 413` | `src/controller/server-interface/limits-of-answers.test.ts` | The answer has the status 413 and `error.code` `body-too-large`, and the test supervisor got 0 `fs.write`. |
| `API-43: a cut list tells that items are absent` | same | `file.list` for a directory with 5001 files gives 5000 entries and `cut: true`. For 5000 files, `cut` is `false`. |
| `API-42: the needs list has each entry of table 2 of Navigation` | `src/controller/navigation/inbox-table.test.ts` | Each row of the table has an entry of its kind, or is in the list of the later sprints. No entry has a kind without a row, except `status-source` and `lost-ownership`. |
| `API-42: a preview has its address and its condition` | `src/controller/server-interface/limits-of-answers.test.ts` | The object has the port, the `origin` and `open`. After the close, it has `closed`. |

**Acceptance**

```sh
bun test src/controller/server-interface/limits-of-answers.test.ts src/controller/navigation/inbox-table.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No object of the state has the contents of a file, a diff or a conversation.

### M4-S13-T07 Keep only drafts and preferences in the browser

- Size: small
- Depends on: none
- Implements: none
- Secondary: DAT-41, NAV-47, AST-36
- Read: docs/specs/interfaces/data-model.md, the line of DAT-41; docs/specs/window/navigation.md, the line of NAV-47; docs/specs/agents/agent-status.md, the line of AST-36
- Files: change `src/window/navigation/drafts.ts`; change `src/window/navigation/view-preferences.ts`; change `src/window/review/viewed-marks.ts`; create `tests/browser/storage.test.ts`; create `src/window/navigation/storage-use.test.ts`
- Gives: none
- Uses:
  - `createClientStorage` in `src/shared/client-storage.ts`: `createClientStorage(backend: StorageBackend): ClientStorage` (M0-S3-T14)
  - `Drafts` in `src/window/navigation/drafts.ts`: `class Drafts { constructor(env: WindowEnvironment); read(key: string): string; write(key: string, text: string): void; remove(key: string): void; unsaved(): boolean }` (M4-S3-T07)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(name: string, value: unknown): void` (M4-S3-T11)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `NoteView` in `src/window/review/note-editor.tsx`: `NoteView(props: { note: Note; place: NotePlace }): ReactNode` (M4-S7-T09)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S5-T05)
  - `setViewed` in `src/window/review/viewed-marks.ts`: `setViewed(workspaceId: string, path: string, hash: string | undefined): void` (M4-S7-T05b)

**Goal.** The local storage has no data of the server, and a note survives a reload.

**Steps**
1. `Drafts` and the functions of `view-preferences.ts` use `createClientStorage` since M4-S3. Read the two files, and correct each access to the local storage that does not go through it. The names of the keys do not change: `draft.<key>` and `view.<name>`.
2. The viewed marks of the files (`viewed-marks.ts`) are a view preference with the name `viewed-<workspace id>`. The value has only paths and hashes. Correct it if it differs.
3. In a lint test, search `src/window/` for `localStorage`. Only the file of `WindowEnvironment` can have it.
4. In the browser test, open each page of `windowPages` with `fullTarget`, and read all keys of the local storage after each one.
5. For NAV-47, write a note at a line of a diff, wait 600 ms, load the page again, and open the same line.
6. For AST-36, a real server gets a change of the agent state from a test supervisor. Measure the time until the page shows the new word.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-41: the local storage has only drafts and preferences` | `tests/browser/storage.test.ts` | Each key starts with `draft.` or `view.`. No value contains the text of a message, a file or a diff of `fullTarget`, nor the token. |
| `DAT-41: one file reads the local storage` | `src/window/navigation/storage-use.test.ts` | The search for `localStorage` finds only `src/window/client-state/environment.ts`. |
| `NAV-47: a note comes back after a reload` | `tests/browser/storage.test.ts` | The note editor has the text "Use a guard here" after the reload. After it is added, no key starts with `draft.note:`. |
| `AST-36: a change of the state is in the window in less than 1 second` | same | The time from the event of the supervisor to the word "waiting" on the page is below 1000 ms in 10 of 10 changes. |

**Acceptance**

```sh
bun test src/window/navigation/storage-use.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/storage.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The present tests of drafts and preferences pass without a change of their asserts.

### M4-S13-T08 Prove the undo point and refuse an unsafe save

- Size: medium
- Depends on: none
- Implements: none
- Secondary: LNK-13, LNK-29, SNP-68
- Read: docs/specs/interfaces/link-messages.md, the lines of LNK-13 and LNK-29; docs/specs/controller/snapshots.md, the line of SNP-68
- Files: change `src/controller/review/calls.ts`; change `src/controller/review/calls.test.ts`; create `tests/e2e/undo-points.test.ts`
- Gives: none
- Uses:
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>` (M4-S7-T01b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `functionFor` in `src/shared/link/functions.ts`: `functionFor(method: string): LinkFunction | undefined` (M2-S5-T09)
  - `askWorkspace` in `src/controller/review/calls.ts`: `askWorkspace(controller: Controller, workspaceId: string, method: string, params: object, refused: ErrorCode): Promise<Outcome<unknown, ErrorCode>>` (M4-S7-T01b)

**Goal.** An undo always leaves a way back, and a supervisor without the version check gets no file.

**Steps**
1. The link refuses `fs.write` with the reason `function_absent` if the `hello` of the supervisor does not have `file.version` in `supports`, and sends nothing (`functionFor`). In the handler `file.write`, give this reason the code `function-not-available` and the next step "Start the workspace again." Try no write without a version.
2. The test supervisor lacks the function with `defaultScript` and a `hello` whose `supports` is `[]`. The supervisor of this product names it already: a test that gets `function-not-available` from it shows a fault in its `hello`.
3. In the end-to-end test, change a file, undo one hunk with `repo.restore` and one file with `repo.discard` through the field `client` of the scripted workspace. Then make 50 checkpoints with 50 turns of the scripted agent, and restore the undo point of the first one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-13: a save without the version check is refused` | `src/controller/review/calls.test.ts` | A test supervisor whose `hello` lacks the function gives `function-not-available`, and `received()` has no `fs.write`. |
| `LNK-29: the two undo calls make a real undo point` | `tests/e2e/undo-points.test.ts` | After `repo.restore` and `repo.discard`, `checkpoint.list` has two entries with `why: "undo"`, and the two files have the bytes of the base. |
| `SNP-68: the undo point stays after 50 checkpoints` | same | After the 50 turns, `checkpoint.list` still has the first undo point. Its restore gives the file the bytes from before the undo. |

**Acceptance**

```sh
bun test src/controller/review/calls.test.ts
bun test tests/e2e/undo-points.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path saves a file without a version check.

### M4-S13-T08b Keep the draft after a refused save

- Size: small
- Depends on: M4-S13-T08
- Implements: none
- Secondary: LNK-13
- Read: docs/specs/interfaces/link-messages.md, the line of LNK-13
- Files: change `src/window/review/open-file.tsx`; create `src/window/review/open-file.test.tsx`
- Gives: none
- Uses:
  - `OpenFileView` in `src/window/review/open-file.tsx`: `OpenFileView(props: { workspace: Workspace; path: string; line?: number }): ReactNode` (M4-S7-T12c)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person loses no text when the supervisor cannot save it safely.

**Steps**
1. For the code `function-not-available` of `file.write`, `OpenFileView` shows the error at the file with `ActionResult`, and keeps the draft and its state `edited`.
2. Set "Save" to off with the text "This agent cannot save files safely. Start the workspace again." until the workspace has a new link. Offer no save without the check.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-13: the window keeps the draft` | `src/window/review/open-file.test.tsx` | After this error, the editor has the text of the person, and the page has "Start the workspace again." |
| `LNK-13: a new link permits the save again` | same | After an update of the workspace from `stopped` to `running`, "Save" is on, and a press sends one `file.write` with the same `version`. |

**Acceptance**

```sh
bun test src/window/review/open-file.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The error does not remove the draft from the local storage.

### M4-S13-T09 Publish an agent from the window

- Size: medium
- Depends on: none
- Implements: none
- Secondary: GIT-26, GIT-30, GIT-42, NAV-47
- Read: docs/specs/controller/git-flow.md, the lines of GIT-26, GIT-30, GIT-39 and GIT-42
- Files: create `src/window/navigation/publish-dialog.tsx`; change `src/window/navigation/commands.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/testing/window-pages.ts`; create `src/window/navigation/publish-dialog.test.tsx`
- Gives:
  - `PublishDialog` in `src/window/navigation/publish-dialog.tsx`: `PublishDialog(props: { workspace: Workspace; onClose: () => void }): ReactNode`
  - `PublishResult` in `src/window/navigation/publish-dialog.tsx`: `PublishResult(props: { result: Published; repository: string }): ReactNode`
- Uses:
  - `WINDOW_COMMANDS` in `src/window/navigation/commands.tsx`: `const WINDOW_COMMANDS: readonly WindowCommand[]` (M4-S10-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `Drafts` in `src/window/navigation/drafts.ts`: `class Drafts { constructor(env: WindowEnvironment); read(key: string): string; write(key: string, text: string): void; remove(key: string): void; unsaved(): boolean }` (M4-S3-T07)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Published` in `src/shared/api/repository.ts`: `type Published = { branch: string; head: string; note?: string; prError?: ErrorBody }` (M3-S9-T02b)
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)

**Goal.** A person publishes a branch and sees each of its two results, and knows what stays behind.

**Steps**
1. In `publish-dialog.tsx`, export `PublishDialog`. It reads `repo.status`, and shows the branch, the commit, the number of commits before the base, and the changed files. The command "Publish" in `commands.tsx` opens it.
2. `ahead` with the value `not_known` shows with `KnownValue` and the texts of `causes`, never as 0.
3. For `dirty: true`, show "<dirtyFiles> files have changes that are not in a commit. They are not published." If `dirty` is `not_known` or the read failed, show "It is not known if there are changes without a commit." and set "Publish" to off.
4. The fields are "Branch", "Title" and "Text", and the check box "Open a pull request". `Drafts` keeps the title and the text with the key `commit:<workspace>`, and removes them after a success of the push.
5. "Publish" sends `workspace.publish` with the shown commit. For a branch of a different source, show its commit from the error details and the button "Replace this branch", which sends `replaces` with this commit.
6. Export `PublishResult` with two rows. "Branch" has the name and the commit. "Pull request" has the address, or "No pull request: <cause>" with the page `<repository>/pull/new/<branch>` as text. A failed pull request does not change the first row.
7. Add the open dialog to the pages of `window-pages.ts` and `repo.status` to `fullTarget`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-26: changes without a commit are told` | `src/window/navigation/publish-dialog.test.tsx` | Two uncommitted files show "2 files have changes that are not in a commit." With a failed `repo.status`, "Publish" is off. |
| `GIT-30: a number of commits that is not known is not zero` | same | `ahead` `not_known` shows "not known: " with the cause, and the row has no "0". |
| `GIT-42: the push and the pull request are two results` | same | `head` with `prError` shows the branch with its commit in the first row, and "No pull request: the token has no permission" in the second one. |
| `NAV-47: the text of a publication comes back after a reload` | same | After a new render with the same storage, the field "Text" has the typed text. After a successful push, it is empty. |

**Acceptance**

```sh
bun test src/window/navigation/publish-dialog.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The dialog sends only the commit that it shows.

### M4-S13-T09b Tell what a pull leaves behind

- Size: small
- Depends on: M4-S13-T09
- Implements: none
- Secondary: GIT-26
- Read: docs/specs/controller/git-flow.md, the lines of GIT-26 and GIT-47 to GIT-49
- Files: create `src/window/navigation/pull-dialog.tsx`; change `src/window/navigation/commands.tsx`; create `src/window/navigation/pull-dialog.test.tsx`
- Gives:
  - `PullDialog` in `src/window/navigation/pull-dialog.tsx`: `PullDialog(props: { workspace: Workspace; onClose: () => void }): ReactNode`
- Uses:
  - `WINDOW_COMMANDS` in `src/window/navigation/commands.tsx`: `const WINDOW_COMMANDS: readonly WindowCommand[]` (M4-S10-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode` (M4-S11-T08b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person copies the branch of an agent into a directory and knows which changes are not in it.

**Steps**
1. In `pull-dialog.tsx`, export `PullDialog`. The command "Copy the branch to a directory" in `commands.tsx` opens it. It has the field "Directory of the repository" and the check box "All branches", and sends `workspace.pull`.
2. Before the call, read `repo.status`. For `dirty: true`, show "<dirtyFiles> files have changes that are not in a commit. They are not copied." If `dirty` is `not_known` or the read failed, show "It is not known if there are changes without a commit."
3. After the success, show each branch with its commit and the command `git switch <branch>`. For `leftOut: true`, show "Changes that are not in a commit are not copied." also here.
4. For a failure, show `ActionResult` with the state of `useAction`, and keep the typed directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-26: a pull tells about changes without a commit` | `src/window/navigation/pull-dialog.test.tsx` | With `dirty` and one file, the dialog shows "1 files have changes that are not in a commit." before the call. With `leftOut: true`, the result shows "Changes that are not in a commit are not copied." |
| `GIT-26: a clean workspace has no such text` | same | With `dirty: false` and `leftOut: false`, neither text is on the page, and the branch `mindhead/red` is. |

**Acceptance**

```sh
bun test src/window/navigation/pull-dialog.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The dialog changes nothing before the press on "Copy".

### M4-S13-T10 Put the commits into a publication request

- Size: medium
- Depends on: none
- Implements: none
- Secondary: GIT-33, GIT-30
- Read: docs/specs/controller/git-flow.md, the lines of GIT-33 and GIT-43
- Files: change `src/controller/navigation/inbox-entries.ts`; change `src/controller/navigation/inbox-facts.ts`; change `src/shared/inbox.ts`; change `src/controller/navigation/inbox-entries.test.ts`
- Gives: none
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `InboxFactReader` in `src/controller/navigation/inbox-facts.ts`: `class InboxFactReader { constructor(controller: Controller); read(objects: StateObjects, confirmations: { id: string }[]): InboxFacts }` (M4-S4-T01)
  - `readRequestView` in `src/controller/git-flow/decide-request.ts`: `readRequestView(controller: Controller, requestId: string): Promise<Outcome<RequestView, "no_request" | "git_failed">>` (M3-S9-T09)
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)

**Goal.** The entry of a publication request has each commit that an approval publishes.

**Steps**
1. In `inbox.ts`, the entry `publication` gets `commits: { id: string; subject: string }[]` with `commitsMore: number`, or `commitsUnknown` with the cause (addition to the specification).
2. `InboxFactReader` calls `readRequestView` for each open request already. Keep also `status.commits` and `status.ahead` of its result, in an optional field `commits` of the facts, with the identifier of the request as the key. `status.commits` has at most 200 commits, the newest first.
3. `inboxEntries` stays pure: it copies them into the entry, and `commitsMore` is `ahead` minus their number. A failure or an unknown result of `readRequestView` gives `commitsUnknown` with its cause and no `commits`. Until the first answer, the cause is "Mindhead reads the commits."

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-33: the entry has the commits of the mirror` | `src/controller/navigation/inbox-entries.test.ts` | A mirror with two commits after the base gives their identifiers and subjects, the newest first, and `commitsMore` 0. With 201 commits, the entry has 200, and `commitsMore` is 1. |
| `GIT-30: a damaged base gives not known` | same | With a wrong identifier in the base reference, the entry has `commitsUnknown` with a cause, and `commits` is absent. |

**Acceptance**

```sh
bun test src/controller/navigation/inbox-entries.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The entry has no contents of a file.

### M4-S13-T10b Show all facts of a publication request

- Size: small
- Depends on: M4-S13-T10
- Implements: none
- Secondary: GIT-33, GIT-43, GIT-30
- Read: docs/specs/controller/git-flow.md, the lines of GIT-33 and GIT-43
- Files: create `src/window/navigation/pull-request-view.tsx`; change `src/window/navigation/inbox-page.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/navigation/inbox-page.test.tsx`; create `src/window/navigation/pull-request-view.test.tsx`
- Gives:
  - `PullRequestView` in `src/window/navigation/pull-request-view.tsx`: `PullRequestView(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void` (M4-S4-T01b)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person approves only what is on the page, and a part of a pull request that nobody read says so.

**Steps**
1. The component for `publication` shows the title, the branch, each commit with its first 8 characters and its subject, and the changed files, each through `VisibleText`.
2. "Approve" is off with the cause next to it if the commits or the files are not known, or before the person opened the whole entry.
3. In `pull-request-view.tsx`, export `PullRequestView`, and draw it in `AgentPage` for an agent with a pull request. It reads `workspace.pr` when the page opens and after "Read again".
4. It has the rows "State", "Checks" and "Comments". For each name in `unknown`, the row shows "not known" with its last value and time, if there is one. "No check failed" shows only if `failing` is empty and `checks` is not in `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-33: the entry has the commits, the files, the branch and the title` | `src/window/navigation/inbox-page.test.tsx` | For two commits and three files, the page has the two subjects, the three paths, the branch and the title. |
| `GIT-33 GIT-30: an approval needs known contents` | same | With `commitsUnknown`, the page has the cause, "Approve" is off, and `inbox.publish` has 0 calls. |
| `GIT-43: a part of the pull request is not known` | `src/window/navigation/pull-request-view.test.tsx` | `unknown: ["checks"]` with an empty `failing` shows "Checks: not known" and not "No check failed". The state `open` and the comments are there. |

**Acceptance**

```sh
bun test src/window/navigation/inbox-page.test.tsx src/window/navigation/pull-request-view.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "Approve" sends the commit that the page shows.

### M4-S13-T11 Search from the command line

- Size: medium
- Depends on: none
- Implements: none
- Secondary: CLI-25
- Read: docs/specs/interfaces/command-line.md, the line of CLI-25; docs/specs/window/search.md section 4.3 "Limits"
- Files: change `src/shared/search-gaps.ts`; change `src/cli/commands/read.ts`; change `src/cli/commands/read.test.ts`; create `src/cli/commands/search.test.ts`; create `tests/e2e/cli-search.test.ts`; change `tests/e2e/cli-read.test.ts`
- Gives:
  - `gapText` in `src/shared/search-gaps.ts`: `gapText(cause: GapCause): string`
- Uses:
  - `GapCause` in `src/shared/search-gaps.ts`: `type GapCause = "stopped" | "removed" | "no-contact" | "no-answer" | "error" | "part" | "old-text-deleted"` (M4-S10-T07)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** The command `mindhead search` gives the same hits, gaps and limits as the Search page.

**Steps**
1. In `search-gaps.ts`, export `gapText` with these texts in the sequence of `GapCause`: "stopped, and its last words are not stored", "removed, and its last words are not stored", "no contact", "no answer in 2 seconds", "error", "only the newest part was examined" and "old text was deleted".
2. In `src/cli/commands/read.ts`, print each hit of the answer in its sequence: the agent, the author, the kind, the time or `time not known`, and the passage in one line with the visible signs for control characters. Use the limit from the server response.
3. Then print `<agent>: <gap text>` for each gap, and `<n> more hits are not shown.` for `more` above 0.
4. Without hits and gaps, print `No text has these words.` Without hits and with gaps, print `No hit in the examined text. Some text was not examined:` and the gaps. The two exit with 0. A failure exits with 1, and an unknown result with 2.
5. With `--json`, print the answer of the call without a change. In `read.test.ts` and `cli-read.test.ts`, replace the old texts `Not searched: <name>`, `No hits.` and `No hits in the workspaces that answered.` by the new ones; the number of tests stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-25: the command finds kept text and shows the limits` | `src/cli/commands/search.test.ts` | An answer with a hit of a removed workspace, the gap `part` and `more` 7 gives the passage, `red: only the newest part was examined` and `7 more hits are not shown.` |
| `CLI-25: no hits with a gap does not say that the words are absent` | same | The output has the second sentence and not `No text has these words.` |
| `CLI-25: a word of a removed agent is found` | `tests/e2e/cli-search.test.ts` | After a turn and `mindhead rm`, `mindhead search heliotrope` prints the passage with the name of the agent. |

**Acceptance**

```sh
bun test src/cli/commands/search.test.ts src/cli/commands/read.test.ts
bun test tests/e2e/cli-search.test.ts
bun test tests/e2e/cli-read.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command examines no text itself.

### M4-S13-T11b Use one reader and one set of words for the search

- Size: medium
- Depends on: M4-S13-T11
- Implements: none
- Secondary: CHT-35, CLI-25
- Read: docs/specs/window/chat.md, the line of CHT-35; docs/specs/window/search.md section 4.3 "Limits" with table 2
- Files: change `src/window/search/search-results.tsx`; create `src/supervisor/search/same-readers.test.ts`; create `src/window/search/search-results.test.tsx`
- Gives: none
- Uses:
  - `gapText` in `src/shared/search-gaps.ts`: `gapText(cause: GapCause): string` (M4-S13-T11)
  - `SearchResults` in `src/window/search/search-results.tsx`: `SearchResults(props: { answer: SearchAnswer; selected?: number; onOpen: (index: number) => void }): ReactNode` (M4-S10-T08)
  - `RECORD_READERS` in `src/supervisor/chat/record-reader.ts`: `const RECORD_READERS: Map<string, ChatRecordReader>` (M4-S6-T04)
  - `searchRecords` in `src/supervisor/search/search-records.ts`: `searchRecords(deps: RecordSearchDeps, query: SearchQuery, limit: number): Promise<Outcome<RecordAnswer, "not_readable">>` (M4-S10-T03)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The chat, the search page and the command line never disagree about a conversation or a gap.

**Steps**
1. `SearchResults` uses `gapText` for the cause of each gap. Remove its own texts.
2. In the test of the supervisor, use each fixture record below "src/testing/fixtures/records/" with the reader of `RECORD_READERS` for its harness.
3. Compare the events of the kind `agent` that the handler of `activity.list` gives with the hits of `searchRecords` for the first word of each one. If they differ, correct `searchRecords`, so that it uses the reader of the chat without a change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-35: the search reads the record that the chat reads` | `src/supervisor/search/same-readers.test.ts` | For each key of `RECORD_READERS`, the text that `activity.list` gives as an `agent` event is found by `searchRecords` in the same fixture, with the same `id`. |
| `CLI-25: the page and the command have the same words for a gap` | `src/window/search/search-results.test.tsx` | For each of the seven causes, the page has the text of `gapText`. |

**Acceptance**

```sh
bun test src/supervisor/search/same-readers.test.ts src/window/search/search-results.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The texts of the gaps exist one time in `src/`.

### M4-S13-T12 Let mindhead diff read one file after the other

- Size: medium
- Depends on: M4-S13-T11
- Implements: none
- Secondary: CLI-25, REV-51
- Read: docs/specs/interfaces/command-line.md, the line of CLI-25
- Files: change `src/cli/commands/read.ts`; change `src/supervisor/supervisor.ts`; create `src/cli/commands/diff.test.ts`
- Gives: none
- Uses:
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `listChanges` in `src/supervisor/review/changes.ts`: `listChanges(repo: string, base: string, options?: { timeoutMs?: number }): Promise<Outcome<ChangeList, "git_failed">>` (M4-S7-T01)
  - `readFileDiff` in `src/supervisor/review/file-diff.ts`: `readFileDiff(repo: string, base: string, path: string): Promise<Outcome<{ text: string; size: number; cut: boolean }, "git_failed" | "not_changed">>` (M4-S7-T02)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** The command `mindhead diff` prints the full diff from the list and one request for each file, and the list has no text.

**Steps**
1. In `src/cli/commands/read.ts`, call `repo.diff` without `path`. Print one line `<status> <path>` for each file, and the line `<total - 5000> more changed files are not in this list.` if `cut` is `true`.
2. Then call `repo.diff` with `path` for each file, one after the other, and print its `text` with the visible signs for control characters, as the thin command does since M3-S10-T14b. For `cut: true`, print `This diff is cut at 4 MiB. Its full size is <size> bytes.` after it.
3. A request that fails ends the command with the exit code 1 and the error of this file. The text that is already printed stays.
4. In the handler `repo.diff` of `startSupervisor`, remove the field `text` from the answer to a request without `path`. Remove its call to the thin diff helper for this case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-25 REV-51: diff asks for the list and then for each file` | `src/cli/commands/diff.test.ts` | The `RecordingTarget` answers a list of two files and their texts. `calls` has three `repo.diff`: without `path`, and with the two paths. The output contains the two texts. |
| `CLI-25: a failed file ends the command with its error` | same | The second file answers with `git-failed`: the exit code is 1, and the output has the first text and the error with the path of the second file. |

**Acceptance**

```sh
bun test src/cli/commands/diff.test.ts
bun test tests/e2e/cli-read.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `supervisor.ts` does not import the file "repository-diff.ts" any more.
- [ ] An empty list prints `No changes.` and exits with 0.

**Common mistakes.** Do not print "No changes." after a failure.

### M4-S13-T13 Refuse an old position of the queue

- Size: small
- Depends on: none
- Implements: none
- Secondary: CLI-23, TST-58
- Read: docs/specs/interfaces/command-line.md, the line of CLI-23; docs/specs/quality/testing.md, the line of TST-58
- Files: change `.github/workflows/e2e.yml`; create `tests/browser/queue-position.test.ts`; change `scripts/workflows.test.ts`
- Gives: none
- Uses:
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)

**Goal.** A change in the window makes an old position of the command line fail, and the automatic run has the browser tests.

**Steps**
1. In the browser test, a controller of `startController` with `serveController` has a workspace with a paused queue and three entries. `mindhead queue <workspace>`, through `runCli` with the same home, prints the positions 1 to 3.
2. The window deletes the first entry with its button. Then run `mindhead queue now <workspace> 3`: the position is from the old list. The command reads the list again before it acts, thus it has no option for a revision.
3. In `.github/workflows/e2e.yml`, add a step after the end-to-end suite that installs Chromium as the browser tests of M4-S2 need it, and runs `bun run test:browser` with `MINDHEAD_E2E_REQUIRE_BROWSER: "1"`. The step has a limit of 30 minutes.
4. The test of the workflows reads the file as text and as YAML, as its present tests do.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-23: an entry that the window deleted makes the position old` | `tests/browser/queue-position.test.ts` | The command exits with 1, and standard error has `The queue has no position 3.` The queue still has the two entries, and nothing was sent. |
| `TST-58: the automatic run has the browser suite` | `scripts/workflows.test.ts` | `e2e.yml` has a step with `bun run test:browser`, and this step has the variable `MINDHEAD_E2E_REQUIRE_BROWSER` with the value `1`. |

**Acceptance**

```sh
bun test scripts/workflows.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/queue-position.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No step of the workflow has `continue-on-error`.

### M4-S13-T14 Demonstrate the carried parts

- Size: small
- Depends on: M4-S13-T01, M4-S13-T02b, M4-S13-T03b, M4-S13-T03c, M4-S13-T04, M4-S13-T05, M4-S13-T06, M4-S13-T07, M4-S13-T08b, M4-S13-T09b, M4-S13-T10b, M4-S13-T11b, M4-S13-T12, M4-S13-T13
- Implements: none
- Secondary: GIT-33, CLI-25, STO-4
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `scripts/dev/demo-m4-s13.ts`; create `tests/e2e/demo-m4-s13.test.ts`
- Gives: none
- Uses:
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `openWindow` in `src/testing/window-session.ts`: `openWindow(options: { home: string; link: string }): Promise<{ page: Page; sockets: { url: string; protocols: string[] }[]; close(): Promise<void> }>` (M4-S13-T05)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** One script shows the carried parts with a real server, a real browser and the command line.

**Steps**
1. Create `scripts/dev/demo-m4-s13.ts`. It makes a temporary `MINDHEAD_HOME`, starts `mindhead serve`, adds a project from a local repository, and starts two workspaces of the scripted harness. It reads the window with `openWindow`.
2. STEP 1 makes the directory of the store read-only, causes a change without a client, and prints the problem from the window. Then it makes the directory writable again, and prints that the problem is gone.
3. STEP 2 pauses a main container, and prints the row and the details of `mindhead ls` and the same words from the window. STEP 3 undoes one hunk and prints the number of the undo point.
4. STEP 4 publishes the first agent in the window and prints the two results. STEP 5 opens a publication request and prints its commits, files, branch and title.
5. STEP 6 removes the first agent, and prints the output of `mindhead search` with its hit. STEP 7 runs `sh scripts/demo/m4.sh --check --no-tests`.
6. The script prints `STEP <n> OK: <text>` for each step and `M4-S13 DEMO PASSED` as the last line. It exits with 1 at the first step that fails, and removes all its workspaces and the directory also then.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-4 GIT-33 CLI-25: the demonstration of the sprint passes` | `tests/e2e/demo-m4-s13.test.ts` | `bun scripts/dev/demo-m4-s13.ts` exits with 0, has the lines `STEP 1 OK` to `STEP 7 OK`, and its last line is `M4-S13 DEMO PASSED`. |

**Acceptance**

```sh
bun test tests/e2e/demo-m4-s13.test.ts
bun scripts/dev/demo-m4-s13.ts
bun run check
```

Expected: `1 pass`, `0 fail`; the script prints `STEP 1 OK` to `STEP 7 OK` and `M4-S13 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration leaves no container, process or directory.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M4-S13
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s13.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M4-S13 DEMO PASSED`.
