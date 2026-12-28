# Getting started

## What you need

Bun 1.4 or newer, git, and Podman or Docker on the machine Mindhead runs on.
A host that only runs workspaces needs sshd and Podman or Docker, and nothing
else: Mindhead installs nothing there and opens no port.

## Run it

```sh
bun install
bun run mindhead          # opens a window; --tab opens a browser tab instead
```

The first time, it looks for Podman or Docker, asks for a project, and waits for
a task.

After you pull a newer version, run `bun install` again before you start it: a new
version may need a package that the old one didn't. Without it nothing can be
started, and the failed start says which package is missing.

Or make one file out of it that needs neither Bun nor this folder:

```sh
bun run build             # dist/mindhead-linux-x64, or -arm64, -darwin-arm64, ...
```

The documentation says `mindhead`; from a checkout that is `bun run mindhead`.

## The first workspace

```sh
mindhead project add git@github.com:you/shop.git
mindhead new "Add pagination to GET /orders" --containers
mindhead attach add-pagination-get-orders       # or use the window
```

For tests that need a guest OS or its own kernel, add `--vms on` when starting an
agent. See [Virtual machines](WORKSPACES.md#virtual-machines) for KVM and a boot example.

The first workspace on a host builds its images, which takes a few minutes.
After that a new one takes a second or two.

`mindhead --help` has every command. What the window can do is in
[INTERFACE.md](INTERFACE.md); signing in is in [LOGINS.md](LOGINS.md).

## Other machines

```sh
mindhead host add you@build-server
mindhead doctor --deep build-server     # tries it all out, nested containers included
mindhead new "Fix the flaky timer test" --host build-server
```

`--deep` is worth it on every new host. It builds the images, starts a nested
container, checks that it works and that it is contained, and cleans up.

Mindhead uses your ssh config, keys and agent, and never types a password. For a
host that wants a code or a passphrase, `mindhead host login <name>` opens the
connections in your terminal (two, or more with `--workspaces 20`, since sshd
limits what one can carry), and Mindhead uses them from then on.

## On a phone, or from another computer

`mindhead serve --listen 0.0.0.0` prints a link that signs in one browser, once;
Settings, under General, makes more. On a phone you get one thing at a time. The
bar at the bottom has the sections, and on an agent's page its tabs: the conversation with
the message box, its changes, tests, the preview, and under More the rest.

It is plain HTTP, so put it behind Tailscale, a VPN or a TLS proxy. Ports of
workspaces open on the machine Mindhead runs on, not on the one you look from.

Agents that are already at work don't need Mindhead running: they go on while
your laptop is closed. For an orchestrator, whose planning and messages do need
it, run `mindhead serve` on a machine that stays on. See
[ORCHESTRATION.md](ORCHESTRATION.md).
