# Map

```
browser ─┐                                   workspace container
         ├─ HTTP, WebSocket ─ controller ─ engine CLI, via ssh ─ exec -i ─ supervisor ─┬ PTYs
mindhead ┘                        │                                                    ├ git
                                  └ mirrors ─ git over exec -i ────────────────────────┘
```

Three programs, one language:

- **The controller** ([src/core](../src/core), [src/server](../src/server)) on your
  machine. It knows hosts, projects and workspaces, and holds the keys and logins.
- **The supervisor** ([src/guest](../src/guest)) in every workspace. It owns the
  terminals and watches the agent. It is bundled into one file and put into the
  images when they are built. The same file is the agent's `mindhead` command, the
  harness hooks and the network gate.
- **The window** ([src/web](../src/web)), React, xterm.js and CodeMirror, gets the
  whole state on every change and sends API calls. What is only about looking
  (layouts, what you have seen, the theme) stays in the browser.

## Decisions

**The engine's CLI, on the engine's machine.** Not its API. `ssh host podman ...`
works with rootless Podman that has no service running, needs no port and no
context, and is the same code for both engines and for local and remote.
[transport.ts](../src/engine/transport.ts) is all of it. Profiles and build
contexts go through stdin, so nothing is left on the host. sshd allows ten
sessions per connection, so links are spread over several.

**`exec -i` is the network.** The link to a supervisor, forwarded ports and git all
run over the stdio of an exec. The protocol is length-prefixed frames
([protocol.ts](../src/shared/protocol.ts)): JSON for requests both ways, binary for
terminals and TCP.

**A forwarded port is a listener here and frames on that link.**
[forwards.ts](../src/core/forwards.ts) listens on this machine's loopback and
remembers what a person opened. [tunnel.ts](../src/shared/tunnel.ts) is one
connection, the same at both ends: each direction ends by itself, a broken connection
arrives as a broken one, and all connections of a workspace together have 1 MB on its
way at most, so that terminals don't wait behind a download.

**A preview is a second listener, with our script in the pages.** The window shows a
port in a frame of another origin, which it can't look into, and that is how it should
be. [core/preview.ts](../src/core/preview.ts) is a proxy in front of the forward that adds
one script to HTML documents and passes everything else on as it comes. The script
([preview/inject.ts](../src/preview/inject.ts)) lets a person pick an element, takes
pictures and collects errors, and talks to the window with messages. The page is an
agent's code and can say anything in the script's name, so the window takes it as
claims. The forward itself stays untouched. A screenshot that goes to the agent is saved
in the workspace, outside the repository, and the message describes the drawing in words
as well, so that nothing depends on the model reading it off the picture.

**A device is a server here and a port there.** [devices.ts](../src/core/devices.ts) opens
the serial line on this machine, and a program in the workspace connects to it through the
same kind of tunnel, begun from the other side. It speaks RFC 2217
([rfc2217.ts](../src/core/rfc2217.ts)), because the tools do. Passing a device into the
container would end at the first remote host, and at the first reset: the board comes back
as a new device, which a container that is running doesn't get. Two things can't be left
to the other end of a network. DTR and RTS have to change at the same moment to get into
the loader, and the built-in port of Espressif's chips needs another order, which esptool
can't know from there. Both are done next to the board.

**An SSH key is a signature from here and a socket there.** An agent's `ssh` asks an
ssh-agent, which is the supervisor ([ssh-agent.ts](../src/guest/ssh-agent.ts)). It only has the
public halves, and passes what is to be signed over the link. The controller
([ssh-keys.ts](../src/core/ssh-keys.ts)) looks whether the workspace still has the key, signs, and
writes the use down. So a key can be taken back, which a file in a container can't.

**Terminals belong to the supervisor.** It keeps a headless copy of every screen
and sends that to whoever attaches, followed by what comes after. The copy also
answers the questions programs ask their terminal, so an agent starts fine with
nobody watching. One of them is whether anybody wants to know how the program stands
(OSC 7501). Pi asks it, and then says when one of its dialogs waits for somebody.

**Containers are disposable, volumes aren't.** Starting a stopped workspace makes
its containers again, with current images. Code, home and nested images are
volumes. The labels on the main container are enough to find a workspace again
from a controller that has never seen it.

**Clones, not worktrees.** Each workspace has a repository of its own that borrows
objects from a read-only volume, so a new one is quick and small and no two share
a `.git`.

**A workspace says when its repository is different, the controller says how it stands
to the origin.** The supervisor ([guest/changes.ts](../src/guest/changes.ts)) looks every
few seconds while a terminal is active or one of git's own files was written, and
otherwise twice a minute. Next to the counts it tells HEAD, the branch, where the branch
left the origin, and one value that differs whenever any of that or the content of a
changed file does, because an edited line often leaves the counts as they were. What the
origin has, and whether what was published is merged, isn't a workspace's to say.
[origins.ts](../src/core/origins.ts) reads that from the mirror, from what Mindhead pushed
itself and from the git host. Every two minutes it fetches the mirror of each project with
a running workspace and asks about its open pull requests. An origin that can't be reached
is said to be so, and what was known stays. A workspace's own refs aren't touched by any
of this: what it builds on moves only with `mindhead sync`.

**A login is a provider's, a harness only says how it wants it.** The table of
[providers](../src/core/providers.ts) knows how to sign in and which program renews.
Each [harness](../src/core/harnesses.ts) lists the accounts it takes and in what form:
the files as they are, a variable, or its own part of a JSON file, which is filled in
from the login. So a new harness brings no sign-in along.

**One place has the login, and renews it.** Some services replace a login when it is
renewed, so two copies that both renew it end each other. Syncing copies between
machines can't win that race. So [logins.ts](../src/core/logins.ts) keeps the only
whole one. Workspaces get it with the refresh token blanked, and read the file again
when a request is refused. Mindhead doesn't speak the services' protocols: to renew, it
gives the harness the login with an access token that looks spent, in a container of
its own, and waits for the new one to appear.

**Skills follow logins over the link.** [skills.ts](../src/core/skills.ts) keeps a
person's library on the controller and sends each workspace the skills for its project and
those given to it alone, in one plan (`skillsFor` decides what is in it).
For an independent agent, the person's picks and the approved copies are kept together in
its workspace record.
[guest/skills.ts](../src/guest/skills.ts) puts them where its harness looks. Not an image
layer or a volume on the host: changes reach running agents, on any host, with nothing
left on the host outside the workspace.

[skill-repos.ts](../src/core/skill-repos.ts) keeps each public skill source in
its own bare repository. It uses the mirrors' git commands to fetch HEAD on
add or update. The three that come with Mindhead are fetched after a start, at the commit
named there. A setting in the store keeps which of them the installation was given, so that
one that was removed stays away. The controller stores the commit, projects and skill listing
in SQLite. It reads blobs at that commit for a preview or copy. The library
and the listing use the same checks and content revision. A copy keeps its
own files and a record of where they came from.

[public-skills.ts](../src/core/public-skills.ts) decides about those that an orchestrator
wants for a task. `waitsFor` says what a planned one waits for: nothing, an approval, or it
was refused, or an assessment. It is asked again on every look at the tasks and right before a workspace is made,
so the setting, the decisions and the repositories hold as they are then. The content is stored by its hash when the task is planned, and decisions by project
and hash. The Inbox entries follow from the waiting tasks, so a restart needs nothing special.
[skill-runs.ts](../src/core/skill-runs.ts) finds what can run in one.

[assessments.ts](../src/core/assessments.ts) has a model look one over first, where a project wants that. It picks
who does it, does each content once, and keeps the result by its hash; `waitsFor` decides what follows.
What is under way is in the store as well, so a restart does it again.
[skill-question.ts](../src/core/skill-question.ts) makes the question and takes the answer apart, and needs no
container for it. [answers.ts](../src/core/answers.ts) has a harness answer one question, by the `answer` in its
definition: a container with a network of its own and the [gate](../src/engine/gate.ts) that workspaces with an allowlist
have, with the login for the model (`forAnswer` in [logins.ts](../src/core/logins.ts)) and nothing else.

**The model says which service.** Claude Code and Codex work with one service for as long
as they run. A proxy in the workspace could hide that, but then every request to Anthropic
or OpenAI would go through it as well, and it would have to keep up with both. So there is
none. [models.ts](../src/core/models.ts) starts the program with the service's own
documented settings, and switching starts it over with `--continue`. Codex ties a
conversation to a service, so there it is a fork, without the reasoning that only the
other service can read ([harnesses.ts](../src/core/harnesses.ts), `CODEX_GOES_ON`).

**Another harness is another image, not another workspace.** A restart with one
([workspaces.ts](../src/core/workspaces.ts), `restartWith`) stops the containers and makes them
again from the new harness's image. The volumes with code, home and nested images are the
same, so nothing has to be copied. No harness reads another's conversation, so the new one is
typed a handover. Mindhead writes it from the store and from git
([restarts.ts](../src/core/restarts.ts)), not a model: the usual reason to switch is a harness
that is out of plan or stuck, so it can't be asked, and what was recorded needs no summary.
A model or skill change keeps the container and only starts the program over. The old settings
are stored until the new agent has lasted a few seconds, and put back if it doesn't.

**An orchestrator is told, it doesn't wait.** A harness can't be called back, only
prompted. So the orchestrator ends its turn, and the controller
([orchestrators.ts](../src/core/orchestrators.ts)) watches its agents and types the
news into its terminal ([messenger.ts](../src/core/messenger.ts)) when it is idle
and nobody is in the middle of typing there. A command that waits would run into
the harness's own time limit, and nobody could talk to it meanwhile. Messages and
tasks are in the database, so a restart loses none.

**The model plans, the controller runs.** Order, room, hosts and limits are plain
code. A task that comes after others starts from the orchestrator's branch, and
they only count as done once their commits are in it, which the controller checks
in its own mirror. What a task came from (`because` and `why`, worded by
[shared/origin.ts](../src/shared/origin.ts)) is only kept and shown: nothing waits for it.

**The fan-in is said, not hoped for.** What an agent does reaches its orchestrator once, as a
message. A model that ends its turn at the wrong moment would never be woken again, so
accepting a task answers with what is left, and what stays on its desk for a minute is
brought up once more. Each thing only once: the controller can't know whether it was
forgotten or left for a reason, and two programs that remind each other cost money.

**Notes are data with an author.** [about.ts](../src/core/about.ts) has Mindhead's own words for
each model, by service, with a pattern for its successors. A public catalog adds the facts
that age. Its words are only used where Mindhead has none, cut to one plain line and quoted
as the catalog's, because they end up in an orchestrator's prompt. The notes on harnesses
are in [harnesses.ts](../src/core/harnesses.ts). Nothing of a person's goes in, so an
orchestrator on any project reads the same. Of a service with more than 60 models all are kept,
but `models()` in [logins.ts](../src/core/logins.ts) only counts them, since that goes out with
every state and into every `mindhead status`. The window asks for them with `models.catalog`, and
an orchestrator searches them ([model-search.ts](../src/core/model-search.ts)).

**Conversations are searched where they are.** What was said to an agent is small and is what a
person looks for ("what did I tell it?"), so the controller keeps its own copy: the task, every
message, and the last words of each turn ([search.ts](../src/core/search.ts)). What the agent
wrote in between can be megabytes and stays in its workspace. Running ones are asked in
parallel, with a short time limit, and answer with the passages around the words, from their
harness's transcripts or from their terminal. A stopped workspace can't be asked, and the result
says so rather than pretending that nothing is there.

**The activity record has two writers, and neither speaks for the other.** The chat and the
timeline show one list. What Mindhead did or passed on (the task, messages, questions,
turns, checkpoints, task states) the controller records itself
([core/activity.ts](../src/core/activity.ts)). The agent's words and steps stay in the
workspace, in the harness's own transcript, which the supervisor reads when somebody asks
([guest/activity.ts](../src/guest/activity.ts)): tool input and output are large, and a
copy would be a second truth. What comes from there is cleaned and bounded, and can only
be what a transcript can say, never an event of the controller's. Where a transcript can't
be read, the page says that it has only the messages.

**Tests run where the code is.** The supervisor runs the command
([guest/tests.ts](../src/guest/tests.ts)) next to the worktree and keeps the runs next to
the agent's home, because only the workspace has the toolchain, and a run shouldn't end
with a window or a restart of Mindhead. What it reads back was written where the agent can
write, so reads are bounded and the controller checks each run again. The controller keeps
a copy, so that a stopped workspace still shows its results.

**The latest version is a fact, too.** [versions.ts](../src/core/versions.ts) asks the registry
once per start and puts the answer into the image's recipe. So "is it current?" is the
question whether an image with that name is there, as for everything else, and a version
that can't be built leaves the one before in use. Which agents may be started over is up to
the supervisor: it knows what else runs in there.

**Tags are hashes.** An image is named after everything that went into it, so there
is no "is it current?" and an upgrade builds next to what's in use.

**A cache countdown is what is written down, or nothing.** The supervisor reads
the time of the agent's last request, and how long the entry stays, from Claude
Code's and Codex's own record of the conversation
([guest/cache.ts](../src/guest/cache.ts)). Where the record doesn't say how long,
[core/cache.ts](../src/core/cache.ts) takes what the service documents
([providers.ts](../src/core/providers.ts)) and otherwise shows nothing: a
countdown that is wrong in the direction of "still warm" costs a person a whole
context. The window counts down by itself from the moment the entry arrives;
Mindhead only says when it has gone cold, and when it is gone.

**The supervisor says what it saw, the controller what that means.** Whether an agent gets
anywhere is told by its vitals ([guest/vitals.ts](../src/guest/vitals.ts)): the last output,
the command it is on, what it repeats, and the tokens since the diff last changed, from its
terminal and the harness's record. They are facts with times on the workspace's own clock,
sent when something in them is new. The harness's status line goes along with them
([guest/status-line.ts](../src/guest/status-line.ts)); [shared/now.ts](../src/shared/now.ts) makes of all this
what an agent is doing right now. Thresholds are in
[shared/signals.ts](../src/shared/signals.ts), so that time can go on, and a threshold change,
without the workspace.

## Where things are

| | |
| --- | --- |
| What a container may be | [engine/spec.ts](../src/engine/spec.ts), checked by [engine/audit.ts](../src/engine/audit.ts) |
| How a workspace is made, started, archived, removed | [core/workspaces.ts](../src/core/workspaces.ts) |
| What is said about a start that failed, and how many did | [core/starts.ts](../src/core/starts.ts) |
| Pinning and archiving | what all have in common [shared/organizing.ts](../src/shared/organizing.ts); in the window [web/organize.tsx](../src/web/organize.tsx); what is at hand is in [web/organize.ts](../src/web/organize.ts) |
| Images | [images/](../images), built by [engine/images.ts](../src/engine/images.ts) |
| Harnesses, and the logins each takes | [core/harnesses.ts](../src/core/harnesses.ts) |
| What harnesses and models are good for | [core/harnesses.ts](../src/core/harnesses.ts), [core/about.ts](../src/core/about.ts) |
| Which version of a harness | [core/versions.ts](../src/core/versions.ts) |
| Which model, and whose | [core/models.ts](../src/core/models.ts), picking one [web/models.tsx](../src/web/models.tsx) |
| Providers, and how to sign in to them | [core/providers.ts](../src/core/providers.ts) |
| The timers beside an agent: what a record of a conversation says about the prompt cache | [shared/cache.ts](../src/shared/cache.ts), read in a workspace by [guest/cache.ts](../src/guest/cache.ts); how long an entry stays [core/cache.ts](../src/core/cache.ts); what is shown [shared/timers.ts](../src/shared/timers.ts), [web/timers.tsx](../src/web/timers.tsx) |
| GitHub, GitLab, Gitea and the like | [core/forges.ts](../src/core/forges.ts) |
| Logins | [core/logins.ts](../src/core/logins.ts), in a workspace [guest/logins.ts](../src/guest/logins.ts), their page [web/logins.tsx](../src/web/logins.tsx), signing in [web/sign-in.tsx](../src/web/sign-in.tsx) |
| How much of a plan or key is used up, rate limits | [core/usage.ts](../src/core/usage.ts), what to make of the numbers [shared/usage.ts](../src/shared/usage.ts), in the window [web/usage.tsx](../src/web/usage.tsx) |
| Shared skills | [core/skills.ts](../src/core/skills.ts), in a workspace [guest/skills.ts](../src/guest/skills.ts), their page [web/skills.tsx](../src/web/skills.tsx) |
| Public skills for a task | [core/public-skills.ts](../src/core/public-skills.ts), in the window [web/public-skill.tsx](../src/web/public-skill.tsx) |
| A public skill's assessment | [core/assessments.ts](../src/core/assessments.ts), the question [core/skill-question.ts](../src/core/skill-question.ts), its container [core/answers.ts](../src/core/answers.ts) |
| Prompt templates and saved commands | [shared/snippets.ts](../src/shared/snippets.ts) (filling blanks, what is for a project), kept in [core/snippets.ts](../src/core/snippets.ts), their page [web/snippets.tsx](../src/web/snippets.tsx) |
| What an agent may ask | [core/agents.ts](../src/core/agents.ts); its command line is [guest/cli.ts](../src/guest/cli.ts), its manual [images/skill.md](../images/skill.md) |
| The orchestrator | [core/orchestrators.ts](../src/core/orchestrators.ts); its manual is [images/orchestrator.md](../images/orchestrator.md); what keeps it from being reset [shared/lead.ts](../src/shared/lead.ts) |
| What a person lines up for an agent, one message per turn | [core/queue.ts](../src/core/queue.ts), in the window [web/agent/lined.tsx](../src/web/agent/lined.tsx) |
| When nothing may be typed into an agent, since it waits at a prompt | [shared/prompt.ts](../src/shared/prompt.ts), the question in the window [web/at-prompt.tsx](../src/web/at-prompt.tsx) |
| Which models an orchestrator's agents may use | [core/allowed.ts](../src/core/allowed.ts), picked in [web/allowed.tsx](../src/web/allowed.tsx) |
| Mirrors, publishing | [core/repos.ts](../src/core/repos.ts) |
| Noticing what changed in a repository | [guest/changes.ts](../src/guest/changes.ts), [guest/repo.ts](../src/guest/repo.ts) |
| How a branch stands to the origin: behind, published, merged | [core/origins.ts](../src/core/origins.ts) |
| The window: its frame, sections and pages | [web/main.tsx](../src/web/main.tsx), [web/shell/nav.tsx](../src/web/shell/nav.tsx), [web/pages](../src/web/pages); an agent's page and its tabs [web/agent](../src/web/agent) |
| What needs somebody, and the Inbox | [web/attention.ts](../src/web/attention.ts), [web/inbox.ts](../src/web/inbox.ts), answered in [web/needs.tsx](../src/web/needs.tsx) |
| Reviewing changes | [web/changes.tsx](../src/web/changes.tsx) |
| Putting single hunks back | [guest/hunks.ts](../src/guest/hunks.ts) |
| Checkpoints of a workspace's code | [core/checkpoints.ts](../src/core/checkpoints.ts), in a workspace [guest/checkpoints.ts](../src/guest/checkpoints.ts), their timeline [web/checkpoints.tsx](../src/web/checkpoints.tsx) |
| The tabs of a project and of an agent | [web/views.ts](../src/web/views.ts), [web/views](../src/web/views); going there [web/route.ts](../src/web/route.ts), [web/nav.ts](../src/web/nav.ts) |
| What state something is in, and its sign | [web/status.ts](../src/web/status.ts), drawn in [web/ui/status.tsx](../src/web/ui/status.tsx) |
| Colours and controls | [web/theme.css](../src/web/theme.css), [web/ui.tsx](../src/web/ui.tsx), how to use them [UI.md](UI.md) |
| Boards and serial lines | [core/devices.ts](../src/core/devices.ts), [core/rfc2217.ts](../src/core/rfc2217.ts), [core/serial.ts](../src/core/serial.ts), [web/devices.tsx](../src/web/devices.tsx) |
| SSH keys for agents | [core/ssh-keys.ts](../src/core/ssh-keys.ts), types [shared/ssh-keys.ts](../src/shared/ssh-keys.ts); in a workspace the agent [guest/ssh-agent.ts](../src/guest/ssh-agent.ts), its part of `~/.ssh` [guest/ssh-files.ts](../src/guest/ssh-files.ts), the way through the gate [guest/ssh-proxy.ts](../src/guest/ssh-proxy.ts); commands [cli/ssh-keys.ts](../src/cli/ssh-keys.ts) |
| The network gate | [guest/egress.ts](../src/guest/egress.ts) |
| Finding words in what was said | [shared/search.ts](../src/shared/search.ts), [core/search.ts](../src/core/search.ts); in a workspace [guest/search.ts](../src/guest/search.ts), [guest/transcripts.ts](../src/guest/transcripts.ts); in the window [web/search.tsx](../src/web/search.tsx) |
| What an agent did, as chat and timeline | [shared/activity.ts](../src/shared/activity.ts), [core/activity.ts](../src/core/activity.ts), [guest/activity.ts](../src/guest/activity.ts), [web/views/chat.tsx](../src/web/views/chat.tsx), [web/views/timeline.tsx](../src/web/views/timeline.tsx) |
| What a running agent was seen doing, and the signals made of it | [guest/vitals.ts](../src/guest/vitals.ts), [shared/signals.ts](../src/shared/signals.ts) |
| What a running agent is doing right now | [guest/status-line.ts](../src/guest/status-line.ts), [shared/now.ts](../src/shared/now.ts), [web/ui/right-now.tsx](../src/web/ui/right-now.tsx) |
| What happened to a task, and what doesn't add up | [shared/history.ts](../src/shared/history.ts), [shared/problems.ts](../src/shared/problems.ts), [web/ui/task-history.tsx](../src/web/ui/task-history.tsx) |
| Test runs | [shared/tests.ts](../src/shared/tests.ts), [guest/tests.ts](../src/guest/tests.ts), reading results [guest/test-results.ts](../src/guest/test-results.ts), [web/views/tests.tsx](../src/web/views/tests.tsx) |
| Board, task graph, comparison | [web/views/board.tsx](../src/web/views/board.tsx), [web/views/graph.tsx](../src/web/views/graph.tsx), [web/views/compare.tsx](../src/web/views/compare.tsx), which has two versions of a file compared by [core/against.ts](../src/core/against.ts) |
| The preview's view: picking, errors, screenshots | [web/views/preview.tsx](../src/web/views/preview.tsx), [web/views/preview](../src/web/views/preview) |
| The preview: the proxy, the script in the page, what it and the window say to each other | [core/preview.ts](../src/core/preview.ts), [preview/inject.ts](../src/preview/inject.ts), [shared/preview.ts](../src/shared/preview.ts), [web/preview-bridge.ts](../src/web/preview-bridge.ts) |
| API methods | [server/api.ts](../src/server/api.ts) |

## On a host

| Name | |
| --- | --- |
| `mindhead-<id>`, `-engine`, `-gate` | containers of one workspace |
| `mindhead-<id>-code`, `-home`, `-engine` | its volumes |
| `mindhead-<id>`, `mindhead-out` | its network, and the one gates go out through |
| `mindhead-repo-<project>` | the project's objects, read-only for workspaces |
| `mindhead-room-<id>` | somebody signs in, or a login is renewed; gone afterwards, with its network |
| `localhost/mindhead/...` | images |

Everything has the label `mindhead.managed=1`. To take all of it away from a host:

```sh
docker rm -f $(docker ps -aq --filter label=mindhead.managed=1)
docker volume rm $(docker volume ls -q --filter label=mindhead.managed=1)
docker network rm $(docker network ls -q --filter label=mindhead.managed=1)
docker rmi $(docker images -q --filter label=mindhead.managed=1)
```
