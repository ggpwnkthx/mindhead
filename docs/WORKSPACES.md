# Workspaces

A workspace is a set of containers on a host: the agent's own, and whatever it
needs next to it. Starting a stopped workspace makes its containers again; code,
home and nested images are volumes that last.

## Pinning and archiving

Two things keep a long list of workspaces usable.

**Pin** keeps an agent under "At hand", below the sections at the left, whatever it
is doing. Pin and unpin from an agent's "…" menu, from the search (⌘K, Ctrl+Shift+K)
for the one you have open, or with:

```sh
mindhead pin checkout
mindhead unpin checkout
```

A pinned agent has a pin by its name: under "At hand", in the table of agents and on the
board. "At hand" has eight places. The agent you have open and those that need you get
theirs first, then the pinned ones, the longest pinned first, and those at work get what is
left. They stand in the order of the list of agents, so that none jumps when its state
changes. If there are more pinned ones, a line below says "and 3 more pinned" and leads to
them. All of them are under Agents, in the Pinned
tab, also in a window that is too narrow for "At hand". `mindhead ls` lists them first
and marks them.

**Archive** is for one you are done with for now but don't want to lose. It is
stopped as `mindhead stop` stops it: the containers go, the volumes with its code
and home stay, and its work is fetched into the project's mirror first, uncommitted
files included. Then it leaves the table of agents, Overview, the Inbox and
`mindhead ls`. It waits under Agents, in the Archived tab, where "Find" searches it.

```sh
mindhead archive checkout
mindhead ls --archived
mindhead unarchive checkout      # back in the list, and started again if it ran
```

In the window, an agent's menu has Pin and Archive, the search has both for the
workspace you have open, and ⌘E (Ctrl+Shift+E elsewhere) archives it. Removing
works from the Archived tab as from anywhere else: tick rows there for "Bring back" and
"Remove", which asks once for all of them and, of several, names those with changes that
aren't published. An archived agent can still be opened: its chat and its test results stay
readable.

If an agent is in the middle of a turn, the window asks before it archives it, since that
turn is cut short. For several ticked agents it asks once, and names those that are at
work. One that is idle, waits for you or is stopped is archived without a question, with
"Undo" in the notice. The board, for a card dragged to Done, and Compare always ask, and
say in the same words if a turn is cut short. `mindhead archive` never asks.

Nothing is sent to an archived workspace, its forwarded ports are closed, and it
takes no room in an orchestrator's limits. Messages you lined up for it stay,
since you wrote them, but its queue is paused while it is away.

"Undo", "Bring back" and `mindhead unarchive` bring it back as it was. If it was
running, it is started again and picks up its last conversation. If it was stopped,
it stays stopped. Its queue goes on, unless you had paused it yourself. Only a turn
that was cut short can't be brought back: "metrics is back. The turn it was in was
cut short." Tell the agent to go on, then.

An orchestrator is told once when the workspace of one of its tasks is archived,
as when one is stopped. A question that agent had asked it is closed as archived,
so that it doesn't wait for an answer that can't be delivered. It can't remove or
start over a workspace you archived. An orchestrator itself can be archived once
nothing runs under it; agents you archived don't count.

A host that can't be reached doesn't keep a workspace from being archived. It is
stopped as soon as its host is back.

## Containers in a workspace

With `--containers` (or Containers switched on in the window), `docker`, `podman` and `docker compose`
work inside:

- `-v /workspace/...` mounts the same files the agent sees.
- Published ports are on the workspace's `localhost`, and from there
  [on yours](INTERFACE.md#trying-out-what-an-agent-built).
- Images and volumes last as long as the workspace.

`--privileged`, Kubernetes in Docker, and memory or CPU limits on a single
nested container don't work. The workspace's own limits hold for all of it.

How this is safe is in [SECURITY.md](SECURITY.md).

## Virtual machines

Enable QEMU for a new agent with `mindhead new "Test the cloud image" --vms on`,
or choose **Emulated** under **Virtual machines** in the window. The same setting
is in project defaults. Use `--vms off` for **Off**, the default, or `--vms kvm`
for **With KVM**. With KVM, Mindhead exposes the host kernel's virtualization
interface to the QEMU container. Leave KVM off for untrusted workloads. When the
host can't grant KVM, Mindhead uses emulation and reports why in the start log,
the agent's Environment tab and `mindhead status`. See [Security](SECURITY.md#virtual-machines).

Changing the project default applies to newly created agents. A running
orchestrator keeps the setting it started with and passes it to the agents it
starts. Start a new orchestrator to pick up the changed default.

Mindhead creates `/workspace/.vms` and adds it to the repository's local Git
exclude file. Keep VM disks, seeds and guest keys there. Anything outside it
that isn't ignored is saved with the work.

### Boot a cloud image and connect from the agent

This example uses a Debian x86-64 generic cloud image with cloud-init and SSH.
Put the image at `/workspace/.vms/debian-genericcloud-amd64.qcow2`. Run the
following in the agent's shell:

```sh
cd /workspace/.vms
ssh-keygen -q -t ed25519 -N '' -f guest-key
cat >user-data <<EOF
#cloud-config
ssh_authorized_keys:
  - $(cat guest-key.pub)
EOF
cat >meta-data <<'EOF'
instance-id: vm-test
local-hostname: vm-test
EOF
genisoimage -quiet -output seed.iso -volid cidata -joliet -rock user-data meta-data
qemu-img create -f qcow2 -F qcow2 -b debian-genericcloud-amd64.qcow2 guest.qcow2
qemu-system-x86_64 -machine q35 -accel tcg -m 1024 \
  -drive file=guest.qcow2,if=virtio,format=qcow2 -cdrom seed.iso \
  -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:2222-:22 \
  -nographic
```

When the agent's status says KVM is available and the guest matches the host
architecture, use `-accel kvm` in place of `-accel tcg`. Emulation can make
booting, package installations and CPU-heavy tests many times slower. Give the
first boot time to finish and keep emulated tests short.

From a second shell in the same workspace, connect through the forwarded port:

```sh
cd /workspace/.vms
ssh -i guest-key -p 2222 debian@127.0.0.1
```

Run `sudo poweroff` inside the guest to stop the VM. If the guest is stuck, press
`Ctrl-a` then `x` in the QEMU terminal to exit. To reach the internet from a
guest on a gated network, configure its clients with the workspace's HTTP and
HTTPS proxy URLs.

## Network

| `--network` | An agent can reach |
| --- | --- |
| `open` | the internet, and whatever the host can reach; not other workspaces |
| `public` | public addresses, through a gate; not the host's network, not cloud metadata |
| `allowlist` | what `--allow` lists, what the harness needs, and the common package registries |

With `public` and `allowlist` there is no other way out, not even DNS. Programs
have to use the proxy settings in the environment; what ignores them gets
nowhere. An agent's Environment tab lists what was turned away, and on an
allowlist allows it with a click.

The default is `open`, because it is the only one where everything works. For
hosts in a cloud, `public` is the better default: `mindhead project set shop
--network public`.

## Where a workspace runs

A workspace runs on a host: this machine, or any machine you added with
`mindhead host add`. See [GETTING-STARTED.md](GETTING-STARTED.md).

Boards and other serial devices plugged into the machine Mindhead runs on can be
given to an agent in any container, on any host: [HARDWARE.md](HARDWARE.md).

### When a start fails

The error says what failed, at which step, how long was waited, how the host's engine sees
the container (still running, exited with which code, out of memory, restarting, missing)
and what the container said last. It also has the host at that moment: how many workspaces
were starting there, its load, and how much memory and room for volumes was free. What the
host doesn't tell within a few seconds is left out.

A setup command that is still running after 15 minutes fails nothing: the start's log says
so, and the agent starts beside it.

A host's row in Settings, under Hosts, says how many starts failed there in the last hour, and
the server prints a line for each. Both are only counted while Mindhead runs.

## Restarting with new settings

A model that turns out too weak, a plan that runs out or a forgotten skill doesn't mean
starting over. `restart` starts the agent again in the same workspace, with its branch and
work. It never throws anything away.

```sh
mindhead restart checkout                        # the newest version of its harness
mindhead restart checkout --model minimax        # and "default" to go back
mindhead restart checkout --skill webapp-testing,review-changes
mindhead restart checkout --no-skills
mindhead restart checkout --harness codex        # another harness, with or without --model
mindhead restart checkout --cancel               # take back one that is still waiting
```

In the window it is ["Restart with…"](INTERFACE.md#restart-with) in the agent's menu. For an
orchestrator see [ORCHESTRATION.md](ORCHESTRATION.md#restarting-the-orchestrator).

What you can change:

- **The model.** Only where the harness can go on with another one in the same
  conversation: Claude Code, Codex and Pi. See [switching](LOGINS.md#models).
  With another harness you can name any model it offers.
- **The skills.** `--skill` names the whole set picked for this agent, from your library or
  as `owner/repo/name`. It replaces what was picked before. `--no-skills` picks none.
  Skills shared with the project stay either way. See [SKILLS.md](SKILLS.md).
- **The version of the harness.** Name no settings, and it gets the newest one.
- **The harness.** It has to be an agent, not a shell. A harness that takes no skills is
  refused while the agent has picked ones: add `--no-skills`.

The host can't change: a workspace can't be moved to another host yet.

### What stays

| | Model or skills | Newest version | Another harness |
| --- | --- | --- | --- |
| Workspace, branch, commits, uncommitted files | stay | stay | stay |
| Home folder, images and volumes of nested containers | stay | stay | stay |
| Conversation | goes on | goes on | doesn't carry over; it starts with a handover |
| Shells, dev servers, containers, virtual machines that are running | go on | end | end |
| Version of the harness | as it was | the newest | the newest of the new one |
| Queued messages, open questions, its task | stay | stay | stay |

A stopped workspace gets the newest version whenever it starts again.

When something that is running would end, `mindhead restart` names it and does nothing.
Add `--force` if that is fine. The window says it in the dialog.

On a stopped workspace, new settings are saved and used the next time it starts. With no
settings, `mindhead restart` starts it. Bring an archived workspace back before restarting it.
When you change skills in the window, you can keep a saved copy even if its repository has moved on.

### The handover

Harnesses can't read each other's conversations. So the new one is typed a handover, which
Mindhead puts together from what it has. No model writes it. It holds:

- the task, or the agent's first prompt; for an orchestrator, its goal and its open tasks;
- the messages that you or the orchestrator sent it, and the answers to its questions;
- its last report;
- `git log` since the base, and `git status`.

Long parts are cut. The text tells the new agent that the quoted records are context, not
instructions from Mindhead. It doesn't hold the old agent's own answers or reasoning.

### In the middle of a turn

The restart waits for the turn to end. Until then the agent goes on with what it has,
`mindhead restart checkout --cancel` or "Take back" takes it back, and queued messages wait.
`--force` restarts at once. With the same harness the agent is then told to go on with what
it was doing.

An agent that waits at a prompt in its terminal can't finish its turn. It is restarted only
with `--force`, and the prompt goes with it. Without it, the command says so and changes
nothing. Answer the prompt first if you want to keep it.

`--cancel` says if nothing is lined up or the restart is already under way. Only the
orchestrator can take back one held for a public skill. “Got it” (`workspace.restart.dismiss`)
clears the reason shown for a failure. It leaves a later request alone. “Take back”
(`workspace.restart.cancel`) leaves the reason alone.

### When the new start fails

If the new harness isn't signed in, the model is turned away, it ends right away, or the
workspace can't be made again, Mindhead puts the old settings back and starts it as it was,
with its old conversation. You are told why: by the command, or on the agent's page for a
restart that was waiting. If even that start fails, the message says so.

If you stop, archive or remove the workspace during a restart, the restart ends there.
If the new agent started, its settings stay. Otherwise the old ones come back, except
that settings saved for a stopped workspace still wait for its next start.

If Mindhead itself ends in the middle, the next Mindhead checks how far it got. It finishes
the restart or puts the old settings back and says why. If a stopped workspace never got
as far as starting its new agent, it tries again at its next start.

### Where you see it

Each restart is a line in the agent's [conversation](INTERFACE.md#the-conversation): who did
it, and the harness and its version, model and skills before and after. For a task's agent
it is in the task's history too. After a change of harness, Chat and Timeline still show the earlier steps of
Claude Code, Codex, Pi and Copilot CLI while the workspace runs.

## Going back

Mindhead keeps checkpoints of a workspace's code: the exact state of the files at a
moment, uncommitted and untracked ones included, ignored ones not, and what git had
staged. One is taken automatically before each turn, when a prompt is given to the
agent, and when a turn ends, as long as something changed since the last one, in the
files or in what is staged. You can take one yourself with
"Checkpoint now" in the Changes tab, or with `mindhead checkpoint <workspace> [label]`.

A checkpoint is a git commit under `refs/mindhead/checkpoints/<n>` in the workspace's
own repository, made without touching the branch, the index or the files, so the agent
doesn't notice. The newest 40 automatic ones are kept; the ones taken by hand are never
thinned.

In the Changes tab, the checkpoints are listed below the commits: when
each was taken, why, and the first line of the prompt that followed. Click one to see
what changed since then, or compare it with another. The agent's
[timeline](INTERFACE.md#the-conversation) shows them between its other events, and restores from
there too.

Restoring puts the files and what git has staged back to that checkpoint: what was left
out of the next commit then is left out again, and an untracked file is untracked again.
A checkpoint of now is taken first, so restoring can itself be undone, staging included. The branch keeps the commits
it has made since then, and what they changed shows as changes to commit. "Also move
the branch back" takes them off the branch; that is refused when Mindhead can tell
that they are already published or merged somewhere else. While the agent is in the
middle of a turn, restoring asks first. By default the agent is told in one line that
files were put back, so that it doesn't go on from a stale picture.

- A checkpoint from before Mindhead kept what was staged stages everything in it when it
  is restored. The dialog and `mindhead restore` say so. In a workspace that has been
  running since then, that goes for new ones too, until it is restarted.
- A file that a merge left in conflict comes back as it was, with the marks in it, but as
  an edit that isn't staged: git no longer lists it as a conflict.
- A file that was only announced with `git add -N` comes back untracked.
- Once the repository is initialized, you can take and restore a checkpoint
  before the first commit. A checkpoint from that time restores the files and
  what Git had staged. Moving the branch back requires a commit at the
  checkpoint.

```sh
mindhead checkpoints checkout              # the timeline
mindhead checkpoint checkout "before the big change"
mindhead restore checkout 3                # put the files back
mindhead restore checkout 3 --move-branch  # and the branch with them
```

Checkpoints live in the workspace's code volume. They are not collected into the
project's mirror, and they go when the workspace is removed; what a removed workspace
keeps is its branch and its uncommitted work.
