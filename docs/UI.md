# Working on the window

How [src/web](../src/web) is put together, for whoever adds to it. What it does for a
person is in [INTERFACE.md](INTERFACE.md).

- [The rules](#the-rules)
- [The frame](#the-frame) and [addresses](#addresses)
- [What needs somebody](#what-needs-somebody)
- [Overview](#overview)
- [An agent's page](#an-agents-page)
- [The keyboard](#the-keyboard)
- [Tokens](#tokens), [primitives](#primitives) and [the table](#the-table)
- [Settings](#settings)
- [Statuses](#statuses)
- [Words](#words)
- [Adding a tab or a page](#adding-a-tab-or-a-page), its [data in the demo](#data-in-the-demo), [checking it](#checking-a-view)
- [What is left](#what-is-left)

## The rules

1. Take a primitive from `ui.tsx`. If none fits, write it in your own file; if two files
   need it, it belongs in `src/web/ui/`.
2. A state is shown with `StatusDot`, `StatusBadge` or `StatusIcon`, and its tone and
   words come from `status.ts`. Nothing else picks a colour or an icon for a state.
3. Each component file has its stylesheet next to it and imports it. Only touch your own.
4. Lengths, corners, letter sizes and colours are variables from `theme.css`.
5. What comes out of a workspace (transcripts, test output, page content, file names) is
   untrusted. Render it as text, never as HTML, and bound its size before it gets into
   the page. See [core/untrusted.ts](../src/core/untrusted.ts).
6. No new runtime dependency without asking.
7. One place for each thing. Before something is shown a second time, the first gets a
   link. An agent's views are its tabs, and no menu lists them.
8. What needs somebody is worked out once, by `inboxOf()`, and answered in one form,
   `EntryView`. Everywhere else there is only the amber sign and a way to it.

## The frame

| Where | What is there |
| --- | --- |
| [main.tsx](../src/web/main.tsx) | the frame: which page an address gets, the shortcuts, the dialog for a new agent |
| [shell/nav.tsx](../src/web/shell/nav.tsx) | the six sections, "At hand" (`atHand()` in `organize.ts`), and `PhoneBar` |
| [pages/](../src/web/pages) | a file for each page: Overview (without a project `welcome.tsx`), Inbox, Usage, Agents, Projects, a project |
| [agent/](../src/web/agent) | an agent's page, the bar for what it needs, its menu, a file for each tab, the message box |
| [views/](../src/web/views) | the larger things in a tab: chat, timeline, tests, preview, board, graph, compare |
| [views.ts](../src/web/views.ts) | which tabs an agent and a project have: `AGENT_TAB`, `PROJECT_TAB` |
| [ui.tsx](../src/web/ui.tsx), [ui/](../src/web/ui) | primitives |

Every page is a `Level` with a `Header`: the way up, the state, the name, a word about it, and
at the right what can be done.

There are three sizes. Up to 760 px (`useNarrow()`) there is one thing at a time: the
sections are a bar at the bottom, the tabs of an agent or a project take that bar's place on
their pages, the way back replaces the way up, and a table's rows have two or three lines.
Below 1100 px the navigation is a rail of icons, and the conversation can't stay beside
another tab. From 1440 px it does so unless somebody turned it off. Other widths are asked
for with `useAtLeast(px)`.

## Addresses

All that is shown is in the address, so Back returns to it. No layout is stored.

| Address | |
| --- | --- |
| `#/` | Overview |
| `#/inbox/<key>` | the Inbox, at an entry |
| `#/usage` | how full each plan is, and which services orchestrators should prefer or spare |
| `#/agents/<filter>` | the table: `needs`, `working`, `finished`, `idle`, `pinned`, `archived`; without one, all |
| `#/projects` | the table of projects |
| `#/p/<id>/<tab>` | a project: overview (without a tab), `board`, `graph`, `issues/<number>`, `compare/<id>/<id>`, `settings/<spot>` |
| `#/w/<id>/<tab>` | an agent: conversation (without a tab), `tasks`, `changes/<path>`, `tests`, `preview/<port>`, `files/<path>:<line>`, `shell/<terminal>`, `environment` |
| `#/w/<id>/chat`, `terminal`, `timeline` | the conversation, read in that way |
| `#/w/<id>/chat/<time>/<words>` | the chat at what was said then, with these words marked |
| `#/settings/<page>/<spot>` | Settings, at a setting; the hosts are `#/settings/hosts`, and `#/hosts` from before leads there |

[route.ts](../src/web/route.ts) turns an address into a `Route` (`parseRoute`) and back
(`pathOf`). One that means nothing is Overview, a tab that isn't there is the first, and an
address from before leads to where that is now. What comes after the tab is `rest`, and only
the tab knows what it means. [nav.ts](../src/web/nav.ts) goes places, from anywhere:

```ts
openProject(projectId, "board");
openWorkspace(workspaceId);
openTab(workspaceId, { tab: "chat" });                       // also "timeline", "tests"; "agent" is its terminal
openTab(workspaceId, { tab: "chat", said: { at, words } });     // at a message, found by its time
openTab(workspaceId, { tab: "changes", path: "src/a.ts" });
openTab(workspaceId, { tab: "file", path: "src/a.ts", line: 12 });
openTab(workspaceId, { tab: "port", port: 5173 });           // and { tab: "terminal", terminal } for a shell
newAgent(projectId);                                         // the box for a new agent; with `true` after it, for several to compare
```

A link is better than a click where there can be one: ``href={`#${shownPath(id, shown)}`}``.

What isn't a place but something to do on an agent's page is an order
([orders.ts](../src/web/orders.ts)): `order(id, { do: "rename" })` opens the page if it isn't,
and the part that said `useOrders(id, act)` does it. It waits ten seconds for one, and is
forgotten then.

A hit of the conversation search is both: `placeOf()` ([search.tsx](../src/web/search.tsx)) has
its address, and the order has the hit, for when the place turns out not to have it. The chat
finds the message with `eventOf()` ([chat/found.ts](../src/web/views/chat/found.ts)) and says
`unshown` if it can't. The search isn't a place. Whoever leaves it for a hit leaves a note with
that entry of the browser's history, and `useLeft()` opens it again there.

## What needs somebody

[attention.ts](../src/web/attention.ts) knows what an agent waits for (`needsOf`).
[inbox.ts](../src/web/inbox.ts) makes one list of that, with logins and hosts in trouble, and
a second one of what has finished: `inboxOf(app, seen)` gives `{ needs, finished }`. The
number in the navigation, on Overview and in the window's title is the length of the first,
so they can't disagree. The table of agents counts agents, not entries, so its number can be
smaller.

- An entry is drawn by `EntryView` ([needs.tsx](../src/web/needs.tsx)), in the Inbox and in the
  bar on an agent's page ([ask-bar.tsx](../src/web/agent/ask-bar.tsx)). The forms in it are
  `AnswerForm`, `PublishActs` and `GotIt` ([answers.tsx](../src/web/answers.tsx)).
- Everywhere else says *that* something waits and never *how to answer*. The board's "Answer"
  is a link to the entry, and the chat shows a question as what was said.
- `entryOf()` finds the entry of an agent, or of a planned task that waits for an approval, and
  `entryLabel()` has the words of the link. The request is the orchestrator's, so the task's card
  stays in Planned, with the amber edge, and Needs you counts it once.
- Once an entry is settled the next one comes up, with the keyboard in it. `data-next` marks
  what gets it.
- An answer that was begun is a draft, so it can be gone on with in the other place.
- A new kind of thing to wait for: a `Need` in `needsOf()`, what it looks like in
  `EntryView`, a fixture in the demo, and a test in `tests/unit`.

## Overview

[pages/overview.tsx](../src/web/pages/overview.tsx) only draws. What is counted, in which
order the projects come, which are folded, which agents a card shows, what holds a project
up and the room of each host come from [overview.ts](../src/web/overview.ts), without React,
with their tests in `tests/unit/overview-model.test.ts`.

- It says *that* something waits, fails or runs short, and each thing is a link to its place:
  an agent, the Inbox entry, the board, the graph, Hosts or Usage. Nothing is answered or
  changed here, but for the box for a new task.
- An agent's sentence is `summaryIn()`, as in the table. An orchestrator's would be the
  numbers that the bar has, so its goal stands there.
- Why a task waits is `waitOf()` of [shared/waiting.ts](../src/shared/waiting.ts), and
  `waitsFor()` has the words: the same on the board, in the graph, in the Tasks tab and in
  `mindhead tasks`. `holdupsOf()` follows it to the task that is really in the way.
- Each part of the bar has the tone of `taskLook()`, its sign and a pattern of its own. The bar
  is an image to a screen reader, with `PlanBar.words` as its text.
- A card has room for `MOST_AGENTS`; a larger number makes 15 projects a long way to scroll.
- `StartBox` takes `folded` for the one line. It opens with the focus, and stays open.

## An agent's page

[agent/page.tsx](../src/web/agent/page.tsx) has the header, the facts, the bar, the tabs, and
the conversation beside them. It reads once what several tabs need, and each tab gets it:

```ts
interface TabProps { w: Workspace; rest: string[]; visit: number; repo: Repo; blocked: { list: Blocked[]; look(): void } }
```

`visit` goes up each time somebody is sent there, also to where they are already, so that a
line comes into view again. `repo` is the diff, the commits and what was viewed.

- What can be done with an agent is in `useAgentMenu()` ([menu.tsx](../src/web/agent/menu.tsx)),
  the same on its page, in the table and on the board. Put its `dialog` into the page.
- A tab with `away` in `AGENT_TAB` can be read while the agent doesn't run. For the others
  [away.tsx](../src/web/agent/away.tsx) says that it has to be started. The button for that is
  in the header only.
- Publishing is in Changes only.

## The keyboard

All keys go to the terminal, but for Mindhead's own. Those are with ⌘, or Ctrl and Shift:
`isMod(e)` says so, and `shortcut(e, run)` does it, unless a dialog or a menu lies over the
page (`covered()`). Both are in [ui/keys.ts](../src/web/ui/keys.ts). A new one also gets a line
under Shortcuts in `settings.tsx` and in [INTERFACE.md](INTERFACE.md#shortcuts).
While a previewed page has the keyboard, only those in `PREVIEW_KEYS`
([shared/preview.ts](../src/shared/preview.ts)) work; what may be one of them is said there.

⌘; goes from one part of the page to the next, since Tab belongs to the terminal. A part says
so with `data-part="content"` ([parts.ts](../src/web/parts.ts)). A page that opens gives the
keyboard to its first part (`enterPage()`), an agent's page to the answer, else the message
box, else the terminal. On a phone nothing is focused by itself.

## Tokens

At the top of [theme.css](../src/web/theme.css), with what they are for.

| | |
| --- | --- |
| Room | `--space-1` to `--space-6`: 4, 8, 12, 16, 24, 32 px |
| Corners | `--radius-s` what one presses, `--radius-m` a box, `--radius-l` what stands on its own |
| Letters | `--size-xs` 11, `--size-s` 12, `--size-m` 13 (text), `--size-l` 14 (headings), `--size-write` 15, `--size-xl` 17 (a page's title) |
| Surfaces | `--frame` around, `--work` where the work is, `--raise` above it, `--field` to type in |
| Lines, rows | `--line`, `--line-strong`; `--hover`, `--select` |
| Text | `--text`, `--dim` second to it, `--faint` third |

Colour means something. **Amber**: it is up to you, somebody waits or something soon runs
out. **Blue**: where you are, the one main action, and what is going on by itself.
**Green and red**: added and removed, passed and failed. Anything with `data-tone="…"` has
that tone's colour in `--tone`, for the edge of a card or a line of a graph:

```css
.board-card { border-left: 2px solid var(--tone); }
```

## Primitives

All from `./ui.tsx` (`../ui.tsx` in `views/`), which gathers `src/web/ui/`.

### Pages and tabs

```tsx
<Level header={<Header look={look} title="api" note="Working for 5m"><Button icon={Plus}>New agent</Button></Header>}>…</Level>
<Page>…</Page>                          // a column that scrolls; `wide` for a wider one
<PageHead title="Hosts" actions={<Button icon={Plus}>Add a host</Button>}>Machines agents run on.</PageHead>
<Toolbar><span className="grow">3 files</span><IconButton icon={RotateCw} label="Reload" /></Toolbar>
<Tabs label="Results" value={tab} onChange={setTab} items={[{ value: "failed", label: "Failed", count: 2, tone: "failed" }, { value: "all", label: "All" }]} />
```

`Tabs` has the roles and the arrow keys. With an `href` on every item they are links. A
button in a `Header` whose words are in a `<span>` and that has the class `can-shrink`
loses the words where there is no room; give it an `aria-label`.

### Parts

```tsx
<Section title="Commits" side={<span className="muted">3</span>}>…</Section>          // folds, for a tab
<Group title="Models"><Row label="Default" note="For new agents"><Switch … /></Row></Group>  // settings
<Card look={look} title="this machine" note="Where Mindhead runs" actions={…}>…</Card>
<List><ListRow look={look} title="api" note="Add an endpoint" side={<time>5m</time>} href="#/w/w_1" /></List>
<Field label="Name" hint="Its branch keeps the name it has."><input /></Field>
```

A `ListRow` is a link or a button as a whole, so with `href` or `onClick` nothing in its
`side` may be pressed.

### Nothing there, or something to know

```tsx
<Empty title="No tests yet" action={<Button>Run them</Button>}>They show up here after the first run.</Empty>
<Hint>None on this branch yet.</Hint>                     // the same in one line, in a section
<Loading>Reading the changes</Loading>
<Banner tone="needs" icon={IdCard} actions={<Button kind="primary">Sign in</Button>}><p>Codex isn't signed in.</p></Banner>
<Notice tone="failed">That address doesn't answer.</Notice>   // in a form or on a card
<Guard><MyView /></Guard>                                 // what fails in there doesn't take the window with it
```

### Small things

```tsx
<StatusDot look={look} />  <StatusIcon look={look} />  <StatusBadge look={look} />  <StatusSign tone="done" />
<PullIcon pr={w.pr} />
<PinMark />                // by the name of a pinned agent
<Badge>opus</Badge>        // a word that isn't a state
<Count n={2} label="2 queued" />
<Kbd>{keyName("K")}</Kbd>
```

A box to type in with a list below it that the arrows go through is a combobox
(`ui/combobox.tsx`): the keyboard stays in the box, and a screen reader is told which row is
chosen. `useCombobox` gives the box, the list and each row their attributes and has the keys,
`OptionGroup` names the rows under a heading, and `Said` says how much was found. The list
holds nothing but groups and rows; what else there is to read goes beside it. The search and
the conversation search are made of these, and `Menu` with a box to search in is one too.

```tsx
const box = useCombobox("fruit-list", found.map((f) => f.id));
<input {...box.field} onKeyDown={(e) => box.onKeyDown(e, (i) => pick(found[i]))} />
<Said>{query && plural(found.length, "hit")}</Said>
<div {...box.list} aria-label="Fruit">{found.map((f, i) => <button key={f.id} {...box.option(i)} onClick={() => pick(f)}>{f.name}</button>)}</div>
```

And `Button`, `Act` (a button that shows it is at it), `IconButton`, `Menu`,
`MenuList`, `Choice`, `Pick` (what opens a menu and shows what is picked), `Segmented`,
`Switch`, `Dialog`, `Confirm`, `Spinner`, `Resizer`.

`Segmented` is a radio group. Give a setting `follow`: the group is then one stop for Tab and the
arrow keys pick, as radio groups do. Without it they only move along and Space picks, which is for
a pick that takes the keyboard elsewhere.

### Looking through models

[ModelMenu](../src/web/models.tsx) and [AllowedModels](../src/web/allowed.tsx) add one
entry per service in `ModelChoices.browse`. Only opening the [dialog](../src/web/catalog.tsx)
asks for `models.catalog` for that project and harness. Search and sort the whole answer
for the chosen service, then draw 60 rows, and 60 more with each **Show more**. Descriptions belong to the service.
Show them as plain text in `<q>` after removing control characters.

In the demo, open New agent, Change, Model, then **All 84 models of OpenRouter**.
The key leaves 63. In Claude Code, check that the warning about other makers is there.
With **Choose providers** ticked, picking a model opens its providers. Shift+Enter
does the same without the tick. Only then ask for `models.endpoints`. Escape takes
you back to the same search. Try OpenCode and tick two providers in reverse order.
The numbers follow the ticks. Provider names and quantizations are quoted plain text.
The search box has the keyboard. Check that ↓ reads one model and Enter picks it.
In storefront's settings under **Only these models**, Enter changes the tick and leaves
the list open. The active row and a tick are different things. Tab to **Picked only**
to check the ticks, then Escape should return to the harness's button.

## The table

Many things of one kind, to sort and to go to. It comes from `ui/table.tsx` and not from
`ui.tsx`, since it remembers its order and needs the store for that.

```tsx
<Table label="Projects" rows={projects} keyOf={(p) => p.id} href={(p) => `#${projectPath(p.id)}`} stored="projects" columns={[
  { id: "name", label: "Name", cell: (p) => p.name, sort: (a, b) => a.name.localeCompare(b.name), phone: "title" },
  { id: "branch", label: "Branch", cell: (p) => p.defaultBranch, width: "10rem" },
]} empty={<Empty title="No projects yet" />} />
```

- The first column is the link of its row, so there can't be a button in it.
- `phone` says where a column is on a phone: `title`, `note` or `side`. Without it, it isn't.
- `stored` is the name its order is kept under. `picked` and `onPick` give rows a box to tick.
- Agents are always an `AgentsTable` ([pages/agents.tsx](../src/web/pages/agents.tsx)); `hide`
  leaves out columns that would say the same in every row.

## Settings

Every setting has one place, and a level it holds for:

| Level | Place | What |
| --- | --- | --- |
| Mindhead | `#/settings/<page>` | this window, logins and keys, SSH keys, harnesses, hosts, skills, templates, schedules |
| Mindhead | `#/usage` | which services orchestrators prefer or spare, next to how full each is |
| A project | `#/p/<id>/settings` | what its new agents start with, their workspace, its orchestrator |
| This agent | the box it is started from, later the model at its message box, and Environment | the same, for this one only |

The nearer level wins: agent before project before Mindhead. [levels.ts](../src/web/levels.ts)
works that out and says where a value is from (`Held<T>`); nothing else should. What is the
same as the project's isn't stored for an agent, so it follows when the project changes.

- Another place that offers a setting uses the same control, says whom it is for, and links
  to the place: `settingPath(projectId, "network")`. The controls are in
  [agent-settings.tsx](../src/web/agent-settings.tsx): `AgentRows`, `CrewRows`, `AtOnce`,
  `ProjectsPick`, and `networkName` for the words.
- A new setting is a `Setting` with a `spot`, and one line in
  [settings-index.ts](../src/web/settings-index.ts), so that the search finds it and
  `#/settings/<page>/<spot>` leads to it, or `#/p/<id>/settings/<spot>` for a project's.
  A test checks that the two match.
- What few people need goes into `Rare`, whose note says what is set in there.
- An address that was there once keeps leading somewhere: `MOVED`.

## Statuses

Nine tones, each with a shape of its own, so that nobody needs the colours:

| Tone | Sign | Means |
| --- | --- | --- |
| `working` | turning ring | something is going on |
| `needs` | amber disc with ! | it waits for you |
| `held` | ring with two bars | it waits for somebody else, or something |
| `next` | dashed ring | its turn hasn't come |
| `done` | green disc with a tick | finished or passed, and worth a look |
| `ready` | green ring | fine, and nothing is going on |
| `stopped` | grey square outline | not running, not wanted, not set up |
| `failed` | red square with a cross | it went wrong, or was turned away |
| `unknown` | ring with ? | can't be told right now |

One function for each kind of thing, in [status.ts](../src/web/status.ts). Each gives a
`Look`: `{ tone, label }`.

| Thing | Function | |
| --- | --- | --- |
| Workspace | `workspaceLook(status)` | building, working → `working`; waiting → `needs`; held → `held`; done, ready, stopped, failed as they are; lost → `unknown` |
| Task | `taskLook(task, status?, wait?)` | waiting → by what it waits for: only room → `next`, "Next"; you → `needs`, "Waiting"; a host or a service → `held`, "Blocked"; anything else → `held`, "Waiting"; running → what its agent is; review → `held`; done, failed; dropped → `stopped` |
| Test, test run | `testLook(result)` | passed → `done`; failed; running → `working`; skipped → `stopped`; pending → `next`; anything else → `unknown` |
| Host | `hostLook(host)` | online → `ready`; connecting → `working`; offline → `failed`; `failedStarts(host)` has the words for starts that failed there |
| Login | `loginLook(login)` | needs a new sign-in → `needs`; signed in or a key → `ready`; else `stopped` |
| Sign-in under way | `roomLook(room)` | making → `working`; open → `needs`; done, failed |
| Plan or key | `usageLook(usage)` | limited → `failed`; nearly used up → `needs`; ok → `ready`; else `unknown` |
| Isolation, one check | `auditLook(audit)`, `checkLook(ok)` | `done`, `failed`; not checked → `unknown` |
| Terminal | `terminalLook(terminal)` | nothing while it runs; ended → `stopped`; an exit code → `failed` |
| Step of a start | `stepLook(step)` | todo → `next`; doing → `working`; done, failed |
| Device | `deviceLook(device)` | free → `ready`; in use → `working`; not there → `stopped`; a problem → `failed` |
| Pull request | `pullLook(pr)` | open → `ready`; merged → `done`; closed → `stopped`; drawn by `PullIcon` |

A workspace's status also depends on what this browser has looked at. In a view, take it
from `useStatus()`, and a task's from `useTaskLook()`. Whatever waits for a person makes it
`needs`: [attention.ts](../src/web/attention.ts) knows what does, and `summaryIn()` has the
sentence for it. Neither is worked out anywhere else. Something new gets a function in
`status.ts` and a test in `tests/unit/status.test.ts`, not a new tone.

A dot has its label for screen readers. Give it `quiet` if the same words stand next to it.

## Words

What the text there does, and new text should:

- Plain and short. "Nothing has changed since the branch started.", not "No data".
- Buttons say what happens: "Start", "Bring back", "Give it". No "OK", no "Submit".
- Sentence case, also in headings and buttons. Labels have no full stop, sentences do.
- An empty place says what will be there and what brings it. An error says what went wrong
  and what can be done, in that order. No exclamation marks, no "please", no "oops".
- One word per thing: agent, orchestrator, project, host, harness, login, task, section,
  tab, table, Inbox. "Workspace" only where the container matters and not who works in it.
- "Remove" for what is gone from Mindhead, "Delete" for a secret or file, "Archive" to put away.
- Short times are `ago()`: "5m", "2h". Numbers with words are `plural(2, "agent")`.
- An icon without words has a `label`, which is also its tooltip. Shortcuts are written with
  `keyName()`, the few with Ctrl alone with `ctrlName()`. A key that only works inside of one
  view is written as it is, in a `Kbd`.
- Comments in the code say why, in the same plain words.

## Adding a tab or a page

**A tab of an agent**: its name in `AGENT_TABS` (`route.ts`) and its entry in `AGENT_TAB`
(`views.ts`): label, note, icon, `View`, and if it has them `away` and `count`. The component is
a file in `agent/` and takes `TabProps`. The page, the bar on a phone and the search follow
from those. On a phone the first four are in the bar and the others under More.

**A tab of a project**: the same with `PROJECT_TABS` and `PROJECT_TAB`. The component takes
`{ projectId }`.

**A page**: a kind of `Route`, with its address in `parseRoute()` and `pathOf()`, a test of both
in `tests/unit/route.test.ts`, a file in `pages/`, and its line in `main.tsx`. A new section also needs a
place in `shell/nav.tsx` and in the search (`palette.tsx`). Think twice: there are six.

A view fills the room it gets, scrolls by itself, and is only there while it is in front:
what should outlast that goes into `useStored`. Its root element has a class with its name,
and every rule in its stylesheet starts with that class. The stylesheets are bundled in the
order they are imported, the primitives' first, so a view's own rules win. Don't name a
class `terminal`: xterm.js uses that.

[views/kit.ts](../src/web/views/kit.ts) has what views share:

```tsx
const p = useProject(projectId);             // { project, agents, lead, tasks }, or undefined
const status = useStatus();                  // status(w) → { status, look }
const taskLook = useTaskLook();              // taskLook(task) → look
const { data, error, reload } = usePolled(w.id, () => rpc("activity.list", { id: w.id }));
const say = useSay(w);                       // the message box's way to talk to an agent
if (await say.send(text)) setText("");       // sent now or lined up: say.label says which it will be
```

`say.send` goes through the queue, so nothing is typed over an agent that is at work. What
is typed at once all the same goes through `typeInto()` ([at-prompt.tsx](../src/web/at-prompt.tsx)):
while the agent waits at a prompt in its terminal the server refuses, and it asks first.

What is typed and not sent is in [drafts.ts](../src/web/drafts.ts), not in the box: a map by
key (`message <workspaceId>`, `answer <id>`), read with `useDraft(key)`. So it is still
there after another tab or agent was in front, until a reload. A new box that somebody
writes more than a word in should use it, and clear it with `clearDraft(key, sent)`, which
keeps what was added while it was being sent. To put something into an agent's message box
for the person to go on writing, call `addToMessage(workspaceId, text)`
([agent/composer.tsx](../src/web/agent/composer.tsx)); it says `false` when no box is in the
page, and the box has the text once it is shown. The chat's `insertIntoComposer()` opens the
chat then.

What a page, a test or a file says goes into a message only through `quoted()` or
`block()` of [quote.ts](../src/web/quote.ts), with `dataFrom()` said once.

A tool in the toolbar of the preview (picking an element, errors, a screenshot) is a
component in a file of its own that takes `ToolProps`. Import it in `preview.tsx` and add
it to `TOOLS` there, one line each.

## Data in the demo

Every method the window calls needs an answer in `src/demo/api.ts`, and a test checks that.
[DEVELOPING.md](DEVELOPING.md) says how. Put longer data in a file of its own, as
`src/demo/activity.ts` does, and make it awkward: a long name, an empty list, a failure,
something that is still running. The projects are `p_shop` (an orchestrator, tasks in every
state, three agents at the same search, two of which edited the same file), `p_atlas` and `p_fw` (an
orchestrator that is idle and can be reset, no issues); `w_checkout` has a queue and a
shell, `w_email` failed, `w_flaky` is stopped and has a queue, `w_ota` can't be reached.

## Checking a view

```sh
bun run scripts/shot.ts '#/p/p_shop/board' board.png --width 1440 --height 900 --theme dark
bun run scripts/shot.ts '#/p/p_shop/board' board-phone.png --width 390 --height 844 --theme light
```

1. Both themes, wide and at 390 px. Nothing may be wider than the phone.
2. The keyboard alone: everything can be reached with Tab, what has the focus can be seen,
   Escape closes. Tabs, menus and lists of choices go by arrow keys.
3. `prefers-reduced-motion`: nothing moves. A stylesheet with an animation has the rule
   that stops it.
4. In greys: can the states still be told apart?
5. Empty, loading, failed, and very long names.
6. `bun run typecheck` and `bun test --parallel tests/unit`.

The list of the conversation search has no address, and its rows have rules of two
stylesheets, so look at them after a change to either: ⌘K, "Search conversations", a word
with hits, at 1440 and at 390 px in both themes. The time of a hit is whole, and its passage
ends after at most three whole lines. Then take a hit, and in the agent press Ctrl+F and Enter:
the demo's `w_checkout` has "Euro", `w_metrics` has a long chat, and `w_search_claude` has a note
with "accents" that no chat shows.

### Listening to the search with a screen reader

Ten minutes, with `bun run dev --demo`. Do it once with VoiceOver and Safari (⌘F5 starts it),
once with NVDA and Firefox, once with NVDA and Chrome. "Search" is ⌘K on a Mac and
Ctrl+Shift+K elsewhere, or the Search button in the navigation.

1. **The chosen hit.** Search, then ↓ a few times. Each row is read by its name and its
   note, one row, never the whole list. Press Enter on "Search conversations", type `theme`,
   and ↓ again: each hit is read with who said it and its words.
2. **Its group.** Before typing in the search, ↓ from "Go to" into "Agents": the group's name
   is said as you enter it. In the conversation search, the group is the agent's name. (With
   words typed, the search lists the best first, without groups.)
3. **The count.** Type `theme` in both. The count is said once the typing pauses, after the
   chosen row, and not for the letters on the way; not again for a letter that changes nothing. Clear the field and press Enter.
   There is no count. The main search opens Overview, and the conversation search stays open.
4. **"Search conversations for …"** In the search, type `theme` and press ↑ once: that row
   is read, and Enter opens the conversation search with the word.
5. **Where you are afterwards.** Put the keyboard on a link, open the search, press Escape:
   you are on the link again. Search `light theme` or `dark theme`, use the arrows to select
   the theme command if needed, and press Enter. Focus returns to the link again. In the
   conversation search, find `remember the choice` and press Enter: the chat opens and the
   message is read. Then open the agent `dark-mode`, press ⌘F or Ctrl+F, type `theme` and
   press Enter three times: each time the number, who said it and the words are said. Escape
   returns you to where you were.

Write down for each pair what was said where it differs.

## What is left

For settings:

- The list of hosts agents may reach that holds for every project is only in
  `config.json` ([CONFIGURATION.md](CONFIGURATION.md)). The window can't show or change it.
- An orchestrator's harness, how many agents it runs at once and how many it starts before
  a pause can't go back to Mindhead's own default once they were picked, only to the same value.
