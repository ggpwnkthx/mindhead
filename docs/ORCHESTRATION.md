# Orchestration

![An orchestrator: at the left its conversation, at the right its tasks, those at work, those that come next and those that are finished](orchestrator.png)

## An orchestrator for a project

One agent per project can lead the others. In the box for a new agent, pick
"Orchestrator", or press "Start an orchestrator" on the project's page. Say what you
want, or:

```sh
mindhead orchestrate "Add invoices: model, API, table, docs" --agents claude,codex --hosts local,build-server
mindhead orchestrate --models claude=opus,sonnet;codex     # its agents may use only these models on Claude Code
mindhead tasks
```

It reads the code, splits the goal into tasks and says which come after which.
From there Mindhead does the running: it starts an agent for each task in a
workspace of its own, as soon as what the task waits for is merged and there is
room, on the host with the least to do. When an agent finishes, asks something or
gets stuck, Mindhead tells the orchestrator. It reviews the work, accepts it
when ready and sends back fixes needed before acceptance. It answers questions
as they come up. In between it sits idle, costs nothing, and you can talk to it.
Its list of tasks is in its Tasks tab, and on the
[board and the graph](#the-board-and-the-graph).

When a review by the orchestrator, a review agent or you finds several things to
fix, the orchestrator checks the findings, drops duplicates and decides what to
fix now.
It groups fixes by cause and files, gives independent groups on merged work
parallel tasks, and keeps related fixes together or orders them with `--after`.
It can bundle a few tiny fixes or give a redesign its own task on a strong
model. It chooses a harness and model for each group and says how it divided
the work and why. Mindhead leaves those choices to the orchestrator as described
in the [orchestrator's guide](../images/orchestrator.md#fixes-after-review).

New tasks start from the orchestrator's branch. Fixes needed before accepting
work go back to its agent with `mindhead send`. If the branch builds and its
tests pass, the orchestrator can accept it and divide the remaining fixes before
publishing. It plans those tasks before ending its turn, and accounts for every
finding by putting it in a task or saying why it was left out.

### Restarting the orchestrator

To give the orchestrator another model or harness and keep what it has:

```sh
mindhead orchestrate --restart --model opus
mindhead orchestrate --restart --harness codex
mindhead orchestrate --restart                  # the newest version of its harness
```

Or choose **Restart with…** in its “…” menu. It keeps its task list, branch, unpublished
work and count of starts. Its agents go on meanwhile, and news for it waits until it is up
again. With the same harness its conversation goes on. Another harness starts with a
[handover](WORKSPACES.md#the-handover) of the goal and the open tasks.

It waits for the end of a turn, and `--force`, a prompt in the terminal and a failed start
work as for [any agent](WORKSPACES.md#restarting-with-new-settings). `--restart` takes no skills or goal,
and doesn't go with `--reset`, `--pause`, `--resume` or `--issue`. To take back one that is
waiting, use “Take back” in the window, or `mindhead restart <workspace> --cancel` with the
orchestrator's workspace name.

### Starting afresh

`--restart` keeps. Starting afresh clears. Choose **Start afresh** on the project's Overview, on the orchestrator's Tasks
tab, or in its “…” menu, or run `mindhead orchestrate --reset`. It also appears in the finished Inbox entry when every
remaining task is done and there is nothing to publish. While the orchestrator
is busy, its controls say what it is still doing or waiting for.

Starting afresh clears its conversation and task list. Unpublished work is saved
under the ref named in the confirmation, in the project's mirror. The project
and its crew stay. The new orchestrator opens on the project's main branch and
can start tasks again, with its count of starts back at zero.

**Who does what** it decides per task, among the harnesses and models you allow, by
[Mindhead's notes](LOGINS.md#what-each-is-good-for): hard work to a strong model, small and
well-described work to a cheap one, a review to another maker's than the one that wrote
the code. If you want a certain one for something, say so in the goal.

Of a service with hundreds of models, like OpenRouter, `mindhead status` only says how many
there are. The orchestrator looks for one by its name, maker or description:

```sh
mindhead models glm flash                      # for every harness it may use
mindhead models "claude opus" --harness claude
```

It gets the ten that fit best, with price and context, under the names it can give to a task.
If you picked models for a harness, it only finds those. OpenRouter's list is narrowed
to what the project's key can use. If the check fails, the search says so and uses
the public list. OpenRouter guarantees only Anthropic's models with Claude Code.

A model you allow stays allowed whichever way OpenRouter routes it. For example,
`mindhead spawn --model openrouter/qwen/qwen3-coder:nitro` prefers speed and
`:floor` prefers a low price. With OpenCode and Pi, put `~via~` before each provider
slug in order, as in `openrouter/qwen/qwen3-coder~via~deepinfra~via~together`.
Mindhead restricts requests for that model to those providers. If none can serve it,
the request fails. OpenCode uses the same routed model for its small tasks, including
session titles, so those may cost more. Pi uses the selected model without a separate
title request. The order doesn't cover other models selected by extensions, project
settings or a later model switch.

You can also use a [preset](https://openrouter.ai/docs/guides/features/presets)
from your OpenRouter account, as in `openrouter/qwen/qwen3-coder@preset/your-slug`
or `openrouter/@preset/your-slug`. With a preset alone, OpenRouter picks the model
and the harness can't know its limits. Presets can change prompts and tools too.
If the crew lists allowed models for that harness, include the exact preset name
with its model, if any. Without a list, any model the logins can serve is available,
presets included. Shortcuts and presets leave OpenCode's separate title model alone.

It goes by usage as well. `mindhead status` shows it, for each harness and service it may
use, how full the plan is, when it starts over, whether the service is turning requests
away right now, and how many agents are on it. When it plans a task or starts one over
on a service that is limited or nearly used up, the answer says so, with the time and
what else is allowed and has room. It still gets what it asked for: your list and your
default are never switched for another one behind its back. A task on a service that is
limited until a known time waits for that, instead of starting an agent that would fail
at once, and its list of tasks says which service and until when. When an agent is
turned away by its service, Mindhead tells the orchestrator once, with what else has
room and the `mindhead restart` that moves the task and keeps its work, with `--force` if the
agent waits at a prompt. It suggests `restart` too when an agent's last turn failed, or when it
hasn't got a skill it was given.

### Restarting a task

The orchestrator has two ways to change what a task's agent works with:

| | `mindhead retry <task>` | `mindhead restart <task>` |
| --- | --- | --- |
| The work so far | thrown away | kept |
| Conversation | new | goes on, or a [handover](WORKSPACES.md#the-handover) for another harness |
| Attempts and starts | a new one | the same task, no new attempt, counts as no start |
| Host | can change with `--host` | stays |

```sh
mindhead restart api --harness codex
mindhead restart ui --skill webapp-testing      # or --no-skills
mindhead restart api --cancel                   # take back one that hasn't begun
```

With no options the agent gets the newest version of its harness. `--force` doesn't wait for
the end of its turn. What the restart keeps is in
[WORKSPACES.md](WORKSPACES.md#what-stays). Unlike yours, the orchestrator's restart doesn't
stop to name what is running in the workspace: with another harness or a newer version, that
ends.

- **Only what the crew allows** can be chosen: harnesses, models and skills, as for `spawn`
  and `retry`. If you take one away while the restart waits, it is called off.
- **A public skill that waits** for your approval or its assessment holds the restart back,
  not the agent, which goes on with what it has. If you refuse, the restart is called off.
- **Your restart comes first.** While one of yours is waiting, the orchestrator can't line up
  another for that task, and it can't take yours back.
- **It is for a task that has work.** A task that is done, dropped, not started yet or
  failed to start can't be restarted.

A command waits up to 60 seconds for the restart. A new image can take much longer, so after
that it answers that the task is being restarted, and the orchestrator is told later how it
went. The same goes for a restart that waits for the end of a turn, for a public skill or for a
stopped workspace to be started. Until then Mindhead keeps the request with the task, also over
a restart of Mindhead. Then it tells the orchestrator once: that it was restarted and on what,
why it failed, why it was called off, or that you took it back or did your own instead. Its list
of tasks says meanwhile that the task is being restarted, or what the restart waits for.

- **The last request counts.** One that is refused right away leaves the earlier one waiting.
- **A held one starts by itself** once its skills are ready. It still waits while the agent
  sits at a prompt, unless `--force` was given.
- **`--cancel` takes back** one that waits for the end of a turn or for a public skill. It
  can't stop one that is under way. Nor can it undo settings saved for a stopped workspace:
  restart it again with those it had.

The crew and the task are checked again when the restart begins, even on the next start of
a stopped workspace. Accepting, dropping or retrying a task takes back a waiting restart.
Without skill flags the agent keeps all its picks. `--skill` replaces them all, including
your personal copies, and `--no-skills` clears them. Skills shared with the project stay.

If you restart a task's agent, the orchestrator hears what it runs on. A change of harness
puts a task in review back to work whoever asked for it. The task history gives the harness
version where known. The same [rules for an interrupted restart](WORKSPACES.md#when-the-new-start-fails)
apply to a task's agent and to the orchestrator itself.

With [`mindhead usage bias`](USAGE.md) you can tell all your orchestrators which
services to prefer or spare. Each sees that in `mindhead status` only for services
its project allows. A harness or model you name for the task comes first. A service
with room comes before one turning requests away or nearly used up. Among choices
that suit the task and have room, the orchestrator prefers services marked “Use more”,
then those with no preference, then “Use less”. It can still use one you want spared.
When your preference decides the choice, it tells you so.

`mindhead status` also lists the hosts it may use: how many agents are on each, how many
workspaces are starting there right now, and how many starts failed there in the last hour.
Why one failed is in the message it gets, see [WORKSPACES.md](WORKSPACES.md#when-a-start-fails).

A task that is started over, by `mindhead retry` or by Mindhead after a first failed
start, waits until its last workspace is removed, so that the new one gets the task's
name again. A workspace that is still starting doesn't get to its end first: `mindhead rm`
and `mindhead retry` call its start off and answer at once, and the removal goes on
in the background. If it fails, the orchestrator is told. What was said to an agent that
couldn't be started goes to the one Mindhead starts in its place; `mindhead retry` throws
it away with the work. The orchestrator hears of tasks by their names. Where a workspace is called
something else, because another project has the name, it reads `docs (workspace docs-2)`.

When a task's first start fails, Mindhead starts it once more, and tells the orchestrator
in one line on which host and why. Each start is kept with the task, the last 20: on which
host, how it ended, and for a failure the reason and the step of making the workspace where
it happened. `mindhead show <task>` and the task's details list them when there was more
than one, or one failed.

Mindhead writes down who removed a workspace: you, the orchestrator, another agent or
Mindhead itself, with why, when, and the ref in the project's mirror that has its work, if
it was saved. It keeps the last 200, also over a restart. When a task loses its workspace
the orchestrator is told by whom and why, `mindhead show <task>` says it for the last
workspace a task had, and so do the task's details in its Tasks tab, on the board and in the graph.
Where it isn't known, nobody is named. The server prints a line for each as well.

When Mindhead finds an agent of the orchestrator that no task points at, because another
Mindhead planned it or this one's database was lost, it makes a task for it. Such a task
is marked as adopted in `mindhead ls` and `mindhead show`, in the Tasks tab and on the board, and
the server prints a line. The orchestrator is told once, and goes on with the task or drops
it with `mindhead rm`. `mindhead show` also says which workspace a task has, in what state, on
which host and since when, and `mindhead ls` names the workspace where it isn't called what the
task is.

A task that the orchestrator adds later usually comes from what earlier ones reported or
turned up, like a fix after a review. It names them with
`mindhead spawn --because cart-service,review --why "totals were rounded twice" "<task>"`. That is something else than
`--after`: the new task doesn't wait for them, and they may be done or dropped already. The reason
is one line of at most 200 characters. The orchestrator is asked for this, but a task without it is
planned all the same. `mindhead ls`, `mindhead show` and the task's history say what it came from, and
`mindhead show` on an earlier task says what it led to. On your machine `mindhead tasks` has the names under
BECAUSE, beside AFTER, once a task has any, and `--wide` adds the reason.

When it knows roughly how long a task should take, the orchestrator can say so with
`mindhead spawn --expect 20m` (or `90s`, `2h`, `1h30m`). Once the task's agent has been running for
longer, Mindhead tells the orchestrator, once, for how long it has been running, what it is
doing and what it changed so far. Nothing is stopped: it is a reason to look. Only the time the agent
runs counts, from when its workspace is launched: not while the task waits for other tasks,
for room or for a service, while its workspace is stopped or archived, while you have paused
the agents, or while its work is being reviewed. A task that is started over keeps what was
expected, and its time starts at zero. `mindhead show` and `mindhead ls` say both, and so do the task's details
in the Tasks tab.

### Skills for a task

Mindhead gives only the orchestrator the `find-skills` skill. When planning,
it can search with `mindhead skill find "browser testing"` and read a match
with `mindhead skill show webapp-testing`. The search stays on the controller.
It covers your library and the public skills you let the project use, without
those you refused. With [assessment](SKILLS.md#assessment) on, it can read a public
one only after a model looked at it. The
orchestrator is asked to prefer your library, check what the agent can run
and say in the plan why it chose a skill. Most tasks need none.

The orchestrator can give skills from your [library](SKILLS.md#a-skill-for-one-task) to a single
task: `mindhead spawn --skill webapp-testing`. `mindhead skill ls` shows it what there is. The task's
agent has them before its first turn, and the project's other agents don't get them. They are fixed
once the agent starts, except by two commands. [`mindhead restart`](#restarting-a-task) with
`--skill` or `--no-skills` changes them and keeps the work. `mindhead retry` starts a new agent,
which keeps them unless `--skill` names others or `--no-skills` drops them. If one can't be delivered, or you delete it, the orchestrator is told.

It can also give a skill from a public repository that you picked for the project:
`mindhead spawn --skill anthropics/skills/webapp-testing`. Whether it may is a setting of the project,
off, ask or allow, and `mindhead status` tells it which. Under ask, which it is unless you choose
otherwise, the task waits until you approved that content in the Inbox, while the others go on. The
orchestrator hears what you decide, with your reason if you refuse. Then it starts the task over with
another skill or with none. If you take the permission away while a workspace is being made, that start is
taken back, and the task waits again or can't start, as if you had done it before. You can also have a model [assess](SKILLS.md#assessment) each one first: then the task
waits for that, and the orchestrator can pick who does it with `mindhead skill assess`. More on that in [SKILLS.md](SKILLS.md#a-public-skill-for-one-task).

### What an agent is doing right now

Nobody has to ask the orchestrator for that, and no model is called for it. For a running task
the window has "What is it doing?" in the task's details in the Tasks tab, in a card's details on the
board and on the agent's page, and the command line says the same:

```sh
mindhead ls --now                 # every running agent, with or without a task
mindhead tasks --now              # a project's tasks
```

- What its harness says it is at: its status line, like `Grooving… (1m 8s · ↓ 488 tokens)` or the
  todo it is on. Claude Code, Codex, Gemini CLI, Qwen Code, Pi and Copilot CLI have one that can be read. For
  the others, and for an agent that isn't working, it is the agent's last message, if there is one.
- The command it waits for, and for how long. It is known for the harnesses whose record of the
  conversation Mindhead reads.
- How long ago its terminal last put something out, counted like for the signals below.
- How much it has changed so far.

The times go on by themselves, except those in the status line: they are from when it was read,
up to about 40 seconds ago. The orchestrator has it too, as
`mindhead ls --now` and in `mindhead show`, so it doesn't have to read a terminal for it.

### What happened to a task

Each task keeps a history, its last 200 entries: each start with its steps, what was said to its agent,
its questions, reports and answers, what the orchestrator was told, and what became of its workspace, each
with when and who caused it. `mindhead show <task> --history` prints it for the orchestrator, and
`mindhead show` says how long it is. In the window it is under "History" in the task's details, in the
Tasks tab and on the board.

`mindhead send` says how a message was delivered: typed into the running agent, kept until the agent has
started and heard its task, that the agent wasn't running and was started with it, or that its workspace
didn't answer in time, so that the message waits in its queue and goes in once. If that workspace can't
write down what was typed either, it says that the message may not have arrived. `mindhead send`,
`mindhead say` and `mindhead orchestrate` on your machine say the same. To an agent that waits at a prompt in its terminal nothing is
typed, since that could answer the prompt: the command says what the prompt says, and `--force` types it
there all the same. On your machine that holds only for the terminal the command saw running.
If it saw none and a prompt comes up, the text waits in the queue without force.

### What doesn't add up

```sh
mindhead tasks --wide             # also each task's workspace with its id, attempts, host, the step it starts at, and why it came from others
mindhead tasks --problems         # what doesn't fit together
```

The orchestrator has the same as `mindhead ls --wide` and `mindhead status --problems`. The second one lists:

- a task that is running without a workspace, with no start under way or one that got to none in 10 minutes;
- a workspace of the orchestrator that no task points at, unless it is archived or being removed;
- a workspace that has been starting, or on its way out, for more than 10 minutes. Mindhead counts from when it
  saw that begin, so after a restart of Mindhead from there;
- a task whose workspace has another name, which is so when the name was taken;
- a workspace that a task left behind when it was started over, if it is still there after 10 minutes, or is
  gone and the task's history doesn't say that it was removed.

It only looks. When there is nothing it says "Nothing stands out."

### Signals

Between finishing, asking and failing to start, an agent can get nowhere without anyone
hearing of it: a long test suite run over and over, or a `sleep 590`. Mindhead watches a
running task for signs of that, by itself and without a model. A signal that reached its
threshold is shown by `mindhead show`, one line each with its evidence, and `mindhead ls`
counts them (`2 signals`). When the workspace has said what it sees and nothing tripped,
`show` says that nothing stands out.

| Signal | What it looks at | Threshold by default | Evidence |
| --- | --- | --- | --- |
| quiet | time since the agent's terminal last put something out by itself, or since it began to work, stopped waiting or was given a prompt, if that was later | 5 minutes; while a command runs, that command's threshold | how long, and the command it is on |
| long command | time on one command that is still running, not one put into the background | 15 minutes; 5 if the command begins with a sleep of 5 minutes or more | the command, how long |
| repeated command | how often the same command ran and ended in the last hour | 3 times if one run typically takes 5 minutes or more; for shorter ones as often as makes 15 minutes at that typical time (the middle one of the runs, so that a single slow run changes little); 15 times however short, or if nobody knows how long it takes | the command, how often, how long one run takes |
| repeated error | how often the same failing output came in the last hour | 4 times | an excerpt, how often |
| no progress | tokens spent since the diff last changed, without what was read from the prompt cache | 200,000; 400,000 before the first change | the tokens, how long ago |
| overtime | running time beside what comparable tasks took | 3 times the middle one of them, at least 30 minutes, and not before the `--expect` time | how long, what they took, how many |

Comparable tasks are accepted ones of the same project: with the same harness and model if
there are at least three, else the same harness, else all. With fewer than three there is no
overtime signal.

A harness that shows no spinner counts as idle after a few silent seconds, even in the middle
of a command. So silence counts while the agent is working or idle, but not while it waits for
somebody, is starting or has ended. A command that is open in the harness's record counts in
these states too, and also while the agent waits in its terminal, but not while a question or
a publish request of its own is open: then that is the command it is on. Overtime goes by the
task's running time, whatever the agent does. What it repeated and spent counts in every state.
There are no signals for a task that isn't running, or whose workspace isn't. A signal whose
facts are missing is left out. The commands and errors in them come out of the workspace, so
`show` quotes each line that has one with `>`, like everything else an agent wrote. The Tasks
tab of the window shows the signals too.

When a signal trips, Mindhead also tells the orchestrator, with the evidence. Signals that trip
together come as one message:

> tests-e2e may be stuck: on one command for 5m 02s: `sleep 590`. Ran the same command 3 times,
> about 10m each: `bun test`. Nothing was stopped: look with "mindhead read tests-e2e" before you
> do anything.

It hears of each cause once per task: the kind of signal, with the command or the error it is
about. It isn't told again when that goes on for longer, or goes away and comes back; another
command or error is news. A silence during a command counts as the same cause as that command.
After 20 causes it hears no more signals of that task: the message that gets there still has all
that tripped together, and is the last one. A task that is started over begins with none. Nothing is
told while you have paused the agents, and what still holds is told once they go on. Nor is it while the task waits for an answer or is being reviewed, or for an agent that has
stopped or is stuck in its terminal, which the orchestrator hears of anyway.

Nothing is stopped or changed. The orchestrator's guide says that it is a reason to look, not to
interrupt: an agent that looks slow is often doing the right thing, and a nudge in the middle of a
long run makes it slower. It sends a correction only when what it reads warrants one.

Its manual says that the building is done by the agents it starts with `mindhead spawn`.
Not by helpers, subagents or workflows that its own harness brings along: those run on a
model nobody allowed, and Mindhead can't see or check what they do.

**Bringing it together** is its job as well. Each time it accepts a task it hears what is
still open, or that this was the last one and that it's time to test the whole, publish,
and report to you. If it ends its turn with something left that only it can go on with
(work to review, a question to answer, a task that couldn't start, everything merged and
you don't know yet), Mindhead reminds it after a minute. Once for each thing, so that the two
don't go round in circles.

You stay in charge of what matters:

- **Publishing** is asked of you, as one branch for the whole goal, unless the
  project lets agents publish. The next goal gets a branch of its own. Mindhead looks at
  the origin every two minutes while the orchestrator runs, so it knows by itself when the
  branch or its pull request was merged there.
- **What it may use** is in the project's Settings tab, under Orchestrator: harnesses, the models each of them
  may use, hosts, how many agents at once, and how many starts before a pause. With no models picked for a harness, its
  agents may use any that there is a login for, as they always could. `mindhead status`
  shows the orchestrator what it may use and which model a task gets when it names none,
  and how much of each service's plan is used up;
  a model that isn't on the list is refused, and the answer says which are. Tasks that
  are still waiting when you take something away don't start on it: the orchestrator is
  told, and starts them over on something it may use or drops them. Agents that are
  already at work finish on what they started with. The same from a terminal:
  `mindhead orchestrate --models claude=opus,sonnet;codex` (a harness named without
  models may use any, `--models all` takes every limit off). What the orchestrator itself
  runs on is picked separately and isn't limited by this. Its agents get its network,
  containers and limits, never more, and can't start agents themselves.
- **Pause** stops new agents and new messages; what runs finishes. Mindhead pauses by
  itself after 30 new agents, until you say that it may go on; then the count starts again.
  Another number, or no limit, is "Starts before a pause" in the same settings, or
  `mindhead orchestrate --starts 100` (up to 1000, `--starts none` for no limit). A new
  number doesn't end a pause.
- You can open any of its agents, answer a question in its place, or drop a task.
- **Archiving** one of its agents puts it out of the way. Mindhead tells the
  orchestrator once, sends nothing to it, and it takes no room. The orchestrator
  can't remove or start over a workspace you archived; `mindhead unarchive <name>`
  brings it back. The orchestrator itself can be archived once nothing runs under it.

It stays for the next goal, which it starts from the newest main branch. The
planning and the messages need Mindhead running, so for work that should go on
while your laptop is closed, run `mindhead serve` on a machine that stays on. Agents
that are already at work don't need it, and nothing is lost: it goes on where it
was.

**Open issues** of the project can be its goal, up to 10 at once. It gets their text,
quoted and marked as other people's words, and is asked to name each in what it publishes,
so that the merge closes it. In the window that is "Give to the orchestrator" in the project's
[Issues tab](INTERFACE.md#issues), for one or for those you ticked, or:

```sh
mindhead orchestrate --issue 12,15
```

**Starting it over**: `mindhead orchestrate --reset` puts a fresh one in its place, with a
new conversation, from the newest main branch. What it may use stays as you set it. The
old one's work is saved in the project's mirror first, and its tasks are cleared. That is
refused, with the reason, while it works, a task is open, or a question or a request to
publish waits. Agents it left behind stay, as ones of your own.

## The board and the graph

Both are tabs of a project's page. Open Projects and pick the project. The graph shows the
project's tasks even without an orchestrator. It has a button to start one or bring back the
archived one.

![The board of a project: a card for every agent and planned task, in the columns Planned, Working, Needs you, To check and Done](board.png)

The **board** has one card for every agent and every task that has no agent yet, in
columns: Planned (when there are tasks), Working, Needs you, To check, Idle (when somebody
is) and Done. A planned task is "Next" when it only waits for room, "Blocked" when its host is
offline or lacks required nesting support, its orchestrator is archived or its service turns requests away, and otherwise "Waiting". The card says for what, and
the graph and `mindhead tasks` say the same. A card that needs you has a link to its entry in the
[Inbox](INTERFACE.md#inbox), where you answer or publish. So has a planned task that waits
for your approval, and so have its details in the graph; it stays in Planned, with an amber edge. Filters narrow it to
tasks or other agents, a harness or a host, or widen it to all projects.

Drag a card to another column to start, stop, archive or bring back an agent; the card's
menu does the same. A task that is neither done nor dropped is finished only in one of two
ways:

- **Accept** it, when its card is in To check and the project has an orchestrator: pick
  "Accept" in the card's menu, or drag the card to Done. The orchestrator is told
  `The person accepts <task>: merge it.`, now if it is idle and after its turn otherwise,
  like a message from its message box. It merges with `mindhead accept` and handles any
  conflict; Mindhead merges nothing by itself here. The card stays in To check until then.
  It shows "Acceptance pending" and this browser won’t offer Accept again for that review.
- **Drop** it: pick "Drop the task" in its menu, or drag its card to the "Drop the task"
  area, which shows below the columns while the card is dragged.

Done takes no other open task, so a drag there never drops one.

![The task graph: tasks in columns by what they wait for and came from, with lines between them, the longest chain of unfinished ones marked, and the tasks on their own in a grid below](graph.png)

The **graph** puts each task to the right of what it waits for and of what it came from. A solid
line still blocks, a dashed one no longer does, and the longest chain of unfinished tasks is
marked: it decides how long the goal takes. A dotted line leads from an earlier task to one that
came from it, because of what it reported or turned up. It holds nothing up and never counts for
the longest chain, and where a task also waits for the one it came from, only the line of waiting
is drawn. The outline, the board's card and `mindhead tasks` say what a task came from as well.
A diamond on a card means that the task waits for something that isn't a task, like a host or
your approval.

A column has at most eight tasks. A longer one goes on in another column beside it, with tasks that
lead to the same ones next to each other, and no line runs behind a card. Tasks on their own, which
no line leads to or from, are in a grid below the others, by name, under a heading that says how
many there are.

Point at a task to see what leads to it and what it holds up or led to. Click it for its
description, report and host, what it came from and why, and to open its agent or drop it. "Show
only this" there, for a task that a line leads to or from, leaves only the task with all that leads to it and all that follows from it, also
in the outline, until you press "Show all tasks" in the toolbar. Finished tasks can be folded away,
and so can tasks without dependencies: those that come after no other task and came from none,
whatever else they wait for. "Show outline" is the same as a list, and is what a narrow window
starts with.

The graph is as you left it when you come back to it. What is folded, the one task that is shown,
and whether it is the graph or the outline, is kept for each project in this browser. How far it is
zoomed and where it stands is kept until the window is loaded again, and starts anew when you fold,
unfold or show only one task.

## Agents that start agents

Any agent can also start others for a task of its own. Inside a workspace,
`mindhead` is a different program, for the agent. A skill explains it to the harness.

```sh
mindhead spawn --name api "Add the endpoint. Tests must pass."
mindhead wait api                # its report, or a question it has
mindhead answer 3f9a… "Use a cursor"
mindhead take api && git merge refs/remotes/mindhead/api
mindhead publish                 # you approve it, then it's pushed from your machine
```

An agent only reaches the workspaces it started, and those never get more than
it has itself. At most 8 at a time, 3 levels deep. `mindhead sync` brings what is new
at the origin into its workspace.
