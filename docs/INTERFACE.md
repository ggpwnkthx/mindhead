# The window

On the left are your agents, by project. Amber means one needs you: a question,
a request to publish, a sign-in. A filled green dot means it finished since you
last looked.

In the middle are tabs: the agent, shells, changes, files, previews. Drag one to
an edge to split, or use the button at the end of the tabs. Every workspace
remembers its layout.

On the right are the changed files and commits, the file tree, and the
environment: containers and what they use, the isolation checks, the network and
what it turned away, ports.

To review, open a change, click a line, write a note, and send all notes at once.

![One agent open: its terminal on the left, the changes it made with a note on one line on the right, and a request to publish above](agent.png)

| | Mac | Elsewhere |
| --- | --- | --- |
| Find an agent or a command | ⌘K | Ctrl+Shift+K |
| New agent | ⌘J | Ctrl+Shift+J |
| The next one that needs you | ⌘. | Ctrl+Shift+. |
| Agent above, below | ⌘↑, ⌘↓ | Ctrl+Shift+↑, Ctrl+Shift+↓ |
| Review the changes | ⌘G | Ctrl+Shift+G |
| New shell | Ctrl+` | Ctrl+` |
| Shell to the right | ⌘D | Ctrl+Shift+D |
| Side panel | ⌘\\ | Ctrl+Shift+\\ |

Everything else you type goes to the terminal, plain Ctrl included.

What you type again and again can be kept: prompts with blanks to fill in, and
shell commands for a workspace. Templates are in the box for a new agent and in
the search; commands are in the search and in a menu at the end of the tabs. See
[TEMPLATES.md](TEMPLATES.md).

![The home view: a box for the next task, what needs an answer, recent agents, hosts](home.png)

## Trying out what an agent built

Whatever listens in a workspace is listed under Environment: dev servers, databases,
published ports of containers. Press Open, and it is on this machine's `localhost`,
for browsers, `psql`, a debugger or your own scripts. It makes no difference whether
the workspace is here or on another host.

![An agent on another host: its dev server previewed next to its terminal, and its two ports open on this machine](ports.png)

```sh
mindhead ports                           # what listens in every workspace, and where that is here
mindhead forward checkout                # all of its ports
mindhead forward checkout 3000 5432      # some
mindhead forward checkout 3000:8080      # at a number of your choice
mindhead forward checkout 3000 --off
mindhead project set shop --ports 3000,5432    # open by themselves in every agent of a project
```

- **Links work.** When an agent or a dev server prints `http://localhost:5173`, a
  click on it opens that port, whatever its number is here. Hot reload works, too.
- **Several agents, one port.** The first one's 3000 is `localhost:3000`, the next
  one's 13000, then 23000. If something insists on 3000, like the callback of a
  sign-in, choose "Put it on localhost:3000", or `mindhead forward search 3000:3000`.
  The agent that had it gets another number.
- **Cookies.** Browsers share them between all ports of `localhost`, so signing in to
  one agent's version signs you out of the other's. "Open as checkout.localhost" gives
  each its own. Chrome, Edge and Firefox know such names.
- **They stay.** A port has the same address again after its workspace or Mindhead was
  restarted. While a workspace is stopped, its ports are closed.

It goes through the connection that Mindhead has to the workspace anyway. Nothing is
published on the host. Only TCP, and only to `localhost` of the machine Mindhead runs
on. If Mindhead runs on a server and you sit elsewhere, run it on your own computer as
well and add that server as a host: it finds the agents that are there.

On a phone you get one thing at a time: the agent with a message box and the keys a
phone lacks, its changes, files, environment. See
[GETTING-STARTED.md](GETTING-STARTED.md).
