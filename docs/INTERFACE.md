# The window

On the left are your agents, by project. An amber ! means one needs you: a question,
a request to publish, a sign-in. A green tick means it finished since you last looked.
A turning ring is at work, a ring with two bars waits for another agent, an open green
ring is ready for more, a grey square is stopped, a red cross has failed, and a ? can't
be reached. The same signs mean the same wherever you see them. Pinned ones stay above
the projects; the ones you archived wait at the foot of the list. See
[WORKSPACES.md](WORKSPACES.md#pinning-and-archiving).

Click a project's name for its page: its agents, a board and a graph of the tasks, and
a comparison of agents that had the same one. The arrow before the name folds its list.

In the middle are tabs: the agent, shells, changes, files, previews. Chat, Timeline and
Tests at the top open one each; they are in the + menu, too. Drag one to an edge to split, or use the button at the end of
the tabs. Every workspace remembers its layout.

On the right are the changed files and commits, the file tree, and the
environment: containers and what they use, the isolation checks, the network and
what it turned away, ports. Under the commits are the checkpoints: the moments the
code can go back to. See [WORKSPACES.md](WORKSPACES.md#going-back).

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

To review, open a change, click a line, write a note, and send all notes at once.

To take one change back, point at it and press Restore, at the top right of it; the
Tab key gets there too. Those lines go back to what they were before the agent
changed them, and the rest of the file stays as it is. Undo in the note that follows
brings them back. Nothing is committed for you: it is one more change in the
workspace, for the agent or for you to commit, and the agent isn't told. If the file
changed since you looked at it, nothing is touched.

![One agent open: its terminal on the left, the changes it made with a note on one line on the right, and a request to publish above](agent.png)

| | Mac | Elsewhere |
| --- | --- | --- |
| Find an agent or a command | ⌘K | Ctrl+Shift+K |
| New agent | ⌘J | Ctrl+Shift+J |
| The next one that needs you | ⌘. | Ctrl+Shift+. |
| Agent above, below | ⌘↑, ⌘↓ | Ctrl+Shift+↑, Ctrl+Shift+↓ |
| Review the changes | ⌘G | Ctrl+Shift+G |
| Archive the agent you have open | ⌘E | Ctrl+Shift+E |
| New shell | Ctrl+` | Ctrl+` |
| Shell to the right | ⌘D | Ctrl+Shift+D |
| Side panel | ⌘\\ | Ctrl+Shift+\\ |

Everything else you type goes to the terminal, plain Ctrl included.

## Talking to an agent while it works

Under the agent's terminal is a message box. Enter sends at once when the agent
is idle; when it is at work the button says **Queue** instead, and the message
waits. It goes in when the agent has finished the turn it is in: it has to have
started on it and come back to idle, so a model that thinks for a while isn't
talked over. One message per turn, each after the last. Shift+Enter is a new line.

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

![The home view: a box for the next task, what needs an answer, recent agents, hosts](home.png)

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
else matches. In an agent's own view, the magnifying glass in its header searches that one
conversation. Words are found in any case, and all of them have to be there; "several words" in
quotes are found together, in that order.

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
published ports of containers. Press Open, and it is on this machine's `localhost`,
for browsers, `psql`, a debugger or your own scripts. It makes no difference whether
the workspace is here or on another host.

![An agent on another host: its dev server previewed next to its terminal, and its two ports open on this machine](ports.png)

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

On a phone you get one thing at a time: the agent with a message box and the keys a
phone lacks, its changes, files, environment. See
[GETTING-STARTED.md](GETTING-STARTED.md).
