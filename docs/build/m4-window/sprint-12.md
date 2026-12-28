# M4-S12 Pages for hosts, projects and removal, and the Environment view

Milestone: M4 window
Sprint: M4-S12
Depends on: M4-S11
Requirements: none
Specifications: none
Tasks: 18
New dependencies: none

## Goal

Show in the window what the sprints M0-S2 to M3-S13 gave to "each client" or to "the window" for hosts, images, projects, harness versions, secrets, issues and removal, and add the Environment view of an agent.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> M4-S12 '
grep -c "registerSettingsPart" src/window/navigation/settings-page.tsx
grep -c "windowPages" src/testing/window-pages.ts
```

Expected: `bun run check` exits with 0; the second command prints the number of carried rows for this sprint; each `grep -c` of a source file prints a count above 0.

## Deliveries

- D1: The window shows each fact that a carried row for this sprint names, in the page that `SETTING_PLACES` or the page list gives (M4-S12-T01, M4-S12-T02, M4-S12-T03, M4-S12-T04, M4-S12-T05, M4-S12-T06, M4-S12-T06b, M4-S12-T07, M4-S12-T08, M4-S12-T09, M4-S12-T10, M4-S12-T11, M4-S12-T11b, M4-S12-T12).
- D2: The Environment view of an agent exists (`registerView("environment", ...)`) and shows the network and the isolation of the workspace (M4-S12-T14, M4-S12-T14b). The skills come in M5-S12, the devices in M6-S2.
- D3: The window opens the explanation of a workspace in `error` in one action (M4-S12-T13).
- D4: Each new page and view is in the page list of the accessibility tests, and `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser` passes (M4-S12-T12, M4-S12-T14, M4-S12-T15).

## Tasks

### M4-S12-T01 Put the missing facts into the state

- Size: medium
- Depends on: none
- Implements: none
- Secondary: ENG-30, IMG-33, STO-34, DGN-39
- Read: docs/specs/hosts/engine-results.md, the line of ENG-30; docs/specs/interfaces/server-interface.md table 4 and table 16 rows `Host`, `Project` and `Workspace`
- Files: change `src/shared/api/types.ts`; create `src/controller/server-interface/state-facts.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/server-interface/state-facts.test.ts`
- Gives:
  - `HostFactsMore` in `src/shared/api/types.ts`: `type HostFactsMore = { load?: { at: number; processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number> } }`
  - `ProjectFactsMore` in `src/shared/api/types.ts`: `type ProjectFactsMore = { refresh?: { at?: number; cause?: string }; problems: { setting: string; value: string; cause: string }[] }`
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; step?: string; cause: string; next?: string; output?: string } }`
  - `stateFacts` in `src/controller/server-interface/state-facts.ts`: `stateFacts(controller: Controller): { host(id: string): HostFactsMore; project(id: string): ProjectFactsMore; workspace(id: string): WorkspaceFactsMore }`
- Uses:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }` (M1-S2-T11)
  - `imageAge` in `src/controller/images/move.ts`: `imageAge(usedName: string | undefined, currentName: string, at: number): Known<"current" | "older">` (M1-S4-T08)
  - `createProjectService` in `src/controller/projects/project-service.ts`: `createProjectService(deps: ProjectServiceDeps): ProjectService` (M1-S5-T04)
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>` (M0-S3-T05)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16` (M3-S1-T10)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)

**Goal.** The state has each fact about hosts, projects and workspaces that the pages of this sprint show, and a value that is not known says so.

**Steps**
1. In `types.ts`, export the three types, and add their fields to the schemas of `Host`, `Project` and `Workspace` (additions to the specification).
2. In `state-facts.ts`, export `stateFacts`. `host` has the last `HostLoad` of the host check with its time. A host that was never examined has no `load`.
3. `project` has the time of the last successful refresh, the cause of a later failed one, and `problems` of the `ProjectService`.
4. `workspace` has the result of `imageAge` for the image of its containers. For an adopted workspace, `owner` has the name of the last `readOwnership` of the host check, or the cause of a failed read. The state makes no read of the engine.
5. `explanation` is the newest `failedStartKind` record of a workspace in `error`. It is absent in each other state.
6. The readers `host`, `project` and `workspace` in `STATE_READERS` add these fields.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-30: a value that is not known is not zero` | `src/controller/server-interface/state-facts.test.ts` | A host whose `df` gave no value has `freeVolumeBytes` with the cause, and not 0. A project whose refresh never succeeded has no `at`. A failed read of the owner gives `cause` and no `name`. |
| `IMG-33: a workspace with an older image has the mark` | same | Two workspaces with the present and an older image name have `current` and `older`. One without a recorded image has `not known`. |
| `STO-34: an adopted workspace has its owner` | same | The object of an adopted workspace has the name and the host, and `owner.name` is `laptop`. |
| `DGN-39: the explanation is only there for an error` | same | Two `failedStartKind` records and the state `error` give the newer one. The same records with the state `running` give no `explanation`. |

**Acceptance**

```sh
bun test src/controller/server-interface/state-facts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No field of these types has a secret value.

**Common mistakes.** `Known` is the type of `src/shared/known.ts`. Do not make a second one.

### M4-S12-T02 Show the condition of each host

- Size: small
- Depends on: M4-S12-T01
- Implements: none
- Secondary: ENG-28, HST-42, HST-24, HST-34
- Read: docs/specs/hosts/hosts.md section 4 table 2 and the lines of HST-24, HST-34, HST-42
- Files: create `src/window/accessibility/known-value.tsx`; create `src/window/navigation/host-facts.tsx`; change `src/window/navigation/host-settings.tsx`; create `src/window/navigation/host-facts.test.tsx`
- Gives:
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode`
  - `HostFactsView` in `src/window/navigation/host-facts.tsx`: `HostFactsView(props: { host: Host }): ReactNode`
- Uses:
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `HostFactsMore` in `src/shared/api/types.ts`: `type HostFactsMore = { load?: { at: number; processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number> } }` (M4-S12-T01)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `showKnown` in `src/shared/known.ts`: `showKnown<T>(value: Known<T>, format: (value: T) => string): string` (M1-S2-T13)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)

**Goal.** A person sees the load, the nested engine and the containers of each host, with the time and the cause of what is not known.

**Steps**
1. In `known-value.tsx`, export `KnownValue`. It shows the value, or "not known: <cause>", and with `at` the time of the read as "at <time>". Without a cause, the text is "not known: the host did not give a cause".
2. In `host-facts.tsx`, export `HostFactsView`, and draw it in `HostSettings` for each host in the place of its present load values.
3. Show the processor load, the free memory and the free volume space, each with `KnownValue` and the time of the read. Without `load`, show "not known: the host was not examined".
4. For `containersKnown: false` of a host in the state `online`, show "The containers of this host are not known." with the cause of the host.
5. For `facts.nesting.ok: false`, show "A nested engine is not possible:" and `reason`, which has the condition and the repair of table 2. Without `nesting`, show it as not known.
6. For the state `offline`, show the cause with `VisibleText`. If the cause contains `mindhead host login`, show the command `mindhead host login <name>` as a code line with the button "Copy".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-28: an unknown container list is told` | `src/window/navigation/host-facts.test.tsx` | A host with `online` and `containersKnown: false` shows "The containers of this host are not known." With `true`, the text is absent. |
| `HST-42: each load value has its time` | same | The three values show "at 10:00". Without `load`, the page has "not known: the host was not examined" and no "0". |
| `HST-24: the repair of a nested engine is shown` | same | With `reason` "`/dev/fuse` is not available. Load the kernel module `fuse`.", the page has this text. |
| `HST-34: a refused login shows its command` | same | A cause with `Permission denied` and the command shows `mindhead host login build-1`. The cause of an unknown host key does not show it. |

**Acceptance**

```sh
bun test src/window/navigation/host-facts.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `KnownValue` is the only component of this sprint that writes the words "not known: ".

### M4-S12-T03 Add a host with its login policy

- Size: small
- Depends on: none
- Implements: none
- Secondary: HST-39, HST-40, HST-55, INS-12
- Read: docs/specs/hosts/hosts.md, the lines of HST-39, HST-40, HST-55; docs/specs/interfaces/installation.md, the line of INS-12
- Files: create `src/window/navigation/add-host.tsx`; change `src/window/navigation/host-settings.tsx`; change `src/window/navigation/overview-page.tsx`; create `src/window/navigation/add-host.test.tsx`; change `src/window/navigation/overview-page.test.tsx`
- Gives:
  - `AddHost` in `src/window/navigation/add-host.tsx`: `AddHost(): ReactNode`
  - `LoginPolicy` in `src/window/navigation/add-host.tsx`: `LoginPolicy(props: { value: boolean | undefined; onChange: (value: boolean) => void }): ReactNode`
- Uses:
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode` (M4-S11-T08b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `OverviewPage` in `src/window/navigation/overview-page.tsx`: `OverviewPage(): ReactElement` (M4-S3-T04c)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)

**Goal.** A person who adds a host decides about the logins, and a person without an engine finds this form.

**Steps**
1. In `add-host.tsx`, export `LoginPolicy`: two radio buttons with the question "Can the account logins of Mindhead go to this host?" and the answers "Yes, account logins go to this host" and "No, account logins stay off this host".
2. With "No", show "Keys still go to this host: API keys and project secrets that the harness uses."
3. Export `AddHost`: the form "Add a host" that `HostSettings` has now, with `Field` and `LoginPolicy`. No answer is selected at the start. "Add" without an answer shows the error "Select if account logins can go to this host." and sends nothing.
4. `HostSettings` uses `AddHost`, and `LoginPolicy` for a change of a present host (`host.update` with `logins`).
5. `OverviewPage`: if the local host has no `engine` and there is no other host, show "This machine has no engine. Install Podman or Docker, or add a remote host that has one." with the link "Add a remote host" to `#/settings/hosts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-55: the form asks before it adds a host` | `src/window/navigation/add-host.test.tsx` | "Add" without an answer gives 0 requests and the error at the question. With "No", `host.add` has `logins: false`. |
| `HST-39: the policy of the new host is shown` | same | After the success, the row of the host has "Account logins go to this host" for `true`, and "Account logins stay off this host" for `false`. |
| `HST-40: the policy off tells about the keys` | same | "No" shows the sentence that starts with "Keys still go to this host". "Yes" does not. |
| `INS-12: a machine without an engine shows the next step` | `src/window/navigation/overview-page.test.tsx` | With one local host without `engine`, the page has the sentence and a link to `#/settings/hosts`. With a second host that is `online`, the sentence is absent. |

**Acceptance**

```sh
bun test src/window/navigation/add-host.test.tsx src/window/navigation/overview-page.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window sends `logins` with each `host.add`.

### M4-S12-T04 Show what a removal deletes

- Size: small
- Depends on: M4-S12-T02
- Implements: none
- Secondary: SNP-20, SNP-53, SNP-54
- Read: docs/specs/controller/snapshots.md, the lines of SNP-20, SNP-53, SNP-54; docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: create `src/window/navigation/effect-question.tsx`; change `src/window/navigation/commands.tsx`; create `src/window/navigation/effect-question.test.tsx`
- Gives:
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode`
- Uses:
  - `Effect` in `src/shared/effect.ts`: `type Effect = EffectContent & { effect: string }` (M3-S2-T09)
  - `ApiOmittedItem` in `src/shared/api/types.ts`: `type ApiOmittedItem = { path: string; type: string; size?: number; cause: string }` (M4-S1-T07)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `WINDOW_COMMANDS` in `src/window/navigation/commands.tsx`: `const WINDOW_COMMANDS: readonly WindowCommand[]` (M4-S10-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `CallResult` in `src/window/client-state/calls.ts`: `type CallResult<T> = Outcome<T, ErrorCode> & { error?: ApiError }` (M4-S2-T10)

**Goal.** One dialog shows the effect of a deletion and each loss before it accepts a confirmation.

**Steps**
1. In `effect-question.tsx`, export `EffectQuestion`. It reads `effect.get` with `method` and `params` through `useRead`, in a `Dialog`. Before the answer, the confirm button is off, and a failed read shows its cause and never an empty list.
2. Show `items` in groups by `kind`, each with its `name` through `VisibleText`. The group `volume` has the sizes. The group `ignored files` has the number and the total size, and its paths in a list that unfolds.
3. Show `failure` above the list as "Mindhead could not save the work: <cause>". Show each entry of `losses` with its path, size and cause. If there is a failure or a loss, show the check box "I accept this loss". The confirm button is off until it is checked, and `onSend` then gets `loss: true`.
4. If `onSend` gives the code `effect-changed`, read the effect again, clear the check box, and show "The effect changed. Read the new list."
5. The command "Remove" in `commands.tsx` uses `EffectQuestion` with `workspace.remove` in the place of its present dialog.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-20: a failure and each omitted item come before the confirmation` | `src/window/navigation/effect-question.test.tsx` | With `failure` and two losses, the page shows the three causes. The button "Remove" is off, and `workspace.remove` has `loss: true` only after the check box. |
| `SNP-53: the ignored files are shown` | same | The dialog has "ignored files" with `3 files, 12 MB` and, after a press, the three paths. |
| `SNP-54: each volume has its size` | same | The dialog has `home volume, 1.2 GB` and `nested engine volume, size not known`. |
| `SNP-20: a changed effect needs a new confirmation` | same | After `effect-changed`, the check box is off, the new item is in the list, and there is no second `workspace.remove` before a press. |

**Acceptance**

```sh
bun test src/window/navigation/effect-question.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An empty effect shows "Mindhead deletes nothing else."
- [ ] The first focus is on the heading of the dialog.

### M4-S12-T05 Show the loss of a host and a takeover

- Size: small
- Depends on: M4-S12-T04
- Implements: none
- Secondary: HST-63, SNP-58, STO-34, STO-48
- Read: docs/specs/hosts/hosts.md, the line of HST-63; docs/specs/controller/snapshots.md, the line of SNP-58; docs/specs/controller/store.md, the lines of STO-34 and STO-48
- Files: create `src/window/navigation/lost-host.tsx`; create `src/window/navigation/other-workspaces.tsx`; change `src/window/navigation/host-settings.tsx`; create `src/window/navigation/lost-host.test.tsx`; create `src/window/navigation/other-workspaces.test.tsx`
- Gives:
  - `LostHost` in `src/window/navigation/lost-host.tsx`: `LostHost(props: { host: Host }): ReactNode`
  - `OtherWorkspaces` in `src/window/navigation/other-workspaces.tsx`: `OtherWorkspaces(props: { hostId: string }): ReactNode`
- Uses:
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; step?: string; cause: string; next?: string; output?: string } }` (M4-S12-T01)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** Before a person gives up a host or takes a workspace, the window shows the work and the owner.

**Steps**
1. In `lost-host.tsx`, export `LostHost`: the button "This host does not come back", only for a host in the state `offline`. It opens `EffectQuestion` with the method `host.lost` and the confirm text "Give up this host".
2. Each loss of this effect has the name of a workspace in `path` and in `cause` the last saved commit with its time, or that there is no saved work. Above the list, show "All later work on this host is lost for Mindhead. If the host answers again, its workspaces come back as adopted workspaces."
3. In `other-workspaces.tsx`, export `OtherWorkspaces`: a list of the workspaces of the host with `controlled: false`, each with its name, the host and its owner. A failed read of the owner shows `KnownValue` with the cause. Without a name and a cause, show "no owner".
4. Each row has "Take over". It opens `EffectQuestion` with the method `workspace.takeover` and `{ ids: [id] }`. The effect has the condition of the link of the owner in the name of its item.
5. `HostSettings` uses the two components for each host, in the place of its present button for a lost host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-63 SNP-58: each workspace has its saved work and its loss` | `src/window/navigation/lost-host.test.tsx` | An effect with two losses shows `red` with "all work after 1a2b3c4 of 10:00" and `blue` with "there is no saved work". `host.lost` goes out only after the check box, with `loss: true`. |
| `STO-34: an adopted workspace has a name, a host and an owner` | `src/window/navigation/other-workspaces.test.tsx` | The row shows `red`, `build-1` and `laptop`. A failed read shows "not known: " and its cause, and not "no owner". |
| `STO-48: the link of the owner is shown before the confirmation` | same | The dialog has the item "red: the controller laptop has a link to it now", and `workspace.takeover` has 0 calls before the press. |

**Acceptance**

```sh
bun test src/window/navigation/lost-host.test.tsx src/window/navigation/other-workspaces.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A host in the state `online` has no button to give it up.

### M4-S12-T06 Look at a project source before the addition

- Size: medium
- Depends on: none
- Implements: none
- Secondary: GIT-51, PRJ-6
- Read: docs/specs/controller/projects.md, the line of PRJ-6; docs/specs/controller/git-flow.md, the line of GIT-51
- Files: change `src/shared/api/types.ts`; create `src/controller/projects/look-calls.ts`; change `src/shared/api/projects.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/projects/project-service.ts`; create `src/controller/projects/look-calls.test.ts`
- Gives:
  - `SourceLook` in `src/shared/api/types.ts`: `type SourceLook = { name: string; branches: string[]; fromDirectory: boolean; defaultBranch?: string; allowlist: string[] }`
  - `projectLookHandlers` in `src/controller/projects/look-calls.ts`: `projectLookHandlers(service: ProjectService): Map<string, Handler>`
- Uses:
  - `createProjectService` in `src/controller/projects/project-service.ts`: `createProjectService(deps: ProjectServiceDeps): ProjectService` (M1-S5-T04)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)

**Goal.** A client can read the branches and the main branch of a source before it adds the project.

**Steps**
1. In `types.ts`, export `SourceLook` with its schema. In `projects.ts`, define the method `project.look` with the parameters `{ source: Text, harness?: Text }`, the result `SourceLook` and the class `external`, and add it to `METHODS` (addition to the specification).
2. In the same file, add the parameter `defaultBranch?: Text` to `project.add` (addition to the specification). It goes to `mainBranch` of `ProjectService.add`.
3. `ProjectService.preview` also gives `defaultBranch`. The field is absent if the origin does not tell its default branch.
4. In `look-calls.ts`, export `projectLookHandlers` with the handler `project.look`. It calls `preview` and writes nothing. `productHandlers` adds its entries.
5. `project.add` without `defaultBranch` for a source without a known default branch gives `parameter-not-valid` with the field `defaultBranch` in the details. A name that is not a branch of the source gives the same.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51: the look gives the branches and makes no project` | `src/controller/projects/look-calls.test.ts` | A real repository with the branches `main` and `secret-idea` gives the two names and `fromDirectory: true`. The store has 0 projects. |
| `PRJ-6: a source without a default branch needs a selection` | same | The look has no `defaultBranch`. `project.add` gives `parameter-not-valid` with `defaultBranch`, and with `defaultBranch: "main"` it gives the project with this main branch. |

**Acceptance**

```sh
bun test src/controller/projects/look-calls.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The comparison of the catalog with the specification (M4-S1-T10) lists `project.look` as an addition.

### M4-S12-T06b Add a project in the window

- Size: small
- Depends on: M4-S12-T06
- Implements: none
- Secondary: GIT-51, GIT-52, PRJ-6
- Read: docs/specs/controller/git-flow.md, the lines of GIT-51 and GIT-52
- Files: create `src/window/navigation/add-project.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/add-project.test.tsx`
- Gives:
  - `AddProject` in `src/window/navigation/add-project.tsx`: `AddProject(): ReactNode`
  - `ProjectForm` in `src/window/navigation/add-project.tsx`: `type ProjectForm = { source: string; name: string; defaultBranch: string; harness: string; egress: Egress }`
- Uses:
  - `SourceLook` in `src/shared/api/types.ts`: `type SourceLook = { name: string; branches: string[]; fromDirectory: boolean; defaultBranch?: string; allowlist: string[] }` (M4-S12-T06)
  - `directoryLines` in `src/shared/project-view.ts`: `directoryLines(branches: readonly string[]): string[]` (M1-S5-T14)
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode` (M4-S11-T08b)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person sees which branches the agents can read before the project exists.

**Steps**
1. In `add-project.tsx`, export `AddProject`, and draw it on the page `projects` with the button "Add a project". The first step has the field "Address or directory" and "Look", which calls `project.look`.
2. A failure shows its cause at the field. While the call is in progress, show "Looks at the source". A change of the field removes the result of the last look.
3. The second step has the name from the answer, and for `fromDirectory: true` each line of `directoryLines(branches)` through `VisibleText`.
4. With `defaultBranch`, show it as the selected value of the field "Main branch". Without it, the field has no selection, shows "The origin does not tell its main branch. Select it.", and "Add" sends nothing.
5. "Add" sends `project.add` with the values of the form, and after the success `go` opens the page of the project.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51: the branches are there before the addition` | `src/window/navigation/add-project.test.tsx` | After the look, the page has `main` and `secret-idea`, and `requests` has no `project.add`. |
| `GIT-52: the text tells who can read the branches` | same | For a directory, the page has "Each agent of this project can read all these branches, also those that you never published." For an address, it does not. |
| `PRJ-6: the person selects the main branch` | same | Without `defaultBranch`, "Add" gives 0 `project.add` and an error at the field. After a selection of `main`, the call has `defaultBranch: "main"`. |

**Acceptance**

```sh
bun test src/window/navigation/add-project.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The form keeps its values after a failed `project.add`.

### M4-S12-T07 Offer the network mode and the harness

- Size: medium
- Depends on: M4-S12-T06b
- Implements: none
- Secondary: EGR-46, PRJ-51, HRN-7, HRN-66
- Read: docs/specs/controller/projects.md, the line of PRJ-51 and table 3; docs/specs/agents/harnesses.md, the lines of HRN-7 and HRN-66
- Files: create `src/window/navigation/network-choice.tsx`; create `src/window/navigation/harness-choice.tsx`; change `src/window/navigation/add-project.tsx`; change `src/window/navigation/new-agent-page.tsx`; create `src/window/navigation/network-choice.test.tsx`; create `src/window/navigation/harness-choice.test.tsx`
- Gives:
  - `NetworkChoice` in `src/window/navigation/network-choice.tsx`: `NetworkChoice(props: { value: Egress; allowlist: readonly string[]; onChange: (value: Egress) => void }): ReactNode`
  - `HarnessChoice` in `src/window/navigation/harness-choice.tsx`: `HarnessChoice(props: { value: string; onChange: (id: string) => void }): ReactNode`
- Uses:
  - `networkOffer` in `src/shared/project-view.ts`: `networkOffer(allowlist: readonly string[]): NetworkOffer[]` (M1-S5-T14)
  - `AddProject` in `src/window/navigation/add-project.tsx`: `AddProject(): ReactNode` (M4-S12-T06b)
  - `SourceLook` in `src/shared/api/types.ts`: `type SourceLook = { name: string; branches: string[]; fromDirectory: boolean; defaultBranch?: string; allowlist: string[] }` (M4-S12-T06)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement` (M4-S3-T13)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person selects the network and the harness with the facts that matter for the decision.

**Steps**
1. In `network-choice.tsx`, export `NetworkChoice`: one radio button for each entry of `networkOffer(allowlist)` with its text. `public` is selected at the start. `allowlist` shows its destinations in a text field, one in each line, which the person can change.
2. In `harness-choice.tsx`, export `HarnessChoice`: a selection of the objects `harness` of the state.
3. For a harness without a structured source, show in the option itself and below the field: "Mindhead reads the state of this harness only from its screen. The state can be wrong or not known."
4. For each harness with a maker, show "When you start <harness>, you accept the terms of <maker>." with the address of the terms, if the state has it. `shell` has no such line.
5. `AddProject` uses the two components. A change of the harness calls `project.look` again, because the allowlist has the destinations of the harness. `NewAgentPage` uses `HarnessChoice`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-46 PRJ-51: the allowlist is offered with its destinations` | `src/window/navigation/network-choice.test.tsx` | The offer has `public`, which is selected, and `allowlist` with `registry.npmjs.org` and `api.anthropic.com`. After a selection, `project.add` has `egress` with the mode `allowlist` and these destinations. |
| `EGR-46: the open mode is not in the offer` | same | The choice has two radio buttons, and no text "open". |
| `HRN-7: a harness without a structured source tells it before the selection` | `src/window/navigation/harness-choice.test.tsx` | The option of this harness contains "only from its screen" while another harness is selected. |
| `HRN-66: the terms are told at the selection` | same | The selection of `claude` shows "When you start claude, you accept the terms of Anthropic." `shell` shows no such text. |

**Acceptance**

```sh
bun test src/window/navigation/network-choice.test.tsx src/window/navigation/harness-choice.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The texts of the network modes come from `networkOffer` only.

### M4-S12-T08 Show the condition of a project

- Size: small
- Depends on: M4-S12-T02
- Implements: none
- Secondary: GIT-4, PRJ-17, PRJ-63, IMG-13
- Read: docs/specs/controller/git-flow.md, the line of GIT-4; docs/specs/controller/projects.md, the lines of PRJ-17 and PRJ-63; docs/specs/hosts/images.md, the line of IMG-13
- Files: create `src/window/navigation/project-facts.tsx`; change `src/window/navigation/project-page.tsx`; change `src/window/navigation/project-settings.tsx`; create `src/window/navigation/project-facts.test.tsx`; change `src/window/navigation/settings-page.test.tsx`
- Gives:
  - `ProjectFacts` in `src/window/navigation/project-facts.tsx`: `ProjectFacts(props: { project: Project }): ReactNode`
- Uses:
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16` (M3-S1-T10)
  - `ProjectFactsMore` in `src/shared/api/types.ts`: `type ProjectFactsMore = { refresh?: { at?: number; cause?: string }; problems: { setting: string; value: string; cause: string }[] }` (M4-S12-T01)
  - `ProjectPage` in `src/window/navigation/project-page.tsx`: `ProjectPage(props: { id: string; view: string }): ReactElement` (M4-S3-T08b)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `publishWarning` in `src/shared/project-view.ts`: `publishWarning(setting: "ask" | "allow" | "deny"): Found<string>` (M1-S5-T14)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** The page of a project shows an old mirror, a setting that is no longer correct, and the custom image.

**Steps**
1. In `project-facts.tsx`, export `ProjectFacts`, and draw it at the top of each view of `ProjectPage`.
2. With `refresh.cause`, show "The last refresh failed: <cause>. The last successful refresh was at <time>." Without `refresh.at`, show "There was no successful refresh." The cause goes through `VisibleText`.
3. For each entry of `problems`, show "The setting <setting> has the value <value>, which is not correct: <cause>" with a link to the view `settings` of the project.
4. With `image`, show its name, `imageDigest` and "Got at <time>" with `imageAt`. If one of them is absent, use `KnownValue`. The button "Get the image again" sends `project.image`.
5. In `ProjectSettings` of `project-settings.tsx`, a selection of `allow` for publications shows the text of `publishWarning("allow")`. "Save" sends it only after "Yes, publish without my approval" in a `Dialog`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-4: a failed refresh has its cause and a time` | `src/window/navigation/project-facts.test.tsx` | With `cause` "the origin gave no answer" and `at` 10:00, the page has the two. After an object without `cause`, the text is gone. |
| `PRJ-17: a setting that is no longer correct is shown` | same | With one problem, the page has `harness`, `old-harness`, the cause and a link to `#/projects/p1/settings`. |
| `IMG-13: the custom image has its digest and time` | same | The page has `sha256:1111` and "Got at 10:00". Without `imageAt`, it has "not known: ". |
| `PRJ-63: the publication without an approval is told` | `src/window/navigation/settings-page.test.tsx` | `allow` shows "Agents of this project then publish without a further approval." and gives 0 `project.update` before the confirmation. `ask` shows no such text. |

**Acceptance**

```sh
bun test src/window/navigation/project-facts.test.tsx src/window/navigation/settings-page.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The present settings tests pass without a change of their asserts.

### M4-S12-T09 Show the issues of a project

- Size: medium
- Depends on: M4-S12-T08
- Implements: none
- Secondary: GIT-16, GIT-44, GIT-46, GIT-55
- Read: docs/specs/controller/git-flow.md, the lines of GIT-16, GIT-44, GIT-46 and GIT-55
- Files: create `src/window/navigation/issues-view.tsx`; create `src/window/navigation/git-cause.tsx`; change `src/window/navigation/project-page.tsx`; change `src/window/navigation/project-facts.tsx`; create `src/window/navigation/issues-view.test.tsx`; create `src/window/navigation/git-cause.test.tsx`
- Gives:
  - `IssuesView` in `src/window/navigation/issues-view.tsx`: `IssuesView(props: { project: Project; item: Record<string, string> }): ReactNode`
  - `GitCause` in `src/window/navigation/git-cause.tsx`: `GitCause(props: { cause: string; source: string }): ReactNode`
- Uses:
  - `ProjectPage` in `src/window/navigation/project-page.tsx`: `ProjectPage(props: { id: string; view: string }): ReactElement` (M4-S3-T08b)
  - `ProjectFacts` in `src/window/navigation/project-facts.tsx`: `ProjectFacts(props: { project: Project }): ReactNode` (M4-S12-T08)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person goes through all issues, and sees if the list is not complete or not known.

**Steps**
1. In `issues-view.tsx`, export `IssuesView` for the view `issues` of `ProjectPage`. It reads `project.issues` with the item `page`, 1 at the start, and shows the number, the title, the labels and the author with `DataTable`. All texts go through `VisibleText`.
2. For `more: true`, show "This list is not complete." and "Next page". From page 2, show "Previous page". The two change the item `page`.
3. Each issue has "Start an agent", which opens `#/new` with the items `project` and `issue`.
4. For a failure and a result that is not known, show "The issues are not known: <cause>" with "Try again", and no table. An empty answer with success shows "The project has no open issues."
5. In `git-cause.tsx`, export `GitCause`. If the cause is a refused login, it shows the name of the git host from `source` and the command `mindhead login <address>` as a code line with "Copy". Use it here and for `refresh.cause` in `ProjectFacts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-44: an incomplete list is marked` | `src/window/navigation/issues-view.test.tsx` | With `more: true`, the page has "This list is not complete." With `false`, it does not. |
| `GIT-46: no answer is not an empty list` | same | `unknown` shows "The issues are not known: " with the cause, and not "The project has no open issues." |
| `GIT-55: each page can be read` | same | "Next page" two times and "Previous page" give the calls with `page` 1, 2, 3 and 2. |
| `GIT-16: a refused login shows the host and the command` | `src/window/navigation/git-cause.test.tsx` | For `https://git.example.test/a/b`, the page has `git.example.test` and `mindhead login https://git.example.test`. A cause without a refused login shows no command. |

**Acceptance**

```sh
bun test src/window/navigation/issues-view.test.tsx src/window/navigation/git-cause.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view has no login data of the address.

### M4-S12-T10 Show the versions of each harness

- Size: medium
- Depends on: M4-S12-T02
- Implements: none
- Secondary: HRN-18, HRN-23, HRN-26, HRN-31
- Read: docs/specs/agents/harnesses.md, the lines of HRN-18, HRN-23, HRN-26 and HRN-31
- Files: create `src/shared/api/harness-versions.ts`; create `src/window/navigation/harness-settings.tsx`; change `src/window/main.tsx`; create `src/window/navigation/harness-settings.test.tsx`
- Gives:
  - `HarnessVersions` in `src/shared/api/harness-versions.ts`: `type HarnessVersions = z.infer<typeof harnessVersionsSchema>`
  - `harnessVersionsSchema` in `src/shared/api/harness-versions.ts`: `const harnessVersionsSchema: z.ZodType<HarnessVersions>`
  - `HarnessSelectionSettings` in `src/window/navigation/harness-settings.tsx`: `HarnessSelectionSettings(): ReactNode`
- Uses:
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)

**Goal.** A person sees which version each harness has, why a newer one is not in use, and how old this knowledge is.

**Steps**
1. In `harness-versions.ts`, export the schema of the object `harness` of the state, as M3-S6-T15 makes it: `id`, `current?`, `newest?`, `versions: { version, state, waitUntil?, test?, cause? }[]`, `pin?`, `hosts: { hostId, version?, cause? }[]`, `lastAnswerAt?` and `lastFailure?: { at, cause }`.
2. In `harness-settings.tsx`, export `HarnessSelectionSettings`, call `registerSettingsPart("harnesses", HarnessSelectionSettings)` and import the file in `src/window/main.tsx`. Parse each object with the schema. An object that does not match shows its `id` and "Mindhead cannot read the versions of this harness."
3. For each harness, show the present version, and "Last answer of the registry at <time>" or "The registry never answered". With `lastFailure`, add "A later request failed at <time>: <cause>".
4. For each version in the state `failed`, show the version, the test and the cause. For `waiting`, show the end of the wait and "Test it now", which sends `harness.except` after a `Dialog`.
5. With `pin`, show "Pinned to <pin>. The newest version is <newest>." or that the newest one is not known.
6. For each entry of `hosts`, show "<host> uses <version>, not <current>: <cause>". "Look for new versions" sends `harness.update`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-18: the last answer and a later failure are shown` | `src/window/navigation/harness-settings.test.tsx` | The page has "Last answer of the registry at 10:00" and "A later request failed at 11:00: no route". The text "no new version" is absent. |
| `HRN-23: a failed harness test has its version, test and cause` | same | The page has `1.2.0`, `continuation` and "the conversation was empty". |
| `HRN-26: a host with a different version is shown` | same | The page has "build-1 uses 1.0.0, not 1.1.0: the image could not be built". |
| `HRN-31: a pin shows the newest version` | same | The page has "Pinned to 1.0.0. The newest version is 1.2.0." Without `newest`, it has "not known: ". |

**Acceptance**

```sh
bun test src/window/navigation/harness-settings.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] All causes go through `VisibleText`.

### M4-S12-T11 Name the secrets that a host does not get

- Size: medium
- Depends on: none
- Implements: none
- Secondary: PRJ-61
- Read: docs/specs/controller/projects.md, the lines of PRJ-60 and PRJ-61
- Files: create `src/controller/projects/start-effect.ts`; change `src/controller/server-interface/state.ts`; change `src/window/navigation/new-agent-page.tsx`; create `src/controller/projects/start-effect.test.ts`; change `src/window/navigation/new-agent-page.test.tsx`
- Gives:
  - `registerStartEffect` in `src/controller/projects/start-effect.ts`: `registerStartEffect(effects: Effects): void`
- Uses:
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `secretsNotSent` in `src/controller/projects/select-secrets.ts`: `secretsNotSent(controller: Controller, projectId: string, harnessId: string, hostId: string): Outcome<string[], "not_readable">` (M3-S8-T10)
  - `Effect` in `src/shared/effect.ts`: `type Effect = EffectContent & { effect: string }` (M3-S2-T09)
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement` (M4-S3-T13)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)

**Goal.** Before a start on a host with the login policy off, the person sees the names of the secrets that stay behind.

**Steps**
1. In `start-effect.ts`, export `registerStartEffect`. It registers the method `workspace.create` with `Effects.register`. The effect has no `items`, and one entry in `losses` for each name of `secretsNotSent`, with the name as `path`, the type `secret` and the cause "the login policy of the host is off" (addition to the specification).
2. If the names cannot be read, the effect has `failure` with the cause. `workspace.create` does not need the effect identifier.
3. `productHandlers` calls `registerStartEffect` one time for the `Effects` that its handler `effect.get` uses.
4. `NewAgentPage` calls `effect.get` with the project, the harness and the host 300 ms after a change of one of them. It shows "These secrets do not go to <host>, because its login policy is off: <names>" above "Start". With `failure`, it shows "It is not known which secrets do not go to <host>: <cause>".
5. "Start" waits for the present answer, with a limit of 10 seconds. The text does not stop the start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-61: the effect has the names of the secrets` | `src/controller/projects/start-effect.test.ts` | For a host with `logins: false` and the secrets `DB_PASSWORD` and `API_TOKEN`, `losses` has the two paths in alphabetical sequence. With `logins: true`, it is empty. |
| `PRJ-61: the names are there before the start` | `src/window/navigation/new-agent-page.test.tsx` | After the selection of `build-1`, the page has "API_TOKEN, DB_PASSWORD" and `requests` has no `workspace.create`. A late answer for an earlier host changes nothing. |

**Acceptance**

```sh
bun test src/controller/projects/start-effect.test.ts src/window/navigation/new-agent-page.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No value of a secret is in the effect.

### M4-S12-T11b Show logins with keys and old secret values

- Size: small
- Depends on: M4-S12-T04
- Implements: none
- Secondary: LGN-45, PRJ-38
- Read: docs/specs/agents/logins.md, the line of LGN-45; docs/specs/controller/projects.md, the line of PRJ-38
- Files: create `src/window/navigation/old-secret-list.tsx`; change `src/window/navigation/login-settings.tsx`; change `src/window/navigation/secret-settings.tsx`; create `src/window/navigation/login-settings.test.tsx`; create `src/window/navigation/old-secret-list.test.tsx`
- Gives:
  - `OldSecretList` in `src/window/navigation/old-secret-list.tsx`: `OldSecretList(props: { scope: string; name: string }): ReactNode`
- Uses:
  - `LoginSettings` in `src/window/navigation/login-settings.tsx`: `LoginSettings(): ReactElement` (M4-S3-T12b)
  - `SecretSettings` in `src/window/navigation/secret-settings.tsx`: `SecretSettings(): ReactElement` (M4-S3-T12b)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)

**Goal.** A person knows before a sign-in that only a key operates, and which agents still have an old secret.

**Steps**
1. `LoginSettings`: the object `provider` of the state has the harnesses and the ways to sign in. When the provider declares a harness for which only an API key operates, show above the sign-in "Only an API key operates with <harness>: <cause>" and only the field for the key. Do not show the command `mindhead login`.
2. In `old-secret-list.tsx`, export `OldSecretList`. It takes each `running` workspace whose field `oldSecrets` in the state contains the name, in the range of the secret.
3. It shows "These agents still have the old value of <name>:" and a link to each one, with the button "Restart", which sends `workspace.renew` through `EffectQuestion`. A workspace with the mark `not known` has the text "It is not known if this agent has the old value."
4. `SecretSettings` shows the list below each secret, thus also after `secret.set` and `secret.delete`. Without such a workspace, there is no text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-45: the cause is there before the sign-in` | `src/window/navigation/login-settings.test.tsx` | A test provider lists the harness "scripted", only a key and the cause "Sign-in unavailable". The page has "Only an API key operates with scripted: Sign-in unavailable", one password field, and no `mindhead login`. |
| `PRJ-38: the agents with the old value are listed` | `src/window/navigation/old-secret-list.test.tsx` | After `secret.set` and a state with `oldSecrets: ["DB_PASSWORD"]` for `red`, the page has a link to `red` and not to `blue`. After the state without the field, the list is gone. |

**Acceptance**

```sh
bun test src/window/navigation/login-settings.test.tsx src/window/navigation/old-secret-list.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The list has no secret value.

### M4-S12-T12 Show saved work and mirrors of removed projects

- Size: medium
- Depends on: M4-S12-T04
- Implements: none
- Secondary: SNP-62, PRJ-59
- Read: docs/specs/controller/snapshots.md, the line of SNP-62; docs/specs/controller/projects.md, the line of PRJ-59
- Files: create `src/window/navigation/saved-work.tsx`; change `src/window/main.tsx`; change `src/window/navigation/setting-places.ts`; change `src/testing/window-pages.ts`; create `src/window/navigation/saved-work.test.tsx`; change `tests/browser/accessibility-pages.test.ts`
- Gives:
  - `SavedWorkView` in `src/window/navigation/saved-work.tsx`: `SavedWorkView(): ReactNode`
  - `showBytes` in `src/window/navigation/saved-work.tsx`: `showBytes(bytes: number): string`
- Uses:
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `SETTINGS_PARTS` in `src/window/navigation/setting-places.ts`: `const SETTINGS_PARTS: readonly { part: string; name: string }[]` (M4-S3-T11)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `Removal` in `src/shared/api/workspaces.ts`: `type Removal // zod, the fields of the row Removal of table 16 of docs/specs/interfaces/server-interface.md` (M3-S2-T11)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person finds the work of each removed agent and each mirror that takes disk space.

**Steps**
1. Add the part `saved-work` with the name "Saved work" to `SETTINGS_PARTS` in `setting-places.ts`.
2. In `saved-work.tsx`, export `SavedWorkView`, call `registerSettingsPart("saved-work", SavedWorkView)` and import the file in `src/window/main.tsx`. The first table comes from `removal.list`: the workspace, the project, the time, the size and the reference `saved`. A removal without `saved` has "no saved work".
3. Export `showBytes` with the units B, kB, MB and GB in steps of 1000 and one digit after the point, for example `12.3 MB`.
4. Each row has "Start an agent on this work", which opens `#/new` with the item `removed`, and "Delete", which uses `EffectQuestion` with the method `removal.delete` and `{ id, work: true }`.
5. The second table comes from `project.removed`: the name, the path, the size and the number of saved works. Its empty text is "There is no mirror of a removed project."
6. A read that fails shows its cause in its own table, and the other table stays.
7. Add the part to `fullTarget` of `window-pages.ts` with two removals and one mirror, so that the accessibility tests examine it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-62: each saved work has its workspace, time and size` | `src/window/navigation/saved-work.test.tsx` | Two removals show `red`, `12.3 MB` and its time, and `blue` with "no saved work". |
| `PRJ-59: the mirrors of removed projects are listed` | same | One mirror shows `shop`, its path, `1.5 GB` and the number 3. |
| `PRJ-59: a failed read is not an empty list` | same | With a failed `project.removed`, the page has the cause and not "There is no mirror of a removed project.", and the first table is there. |
| `SNP-62: the new part has no accessibility fault` | `tests/browser/accessibility-pages.test.ts` | `checkPage` gives an empty list for `#/settings/saved-work` in the two themes. |

**Acceptance**

```sh
bun test src/window/navigation/saved-work.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "Delete" sends nothing before the confirmation.

### M4-S12-T13 Show the state of an agent with its facts

- Size: medium
- Depends on: M4-S12-T04
- Implements: none
- Secondary: DGN-39, AST-41, IMG-39, IMG-33
- Read: docs/specs/quality/diagnostics.md, the line of DGN-39; docs/specs/agents/agent-status.md, the line of AST-41; docs/specs/hosts/images.md, the lines of IMG-33 and IMG-39
- Files: create `src/window/navigation/agent-facts.tsx`; create `src/window/navigation/explanation.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/client-state/workspace-state.tsx`; create `src/window/navigation/explanation.test.tsx`; create `src/window/navigation/agent-facts.test.tsx`
- Gives:
  - `AgentFacts` in `src/window/navigation/agent-facts.tsx`: `AgentFacts(props: { workspace: Workspace }): ReactNode`
  - `Explanation` in `src/window/navigation/explanation.tsx`: `Explanation(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; step?: string; cause: string; next?: string; output?: string } }` (M4-S12-T01)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The page of an agent tells where its state comes from, why it failed, and what a start does now.

**Steps**
1. In `explanation.tsx`, export `Explanation`: the button "Why?", which opens a `Dialog` with the step, the cause, the next step, the time and the output of `explanation`, each through `VisibleText`. Without `explanation`, it shows `cause` of the workspace, or "The cause is not known."
2. `WorkspaceState` draws "Why?" next to the sign of the state `error`. Thus each page that names a workspace opens the explanation with one press.
3. In `agent-facts.tsx`, export `AgentFacts`, and draw it in `AgentPage` below the name. Show the agent state, "from <source>" and the age as "<n> seconds ago" or "<n> minutes ago". The age grows with the `Clock` between two updates. Without `agent`, show nothing.
4. During a start, show the entries of `progress` with their state. For the step of an image, show the type of the image and the last line of the output from `label`.
5. For `image: "older"`, show "This agent uses an older image." and "Move to the current image", which uses `EffectQuestion` with the method `workspace.renew`. For `image: "not known"`, show "It is not known if the image is current." without a button.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-39: one press opens the explanation` | `src/window/navigation/explanation.test.tsx` | On the Agents page and the page of the agent, one press on "Why?" shows the step `checkout`, the cause and the next step. A workspace in `running` has no "Why?". |
| `AST-41: the state has its source and its age` | `src/window/navigation/agent-facts.test.tsx` | `working`, `event` and `ageMs` 5000 show "from event" and "5 seconds ago". After 120 seconds of the `TestClock`, the text is "2 minutes ago". |
| `IMG-39: a build shows its image and its last line` | same | With the step "harness image: npm ci", the page has this text and the sign of `doing`. After `done`, the line stays with its duration. |
| `IMG-33: an older image offers the move` | same | `older` shows the button. It opens the effect with its containers and processes, and `workspace.renew` goes out only after the confirmation. `current` shows neither. |

**Acceptance**

```sh
bun test src/window/navigation/explanation.test.tsx src/window/navigation/agent-facts.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The explanation has no secret value, because the controller stores none (DGN-40).

### M4-S12-T14 Add the Environment view with the network

- Size: medium
- Depends on: none
- Implements: none
- Secondary: NAV-36, EGR-44
- Read: docs/specs/window/navigation.md table 4 row "Environment"; docs/specs/isolation/network-access.md, the line of EGR-44
- Files: create `src/window/environment/environment-view.tsx`; create `src/window/environment/network-part.tsx`; change `src/window/main.tsx`; change `src/testing/window-pages.ts`; create `src/window/environment/environment-view.test.tsx`; create `src/window/environment/network-part.test.tsx`; change `tests/browser/accessibility-pages.test.ts`
- Gives:
  - `EnvironmentView` in `src/window/environment/environment-view.tsx`: `EnvironmentView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode`
  - `NetworkPart` in `src/window/environment/network-part.tsx`: `NetworkPart(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The page of each agent has the view Environment, and it shows what the network of the workspace permits and blocked.

**Steps**
1. In `environment-view.tsx`, export `EnvironmentView`, call `registerView("environment", EnvironmentView)` and import the file in `src/window/main.tsx`. It has the heading "Network" and draws `NetworkPart`. The parts for skills (M5-S12) and devices (M6-S2) come below.
2. In `network-part.tsx`, export `NetworkPart`. It shows the network mode in words, and for `allowlist` the destinations. "Save" sends `workspace.allow` with the changed list, one destination in each line. An error shows at the field.
3. Read `workspace.blocked` when the view opens, and again after "Read again". Show the time, the host, the port and the cause of each entry with `DataTable`. With an empty list, show "The gate blocked no connection." A failed read shows "The blocked connections are not known: <cause>".
4. For `running` with `route: "fail"`, show the sign `running` and next to it "The workspace has no route through its gate: <cause>". The state does not change to `error`.
5. Add the network data to `fullTarget` of `window-pages.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36: each agent has the view Environment` | `src/window/environment/environment-view.test.tsx` | The address `#/agents/w1/environment` shows the heading "Network" for an agent with and without the role `orchestrator`, and not "This view comes in a later version." |
| `EGR-44: a network fault is next to running` | `src/window/environment/network-part.test.tsx` | `running` with `route: "fail"` shows "running" and "The workspace has no route through its gate". With `route: "ok"`, the second text is absent. |
| `EGR-44: the blocked connections are shown` | same | One entry shows `example.test`, 443 and its cause. A failed read shows "The blocked connections are not known: " and not "The gate blocked no connection." |
| `NAV-36: the view has no accessibility fault` | `tests/browser/accessibility-pages.test.ts` | `checkPage` gives an empty list for the view in the two themes. |

**Acceptance**

```sh
bun test src/window/environment/environment-view.test.tsx src/window/environment/network-part.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view makes no request for a workspace that is not `running`, except the change of the list.

### M4-S12-T14b Show the usage and the isolation

- Size: small
- Depends on: M4-S12-T12, M4-S12-T14
- Implements: none
- Secondary: ENG-29, ENG-30, ENG-31, NAV-36
- Read: docs/specs/hosts/engine-results.md, the lines of ENG-29 to ENG-31; docs/specs/isolation/containers.md section "Audit"
- Files: create `src/window/environment/usage-part.tsx`; create `src/window/environment/isolation-part.tsx`; change `src/window/environment/environment-view.tsx`; create `src/window/environment/usage-part.test.tsx`; create `src/window/environment/isolation-part.test.tsx`
- Gives:
  - `UsagePart` in `src/window/environment/usage-part.tsx`: `UsagePart(props: { workspace: Workspace }): ReactNode`
  - `IsolationPart` in `src/window/environment/isolation-part.tsx`: `IsolationPart(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `EnvironmentView` in `src/window/environment/environment-view.tsx`: `EnvironmentView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S12-T14)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `SignView` in `src/window/client-state/sign.tsx`: `SignView(props: { sign: Sign; cause?: string }): ReactElement` (M4-S2-T08)
  - `showBytes` in `src/window/navigation/saved-work.tsx`: `showBytes(bytes: number): string` (M4-S12-T12)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)

**Goal.** A person sees the use of the machine and each check of the isolation, and never a zero for a value that nobody read.

**Steps**
1. In `usage-part.tsx`, export `UsagePart` with the heading "Use of the machine". It reads `workspace.usage` and shows the processor and the memory of each container and the size of each volume, with "at <time>" one time above the table.
2. If a value is absent, or the call gives `failure` or `unknown`, use `KnownValue` with the cause of the call. A failed call shows the rows "Processor", "Memory" and "Volumes", each as not known.
3. In `isolation-part.tsx`, export `IsolationPart` with the heading "Isolation". It reads `workspace.audit` and shows each container with its checks: the name of the check and a sign with the word `ok`, `fail` or `not known`, with the cause directly after it.
4. "Examine again" reads the audit one more time. During the read, the old result stays with its time.
5. For a workspace that is not `running`, the two parts show "not known: the workspace is not running" and send no request.
6. `EnvironmentView` draws the two parts below the network.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-29 ENG-31: a value that is not known shows the words and the cause` | `src/window/environment/usage-part.test.tsx` | A failed `workspace.usage` with "the engine gave no answer" shows "not known: the engine gave no answer" three times. |
| `ENG-30: no zero is in the place of a value` | same | An answer without the memory of one container shows "not known: " in this cell, and no cell has the text "0". |
| `NAV-36: the isolation shows each check` | `src/window/environment/isolation-part.test.tsx` | Three checks show `ok`, `fail` with its cause, and `not known` with its cause. A failed audit shows its cause and no `ok`. |

**Acceptance**

```sh
bun test src/window/environment/usage-part.test.tsx src/window/environment/isolation-part.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `fail` and `not known` have different words and shapes.

### M4-S12-T15 Demonstrate the pages

- Size: small
- Depends on: M4-S12-T03, M4-S12-T05, M4-S12-T07, M4-S12-T09, M4-S12-T10, M4-S12-T11, M4-S12-T11b, M4-S12-T13, M4-S12-T14b
- Implements: none
- Secondary: DGN-39, NAV-36, SNP-62
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `scripts/dev/demo-m4-s12.ts`; create `tests/browser/pages-m4-s12.test.ts`
- Gives: none
- Uses:
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)

**Goal.** One script shows the new pages with a real server, a real workspace and a real browser.

**Steps**
1. Create `scripts/dev/demo-m4-s12.ts`. It makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` and opens the window with a headless browser. Each step reads the text of the page.
2. STEP 1 adds a project from a local repository in the window and prints its branches and the selected network mode. STEP 2 opens the hosts and prints the load values with their time.
3. STEP 3 starts a workspace of the scripted harness and prints the lines of the start, then the source and the age of its state. STEP 4 opens the Environment view and prints the network mode, one volume size and the number of checks.
4. STEP 5 starts a workspace with a base branch that does not exist, presses "Why?" one time and prints the cause. STEP 6 removes the first workspace, prints the items of the dialog, and prints the row of "Saved work".
5. The script prints `STEP <n> OK: <text>` for each step and `M4-S12 DEMO PASSED` as the last line. It exits with 1 at the first step that fails, and removes all its workspaces and the directory also then.
6. In the browser test, open `#/settings/hosts`, `#/settings/harnesses`, `#/settings/saved-work` and the Environment view with `fullTarget`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36 SNP-62: the new pages can be loaded again` | `tests/browser/pages-m4-s12.test.ts` | Each of the four addresses shows the same `h1` and the same heading after a reload. |
| `DGN-39: the explanation opens with the keyboard` | same | Tab goes to "Why?", Enter opens the dialog with the cause, and Escape gives the focus back to "Why?". |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/pages-m4-s12.test.ts
bun scripts/dev/demo-m4-s12.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run check
```

Expected: `2 pass`, `0 fail`; the script prints `STEP 1 OK` to `STEP 6 OK` and `M4-S12 DEMO PASSED`; exit code 0; exit code 0.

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
bun run trace M4-S12
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s12.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M4-S12 DEMO PASSED`.
