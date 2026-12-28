# Mindhead

Run coding agents in parallel, each in its own locked-down container, on this
machine or on any machine you can reach over SSH.

![An orchestrator: at the left its conversation, at the right its tasks, those at work, those that come next and those that are finished](docs/orchestrator.png)

Give Mindhead a task and it starts an agent in a workspace of its own: a
container with the code, the toolchain and nothing else. Start ten of them. Each
keeps working when you close the laptop, and you come back to terminals that are
still there, diffs to read, and notes to send back on the lines. A project can
have an orchestrator that plans the work and has other agents do it in parallel.

It runs Claude Code, Codex, Gemini CLI, Copilot CLI, OpenCode, Pi, Qwen Code and
Crush.

## Why containers

- **An agent sees nothing of the host.** No bind mounts, no engine socket, no
  root, no capabilities. That is checked on the running containers before the
  agent starts.
- **Containers in containers work on plain Docker**, without `--privileged`.
  Each workspace that wants them gets a rootless engine of its own, in a
  container next to the agent's.
- **You sign in once.** Mindhead keeps the logins, renews them, and gives every
  agent on every host what it needs. No agent can change or renew the original.
- **An agent can use an SSH key without reading it.** Mindhead makes one for a
  server or a repository, you share it with a project, and the private half stays
  on your machine.
- **You try what they built on your own machine.** Any port in any container
  opens on your `localhost`, also from a remote host.
- **A remote host needs sshd and Podman or Docker, and nothing else.** Mindhead
  installs nothing there, opens no port, and your git credentials stay here.
- **It keeps itself up to date.** Each time Mindhead starts, it gets the newest
  version of every harness, and today's facts about the models you can use.
- **Agents don't need you.** Close the laptop; they go on. Another computer
  with Mindhead finds the same workspaces again.

## In the window

- **Follow an agent** in its terminal, as a chat, or as a timeline of what it did.
- **See what needs you** in one Inbox: questions, requests to publish, sign-ins.
  Answer there, and the next one comes up.
- **See all the work** in a table or on a board, and what waits for what in a task graph.
- **Preview what it built**, pick an element or draw on a screenshot, and send
  that with the page's errors back to it.
- **Run the tests**, see what newly fails, and send the failures to the agent.
- **Compare agents** that had the same task, and keep one.

[The window](docs/INTERFACE.md) shows each.

## Start

You need Bun 1.4 or newer, git, and Podman or Docker.

```sh
bun install
bun run mindhead          # opens a window; --tab opens a browser tab instead
```

The first time, it looks for Podman or Docker, asks for a project, and waits for
a task.

Or make one file out of it that needs neither Bun nor this folder:

```sh
bun run build             # dist/mindhead-linux-x64, or -arm64, -darwin-arm64, ...
```

The documentation says `mindhead`; from a checkout that is `bun run mindhead`.

```sh
mindhead project add git@github.com:you/shop.git
mindhead new "Add pagination to GET /orders" --containers
mindhead attach add-pagination-get-orders       # or use the window
```

The first workspace on a host builds its images, which takes a few minutes.
After that a new one takes a second or two. `mindhead --help` has every command.

## Documentation

| | |
| --- | --- |
| [Getting started](docs/GETTING-STARTED.md) | other machines, another computer, a phone |
| [The window](docs/INTERFACE.md) | overview, Inbox, chat, reviewing changes, previews, tests, comparing agents, shortcuts |
| [Logins and models](docs/LOGINS.md) | signing in once, which model, git hosts, SSH keys for agents |
| [Usage](docs/USAGE.md) | how much of each plan or key is used up, rate limits |
| [Skills](docs/SKILLS.md) | instructions and files shared with agents |
| [Templates and commands](docs/TEMPLATES.md) | prompts with blanks, and shell commands, that you keep |
| [Workspaces](docs/WORKSPACES.md) | containers in a workspace, the network |
| [Orchestration](docs/ORCHESTRATION.md) | an agent that leads the others, the board and task graph, agents that start agents |
| [Hardware](docs/HARDWARE.md) | boards and other serial devices |
| [Updates](docs/UPDATES.md) | the newest version of every harness |
| [Configuration](docs/CONFIGURATION.md) | projects, your own image, the config files |
| [Architecture](docs/ARCHITECTURE.md) | the map: three programs, and why |
| [Security](docs/SECURITY.md) | how a workspace is closed in |
| [Status](docs/STATUS.md) | what isn't there, and what was tried |
| [Developing](docs/DEVELOPING.md) | running it from source, tests |
| [The window's code](docs/UI.md) | the design system and navigation, for working on the window |

MIT. See [NOTICE](NOTICE).
