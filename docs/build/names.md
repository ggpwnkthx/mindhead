# Shared names

This file has the one path and the one name of each thing that more than one sprint uses. It is a part of `docs/build/conventions.md`.

- A card that makes or uses one of these things uses this path and these names, and no other.
- Where this file gives a signature, a card copies it. Where it gives a name without a signature, the card in "Made in" writes the signature in its line `Gives`, and each user copies it from there (`python3 docs/build/tools/plan.py names <name>`).
- "Made in" is the one card (or sprint) that creates the file. Each other card says `change` in its line `Files`.
- "Extended in" names the cards that change the thing. They change the same file and keep the names.
- "Not" lists the names and paths that some cards use for the same thing. They are wrong. `plan.py check` reports each use (`wrong-name`). An entry that ends with `/` is the start of a path.
- The names of `docs/build/conventions.md` section 5.7 are also here, in the first row. A card uses them without an entry in `Uses`.
- The files of one specification that only one sprint uses are not here. Their path follows conventions section 3.

`plan.py check` reads the tables of this file. Keep the six columns, the path in backticks in column 2, and each name of column 3 in the form `` `name`: `signature` `` or `` `name` ``.


## Results, records and settings

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Result type | `src/shared/outcome.ts` | `Outcome`, `UnknownCause`, `Found`, `success`, `failure`, `unknown`, `found`, `ABSENT`, `CAUSE_TEXT`: `const CAUSE_TEXT: Record<UnknownCause, string>` | M0-S1-T06 | - | `HostOutcome`, `HostCause`, `hostFailure`, `hostUnknown`, `hostCause`, `src/controller/engine-results/host-outcome.ts` |
| Test clock and identifiers | `src/testing/test-clock.ts` | `TestClock`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }`, `SequenceIdSource`: `class SequenceIdSource implements IdSource` | M0-S1-T08 | - | - |
| Real process for tests | `src/testing/run-program.ts` | `runProgram`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` | M0-S1-T09 | - | - |
| Record kinds | `src/shared/records/record-kind.ts` | `RecordKind`, `defineKind` | M0-S2 | - | `src/shared/records/harness-version.ts`, `src/shared/records/login.ts`, `src/shared/records/workspace.ts`, `src/shared/records/removal.ts` |
| List of all record kinds | `src/shared/records/all-kinds.ts` | `ALL_RECORD_KINDS`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` | M0-S3 | each sprint that adds a kind | - |
| Operation record | `src/shared/records/operation.ts` | `OPERATION` | M0-S2 | - | - |
| Identifiers | `src/shared/records/identifiers.ts` | `newOperationId`: `newOperationId(ids: IdSource, clock: Clock): string` | M0-S3-T01 | - | `makeOperationId` |
| Storage of a client | `src/shared/client-storage.ts` | `createClientStorage` | M0-S3-T14 | - | - |
| Error codes | `src/shared/errors/error-codes.ts` | `ERROR_CODES`, `ErrorCode` | M0-S4-T06 | each sprint that adds a code | - |
| Project settings | `src/shared/project-settings.ts` | `PROJECT_SETTINGS`, `checkSettings` | M1-S5 | sprints that add a setting | - |
| Global settings | `src/shared/global-settings.ts` | `GlobalSettings`, `DEFAULT_GLOBAL_SETTINGS`, `parseGlobalSettings` | M1-S5 | sprints that add a setting | - |
| Settings file | `src/controller/settings/settings-file.ts` | `openSettingsFile` | M1-S5 | - | - |
| Archive form | `src/shared/tar.ts` | `makeTar` | M1-S1-T13 | M6-S4 (reader) | `writeTar` |
| Ownership record, form | `src/shared/ownership.ts` | `OWNER_FILE`: `const OWNER_FILE = "/mindhead/owner/owner.json"`, `OwnershipRecord`: `type OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }` | M2-S9-T01 | - | - |
| Ownership record, read and write | `src/controller/store/ownership-record.ts` | `readOwnership`, `writeOwnership` | M2-S9-T01 | - | - |
| Machine identifier | `src/controller/installation/machine-id.ts` | `readMachineValue`: `readMachineValue(env: Record<string, string \| undefined>, path?: string): Promise<Outcome<Secret, "no_machine_value">>`, `machineIdentifier`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" \| "random_not_usable">>` | M2-S9-T02b | - | - |
| Backup archive | `src/controller/installation/backup-archive.ts` | - | M6-S4-T11 | - | - |

## Engine, hosts and workspaces

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Engine access | `src/controller/engine-results/engine.ts` | `EngineAccess`, `readEngine`, `changeEngine` | M1-S1-T07 | - | `runEngineCommand` |
| Engine object of a host | `src/controller/containers/host-engine.ts` | `HostEngine`, `openHostEngine` | M2-S1-T01 | - | - |
| Names of a workspace | `src/controller/data-model/object-names.ts` | `workspaceNames` | M2-S1-T08 | - | - |
| Program for containers, entry | `src/container/main.ts` | `SUPERVISOR_WORDS`: `const SUPERVISOR_WORDS: readonly string[]` | M2-S3-T02 | M2-S4, M2-S5, M3-S6, M5-S7 (words) | `dist/mindhead-agent` |
| Program for containers, supervisor words | `src/supervisor/main.ts` | `runSupervisorProgram`: `runSupervisorProgram(argv: string[], env: Record<string, string \| undefined>): Promise<number>` | M2-S3-T02 | M2-S4, M2-S5, M3-S6, M5-S7 | - |
| Program for containers, agent words | `src/agentcmd/main.ts` | `runAgentProgram`: `runAgentProgram(argv: string[], env: Record<string, string \| undefined>): Promise<number>` | M3-S3-T06 | M3-S9-T10, M5-S1, M5-S4-T11 | - |
| Lost host | `src/controller/hosts/lost-host.ts` | - | M3-S12-T08 | M5-S3 | - |

## Link and supervisor

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Frames of the link | `src/shared/link/frames.ts` | `Frame`: `type Frame = { kind: 0 \| 1 \| 2 \| 3 \| 4 \| 5; channel: number; payload: Uint8Array }`, `encodeFrame`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">`, `FrameReader` | M2-S5-T01 | - | - |
| Messages of the link | `src/shared/link/messages.ts` | `parseMessage`: `parseMessage(value: unknown): Outcome<LinkMessage, "bad_message">`, `LinkMessage` | M2-S5-T02 | - | - |
| Catalog of the link methods | `src/shared/link/catalog.ts` | `LINK_CATALOG` | M2-S5-T02 | each sprint that adds a link method | `src/controller/link-messages/` |
| Session of the link | `src/shared/link/session.ts` | `LinkSession`, `LinkHandlers` | M2-S5-T03 | - | - |
| Supervisor | `src/supervisor/supervisor.ts` | `startSupervisor`, `requestController` | M2-S5-T05 | sprints that add a request handler | `src/supervisor/request-handlers.ts`, `src/supervisor/agent-requests.ts`, `agentProcessOptions` |
| Terminals of the supervisor | `src/supervisor/terminals.ts` | `Terminals` | M2-S5-T12 | - | - |
| Events of the supervisor | `src/supervisor/state-events.ts` | `StateEvents` | M2-S6 | - | `src/supervisor/events.ts` |
| Link of the controller | `src/controller/transport/workspace-link.ts` | `WorkspaceLink` | M2-S5-T07 | - | `requestOnLink`, `onLinkEvent` |
| Requests of a supervisor to the controller | `src/controller/transport/supervisor-requests.ts` | `supervisorHandlers`, `SupervisorRequestHandler` | M2-S5-T11 | M5-S1 (`agent.*`) | - |
| Requests of the controller to a supervisor | `src/controller/transport/workspace-link.ts` | `requestChange`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>`, `requestRead`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` | M2-S6-T05 | - | `requestSupervisor`, `src/controller/link-messages/requests.ts` |
| Forward of a port | `src/controller/transport/forward.ts` | `openForward` | M2-S6 | - | - |
| Record reader of the agent status | `src/supervisor/agent-status/record-reader.ts` | `RecordReader` | M3-S4-T01 | - | - |
| Record readers of the chat | `src/supervisor/chat/record-reader.ts` | `ChatRecordReader`, `RECORD_READERS`: `const RECORD_READERS: Map<string, ChatRecordReader>` | M4-S6-T04 | - | `recordReaders`, `src/supervisor/record-readers.ts` |
| Safe git of the snapshot | `src/supervisor/snapshot/safe-git.ts` | `runSafeGit` | M3-S10-T09 | M3-S11 | `safeGitArguments` |
| Trees of the snapshot | `src/supervisor/snapshot/build-trees.ts` | `buildTrees` | M3-S10-T09 | M3-S11 | `captureWorkingTree`, `src/supervisor/snapshot/capture.ts` |
| Checkpoint | `src/supervisor/snapshot/checkpoint.ts` | `takeCheckpoint` | M3-S10-T09 | - | `makeCheckpoint`, `src/supervisor/checkpoints.ts` |

## Server methods and handlers

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Method definitions | `src/shared/api/method.ts` | `MethodClass`, `MethodDefinition`: `type MethodDefinition = { name: string; class: MethodClass; params: z.ZodType; result: z.ZodType; what: string }`, `METHODS`: `const METHODS: Map<string, MethodDefinition>`, `defineMethod`: `defineMethod(definition: MethodDefinition): MethodDefinition`, `CallContext`: `type CallContext = { request: string; client: string; operation?: string }`, `CallTarget`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` | M3-S1-T03 | M3-S1-T04 (`unanswered`, `outside`), M4-S1-T07 to T09 (`continues`, `needsWorkspace`, `secretParams`, `methodEntry`, `ParamsOf`, `ResultOf`, `MethodName`) | `src/shared/api/catalog.ts`, `src/server/catalog.ts`, `CATALOG`, `CatalogEntry`, `MethodEntry`, `src/shared/server-types.ts`, `src/shared/api/methods-` |
| Methods of one group | `src/shared/api/state.ts` | - | M3-S1-T10 | one file for each group: `hosts.ts`, `projects.ts`, `workspaces.ts`, `effects.ts`, `terminals.ts`, `queue.ts`, and so on | - |
| Types of table 16 | `src/shared/api/types.ts` | - | M4-S1-T07 | - | - |
| Error object of the interface | `src/shared/api/errors.ts` | `apiErrorSchema`, `ApiError`, `NEXT_STEP` | M3-S1-T04 | M4-S1-T06 | - |
| Route of a call in the server | `src/server/calls.ts` | `handleCall` | M3-S1-T03 | - | `src/server/calls/`, `src/server/methods/`, `src/server/handlers.ts`, `HANDLERS`, `LATER_METHODS`, `src/server/review-methods.ts`, `src/server/test-run-methods.ts`, `src/server/preview-methods.ts`, `src/server/search-methods.ts`, `src/server/backend.ts`, `ServerBackend` |
| Answers of the server | `src/server/answers.ts` | `answerFor`, `encodeResult` | M3-S1-T04 | - | - |
| Call target of the controller | `src/controller/server-interface/call-target.ts` | `Handler`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }`, `createCallTarget`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` | M3-S1-T08 | - | - |
| Change with an operation | `src/controller/server-interface/changes.ts` | `runChange` | M3-S1-T08 | - | - |
| State objects and all handlers | `src/controller/server-interface/state.ts` | `productHandlers`: `productHandlers(controller: Controller): Map<string, Handler>`, `stateHandlers`: `stateHandlers(controller: Controller): Map<string, Handler>` | M3-S1-T10 | each sprint that adds handlers; M4-S1 (`STATE_KINDS`, `STATE_READERS`) | `src/controller/server-interface/state-objects.ts`, `src/controller/server-interface/state-source.ts` |
| Handlers of one specification | `src/controller/hosts/calls.ts` | `hostHandlers`: `hostHandlers(controller: Controller): Map<string, Handler>` | M3-S2-T06 | the same form in each `src/controller/<specification>/calls.ts` | - |
| Effects and confirmations | `src/controller/server-interface/effects.ts` | `Effects` | M3-S2-T09 | M4-S1-T13, M4-S1-T14 | - |
| Effect identifier | `src/shared/effect.ts` | `effectIdentifier` | M3-S2-T09 | - | `effectId` |
| Terminal connection of the server | `src/server/terminal-socket.ts` | - | M3-S2-T13 | M4-S5-T01 | `src/server/terminal-connection.ts`, `src/shared/api/terminal.ts` |
| State feed | `src/server/state-feed.ts` | `StateFeed` | M4-S1 | - | - |
| Inbox entries | `src/controller/navigation/inbox-entries.ts` | `inboxEntries`: `inboxEntries(facts: InboxFacts): InboxEntry[]` | M4-S4-T01 | - | - |
| Entry of the needs list | `src/shared/inbox.ts` | `InboxEntry`, `countNeeds`, `SeenMark` | M4-S3-T04 | - | - |

## Command line

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Command table | `src/cli/command.ts` | `OptionSpec`, `CommandSpec`, `COMMANDS`: `const COMMANDS: CommandSpec[]`, `CommandInput`, `CliContext`, `CommandResult`, `parseCommand`: `parseCommand(argv: string[]): Outcome<{ spec: CommandSpec; input: CommandInput }, "usage">` | M3-S2-T01 | - | `src/cli/commands/new.ts`, `src/cli/commands/rm.ts`, `src/cli/commands/restart.ts`, `src/cli/commands/send.ts`, `src/cli/commands/approve.ts`, `src/cli/commands/audit.ts` |
| Commands of one group | `src/cli/commands/status.ts` | `STATUS_COMMANDS`: `const STATUS_COMMANDS: CommandSpec[]` | M3-S2 | one file for each group: `serve.ts`, `host.ts`, `project.ts`, `workspaces.ts`, `remove.ts`, `messages.ts`, `inbox.ts`, `host-lost.ts`, `run.ts`, `model.ts`, and so on | - |
| Client of the server interface | `src/cli/api-client.ts` | `createApiClient`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient`, `ApiClient` | M3-S1-T09 | - | `src/cli/client.ts` |
| Connection to the server | `src/cli/server-connection.ts` | `readConnection`, `connectToServer` | M3-S2-T02 | - | - |
| Repeats of a call | `src/cli/repeat.ts` | `withRepeats` | M3-S2 | - | - |
| Output of a command | `src/cli/output.ts` | - | M3-S2 | - | - |
| Inbox commands | `src/cli/commands/inbox.ts` | - | M3-S9-T12 | M5-S3 | - |
| Agent command `publish` | `src/agentcmd/commands/publish.ts` | - | M3-S9-T10 | M5-S4-T11 | - |

## Window

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Store of the window | `src/window/client-state/client-store.ts` | `ClientStore`, `ConnectionStatus`: `type ConnectionStatus = { status: "connecting" \| "current" \| "recovering" \| "lost" \| "refused"; since: number; cause?: string }`, `useObjects`, `useObject`, `useConnection`: `useConnection(): ConnectionStatus` | M4-S2-T04 | - | `useClientState` |
| Environment of the window | `src/window/client-state/environment.ts` | `WindowEnvironment`, `browserEnvironment`, `signIn`, `takeCode` | M4-S2-T03 | - | - |
| Server call of the window | `src/window/client-state/calls.ts` | `ServerCalls`, `CallResult` | M4-S2-T10 | - | `callServer`, `src/window/client-state/server-call.ts` |
| Action with its result | `src/window/client-state/use-action.tsx` | `useAction`, `ActionResult` | M4-S2-T10 | - | `src/window/client-state/error-message.tsx` |
| Read with its view | `src/window/client-state/use-read.tsx` | `useRead`, `ReadView` | M4-S3-T06 | - | - |
| Signs | `src/window/client-state/signs.ts` | `Sign` | M4-S2-T08 | - | `src/window/accessibility/sign.tsx` |
| Addresses (the router) | `src/window/navigation/addresses.ts` | `Address`, `PAGES`: `const PAGES: readonly string[]`, `parseAddress`: `parseAddress(hash: string): Address`, `formatAddress`: `formatAddress(address: Address): string`, `useAddress`: `useAddress(env: WindowEnvironment): Address`, `go`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` | M4-S3-T01 | - | `src/window/navigation/router.ts`, `openPage` |
| Shell of the window | `src/window/navigation/shell.tsx` | `Shell` | M4-S3-T01 | - | `PageFrame` |
| Views of an agent | `src/window/navigation/agent-views.ts` | `AGENT_VIEWS`, `registerView` | M4-S3-T03 | M4-S12 (`environment`) | - |
| Dialog | `src/window/navigation/dialog.tsx` | `Dialog` | M4-S3-T03 | - | - |
| Sign-in screen | `src/window/navigation/sign-in.tsx` | `SignInScreen` | M4-S2-T03 | - | - |
| Drafts | `src/window/navigation/drafts.ts` | `Drafts`, `DraftField` | M4-S3-T07 | - | `useUnsentText`, `src/window/navigation/unsent-text.ts` |
| Places of the settings | `src/window/navigation/setting-places.ts` | `SETTING_PLACES`, `SETTINGS_PARTS` | M4-S3-T11 | M5 and M6 (rows) | - |
| Settings page | `src/window/navigation/settings-page.tsx` | `registerSettingsPart` | M4-S3-T11 | - | - |
| View preferences | `src/window/navigation/view-preferences.ts` | `readPreference`, `writePreference` | M4-S3-T11 | - | - |
| Announcer | `src/window/accessibility/announcer.tsx` | `Announcer`, `announce`: `announce(text: string, kind: "polite" \| "assertive"): void` | M4-S5-T08 | - | `src/window/accessibility/announcer.ts` |
| Visible text | `src/shared/visible-text.ts` | `visibleParts` | M4-S6 | - | `visibleCharacters`, `showInvisible` |
| Hit of the search, find | `src/window/chat/find-hit.ts` | `findHit` | M4-S6-T14 | - | `goToHit`, `src/window/chat/go-to-hit.ts` |
| Hit of the search, show | `src/window/chat/show-hit.ts` | `showHit` | M4-S6-T15 | - | - |
| Style of the window | `src/window/window.css` | - | M4-S2 | - | - |

## Stand-ins and test helpers

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Fake engine | `src/testing/fake-engine/fake-engine.ts` | `makeFakeEngine`: `makeFakeEngine(kind: "podman" \| "docker"): Promise<FakeEngine>`, `FakeEngine` | M1-S1-T05 | - | - |
| Test targets | `src/testing/e2e-target.ts` | `parseTestTargets`: `parseTestTargets(text: string \| undefined): Outcome<TestTarget[], "not_valid">`, `forEachTarget`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void`, `E2eTarget`, `TestTarget` | M1-S1-T12 | - | - |
| Download server | `src/testing/download-server.ts` | `startDownloadServer`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>`, `servePackage`: `servePackage(server: DownloadServer, name: string, version: string, files: Record<string, string>): { integrity: string }`, `DownloadServer` | M1-S3-T06 | - | - |
| Test certificates | `src/testing/certificates.ts` | `TestCertificate` | M1-S3-T06 | - | - |
| Container registry | `src/testing/container-registry.ts` | `startContainerRegistry`: `startContainerRegistry(): Promise<ContainerRegistry>` | M1-S3-T07 | - | - |
| Permission for public servers | `src/testing/public-access.ts` | `requirePublicAccess`: `requirePublicAccess(host: string, env: Record<string, string \| undefined>): void` | M1-S3-T02 | - | - |
| Git server | `src/testing/git-server.ts` | `startGitServer` | M1-S5-T02 | M3-S9-T04 | `src/testing/git-http-server.ts` |
| Recording engine | `src/testing/recording-engine.ts` | `RecordingEngine`: `class RecordingEngine implements HostEngine` | M2-S1-T01 | - | - |
| Workspace on a target | `src/testing/workspace-target.ts` | `makeTestWorkspace` | M2-S1-T02 | - | - |
| Engine reports | `src/testing/engine-reports.ts` | - | M2-S2-T01 | - | - |
| Test destination | `src/testing/test-destination.ts` | `startTestDestination` | M2-S3-T01 | - | - |
| Test supervisor | `src/testing/test-supervisor.ts` | `startTestSupervisor`, `defaultScript`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript`, `SupervisorScript` | M2-S5-T04 | - | - |
| Linked workspace | `src/testing/linked-workspace.ts` | - | M2-S6-T02 | - | - |
| Test agent | `src/testing/test-agent.sh` | - | M2-S7-T01 | - | `src/testing/test-agent.ts` |
| Lifecycle bench | `src/testing/lifecycle-bench.ts` | `makeLifecycleBench` | M2-S7-T01 | - | - |
| Recording target | `src/testing/recording-target.ts` | `RecordingTarget`: `class RecordingTarget implements CallTarget` | M3-S1-T03 | - | - |
| Command in a process | `src/testing/run-cli.ts` | `runCli`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` | M3-S2-T01 | - | - |
| Scripted workspace | `src/testing/scripted-workspace.ts` | `startScriptedWorkspace`, `waitForMarker` | M3-S3-T03 | M6-S1-T01, M6-S7-T02 | - |
| Package registry | `src/testing/registry-server.ts` | `startRegistryServer`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` | M3-S6-T02 | - | - |
| Account server | `src/testing/account-server.ts` | - | M3-S7-T04 | - | - |
| Git host server | `src/testing/git-host-server.ts` | - | M3-S10-T01 | - | - |
| Program with typed answers | `src/testing/run-with-answer.ts` | `runWithAnswer`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` | M3-S11-T12 | - | - |
| Fake ssh | `src/testing/fake-ssh.ts` | - | M3-S13-T02 | - | - |
| Test server | `src/testing/test-server.ts` | `startTestServer`: `startTestServer(options?: { versions?: number[]; clock?: "test" \| "system"; parts?: Partial<ServerParts> }): Promise<TestServer>`, `TestServer`, `ServerParts` | M4-S1-T01 | - | `startWindowServer`, `src/testing/window-server.ts` |
| Browser of a test | `src/testing/browser.ts` | `findBrowser`, `browserDecision`, `describeBrowser`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` | M4-S2-T02 | - | `browserSuite` |
| Page of a browser test | `src/testing/browser-target.ts` | `BrowserTarget` | M4-S2-T02 | - | - |
| Page model | `src/testing/page.tsx` | `renderInPage`, `testEnvironment` | M4-S2-T03 | - | `renderWindow`, `src/testing/render-window.tsx` |
| Stand-in server of the window | `src/testing/stand-in-server.ts` | `StandInServer` | M4-S2-T04 | - | - |
| Page list of the accessibility tests | `src/testing/window-pages.ts` | - | M4-S11 | M4-S12, M4-S13, M5-S12, M6-S8b | - |
| Agent bench | `src/testing/agent-bench.ts` | `startAgentBench`: `startAgentBench(): Promise<AgentBench>` | M5-S1-T01 | - | - |
| Provider server | `src/testing/provider-server.ts` | `startProviderServer` | M5-S6-T01 | - | - |
| Serial pair | `src/testing/serial-pair.ts` | `makeSerialPair`: `makeSerialPair(): Promise<SerialPair>` | M6-S2-T01 | - | - |
| Reference workload | `src/testing/reference-workload/start.ts` | `startReferenceWorkload`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` | M6-S6-T02 | - | - |
| Attack with a control case | `src/testing/attack.ts` | `AttackResult`: `type AttackResult = { result: "refused" \| "succeeded"; evidence: string } \| { result: "not_known"; cause: string }`, `expectAnswered`: `expectAnswered(attack: (target: string) => Promise<AttackResult>, product: string, control: string): Promise<void>` | M6-S7-T01 | - | - |

## Release

| Thing | Path | Names with signatures | Made in | Extended in | Not |
| --- | --- | --- | --- | --- | --- |
| Status page | `docs/status.md` | - | M6-S8-T09 | - | - |
| Program of the status page | `scripts/status-page.ts` | - | M6-S8-T09 | - | - |
| Release gate | `scripts/release/gate.ts` | - | M6-S9-T04 | - | - |
| Release checklist | `docs/release/checklist.md` | - | M6-S9-T13 | - | - |
| Release workflow | `.github/workflows/release.yml` | - | M6-S9-T05 | - | - |
