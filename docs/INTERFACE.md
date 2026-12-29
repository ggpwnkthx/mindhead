# The window

At the left are six sections. They are there on every page.

| Section | What it shows |
| --- | --- |
| [Overview](#overview) | everything that is going on: a card for each project with its goal, its agents and what holds it up, the room that is left, and the box for the next task |
| [Inbox](#inbox) | everything that waits for you, and what has finished |
| [Usage](#usage) | how much of each plan or key is used up |
| [Agents](#agents) | all of them in a table, to filter and to sort |
| [Projects](#projects) | each project with its agents, [board and graph](ORCHESTRATION.md#the-board-and-the-graph), [issues](#issues), [comparison](#comparing-agents) and settings |
| [Settings](#settings) | this window, logins and keys, [SSH keys](#ssh-keys), harnesses, the [hosts](#hosts) agents run on, skills, templates, schedules |

Above them are Search and New agent. Below them, **At hand** has up to eight agents that
are a click away: the one you have open, those that need you, the ones you
[pinned](WORKSPACES.md#pinning-and-archiving) and those at work. In a window narrower than
1100 pixels only the icons of the sections are left; the pinned ones are under Agents then.

An agent's page and a project's page have tabs, which are always in the same place.
Whatever you are looking at has an address, so Back and Forward work, and you can keep or
send a link to a changed file or an entry of the Inbox.

Search (⌘K, Ctrl+Shift+K) goes to any of it, and does most things too: it opens an agent's
tabs, stops it, runs your saved commands, sends a template, opens a port, switches the
theme. Type the name of a setting and it takes you to that setting.

The same signs mean the same everywhere. An amber ! means it needs you: a question, a
request to publish, a sign-in. A green tick means it finished since you last looked. A
turning ring is at work, a ring with two bars waits for another agent, an open green ring
is ready for more, a grey square is stopped, a red cross has failed, and a ? can't be
reached.

## Overview

![Overview: how many agents need you, are at work, have finished or are idle; a card for each project with how far its plan is, its agents and what holds it up; how much room each plan and host has; and the box for the next task](overview.png)

The four counts at the top lead to what they count: the first to the Inbox, the others to
the table of agents.

Below is a card for each project: first those that need you, which have an amber edge, then
those at work, then those that only have open tasks. A project where nothing goes on is one
line below the cards. A card has:

- **The plan**, if the project has an orchestrator: a bar with the tasks that are done, at
  work, to check, failed and next, and the same in words. It leads to the graph, and the
  project's name to the board.
- **The agents** that need you or are at work, with the orchestrator first: what each is
  doing, for how long, its changes, its tests, and how many
  [signals](ORCHESTRATION.md#signals) there are that it isn't getting anywhere. One that waits for
  you has a button to its entry in the Inbox. A card shows eight at most besides the
  orchestrator; "and 12 more agents" leads to all of them.
- **What holds it up**: tasks that failed, what other tasks wait for ("3 tasks wait for
  schema"), and what keeps a task from starting though its turn has come: room, a host, your
  approval, or a service that turns requests away.

**Room** has a meter for each plan that something runs on whose limit is known, with its
fullest limit, and what is left in words for a plan whose limit isn't known. Each host has
its agents. It is quiet until a plan runs short or a host is offline. More is
under [Usage](#usage), and in Settings under [Hosts](#hosts).

Without a project, Overview has the four steps to set Mindhead up: the container engine,
signing in, a project, and the first task.

### Starting an agent

The box is at the end of Overview, in one line until you go into it, and "New agent" (⌘J, Ctrl+Shift+J) opens it on any other page. It
starts one of three things:

- **One agent**, for one task.
- **Several to compare**: two to four agents that get the same task, each on a harness you
  pick. Once they are started you are on the page that [compares](#comparing-agents) them.
- **Orchestrator**, which plans the work and has other agents do it. See
  [ORCHESTRATION.md](ORCHESTRATION.md).

"Templates" puts in a prompt you keep ([TEMPLATES.md](TEMPLATES.md)), "From issue" takes
the task from the project's issues. The line below says what the agent will start with.
Press it to choose the harness, the model, the host, the network, containers, virtual machines, the branch to
start from and a name for this agent only. What you don't change comes from the project's
settings.

## Inbox

![The Inbox: at the left what needs you and what has finished, at the right an agent's question with the box for the answer and the task it was given](inbox.png)

**Needs you** has everything that waits for a person: questions, requests to publish,
public skills to approve, agents that aren't signed in or couldn't be started, a setup that failed, an orchestrator
that stopped to ask whether to go on, a login that needs renewing, a host that is offline
with agents on it. The amber number next to Inbox is how many there are.

Choose an entry, and at the right is what it is about and what settles it: the box for the
answer, Publish and Decline with the changed files, Approve and Refuse with a public skill's
assessment, text and files, "Sign in", "Try again". You don't have
to open the agent, but "Open agent" does. Once an entry is settled the next one comes up.
⌘. (Ctrl+Shift+.) goes to the next entry from any page.

**Finished** has the agents that are done, with their reports. Nothing there waits for you,
so it isn't counted. "Got it" clears an entry. One without a report also goes when you look
at the agent.

## Usage

Every service with how much of its plan or key is used up and when it starts over, those that
run short first. "Ask again" asks them all.

"Use less", "No preference" and "Use more" next to a service tell orchestrators in every project
whether to spare or prefer it when they choose a harness and model, among what the project allows.
What you pick by hand stays as it is. Tab goes to the choice of a service and the arrow keys
change it. "Reset preferences" sets all back to no preference. The search finds the page by
"bias" and "prefer" too. See [USAGE.md](USAGE.md#prefer-or-spare-a-service).

## Agents

![All agents in a table: name, project, what each is doing, harness, host, changes, tests, pull request, waiting messages and time, with tabs above for those that need you, are at work, finished, idle, pinned or archived](agents.png)

The tabs narrow the table to the agents that need you, are at work, finished, idle, pinned or
[archived](WORKSPACES.md#pinning-and-archiving). "Find" looks for words, and there are
filters for the project, the harness and the host. Press a column's name to sort by it,
again for the other way round, and a third time for the order it had. The filters and the
order are kept. A wide window shows more columns.

The "…" at the end of a row has what you can do with that agent: rename, stop or start,
pin, archive, remove. Tick several rows to stop or archive them together, or, with two to
four of one project, to compare them. Under Archived, ticked rows can be brought back or
removed together.

## Projects

The table has every project with its agents by state, what its orchestrator is at, and its
branch. "Add a project" takes a git URL or a folder, and then shows the settings of the new
project. A project's page has six tabs:

- **Overview**: its orchestrator, with the goal, how many tasks are done, its last message
  and a box to tell it something; or a button that starts one. Below are the project's
  agents.
- **Board**: every agent and every planned task as a card, in columns by what it
  needs. See [ORCHESTRATION.md](ORCHESTRATION.md#the-board-and-the-graph).
- **Graph**: the orchestrator's tasks and what waits for what.
- **Issues**: what is open on its git host. See [below](#issues).
- **Compare**: agents side by side. See [below](#comparing-agents).
- **Settings**: what its new agents start with. See [below](#settings).

Choose **Remove project** under “…” in a Projects row or in the project header.
You can also remove it at the foot of its Settings. The confirmation lists what
goes with the project. When it has workspaces, type the project name to confirm.
Mindhead saves their work in the project's mirror first, unless you tick “Don't
save their work”. The repository at its origin stays as it is. If a workspace
couldn't be removed, the dialog names it and the project stays.

![The project removal dialog shows the project name, the workspaces to be removed, and the confirmation field](remove-project.png)

## Issues

![The open issues of a project in a table, and beside it the one that was chosen: its author, labels and text, with buttons to give it to the orchestrator or to start an agent on it](issues.png)

The **Issues** tab of a project lists what is open on its git host, the 50 newest: GitHub,
GitLab, Gitea or Forgejo, with the login under Logins and keys, or for GitHub this
machine's `gh`. Each has its labels, author, number of comments, when it last changed, and
who is working on it: agents that were started on it, and tasks of the orchestrator that
name it by its number. Find looks in numbers, titles, labels and people, a column's name
sorts by it, and the button beside Find reads the list again. It is also read again when
you come back to the tab after a minute. If it can't be read, the page says why.

Choose an issue to read it, beside the list (on a phone below it). Its text was written by
other people: it is shown as text, and nothing in it is run or loaded.

- **Give to the orchestrator** makes it the orchestrator's goal, and reads "Start an
  orchestrator on it" when the project has none
  ([ORCHESTRATION.md](ORCHESTRATION.md#an-orchestrator-for-a-project)). Tick several, at
  most ten, to give them as one goal.
- **Start an agent** starts one on that issue alone, with what the project starts its agents
  with.

You stay on the list, and a note says where the issue went, with a link there. Search has
"Issues of <project>" for every project.

## An agent

![An agent at work with Changes open: at the left the chat with two messages lined up, at the right the changed files, commits and checkpoints next to the diff](agent.png)

At the top are the agent's name and state, and a button when there is one thing to do about
its state: Start, Try again, Bring back. The "…" menu has the rest of what you can do with
the agent, a search of its conversation, and its pull request. Below are the facts: the
project, the host, the branch (click it to copy it), the network and how much it turned
away, whether the isolation was checked, and how long its turn has been running.

When it waits for you, a bar below that has the question or the request, with the same form
as in the Inbox. It is there whichever tab you are on.

| Tab | What is in it |
| --- | --- |
| [Conversation](#the-conversation) | what was said and done, and the box to write in |
| Tasks | for an orchestrator: what is at work, what is next and what is finished |
| [Changes](#changes) | the diff, commits, checkpoints, and publishing |
| [Tests](#tests) | what passed and what failed |
| [Preview](#previews) | the ports, and the pages the agent built |
| [Files](#files-and-shells) | everything in its workspace |
| [Shell](#files-and-shells) | terminals of your own in there |
| Environment | the network, the isolation checks, containers and what they use, [virtual machines](WORKSPACES.md#virtual-machines) and their KVM status, its [skills](SKILLS.md), [hardware](HARDWARE.md), [SSH keys](#ssh-keys), and details |

A number on a tab says what is in it: changed files, failed tests, addresses the network
turned away.

**Beside** (⌘\\, Ctrl+Shift+\\) keeps the conversation at the left while you are on another
tab, so that you can read the changes and say what should be different. It needs a window of
at least 1100 pixels, and is on by itself from 1440. Drag the line between the two to give
either more room.

An agent that is stopped, archived or out of reach has the same tabs. Conversation says why
it isn't running and shows what Mindhead kept: what was said to it, and its last words of
each turn. Tests has its results, and an orchestrator's Tasks can be read. The other tabs
need it started.

## Restart with…

"Restart with…" in the "…" menu of an agent or an orchestrator starts it again with other
settings and keeps its work. The dialog has the harness and the model, and for an agent its
skills. An agent of an orchestrator is offered the harnesses that the orchestrator may use.
The dialog says what stays, and what else ends with a change of harness. What each choice
keeps is in [WORKSPACES.md](WORKSPACES.md#restarting-with-new-settings). For only the newest
version of the harness, use "Update" in the same menu.

The button says what will happen: **Restart now**, **Restart after this turn**, or for a
stopped workspace **Use at the next start**. In the middle of a turn, "When" lets you pick
"After this turn" or "Now, and cut this turn short". At a prompt in the terminal there is
only the second.

A restart that waits shows as **Restarts after this turn** on the agent's page, with what
changes and a **Take back** button. The table of agents, the board and Overview mark it too.
If it then fails, the page says why, with "Restart with…" to try again and "Got it" to close it.

The menu entry is greyed out while the workspace is being made or removed or can't be reached.
An archived agent has none.

## The conversation

![An agent's chat: its answer with code and a table, a message, the steps it took since, and its question, with the box for the answer above the tabs](chat.png)

There are three ways to read it, and the window remembers which one you picked last.

**Chat** is laid out to read: what you, other agents and Mindhead said to the agent, what it
answered, and the steps it took in between. Steps are folded into a line each, or one line
for several. Unfold one for the command, its output or the edit. Point at a message, or
select part of it, to copy it or quote it in your own.

In Chat and Timeline, ⌘F (Ctrl+F) opens the [search of this conversation](#finding-what-was-said)
wherever the keyboard is: in the answer field or message box, on the agent's tabs and header, or in the navigation. It also works in a stopped or archived agent’s chat. When another tab has the keyboard beside the conversation, Ctrl+F stays with that tab. A terminal pane keeps its own search.

The steps come from the harness's own record of the conversation, which Mindhead can
read for Claude Code, Codex, Pi and GitHub Copilot CLI. Chat checks again while it waits
for the first steps. If the workspace doesn’t answer, the steps already shown stay in
place and you can press **Try again**. For Gemini, Qwen, OpenCode and Crush, the terminal
is shown first. Chat has what Mindhead itself knows and the terminal has the rest.
When the agent waits at a prompt
in its terminal, the chat says so, with a button to go there.

**Terminal** is the harness itself, as if you had started it. Everything you type there
goes to it.

**Timeline** is the same history by turn: for each, how long it took, the commands,
the files edited, the test runs and the questions, and whether something failed. Open a
turn for its events. A bar above jumps to a time, a box filters by words, "Filters" by
kind or to errors only, and "Files touched" lists the files edited in the turns you have
loaded. If older activity is still missing, "Load all" in the list reads it too. From a
checkpoint you can restore the code.

A file that is named together with a line, in the chat, at a failed test or in an
error's stack, opens at that line and marks it.

## Talking to an agent while it works

Under the chat and the terminal is a message box. Below it is the model, which
you can switch there where the harness allows it. Enter sends at once when the agent is
idle; when it is at work the button says **Queue** instead, and the message waits. It goes in when the agent has finished the turn it is in: it has to have
started on it and come back to idle, so a model that thinks for a while isn't
talked over. One message per turn, each after the last. A message that starts no turn
Mindhead can see is not waited for without end: the next one goes when the agent is idle and
its state has changed since, or after two minutes. Mindhead keeps the turn it waits for in
memory, so after a restart of Mindhead the next message goes as soon as the agent is idle.
Shift+Enter is a new line.

While a question waits for your answer, the box makes room for it. "Say something else"
brings it back.

What you have written and not sent stays in the box while you look at other tabs and
other agents, until you reload the window. The same goes for an answer you have begun.

What waits is listed above the box. There you can edit a message, drag it or use
Alt+↑ and Alt+↓ to move it, send one now (which interrupts, if the agent is at
work), remove it, or pause the queue. A pause holds what was lined up. What was
sent at once and had to wait, for the agent's start or for an answer from its
workspace, still goes. The **Send now** tooltip warns of the
interruption while the agent is working. **Clear** in the queue menu removes
all messages still waiting. **Remove** and **Clear** take effect immediately
and offer **Undo** in the notice to put the removed messages back in order.

While an agent waits at a prompt in its terminal ("Allow this command?"), sending something
at once asks you first, since the text or the Enter after it could be taken as the answer.
The question shows the prompt's line, if Mindhead knows it, and has "Open terminal" next to
"Type it there". Until you choose that, nothing is typed: a queued message stays at its
place, and what you wrote stays in its box. The same goes for review notes, for a pull
request's feedback, and for a goal or issues you give to an orchestrator. "Type it there" is
for the terminal that was at the prompt. If its harness has ended or been started anew by
then, that permission expires. The message is typed if no prompt is known there, and waits
in the queue otherwise. Mindhead doesn't notice every prompt:
[SECURITY.md](SECURITY.md#prompts-in-a-harnesss-terminal) says which it knows of.
If a prompt comes up in the moment between a text and its Enter, the Enter isn't pressed,
and the notice says that the text may stand in the terminal already. A queued message stays
in the queue. Anything else you sent at once is kept only in the box you wrote it in, and in
the agent's terminal if it still stands there. Sent again after the prompt, it only gets its
Enter if Mindhead sees it standing there, and is typed again if it sees that it is gone. If it
can't tell, it types nothing and says so: a queued message is then marked "May not have
arrived". Look in the terminal, and press Enter there if the text stands in its box.

If a workspace doesn't answer in time when you send something at once, or its connection
breaks just then, the message waits first in the queue, and the notice says so. Mindhead then
finds out whether it was typed, and types it only if it wasn't. The same goes for a goal or issues
you give to an orchestrator. A queued message you send at once stays in the list until an answer
came or none came in time; until then it can't be edited, removed or sent again. After that it
can, also while Mindhead still finds out: if you edit it, it is another message, and if you remove
it and put it back with Undo, it comes back marked "May not have arrived".

If the workspace can't write down what was typed, because its home is full for one, and gives no
answer either, Mindhead can't
find out. The message then stays in the queue, marked "May not have arrived", and doesn't go out by
itself; the ones after it do. Look in the terminal, then send it again or remove it. If you change its
text, it goes out like any other.

A message sent at once to an agent whose harness has ended starts it. The message box says
**Queue** in that state and holds the message with "Its harness isn't running." Use
**Send now** or **Continue** to start it. When two messages come in together to be sent at once,
they start it once and the second waits in the queue. If it comes up at a prompt, the message
waits in the queue until that is over, also if you chose "Type it there". One whose task was
typed before goes on with its conversation and isn't given the task again. If the conversation
is gone, the agent is told that, and you tell it what is left.

A message you are editing stays in the queue. The next message can go first.
If you edit a goal for an orchestrator, later goals wait for it, but messages
you lined up can still go ahead. The queue says when it is waiting for the edit.
The wait ends when you save or cancel, or a few minutes after its page was
closed. If it is open in two windows, it waits for both. If somebody sends or removes the message from elsewhere, what you wrote stays,
and you can queue it as a new one or discard it. Escape cancels the edit and
returns focus to the message row, or to the message box if the row is gone.
The notice offers Undo if you discarded changes.

In the table of agents, a small number
shows how many messages wait for each.

The queue holds, and says why, while the agent waits in its terminal or for an
answer from you or another agent, isn't signed in, or its workspace is stopped.
The page of an agent that is stopped or archived shows the queue as well, below its
conversation. There you can read, edit, move and remove what waits, and line up more;
only sending one now has to wait until the agent runs. Point at "Start" to see how
many messages will go to it.
Mindhead's own messages to an agent (news for an orchestrator, answers) go in
one at a time with yours, whoever has waited longest first. What another agent
sends it, review notes and a goal for an orchestrator go in at once, as
`mindhead say` does, and the queue waits out the turn they start, as well. Only
while a workspace is still being brought up, or its agent's task is still being
typed, does all of that wait too, at the
front of the queue: the agent hears its task first. Goals for an orchestrator
go in the order in which you gave them: one that has to wait keeps the next
one behind it.

Nothing that is in the queue is lost when Mindhead or the workspace restarts, or when the
laptop is closed and `mindhead serve` runs elsewhere. What you send at once is
in the queue only if it had to wait there. Archiving an agent keeps
what you lined up for it, and nothing goes out while it is away. Mindhead's own
news for it is dropped. Brought back, its
queue goes on by itself, unless you had paused it yourself.

```sh
mindhead say api "run the tests again"        # typed now, whatever the agent is doing, but refused at a prompt
mindhead say api "yes" --force                # typed there, too
mindhead orchestrate "add invoices" --force   # the same for an orchestrator's goal, and with --issue
mindhead say api --queue "then update the docs"   # lined up; it goes in when the turn is over
mindhead queue                                # what is lined up for every agent, and why it waits
mindhead queue add api "and then the changelog"
mindhead queue api                            # the same, for one agent
mindhead queue move api 3 1                   # put the third message first
mindhead queue edit api 1 "update the README instead"
mindhead queue now api 2                      # send the second one at once; takes --force as well
mindhead queue rm api 2
mindhead queue pause api                      # what is lined up stays until "resume"; what was sent at once and had to wait still goes
mindhead queue clear api
```

Typing straight into the terminal is unchanged.

What you type again and again can be kept: prompts with blanks to fill in, and
shell commands for a workspace. Templates are in the box for a new agent, in the
message box under an agent and in the search; commands are in the search and under
"Saved commands" in the Shell tab. See [TEMPLATES.md](TEMPLATES.md).

## Changes

⌘G (Ctrl+Shift+G) opens the changes, and pressed again goes back to the conversation. The
files are at the left, the diff is at the right, in one column or side by side.

### The branch

At the top of Changes is the branch that's checked out and how many commits it has of
its own. If Git is at a commit directly, it says “detached at” and gives the commit.
Environment, under Details, also shows the configured branch when it differs.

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

### Reviewing

Tick "Viewed" at a file you are done with: it folds, and gets a tick in the list. Click a
line and write a note. Notes wait at the bottom, where you can add something for all of it,
until you send them to the agent together.

To take one change back, point at it and press **Restore** at the top right of
the hunk. Tab gets there too. Restore puts those lines back to the version the
Changes tab compares against. It edits the working tree only. The index and
commits stay as they were, and the agent gets no message.

Restoring the only hunk of an added file removes the file from the working tree.
The button and tooltip say **Remove this added file**, and the window asks for
confirmation. An empty added file has no hunk to restore. Restoring the hunk
of a deleted text file brings the file back.

Restore checks the current diff for the same base commit, file, line range in
the base, and hunk text, including its displayed context. It
compares a short checksum of that text as shown, so control characters don't
count. It refuses if the base commit changed, the hunk is gone, or Git cannot apply the
reverse patch. An edit elsewhere can shift working-tree line numbers without preventing the restore.
**Undo** in the notice applies the patch again. Git refuses if it no longer
fits. The workspace keeps up to 20 undo patches in memory until it restarts.

### Committing and publishing

What isn't committed yet can be committed below the list of files: write a message and
press "Commit all". The commits are listed below that, and then the checkpoints, the moments
the code can go back to. See [WORKSPACES.md](WORKSPACES.md#going-back).

**Publish** pushes the branch from this machine, where your git logins are, and can open a
pull request. For a branch that has an open one the button says Push. It is only here, so
you have the changes in front of you when you press it. When the agent itself asks to
publish, Publish and Decline are above the diff, and in the Inbox.

## Tests

The Tests tab runs a workspace's tests and shows what passed and what failed. The
command is the project's test command ([CONFIGURATION.md](CONFIGURATION.md#projects)).
Without one Mindhead guesses from the repository, and offers to keep the guess; where it
can't guess, you type it there.

A run shows the counts, how long it took and who started it, and what is newly failing
or fixed since the run before. Failed tests come first, each with its message, output and
the line it failed at. Send or queue one failure or all the failures shown. With a
filter, the menu beside the button can send or queue every failure in that run.
Earlier runs are one click away, and a test that keeps changing between passing and
failing is marked as flaky. The last 20 runs are kept, and can be read while the workspace is stopped. Test
runs that Claude Code starts itself are recorded as well; those of other harnesses
aren't.

Mindhead reads the results of Bun, Jest, Vitest, Mocha, pytest, `go test`, Cargo, and
TAP and JUnit output. Of anything else you get the exit status and the output. A run is
stopped after ten minutes.

## Previews

The Preview tab starts with the ports something listens on. Pick one that serves web
pages to see it there; when there is only one, it opens by itself. Above the page are
the port, which leads to the others, a button for a browser tab of its own, back,
forward, reload, the path, and the size of the page: as large as there is room, or a
phone's, a tablet's or a desktop's. Previews work when you look from the machine
Mindhead runs on.

To do this, Mindhead adds a script of its own to the pages the preview shows. The port
itself, and a browser tab of it, are untouched. If the script couldn't get into a page,
the preview says that the tools are off and offers to try again. What the tools report
comes from a page the agent wrote, so read it before you send it.

- **Pick an element** (⌘B, Ctrl+Shift+B). Click it, or move with the arrow keys and
  press Enter; Escape stops. Each pick is a card with a picture, the selector, the
  component and source file if the page tells them, and a box for what should be
  different. Enter goes to the next box, and from the last to the button that sends;
  ⌘Enter (Ctrl+Enter) sends all from any of them. Send up to ten to the agent at once;
  "What the agent gets" shows the message. Clear, and removing one, can be undone.
- **Errors.** A count of the page's uncaught errors, rejected promises, console errors
  and failed requests, and of what it couldn't load or its own policy blocked. Warnings
  (`console.warn`, and what a policy that is only tried out would block) are listed too,
  but not counted; the count's tooltip has their number. Open it for the stacks, and send
  one or all of them. The button for all takes errors only, unless you pick a kind that
  has warnings, such as Console, and says what goes. What was sent says so with the time.
  That button skips it then; the error's own button can send it again. Errors stay
  when the page loads again or goes elsewhere, up to 300, until you press Clear or leave
  the preview. Each load is a group with its address and time, the newest open, and the
  count is of that one. Switch off "Keep over loads" to start over with each load. "Tell the
  agent about new errors" sends them by itself: only while the preview is in front, the
  agent is idle and nothing is lined up, and at most once a turn. When errors are listed
  already as you switch it on, it asks whether to send those now.

  Frames inside the page are watched as well if they come through the preview: from the
  same port, or from another port of the agent whose preview is open, at the address that
  preview has. Their errors say which frame they are from. A frame at any other address
  can't be watched, which includes a port's plain `localhost` address, and the list says
  so. Neither can one without an address, that the page writes itself (`srcdoc`), or one
  with a `sandbox` that doesn't have `allow-same-origin`; the list doesn't mention those.
  Elements in a frame can't be picked yet, only the frame as a whole.
- **Screenshots** (⌘Y, Ctrl+Shift+Y; ⌘U, Ctrl+Shift+U for the picked element). If the
  page can't be captured from inside, "Share this tab" takes the picture through the
  browser.

![A screenshot of the previewed page in the editor, with an arrow, a rectangle and two numbered markers, a note for each marker and an overall note](annotate.png)

On a screenshot you draw arrows, rectangles, ellipses, lines and labels, set numbered
markers with a note each, black out what nobody should see, and crop. Then copy or
download it, or send it to the agent. The picture is saved in the workspace, outside
the repository, and the message says where it is and what is drawn on it. "Add to
message" puts that into the message box, for you to go on writing. Up to eight
captures are kept until you reload the window, or fewer if they are very large. After
that a new capture replaces the oldest sent capture without a drawing, or the oldest
capture without an unsent drawing. A notice says which was removed and offers Undo. A
capture with an unsent drawing is never removed by itself: if all of them have one, or
you undo a removal, the new one is kept as well. Then the tray is full. The camera button
and the shortcuts open it instead of taking another, until you delete a capture. When you
delete one, its notice offers Undo.

The editor starts with Arrow on a fresh picture and Select when it already has a
drawing. A numbered marker opens its note below the picture. Enter goes back to
the picture, with the marker tool still chosen.

## Trying out what an agent built

Whatever listens in a workspace is listed in the agent's Preview tab: dev servers, databases,
published ports of containers. Press Open, or Connect for a database, and it is on this
machine's `localhost`, for browsers, `psql`, a debugger or your own scripts. It makes no
difference whether the workspace is here or on another host.

![An agent's dev server in the Preview tab, next to its conversation, with the menu of its ports open: a web page, a database, and what can be done with the port](ports.png)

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

## Files and shells

**Files** has the tree of the workspace and one file to read or change. ⌘S (Ctrl+S) saves.
What you haven't saved is kept while you look at something else, with a dot at the file in
the tree, and the browser asks before it closes the window over it. If the agent changed
the file in the meantime, you choose between your text and the one on the disk.

**Shell** has terminals of your own in the workspace, one in front, and the output of the
project's setup command. "Saved commands" runs one of [yours](TEMPLATES.md#terminal-commands).

## Comparing agents

Give several agents the same task with "Several to compare" in the
[box for a new agent](#starting-an-agent), and look at them next to each other in the
project's Compare tab. It opens with the agents that were given the same task, and stays with
them. Pick two to four agents yourself, or take another group it suggests: those with the same
prompt, or the tasks of an orchestrator.

![Three agents that were given the same task, side by side: status, changes, tests, buttons to open, archive or keep one, harness and model, time and commits, and the changed files below](compare.png)

Above the table is the task they share. If their tasks differ, it says so and can show each.
The table has each one's status, harness and model, host, use of CPU and memory, time,
turns, changes, commits, test results and last message. Changes and test results lead to the
agent's own tabs.

Below are the files they changed. Click one to see what each did to it side by side, or two
agents' versions "A against B". That compares the files as the agents have them now, wherever
in them the changes are:

- A file that only one of the two changed is compared with how it was when they started.
- For a file that one of them deleted, renamed or made binary, it says so in words.
- Both have to run, and to have started from the same commit.
- Files over 20 MB aren't read whole. They can only be compared where both changed the same
  lines.

"Keep this one" archives the others. Nothing is merged. The page then says what was archived,
with "Undo", and leads on to the changes of the one that was kept, to publishing them, and to
the agent.

## Settings

Settings has what holds for all of Mindhead: how this window looks and when it notifies you,
logins and keys, [SSH keys](#ssh-keys), harnesses, [hosts](#hosts), skills, templates and schedules. "Find a setting" searches the
projects' settings too, and so does ⌘K.

What holds for one project is in the Settings tab of its page: what new agents start with,
the setup and test commands, the main branch, image, ports and limits, the skills, boards and SSH keys
its agents get, whether they may publish without asking, and its orchestrator, with whether it
may give [public skills](SKILLS.md#a-public-skill-for-one-task), whether they are assessed first and by whom, and what you decided about them. What you
choose for one agent goes before the project's setting.

### SSH keys

The page SSH keys has the keys that Mindhead made for agents to
[log in with](LOGINS.md#ssh-keys-for-agents). "Make a key" asks for a name and what it is for,
and shows the public half to copy, with what to limit where you put it. Each key shows the
projects that have it, to be ticked and unticked, its hosts with their fingerprints, its last
use, and a record of uses. "Add a host" looks for the host's own keys and keeps them once you
confirm the fingerprints. The private half is never shown. A project's settings and an agent's
Environment tab name the keys its agents have, and the tab says if something keeps them from
working there.

### Hosts

The page Hosts lists the machines your agents run on. "Add a host" connects another one over SSH
([GETTING-STARTED.md](GETTING-STARTED.md)). A host's menu checks the connection and shows
the details: whether logins may be used there, its isolation and images, and what can be
cleaned up.

## Shortcuts

Everything else you type in a terminal goes to the terminal, plain Ctrl included. While a
dialog or a menu is open, these do nothing to the page behind it.

| | Mac | Elsewhere |
| --- | --- | --- |
| Search | ⌘K | Ctrl+Shift+K |
| New agent | ⌘J | Ctrl+Shift+J |
| The next thing in the Inbox | ⌘. | Ctrl+Shift+. |
| Agent above, below, of those at hand (outside a text box) | ⌘↑, ⌘↓ | Ctrl+Shift+↑, Ctrl+Shift+↓ |
| On to the next part of the page: sections, tabs, content, message box | ⌘; | Ctrl+Shift+; |

The last one is also the way out of a terminal, which has the Tab key for itself.

With an agent open:

| | Mac | Elsewhere |
| --- | --- | --- |
| The changes, and back to the conversation | ⌘G | Ctrl+Shift+G |
| The conversation beside the other tabs | ⌘\\ | Ctrl+Shift+\\ |
| The Shell tab, with a new shell if there is none | ⌃` | Ctrl+` |
| Archive it | ⌘E | Ctrl+Shift+E |
| Search the conversation in Chat or Timeline | ⌘F | Ctrl+F |
| The next hit there, the one before | Enter, ⇧Enter | Enter, Shift+Enter |
| Pick an element, in a preview | ⌘B | Ctrl+Shift+B |
| Screenshot of the visible page, in a preview | ⌘Y | Ctrl+Shift+Y |
| Screenshot of the picked element, in a preview | ⌘U | Ctrl+Shift+U |

While the page in a preview has the keyboard, these work too, except for those that
archive the agent, open its shell, or go to the Inbox or another agent. Click outside of
the page first for them. None of them work while a frame inside the page has the keyboard.

In particular places:

| Where | Keys |
| --- | --- |
| Search | ⌘Enter (Ctrl+Enter) searches the conversations for what is typed |
| Tabs, tables, the Inbox | arrows move, Home and End go to the ends, Enter opens |
| A table with boxes to tick | Space ticks the row |
| Agents, Issues, Settings | / goes to the box that filters |
| An open issue | Escape closes it |
| Message box | Enter sends or queues, Shift+Enter is a new line |
| A waiting message | Alt+↑, Alt+↓ move it |
| A note on a picked element | Enter goes to the next, ⌘Enter (Ctrl+Enter) sends all |
| A note on a changed line | ⌘Enter (Ctrl+Enter) adds it |
| A file you edit | ⌘S (Ctrl+S) saves |
| Task graph | arrows move, + and − zoom, 0 fits |
| Screenshot editor | V select, A arrow, R rectangle, E ellipse, P freehand, T label, M marker, B black out, C crop; Delete removes; ⌘Z (Ctrl+Z) undoes, with Shift redoes |

## The timers beside an agent

An agent's page has the times that matter for it right now.

- **Its turn**, in the facts below its name. While it works: how long the turn has been running. While it waits
  for you: "Waiting" and how long, with the turn's time so far in the tooltip. Afterwards: how long that turn took,
  until the next one begins.
- **Its prompt cache**, below the message box. Once it is idle or waiting for you: how long until the
  service that serves its model lets its cached context go cold. After that the
  next message sends the whole context again, pays for all of it, and is slower.
  The countdown is quiet, turns amber in its last minute, says "cold" for a
  moment, and is gone. The tooltip says how much context a cold start costs.

The table of agents has the cache countdown in its Cache column, which is only there from 1400
pixels of window width on, and only says something when a cache is about to go cold or just has.
`mindhead ls` has both as a TIMER column, in the same words. [What an agent is doing](ORCHESTRATION.md#what-an-agent-is-doing-right-now)
is on its page, too, and in `mindhead ls --now`. Settings, under General, turns each of them off.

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
(Ctrl+Shift+K) and type words: the last row of the list is "Search conversations for “…”", and
⌘Enter (Ctrl+Enter) goes there at once. Or pick "Search conversations" and type there. To search one conversation, use "Search this conversation" in the agent's "…" menu,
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
it was, when, and shows the words around the match. Enter takes you to its place:

- What was said opens the agent's Chat at that message. The message has a blue edge for a moment,
  and the words stay marked in it. Older messages are loaded up to there first, which can take a
  moment in a long conversation. When the message appears, it gets the keyboard unless you
  moved focus while waiting or are still using the search of that conversation.
- What was found on a terminal opens the terminal at that line, with the word marked.
- What the chat can't show is shown as it was said, with the reason and "Open terminal" if the
  agent runs. That is so for a review note that wasn't sent, for words far down in a very long
  message, of which the chat has only the beginning, and for what an agent wrote whose record
  Mindhead can't read.

The address has the place, so a link to it can be kept, and Back returns to the search with its
words.

The search of one conversation (⌘F, Ctrl+F) works like a browser's. Enter goes to the next hit,
Shift+Enter to the one before, and "3 of 12" says where you are. The newest hit is the first, so
the next one is further up. The list folds away so that the chat can be seen; an arrow key or other
words bring it back, and Esc closes the search and stays at the message. Of more than twelve hits
the newest twelve are there, and it says "3 of the newest 12".
When a link leads far back in the chat, it reads ten older pages at a time. Choose
"Keep looking in older messages" to read the next ten.

What you type into an agent's terminal yourself is found as well: it is in the harness's
transcript.

A running agent has two seconds to answer, and one that takes longer is left out of that search.
An agent that is stopped can't be asked, and the result says so: for those, only what was sent to
it and what it said at the end of its turns are searched. Start it to search everything it wrote.
Of a large transcript the newest 16 MB are read, 48 MB of all its sessions together, and the
result says when that wasn't all of it. Tool calls and their results aren't searched, and neither
is what a harness other than Claude Code and Codex wrote down.

## On a phone

You get one thing at a time. The bar at the bottom has Overview, Inbox, Usage, Agents and,
under More, the rest. On an agent's or a project's page the bar has the tabs of that page
instead, and the arrow at the top left leads back to the table. The terminal has the keys a
phone lacks. See
[GETTING-STARTED.md](GETTING-STARTED.md#on-a-phone-or-from-another-computer).
