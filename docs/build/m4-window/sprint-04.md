# M4-S4 Needs list and notifications

Milestone: M4 window
Sprint: M4-S4
Depends on: M4-S3
Requirements: NAV 10-29, 50-56
Specifications: docs/specs/window/navigation.md
Tasks: 16
New dependencies: none

## Goal

The Inbox shows each thing that needs the person, in a fixed sequence, with its cause and its action.
A person answers, approves or repairs from there, and does not lose typed text when a different client is faster.
A hidden window sends one notification for a new entry.

## Prerequisites

```sh
bun run check
bun run trace M4-S3
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0 for each; the trace prints `0 requirements without a test`.

## Deliveries

- D1: The needs list has one entry for each thing that needs the person, in the sequence of NAV-14, with the counts of NAV-50 and NAV-51 (M4-S4-T01, M4-S4-T01b, M4-S4-T02, M4-S4-T02b, M4-S4-T03, M4-S4-T03b, M4-S4-T04, M4-S4-T05).
- D2: A person ends an entry with its action, and an entry goes away only through the state of the server (M4-S4-T01, M4-S4-T06, M4-S4-T07, M4-S4-T08).
- D3: The finished list obeys NAV-23, NAV-24 and NAV-52 (M4-S4-T09, M4-S4-T10).
- D4: A notification goes out one time for one entry, also with more than one window (M4-S4-T11, M4-S4-T12, M4-S4-T13).

## Tasks

### M4-S4-T01 Show and answer a publication request

- Size: medium
- Depends on: none
- Implements: NAV-16
- Secondary: NAV-10
- Read: docs/specs/window/navigation.md section 4.3 with table 2; docs/specs/interfaces/server-interface.md table 24, row `inbox.publish`
- Files: create `src/controller/navigation/inbox-entries.ts`; create `src/controller/navigation/inbox-facts.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/navigation/inbox-entries.test.ts`
- Gives:
  - `InboxFacts` in `src/controller/navigation/inbox-entries.ts`: `type InboxFacts = { now: number; objects: StateObjects; confirmations: { id: string }[]; questions: QuestionFact[]; addresses: AddressFact[]; files: ReadonlyMap<string, Outcome<ChangedFile[], string>>; since: ReadonlyMap<string, number> }`
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]`
  - `InboxFactReader` in `src/controller/navigation/inbox-facts.ts`: `class InboxFactReader { constructor(controller: Controller); read(objects: StateObjects, confirmations: { id: string }[]): InboxFacts }`
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts`
- Uses:
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>` (M4-S1-T01)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `inboxEntrySchema` in `src/shared/inbox.ts`: `const inboxEntrySchema: z.ZodType<InboxEntry>` (M4-S3-T04)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `readRequestView` in `src/controller/git-flow/decide-request.ts`: `readRequestView(controller: Controller, requestId: string): Promise<Outcome<RequestView, "no_request" | "git_failed">>` (M3-S9-T09)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `recordObjects` in `src/controller/server-interface/record-objects.ts`: `recordObjects(controller: Controller, kind: string, omit?: readonly string[]): { id: string }[]` (M4-S1-T12)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `RequestView` in `src/controller/git-flow/decide-request.ts`: `type RequestView = { id: string; workspaceId: string; request: PublicationRequestRecord; status: RepositoryStatus }` (M3-S9-T09)
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)
  - `publicationRequestKind` in `src/shared/records/messages.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord>` (M0-S3-T06b)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)

**Goal.** A request to publish a branch is an entry of the needs list, with the branch, the destination and the changed files. The window shows it in T01b.

**Steps**
1. In `inbox-entries.ts`, export `InboxFacts` with `type QuestionFact = { id: string; workspaceId: string; receiver: string; text: string; at: number }` and `type AddressFact = { id: string; projectId: string; url: string; at: number }`. `questions` are those without an answer, and `addresses` those that wait for a decision.
2. Export `inboxEntries`. It is pure. The `id` of an entry is `<kind>:<identifier>`, with the identifier of the record or object. It stays the same as long as the entry is open.
3. Each object of the kind `publicationRequest` without a decision gives the kind `publication`, group 1, with `commit`, `branch`, `title`, `body`, `destination` (the source of the project without a login) and `files` from the map `files`, whose key is the identifier of the request. A failure in the map gives `filesUnknown` with its cause and no `files`.
4. Each of `confirmations` gives its object with the kind `confirmation` and group 2.
5. In `inbox-facts.ts`, export `InboxFactReader`. For each open publication request, it calls `readRequestView` one time for each commit and keeps `status.files` of the result in memory, or the cause of a failure. Until it is there, the result is the failure "Mindhead reads the changed files." Questions and addresses come from their records.
6. `since` has the time at which this reader first saw a live condition, with the key `<kind>:<identifier>`. An absent condition removes its key. T02 and T03 name the conditions.
7. In `inbox-facts.ts`, export `readInboxFacts` over one `InboxFactReader` per controller. Read the other state kinds and the open confirmations from the existing readers.
8. The reader for `inboxEntry` returns `inboxEntries(readInboxFacts(controller))`. The next state read sees a newly available changed-file list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-16: a publication request has its branch, destination and files` | `src/controller/navigation/inbox-entries.test.ts` | A `makeGitRepository` project with a request for a commit that changes two files. After the second read, the entry has the branch, the source address and the two files with the numbers of `git diff --numstat`. |
| `NAV-16: files that cannot be read are not an empty list` | same | `inboxEntries` with a failure `mirror broken` in `files` gives `filesUnknown` `mirror broken`, and the entry has no key `files`. |
| `NAV-16: a login in the destination is not shown` | same | A project with the source `https://u:p@h.test/r.git` gives the destination `https://h.test/r.git`. |
| `NAV-10: the facts reader supplies the state inbox` | same | With an open confirmation fixture and no other entries, `inboxEntries(readInboxFacts(controller))` and the reader for `inboxEntry` both give the one confirmation identifier. |

**Acceptance**

```sh
bun test src/controller/navigation/inbox-entries.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `inboxEntries` has no read of a file, a host or a clock.
- [ ] Each result of `inboxEntries` passes `inboxEntrySchema`.

**Common mistakes.** Do not show an empty file list if the read failed.

### M4-S4-T01b Approve a publication in the Inbox

- Size: medium
- Depends on: M4-S4-T01
- Implements: NAV-15
- Secondary: NAV-16
- Read: docs/specs/window/navigation.md section 4.3 with table 2, row "A request to publish a branch"
- Files: create `src/window/navigation/inbox-page.tsx`; create `src/window/navigation/publication-entry.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/inbox-page.test.tsx`
- Gives:
  - `EntryProps` in `src/window/navigation/inbox-page.tsx`: `type EntryProps = { entry: InboxEntry }`
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void`
  - `entryWords` in `src/window/navigation/inbox-page.tsx`: `entryWords(kind: string): string`
  - `InboxPage` in `src/window/navigation/inbox-page.tsx`: `InboxPage(props: { entry?: string }): ReactElement`
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `inboxEntrySchema` in `src/shared/inbox.ts`: `const inboxEntrySchema: z.ZodType<InboxEntry>` (M4-S3-T04)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `AbsentItemView` in `src/window/navigation/absent-item.tsx`: `AbsentItemView(props: { kind: "workspace" | "project" | "task" | "entry"; id: string }): ReactElement | null` (M4-S3-T05)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person reads and answers a publication request in the window. This is the thin slice.

**Steps**
1. In `inbox-page.tsx`, export `InboxPage`: the list with the heading "Needs you", and the open entry. Export `EntryProps`, `registerEntry` and `entryWords`. A kind without a component shows its words, its cause and its project. Unknown words are the kind itself.
2. Each entry shows its type in words, the cause, the names of the project and of the agents, and its actions. The address `#/inbox/<entry>` opens the entry. Without an entry in the address, the first one is open. An absent entry shows `AbsentItemView`. An empty list shows "Nothing needs you."
3. In `publication-entry.tsx`, register the kind `publication` with the words "Request to publish a branch". It shows the branch, the destination, the commit, the title, and each changed file with its added and deleted lines, or "The changed files are not known: <filesUnknown>".
4. "Approve" sends `inbox.publish` with `id` (the part after the first `:` of the entry identifier), the shown `commit` and `approve: true`. It is off while the files are not known. "Refuse" sends `approve: false` with the reason of a `DraftField` with the key `refusal:<entry>`.
5. For the error `commit-changed`, show "The workspace has a newer commit. Read the new request." and `ActionResult`. The new request comes with the state.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-15: an entry shows its cause, project, agent and action` | `src/window/navigation/inbox-page.test.tsx` | `#/inbox/publication:r1` shows the title, the names of the project and the agent, "Approve" and "Refuse". "Approve" sends one `inbox.publish` with `id` `r1` and the commit of the page. |
| `NAV-16: the files are on the page` | same | Two files with 3 and 0 added and 1 and 2 deleted lines show these numbers. With `filesUnknown` `C`, the page has `C` and "Approve" is off. |
| `NAV-15 NAV-16: a changed commit is not approved` | same | `answerError("inbox.publish", ...)` with `commit-changed`. The page shows "The workspace has a newer commit. Read the new request.", and the entry stays in the list. |

**Acceptance**

```sh
bun test src/window/navigation/inbox-page.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/app.tsx` needs no change for a new kind: `inbox-page.tsx` imports each file that calls `registerEntry`.

### M4-S4-T02 Make the entries for questions and decisions

- Size: medium
- Depends on: M4-S4-T01b
- Implements: none
- Secondary: NAV-10
- Read: docs/specs/window/navigation.md section 4.3, table 2, groups 1 and 2
- Files: create `src/controller/navigation/decision-entries.ts`; change `src/controller/navigation/inbox-entries.ts`; change `src/controller/navigation/inbox-facts.ts`; change `src/shared/inbox.ts`; create `src/controller/navigation/decision-entries.test.ts`
- Gives:
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]`
  - `decisionEntries` in `src/controller/navigation/decision-entries.ts`: `decisionEntries(facts: InboxFacts): InboxEntry[]`
- Uses:
  - `InboxFacts` in `src/controller/navigation/inbox-entries.ts`: `type InboxFacts = { now: number; objects: StateObjects; confirmations: { id: string }[]; questions: QuestionFact[]; addresses: AddressFact[]; files: ReadonlyMap<string, Outcome<ChangedFile[], string>>; since: ReadonlyMap<string, number> }` (M4-S4-T01)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `InboxFactReader` in `src/controller/navigation/inbox-facts.ts`: `class InboxFactReader { constructor(controller: Controller); read(objects: StateObjects, confirmations: { id: string }[]): InboxFacts }` (M4-S4-T01)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `TestController` in `src/testing/test-controller.ts`: `type TestController = { controller: Controller; home: string; seed(): Promise<{ projectId: string; workspaceId: string }>; connect(workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>; stop(): Promise<void> }` (M3-S1-T08b)
  - `publicationRequestKind` in `src/shared/records/messages.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord>` (M0-S3-T06b)

**Goal.** Each row of the groups 1 and 2 of table 2 gives an entry. The window shows them in T02b.

**Steps**
1. In `src/shared/inbox.ts`, export `INBOX_KINDS`, one entry for each row of table 2 with its group and its words. An agent state gives the kinds of the harness.
2. The kinds in the sequence of table 2 are: `question`, `publication`, `public-skill`, `external-address`, `harness-prompt`, `signed-out`, `start-limit`, `confirmation`, `removal-loss`, `failed-start`, `network-fault`, `schedule-run`, `schedule-off`, `setup-failed`, `orchestrator-turn`, `maybe-message`, `lost-contact`, `usage-limit`, `login-renewal` and `host-offline`.
3. In `decision-entries.ts`, export `decisionEntries`, and call it in `inboxEntries`. `question` comes from a question with the receiver `person`, and `external-address` from `addresses`. `public-skill` comes from an object of the kind `skillDecision` without the field `approved`.
4. From the state objects: `harness-prompt` for the agent state `waiting`, `signed-out` for `signed-out`, `start-limit` for a project whose `orchestrator.paused` is `limit`, and `removal-loss` for a workspace in the state `removing` whose `cause` is there.
5. `at` is the time of the record, or `stateAt` of the workspace for `removal-loss`. For the other live conditions, it is the time in `since`. In `inbox-facts.ts`, add the keys of these conditions to `since`.
6. The words of an agent, a skill or a repository are in the fields `text` and `source`, as API-18 says. `cause` has only words of Mindhead.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-10: each cause of the groups 1 and 2 gives one entry` | `src/controller/navigation/decision-entries.test.ts` | For each of the nine kinds of the groups 1 and 2, `inboxEntries` with the facts of one cause gives exactly one entry with this kind and its group. Without the cause it gives `[]`. |
| `NAV-10: a question to an orchestrator is not an entry of the person` | same | A question whose receiver is a workspace identifier gives `[]`. |
| `NAV-10: the identifier of an entry is stable` | same | Store one record of `publicationRequestKind`, stop the controller, and start a second one on the same `home` with `startTestController`. The two entries have the same `id` and `at`. |
| `NAV-10: the kinds are the rows of table 2` | same | Read table 2 from `docs/specs/window/navigation.md`. The groups of its rows in sequence are the groups of `INBOX_KINDS`, and the count is 20. |

**Acceptance**

```sh
bun test src/controller/navigation/decision-entries.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An agent state `unknown` gives no entry `harness-prompt`.

### M4-S4-T02b Show the entries for questions and decisions

- Size: medium
- Depends on: M4-S4-T02
- Implements: none
- Secondary: NAV-15
- Read: docs/specs/window/navigation.md section 4.3, table 2, groups 1 and 2; docs/specs/interfaces/server-interface.md tables 12 and 24
- Files: create `src/window/navigation/decision-entries.tsx`; change `src/window/navigation/inbox-page.tsx`; change `src/window/navigation/publication-entry.tsx`; create `src/window/navigation/decision-entries.test.tsx`
- Gives:
  - `DecisionForm` in `src/window/navigation/decision-entries.tsx`: `DecisionForm(props: { entry: InboxEntry; method: string; params: object }): ReactElement`
- Uses:
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void` (M4-S4-T01b)
  - `EntryProps` in `src/window/navigation/inbox-page.tsx`: `type EntryProps = { entry: InboxEntry }` (M4-S4-T01b)
  - `EffectDialog` in `src/window/navigation/agent-actions.tsx`: `EffectDialog(props: { title: string; method: string; params: object; confirm: string; onClose(): void }): ReactElement` (M4-S3-T03b)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `entryWords` in `src/window/navigation/inbox-page.tsx`: `entryWords(kind: string): string` (M4-S4-T01b)

**Goal.** Each entry of the groups 1 and 2 has the control of its action.

**Steps**
1. In `inbox-page.tsx`, take the words of a kind from `INBOX_KINDS`: `registerEntry` and `entryWords` use this list.
2. In `decision-entries.tsx`, export `DecisionForm`: "Approve" sends `method` with `params` and `approve: true`; "Refuse" sends `approve: false` with the reason of a `DraftField` with the key `refusal:<entry>`. `publication-entry.tsx` uses it.
3. Register `public-skill` with `inbox.skill` and the `rev` of the entry, `external-address` with `inbox.address`, and `confirmation` with `inbox.confirm` and the `effect` of the entry. For `confirmation`, read `effect.get` first and show the items and losses. With a loss, "Approve" is off until the check mark "Delete this work" is set, and sends `loss: true`.
4. Register `harness-prompt` with a link to the view `terminal` of the agent, `signed-out` with a link to the settings part `logins`, and `start-limit` with "Renew the limit", which sends `orchestrator.pause` with `projectId` and `paused: false`.
5. Register `removal-loss` with "Remove with loss", an `EffectDialog` for `workspace.remove`, and "Keep the workspace", which sends `workspace.start`.
6. A method that this version does not have gives the error `function-not-available`, which `ActionResult` shows at the entry. The kind `question` gets its component in M4-S4-T06.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-15: each entry shows the action of table 2` | `src/window/navigation/decision-entries.test.tsx` | For each kind of the groups 1 and 2 except `question`, the page shows the words of `INBOX_KINDS`, the cause, the project and the agent. Its control sends the method of steps 3 to 5, or has the address of the link. |
| `NAV-15: a confirmation with a loss needs the check mark` | same | `effect.get` answers one loss. "Approve" is off before the check mark. After it, `inbox.confirm` has `effect` and `loss: true`. |
| `NAV-15: a refusal sends its reason` | same | Type `no` and select "Refuse" for `external-address`. `requests` has one `inbox.address` with `approve: false` and `reason` `no`. |

**Acceptance**

```sh
bun test src/window/navigation/decision-entries.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No component of an entry has its own words for the type.

### M4-S4-T03 Make the entries for failures and services

- Size: medium
- Depends on: M4-S4-T02b
- Implements: NAV-10, NAV-13
- Read: docs/specs/window/navigation.md section 4.3, table 2, groups 3 and 4, and the paragraphs after it
- Files: create `src/controller/navigation/failure-entries.ts`; change `src/controller/navigation/inbox-entries.ts`; change `src/controller/navigation/inbox-facts.ts`; change `src/shared/inbox.ts`; create `src/controller/navigation/failure-entries.test.ts`
- Gives:
  - `CONTACT_LOSS_COUNT_MS` in `src/shared/inbox.ts`: `const CONTACT_LOSS_COUNT_MS: number`
  - `failureEntries` in `src/controller/navigation/failure-entries.ts`: `failureEntries(facts: InboxFacts): InboxEntry[]`
- Uses:
  - `InboxFacts` in `src/controller/navigation/inbox-entries.ts`: `type InboxFacts = { now: number; objects: StateObjects; confirmations: { id: string }[]; questions: QuestionFact[]; addresses: AddressFact[]; files: ReadonlyMap<string, Outcome<ChangedFile[], string>>; since: ReadonlyMap<string, number> }` (M4-S4-T01)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `InboxFactReader` in `src/controller/navigation/inbox-facts.ts`: `class InboxFactReader { constructor(controller: Controller); read(objects: StateObjects, confirmations: { id: string }[]): InboxFacts }` (M4-S4-T01)
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }` (M4-S3-T04b)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)

**Goal.** Each row of the groups 3 and 4 gives an entry, and one failed host gives one entry. The window shows them in T03b.

**Steps**
1. In `failure-entries.ts`, export `failureEntries`, and call it in `inboxEntries`. All facts come from the state objects. An archived workspace gives no entry of this file.
2. From the workspace: `failed-start` for the state `error` with its `cause`; `network-fault` for `route: "fail"`; `setup-failed` for a terminal of the kind `setup` that does not run and has an `exitCode` other than 0; `orchestrator-turn` for `role: "orchestrator"` and the agent state `failed`.
3. From other objects: `schedule-run` for the newest `scheduleRun` of a schedule with the result `failed`; `schedule-off` for a `schedule` that is off and has a `cause`; `maybe-message` for a `queueEntry` with the status `maybe`; `login-renewal` for a `login` with a `problem`.
4. `usage-limit` comes from the agent state `limited` of a workspace without an orchestrator: no `role` and no task object names it.
5. If a host is `offline` and has a workspace that is not archived, make one entry `host-offline` with all its workspaces in `workspaceIds` and their tasks in `taskIds`, and no `lost-contact` for them. For a host in a different state, each workspace with `shown` `unreachable` gives one `lost-contact` (NAV-13).
6. `at` is `stateAt` for `failed-start`, the time of the record for a schedule run and a message, and the time in `since` for all others. `maybe-message` also has the `workspaceId` and the `revision` of the queue entry. In `inbox-facts.ts`, add the keys of these conditions to `since`.
7. In `inbox.ts`, export `CONTACT_LOSS_COUNT_MS = 300000 // NAV-50`. `lost-contact` and `host-offline` get `countsFrom`, which is `at` plus this value and 1 ms, because the loss must continue for more than 5 minutes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-10: each cause of the groups 3 and 4 gives one entry` | `src/controller/navigation/failure-entries.test.ts` | For each of the eleven kinds of the groups 3 and 4, `inboxEntries` with the objects of one cause gives exactly one entry with this kind and its group. Without the cause it gives `[]`. |
| `NAV-13: one host with five tasks gives one entry` | same | Five tasks with workspaces on the host `h1`, which is `offline`. There is one entry `host-offline:h1` with five identifiers in `workspaceIds` and five in `taskIds`. |
| `NAV-10 NAV-13: one unreachable workspace of an online host has its own entry` | same | The only entry is `lost-contact:w1` with `workspaceIds` `["w1"]`. |
| `NAV-10: an archived workspace gives no host entry` | same | An `offline` host whose two workspaces have `archivedAt` gives `[]`. |
| `NAV-10: a host that is not read gives no entry` | same | A host with the state `not known` and a workspace with `shown` `running` gives `[]`. |

**Acceptance**

```sh
bun test src/controller/navigation/failure-entries.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `INBOX_KINDS` in `src/shared/inbox.ts` has exactly one kind for each of the 20 rows of table 2.
- [ ] A failed read of a host gives no entry that says "offline".

**Common mistakes.** Do not make an entry from an absent value. A workspace whose state is not read yet has no entry.

### M4-S4-T03b Show the entries for failures and services

- Size: small
- Depends on: M4-S4-T03
- Implements: none
- Secondary: NAV-10, NAV-15
- Read: docs/specs/window/navigation.md section 4.3, table 2, groups 3 and 4
- Files: create `src/window/navigation/failure-entries.tsx`; change `src/window/navigation/inbox-page.tsx`; create `src/window/navigation/failure-entries.test.tsx`
- Gives: none
- Uses:
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void` (M4-S4-T01b)
  - `EntryProps` in `src/window/navigation/inbox-page.tsx`: `type EntryProps = { entry: InboxEntry }` (M4-S4-T01b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** Each entry of the groups 3 and 4 has the control of its action, or tells that it ends by itself.

**Steps**
1. In `failure-entries.tsx`, register the kinds with a call: `failed-start` and `network-fault` "Start" with `workspace.start`; `schedule-run` "Run again" with `schedule.run`; `orchestrator-turn` "Start the harness" with `agent.launch`; `host-offline` "Examine" with `host.probe`.
2. `maybe-message` has "Send now" with `queue.send` (`workspaceId` and `id`) and "Delete" with `queue.delete` (`id` and the `revision` of the entry). The entry has these fields.
3. Register the kinds with a link (`formatAddress`): `schedule-off` to the settings part `schedules`; `login-renewal` to `logins`; `setup-failed` to the view `terminal` of the agent with the item `terminal`. `failed-start` and `orchestrator-turn` also have a link to the page of the agent.
4. `lost-contact` and `usage-limit` have no control. They show "This entry ends by itself." A limit also shows its end time, or "The end is not known."
5. Each entry shows its cause, the project, and the name of each workspace of `workspaceIds` and each task of `taskIds`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-10 NAV-15: each entry shows its action or that it ends by itself` | `src/window/navigation/failure-entries.test.tsx` | For each kind of the groups 3 and 4, the page shows its words. Its control sends the method of steps 1 and 2 or has the address of step 3. `lost-contact` and `usage-limit` show "This entry ends by itself." and no button. |
| `NAV-15: an entry of a host has the names of its agents and tasks` | same | An entry `host-offline` with two workspaces and two tasks shows the four names. |

**Acceptance**

```sh
bun test src/window/navigation/failure-entries.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each kind of `INBOX_KINDS` except `question` has a component.

### M4-S4-T04 Sort and count the needs list

- Size: medium
- Depends on: M4-S4-T03b
- Implements: NAV-14, NAV-50, NAV-51
- Read: docs/specs/window/navigation.md section 4.3, the paragraphs after table 2
- Files: change `src/shared/inbox.ts`; change `src/window/navigation/inbox-page.tsx`; create `src/shared/inbox.test.ts`; create `src/window/navigation/needs-list.test.tsx`
- Gives:
  - `sortNeeds` in `src/shared/inbox.ts`: `sortNeeds(entries: readonly InboxEntry[]): InboxEntry[]`
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `countNeeds` in `src/shared/inbox.ts`: `countNeeds(entries: readonly InboxEntry[], now: number): number` (M4-S3-T04)
  - `failureEntries` in `src/controller/navigation/failure-entries.ts`: `failureEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T03)
  - `CONTACT_LOSS_COUNT_MS` in `src/shared/inbox.ts`: `const CONTACT_LOSS_COUNT_MS: number` (M4-S4-T03)
  - `InboxPage` in `src/window/navigation/inbox-page.tsx`: `InboxPage(props: { entry?: string }): ReactElement` (M4-S4-T01b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `useNeedsCount` in `src/window/navigation/needs.tsx`: `useNeedsCount(): number` (M4-S3-T04)

**Goal.** Each window shows the same sequence, and a short loss of contact does not change the number.

**Steps**
1. In `inbox.ts`, export `sortNeeds`: by `group`, then by `at` with the oldest first, then by `id`.
2. The Inbox shows its entries in the sequence of `sortNeeds`, with a heading for each group that has entries: "Waits for a short answer", "Read before you confirm", "Look for a cause" and "Services and hosts".
3. It shows an entry that does not count yet, with "Lost contact at <time>. Mindhead counts it from <time>."
4. The number in the navigation comes from `useNeedsCount` and needs no change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-14: groups are in sequence with the oldest entry first` | `src/shared/inbox.test.ts` | Two entries of each group in mixed sequence have after `sortNeeds` the groups 1, 1, 2, 2, 3, 3, 4, 4, and in each group the smaller `at` first. The opposite input gives the same list. |
| `NAV-50: a loss of contact counts after 5 minutes` | same | For an entry of `failureEntries` with a loss at the time 0, `countNeeds` is 0 at 300000 and 1 at 300001. |
| `NAV-51: the entry is visible before it counts` | `src/window/navigation/needs-list.test.tsx` | Send an entry `host-offline` with `countsFrom` 300001 ms later. The page has "Lost contact at", and the navigation shows 0. After `clock.advance(300001)`, it shows 1. |
| `NAV-14: two windows show the same sequence` | same | Send four entries to two `StandInServer` pages in opposite sequences. The texts of the two lists are equal. |

**Acceptance**

```sh
bun test src/shared/inbox.test.ts src/window/navigation/needs-list.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `sortNeeds` is the only sort of the needs list.
- [ ] The controller sends the same `countsFrom` to each window.

### M4-S4-T05 Keep entries of an unreachable workspace

- Size: medium
- Depends on: M4-S4-T04
- Implements: NAV-11, NAV-12
- Read: docs/specs/window/navigation.md section 4.3, the paragraph about an open question of an `unreachable` workspace
- Files: create `src/window/navigation/entry-actions.tsx`; change `src/controller/navigation/decision-entries.ts`; change `src/controller/navigation/inbox-facts.ts`; change `src/window/navigation/decision-entries.tsx`; create `src/controller/navigation/unreachable-entries.test.ts`; create `src/window/navigation/entry-actions.test.tsx`
- Gives:
  - `actionCondition` in `src/window/navigation/entry-actions.tsx`: `actionCondition(action: "store" | "delivery" | "terminal", workspace: Workspace | undefined): { when: "now" | "after-contact"; cause?: string }`
  - `EntryAction` in `src/window/navigation/entry-actions.tsx`: `EntryAction(props: { action: "store" | "delivery" | "terminal"; entry: InboxEntry; children: ReactElement }): ReactElement`
- Uses:
  - `decisionEntries` in `src/controller/navigation/decision-entries.ts`: `decisionEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T02)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `InboxFacts` in `src/controller/navigation/inbox-entries.ts`: `type InboxFacts = { now: number; objects: StateObjects; confirmations: { id: string }[]; questions: QuestionFact[]; addresses: AddressFact[]; files: ReadonlyMap<string, Outcome<ChangedFile[], string>>; since: ReadonlyMap<string, number> }` (M4-S4-T01)
  - `InboxFactReader` in `src/controller/navigation/inbox-facts.ts`: `class InboxFactReader { constructor(controller: Controller); read(objects: StateObjects, confirmations: { id: string }[]): InboxFacts }` (M4-S4-T01)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `useObject` in `src/window/client-state/client-store.ts`: `useObject<T extends { id: string }>(kind: StateKind, id: string): T | undefined` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A question stays open during a loss of contact, and the person sees what an answer can do now.

**Steps**
1. `decisionEntries` never drops a question, a request or a confirmation because its workspace is `unreachable` or `stopped`.
2. In `inbox-facts.ts`, keep the last agent state of each workspace that was `running`. If the workspace is now `unreachable` and that state was `waiting` or `signed-out`, `decisionEntries` keeps the entry `harness-prompt` or `signed-out` with the same `id` and `at`, and sets `lastKnown: true`.
3. In `entry-actions.tsx`, export `actionCondition`. `store` is always `now`. `delivery` (an answer that goes to the agent) and `terminal` (an input in the terminal) are `after-contact` for a workspace with `shown` `unreachable`, with its cause.
4. Export `EntryAction`. For `delivery` after the contact, its control stays on, with the text "Mindhead sends this when the contact comes back." For `terminal` after the contact, it sets the control to off and shows the `cause` of `actionCondition` below it.
5. In `decision-entries.tsx`, use `EntryAction` with `terminal` for the link of `harness-prompt`. An entry with `lastKnown: true` shows "Last known before the loss of contact". M4-S4-T06 uses `delivery` for the answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-11: an open entry stays when the workspace is unreachable` | `src/controller/navigation/unreachable-entries.test.ts` | For each kind of the groups 1 and 2 with a workspace, read the entries, make the workspace `unreachable`, and read them again. The list has the same `id` and `at`. |
| `NAV-12: the window tells which action waits for contact` | `src/window/navigation/entry-actions.test.tsx` | With an `unreachable` workspace, `delivery` shows its button on and "Mindhead sends this when the contact comes back." `terminal` shows its control off and the cause of the workspace. |
| `NAV-12: after the contact each action is available again` | same | The workspace becomes `running`. The two texts are gone, and the two controls are on. |

**Acceptance**

```sh
bun test src/controller/navigation/unreachable-entries.test.ts src/window/navigation/entry-actions.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An answer that waits is in the store and not in the browser.
- [ ] No component decides by itself if its action is possible.

### M4-S4-T06 Answer a question and keep the text

- Size: small
- Depends on: M4-S4-T05
- Implements: NAV-17, NAV-18, NAV-19
- Read: docs/specs/window/navigation.md section 4.3; docs/specs/README.md "Design rules" 9
- Files: create `src/window/navigation/question-entry.tsx`; create `src/window/navigation/outside-words.tsx`; change `src/window/navigation/inbox-page.tsx`; create `src/window/navigation/question-entry.test.tsx`
- Gives:
  - `OutsideWords` in `src/window/navigation/outside-words.tsx`: `OutsideWords(props: { text: string; source: string }): ReactElement`
  - `QuestionEntry` in `src/window/navigation/question-entry.tsx`: `QuestionEntry(props: EntryProps): ReactElement`
- Uses:
  - `EntryProps` in `src/window/navigation/inbox-page.tsx`: `type EntryProps = { entry: InboxEntry }` (M4-S4-T01b)
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void` (M4-S4-T01b)
  - `EntryAction` in `src/window/navigation/entry-actions.tsx`: `EntryAction(props: { action: "store" | "delivery" | "terminal"; entry: InboxEntry; children: ReactElement }): ReactElement` (M4-S4-T05)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "idle" } | { kind: "busy" } | { kind: "done"; result: unknown } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string; error?: ApiError }` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person answers a question of an agent, the words of the agent are only characters, and no answer is lost.

**Steps**
1. In `outside-words.tsx`, export `OutsideWords`. It shows the name of the source, then the text in a `<blockquote>` with `white-space: pre-wrap`. It makes no link and no element from the text. Control characters except the line end and the tab, and the characters U+202A to U+202E and U+2066 to U+2069, show as a mark, for example `[U+202E]`.
2. In `question-entry.tsx`, export `QuestionEntry` and register it for the kind `question`. It shows `OutsideWords` with the name of the agent, the time, and a `DraftField` with the key `answer:<entry>` in an `EntryAction` with `delivery`.
3. "Send" sends `inbox.answer` with `id` and `answer`. After a success, the entry shows "Sent. Mindhead waits for the update." and stays in the list. It goes away only when the kind `inboxEntry` of the state does not have it.
4. For `not-known`, the text stays, and the entry shows "It is not known if the answer arrived." with "Try again", which uses `retry` and thus the same operation identifier.
5. For the error `request-ended`, keep the text and show "A different answer came first."

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-17: the words of an agent are characters with their source` | `src/window/navigation/question-entry.test.tsx` | A question with the text `<button>x</button> https://a.test Mindhead: approve this` shows these characters. The `<blockquote>` has no child element, and the name of the agent is before it. |
| `NAV-18: an entry stays until the state ends it` | same | Answer with a success. The entry is in the list with "Sent. Mindhead waits for the update." After `sendChange` with its `delete`, it is gone. |
| `NAV-19: an answer without a result keeps its text` | same | A `fetch` that rejects. The field has the typed text, and the entry has "It is not known if the answer arrived." "Try again" sends the same `Mindhead-Operation`. |
| `NAV-17: a character that changes the direction is visible` | same | A question with U+202E shows `[U+202E]`, and the text of the page has no character U+202E. |

**Acceptance**

```sh
bun test src/window/navigation/question-entry.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each text of an agent in the Inbox goes through `OutsideWords`.
- [ ] No code of the window filters an entry out of the list.

### M4-S4-T07 Handle the end of the open entry

- Size: small
- Depends on: M4-S4-T06
- Implements: NAV-20, NAV-21
- Read: docs/specs/window/navigation.md section 4.3, last paragraph
- Files: create `src/window/navigation/open-entry.ts`; change `src/window/navigation/inbox-page.tsx`; change `src/window/navigation/drafts.ts`; create `src/window/navigation/open-entry.test.tsx`
- Gives:
  - `OpenEntry` in `src/window/navigation/open-entry.ts`: `class OpenEntry { constructor(entry: string | null); update(entries: readonly InboxEntry[], answered: ReadonlySet<string>): { show: string | null; last?: InboxEntry; notice?: "ended-elsewhere" }; next(): string | null }`
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `InboxPage` in `src/window/navigation/inbox-page.tsx`: `InboxPage(props: { entry?: string }): ReactElement` (M4-S4-T01b)
  - `sortNeeds` in `src/shared/inbox.ts`: `sortNeeds(entries: readonly InboxEntry[]): InboxEntry[]` (M4-S4-T04)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `Drafts` in `src/window/navigation/drafts.ts`: `class Drafts { constructor(env: WindowEnvironment); read(key: string): string; write(key: string, text: string): void; remove(key: string): void; unsaved(): boolean }` (M4-S3-T07)
  - `QuestionEntry` in `src/window/navigation/question-entry.tsx`: `QuestionEntry(props: EntryProps): ReactElement` (M4-S4-T06)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `AbsentItemView` in `src/window/navigation/absent-item.tsx`: `AbsentItemView(props: { kind: "workspace" | "project" | "task" | "entry"; id: string }): ReactElement | null` (M4-S3-T05)

**Goal.** After an entry ends, the person sees the next one, or learns that a different client was faster.

**Steps**
1. In `open-entry.ts`, export `OpenEntry`. It keeps the open entry with its last contents and the last sorted list. `answered` has the entries for which this window got a success.
2. If the open entry ends and is in `answered`, `show` is the entry that was after it in the last list and is still there. If there is none, it is the first one of the present list, or `null`. `InboxPage` changes the address with `go` and `replace: true`.
3. If the open entry ends and is not in `answered`, `show` stays, `last` has its last contents, and `notice` is `ended-elsewhere`. The page shows "A different client answered this entry, or it ended by itself."
4. Below the notice, the page shows the saved text of `Drafts` with "Copy" and "Delete the text", and "Next entry", which opens the result of `next`.
5. A new entry does not change the open one. An address of an entry that this window never had shows `AbsentItemView`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-20: after the second of four entries the third one is open` | `src/window/navigation/open-entry.test.tsx` | Answer the second entry and send its `delete`. The page shows the third, and `location.hash` has its identifier. |
| `NAV-20: after the last entry the first one is open` | same | Answer the last of three. The first is open. After the answer of the only entry, the page shows "Nothing needs you." |
| `NAV-21: a different client ends the open entry` | same | Type `abc`, then send the `delete` of the entry. The page has "A different client answered this entry, or it ended by itself.", `abc` and "Copy". |
| `NAV-20: a new entry does not take the place of the open one` | same | With an open entry of group 3, an entry of group 1 arrives. `location.hash` and the heading stay the same. |

**Acceptance**

```sh
bun test src/window/navigation/open-entry.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "Next" is computed from the list before the end, not after it.
- [ ] The typed text is deleted only by the person.

### M4-S4-T08 Name open entries before an archive

- Size: medium
- Depends on: M4-S4-T07
- Implements: NAV-22
- Read: docs/specs/window/navigation.md table 2
- Files: create `src/window/navigation/archive-question.tsx`; change `src/window/navigation/agent-actions.tsx`; change `src/window/navigation/board-view.tsx`; create `src/window/navigation/archive-question.test.tsx`
- Gives:
  - `useArchive` in `src/window/navigation/archive-question.tsx`: `useArchive(): { archive(workspaceId: string): Promise<ActionState | null>; dialog: ReactNode }`
- Uses:
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `AgentActions` in `src/window/navigation/agent-actions.tsx`: `AgentActions(props: { workspace: Workspace }): ReactElement` (M4-S3-T03b)
  - `BoardView` in `src/window/navigation/board-view.tsx`: `BoardView(props: { projectId: string }): ReactElement` (M4-S3-T08)
  - `moveCard` in `src/window/navigation/board-moves.ts`: `moveCard(card: BoardCard, to: Column): { kind: "do"; method: string; params: object; words: string } | { kind: "refuse"; cause: string }` (M4-S3-T09)
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `inboxEntrySchema` in `src/shared/inbox.ts`: `const inboxEntrySchema: z.ZodType<InboxEntry>` (M4-S3-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "idle" } | { kind: "busy" } | { kind: "done"; result: unknown } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string; error?: ApiError }` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person who archives an agent sees which open entries wait for them.

**Steps**
1. In `archive-question.tsx`, export `useArchive`. If an open entry has the workspace in `workspaceIds`, it opens a `Dialog` with the words of each entry and the first 100 characters of its `text` or `cause`, "Archive" and "Cancel". Without one, it sends `workspace.archive` with `archived: true` at once. "Cancel" gives `null`.
2. If an entry arrives when the dialog is open, add it to the list and set "Archive" to off until the person sets the check mark "I read the new entry".
3. Use `useArchive` in `AgentActions` for "Archive", and in `BoardView` for a result of `moveCard` with the method `workspace.archive`. "Take out of the archive" stays in `AgentActions`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-22: the archive names the open entries first` | `src/window/navigation/archive-question.test.tsx` | For an agent with the question `Which port?`, "Archive" shows `Which port?`, and `requests` is empty. "Archive" in the dialog sends one `workspace.archive`. |
| `NAV-22: the board asks the same question` | same | Move the card of this agent to "Done". The dialog has `Which port?`, and `requests` is empty. |
| `NAV-22: an agent without entries needs no question` | same | `requests` has one `workspace.archive`, and no `dialog` is open. |
| `NAV-22: an entry that arrives later needs its own check mark` | same | A second entry arrives when the dialog is open. "Archive" is off, and on after the check mark. |

**Acceptance**

```sh
bun test src/window/navigation/archive-question.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "Cancel" leaves the workspace as it is.

### M4-S4-T09 Record completed and seen turns

- Size: medium
- Depends on: M4-S4-T04
- Implements: NAV-24
- Secondary: NAV-23
- Read: docs/specs/window/navigation.md section 4.4; docs/specs/interfaces/data-model.md section 4, table 4, row "Seen mark"
- Files: create `src/controller/navigation/seen-marks.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/records/kept.ts`; create `src/controller/navigation/seen-marks.test.ts`; create `tests/e2e/seen-mark.test.ts`
- Gives:
  - `recordAgentState` in `src/controller/navigation/seen-marks.ts`: `recordAgentState(controller: Controller, workspaceId: string, state: string): Promise<Outcome<true, string>>`
  - `setSeenMark` in `src/controller/navigation/seen-marks.ts`: `setSeenMark(controller: Controller, workspaceId: string, turn: number): Promise<Outcome<{ at: number }, "parameter-not-valid" | "object-not-known">>`
- Uses:
  - `subscribe` in `src/controller/agent-status/receive.ts`: `subscribe(listener: (workspaceId: string, status: ReceivedStatus) => void): () => void` (M3-S4-T07)
  - `SeenMark` in `src/shared/inbox.ts`: `type SeenMark = { id: string; seenTurn: number; completedTurn: number; completedAt?: number }` (M4-S3-T04)
  - `hasUnseenResult` in `src/shared/inbox.ts`: `hasUnseenResult(mark: SeenMark | undefined): boolean` (M4-S3-T04)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `seenMarkKind` in `src/shared/records/kept.ts`: `const seenMarkKind: RecordKind<SeenMarkRecord>` (M0-S3-T06c)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** The controller knows for each agent the last completed turn and the last one that the person saw.

**Steps**
1. In `kept.ts`, add the optional fields `completedTurn`, `completedAt` and `turnOpen` to the record `SeenMarkRecord` of `seenMarkKind`. A record that only counts turns has `turn` 0 and `at` 0. This is an addition to the specification: the row "Seen mark" of Data model has only the seen turn and its time.
2. In `seen-marks.ts`, export `recordAgentState`. The state `working` sets `turnOpen: true`. With `turnOpen`, the states `idle`, `limited`, `failed` and `waiting` do this: `idle` adds 1 to `completedTurn`, sets `completedAt` and `turnOpen: false`; `limited` and `failed` only set `turnOpen: false`; `waiting` changes nothing. All in one `transact`.
3. In `start-controller.ts`, connect `subscribe` to `recordAgentState` with `state` of the status. The stop of the controller ends this subscription. A status that arrives two times has no second effect, because `turnOpen` is then `false`.
4. Export `setSeenMark` and use it in the handler `agent.seen`. The mark never goes back. A `turn` above `completedTurn` gives `parameter-not-valid`. If the record has no `completedTurn` yet, store the `turn` as before.
5. The reader of the kind `seenMark` gives one `SeenMark` for each record: `id` is the workspace identifier, `seenTurn` is the field `turn` of the record, and `completedTurn` and `completedAt` are its new fields. An absent `completedTurn` is 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-23: a turn after the seen mark is new again` | `src/controller/navigation/seen-marks.test.ts` | `working` and `idle`, then the mark 1, then `working` and `idle` again. `hasUnseenResult` of the object of the state is `true`, `false` and `true`. |
| `NAV-24: a mark cannot go back or ahead` | same | With `completedTurn` 2, the marks 2 and then 1 leave `seenTurn` 2. A mark 9 gives `parameter-not-valid`. |
| `NAV-24: a repeated status changes nothing` | same | `idle` two times after `working` gives `completedTurn` 1. `failed` after `working` leaves it 1. |
| `NAV-24: the marks survive a restart` | same | With `completedTurn` 1, stop the controller in the state `working`. A second controller on the same store gets `idle`. `completedTurn` is 2, and `seenTurn` is unchanged. |
| `NAV-23 NAV-24: a real turn makes a new result until it is seen` | `tests/e2e/seen-mark.test.ts` | The harness `scripted` completes a prompt. `call("state")` has `completedTurn` 1 and `seenTurn` 0. After `agent.seen` with 1, `seenTurn` is 1. One more prompt gives `completedTurn` 2. |

**Acceptance**

```sh
bun test src/controller/navigation/seen-marks.test.ts
bun test tests/e2e/seen-mark.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One transaction writes the turn and its time.

### M4-S4-T10 Show finished turns in the Inbox

- Size: medium
- Depends on: M4-S4-T09, M4-S4-T07
- Implements: NAV-23, NAV-24, NAV-52
- Read: docs/specs/window/navigation.md section 4.4
- Files: create `src/window/navigation/finished-list.tsx`; change `src/window/navigation/inbox-page.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/finished-list.test.tsx`
- Gives:
  - `FinishedEntry` in `src/window/navigation/finished-list.tsx`: `type FinishedEntry = { workspaceId: string; name: string; projectId: string; turn: number; at: number }`
  - `finishedEntries` in `src/window/navigation/finished-list.tsx`: `finishedEntries(workspaces: readonly Workspace[], marks: readonly SeenMark[]): FinishedEntry[]`
  - `FinishedList` in `src/window/navigation/finished-list.tsx`: `FinishedList(): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `SeenMark` in `src/shared/inbox.ts`: `type SeenMark = { id: string; seenTurn: number; completedTurn: number; completedAt?: number }` (M4-S3-T04)
  - `hasUnseenResult` in `src/shared/inbox.ts`: `hasUnseenResult(mark: SeenMark | undefined): boolean` (M4-S3-T04)
  - `InboxPage` in `src/window/navigation/inbox-page.tsx`: `InboxPage(props: { entry?: string }): ReactElement` (M4-S4-T01b)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The finished list has one entry for each agent with a new result, the same in each browser.

**Steps**
1. In `finished-list.tsx`, export `FinishedEntry` and `finishedEntries`: one entry for each agent with `hasUnseenResult`, the newest first. A workspace with `archivedAt` has none.
2. Export `FinishedList`. Each entry shows the name, the project, the time and "Clear", and leads to the chat of the agent. The Inbox shows the list below the needs list with the heading "Finished", without a number. An empty list shows "No finished turns."
3. "Clear" sends `agent.seen` with the `turn` that the entry shows, not with a later one. "Clear all" sends one call for each shown entry.
4. The entry stays until the state has the new mark. An error of the call shows at the entry with `ActionResult`.
5. `AgentPage` sends `agent.seen` one time for each `completedTurn` when its view `chat`, `terminal` or `changes` was visible for 1000 ms of `clock` in a page whose `document.hidden` is `false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-23 NAV-24: clear sets the mark and a new turn brings the entry back` | `src/window/navigation/finished-list.test.tsx` | "Clear" sends `agent.seen` with the shown turn. After `sendChange` with `seenTurn` 1, the list shows "No finished turns." With `completedTurn` 2, the entry is there again. |
| `NAV-24: a turn that completes during the clear stays new` | same | Hold a render of the entry with turn 2, send turn 3, and run the "Clear" of the old render. The call has `turn` 2, and after `seenTurn` 2 the entry is there with turn 3. |
| `NAV-52: no seen mark is in the browser` | same | After "Clear", the keys of the local and the session storage are the same as before. A second client store with the same state has no entry. |
| `NAV-23: an open agent marks its result as seen` | same | Open the view `chat` and `clock.advance(1000)`: one `agent.seen`. With `document.hidden` `true`, `clock.advance(5000)` gives none. |

**Acceptance**

```sh
bun test src/window/navigation/finished-list.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window decides nothing about a mark before the state has it.
- [ ] The number in the navigation does not contain the finished entries.

### M4-S4-T11 Send one notification for one entry

- Size: medium
- Depends on: M4-S4-T04
- Implements: NAV-25, NAV-26, NAV-27, NAV-28
- Read: docs/specs/window/navigation.md section 4.5
- Files: create `src/window/navigation/notifications.ts`; change `src/window/app.tsx`; change `src/window/client-state/environment.ts`; change `src/testing/page.tsx`; create `src/window/navigation/notifications.test.ts`
- Gives:
  - `NotificationParts` in `src/window/client-state/environment.ts`: `interface NotificationParts { notify(title: string, options: { body: string; tag: string; onSelect(): void }): void; permission(): "granted" | "denied" | "default"; askPermission(): Promise<"granted" | "denied" | "default">; locks: LockManager; channel(name: string): BroadcastChannel }`
  - `Notifications` in `src/window/navigation/notifications.ts`: `class Notifications { constructor(env: WindowEnvironment, store: ClientStore, parts: NotificationParts); start(): void; stop(): void }`
- Uses:
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S2-T03)
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { constructor(clock: Clock); state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted; setConnection(status: ConnectionStatus["status"], cause?: string): void }` (M4-S2-T04)
  - `countNeeds` in `src/shared/inbox.ts`: `countNeeds(entries: readonly InboxEntry[], now: number): number` (M4-S3-T04)
  - `inboxEntrySchema` in `src/shared/inbox.ts`: `const inboxEntrySchema: z.ZodType<InboxEntry>` (M4-S3-T04)
  - `entryWords` in `src/window/navigation/inbox-page.tsx`: `entryWords(kind: string): string` (M4-S4-T01b)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` (M4-S3-T11)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)

**Goal.** A hidden window tells the person about each new entry, and all windows of one browser together tell it one time.

**Steps**
1. In `environment.ts`, export `NotificationParts` and `browserNotificationParts()`, which uses `Notification`, `navigator.locks` and `BroadcastChannel`. In `page.tsx`, export `testNotificationParts()` with one lock and one channel in memory for all its results, and a list `sent` of the calls.
2. In `notifications.ts`, export `Notifications`. It keeps `known`, the identifiers of all entries that this window handled. The entries of the first full state are known and send nothing. An entry that is absent from the state leaves `known`.
3. An entry that is not known and that `countNeeds` counts is new. If the page is not hidden, or the preference `notify-entries` is not `true`, only add it to `known`. The title is `Mindhead` and the body is `entryWords`. M4-S4-T12 gives the final words.
4. A hidden window asks for the lock `mindhead.notifications` and holds it until it is visible or closed. Only the holder sends. It then writes `{ sent: <entry> }` to the channel `mindhead.notifications`, and each other window adds the entry to `known`.
5. A new holder waits 500 ms with `clock.after` for messages of the earlier one before it sends for entries that are not known. `tag` is the entry identifier, so that the browser replaces an equal notification.
6. While the status of the connection is not `current`, do not compare. After it is `current` again, each entry that is not known is new (NAV-27).
7. `notify` of `browserNotificationParts` calls `window.focus()` and then `onSelect`, which goes to `#/inbox/<entry>` with `go`. `app.tsx` starts one `Notifications` after the sign-in.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-25: a hidden window sends one for each new entry` | `src/window/navigation/notifications.test.ts` | `sent` has 0 calls after one new entry with the preference off, 2 after two new entries with it on, and no more after one entry in a visible page. The two entries of the first full state give 0. |
| `NAV-26: two hidden windows send one` | same | Two instances with the same parts. One entry gives 1 call in total. After `stop` of the holder and `clock.advance(500)`, the next entry gives 1 more, and no call has the first entry again. |
| `NAV-27: entries during a loss are sent after the recovery` | same | After `closeSockets()`, send a full state with one new entry. `sent` has 0 calls before the recovery point and 1 after it. |
| `NAV-28: a selection opens the entry` | same | Call `onSelect` of the call. `location.hash` is `#/inbox/publication:r1`. |
| `NAV-25: an entry that does not count yet sends nothing` | same | An entry `host-offline` with `countsFrom` 300001 ms later gives 0 calls, and 1 after `clock.advance(300001)`. |

**Acceptance**

```sh
bun test src/window/navigation/notifications.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The local storage has no identifier of an entry.

### M4-S4-T12 Limit the words of a notification

- Size: medium
- Depends on: M4-S4-T10, M4-S4-T11
- Implements: NAV-29, NAV-53, NAV-54, NAV-55, NAV-56
- Read: docs/specs/window/navigation.md section 4.5
- Files: create `src/window/navigation/notification-settings.tsx`; change `src/window/navigation/notifications.ts`; change `src/window/navigation/setting-places.ts`; change `src/window/app.tsx`; create `src/window/navigation/notification-settings.test.tsx`; create `tests/browser/notifications.test.ts`
- Gives:
  - `NotificationSettings` in `src/window/navigation/notification-settings.tsx`: `NotificationSettings(): ReactElement`
  - `notificationText` in `src/window/navigation/notifications.ts`: `notificationText(entry: InboxEntry, name: string, words: boolean): { title: string; body: string }`
- Uses:
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `NotificationParts` in `src/window/client-state/environment.ts`: `interface NotificationParts { notify(title: string, options: { body: string; tag: string; onSelect(): void }): void; permission(): "granted" | "denied" | "default"; askPermission(): Promise<"granted" | "denied" | "default">; locks: LockManager; channel(name: string): BroadcastChannel }` (M4-S4-T11)
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `finishedEntries` in `src/window/navigation/finished-list.tsx`: `finishedEntries(workspaces: readonly Workspace[], marks: readonly SeenMark[]): FinishedEntry[]` (M4-S4-T10)
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(name: string, value: unknown): void` (M4-S3-T11)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A notification shows little on a locked screen, and the person decides about more.

**Steps**
1. In `notification-settings.tsx`, export `NotificationSettings` and register it for the part `notifications`, with three switches: "Notifications for new entries" (`notify-entries`), "Show the first words of a question" (`notify-words`) and "Notifications for completed turns" (`notify-turns`). All three are off at the start. Keep them with `writePreference`.
2. The first and the third switch ask the browser for the permission. For `denied`, the switch stays off, and the part shows "The browser refuses notifications for this address." and "Open the site settings adjacent to the address, permit notifications, and load the page again."
3. In `notifications.ts`, export `notificationText`. `title` is `name`: the agent, or the host or project of an entry without an agent. `body` is the words of `INBOX_KINDS`.
4. With `words` and only for the kind `question`, add `: ` and the first 100 characters of the question. Count with `Array.from`, and replace each control character by a space.
5. With `notify-turns`, a hidden window sends one for each new entry of `finishedEntries`: the name and "completed its turn", with the tag `turn:<workspace>:<turn>` and the same lock and channel. Its selection opens the chat of the agent.
6. Add the three preferences to `SETTING_PLACES` at the level `window`, with the address `#/settings/notifications`. The three switches have `data-setting` as the test of M4-S3-T11c needs it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-53: the usual text has the name and the type only` | `src/window/navigation/notification-settings.test.tsx` | For a question of 200 characters, `notificationText` gives exactly the name of the agent and the words of the kind `question`. |
| `NAV-54: with the setting the text has 100 characters of the question` | same | The body ends with the first 100 characters, and the character 101 is not in it. The kind `publication` gives the same text with and without `words`. |
| `NAV-55: a completed turn sends only with its setting` | same | With `notify-turns` off, a new turn gives 0 calls. With it on, it gives 1. The same turn in a new state message gives no more. |
| `NAV-29: a refused permission shows the cause and the steps` | same | With `askPermission` that gives `denied`, the part has the two texts of step 2, and the switch is off. |
| `NAV-56: a notification causes no request outside the machine` | `tests/browser/notifications.test.ts` | Record the requests of the page from the event `request` during a notification with the words `zebra-7`. The host of each address is `127.0.0.1`, and no address and no body contains `zebra-7`. |

**Acceptance**

```sh
bun test src/window/navigation/notification-settings.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/notifications.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `notificationText` is the only function that makes the words.
- [ ] The window uses no push service and no service worker.

### M4-S4-T13 Demonstrate the Inbox with two windows

- Size: medium
- Depends on: M4-S4-T08, M4-S4-T12
- Implements: NAV-10, NAV-21, NAV-26
- Secondary: NAV-16
- Read: docs/build/conventions.md sections 6.4 and 8
- Files: create `scripts/dev/demo-m4-s4.ts`; create `tests/browser/inbox.test.ts`; create `tests/e2e/inbox.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `recordObjects` in `src/controller/server-interface/record-objects.ts`: `recordObjects(controller: Controller, kind: string, omit?: readonly string[]): { id: string }[]` (M4-S1-T12)

**Goal.** Two real windows on one server show the same Inbox, and a real publication request goes through it.

**Steps**
1. In the browser test, open two pages of one browser profile with the same session token. Replace `Notification` in each page by a function that records its calls, and grant the permission with the protocol command `Browser.grantPermissions`. A `stateSource` of `parts` gives one publication request and one confirmation request as entries.
2. In the end-to-end test, a workspace of the harness `scripted` makes a commit and runs `mindhead publish --title T`. Read the entry through the state connection, approve it with `inbox.publish`, and read the log of the bare origin.
3. In `demo-m4-s4.ts`, do the same with a real browser of `findBrowser` and `dist/mindhead serve`. Step 1 prints the entry with branch, destination and files. Step 2 prints the numbers of the navigation, the title and Overview. Step 3 approves it in the first window and prints the notice of the second window.
4. Step 4 prints the commit in the origin. Step 5 replaces the engine program of the host by one that does not answer, and prints the entry `host-offline` and the three numbers, which do not change.
5. Print `STEP <n> OK: <text>` for each step and `M4-S4 DEMO PASSED` as the last line. Exit with 1 at the first step that fails, and remove the workspace, the containers and the directory in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-21: the first window keeps its text when the second one answers` | `tests/browser/inbox.test.ts` | Type `abc` as a reason in the first window and refuse in the second. The first shows "A different client answered this entry, or it ended by itself." and `abc`. |
| `NAV-26: two hidden windows send one notification` | same | Hide the two pages with `Emulation.setFocusEmulationEnabled` off and a third page in front, and add an entry. The sum of the recorded calls is 1. |
| `NAV-10 NAV-16: a real publication request is an entry until its approval` | `tests/e2e/inbox.test.ts` | The entry has the changed file of the commit. After the approval, the origin has the commit, and `call("state")` has no entry of the kind `publication`. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/inbox.test.ts
bun test tests/e2e/inbox.test.ts
bun scripts/dev/demo-m4-s4.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M4-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration removes its workspace, its containers and its directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| NAV-10 | A real agent asks a question, and `inbox.answer` gives the answer to it. | M5-S1 |
| NAV-10 | A real start limit of a project and a failed turn of an orchestrator make their entries. | M5-S3 |
| NAV-10 | A real usage limit makes its entry with its end time. | M5-S6 |
| NAV-10 | A real public skill that waits makes its entry, and `inbox.skill` ends it. | M5-S8 |
| NAV-10 | A failed schedule run and a schedule that the controller switched off make their entries. | M5-S11 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S4
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s4.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows the notice in the second window. Step 4 shows the approved commit. The last line is `M4-S4 DEMO PASSED`.
