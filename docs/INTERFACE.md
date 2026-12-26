# The window

The window has three levels.

| Level | What it shows | How to get there |
| --- | --- | --- |
| The app | [Home](#home), [settings](#settings) | the house at the top of the list on the left; Settings at its foot |
| A project | its agents, [board and graph](ORCHESTRATION.md#the-board-and-the-graph) of the tasks, [comparison](#comparing-agents) | click the project's name in the list |
| An agent | terminals, [chat](#chat), [timeline](#timeline), changes, [tests](#tests), files, [previews](#previews) | click the agent |

Whatever you were looking at has an address, so Back and Forward work. The search
(⌘K, Ctrl+Shift+K) goes to any of it, and does most things too: it opens an agent's
views, starts and stops it, runs your saved commands, sends a template, opens a port,
switches the theme. Type the name of a setting and it takes you to that setting.

## The list of agents

On the left are your agents, by project. An amber ! means one needs you: a question,
a request to publish, a sign-in. A green tick means it finished since you last looked.
A turning ring is at work, a ring with two bars waits for another agent, an open green
ring is ready for more, a grey square is stopped, a red cross has failed, and a ? can't
be reached. The same signs mean the same wherever you see them.

At the top, a button says how many need you and goes to the next one. Pinned agents
stay above the projects; the ones you archived wait at the foot of the list. See
[WORKSPACES.md](WORKSPACES.md#pinning-and-archiving). Right-click an agent, or use the
button that shows when you point at it, to publish, rename, stop, pin, archive or
remove it. The arrow before a project's name folds its list; agents that need you stay
in view. Below the list are how much of each plan is used up ([USAGE.md](USAGE.md))
and the hosts that are offline.

## Home

![Home: what needs an answer, with the answer box and the Publish button right there, the box for the next task, the agents at work, and the list of agents by project on the left](home.png)

Home is what needs you, and then everything else. Under "Needs you" you answer a
question, review or publish, and sign in without opening the agent. Below are the box
for the next task, the agents at work, the ones that finished with their reports, your
projects with a way into each of their views, and the hosts. Without a project, Home
lists the steps to set Mindhead up.

The box for the next task says in one line what the agent will start with. "Change"
opens it: one agent or an orchestrator, the harness and model, the host, the network,
containers, the branch to start from and a name. What you don't change comes from the
project's settings.

## A project

A project's page has its progress and four views:

- **Agents**: its agents as a tree, each with what it is doing and how much it changed.
- **Board**: every agent and every planned task as a card, in columns by what it
  needs. See [ORCHESTRATION.md](ORCHESTRATION.md#the-board-and-the-graph).
- **Graph**: the orchestrator's tasks and what waits for what.
- **Compare**: agents side by side. See [below](#comparing-agents).

At the top right are the orchestrator (or a button that starts one), the project's
settings and New agent.

## An agent

![An agent at work: its terminal with two messages lined up under it, its shell in a second tab, and on the right the changed files, commits and checkpoints](agent.png)

The header has the agent's name, what it is doing, and one button for the next thing to
do with it: Answer, Review, Publish, Sign in, Try again and so on. When its last test run
failed, is running or couldn't run, that stands next to it. The "…" menu has the rest:
Chat, Timeline, Tests and Changes, a search of this conversation, its open ports, its
pull request, and what you can do with the agent itself. Below the header is whatever
waits for you, with the answer box or the buttons.

In the middle are tabs: the agent's terminal, shells, Chat, Timeline, Tests, Changes,
files and previews. The + button adds a shell, one of the views, or a preview of a port
that something listens on. Files are opened from the side panel. Drag a tab to an edge
to split, or use the button at the end of the tabs. Every workspace remembers its layout.

At the bottom, the status bar has the host, the branch, the harness and model, the
isolation check, the network and what it turned away, the timers and the CPU and memory
in use.

On the right is the side panel:

- **Tasks**, for an orchestrator: what is at work, what is next and what is finished.
- **Changes**: the changed files, a commit button for what isn't committed, the commits,
  and the checkpoints, the moments the code can go back to. See
  [WORKSPACES.md](WORKSPACES.md#going-back).
- **Files**: the file tree.
- **Environment**: ports, the network, the isolation checks, containers and what they
  use, boards, and details of the workspace.

A file that is named together with a line, in the chat, at a failed test or in an
error's stack, opens at that line and marks it.

An agent that is stopped, archived or out of reach still has a Chat tab and a Tests tab,
with what Mindhead kept: what was said to it, its last words of each turn, and its test
results.

### The branch

At the top of Changes, and above an orchestrator's tasks, is the branch that's
checked out and how many commits it has of its own. If Git is at a commit
directly, it says “detached at” and gives the commit. Environment, under
Details, also shows the configured branch when it differs.

“Not published” means Mindhead has no record of a push from this workspace.
“Published as” gives the branch that has the current commit. In the commit list,
the Published line marks the commit Mindhead pushed. Commits above it are the
ones still to publish. “Merged” means the origin has the published work and
there are no newer commits to send. If the last push is known but the commit
list can't tell how much is new, the line gives the last published branch.

“Behind by” counts the commits the origin's main branch has gained since this
branch left it. The agent can use `mindhead sync` to fetch them, then merge them in.
The refresh button checks the changes, the origin and the pull request again.
If the origin can't be reached, the line shows when it was last checked.

### Reviewing changes

Review, or ⌘G (Ctrl+Shift+G), opens the changes: one column or side by side, with a box
per file to tick off what you have seen. Click a line, write a note, and send all notes
at once.

To take one change back, point at it and press Restore, at the top right of it; the
Tab key gets there too. Those lines go back to what they were before the agent
changed them, and the rest of the file stays as it is. Undo in the note that follows
brings them back. Nothing is committed for you: it is one more change in the
workspace, for the agent or for you to commit, and the agent isn't told. If the file
changed since you looked at it, nothing is touched.

## Chat

![An agent's chat: its answer with a list, code and a table, your message, the steps it took since, and its question with a box for the answer](chat.png)

The chat is the same conversation as in the terminal, laid out to read: what you, other
agents and Mindhead said to it, what it answered, and the steps it took in between.
Open it from the "…" menu, the + of the tabs or the search. It takes the place of the
terminal's tab group, and the message box stays below.

Steps are folded into a line each, or one line for several. Unfold one for the command,
its output or the edit. Its questions, requests to publish and reports are there as
well, and you answer them there. Point at a message, or select part of it, to copy it
or quote it in your own. ⌘F (Ctrl+F) searches the conversation.

The steps come from the harness's own record of the conversation, which Mindhead can
read for Claude Code, Codex, Pi and GitHub Copilot CLI. For the others, and for an agent
that isn't running, the chat says so and shows what Mindhead itself knows. When the agent
waits at a prompt in its terminal, it says that too, with a button to go there.

## Timeline

The timeline is the same history by turn: for each, how long it took, the commands,
the files edited, the test runs and the questions, and whether something failed. Open a
turn for its events. A bar above jumps to a time, a box filters by words, "Filters" by
kind or to errors only, and "Files touched" lists every file and shows what happened to
it. From a checkpoint in it you can restore the code.

## Talking to an agent while it works

Under the agent's terminal is a message box. Enter sends at once when the agent
is idle; when it is at work the button says **Queue** instead, and the message
waits. It goes in when the agent has finished the turn it is in: it has to have
started on it and come back to idle, so a model that thinks for a while isn't
talked over. One message per turn, each after the last. Shift+Enter is a new line.

What you have written and not sent stays in the box while you look at other tabs and
other agents, until you reload the window. The same goes for an answer you have begun.

What waits is listed above the box. There you can edit a message, drag it or use
Alt+↑ and Alt+↓ to move it, send one now (which interrupts, if the agent is at
work), remove it, pause the queue, or clear it. A small number in the list on the
left shows how many messages wait for an agent.

The queue holds, and says why, while the agent waits in its terminal or for an
answer from you or another agent, isn't signed in, or its workspace is stopped.
Mindhead's own messages to an agent (news for an orchestrator, answers) go in
one at a time with yours, whoever has waited longest first. What another agent
sends it, review notes and a goal for an orchestrator go in at once, as
`mindhead say` does, and the queue waits out the turn they start, as well.

Nothing of it is lost when Mindhead or the workspace restarts, or when the
laptop is closed and `mindhead serve` runs elsewhere. Archiving an agent keeps
what is lined up for it, paused: nothing is typed into it when it is started
again, until you resume its queue.

```sh
mindhead say api "run the tests again"        # typed now, whatever the agent is doing
mindhead say api --queue "then update the docs"   # lined up; it goes in when the turn is over
mindhead queue                                # what is lined up for every agent, and why it waits
mindhead queue add api "and then the changelog"
mindhead queue api                            # the same, for one agent
mindhead queue move api 3 1                   # put the third message first
mindhead queue edit api 1 "update the README instead"
mindhead queue now api 2                      # send the second one at once
mindhead queue rm api 2
mindhead queue pause api                      # nothing more goes out until "resume"
mindhead queue clear api
```

Typing straight into the terminal is unchanged.

What you type again and again can be kept: prompts with blanks to fill in, and
shell commands for a workspace. Templates are in the box for a new agent, in the
message box under an agent and in the search; commands are in the search and in a
menu at the end of the tabs. See [TEMPLATES.md](TEMPLATES.md).

## Previews

A port that serves web pages can be shown next to the agent: pick it under + of the
tabs, or "Preview" in the port's menu under Environment. Above the page are back,
forward, reload, the path, a button for a browser tab of its own, and the size of the
page: as large as there is room, or a phone's, a tablet's or a desktop's. Previews work
when you look from the machine Mindhead runs on.

To do this, Mindhead adds a script of its own to the pages the preview shows. The port
itself, and a browser tab of it, are untouched. If the script couldn't get into a page,
the preview says that the tools are off and offers to try again. What the tools report
comes from a page the agent wrote, so read it before you send it.

- **Pick an element** (⌘B, Ctrl+Shift+B). Click it, or move with the arrow keys and
  press Enter; Escape stops. Each pick is a card with a picture, the selector, the
  component and source file if the page tells them, and a box for what should be
  different. Send up to ten to the agent at once; "What the agent gets" shows the message.
- **Errors.** A count of the page's uncaught errors, rejected promises, console errors
  and failed requests. Open it for the stacks, and send one or all of them. "Tell the
  agent about new errors" sends them by itself: only while the preview is in front, the
  agent is idle and nothing is lined up, and at most once a turn.
- **Screenshots** (⌘Y, Ctrl+Shift+Y; ⌘U, Ctrl+Shift+U for the picked element). If the
  page can't be captured from inside, "Share this tab" takes the picture through the
  browser.

![A screenshot of the previewed page in the editor, with an arrow, a rectangle and two numbered markers, a note for each marker and an overall note](annotate.png)

On a screenshot you draw arrows, rectangles, ellipses, lines and labels, set numbered
markers with a note each, black out what nobody should see, and crop. Then copy or
download it, or send it to the agent. The picture is saved in the workspace, outside
the repository, and the message says where it is and what is drawn on it. "Add to
message" puts that into the message box, for you to go on writing. The last eight
captures are kept until you reload the window.

## Tests

The Tests tab runs a workspace's tests and shows what passed and what failed. The
command is the project's test command ([CONFIGURATION.md](CONFIGURATION.md#projects)).
Without one Mindhead guesses from the repository, and offers to keep the guess; where it
can't guess, you type it there.

A run shows the counts, how long it took and who started it, and what is newly failing
or fixed since the run before. Failed tests come first, each with its message, output and
the line it failed at. Send one, or all that failed, to the agent. Earlier runs are one
click away, and a test that keeps changing between passing and failing is marked as
flaky. The last 20 runs are kept, and can be read while the workspace is stopped. Test
runs that Claude Code starts itself are recorded as well; those of other harnesses
aren't.

Mindhead reads the results of Bun, Jest, Vitest, Mocha, pytest, `go test`, Cargo, and
TAP and JUnit output. Of anything else you get the exit status and the output. A run is
stopped after ten minutes.

## Comparing agents

Give several agents the same task, on different harnesses or models, and look at them
next to each other: open the project, then Compare. Pick two to four agents, or take one
of the groups it suggests: those with the same prompt, or the tasks of an orchestrator.

![Three agents that were given the same task, side by side: status, harness and model, time, changes, commits, tests, and buttons to open, review, publish, archive or keep one](compare.png)

The table has each one's status, harness and model, host, use of CPU and memory, time,
turns, changes, commits, test results and last message. Below are the files they
changed; click one to see two agents' versions against each other, which needs them to
have started from the same commit. "Keep this one" archives the others. Nothing is merged.

## Settings

Settings are in three groups: Mindhead (general and shortcuts), for every agent (logins
and keys, skills, templates, hosts, harnesses, schedules) and one page per project. "Find
a setting" searches all of them, and so does ⌘K.

A project's page has what new agents start with, the setup and test commands, the main
branch, image, ports and limits, the skills and boards its agents get, whether they may
publish without asking, and its orchestrator. What you choose for one agent goes before
the project's setting.

## Shortcuts

Everything else you type in a terminal goes to the terminal, plain Ctrl included.

| | Mac | Elsewhere |
| --- | --- | --- |
| Find an agent or a command | ⌘K | Ctrl+Shift+K |
| New agent | ⌘J | Ctrl+Shift+J |
| The next one that needs you | ⌘. | Ctrl+Shift+. |
| Agent above, below (outside a text box) | ⌘↑, ⌘↓ | Ctrl+Shift+↑, Ctrl+Shift+↓ |
| Archive the agent you have open | ⌘E | Ctrl+Shift+E |

With a running agent open:

| | Mac | Elsewhere |
| --- | --- | --- |
| Review the changes | ⌘G | Ctrl+Shift+G |
| New shell | ⌃` | Ctrl+` |
| Shell to the right | ⌘D | Ctrl+Shift+D |
| Side panel | ⌘\\ | Ctrl+Shift+\\ |
| Search the conversation, in the chat | ⌘F | Ctrl+F |
| Pick an element, in a preview | ⌘B | Ctrl+Shift+B |
| Screenshot of the visible page, in a preview | ⌘Y | Ctrl+Shift+Y |
| Screenshot of the picked element, in a preview | ⌘U | Ctrl+Shift+U |

In particular places:

| Where | Keys |
| --- | --- |
| Message box | Enter sends or queues, Shift+Enter is a new line |
| A waiting message | Alt+↑, Alt+↓ move it |
| A note on a changed line | ⌘Enter (Ctrl+Enter) adds it |
| A file you edit | ⌘S (Ctrl+S) saves |
| Task graph | arrows move, + and − zoom, 0 fits |
| Screenshot editor | V select, A arrow, R rectangle, E ellipse, P freehand, T label, M marker, B black out, C crop; Delete removes; ⌘Z (Ctrl+Z) undoes, with Shift redoes |

## The timers beside an agent

Beside each agent is the time that matters for it right now.

- **Its turn.** While it works: how long the turn has been running. Afterwards: how
  long that turn took, until the next one begins.
- **Its prompt cache.** Once it is idle or waiting for you: how long until the
  service that serves its model lets its cached context go cold. After that the
  next message sends the whole context again, pays for all of it, and is slower.
  The countdown is quiet, turns amber in its last minute, says "cold" for a
  moment, and is gone. The tooltip says how much context a cold start costs.

Both are in the status bar of an agent as well, and in `mindhead ls` as a TIMER
column. Settings, under General, turns each of them off.

The countdown is an estimate, counted from the agent's last request. Claude Code
and Codex keep a record of their conversation, which says when that request went
out, how much of the context it used from the cache, and for Claude Code how long
the entry was asked to last. The other harnesses only tell Mindhead when they
last said something, and how long the cache lasts is then what the service's own
documentation says, for the four that have such a page (Anthropic, OpenAI,
Moonshot and Groq when this was written). Where nothing is written down there is
no countdown: one that is wrong would cost a whole context.

When a large cache is about to go cold while its agent waits for you, and the
window is in the background, you get a notification, if notifications are on.

## Finding what was said

At the end of the day: which agent was it that said something, and what did I tell it? Press ⌘K
(Ctrl+Shift+K) and pick "Search conversations", or type words there and press Enter when nothing
else matches. To search one conversation, use "Search this conversation" in the agent's "…" menu,
or ⌘F (Ctrl+F) in its chat. Words are found in any case, and all of them have to be there;
"several words" in quotes are found together, in that order.

```sh
mindhead search login redirect                  # every conversation
mindhead search "login redirect" --project shop
mindhead search cursor --workspace checkout     # one agent
```

| What is searched | What is kept |
| --- | --- |
| The task an agent started with | for as long as it exists |
| What was sent to it: your messages, other agents' messages, Mindhead's | the last 400 per agent, 20,000 characters each |
| Its questions, the answers, its reports, review notes that aren't sent yet | for as long as it exists |
| An orchestrator's tasks and their reports, once the agent's workspace is gone | for as long as the orchestrator exists |
| What an agent said when a turn ended | in the same 400, 4,000 characters each, and only while Mindhead was connected |
| What the agent wrote in between | in its workspace: Claude Code's and Codex's own transcripts if there are any, its terminal otherwise |

Hits come newest first, grouped by agent. Each says who said it (you, the agent, Mindhead), what
it was, when, and shows the words around the match. Enter opens the agent: a hit from a terminal
goes to its line and marks the word there, any other is shown next to the agent as it was said.
What you type into an agent's terminal yourself is found as well: it is in the harness's
transcript.

A running agent has two seconds to answer, and one that takes longer is left out of that search.
An agent that is stopped can't be asked, and the result says so: for those, only what was sent to
it and what it said at the end of its turns are searched. Start it to search everything it wrote.
Of a large transcript the newest 16 MB are read, 48 MB of all its sessions together, and the
result says when that wasn't all of it. Tool calls and their results aren't searched, and neither
is what a harness other than Claude Code and Codex wrote down.

## Trying out what an agent built

Whatever listens in a workspace is listed under Environment: dev servers, databases,
published ports of containers. Press Open, or Connect for a database, and it is on this
machine's `localhost`, for browsers, `psql`, a debugger or your own scripts. It makes no
difference whether the workspace is here or on another host.

![An agent's dev server previewed next to its terminal, and under Environment its ports, what the network turned away and the isolation checks](ports.png)

```sh
mindhead ports                           # what listens in every workspace, and where that is here
mindhead forward checkout                # all of its ports
mindhead forward checkout 3000 5432      # some
mindhead forward checkout 3000:8080      # at a number of your choice
mindhead forward checkout 3000 --off
mindhead project set shop --ports 3000,5432    # open by themselves in every agent of a project
```

- **Links work.** When an agent or a dev server prints `http://localhost:5173`, a
  click on it opens that port, whatever its number is here. Hot reload works, too.
- **Several agents, one port.** The first one's 3000 is `localhost:3000`, the next
  one's 13000, then 23000. If something insists on 3000, like the callback of a
  sign-in, choose "Put it on localhost:3000", or `mindhead forward search 3000:3000`.
  The agent that had it gets another number.
- **Cookies.** Browsers share them between all ports of `localhost`, so signing in to
  one agent's version signs you out of the other's. "Open as checkout.localhost" gives
  each its own. Chrome, Edge and Firefox know such names.
- **They stay.** A port has the same address again after its workspace or Mindhead was
  restarted. While a workspace is stopped, its ports are closed.

It goes through the connection that Mindhead has to the workspace anyway. Nothing is
published on the host. Only TCP, and only to `localhost` of the machine Mindhead runs
on. If Mindhead runs on a server and you sit elsewhere, run it on your own computer as
well and add that server as a host: it finds the agents that are there.

## On a phone

You get one thing at a time. An agent has a bar at the bottom: Agent (its terminal, with
the message box and the keys a phone lacks), Chat, Tasks for an orchestrator, Changes,
and More for the timeline, tests, files and environment. See
[GETTING-STARTED.md](GETTING-STARTED.md#on-a-phone-or-from-another-computer).
