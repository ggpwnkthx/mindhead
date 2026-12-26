# Rebuilding the window

A proposal. The colours, the primitives and the status language ([UI.md](UI.md)) are new and stay, and so does
the server API. What changes is the structure: where things are, and how one gets from one to the next.

## What the owner asked for

> This project has outgrown its existing UI/UX. It needs a complete rebuild that feels more intuitive.

> The server API can stay since it works well already. We can keep using React, but a more dashboard/admin like
> UI might be more intuitive.

I read "dashboard/admin" as: a fixed navigation with named sections; a first page of counts that lead somewhere;
lists as tables one can sort and filter; a page for each thing, with a path back and tabs that are always in the
same place; one thing on the page at a time. Today's window is an editor's: a tree, a workbench of tabs and
splits, a side panel, a status bar.

Where I don't follow it, and why:

- **The Inbox is a queue, not a table.** One answers from top to bottom; there is nothing to sort.
- **A short list of agents stays under the navigation.** One goes back and forth between a few running agents
  all day, and through a table that would be two steps each time.
- **The conversation can stay beside another tab.** Telling an agent what to change while reading its changes is
  the main work here. It is one switch and one fixed split.
- **The terminal, the diff and the graph fill the page.** They don't go into cards.
- **No charts, no widgets to arrange.** Every figure on Overview leads to its list.

## 1. What is unintuitive today

Seen in the demo at 1440 × 900, 1000 × 800 and 390 × 844.

| What | Where |
| --- | --- |
| "Needs you" has three forms: cards on Home, an amber button and second lines in the list, a banner on the agent. A board card has the form as well. They disagree: the list says "4 agents need you" while Home shows five things, since a login counts only there. A host that is offline with agents on it is in neither | `home.tsx`, `sidebar.tsx`, `needs.tsx`, `views/board.tsx` |
| On a phone there is no Home once there is a project: `#/` shows the list alone. What waits can only be stepped through, never seen together | `main.tsx`, the last line of `page` |
| Two boxes on one agent: "Your answer" at the top, "Message the agent" at the bottom. While it asks, which one it reads isn't clear | `#/w/w_dark` |
| Chat, Timeline and Tests are behind "…", behind "+" and in ⌘K, and nowhere in sight. Whoever doesn't open a menu never learns that they exist | `workspace.tsx` `agentMenu`, `workbench.tsx` |
| Changes are a tab, a side panel tab, a Review button, a menu entry and a + entry. Files are a side panel tab and tabs. The commit box is only in the side panel, the notes only in the tab | `panel.tsx`, `workbench.tsx`, `changes.tsx` |
| Free splits: each agent looks different, as it was left. Finding the tests means finding where they were put last time | `layout.ts` |
| Chat and terminal are the same conversation, but look like two unrelated tabs | `layout.ts` `openView` |
| A row in the list has up to seven things: sign, name, cache timer, queue count, pull request, state with time, second line. Below are usage, hosts, Settings and an icon for a project | `sidebar.tsx` `Row` |
| The whole list is on every page. With 17 agents it is longer than the window, and a project further down is out of sight | every screenshot |
| The list can't be sorted or filtered. "Which agents failed" or "what runs on build-server" has no answer outside the board | `sidebar.tsx` |
| A project's Agents page repeats the list, and leaves out pinned agents: 8 there, while the board also has dark-mode | `project.tsx` `inProject` |
| The orchestrator is a row among the agents it leads. Its page has the tasks; the project's page has the board, the graph and a button to the orchestrator. Overseeing one goal means going between the two | `orchestrator.tsx`, `project.tsx` |
| Starting an orchestrator, or several agents to compare, is hidden under "Change" in the box | `start.tsx` |
| Compare opens empty, with a button to choose. The agents one was just looking at can't be picked from their list | `views/compare.tsx` |
| Three places for settings, and a project's are in the app's Settings, away from the project | `settings.tsx` |
| At 1000 px the terminal has 400 px and the status bar is cut off. A stopped agent has two Start buttons | `workspace.tsx` |

## 2. The new structure

### Navigation

Six sections, always there, always in this order. Everything else is a page inside of one.

```
┌────────────────────┐  Overview   what is going on, and the box for the next task
│ ⌕ Search        ⌘K │  Inbox      everything that waits for you, and what has finished
│ + New agent     ⌘J │  Agents     the table of all of them
│                    │  Projects   the table; a project has its tasks, board, graph, settings
│ ▦ Overview         │  Hosts and usage   machines, and how full each plan is
│ ✉ Inbox          6 │  Settings   what holds for every project
│ ◐ Agents           │
│ ▤ Projects         │  AT HAND: the pinned agents, those that need you or are at work, and the one
│ ▥ Hosts and usage  │  that is open. Eight at most, then "All 17 agents". A row is its sign and its
│ ⚙ Settings         │  name; the project is in the tooltip. The order is the server's, so that rows
│ AT HAND            │  don't jump when a state changes.
│ ! dark-mode        │
│ ◐ metrics          │  At 208 px it is fixed. Between 760 and 1100 px it is a rail of icons with
│ ◐ checkout-ui  …   │  the count at Inbox, and without "At hand".
│   All 17 agents    │
└────────────────────┘
```

On a phone the sections are a bar at the bottom: Overview, Inbox, Agents, Projects, More (Hosts and usage,
Settings, Search). On an agent's or a project's page the same bar has that page's tabs, and the arrow at the top
left leads back to the table.

### Addresses

| Address | Page | Before |
| --- | --- | --- |
| `#/` | Overview | Home |
| `#/inbox`, `#/inbox/<key>` | Inbox, at that entry | parts of Home, the banners |
| `#/agents`, `#/agents/<filter>` | Agents: `needs`, `working`, `finished`, `idle`, `archived` | the list on the left |
| `#/projects` | Projects; `#/settings/projects/new` leads here, with the box to add one | the list's headings, a part of Home |
| `#/p/<id>` | a project's Overview | `#/p/<id>/agents`, which still leads here |
| `#/p/<id>/board`, `/graph`, `/compare/<id>/<id>` | the same views | unchanged |
| `#/p/<id>/settings/<setting>` | the project's settings | `#/settings/projects/<id>/<setting>`, still leads here |
| `#/w/<id>` | an agent: its conversation | unchanged |
| `#/w/<id>/chat`, `/terminal`, `/timeline` | the conversation, read that way | a tab without an address |
| `#/w/<id>/changes/<path>` | Changes, at that file | tab, side panel |
| `#/w/<id>/tests`, `/environment`, `/tasks` | those tabs; Tasks is an orchestrator's | tab, side panel |
| `#/w/<id>/files/<path>:<line>` | Files, at that line | tabs, side panel |
| `#/w/<id>/preview/<port>`, `/shell/<terminal>` | that port, that shell | tabs |
| `#/hosts`, `#/usage` | Hosts and usage | `#/settings/hosts`, still leads here; a dialog |
| `#/settings/<page>/<setting>` | Settings | unchanged; `shortcuts` is now a place on General |

An address says all of what is shown. No layout is stored. An unknown address is Overview, and an unknown tab is
the first. `<path>` is one part, encoded, so its slashes and colons are safe.

The wireframes leave out the navigation. The phone is at the right. Round brackets: what is chosen.

### Overview

Replaces Home. First: four counts, each a link into its list. Then the box for the next task, since that is what
one comes here for on a calm day. Then who is at work, the projects, and only those plans and hosts that need
watching. What needs you is not repeated here.

```
Overview                                                             │ Overview                +
┌─────────────┐┌─────────────┐┌─────────────┐┌─────────────┐         │ [! 6 need you] [◐ 7 work]
│! 6 need you ││◐ 7 at work  ││✓ 3 finished ││○ 3 idle     │         │ [✓ 3 finished] [○ 3 idle]
└─────────────┘└─────────────┘└─────────────┘└─────────────┘         │ (One) Several Orchestr.
┌────────────────────────────────────────────────────────────┐       │ ┌───────────────────────┐
│ (One agent)  Several to compare  Orchestrator              │       │ │ What should the agent │
│ What should the agent do?                                  │       │ │ do?           [Start] │
│ [storefront v] [Templates v] [From issue v]        [Start] │       │ └───────────────────────┘
│ > Claude Code, on this machine, allowlist           Change │       │ At work
└────────────────────────────────────────────────────────────┘       │  ◐ search-codex       3m
At work                                        All agents >          │    Add product search
 ◐ search-codex  storefront  Add product search    +24    3m         │ Projects
 ◐ checkout-ui   storefront  Build the checkout    +13    7m         │  storefront      ! 2  ◐ 4
Projects                                                             │ ─────────────────────────
 storefront   ! 2  ◐ 4   Orchestrator: 2 at work, 5 next             │ Ovw Inbox6 Agt Proj More
 atlas-api    ! 2  ◐ 2                                               │
Worth watching   ✗ OpenAI limited until 11:21                        │
```

Without a project, Overview is the four steps of setting up, as Home is now.

### Inbox

New. The one list of what waits for a person: questions, requests to publish, sign-ins, paused orchestrators,
failed starts and setups, logins in trouble, and offline hosts that agents need. Below, what has finished.
Choosing an entry shows it with what one needs to decide, and the answer is given there. The next one then comes
up by itself.

```
Inbox                                                                │ Inbox                   6
 Needs you 6                 │ dark-mode   storefront         2m     │ ! dark-mode            2m
 ! dark-mode              2m │ It asks you                           │   Should the theme fol…
   Should the theme follow … │ Should the theme follow the           │ ! order-pagination    12m
 ! order-pagination      12m │ system setting until someone          │   Wants to publish: Pa…
   Wants to publish: Page …  │ picks one?                            │ ! token-auth           6m
 ! token-auth             6m │ ┌─────────────────────────────┐       │   Not signed in
   Not signed in             │ │ Your answer                 │       │ ─────────────────────────
 ✗ email-receipts            │ └─────────────────────────────┘       │  then, one of them:
   No space left on device   │                       [Answer]        │ < dark-mode        1 of 6
 ! OpenAI                    │ Its task                              │ It asks you
   Needs a new sign-in       │ Add a dark theme with a switch        │ Should the theme follow
 ✗ build-server              │ in the header.                        │ the system setting …?
   Offline, 1 agent on it    │ 2 files +8        Open agent >        │ [Your answer            ]
 Finished 3                  │                                       │                  [Answer]
 ✓ search-claude          9m │                                       │ 2 files +8   Open agent >
```

A request to publish shows its title, text, branch and the changed files with their counts; "Read the changes"
opens the Changes tab, where it can be published as well. A finished one shows its last message, tests and
counts, with "Read the changes" and "Got it".

### Agents

Replaces the list on the left. One table for all agents, or as Overview and a project's page use it, for some. A
column's name sorts by it. Tick two to four of one project, and "Compare" appears; tick any, and "Stop" and
"Archive" do.

```
Agents                                            [+ New agent]      │ Agents                  +
(All 17) Needs you 4  At work 7  Finished 3  Idle 3  Archived 1      │ [All 17 v]  [Sort: Time v]
[Find          ] [Project v] [Harness v] [Host v]                    │ [Find                   ]
2 ticked   [Compare]  [Stop]  [Archive]                              │ ! dark-mode            2m
☐   Name             Project     Doing         Changes Tests Time    │   Should the theme fol…
☐ ! dark-mode        storefront  Should the …       +8  ✗     2m     │   storefront           +8
☑ ✓ search-claude    storefront  Search is in      +16  ✓     9m     │ ✓ search-claude        9m
☑ ✓ search-opencode  storefront  Added a sma…       +4       31m     │   Search is in. Every …
☐ ◐ rate-limit       atlas-api   Send the re…                        │   storefront          +16
    and Harness, Host, Pull request, Queue where there is room       │ [Select]
```

The queue count, the pull request and the cache timer that were in the list are columns here where there is
room, and always on the agent's page. The row's "…" has the agent's menu.

### Projects

```
Projects                                        [+ Add a project]    │ Projects                +
 Name              Agents       Goal                      Branch     │ storefront       ! 2  ◐ 4
 storefront        ! 2  ◐ 4     2 at work, 5 next         main       │   2 at work, 5 next
 atlas-api         ! 2  ◐ 2     No orchestrator           main       │ atlas-api        ! 2  ◐ 2
 sensor-firmware   ◐ 1  ✓ 1     No orchestrator           main       │ sensor-firmware  ◐ 1  ✓ 1
```

### A project

Tabs: Overview, Board, Graph, Compare, Settings. The orchestrator is at the head of the project, not in the
table below: what it aims for, how far it is, what it said last, and a box to tell it something. "Open" leads to
its own page, which has the Tasks tab. Pinned agents are in the table like the others.

```
Projects > storefront                              [+ New agent]     │ < storefront            +
(Overview)  Board  Graph  Compare  Settings                          │ ◐ Orchestrator         4m
┌ Orchestrator ───────────────────────────────────────────────┐      │ ▓▓░░░░░░░░  3 of 13 tasks
│ ◐ Working 4m      ▓▓▓░░░░░░░░░░  3 of 13 tasks done         │      │ 2 at work, 1 to check, 1…
│ 2 at work, 1 to check, 1 failed, 5 next                     │      │ [Tell it something      ]
│ "cart-service is merged. checkout-ui and payments are …"    │      │ [Open]  [Pause]
│ [Tell the orchestrator something               ]  [Queue]   │      │ Agents 8
│ [Open]  [Changes +11 −1]  [Pause]                           │      │ ◐ checkout-ui          7m
└─────────────────────────────────────────────────────────────┘      │   Build the checkout fo…
Agents 8                                                             │ ‖ payments            11m
 ◐ checkout-ui    Build the checkout form       +13   ✗    7m        │ ─────────────────────────
 ‖ payments       Should refunds be part of …    +8       11m        │ Ovw Board Graph Cmp More
```

Without an orchestrator that block is one line, "Nobody plans the work here", and a button that starts one.
**Board** and **Graph** are the views there are, full width:

```
Projects > storefront     Overview (Board) Graph Compare Settings    │ < storefront            +
Planned 5    Working 4     Needs you 2   To check 3    Done 5        │ Planned Working (Needs 2)
┌──────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────┐     │ ┌───────────────────────┐
│e2e-tests │ │checkout-ui│ │! dark-mode│ │inventory-…│ │cart-s…│     │ │! dark-mode         2m │
│After che…│ │+13     7m │ │  [Answer] │ │+4     18m │ │+120 2h│     │ │Should the …   [Answer]│
└──────────┘ └───────────┘ └───────────┘ └───────────┘ └───────┘     │ └───────────────────────┘
Projects > storefront     Overview Board (Graph) Compare Settings    │ Overview Board (Graph)
✓ db-schema ──> ✓ cart-service ──> ◐ checkout-ui ──> ◌ e2e-tests     │ ✓ cart-service
           └──> ‖ inventory-sync ──> ◌ reconcile-…    [- 100% + ]    │   ◐ checkout-ui
                                                                     │     ◌ e2e-tests
```

A card has its sign, name, one sentence, counts and time. The harness, host and model are in its details.
"Answer" goes to the Inbox at that entry; there is no form on the card. The Idle column is only there when
something is in it. On a phone, Graph starts as its outline. **Compare** starts with the best suggestion instead
of an empty page:

```
Projects > storefront     Overview Board Graph (Compare) Settings    │ < storefront
Add product search   [search-claude v] [codex v] [opencode v] [+]    │ [search-claude v] [codex v]
             search-claude    search-codex     search-opencode       │ Status    ✓ Done    ◐
Status       ✓ Done           ◐ Working        ✓ Done                │ Changes   +16       +24
Changes      +16              +24              +4                    │ Tests     ✓ passed  ◐
Tests        ✓ passed         ◐ running        none                  │           [Keep]    [Keep]
             [Keep this one]  [Keep this one]  [Keep this one]       │ two at a time
```

**Settings** is today's page of the project, unchanged, as a tab. On a phone it is one column.

### An agent

Everything about it is behind tabs that never move and never close. Under the name is one line of facts, instead
of the status bar; each leads to where it can be changed. At the right is at most one button for what comes next
in the agent's life (Start, Continue, Try again, Bring back, #42 for its pull request, Archive), and "…" with
what is done to the agent itself. That menu no longer has views. Of `nextStep()`, answering is the bar's, and
reviewing, publishing and pushing are the Changes tab's.

```
Agents > ! dark-mode   Needs you, 2m                           […]   │ < ! dark-mode       2m  …
storefront · this machine · mindhead/dark-mode · Allowlist           │ It asks you
┌──────────────────────────────────────────────────────────────┐     │ Should the theme follow
│! It asks you: Should the theme follow the system setting …?  │     │ the system setting …?
│  [Your answer                                     ] [Answer] │     │ [Your answer            ]
└──────────────────────────────────────────────────────────────┘     │                  [Answer]
(Conversation) Changes 2 Tests ✗ Preview Files Shell Environment 2   │ (Chat) Terminal  Timeline
(Chat) Terminal  Timeline                      [Find] [▯▯ Beside]    │ You
  You                                                                │   Add a dark theme with
    Add a dark theme with a switch in the header.                    │   a switch in the header.
  > Read 1 file, edited 2, ran bun test                              │ > 4 steps
  Claude Code                                                        │ [Say something else]
    Should the theme follow the system setting …?                    │ ─────────────────────────
[Say something else]                  Sonnet v     Cache 57:58       │ Conv Chg2 Tests Prev More
```

- **Conversation** is one thing with three ways to read it. Chat is the first for harnesses whose record
  Mindhead can read (Claude Code, Codex, Pi, Copilot CLI), the terminal for the others. What somebody picks is
  remembered in this browser, for all agents. If the harness asks something on its own screen, the terminal
  comes up.
- **The box to write in** is below Chat and Terminal, with the queue above it and the model and the cache timer
  beside it. While a question is open the answer box is the only box; "Say something else" brings the other one
  back.
- **Tasks** is second for an orchestrator, and only there: today's list, with Pause.
- **Not running**: the page has the same tabs. The Conversation tab says why, and shows the steps and the log,
  or what was said; Tests has the kept results. The others say "Start it to see this". Start is only in the
  header.

**Changes** is the one place for what it did to the code and for getting that out. The files at the left lead to
their diff. Commits and checkpoints are below them.

```
Conversation (Changes 2) Tests ✗ Preview Files Shell Environment 2   │ < ! dark-mode       2m  …
mindhead/dark-mode   1 commit, not published            [Publish]    │ mindhead/dark-m…[Publish]
1 of 2 viewed      Fold all   Wrap   (One column) Side by side       │ [2 files, 1 viewed v]
┌ Files ───────────┬────────────────────────────────────────────┐    │ header.ts     +4 ☐ Viewed
│ ☑ styles.css  +4 │ src/ui/header.ts             +4  ☐ Viewed  │    │ 12  export function hea…
│ ☐ header.ts   +4 │ 12   export function header() {            │    │ 13 +  const theme = pic…
│ [Commit message] │ 13 +   const theme = pick();               │    │ [Your note       ]  [Add]
│ [Commit all    ] │    ┌ Your note ──────────────── [Add] ┐    │    │ Commits 1               >
├ Commits 1 ───────┤    └──────────────────────────────────┘    │    │ Checkpoints 2           >
│ Add a dark theme │                                            │    │ 1 note             [Send]
├ Checkpoints 2 ───┼────────────────────────────────────────────┤    │ ─────────────────────────
│ After turn 08:58 │ 1 note [Add something for all of it] [Send]│    │ Conv Chg2 Tests Prev More
└──────────────────┴────────────────────────────────────────────┘    │
```

The other tabs:

```
Tests        [Run] bun test   ✗ 3 failed, 41 passed, 2 fixed         │ the same, one column
             ✗ failed first, each with its message and [Send]        │ [5173 vite v]      [Open]
Preview      [5173 vite v]  [Open]   Address   Pick  Errors 1        │ the page
             the page                                                │ the tree, then the file
Files        src/ui         │ src > ui > header.ts        [Save]     │
              header.ts •   │ 12  export function header() {         │ [Shell 1 v]
Shell        (Shell 1) setup ✗ [+]           [Saved commands v]      │ $ bun test
             $ bun test                                              │ Esc Tab ^C ↑ ↓ ← → ⏎
Environment  Network    2 blocked  registry.example.com  [Allow]     │ one section below another
             Isolation  All checks passed                            │ these three under More
             Containers, Hardware, Details                           │
```

- **Preview** starts with the ports, since they are the way to it; they leave Environment. With one port that
  serves pages, that page opens at once. A database has Connect instead.
- **Files** shows one file at a time, and Back goes to the one before. What was typed and not saved is kept, and
  marked in the tree.
- **Shell** has the shells and the setup terminal, one in front. Splitting them is gone.

**Conversation beside**: from 1100 px on, the switch "Beside" (⌘\\) keeps the conversation at the left, with its
box, while the other tabs show at the right. It is on at first from 1440 px and off below, remembered for the browser, and the line
between the two can be dragged.

```
 Conversation (Changes 2) Tests ✗ Preview Files Shell Environment 2    [▮▯ Beside]
┌ (Chat) Terminal  Timeline ──────┬ mindhead/dark-mode   1 commit        [Publish] ──┐
│  You: Add a dark theme …        │ header.ts +4 │  13 +  const theme = pick();      │
│ [Message the agent      ] [Send]│ 1 note  [Add something for all of it]  [Send]    │
```

### Hosts and usage

Two tabs. Hosts is today's settings page. Usage is today's dialog as a page.

```
Hosts and usage   (Hosts)  Usage                    [+ Add a host]   │ (Hosts)  Usage          +
 ○ this machine   Podman, 16 CPUs, 62 GB      16 agents       …      │ ○ this machine          …
 ✗ build-server   Offline: no route to host    1 agent        …      │   Podman, 16 agents
                                                                     │ ✗ build-server          …
Hosts and usage    Hosts  (Usage)                      [Ask again]   │   Offline: no route to …
 OpenAI      ✗ Limited   5-hour  ▓▓▓▓▓▓▓▓ 100%  starts over in 2h    │ OpenAI          ✗ Limited
 Anthropic   ○           5-hour  ▓▓▓▓▓░░░  62%  starts over in 2h    │ 5-hour  ▓▓▓▓▓▓▓▓     100%
```

### Settings

Only what holds for every project: General (with the shortcuts), Logins and keys, Harnesses, Skills, Templates,
Schedules. Projects have theirs in their own tab, hosts have their section, and what holds for one agent is on
its page. "Find a setting" still finds all of them.

```
Settings                                                             │ < Settings   [General v]
[Find a setting ] │ General                                          │ [Find a setting         ]
(General)         │ Theme                   (Dark) Light  System     │ Theme
 Logins and keys  │ Terminal text size                   13 px v     │      (Dark) Light  System
 Harnesses        │ Notifications                          ○ On      │ Terminal text size
 Skills           │ Shortcuts                                        │                   13 px v
 Templates        │   Search                                 ⌘K      │ Notifications        ○ On
 Schedules        │ A project's settings are on its page:            │ Shortcuts
                  │ storefront, atlas-api, sensor-firmware           │
```

### New agent, and Search

⌘J opens the box from Overview over any page, for the project one is in. Its three ways to start (one agent,
several to compare, an orchestrator) are in sight, no longer under "Change". ⌘K is as it is, with the sections
first, then the open agent's tabs, then agents and projects. On a phone the box fills the screen, and the search
is under More.

## 3. The rules

**Needs you.** It is worked out once, by `inboxOf()`, and answered in one form, `EntryView`.

1. The Inbox lists all of it. The count in the navigation, on Overview and in the window's title is the length
   of that list, so they can't disagree.
2. An agent's page has a bar for its own entries, below the header and on every tab. It is the same form as in
   the Inbox. With several, it shows the first and "1 of 2".
3. Everywhere else there is only the amber sign. A table, a board card and the chat say *that* something waits,
   never *how to answer*. The chat shows a question as what was said.
4. From a notice to the answer is one step: a count or the board's "Answer" goes to the Inbox entry; an agent's
   row goes to its page, with the bar; a browser notification goes to the agent. ⌘. goes to the next entry in
   the Inbox, or, on an agent's page, first to its own bar.
5. After an answer the next entry comes up, and the keyboard goes to it. An answer that was begun stays,
   wherever it is gone on with (`drafts.ts`).
6. What has finished isn't "needs you". It is a second list, without amber, and isn't counted.

**An agent's views.** Each has one tab, in one place, with an address. No menu lists them. What comes from
elsewhere (a file named in the chat, a failed test, a port) goes to an address, so Back returns to where one
was. A tab says in a count what is in it, coloured only for what is wrong.

**One place for each thing.** Before something is shown a second time, the first gets a link.

**The keyboard.** All keys go to the terminal except these. New or changed ones are marked.

| Keys (elsewhere: Ctrl+Shift) | |
| --- | --- |
| ⌘K, ⌘J, ⌘E, ⌘↑ ⌘↓ | search, new agent, archive, the agent above or below in "At hand" |
| ⌘. | the next thing in the Inbox (changed) |
| ⌘G | Changes; pressed there, back to the conversation (changed) |
| ⌘\\ | the conversation beside the other tabs (changed) |
| ⌘; | on to the next part of the page: navigation, tabs, content, message box (new) |
| ⌃\` | the Shell tab, with a new shell if there is none (changed) |
| ⌘F, ⌘B, ⌘Y, ⌘U, ⌘S, ⌘Enter | as now, in the chat, a preview, a file, a note. ⌘D goes, with the splits |

Without a modifier: arrows go along tabs and through the rows of a table or the Inbox, Enter opens, Space ticks,
`/` goes to the filter, Escape closes what lies over the page. ⌘; is needed because Tab belongs to the terminal:
it is the way out. When a page opens, the focus goes to its first tab or row, except on an agent's page: there
it goes to the answer, else the message box, else the terminal. On a phone nothing is focused by itself.

**Sizes.** Below 760 px: one column, bars at the bottom, a table's rows are two or three lines. From 760 to
1100: the navigation is a rail, no conversation beside. From 1100: everything.

**Words.** Section, tab, table, Inbox. "Side panel" and "Home" go from the window and the docs.

## 4. What stays, what is rewritten, what goes

In `src/web`. "Stays" allows for a changed import. New files are in the tasks below.

| | Files |
| --- | --- |
| Stay as they are | `store.ts` but for `Prefs`; `status.ts`, `levels.ts`, `diff.ts`, `code.ts`, `drafts.ts`, `format.ts`, `quote.ts`, `say.ts`, `base64.ts`, `preview-bridge.ts`, `theme.css`, `ui/` (a table is added); `terminal.tsx`, `checkpoints.tsx`, `repo.ts`, `repo-view.tsx`, `dialogs.tsx`, `models.tsx`, `devices.tsx`, `allowed.tsx`, `agent-settings.tsx`; `logins.tsx`, `sign-in.tsx`, `login-words.ts`, `skills*.ts(x)`, `snippets.tsx`; in `views/`: the chat's, the timeline's, the preview's and the graph's models and parts, `board-model.ts`, `compare/data.ts`, `kit.ts` |
| Stay, with a changed frame | `attention.ts` (its steps for the header), `changes.tsx` (files, commits and checkpoints come in), `files.tsx` (one file, drafts), `ports.tsx`, `queue.tsx` (becomes `agent/composer.tsx`), `search.tsx`, `orchestrator.tsx`, `views/*.tsx`, `timers.tsx`, `usage.tsx`, `start.tsx`, `palette.tsx`, `settings.tsx`, `settings-index.ts`, `organize.ts(x)` |
| Rewritten | `main.tsx`, `route.ts`, `nav.ts`, `views.ts`, `needs.tsx`, `answers.tsx` (without `answersInChat` and `useInChat`) |
| Deleted | `layout.ts`, `workbench.tsx`, `workspace.tsx`, `panel.tsx`, `sidebar.tsx`, `home.tsx`, `project.tsx`, their stylesheets, and `tests/unit/layout.test.ts` |

What a person loses: free splits, two shells side by side, several files open at once, the answer form on board
cards and in the chat, CPU and memory at the bottom of every agent (they are in Environment). Layouts that
browsers have stored are ignored.

Outside of `src/web`: nothing. No new method in the API and no new dependency. The demo has every state that is
needed; a test already checks that it answers each method the window calls.

## 5. The build plan

### Task 0: the foundation

One agent, before all others. It makes the seams, not the looks: every page is there, plainly, made of the
components there are now. The old frame goes here and not later, because it imports nearly everything: as long
as it stands, no part can change without it. Most of this is moving.

Owns: `main.tsx`, `shell.css`, `route.ts`, `nav.ts`, `orders.ts`, `inbox.ts`, `views.ts`, `store.ts`,
`agent/kit.ts`, `ui.tsx`, `ui/` with `ui/table.tsx`, `tests/unit/fake-store.ts`, `scripts/shot.ts`.

1. Write these, exactly:

```ts
// route.ts
export const AGENT_TABS = ["conversation", "tasks", "changes", "tests", "preview", "files", "shell", "environment"] as const;
export const READINGS = ["chat", "terminal", "timeline"] as const;
export const PROJECT_TABS = ["overview", "board", "graph", "compare", "settings"] as const;
export const AGENT_FILTERS = ["all", "needs", "working", "finished", "idle", "archived"] as const;
export type AgentTab = (typeof AGENT_TABS)[number]; export type Reading = (typeof READINGS)[number];
export type ProjectTab = (typeof PROJECT_TABS)[number]; export type AgentFilter = (typeof AGENT_FILTERS)[number];
export type Route =
  | { page: "overview" } | { page: "projects" } | { page: "hosts" } | { page: "usage" }
  | { page: "inbox"; item?: string } | { page: "agents"; filter: AgentFilter }
  | { page: "project"; id: string; tab: ProjectTab; rest: string[] }
  | { page: "workspace"; id: string; tab: AgentTab; reading?: Reading; rest: string[] }
  | { page: "settings"; section: string; item?: string };
export declare function parseRoute(hash: string): Route;            // decodes each part; never throws
export declare function pathOf(route: Route): string;               // the other way, each part encoded
export declare function placeIn(rest: string[]): { path: string; line?: number } | undefined;  // "src", "a.ts:12"
// nav.ts: openWorkspace, openProject, openTab(id, shown: Shown) and newAgent stay as they are called now
export declare function useVisit(): number;                         // goes up with each go(), also to the same address
// orders.ts: what the search and menus ask of an agent's page. Replaces the "mindhead…" window events
export type Order =
  | { do: "publish" | "rename" | "update" | "stop" | "remove" | "find" | "answer" }
  | { do: "template"; template: PromptTemplate["id"] } | { do: "command"; command: string; terminal?: string }
  | { do: "show"; hit: SearchHit };
export declare function order(workspaceId: string, what: Order): void;   // opens the agent; kept 10 s until its page is ready
export declare function useOrders(workspaceId: string, act: (what: Order) => boolean): void;   // false: not mine
// inbox.ts: plain data, no React
export type Entry =
  | { key: string; kind: "need"; w: Workspace; need: Need; at: number }
  | { key: string; kind: "login"; login: LoginInfo; trouble: string }
  | { key: string; kind: "host"; host: Host; agents: number }
  | { key: string; kind: "report"; w: Workspace; item: InboxItem; at: number }
  | { key: string; kind: "done"; w: Workspace; at: number };
export interface Inbox { needs: Entry[]; finished: Entry[] }
export declare function inboxOf(app: AppState, seen: Record<string, number>): Inbox;
export declare function after(entries: readonly Entry[], key: string | undefined): Entry | undefined;  // the next one, round
// agent/kit.ts: what the tabs of one agent share, read once by its page
export interface Repo { diff?: Diff; error?: string; commits?: Commit[]; unpublished?: number; viewed: ReturnType<typeof useViewed>; reload(): void }
export interface TabProps { w: Workspace; rest: string[]; visit: number; repo: Repo; blocked: { list: Blocked[]; look(): void } }
export declare function useRepo(w: Workspace): Repo;
// views.ts
export interface About { label: string; note: string; icon: LucideIcon }
export interface AgentTabInfo extends About {
  View: ComponentType<TabProps>; away?: true;                       // away: can be read while it doesn't run
  count?(p: Pick<TabProps, "w" | "repo" | "blocked">): { n: number; tone?: Tone } | undefined;
}
export declare const AGENT_TAB: Record<AgentTab, AgentTabInfo>;
export declare const PROJECT_TAB: Record<ProjectTab, About & { View: ComponentType<{ projectId: string }> }>;
// ui/table.tsx
export interface Column<T> { id: string; label: string; cell(row: T): ReactNode; sort?(a: T, b: T): number; width?: string; phone?: "title" | "note" | "side" }
export interface TableProps<T> {
  label: string; rows: T[]; columns: Column<T>[]; keyOf(row: T): string; href(row: T): string; look?(row: T): Look;
  stored?: string;                                                  // keeps the order somebody picked under this name
  picked?: ReadonlySet<string>; onPick?(keys: Set<string>): void; empty: ReactNode;   // picked: rows have a box to tick
}
export declare function Table<T>(props: TableProps<T>): ReactNode;
// Components that one task makes and another uses
export declare function AgentsTable(p: { agents: Workspace[]; hide?: ("project" | "harness" | "host")[]; stored?: string; picked?: ReadonlySet<string>; onPick?(ids: Set<string>): void; empty: ReactNode }): ReactNode;  // pages/agents.tsx
export declare function EntryView(p: { entry: Entry; whose: boolean; onDone?(): void }): ReactNode;   // needs.tsx
export declare function AskBar(p: { w: Workspace }): ReactNode;     // agent/ask-bar.tsx
export declare function Composer(p: { w: Workspace }): ReactNode;   // agent/composer.tsx
export declare function useAgentMenu(): { items(w: Workspace): Item[]; dialog: ReactNode };   // agent/menu.tsx: on any page, with what it asks first
```

2. Move, without changing, what several files take from a file that goes: `tree` to `organize.ts`;
   `workspaceMenu`, `RenameDialog` and `AskKind` to `agent/menu.tsx`; `useBlocked`, `useUsage` and the
   Environment part of `panel.tsx` to `agent/environment.tsx`; its Changes part to `agent/changes.tsx`;
   `NotRunning` and the steps to `agent/away.tsx`; `AddProject` to `pages/add-project.tsx`; the hosts and a
   project's settings to their files in `pages/`. Rename `queue.tsx` to `agent/composer.tsx`, and `MessageBox`
   in it to `Composer`. Take `answersInChat` and `useInChat` out of `answers.tsx`, the chat and its test: two
   later tasks would each need the other for that.
3. Make each file named in the tasks below, as plain as can be, so that nobody has to touch `views.ts` or
   `main.tsx` later. Delete the files that go.
4. `Prefs`: out go `sidebar`, `sidebarWidth`, `panel`, `panelWidth`, `panelTab`, `leadTab`; in come `reading?:
   Reading`, `beside?: boolean` (not set: on from 1440 px) and `besideWidth: number` (520).
5. `openTab(id, shown)` keeps its signature, so the views needn't change; it makes an address of what it is
   given. "agent" becomes `terminal`, "file" `files/<path>:<line>`, "port" `preview/<port>`.

Done when: every address in section 2, old ones included, shows a page without an error in the console;
`route.test.ts` has a case for each and for `pathOf(parseRoute(x))`; `inbox.test.ts` checks the demo's six
needs, their order, `after()` at the end of the list and with an entry that is gone; `table.test.tsx` checks
sorting, ticking and the roles; and the checks below pass.

### Tasks 1 to 7: at the same time

Each owns its files, with their stylesheets, and changes no others. What it needs from somebody else's file is
in the signatures above, or is exported today and keeps its name and signature until task 8. If one of those has
to change, it asks (`mindhead ask`).

| | Owns, in `src/web` | Tests it owns | Done when, besides the checks |
| --- | --- | --- | --- |
| **1. Overview and navigation**: the six sections, At hand, the rail, the phone's bar; counts; the start box with its three ways; setting up; ⌘K | `shell/nav.tsx`, `pages/overview.tsx`, `pages/welcome.tsx`, `start.tsx`, `palette.tsx`, `organize.ts`, `organize.tsx` | new `at-hand.test.ts`, `overview.test.tsx`; the window's part of `organize.test.ts` | At hand never has more than eight and keeps its order when a state changes. The count is that of `inboxOf()`. A task, a comparison and an orchestrator each start from the box with the keyboard alone, and an orchestrator without opening "Change" |
| **2. Inbox and answers**: the page, `EntryView`, the bar on an agent's page, what comes next after an answer | `pages/inbox.tsx`, `needs.tsx`, `answers.tsx`, `agent/ask-bar.tsx`, `attention.ts` | `attention.test.ts`; new `inbox-web.test.tsx` | In the demo all six needs are dealt with one after the other from the Inbox without the mouse. An answer that was begun there is in the agent's bar. No other file has an answer form |
| **3. The agent's page and its conversation**: header, facts, tabs, beside, not running; chat, terminal and timeline; the composer | `agent/page.tsx`, `agent/menu.tsx`, `agent/away.tsx`, `agent/conversation.tsx`, `agent/composer.tsx`, `say.ts`, `drafts.ts`, `terminal.tsx`, `search.tsx`, `timers.tsx`, `views/chat*`, `views/timeline*` | `chat.test.ts`, `chat-web.test.tsx`, `queue-web.test.tsx`, `timeline.test.tsx`; new `agent-page.test.tsx` | There is one box while a question is open. Chat, terminal and timeline have addresses, and Back works between them. ⌘; leaves the terminal. `w_flaky` has one Start button, `w_ota` and `w_email` say what is wrong |
| **4. Changes**: files, diff, notes, commit, commits, checkpoints and publishing in one tab | `agent/changes.tsx`, `changes.tsx`, `checkpoints.tsx`, `repo-view.tsx`, `repo.ts`, `dialogs.tsx`, `diff.ts`, `code.ts` | `repo-web.test.ts`, `web.test.ts`; new `changes-web.test.tsx` | From opening Changes to published without leaving the tab. `changes/<path>` goes to the file, also the second time (`visit`). A request to publish is in sight above the diff |
| **5. The other tabs**: Tests, Preview with ports, Files with drafts, Shell, Environment | `agent/preview.tsx`, `agent/files.tsx`, `agent/shell.tsx`, `agent/environment.tsx`, `ports.tsx`, `files.tsx`, `devices.tsx`, `views/tests*`, `views/preview*` | `tests-web.test.tsx`, `preview-view.test.tsx`, `preview-web.test.ts`, `shot.test.tsx`; new `files-web.test.tsx` | A file that was changed and not saved has the text after going to Tests and back. `files/<path>:<line>` marks the line. A setup that failed is in Shell. Saved commands run |
| **6. Agents and projects**: the two tables, a project's overview with its orchestrator, board, graph, compare, the Tasks tab | `pages/agents.tsx`, `pages/projects.tsx`, `pages/project.tsx`, `pages/add-project.tsx`, `agent/tasks.tsx`, `orchestrator.tsx`, `views/board*`, `views/graph*`, `views/compare*` | `board.test.tsx`, `graph.test.ts`, `compare.test.tsx`; new `agents-table.test.tsx` | Sorting and filters outlast a reload. Pinned agents are in their project's table. Two ticked agents open side by side in Compare. The board has no form |
| **7. Settings, hosts and usage**: fewer pages, a project's settings as its tab, Hosts and usage | `settings.tsx`, `settings-index.ts`, `pages/project-settings.tsx`, `pages/hosts.tsx`, `usage.tsx`, `agent-settings.tsx`, `levels.ts`, `logins.tsx`, `sign-in.tsx`, `login-words.ts`, `skills.tsx`, `skills-data.ts`, `snippets.tsx`, `models.tsx`, `allowed.tsx` | `settings-index.test.ts`, `agent-settings-web.test.tsx`, `levels.test.ts`, `skills-web.test.ts` | Each setting of `settings-index.ts` is found and led to at its new address, and at its old one. Usage has everything the dialog had |

Files that are in no row stay as they are; whoever needs a change there asks. Tasks 3 and 6 are the largest.

The checks, for every task:

1. `bun run typecheck` and `bun test --parallel tests/unit`.
2. `scripts/shot.ts` for each of its pages: 1440 × 900 and 390 × 844, dark and light, and one at 1000 × 800.
   Looked at, not only made. Nothing is wider than the phone. Each run starts its own demo, so a few can run at
   the same time.
3. With the keyboard alone: everything is reached, the focus can be seen, Escape closes.
4. The list under "Checking a view" in [UI.md](UI.md).

### Task 8: docs and pictures

After all are merged. One agent, which also goes through the whole window once, from an empty Mindhead to a
published branch, and mends what falls between two tasks.

- `docs/INTERFACE.md` by the six sections and the tabs. `docs/UI.md`: "Three levels", "Settings", "Adding a
  view", the table primitive; "What is left" for the window is done.
- What other documents say about the side panel, Home, "Change" and the "…" menu: ORCHESTRATION, WORKSPACES,
  USAGE, TEMPLATES, HARDWARE, LOGINS, GETTING-STARTED, README.
- The pictures in `docs/`, taken anew at their sizes, with one of the Inbox and one of Agents.
- This file goes; what is still true of it is in UI.md.

Done when `grep -rniE "side panel|status bar|\bhome\b" docs README.md` finds nothing that means the old window,
and every link and picture in the documents is there.

## Decided

Two proposals were written, by two models that didn't see each other's. They agreed on the six sections, the one
Inbox, the tables, the orchestrator at the head of its project, and fixed tabs with addresses. This is the one
that is built, with these changes:

1. **The conversation beside is on at first from 1440 px**, off below (`beside` starts as `undefined`, which
   means that). The other proposal named losing sight of the agent while reviewing as its biggest risk.
2. **The Inbox counts things to answer, not agents.** A login in trouble and an offline host with agents on it
   are one entry each. Opening an address never starts or answers anything by itself.
3. **A request to publish is decided where its changes are read**: the Inbox entry has Publish and Decline, and
   so has the Changes tab of the agent it is about, from the same `EntryView` parts. Nothing takes ticked files
   for consent.
4. **An answer that is being typed is never moved away from** when the state changes, and a new entry never
   replaces the one that is open.
5. Chat first, "At hand" with eight, and no free splits stay as proposed.

## After the foundation

Task 0 is merged. Where the code differs from the signatures below, the code is right:

- `Table` is imported from `ui/table.tsx`, not from `ui.tsx`. `AGENT_TAB.tasks` has no count. The Conversation
  tab reads its reading from `useRoute()`. `settingPath` still gives old addresses, which `parseRoute` leads on.
- There are more exports than listed: `placePart`, `shownPath`, `useNewAgent`, `filterOf`, `atHand`, `useVisits`,
  `useAtLeast`, `PhoneBar` (`shell/nav.tsx`), `startShell`, `useSpot`, `UsageWatch`, `SignIns` (`needs.tsx`),
  `useAgentMenu().ask`, and `parts.ts` for the parts of a page (`data-part`).
- Left for the tasks, each for the owner of the file: the answer form is still in the chat
  (`views/chat/rows.tsx`, task 3) and on board cards (`views/board.tsx`, task 6), and both go, for a link to the
  Inbox entry or nothing; a stopped agent has Start twice, in the header and in `agent/away.tsx` (task 3: only
  the header); tables can't be sorted on a phone (`ui/table.tsx` is nobody's: task 6 may change it, and only
  task 6); Settings still lists Hosts and each project in its own navigation (task 7: out); "Hosts and usage"
  is cut short in the phone's bar (task 1).

## Least sure of

1. **Chat first instead of the terminal.** It reads better and explains itself. But some know their harness by
   its own screen. It is one constant, and the last choice is remembered.
2. **The conversation beside is off at first.** That is the dashboard reading. If the owner mostly reviews while
   talking, it should be on from 1440 px; also one constant.
3. **"At hand".** A pure admin window wouldn't have it. Without it, ⌘↑ and ⌘↓ need another list to go by. Eight
   is a guess.
4. **No free splits.** The simplest rule, and the one that takes something away from people who use them. Two
   shells side by side would be the first thing to bring back, inside of Shell.
