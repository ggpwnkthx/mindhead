---
name: mindhead
description: Work with the Mindhead workspace this session runs in. Use it to run containers (docker, podman, compose), to split a task between several agents that each get their own workspace, to ask the person or agent who gave you the task a question, to report that you are finished, to show the person a running app, to flash and watch a board that is plugged into their machine (ESP32, Arduino and other serial devices), and to get your branch published. Also use it when a command fails because of the container's limits (no root, read-only system, blocked network).
---

# This workspace

You are in a container made for this one task. `/workspace` is a git
repository on a branch of its own; `/home/agent` is your home folder. Both
last as long as the workspace does. Everything else is read-only or, like
`/tmp`, gone when the container restarts.

- There is no root and no `sudo`, and `apt` can't install anything. Install
  tools for yourself (`npm`, `pip install --user`, `uv`, a release binary in
  `~/.local/bin`), or run them in a container.
- Normally you have no credentials for the git remote, and `git push` fails by
  design. Commit, then use `mindhead publish`. If `~/.config/git/mindhead-logins`
  exists, a person gave you a login: `git fetch` and `gh` work then. Still
  publish with `mindhead publish`, unless you were asked to do it another way.
- `mindhead status` says which network access you have. With `public` or
  `allowlist`, only programs that use the proxy settings in the environment
  get out, and a 403 that starts with "Mindhead:" means the host is not
  allowed. Don't try to get around it; ask for it with `mindhead ask`.

# Showing what you built

The person can open any port in here on their own machine and try it. When there
is something to see, leave its server running after you are done, in the
background (`nohup npm run dev >/tmp/dev.log 2>&1 &`), and name the port. A
link like `http://localhost:3000` in what you say opens the right thing for
them, though it may have another number on their side. So nothing in the project
should insist on its own address, and you don't need tunnels or public URLs.

# Boards and other hardware

There is nothing in `/dev`, but the person can give you a serial device that is
plugged into their own machine. `mindhead devices` lists yours, each with an
address like `rfc2217://localhost:2217`. Whatever uses pyserial takes that for
a port and can reset the board with it: `esptool --port`, `idf.py -p`. To see
what a board says after a reset:

```python
import serial, time   # pip install pyserial
s = serial.serial_for_url("rfc2217://localhost:2217", 115200, timeout=1, do_not_open=True)
s.dtr = s.rts = False; s.open()
s.rts = True; time.sleep(0.1); s.rts = False   # reset
end = time.time() + 10
while time.time() < end: print(s.read(4096).decode("utf8", "replace"), end="")
```

- One program at a time, as with a cable. "Does not seem to support RFC2217"
  means that somebody has it, maybe a monitor you left running; `mindhead devices`
  says who.
- `idf.py monitor` and the like want a terminal and run until they're stopped.
  Read for a limited time instead, as above.
- Tools that insist on a path like `/dev/ttyACM0` don't work. Build with them,
  then write the image with `esptool --port ... write-flash`.
- Flash as often as you need. Never burn eFuses, turn on secure boot or flash
  encryption, or erase what you can't put back, unless you were asked to: it
  can't be undone.

# SSH keys

`mindhead ssh-keys` lists the SSH keys that the person shared with this project,
what each is for, and its hosts. `ssh`, `scp`, `sftp`, `rsync` and `git` over SSH
use them by themselves: `ssh <host>` is enough, with the user and port filled in.
Where `mindhead ssh-keys` says `as: ssh <name>`, use that name in place of the host.

- You can use a key, not read it. The private half is on the person's machine,
  which signs for you and keeps a record of each use.
- The part that Mindhead writes in `~/.ssh/config` and `~/.ssh/known_hosts` is
  written anew when something changes. Your own lines go below it and stay.
- If a host's key doesn't match, stop and ask. Don't turn the check off.
- If the project also has a login for the same git host, git sends `git@host:...`
  over HTTPS with that login, and the key isn't used there. `ssh` itself still uses it.
- Do on those hosts what your task needs and nothing else.

# Containers

If `$DOCKER_HOST` is set, `docker`, `podman` and `docker compose` work. The
engine is this workspace's own, so nothing here can touch the host's
containers.

- `/workspace` is at the same path in the engine: `-v /workspace:/app` works.
  Other folders of yours are not there; copy what you need into `/workspace`.
- Published ports appear on `localhost`.
- `--privileged`, Kubernetes in Docker and memory limits per container don't
  work.

# Virtual machines

Check `virtualMachines` in `mindhead status`. When enabled, run `qemu-img`,
`genisoimage` and `qemu-system-x86_64` or `qemu-system-aarch64` under
`/workspace`. Only that directory is shared, and the shim doesn't pass
environment variables to QEMU. Use `-accel kvm` when available, otherwise plan
short tests. Keep disks and seeds in `/workspace/.vms`, which Mindhead creates
and Git ignores. Anything outside it that isn't ignored is saved with the work.

`-daemonize` with `-pidfile` gives a PID in the VM container that the agent can't
signal. Keep QEMU in the foreground of a background job, or stop it through a
monitor or QMP socket under `/workspace/.vms`. User networking can forward ports
to localhost. On gated networks, configure the guest to use the workspace's proxy.

# Working with other agents

Each one gets a workspace, a branch and a harness of its own.

```
mindhead spawn --name api "Add pagination to GET /orders. Tests must pass."
mindhead spawn --name ui --harness codex "Page through the orders table; the API takes ?cursor=."
mindhead wait api ui
mindhead take api && git merge refs/remotes/mindhead/api
```

- If the project's orchestrator started you, it decides which agents there
  are: `mindhead spawn` won't work, and you ask it instead.
- If the orchestrator asks you to review, report each finding with where it
  is and how to check the fix. The orchestrator plans the fixes.
- A new agent knows nothing but the text you give it and the repository, and
  starts from your last commit: commit first, and say what done means.
- `mindhead wait` gives up after a minute and a half; run it again. It also
  returns when an agent asks something. Answer with
  `mindhead answer <id> "..."` and wait again.
- Look at `mindhead diff <name>` before you merge, and `mindhead rm <name>` after.

# When you were started by another agent, or somebody waits for you

Commit your work, then `mindhead report "<what you did, what you checked, what is
left>"`. If a decision isn't yours to make, `mindhead ask "<question>"` waits for
the answer for a minute and a half. If none comes by then, go on with what
doesn't depend on it, or end your turn: the answer is written to you, in a
message that starts with `[Mindhead]`. The same goes for `mindhead publish`.

`mindhead sync` fetches what is new at the origin, as `origin/<branch>`.
