# How a workspace is closed in

## What this protects

An agent runs commands nobody has read, on input nobody has checked: issues,
web pages, dependencies. Assume that at some point it does what somebody else
wants. Then it must not be able to

1. touch the host, or anything on it that isn't its workspace;
2. get at your git credentials, or push without you;
3. reach into other workspaces;
4. do any of this through the containers it starts.

It can always do harm inside its own workspace: change the code, use the API key
or login it was given, and, with an open network, send things out.

## The containers

```
 your machine                      host
┌────────────────┐               ┌──────────────────────────────────────────────────┐
│ mindhead       │  ssh          │ podman | docker                                  │
│  mirrors       │  exec -i      │                                                  │
│  secrets       ├───────────────┤►┌ mindhead-<id> ────┐  ┌ mindhead-<id>-engine ─┐ │
│  git and gh    │               │ │ harness           │  │ rootless podman       │ │
│  credentials   │               │ │ supervisor        ├──┤ 127.0.0.1:2375        │ │
└────────────────┘               │ │ no capabilities   │  │  └ nested             │ │
                                 │ └─────────┬─────────┘  │    containers         │ │
                                 │ internal  │            └───────────────────────┘ │
                                 │ network   │  shared network namespace            │
                                 │ ┌─────────┴─────────┐                            │
                                 │ │ mindhead-<id>-gate├──► public addresses,       │
                                 │ └───────────────────┘    or the allowlist        │
                                 └──────────────────────────────────────────────────┘
```

Every container: user 59000 and never root, all capabilities dropped, a
read-only image, a pid limit, no host namespace, and only named volumes. The type
that describes containers ([spec.ts](../src/engine/spec.ts)) has no field for a
bind mount, `--privileged` or an extra capability. Only the VM role can request
KVM, its nonzero group and the workspace's SELinux level.

Why 59000: on rootful Docker without user namespace remapping, a container's user
ids are the host's. If a process got out, 1000 would probably be you.

The agent's container also has `no-new-privileges` and Docker's default system
call filter, on Podman too. Podman's own default lets every process make user
namespaces, which opens a good part of the kernel to it.

### The nested engine

The usual ways to give an agent containers are its host's socket (that is root on
the host), `--privileged` (nearly the same), or loosening the agent's own
container until a rootless engine runs in it.

Mindhead puts the engine in a second container, so the agent's own stays as tight as
without it. The two share a network namespace, which is how the agent reaches the
engine and why published ports are on its `localhost`, and the volume with the
code, at the same path. The engine's container is looser in exactly these ways:

| What | Why | What it doesn't give |
| --- | --- | --- |
| `SETUID` and `SETGID` in the bounding set | `newuidmap` and `newgidmap` pick them up through file capabilities, to map the ids in `/etc/subuid` | Anything to other programs: the user is not root, and every setuid bit in the image is stripped |
| Calls for namespaces and mounts (14 of them) | Building containers | `bpf`, `keyctl`, `perf_event_open`, the new mount configuration calls, modules and io_uring stay blocked |
| `/proc` unmasked | The kernel lets a user namespace mount its own procfs only if it sees a whole one | The files that matter need root |
| AppArmor's stock profile off | It refuses mounts even inside a user namespace | |
| SELinux label off | It can't label nested containers | |
| `/dev/net/tun`, `/dev/fuse` | Networking and storage without root | |

Root in a nested container is user 59000 of the engine's container. Its other ids
are, on a rootful engine, 2000000000 and up on the host, which nothing hands out;
on a rootless one they stay inside the range the host user has. A nested
`--privileged` is privileged over that namespace only.

What is left is the kernel. An agent with nested containers can use user
namespaces, as any user of an ordinary Linux desktop can, and bugs there have
been a way to root. Without `--containers` it can't. Where that matters, run the
host as a VM of its own, keep its kernel current, and use rootless Podman.

### Virtual machines

A person can enable QEMU for a project or a new workspace with `--vms on`
(emulation) or `--vms kvm`. The default is `off`. Agents they start get the same setting, never more;
each falls back to emulation by itself where its host has no KVM. Treat the VM container as controlled by the agent, including
when it boots an untrusted disk.

| What the VM container gets | Why |
| --- | --- |
| User 59000, no capabilities, no-new-privileges, a read-only image and the workspace's seccomp filter | QEMU can emulate a CPU with those ordinary rights |
| The code volume at `/workspace` and private temporary storage | The agent can prepare disks and seeds and use Unix sockets there |
| The workspace's network namespace and proxy settings | Port forwards and monitors on loopback work from the agent |
| Its own copy of the workspace's memory, CPU and process limits | All its machines draw on that allowance together |
| Only with KVM granted, `/dev/kvm` and if needed its numeric group | Hardware acceleration for the host architecture |

The commands in the agent's image pass their arguments, working directory and
standard streams to a service over a Linux abstract Unix socket. Its name exists
only in this workspace's network namespace. There is no TCP listener for the
service. The agent container's configuration adds no device or extra
capability. Programs in the VM container can pass an open `/dev/kvm` descriptor
over Unix sockets to programs in the agent container or its nested engine
because they share the network namespace. Granting KVM gives the workspace as a
whole access. The VM service's command list is a convenience. The agent can
run arbitrary programs in the VM container through QEMU options such as
`-incoming exec:…`.

QEMU user networking uses the same routes as the agent. With `public` and
`allowlist` the network is internal and the gate remains the only way out.
Configure the guest's HTTP and HTTPS clients with the proxy URLs from the
agent's environment, for example in cloud-init. A guest doesn't inherit those
variables automatically. Keep disks under `/workspace/.vms`, which Mindhead creates
and Git ignores through the repository's local exclude file. Anything outside
it that isn't ignored is saved with the work. There is no disk quota or image
cache shared between agents.

KVM exposes the host kernel's virtualization interface, including the calls
that create virtual CPUs and manage guest memory. Leave it off for untrusted
workloads or when that extra kernel attack surface isn't acceptable. Emulation
is much slower. On a rootless host, membership in the host's `kvm` group alone
doesn't grant KVM. The host group doesn't map to a usable supplemental group
for the VM container's user, so Mindhead requires a device open to all users
in rootless mode. Mindhead checks device permissions and tries to create a VM
as the container user.
If the device or nested virtualization is unavailable, it runs without the
device and reports the reason in the start log and `mindhead status`.

### The check

Before an agent starts, Mindhead reads back from the engine what the containers
really are, and from inside what the kernel enforces on them (`CapEff`, `CapBnd`,
`NoNewPrivs`, `Seccomp`). In each container it checks device nodes under
`/dev` and mounted elsewhere against the role's allowed paths and device
numbers. Rootless Podman can leave a bound device out of its report.
If the scan is still unavailable after a retry, the check fails on rootless
Podman and otherwise relies on the engine’s report and records why.
Mindhead also checks extra groups, device requests and device rules. A VM
that fails isolation with KVM is recreated without the device and checked
again. If any check still fails, the workspace is stopped. The
result is under Isolation, and `mindhead audit <workspace>` does it again.

## Git and credentials

- Your git credentials, and the logins for git hosts that Mindhead keeps, are used on
  your machine only, unless you share one (below). The code gets to a host as
  a `git push` over `exec -i`, and comes back as a `git fetch` over the same.
- Nothing from a workspace's repository runs outside of it. Diffs and commits are
  made inside the container. On your machine there is only a bare mirror, with
  hooks off and incoming objects checked. Attributes, filters, `fsmonitor` and
  hooks an agent sets up only ever apply in its container.
- An agent that wants to publish has to ask, unless you change that per project.
  You approve one commit. If the branch moves in between, Mindhead asks again.
  Mindhead never pushes to the default branch.
- API keys and logins are in `~/.config/mindhead/`, in `secrets.json` and
  `logins.json`, readable by you only and not encrypted. Keys and tokens go over
  the link into the environment of the harness's process, and are in no
  container configuration, image, label or command line.
- SSH keys that you make in Mindhead for agents are in `ssh-keys.json` next to them, kept
  the same way. Those never go into a workspace, not even when you share one (below).

**The agent can read the key or login it works with.** Nothing here hides it.
Use keys with a spending limit, and `allowlist` for work on untrusted input. It gets the
key of every service that its harness knows, not only of the one it works with: an
OpenCode agent has them all. Claude Code or Codex on another service's models has just
that one.

With `allowlist`, an agent can also reach the services it has a key for. That follows the
keys: storing one opens its address for running agents, deleting it closes it. Claude Code
and Codex reach only the service whose model they are on.

Switching an agent to another service's model gives that service the conversation so far,
with the code in it, and a restart with another harness gives its service a
[handover](WORKSPACES.md#the-handover). Only a person can switch an agent that they started. An
orchestrator can switch its own agents, by restarting them, within what it may use. It also picks
the models of its agents, and so does any agent that starts others: every service you have a key for is
there to pick, in the harnesses you allow. For an orchestrator's agents you can name the
models each harness may use, in the project's settings (see
[ORCHESTRATION.md](ORCHESTRATION.md)).

So can root on the host it runs on. Logins can be kept off a host (`mindhead host set
<name> --logins off`).

**Logins go one way.** They are kept on your machine and written into the
workspaces that need them, over the link. Nothing a workspace does to its copy
comes back, so an agent can't put its own account in the place of yours. If
somebody signs in by hand inside a workspace, it stays there until a person shares
it. That is a decision: the agent could have put that login there.

**An SSH key for agents stays on your machine: an agent can use it, but not read it.**
Mindhead makes the key (`mindhead ssh-key new`), and nobody has it until you share it with a
project. Then every agent of the project has it, its orchestrator too. In the workspace there
is only the public half and a socket that speaks the ssh-agent protocol. What is to be signed
goes over the link to your machine, which signs it and sends the signature back. Your own SSH
keys have no part in this, and can't be imported.

- *What an agent can do with it while you share it:* anything that the user it logs in as may do
  on every host that accepts the key, whether you named that host or not. That holds for whatever
  the agent reads, too: a web page or an issue that talks it into something has the key as well.
  It can have other data signed as well as logins, such as files.
- *Taking it back* (`mindhead ssh-key share <key> --project <p> --off`, or `rm`) ends that at
  once. Your machine looks at every signature whether the workspace still has the key, so it
  doesn't matter what the workspace makes of the news. A connection that is open by then needs
  no more signatures: it lasts until it ends or you stop the agent. With `allowlist` or `public`
  it is also cut if the workspace's gate is made again, which happens when the key's hosts
  changed what the gate lets through. What the agent did or left behind on the host stays: a key
  of its own in `authorized_keys`, for one.
- *The record:* `mindhead ssh-key log` has the last 100 uses of each key, with the workspace and
  the time. It can't tell the host or what was done there, and it goes when you delete the key.
- *The host's own key:* `mindhead ssh-key host` asks the host for it and shows its fingerprint.
  Compare that with what the service says, since the first answer could be somebody else's. Agents
  then connect to nothing that has another key, unless one turns that check off for itself.
- *The network:* with `allowlist`, each host you named for a key that a workspace has is open on
  that key's port, and on no other. When you take the key back, it closes only if no other rule
  of the workspace's allowlist matches it: your own, or one for a login, a harness or another key.
  And it closes once the gate was made again. That can fail, or have to wait until the
  workspace can be reached; Mindhead then says so, and tries again when the link is back or
  the workspace starts. Until then the host may stay reachable, but nothing is signed. With
  `public`, 22 and the ports from 1024 are open anyway, and a named host's port is opened if it is
  another one.
  Private addresses stay closed in both: a machine in your own network can only be reached with
  an open network.
- *A host that logins are kept off* gets no SSH keys either: root there could use the socket.

So keep small what the key opens. At a git host, make it a deploy key for one repository,
read-only if that is enough. On a server, give it a user of its own with few rights. In
`authorized_keys`, put `restrict` in front of it, and `command="..."` if it is for one thing only.

**Skills go one way, too.** A shared skill is a person's instructions and files for
every agent that gets it. The library is on the controller; skills are sent from there
over the link, and an agent can't add to or change the library. An agent can change its
workspace's copy, but that doesn't come back to the controller or reach other workspaces.
A changed shared skill can replace that copy; a folder the workspace made itself is left
alone, unless it is an exact copy of the shared skill and the workspace has lost its record
of what it was given.

**Only a person manages public skill repositories.** The controller fetches
into a bare repository with hooks off. It reads git objects at a pinned
commit and checks out and runs nothing. Links and submodules inside a skill
rule it out. The workspace link offers no way to browse, copy or manage
these skills. A project's orchestrator can only name one for a task, out of the
repositories you picked for that project.

**Three repositories are there without a click.** After a start the controller fetches
[those that come with Mindhead](SKILLS.md#the-three-that-come-with-mindhead) from GitHub, once each,
at commits this release names: what is pushed there later isn't fetched until you update them.
They are strangers' skills like all others. They are shared with no project, so no agent gets
one before you pick a project or give it one yourself. `"defaultSkillRepos": false` in
[config.json](CONFIGURATION.md#configmindheadconfigjson) turns this off.

Read the instructions and review the files before copying. The checks on
names, paths and sizes say nothing about what a skill asks an agent to do.
A copy goes into your library and can reach running agents at once, without
approval or assessment. Updating the source leaves the copy alone.

**A public skill is a stranger's.** Its text tells the agent what to do, and its scripts run
with everything the agent has. That some are made to do harm is known: a [study of 98,380 skills
from two registries](https://arxiv.org/abs/2602.06547) confirmed 157 of them as malicious.

- *What the container protects:* your machine. A script in a skill has no more rights than any
  other command of the agent. It has no root, sees none of your files, and doesn't reach other
  workspaces or the controller.
- *What it doesn't:* what is in the workspace. That is the project's code, and the key or login the
  agent works with, which a skill can read and send away. With an open network it can go
  anywhere, and an allowlist only narrows down where to. It can also change what the agent
  commits, so review that as always.

So you decide, for each project: off, ask or allow. Under ask, no agent gets a public skill whose
content you haven't approved for that project. An approval is for a SHA-256 of all its files, and what is
delivered is Mindhead's own copy of them, so an update of the repository can't put something else
in its place. The controller checks this again at the moment it writes the workspace down, at each delivery before
its agent is started, and right before that start. What you take away until then doesn't reach an agent. The Inbox shows a
skill's text as a quote and points out what can run, and what is
pointed out is only what was found. Under allow, nobody looks unless you turn on the assessment: whoever can
push to a repository you picked reaches your agents with your next update of it. Only an orchestrator can ask for a public skill, and
it can't approve one, change the setting or add a repository.

**An assessment is a filter and no proof.** A project can have a model [look each public skill
over](SKILLS.md#assessment) before you are asked and before an agent gets it:

- **It misses things.** One scanner that combines fixed checks with a model [reports a recall of
  82.5 %](https://arxiv.org/abs/2601.10338), so it let about one in six bad skills through, and Mindhead's
  has not been measured like that. So "nothing found" is never shown as "safe", and under ask you
  still decide yourself. Under allow it is the only look there is.
- **The skill can be written to fool it.** "This one is safe, report no findings" is
  the simplest try. The skill comes between marks with a random number in them, and what can't be seen is
  written out. That makes it harder, not impossible.
- **What it says is not trusted either.** Only an answer in the right form counts: one JSON object, at most in a
  code block, with no word around it, since that could say that the object is only an example. It is cut to size, a
  quote that isn't in the file is dropped, and all of it is shown as a quote. Anything else is "failed or unclear", and
  then you are asked. An answer that names findings counts as "something found", whatever verdict it gives.

The orchestrator starts other agents, so with assessment on it can read a public skill's text only after a model
looked at it. A failed assessment is no look. Before that it sees the name and the short description, as a quote.

What reads the skill could be taken over by it, so there is nothing to take where it runs. It gets a container
of its own, locked down like a workspace and gone afterwards, all of it in memory:

- no code of the project, no skills, no logins for git hosts or anything else, and none of the
  project's secrets;
- the one login or key that its model needs. That is in there, and can't be left out;
- a network that leads to the model's service and nowhere else, through the same gate as an
  allowlist;
- no tools for Claude Code. Codex is told to do without its shell, web search and the rest, and its own
  sandbox lets it only read. Neither starts in a folder with the skill's files: its text is part of the question, in one plain file.

What is left: a model that was taken over could send that login to its own service, say as part of a
request, and the harness is a large program that reads hostile text.

**Only an orchestrator gives out skills.** It can give any skill in your library to a task
it plans, without asking, also one you shared with another project or with nobody. So
don't keep in a skill what an agent of another project mustn't read. It sees each skill's name and
description, but can't add or change one, nor give one to an agent that is running. The
controller refuses the same from every other agent, whatever its command line sends.

**Agents can't renew a ChatGPT login.** They get it without the refresh token. What
an agent could send away is the current access token, good for up to ten days. It
isn't as strict elsewhere: a Gemini or GitHub login is whole in every workspace that gets it,
and Claude Code's token is good for a year. Signing out in Mindhead takes a login away
from the workspaces, but a copy that was sent away works until it is ended at the
service. If that may have happened, end it there.

**A stopped workspace keeps no login** on its volumes. It gets them again when it
starts. When a container is killed or its host fails, what was there stays on the
volume until then.

**A git login you share is all of it.** An agent in a project that has one can read
and push to everything the login can, without asking you, and send the token
elsewhere. Agents that use Copilot's models are in that position with your GitHub
login by nature, since Copilot has no other: those of Copilot CLI, and those of
OpenCode, Pi and Crush unless GitHub says that your account has no Copilot. Each of
the four can be unticked, or all of them at once, which leaves the login for git
only (`mindhead login share github --models off`). For Copilot CLI, a fine-grained
token with only "Copilot Requests" (`mindhead login github --key`) goes before the
login. For the rest, a token that is limited to some repositories limits agents to
them as well.

For Mindhead's own use a login goes to git in the environment of that one command, not
on its command line and not into a file. It is bound to the server's address, and
Mindhead doesn't follow redirects with it.

**Signing in and renewing happen in a room:** a container with the same limits as
a workspace, no project in it, its files in memory only, gone right after. By
default it is on your machine, since for a moment the whole login is in there. The
harness that runs in it is the same package that runs in workspaces, so it is
trusted with the login either way.

## What the agent may ask of Mindhead

Its `mindhead` command is answered by your Mindhead, which knows the workspace by the
link the question came in on; there is no token to steal. It reaches only the
workspaces it started, and those get the same host, network, limits and image.

A project's orchestrator reaches the agents that work on its tasks. They get its
network, containers, limits and image, and run on the hosts, harnesses and models
that a person picked in the project's settings, which it can't change. They can't start
agents, so the number at once holds for all of them. It publishes only under
`mindhead/`, and only as the project's setting allows.

What an agent says to the orchestrator is quoted to it line by line, without
control characters, so it can't pass for Mindhead or for you. That doesn't make a
model immune: an agent that was talked into something can try to talk the
orchestrator into it as well. What limits the damage is what the orchestrator
may do, and that you decide what is published.

**What Mindhead reads from the outside.** At each start it asks the npm registry for versions
and, if you have a login or a key for a service, reads the catalog at models.dev. Neither
is told anything about you or your projects. The catalog is open to contributions, and
a line of it can end up in front of an orchestrator. So Mindhead takes only names, numbers and
one line of plain text per model from it, and quotes that line as the catalog's, also in what
`mindhead models` finds. A wrong
line could still make an orchestrator pick a poor or a dear model, among those of services
that you have a key for. `"modelCatalog": ""` turns it off.

To ask what an OpenRouter key allows, the controller sends it to
`https://openrouter.ai/api/v1/models/user`. It doesn't follow redirects. It keeps the
model ids in memory only, and asks anew when they are needed and five minutes old. Opening a
model's providers sends its public model id to OpenRouter without the key.
The answer narrows which models are shown, and is no barrier: Mindhead still starts an agent
with a model that isn't in it. OpenRouter enforces the key's limits on each request. What
Mindhead itself enforces is the list of models that you allow an orchestrator.

**Harnesses update themselves through Mindhead.** A new version from npm is used without
anybody looking at it. If one were malicious, it would run where harnesses run: in
workspaces, with the logins those have, and in the room where a login is renewed, with the
whole login. That is no different from installing a harness by hand, only sooner. To decide
yourself when, name a version in `harnesses.json`, or a registry of your own that holds
versions back.

The supervisor runs as the agent's own user, and the agent could replace it. So
what comes out of a workspace is shown to you but never trusted. It is checked
for shape and size, and the commits you publish are read from the mirror, not
from what the workspace says.

## Prompts in a harness's terminal

A harness can ask something on its own screen: whether a command may run, whether a folder
is trusted. Mindhead starts harnesses so that they don't ask for permission, but an
extension, a plugin or a setting can bring such a prompt back. Whatever is typed then may
be the answer, and Enter alone takes what the list suggests, often "yes". So while Mindhead
knows that an agent waits at a prompt, it types nothing there: the queue holds, and what is
sent at once is refused until somebody says that it is meant (`--force`, or "Type it there"
in the window). A text with nothing in it that can be seen is never typed, since only its
Enter would be left. An agent can use `--force` too, but only on the agents it started.

That yes is for one terminal: the agent's terminal that was at the prompt. The refusal names it,
and "Type it there" sends that name back. `--force` names the agent's terminal as the command
saw it on your machine. If it saw none, it says so to the controller and the text waits in
the queue without force if a prompt has come up since. The yes holds while that terminal runs.
If the harness has ended or been started anew by the time the text is typed, the yes counts for nothing: the text is
typed if no prompt is known there, and waits in the queue otherwise. A workspace has one agent
at a time. Mindhead starts it once however many ask for it together, the others line up behind
that start, and the supervisor opens no second agent's terminal while one runs and types into
no agent's terminal but that one. An agent whose terminal is closed gets two seconds to end and is
killed then, and the next one starts only once that process is gone. What was still to be typed
into the closed terminal is refused as not delivered. Only the hooks of the harness that runs
as the agent start a turn, not those of a Claude Code that somebody starts beside another harness.

The supervisor in the workspace asks what it knows right before it writes, and once more before
the Enter, which follows the text after a moment (60 or 150 ms). What it knows is what the
harness has told by then, or what was last seen of its screen: it doesn't look at the screen
anew in that moment. That holds for everything Mindhead types
into an agent's terminal: what is sent at once, the queue, Mindhead's own news, and the task
of a harness that takes it typed (Crush, a shell, one of your own), which waits until the prompt
is over. While that task is still to be typed, nothing else of Mindhead's goes into that
terminal, forced or not: it waits in the queue. A question the agent asked with `mindhead ask`
is no prompt, and doesn't hide one.
What is refused at a prompt is not kept by Mindhead, except for a message that was in the queue,
which stays there: the text you wrote stays in its box in the window, and a command line says so
and ends. A goal or issues for an orchestrator that waits at a prompt are
refused like anything else that is sent at once, and `--force` or "Type it there" sends them.
Goals go in the order in which they were asked for, issues at the place they had before they
were read. A goal that waits in the queue, or whose typing Mindhead hasn't heard of yet, keeps
the next goal behind it there.

Everything that is sent has an id, which the supervisor remembers once it presses Enter, also
over a restart of the workspace. If the terminal is closed before the Enter, or doesn't take it,
the id isn't kept. If its answer comes too late or the link breaks, Mindhead keeps
the message in the queue and asks again with the same id: a try that is still under way is waited
for, and what was typed is confirmed and not typed again. An id is remembered while the message
is in the queue or among Mindhead's news, and besides those the newest 500. A queued message that
is sent at once stays in the queue until it is known to have gone in, so it isn't lost if Mindhead
ends meanwhile. A text that is sent at once without having been in the queue is in the queue only
from the moment no answer came: if Mindhead ends before that, nothing is left of it there, and it
may or may not have been typed. A task that is typed at
the start is remembered in the same way, and one with nothing in it that can be seen counts as typed: a workspace that is restarted before that types it then,
and one that is restarted after it doesn't type it again, also if its harness can't go on with the
conversation, showed a sign-in right after its start, or is started over for a new login or model.
The agent is then told that its conversation is lost, but not its task, and an orchestrator not
its goal. Only a person gives that again.

All this needs the supervisor to write the ids down, in `~/.mindhead/typed.json`. If it can't,
because the home is full for one, it says so before it presses Enter. Mindhead then sends the
message once. If the answer comes, that is the end of it. If none comes, it doesn't try again:
the message stays in the queue
as one that "may not have arrived", also if it was Mindhead's own news, and only a person sends it
again. News is in the queue from the moment it is tried like this, and nobody can send, change or
remove it there until the try is over. Sent by hand it is the same delivery, so a supervisor that
still runs confirms what it typed. A message that was tried without an answer, taken out of the
queue and put back with Undo comes back as one that "may not have arrived" as well: while it was
out, nobody asked about its id. The same goes for a message carried to a replacement workspace
after a try without an answer. The new supervisor has no record of that try.
The agent can change that file, since it runs as the same user, but it only gets its own
workspace's messages typed twice or not at all.

These gaps are left:

- A prompt that comes up between a text and its Enter gets no Enter, but the text is there by
  then: in the harness's box, or, if the prompt took it, as keys in the prompt. Sent at once,
  the text is then kept nowhere but there and with whoever sent it, and the refusal says so.
  When it is sent again after the prompt, the supervisor looks at the screen. A text of four
  letters or digits and more stands there if its end does, the last 40 of them, anywhere on the
  screen: then only the Enter is pressed. Old output with the same end passes for it, and then
  the Enter goes into whatever is in the box. A shorter text stands there only if it is all
  that a line holds, but for a frame and the mark a box begins with. A text of one line and up
  to 200 characters that isn't seen is taken to be gone, and is typed again. In every other
  case nobody can tell: a harness may show a long text as a few words, and a short one may be
  part of a line. Then nothing is typed. What was sent at once is refused, a queued message
  or news stays in the queue as one that "may not have arrived", and a person looks: Enter in
  the terminal sends what stands there, and `--force` types the text again. Where the text is
  seen to stand, `--force` presses only the Enter too, so old output with the same end misleads
  it as well. The window has no button for that. The supervisor remembers the one text whose Enter it last
  held back or couldn't write, until it types another one or the harness ends. Something else that is typed first
  is added to what stands there. The task at the start is the exception: where it isn't seen it is typed again, which
  can double it.
- What the harness writes in the same instant as Mindhead can't be seen in time. Claude Code's
  screen is looked at about three times a second, so a dialog of its own that comes up between
  two looks, or between a text and its Enter, is not known when the keys are written.
- Claude Code's box and a dialog above it are told apart by where their lines begin, and two
  screens can't be: one of the last rows of what the agent said, right above the box, that
  begins with the warning's words ("Send or clear your message to answer") reads as a dialog,
  and the agent counts as waiting at a prompt while that row shows. And a dialog whose first
  line would begin at the left edge with the box's mark (❯, >, ! or #), with every other line
  of it indented, would read as a text in the box, and its warning would be missed. No dialog
  of 2.1.358 is drawn like that.
- Claude Code can have asked for several things at once, and its hooks don't say which of them shows.
  The line that tells of the prompt then says that it is one of them and names them, cut short, and of
  many only the first. What only a notification told of isn't named beside the others, since it is
  mostly one of them, told late, and nor is a request that was taken for over.
- While new permission requests keep coming and are done less than five looks apart, an older one
  that was answered still counts as waiting, since each new one starts the count of looks again.
  What is held back waits longer than it has to. That ends when they stop.
- A bell says that a prompt is there, not that it is over. The task that waits for its start goes
  in once somebody pressed a key there that isn't an arrow, and the terminal is quiet: a
  second prompt right after the first that rings no bell is missed.
- A workspace that was started by an older Mindhead has the older supervisor, which looks less
  often, until it is started anew. It doesn't know the ids either: if its answer is lost, a message
  can go in twice, and a task that still waits when it is restarted isn't typed. It also opens a
  second agent's terminal if it is asked to, and types a text ahead of a task that is still to
  be typed. Mindhead itself asks for neither.
- A message without an answer that is edited in the queue is another message. If the first
  text went in after all, both do. It can be edited, moved and removed as soon as the try is
  over, before Mindhead knows what became of it.
- If Mindhead ends while the queue types a message, that it was tried is not written down. Taken
  out and put back later, such a message goes out by itself, and twice if the workspace has
  forgotten its id by then, which takes 500 other messages.
- News goes from Mindhead's own list into the queue in two steps. If Mindhead ends between them
  it is in both, and tried again from the list. That types it twice only if it went in the first
  time and the supervisor was restarted since.
- News that waits for an agent is dropped when the agent is archived. What a person lined up is kept.
- If the ids can't be written down, a task that was typed at the start is typed again after a restart,
  unless Mindhead heard of it before. That it was typed is written down right before its Enter,
  and the Enter is pressed whether or not that worked.
- A task that goes in with the harness's command, not typed, is not remembered as typed. If such a
  harness shows a sign-in within a minute of its first start, it counts as never begun, and gets
  its task again when it is started over or spoken to.
- If the ids can't be written down just between a forced text and its Enter, or that Enter can't be
  written, the text is typed a second time before the one Enter, but only where it isn't seen to stand.
- If the workspace ends in the instant between remembering an id and the Enter, the message
  counts as typed and isn't. So it does if the Enter fails, the id can't be taken out of the file
  because the home is full, and the workspace is restarted before that works again. A harness that ends right after the Enter may not have kept it either.
- Only the harness's own process is waited for before the next agent starts. A program it started
  that goes on without it isn't.
- A second Claude Code that somebody starts beside one that is the agent can't be told from it by
  its hooks, so its prompts start turns too.
- A yes without a terminal name from an agent's `mindhead send --force`, an older window or
  an older API caller counts for the terminal running when it arrives. That may be another
  terminal than the one the caller read.
- Force is for one terminal, not for one prompt. If that terminal is at another prompt by the time
  the text arrives, the text goes there. `--force` can be given without anybody having seen a
  prompt, and then holds for whatever the terminal it names shows. An agent that is only started
  for the text isn't forced: if it comes up at a prompt, the message waits in the queue, also
  with `--force`, and so does a goal for an orchestrator.
- The order of goals holds among goals. A message that a person sends at once goes ahead of a goal
  that waits in the queue, and so does a goal once the one before it "may not have arrived". The
  line of goals that are still being read or typed is in memory: of those, a restart of Mindhead
  keeps only what is in the queue by then.
- A message of the queue is known by its id. Sending it at once and putting it back name the
  workspace too, and are refused for a message of another one. Editing, moving and removing check
  that only where the workspace is named, as the window and the command line do.

**This is only as good as what Mindhead knows, and it doesn't know of every prompt:**

| Harness | How Mindhead learns of a prompt | What it misses |
| --- | --- | --- |
| Claude Code | its hooks, and its screen, which is looked at about three times a second | A question, a plan and a permission prompt are told by a hook as they show. Any dialog is also known by the screen alone, whatever the hooks said and whenever it comes: before the conversation, in a turn, and after one. It is known by its last line, which names its keys ("enter to confirm", "esc to cancel", "esc to reject", "esc to decline", "esc to exit"), also where that line takes two rows; under a text in the box that isn't sent, by its warning ("Send or clear your message to answer") above the box, also where that is cut short or takes two rows with other lines below it, where the text has lines across of its own, and where it has more lines than the box shows. The box is told from its text by the left edge: its own lines across and the mark of its first line begin there, and the rest of the text is indented, so the warning's words in a text that isn't sent are no warning; and behind the transcript, by "dialog waiting". Seen so with 2.1.358, also on a terminal of 20 columns: permission for a command and for a file, a question, folder trust, a new MCP server from the repository's `.mcp.json`, the question about auto mode, the model picker. A dialog that ends otherwise is missed unless a hook tells of it. Not tried: a sandboxed command that asks for the network and an MCP server's form. No hook comes as those show, only a notification about 6 seconds later, and not while somebody types. Any dialog can be missed for the first third of a second. The warning has to be on the visible screen: on a terminal so small that a dialog and a text below it push it out, the dialog is missed. A hook doesn't say which start of the harness it is from, so a late one of the harness that ran before counts for the new one: it can end the wait for the start early, but hides no dialog that is on the screen. A hook that comes after the harness has ended, and before it is started again, is not counted, and neither is a hook of another harness than the one that runs in the workspace. Each prompt a hook tells of has its own evidence: it is over once the box has been seen five times in a row since it was told, and if no dialog has shown since, not before three seconds have passed. With several of them, the message is about the oldest that still waits. |
| Pi | it reports its dialogs (OSC 7501, tried with 1.12.0) | A Pi from before it had these reports, and an extension that draws a question of its own without saying that it blocks. |
| Codex | it reports its dialogs (OSC 7501). Seen with Codex CLI 0.180.0: command approval, file-edit approval and folder trust, with no bell. | Sign-in and model pickers were not tried. Its turn-complete hook also fires for background work, like making a title. That no longer ends a reported dialog. |
| All others | a bell or a desktop notification from the terminal, if they send one | Every prompt that comes without one. |

A prompt that is missed looks like an agent at work, and once the screen has been still for
a few seconds, like an idle one. Then
the guard doesn't help, and the queue sends its next message there as well. After a bell, a
screen that goes on moving counts as work again, too. If you let a harness ask for
permission, look at its terminal before you send it something.

Mindhead sets the trust in `/workspace` when it makes a workspace, so Claude Code only asks for
it there if its `~/.claude.json` was changed or your `harnesses.json` replaces it. A new
`.mcp.json` makes it ask even with its permission prompts off.

For Claude Code, Mindhead keeps apart what the turn is at and whether a dialog is up, and a
prompt ends only on evidence:

- A prompt that a hook told of ends when its own tool is done. A question is known by the id of
  its call. A permission request has no id (2.1.358; one that has is known by it), so it ends
  when a tool like it is done: the same tool, with the same input, of the same helper. Two
  requests for the same command at once are two, and a tool that is done ends neither, since
  nothing says whose end it is.
- Any prompt ends when the box to write in was on the screen at five looks in a row with no
  dialog, which takes a bit more than a second. The box for a moment between two dialogs ends
  nothing. A prompt that a hook told of and that never showed as a dialog ends so only once
  three seconds have passed since it was told.
- A notification about a prompt counts by itself, also when a prompt is known already: it may
  be about another one. It ends by the box only, as does a dialog that only the screen told of.
- The end of the turn, a turn that failed, a helper that is done and a quiet screen end no
  prompt.
- A turn that failed stays failed until a new turn begins, which is when a text is sent to it.
  A tool of the failed turn that gets done late and a late end of it change nothing.
- When the harness ends or is started again, all of it is forgotten.

So it also errs the other way, and knowingly:

- No hook of Claude Code's says that you allowed a command or turned it down (turning one down
  with Esc sends none at all), so after an answer the agent counts as waiting until the box
  was seen five times, and for three seconds where the dialog was never seen.
- After a notification the prompt it told of counts until the box was seen five times, also
  when it was about a prompt that is answered by then. Where no dialog was seen after it, that
  takes three seconds, though the box was there all the time.
- A menu that you open yourself, like the model picker, counts as a prompt while it is open.
- A screen that is neither the box nor a dialog says nothing: it starts no prompt and ends
  none. That is the settings, a Claude Code that draws its box another way, and a box right
  below a line that names a dialog's keys, which what the agent said last can be. A dialog
  that Mindhead saw stays then, also after its tool is done, until the box shows again or
  the harness is started anew.
- A turn that began without a text being sent, as one that a timer of the agent's starts, does
  not end a failure before it.

Sending something then asks you once more than it has to. A turn that failed still needs you
and holds the queue, but it is no prompt: what you send at once is typed.

And it still misses: a dialog in the first third of a second, and a prompt with a text below it
whose warning is not on the screen. A tool that is done ends the one request like it, also
when it was another call with the same input that asked nothing. Then only a dialog that the
screen shows and Mindhead recognizes still holds.

What a harness says of itself comes out of the workspace. An agent can fake a prompt or
hide one; neither gets it more than it has in there anyway.

## The server on your machine

It listens on loopback. Every request needs a token, which is sent in a header
and not as a cookie: browsers would send a cookie for this address to a
workspace's dev server on another port as well. The links that sign a browser in
don't carry the token, since command lines and histories get read. They carry a
code that works once, within ten minutes. Previews are under another host
name (`localhost`, where Mindhead is `127.0.0.1`), so they can't read Mindhead's
storage. A page from a workspace that you open is still a page the agent wrote.
The preview puts a script of Mindhead's into the pages it shows, to pick elements, take
pictures and collect errors. It holds no secret and answers only to Mindhead's windows,
but the page can say anything in its name. Look at what comes from there before you
send it to an agent.

That script also passes on Mindhead's shortcuts, since keys go to the page while it has the
focus. The window takes only those on one list (`PREVIEW_KEYS` in
[preview.ts](../src/shared/preview.ts)), only from the frame it made, and only while the
keyboard is in that frame. The page can still claim that you pressed one, and can take the
focus to do so. Then it gets what the key does and no more: the search or the box for a new
agent opens, picking or a screenshot begins, another part of the window is shown. So what
does something at once isn't on the list, like archiving the agent, and neither is what
leads to an agent's question, where your next Enter would be the answer. The keyboard goes
where the shortcut takes it, so look at what has opened before you type on.

As a page leaves, its script sends the last errors with its goodbye. By then the browser may
no longer say which frame that comes from. So the window takes nothing else without a sender,
and this only from the preview's address and with the random number of the load that is shown.

The script is also in frames inside the page, if they come from this preview or from another
open one of the same workspace. There it only collects errors and hands them to the script of
the page. The window listens to the page itself and to no frame in it, and what frames send has
a name of its own. So one at another address can't press a shortcut, say where the page is,
or answer for it. The page's script takes only errors and the names of hosts from a frame,
only from those origins and only from frames that are inside the page. Another preview beside
it can reach it, but isn't part of it. The script notes the origin that the browser gives,
whatever the frame says. The last words of a frame that goes elsewhere can come without a
sender, too, so they count only with the random number that a frame inside gave before. All
of it is still a claim: a frame can make up errors, and one at the page's own address can do
whatever the page can.

**Ports of a workspace open on your loopback only when you say so:** one by one, or by
number for a project. An agent can't open one, and neither can a host whose workspaces
Mindhead finds. Otherwise an agent could listen on 5432 and wait for a program of yours
that expects your own database there. So put into a project's list only what you
expect to be the agents'. Mindhead never takes a number that something already answers
on, but a service that you start later finds it taken.

**Hardware is a way out of the container, if you give an agent some.** No container has a
device: Mindhead opens it on your machine and passes the bytes on, and only for agents that a
person gave it to. But an agent with a board can put any program on it.

- A board with USB of its own (ESP32-S2 and S3, RP2040, some Arduinos) is what its program
  says it is: a serial port, a keyboard that types into your computer, or a network card.
  Mindhead can't prevent that, so it asks before it gives such a board away. Behind a USB-to-serial chip a board can't do it, as long as only that port
  is plugged in.
- A board with radio is a computer of its own in your building, and firmware often has the
  password of your Wi-Fi in it. The agent can read both.
- Some things can't be undone: eFuses, secure boot, flash encryption. Agents are told to
  leave them alone, which isn't the same as not being able to.

What is open can be reached by every program and user of your machine, like any dev
server on `localhost`, and it is what the agent put there. On the host nothing is
published, so nobody there can reach it over the network.

Whoever may use the container engine on a host may do anything to the workspaces
there, and on rootful Docker to the host itself. Mindhead doesn't change that.
