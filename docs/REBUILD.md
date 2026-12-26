# Rebuilding the window

Start at **Overview**. See what changed while you were away, answer what is waiting,
or start a task. Leave an agent running all day without keeping its page open.

I read “dashboard/admin” as a promise about finding things. The same named sections
stay put. A count opens the rows it counted. Each row has an address for its details.
Back returns to the same list. A person can learn the window without opening a menu.
I would stop using tables where the order itself tells a story. Keep conversations,
diffs, the task board and dependency graph. Keep a real terminal. Give it one page
inside an agent, with the same neighbours every time.

## Where people get stuck

I looked at the eight demo addresses at 1440 by 900 and 390 by 844.

- On `#/` the header says four agents need me. There are five cards including
  OpenAI. The task box follows them down the page. On the phone I get the sidebar
  instead, with neither the answer box nor the task box (`main.tsx`, `home.tsx`).
- `sidebar.tsx` asks a narrow row to explain nesting, state, name, a question,
  a queue or branch, a timer and actions. On `#/p/p_shop/agents` I get another
  tree. Pinning dark-mode removes it from that tree (`organize.ts`), yet it's
  on `#/p/p_shop/board`. The board even has its own answer form.
- On `#/w/w_dark` the question is in the list, above the terminal and in its
  output. Answer, the answer field, typing in the terminal and queuing a message
  look like four ways to reply. They have different effects.
- On `#/w/w_checkout` I see three failed tests but have to discover where Tests
  lives. Changes is a panel, a tab and Review. On the phone the name shrinks to
  “check…” while Review keeps its counts. `workspace.tsx` has a separate phone
  switch. `nav.ts` gives a request ten seconds to find a mounted view.
  `layout.ts` remembers splits but the address forgets even which view I chose.
- The orchestrator looks like another row. Pause is in its Tasks panel. On
  `#/p/p_shop/graph` I can see what blocks what but lose sight of who's planning.
  `#/p/p_shop/compare` initially leaves most of the page blank despite three
  attempts at search.
- `#/settings/logins` has two navigation columns before I reach the logins.
  `start.tsx` remembers some choices per project. It's easy to mistake the last
  launch for a project default or a change to a running agent.

## The map

Wide screens have a fixed left column and one main area. The first drawing shows
the frame. Later drawings show what goes in the main area, wide on the left and
phone on the right. Brackets mark controls. Sample numbers illustrate links.
```text
Mindhead     | Overview                 [Find] [+ New task]    [Menu] [Inbox 5] [Find] [+ New task]
Overview     |                                                Overview
Inbox 5      | [5 requests] [7 at work] [3 done] [1 offline]  [5 requests] [7 at work]
Agents       |                                                [3 done]     [1 offline]
Projects     | Finished since you looked       [All done]     Finished since you looked
Hosts & usage| Agent          Project      Files   Tests      search-claude    storefront
Settings     | search-claude  storefront       3   Passed     3 files             Passed
             | At work                         [All at work]  At work              [All]
             | checkout-ui    storefront       2   3 failed   checkout-ui      3 failed
```

Below 760 px Menu opens those six links in a drawer. Inbox stays reachable with
one tap. Keep the header above the page, let the title wrap on its own line.
Keep New task and Find on every signed-in page. No permanent agent list.

| Address | What opens |
| --- | --- |
| `#/` | Overview, including first use |
| `#/inbox`, `#/inbox/<key>` | Requests, optionally with one selected |
| `#/agents`, `#/projects`, `#/hosts` | Agents, Projects, Hosts & usage |
| `#/p/<id>`, `#/p/<id>/agents` | Project with its roster |
| `#/p/<id>/board`, `graph`, `compare[/<id>…]` | Same project with Tasks, Dependencies or Compare selected |
| `#/w/<id>` | Chat, or the state of a workspace that cannot run |
| `#/w/<id>/<view>` | chat, timeline, terminal, review, tests, preview, files or environment |
| `#/settings/<section>[/<item>[/<spot>]]` | Settings, including project defaults and old keys links |

Paths omit # for `go`. The short project address chooses Tasks
when there's a lead, Agents otherwise. Explicit addresses always win. Keep up to
four comparison ids in order. Let `settingsAt` read the whole hash. An unknown view
uses its short address. A missing id shows “That one is gone” with the list link
after state loads. Unknown pages go to Overview. Opening a link never starts work.

Use URLSearchParams after a ? inside list hashes for q, project, host, status, sort,
dir, kind and archived. Ignore unknown values. Replace while typing, push for deliberate
changes. Save scroll and focused row per list address in memory. Restore by id,
then nearest surviving row. Tables start with name ascending unless specified.
Use column buttons with aria-sort, stable id ties, labelled filters, Clear and a
result count. Phone rows stack the same cells under the name, with Sort and Filter
above. A row title is a link, secondary actions are separate buttons. No hover
requirement. Keep wide output scrolling inside its own region.

### Overview and first use

Replace Home's long feed with the four links above and at most five rows per table,
newest agent turn first. At work uses working, building, held and lost as in
`tally`. Done uses unseen completions. Use the same selectors in Agents. Tests
and file counts link directly to Tests and Review. Show unread reports with Got it
in a separate Finished group even after a visit. Reading a list never marks seen.
Offline opens filtered Hosts. Requests opens Inbox. Zero still opens the empty list.
```text
Set up Mindhead                         Set up Mindhead
1 This machine    Online   [Hosts]      1 This machine   Online
2 Agent login     [Sign in]             2 [Sign in]
3 Repository      [Add project]         3 [Add project]
```

With no projects, reuse Welcome's checks and retry. Link to the matching settings
form and return here after adding a project. With projects but no agents, show
“Give an agent its first task” and New task. While connecting show progress.
Keep the existing access gate separate from provider logins.
```text
Sign in to Mindhead                     Sign in to Mindhead
Run mindhead to get a link.             Run mindhead to get a link.
[Paste the link             ] [Sign in] [Paste the link] [Sign in]
```

### Inbox
```text
Inbox   [All projects] [Kind]           Inbox  [Filter] [Sort]
Agent          Request   | dark-mode    [< Requests] dark-mode
dark-mode      Question  | Follow the   Follow the system setting?
order-page     Publish   | system setting?
token-auth     Sign in   | [Your answer] [Your answer          ]
email          Failed    | [Answer]      [Answer] [Open agent]
OpenAI         Sign in   | [Open agent]  [Next request]
```

One list, one selected request. Wide starts on the first, phone starts on the
list and replaces it on selection. The phone list uses the two columns at left.
No forms on Overview, board cards, chat rows or above the agent. Leave the
original conversation intact. A waiting status links to its request. Only the
Inbox navigation badge and window title repeat the total.

- Flatten `needsOf(app,w)` in store order, preserving urgency within an agent.
  Append one row per `loginTrouble` account. Count requests, including separate
  workspace and account sign-ins, never agents. Reports, plan limits alone and
  hosts stay out. Use item id for questions and publication, workspace id plus
  kind for other needs, also terminal id for setup, login id for accounts.
  Prefix keys by source and encode as one segment. Use the default owner rule,
  never the expanded “about” list for counts. Match a child's link by item id.
- A question link focuses AnswerForm. Enter sends `inbox.answer` for that id.
  Preserve `answer <id>` until success. The normal message box still queues work.
  A terminal request goes straight to that agent's live terminal and focuses it.
  A setup failure offers its setup terminal and Dismiss. A failed start offers
  the log and Try again. A limit pause offers Inspect tasks and Go on. Workspace
  sign-in opens the existing provider flow. Account trouble opens Logins and keys.
- Publish opens the **subject's** Review with `?request=<itemId>`. Show the
  requester, branch, proposed title and body there. Approve or decline only via
  `inbox.publish` after rechecking the live item and subject. Keep a route back
  to Inbox. Allow decline from Inbox even if the branch can't be read.
- A browser notification already opens a workspace. On a bare address with a
  pending need show a labelled header link such as “Answer question” in place
  of the ordinary status link. One press goes to the same target as Inbox.
  Never redirect somebody already typing when state changes.
- Disable repeated sends. Show errors beside the action and retain drafts.
  On success focus the next row, without activating it. A stale link says
  “Already handled” with Next. A new arrival never replaces a selection.
  When empty say “Nothing needs you” and offer Overview.

### Agents and Projects
```text
Agents [Find] [Project] [Host] [State] [Archived]   Agents [Find] [Filter] [Sort]
Name ^        Project     State    Files  Tests     Pinned
* dark-mode   storefront  Waiting      2  Failed    * dark-mode        Waiting
  checkout-ui storefront  Working      2  Failed      storefront  2 files Failed
  metrics     atlas-api   Working      0  -         checkout-ui        Working
```

This replaces the sidebar tree. Pin first within results, show each agent once.
Keep project and parent links in details. Show timers beside state when enabled.
A name opens Chat, a waiting icon opens the request. Archived switches to the
searchable archive with Bring back. Put rename, pin, stop, update, archive and
confirmed removal under a labelled Actions button on the detail page.
```text
Projects [Find]                 [Add project]       Projects [Find] [Sort]
Name ^      Orchestrator  At work  To check         [Add project]
storefront  Working             2         1         storefront   Working
atlas-api   [Start]             3         0         2 at work   1 to check
```

Project name opens the project. Link agent counts to filtered Agents and task
counts to Tasks, naming the units. Start opens New task in orchestrator mode.

### Project

Give the lead the first row above the views. Show progress, whether new
starts are paused, and a link to its conversation. Pause stops new starts only.
Without a lead show Start orchestrator and explain delegation. Keep Defaults and
New task scoped to the project. An orchestrator's own agent page links back to
Tasks. Remove its separate Tasks panel.
```text
storefront                       [Defaults]      storefront       [Defaults]
Orchestrator  2 at work   [Chat] [Pause]         Orchestrator [Chat] [Pause]
[Tasks] [Dependencies] [Agents] [Compare]        2 at work   1 to check
                                                 [Tasks]  [Dependencies]
                                                 [Agents] [Compare]

Tasks     [Filter]                               Tasks [Filter] [Working v]
Planned     Working      To check   Done          checkout-ui       Working
e2e-tests   checkout-ui  inventory  cart          [Details] [Open agent]
After cart  [Details]                            payments          Working

Dependencies  [Fit] [Outline]                    Dependencies [Show graph]
cart ---> checkout ---> e2e                      cart        Done
          [Details]                                checkout  After cart
                                                     e2e     After checkout

Agents   [Filter] [Sort]                         Agents [Filter] [Sort]
Agent         Parent          State              dark-mode      Waiting
dark-mode     -               Waiting            checkout-ui    Working
checkout-ui   Orchestrator    Working            Under Orchestrator

Compare [Choose agents] [Same prompt (3)]         Compare [Choose agents]
File          Claude    Codex     OpenCode       [Claude] [Codex] [OpenCode]
search.ts     +13       +8        +22            search.ts  +13
[Show diff]                                      [Show diff]
```

Only the selected body appears. Tasks reuses board columns and filters. Keep
all six states, use a column picker on phones. Put reason for waiting, report,
dependencies and allowed moves in Details. All moves have buttons. Keep drop
confirmation. A card's request link opens Inbox. Dependencies starts with the
outline on phones, with the same selection and detail actions on the graph.
Agents includes pinned workers and shows parentage even when sorted. Exclude
the lead already shown above. Compare starts with group suggestions and an open
picker when no ids were supplied. Choose two to four, retain the same file when
switching agents on phones. No automatic choice of winner.

### Agent
```text
storefront / checkout-ui  Working    [Actions]    [storefront]        [Actions]
branch  mh/checkout-ui   Claude Code   7m         checkout-ui          Working
Chat Timeline Terminal Review Tests Preview       Chat Timeline Terminal Review
Files Environment                                 Tests Preview Files Environment
```

Use one row of eight links when they fit, otherwise two rows of four, in the
same order. Keep labels visible, including on phones. Show changed file and test
counts when space permits. Use the status words and icons even without colour.
Keep the title and switcher above one scrolling body. Each pair below replaces
that body. No + menu, free splits, hidden views, bottom More or panel toggle.
```text
Chat   [Find in chat]                             Chat          [Find]
You     Build checkout                            You   Build checkout
Agent   Running tests                             Agent Running tests
[2 queued] [Message...                ] [Queue]   [2 queued] [Message] [Queue]

Timeline    [Filter]                              Timeline [Filter]
10:21  Edited  [cart.ts]     [Review]             10:21 Edited cart.ts
10:22  Ran tests             [Tests]              [Review] [Tests]

Terminal [Agent v] [New shell] [Run command]      [Agent v] [Shell] [Run]
$ bun test                                        $ bun test
3 failed                                          3 failed
                                                  Esc Tab ^C < > Enter

Review  mh/checkout-ui  [Commit] [Publish]        Review [Branch] [Publish]
Files 1/2    | cart.ts             [Viewed]       [Files 1/2] cart.ts [Viewed]
 cart.ts     | - old                              - old
 styles.css  | + new    [Add note]                + new [Add note]
[History]    | [Send 2 notes]                     [History] [Send 2 notes]

Tests   [Run] [History]                           Tests [Run] [History]
3 failed  21 passed | empty cart                  3 failed 21 passed
empty cart          | Expected 0                  [empty cart v]
[Send failures]     | [Output]                    Expected 0 [Send failures]

Preview [Port 5173 v] [Pick] [Errors] [Capture]   [5173 v] [Pick] [Errors]
          page in preview frame                   [Capture]  page in frame
[Send selection to chat]                          [Send to chat]

Files   [Find file] | src/cart.ts  [Save]         [Files] src/cart.ts [Save]
 src                | 12  return total            12  return total
   cart.ts          | 13  }                       13  }

Environment   This machine     [Check again]      Environment [Check again]
CPU  Memory   Isolation   Network [2 blocked]     CPU Memory  Isolation
[Containers] [Devices] [Allowed hosts]            [2 blocked] [Containers]
Ports   5173     [Preview] [Open]                 5173 [Preview] [Open]
```

- Chat opens at the latest turn, with queue controls folded until needed. Retain
  scroll when reading earlier turns. Keep reports, search, templates and quoted
  context. If no transcript is available explain why and offer Terminal.
  Timeline links edits to the exact file or diff and runs to Tests.
- Terminal selects the latest agent terminal unless a shell or setup id was
  requested. Keep shell creation, close, replay, commands and phone keys. Leaving
  never closes a shell. A missing id offers the live list. No silent substitution
  when sending input. Keep the queue composer in Chat only.
- Review combines the branch line, changed file index, diff and line notes.
  Phone Files opens the index over the diff. History holds commits, checkpoints
  and restore. Preserve viewed fingerprints, truncation warnings and unsent notes.
  Refresh commits and diff after changes. Use the existing publish dialog for a
  person's own branch, show dirty work and target before confirmation. Keep push,
  pull request, feedback and update rules. A pending request replaces ordinary
  Publish with the decision above. Never infer consent from viewed files.
- Tests opens the last run, failures first. Keep history, rerun, output and send
  to agent. Preview starts with a port chooser unless a port was requested.
  Keep inspection, errors, capture, annotation and sending to Chat. With no
  listener offer a shell. Keep forwarding and database connections in Environment.
- Files starts with the tree. Pick a file to open CodeMirror. Keep unsaved buffers
  in memory by workspace and path across view changes, warn before unload and
  confirm discard. Environment absorbs the status bar and live controls. Label
  each change with its actual scope. Link defaults to Settings.
- Creating and removing show steps and logs. Error shows details and Retry.
  Stopped, archived and unreachable keep readable Chat and Tests where available.
  Explain unavailable views in place with Start, Bring back or See host. A running
  workspace whose agent ended offers Continue. Never replay a deferred action.

### Hosts & usage and Settings
```text
Hosts & usage [State] [Manage hosts]         Hosts & usage [Filter] [Sort]
Host ^       State     Agents                build-server   Offline
build-server Offline        2 [Inspect]      2 agents       [Inspect]
Plan         Used      Resets                OpenAI          100%
OpenAI       100%      15:00 [Logins]        Resets 15:00   [Logins]

Settings [Find a setting]                    Settings [Find a setting]
[Scope: Mindhead v] [Logins and keys v]      [Mindhead v] [Logins and keys v]
OpenAI    [Sign in again]                    OpenAI [Sign in again]
Git hosts [Add]                              Git hosts [Add]

Settings [Scope: storefront v]               Settings [storefront v]
Agent defaults   Host [This machine v]       Agent defaults
Test command     [bun test           ]       Host [This machine v]
Orchestrator     [3 at once v]               Test command [bun test]
```

Move footer meters and host warnings into two tables. Inspect opens that host's
settings card. Keep usage windows and unknown values. Settings replaces the second
sidebar with scope and section pickers. Mindhead includes General, Shortcuts,
Logins and keys, Skills, Templates, Hosts, Harnesses and Schedules. Project scope
shows the existing project form, including crew limits. Search across both scopes
and focus the setting. Keep add, check and removal confirmations. Show which changes
apply to future starts. Keep `levels.ts` inheritance and existing limits on resets.
A running agent's controls stay with that agent.

### New task and Find
```text
New task                         [Close]     New task          [Close]
[storefront v] [Agent | Orchestrator]        [storefront v]
[What should it do?                    ]     [Agent | Orchestrator]
[Template] [From issue]                      [What should it do?]
Claude Code on this machine, main [Change]   [Template] [From issue]
                                [Start]     [Change]          [Start]

Find an agent, command or setting [Close]    Find              [Close]
[checkout                              ]     [checkout             ]
Agents     checkout-ui       storefront      checkout-ui  storefront
Commands   Open Tests                        Open Tests
[Search conversations]                       [Search conversations]
```

These are dialogs over the current address, full screen on phones. Keep focus
inside and return it on cancel. Reuse Dialog for confirmations, login steps,
search hits and item details with title, body, Cancel and a named action stacked
at 390. New task shows the project and recipient. Default to the current
project, then last valid project. Show remembered choices as “Last used”, inherited
ones as “Project default” and temporary ones as “This task”. Change reveals host,
harnesses, models, network, containers, base and name as applicable. Keep issue
and template rules, blanks and draft on failure or a trip to Settings.
One success opens Chat. Several open Compare with up to four successful ids and
a link to all agents in the project. Name partial failures and never retry successes
automatically. An orchestrator goal uses orchestrator.begin and opens Tasks.
Say Send when addressing an existing lead. Without projects open first use.

Find keeps palette actions, settings search and conversation search. A hit opens
the correct terminal line or a bounded passage with the agent link. Commands use
the selected shell only when explicitly asked. Keep templates and port links.

## Keys and reading

- Mod means Command on Mac and Ctrl+Shift elsewhere. Mod K opens Find, Mod J
  New task, Mod period the next Inbox request in list order, wrapping once.
  Empty opens Inbox. Mod G opens Review. Ctrl backtick creates a shell.
  Retire split, panel, tree traversal and instant archive keys. Update Shortcuts.
- Tab and Shift+Tab reach navigation, skip to content, controls and row links.
  Arrows move within tab lists and choices, Home/End reach the ends, Enter
  activates. Escape closes the top layer. Route changes focus the heading or
  requested field. Keep focus on a tab when switching with keys.
- Dialogs take priority. Preserve local editor, graph, preview, queue, chat and
  diff keys. In xterm and CodeMirror let local input win, with F6 reserved to
  return to view navigation. Mark consumed xterm events with the existing
  mindhead flag. Keep phone keys and a visible way out of the preview frame.
- Keep theme.css, ui.tsx and ui/, status.ts and attention.ts. Use StatusBadge,
  StatusDot or StatusIcon with accessible words. Check focus in both themes,
  grayscale, reduced motion, long names and the phone keyboard. Bound untrusted
  text, keep quoting rules, sandbox and preview bridge. Retain connection loss,
  retry, cache alerts and toasts. Never announce every polling update.

## Build order and ownership

Stay on React 19. Leave src/server/api.ts, src/demo, store.ts, rpc, shared types,
tokens and dependencies alone. Paths below are relative to src/web. A component
owner owns its matching stylesheet too. Unlisted files stay. Tests live in
tests/unit. Merge step 0 once, then run 1 through 6 independently from that commit.

### 0. Make the frame and freeze the joins

Own main.tsx, shell.css, route.ts, nav.ts, views.ts, requests.ts, route.test.ts
and requests.test.ts. Mount the rail, drawer, keys, page slots and current dialogs.
Keep .shell and auth. Move VIEW_KINDS and ViewKind consumers in nav.ts, views.ts
and palette.tsx off layout.ts now (one import change in palette.tsx before handoff).
Keep ProjectView literals and helper exports. Add these contracts.
Types use shared AppState, Workspace, LoginInfo, Need from attention.ts and ReactElement
from React. Declarations describe exports in the files named in comments.

```ts
// route.ts
export type AgentView = "chat" | "timeline" | "terminal" | "review" |
  "tests" | "preview" | "files" | "environment"
export type ListPage = "agents" | "projects" | "hosts"
export type Query = Readonly<Record<string, string>>
export type Route =
  | { page: "home" }
  | { page: ListPage; query: Query }
  | { page: "inbox"; key?: string; query: Query }
  | { page: "workspace"; id: string; view?: AgentView; query: Query }
  | { page: "project"; id: string; view: ProjectView; ids: string[]; auto: boolean }
  | { page: "settings"; section: string; item?: string; spot?: string }
export declare function parseRoute(hash: string): Route
export declare function listPath(page: ListPage, query?: Query): string
export declare function inboxPath(key?: string, query?: Query): string
export declare function workspacePath(id: string, view?: AgentView, query?: Query): string
export declare function projectPath(id: string, view?: ProjectView, ids?: readonly string[]): string
// requests.ts
export type RequestRow = { key: string; w: Workspace; need: Need } |
  { key: string; login: LoginInfo }
export declare function requests(app: AppState): RequestRow[]
export declare function requestPath(row: RequestRow): string
// nav.ts
export declare function openTab(id: string, shown: Shown): void
export declare function newAgent(project?: string, mode?: "agent" | "orchestrator"): void
// agents.tsx, projects.tsx, hosts.tsx, inbox.tsx respectively
export declare function Agents(p: { query: Query }): ReactElement
export declare function Projects(p: { query: Query }): ReactElement
export declare function Hosts(p: { query: Query }): ReactElement
export declare function Inbox(p: { query: Query; selected?: string }): ReactElement
```

Seed these four modules with empty states. Keep Home(), WorkspaceView({w}),
ProjectPage({project,view}), SettingsView and Palette props. Read extra fields via
useRoute. Set auto only for a missing view. Resolve it in main. Extend StartDialog's existing props with optional
mode as above and pass it via mindhead:new detail {project,mode}. Keep Shown.
Map agent/terminal to terminal with optional terminal id, port to preview with port,
file to files with path and line, changes to review with path, others by name.
Encode once, validate positive lines and ports, never put drafts or secrets in URLs.
requestPath returns the terminal or review target where specified, else Inbox.
Replace pending delivery with a route-backed useShown adapter for the old workspace.
Test round trips, malformed links, owner deduplication and the five demo requests.
Capture the frame at both widths. No page redesign in this step.

### Parallel work

Each task runs `bun run typecheck` and `bun test --parallel tests/unit` alone.
Capture routes with scripts/shot.ts and dialogs in the demo at 1440x900 and 390x844,
light and dark, outside the repo. Check keyboard-only use, empty, loading, failed,
lost and long content, no page overflow. Preserve exports used by another task
until integration, including UsageFoot and useInChat. Each task owns its named tests.

1. **Overview and Agents.** Rewrite home.tsx, fill agents.tsx, add agent-list.ts
   and agent-list.test.ts. Keep organize.ts pin/archive helpers, timers.tsx and
   Welcome. Test count-to-filter equality, stable sort and archive restoration.
   Capture Overview and Agents. Back from a row restores its position.
2. **Inbox.** Fill inbox.tsx, adapt needs.tsx, answers.tsx, views/chat.tsx and
   views/chat/rows.tsx. Keep AnswerForm, PublishActs, Report, own login adoption
   and sign-in flows. Replace chat forms with links. Reduce Waiting to contextual
   information (own login and messages to other agents). Remove answersInChat and
   useInChat after integration. Update chat-web.test.tsx and add inbox.test.tsx.
   Test stale items, drafts, delegated publication and next focus. Capture Inbox
   and the dark-mode question. Answering once removes exactly one request.
3. **Projects.** Fill projects.tsx, rewrite project.tsx, adapt views/board.tsx,
   views/graph.tsx and views/compare.tsx. Keep board-model.ts and graph/compare
   models. Move task details from the old panel by reading its behaviour. Keep
   board menus, replace forms with links. Test pinned members, lead absence,
   pause and compare ids in projects.test.tsx, board.test.tsx and compare.test.tsx.
   Capture Projects and all four storefront views. A blocked task explains why.
4. **Agent.** Rewrite workspace.tsx, panel.tsx (Environment only), sidebar.tsx
   (keep tree, workspaceMenu, AskKind and RenameDialog for existing imports) and
   orchestrator.tsx (keep crew exports, delete TasksPanel). Move commit controls
   to changes.tsx and command helpers to terminal.tsx. Adapt files.tsx for drafts.
   Delete workbench.tsx, layout.ts and their obsolete styles. Ignore old layout
   preferences. Replace layout.test.ts with agent-view.test.tsx. Reuse xterm,
   code.ts, diff.ts, repo-view.tsx, checkpoints, ports, queue, search, dialogs
   and all view components. Test each target, missing terminals, stopped views
   and dirty buffers. Capture checkout's eight views, w_flaky and w_ota.
5. **Start and Find.** Adapt start.tsx and palette.tsx. Keep levels.ts, snippets,
   agent-settings.tsx and search.tsx. Test mode, project changes, partial success
   and command targets in launch.test.ts. Capture both dialogs in the live demo.
   A second launch distinguishes saved choices from inherited ones.
6. **Setup.** Fill hosts.tsx, rewrite settings.tsx navigation and usage.tsx
   presentation. Keep settings-index.ts, UsageMeters, AddProject, logins, skills
   and setting forms. Test aliases, scope, host focus and missing usage in
   setup.test.tsx. Capture Hosts, Logins and storefront defaults. Old deep links
   focus the right field and Back returns to the caller.

### Finish together

Remove the temporary useShown adapter, unused chat registration and its old test,
and any unused sidebar, usage footer and panel styles once imports are gone.
Repeat both commands and walk New task through Chat, Inbox, Tests, Preview, Review
and the publish confirmation in the demo. Verify Back and reload at each step.
Update INTERFACE.md, UI.md, DEVELOPING.md, shortcut references and README links.
Refresh their screenshots including the orchestrator, agent, Overview and ports.
The biggest risk is losing sight of live output while reviewing. Time a switch
from a failed test to its shell and back on both widths before adding any split.
