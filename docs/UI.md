# Working on the window

> **This still describes the old frame.** The window was rebuilt after
> [REBUILD.md](REBUILD.md): the sidebar, the splits, the panel at the side and
> the status line are gone, and `layout.ts`, `workbench.tsx`, `workspace.tsx`,
> `panel.tsx` and `sidebar.tsx` with them. Where the two differ, REBUILD.md is
> right. The rules here for looks, words, states and keys still hold. Task 8 of
> it writes this document anew.

How [src/web](../src/web) is put together, for whoever adds to it. What it does for a
person is in [INTERFACE.md](INTERFACE.md).

- [The rules](#the-rules)
- [Three levels](#three-levels)
- [Tokens](#tokens) and [primitives](#primitives)
- [Settings](#settings)
- [Statuses](#statuses)
- [Words](#words)
- [Adding a view](#adding-a-view), its [data in the demo](#data-in-the-demo), [checking it](#checking-a-view)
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

## Three levels

| Level | Address | What is there | File |
| --- | --- | --- | --- |
| Mindhead | `#/`, `#/settings/…` | the list of agents, Home, Settings | `sidebar.tsx`, `home.tsx`, `settings.tsx` |
| A project | `#/p/<id>/<view>` | `agents` (first), `board`, `graph`, `compare` | `project.tsx` |
| An agent | `#/w/<id>` | tabs in the middle, side panel at the right | `workspace.tsx`, `workbench.tsx`, `panel.tsx` |

A project and an agent start with the same `Header`: the way up, the state, the name, a
word about it, and at the right what can be done. Below 760 px (`useNarrow()`) there is
one thing at a time: the way back replaces the way up, and an agent's tabs become the bar
at the bottom, with the less needed ones under More.

`route.ts` turns an address into a `Route` and has the paths. `nav.ts` goes places:

```ts
openProject(projectId, "board");
openWorkspace(workspaceId);
openTab(workspaceId, { tab: "chat" });                       // also "timeline", "tests", "agent"
openTab(workspaceId, { tab: "changes", path: "src/a.ts" });  // also port, terminal
openTab(workspaceId, { tab: "file", path: "src/a.ts", line: 12 });
newAgent(projectId);                                         // the box for a new agent
```

`openTab` works from anywhere. If the workspace isn't open yet, it opens, and the tab
follows once its page is ready. On a phone it shows the same thing there. One that isn't
running has no tabs, only its chat and its test results.

An agent's views are opened with the "…" menu in its header, the + menu of the tabs and the
palette. There is one tab of each. The chat opens in the place of the agent's terminal, the
others beside it. Layouts are stored for each workspace; `restore()` in `layout.ts` reads
them, and leaves out tabs of a kind it doesn't know. A new kind of tab has to be added
there, and to `Tab`.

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

### Pages and panels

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
<Section title="Commits" side={<span className="muted">3</span>}>…</Section>          // folds, for panels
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
<Hint>None on this branch yet.</Hint>                     // the same in one line, in a panel
<Loading>Reading the changes</Loading>
<Banner tone="needs" icon={IdCard} actions={<Button kind="primary">Sign in</Button>}><p>Codex isn't signed in.</p></Banner>
<Notice tone="failed">That address doesn't answer.</Notice>   // in a form or on a card
<Guard><MyView /></Guard>                                 // what fails in there doesn't take the window with it
```

### Small things

```tsx
<StatusDot look={look} />  <StatusIcon look={look} />  <StatusBadge look={look} />  <StatusSign tone="done" />
<PullIcon pr={w.pr} />
<Badge>opus</Badge>        // a word that isn't a state
<Count n={2} label="2 queued" />
<Kbd>{keyName("K")}</Kbd>
```

And as before: `Button`, `Act` (a button that shows it is at it), `IconButton`, `Menu`,
`MenuList`, `Choice`, `Pick` (what opens a menu and shows what is picked), `Segmented`,
`Switch`, `Dialog`, `Confirm`, `Spinner`, `Resizer`.

## Settings

Every setting has one home, and a level it holds for:

| Level | Home | What |
| --- | --- | --- |
| Mindhead | `#/settings/<page>` | this window, logins and keys, skills, templates, hosts, harnesses, schedules |
| A project | `#/settings/projects/<id>` | what its new agents start with, their workspace, its orchestrator |
| This agent | the box it is started from, later its status bar and Environment | the same, for this one only |

The nearer level wins: agent before project before Mindhead. [levels.ts](../src/web/levels.ts)
works that out and says where a value is from (`Held<T>`); nothing else should. What is the
same as the project's isn't stored for an agent, so it follows when the project changes.

- Another place that offers a setting uses the same control, says whom it is for, and links
  to the home: `settingPath(projectId, "network")`. The controls are in
  [agent-settings.tsx](../src/web/agent-settings.tsx): `AgentRows`, `CrewRows`, `AtOnce`,
  `ProjectsPick`, and `networkName` for the words.
- A new setting is a `Setting` with a `spot`, and one line in
  [settings-index.ts](../src/web/settings-index.ts), so that the search finds it and
  `#/settings/<page>/<spot>` leads to it. A test checks that the two match.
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
| Task | `taskLook(task, status?)` | waiting → `next`; running → what its agent is; review → `held`; done, failed; dropped → `stopped` |
| Test, test run | `testLook(result)` | passed → `done`; failed; running → `working`; skipped → `stopped`; pending → `next`; anything else → `unknown` |
| Host | `hostLook(host)` | online → `ready`; connecting → `working`; offline → `failed` |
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
`needs`: [attention.ts](../src/web/attention.ts) knows what does, and `summary()` has the
sentence for it. Neither is worked out anywhere else, and what answers it is in
[answers.tsx](../src/web/answers.tsx): `AnswerForm`, `PublishActs` and `GotIt` are the same
below an agent's header, on Home, in the chat and on a board card. A view that shows a
question's form calls `answersInChat()` while it is in front, and what would show the same
form beside it asks `useInChat(workspaceId)` and leaves it out. Something new gets a function in
`status.ts` and a test in `tests/unit/status.test.ts`, not a new tone.

A dot has its label for screen readers. Give it `quiet` if the same words stand next to it.

## Words

What the text there does, and new text should:

- Plain and short. "Nothing has changed since the branch started.", not "No data".
- Buttons say what happens: "Start", "Bring back", "Give it". No "OK", no "Submit".
- Sentence case, also in headings and buttons. Labels have no full stop, sentences do.
- An empty place says what will be there and what brings it. An error says what went wrong
  and what can be done, in that order. No exclamation marks, no "please", no "oops".
- One word per thing: agent, orchestrator, project, host, harness, login, task, tab, side
  panel. "Workspace" only where the container matters and not who works in it.
- "Remove" for what is gone from Mindhead, "Delete" for a secret or file, "Archive" to put away.
- Short times are `ago()`: "5m", "2h". Numbers with words are `plural(2, "agent")`.
- An icon without words has a `label`, which is also its tooltip. Shortcuts are written with
  `keyName()`, the few with Ctrl alone with `ctrlName()`. A key that only works inside of one
  view is written as it is, in a `Kbd`.
- Comments in the code say why, in the same plain words.

## Adding a view

The views and where they are:

| File in `src/web/views/` | Component | Where |
| --- | --- | --- |
| `chat.tsx`, `timeline.tsx`, `tests.tsx` | `Chat`, `Timeline`, `Tests` with `{ w }` | tab of an agent |
| `board.tsx`, `graph.tsx`, `compare.tsx` | `Board`, `Graph`, `Compare` with `{ projectId }` | page of a project |
| `preview.tsx` | `Preview` with `{ w, port }` | tab of an agent |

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

`say.send` goes through the queue, so nothing is typed over an agent that is at work.

What is typed and not sent is in [drafts.ts](../src/web/drafts.ts), not in the box: a map by
key (`message <workspaceId>`, `answer <id>`), read with `useDraft(key)`. So it is still
there after another tab or agent was in front, until a reload. A new box that somebody
writes more than a word in should use it, and clear it with `clearDraft(key, sent)`, which
keeps what was added while it was being sent. To put something into an agent's message box
for the person to go on writing, call `addToMessage(workspaceId, text)`
([queue.tsx](../src/web/queue.tsx)); it says `false` when no box is in the page, and the box
has the text once it is shown. The chat's `insertIntoComposer()` opens the chat then.

What a page, a test or a file says goes into a message only through `quoted()` or
`block()` of [quote.ts](../src/web/quote.ts), with `dataFrom()` said once.

A tool in the toolbar of the preview (picking an element, errors, a screenshot) is a
component in a file of its own that takes `ToolProps`. Import it in `preview.tsx` and add
it to `TOOLS` there, one line each.

One more view for an agent: its kind in `VIEW_KINDS` (`layout.ts`) and its entry in
`AGENT_VIEWS` (`views.ts`). For a project: `PROJECT_VIEWS` (`route.ts`) and `PROJECT_PAGES`.
The header, menus, palette and phone follow from those; on a phone it is under More if it
is in `REST` in `workspace.tsx`.

## Data in the demo

Every method the window calls needs an answer in `src/demo/api.ts`, and a test checks that.
[DEVELOPING.md](DEVELOPING.md) says how. Put longer data in a file of its own, as
`src/demo/activity.ts` does, and make it awkward: a long name, an empty list, a failure,
something that is still running. The projects are `p_shop` (an orchestrator, tasks in every
state, three agents at the same search), `p_atlas` and `p_fw`; `w_checkout` has a queue and a
shell, `w_email` failed, `w_flaky` is stopped, `w_ota` can't be reached.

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

## What is left

What the overhaul found and the foundation didn't change.

For **settings**:

- The list of hosts agents may reach that holds for every project is only in
  `config.json` ([CONFIGURATION.md](CONFIGURATION.md)). The window can't show or change it.
- An orchestrator's harness and how many agents it runs at once can't go back to
  Mindhead's own default once they were picked, only to the same value.

For **ux-workspace** (workspace, panel, sidebar, home, orchestrator, queue, timers, changes,
files, checkpoints, ports, repo-view, search, terminal):

- Changes are a tab, a panel tab and the Review button; files a tab and a panel tab.
- "Needs you" is on Home, in the sidebar and in banners, each in its own way.
- A sidebar row has up to seven things in it. `.ws`, `.task-row`, `.file-row`, `.commit-row`,
  `.box-row`, `.net-row` and `.port-row` are rows of their own that could be `ListRow`.
- `.lost` and toasts are notices of their own. `.side-list .none` in the sidebar is close
  to a `Hint`.
