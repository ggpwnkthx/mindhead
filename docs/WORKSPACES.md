# Workspaces

A workspace is a set of containers on a host: the agent's own, and whatever it
needs next to it. Starting a stopped workspace makes its containers again; code,
home and nested images are volumes that last.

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
