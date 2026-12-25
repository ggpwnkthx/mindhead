# Workspaces

A workspace is a set of containers on a host: the agent's own, and whatever it
needs next to it. Starting a stopped workspace makes its containers again; code,
home and nested images are volumes that last.

## Pinning and archiving

Two things keep a long list of workspaces usable.

**Pin** keeps a workspace at the top of the list, above the projects, in the order
you pinned them. Pin and unpin from a workspace's menu, from the command palette
for the one you have open, or with:

```sh
mindhead pin checkout
mindhead unpin checkout
```

**Archive** is for one you are done with for now but don't want to lose. It is
stopped as `mindhead stop` stops it: the containers go, the volumes with its code
and home stay, and its work is fetched into the project's mirror first, uncommitted
files included. Then it leaves the list, the recent agents on the home page, "the
next one that needs you" and `mindhead ls`. It waits at the foot of the list under
Archived, with a box to search in once there are several; each shows its name,
project, branch, when it was archived and what it changed.

```sh
mindhead archive checkout
mindhead ls --archived
mindhead unarchive checkout      # back in the list, stopped; start it like any other
```

In the window, a workspace's menu has Pin and Archive, the palette has both for the
workspace you have open, and ⌘E (Ctrl+Shift+E elsewhere) archives it. Removing
works from the Archived list as from anywhere else.

Nothing is sent to an archived workspace, its forwarded ports are closed, and it
takes no room in an orchestrator's limits. An orchestrator is told once when the
workspace of one of its tasks is archived, as when one is stopped; it can't remove
or start over a workspace you archived. An orchestrator itself can be archived once
nothing runs under it.

A host that can't be reached doesn't keep a workspace from being archived. It is
stopped as soon as its host is back.

## Containers in a workspace

With `--containers` (or the Containers button), `docker`, `podman` and `docker compose`
work inside:

- `-v /workspace/...` mounts the same files the agent sees.
- Published ports are on the workspace's `localhost`, and from there
  [on yours](INTERFACE.md#trying-out-what-an-agent-built).
- Images and volumes last as long as the workspace.

`--privileged`, Kubernetes in Docker, and memory or CPU limits on a single
nested container don't work. The workspace's own limits hold for all of it.

How this is safe is in [SECURITY.md](SECURITY.md).

## Network

| `--network` | An agent can reach |
| --- | --- |
| `open` | the internet, and whatever the host can reach; not other workspaces |
| `public` | public addresses, through a gate; not the host's network, not cloud metadata |
| `allowlist` | what `--allow` lists, what the harness needs, and the common package registries |

With `public` and `allowlist` there is no other way out, not even DNS. Programs
have to use the proxy settings in the environment; what ignores them gets
nowhere. Environment lists what was turned away and allows it with a click.

The default is `open`, because it is the only one where everything works. For
hosts in a cloud, `public` is the better default: `mindhead project set shop
--network public`.

## Where a workspace runs

A workspace runs on a host: this machine, or any machine you added with
`mindhead host add`. See [GETTING-STARTED.md](GETTING-STARTED.md).

Boards and other serial devices plugged into the machine Mindhead runs on can be
given to an agent in any container, on any host: [HARDWARE.md](HARDWARE.md).
