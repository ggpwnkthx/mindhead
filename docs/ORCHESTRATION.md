# Orchestration

![An orchestrator with its tasks: two agents at work side by side on two machines, one task waiting for both, one done](orchestrator.png)

## An orchestrator for a project

One agent per project can lead the others. Pick "Orchestrator" in the start box
and say what you want, or:

```sh
mindhead orchestrate "Add invoices: model, API, table, docs" --agents claude,codex --hosts local,build-server
mindhead orchestrate --models claude=opus,sonnet;codex     # its agents may use only these models on Claude Code
mindhead tasks
```

It reads the code, splits the goal into tasks and says which come after which.
From there Mindhead does the running: it starts an agent for each task in a
workspace of its own, as soon as what the task waits for is merged and there is
room, on the host with the least to do. When an agent finishes, asks something or
gets stuck, Mindhead writes that to the orchestrator, which looks at the work and
merges it, sends it back or answers. In between it sits idle, costs nothing, and
you can talk to it. Its list of tasks is next to its terminal.

**Who does what** it decides per task, among the harnesses and models you allow, by
[Mindhead's notes](LOGINS.md#what-each-is-good-for): hard work to a strong model, small and
well-described work to a cheap one, a review to another maker's than the one that wrote
the code. If you want a certain one for something, say so in the goal.

It goes by usage as well. `mindhead status` shows it, for each harness and service it may
use, how full the plan is, when it starts over, whether the service is turning requests
away right now, and how many agents are on it. When it plans a task or starts one over
on a service that is limited or nearly used up, the answer says so, with the time and
what else is allowed and has room. It still gets what it asked for: your list and your
default are never switched for another one behind its back. A task on a service that is
limited until a known time waits for that, instead of starting an agent that would fail
at once, and its list of tasks says which service and until when. When an agent is
turned away by its service, Mindhead tells the orchestrator once, with what else has
room and the `mindhead retry` that moves the task.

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
- **What it may use** is in the project's settings: harnesses, the models each of them
  may use, hosts, and how many agents at once. With no models picked for a harness, its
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
  itself after 30 new agents, until you say that it may go on.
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
