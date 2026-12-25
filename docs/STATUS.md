# Status

## What it doesn't do (yet)

Not here: a chat view next to the terminal, searching a stopped agent's own words beyond what it
said at the end of its turns, a design mode that picks elements in a
browser, issue trackers beyond git hosts, a native phone app with push, bots in chat
apps, computer use and emulators, usage and several accounts per service, plugins, and
cloud VMs per workspace. Git LFS files and private submodules aren't fetched
into workspaces.

Only Claude Code and Codex say themselves what they are doing. For the others,
"working" and "finished" are read from whether the terminal is moving.

## What it was tested on

The end-to-end tests pass, on x64 Linux, with

- Docker 29, rootful, on the same machine (cgroup v1);
- Podman 4.9, rootless, on a host reached over SSH (cgroup v2).

All eight harnesses were started in workspaces and came up to their prompt or
sign-in. Claude Code also did whole turns on both hosts, editing, testing and
committing, but against a scripted stand-in for its API: there was no account to
test with. An orchestrator and its agents did the same, over both hosts at once:
planning, a question, merges in order, publishing. So the machinery works, but no
real model has worked in Mindhead yet: how well one plans and reviews with the
orchestrator's guide is untested. Codex did short turns. The other six harnesses
haven't done one.

Nobody has signed in to a real account through Mindhead, for the same reason. The
real sign-ins to Anthropic, OpenAI, Google and GitHub were followed up to the
service's page. What comes after that was tried with made-up logins and stand-ins
for the services: the real Codex, OpenCode, Pi and Crush worked on one ChatGPT login
over both hosts, before and after Mindhead renewed it, and the real Claude Code picked
up its task again after its token was refused and replaced. Whether OpenAI's own
servers treat all four alike is untested.

Keys for services like MiniMax were made up as well, and so were the services. The real
Claude Code, Codex, OpenCode, Pi and Crush sent the right key to the right address and
showed the answer: all five for MiniMax, and those that can for Z.AI, Kimi, Moonshot,
DeepSeek, OpenRouter, Alibaba and services of one's own in all three protocols. Claude
Code and Codex also went from one service to another and back in the same conversation,
Codex on the remote host, and each time the next one got what had been said before. The
addresses and models come from the services' documentation in December 2026. For the
others in the list, the key's name was read out of the programs and not tried.

New versions were tried with the real npm registry and an older Claude Code and Codex on both
hosts. Idle agents came back in the new version and knew the conversation; those with a
shell, a server or a turn under way were left alone. The notes on models were written in
December 2026 from the makers' own pages where there was one to read. models.dev itself
couldn't be reached from the test machine, so its part was tried with the copy of the
catalog that comes with OpenCode 1.19.6. Whether a real orchestrator picks well by the notes
is as untested as the rest of what real models do here.

Clones, pushes, merge requests, reviews and issues were tried on a real Gitea 28 and
a real GitLab, both on this machine. GitHub was a stand-in with the real `gh` and git,
and so was Copilot: the real OpenCode, Pi and Crush asked it for an answer with the
login Mindhead gave them, and got one. That GitHub itself takes such a login from Pi and
Crush is [reported](https://pydantic.dev/docs/ai/models/github-copilot/) for programs
that ask the same way, not tried here.
Bitbucket and GitHub Enterprise are written from their documentation only.

Ports were tried from this machine to a workspace on Docker here and one on Podman
over SSH: a Vite project with hot reload in Chrome, PostgreSQL 17 in a nested
container with `psql`, WebSockets, and transfers both ways at 60 to 110 MB/s,
with a keystroke in a terminal taking 20 ms instead of 10 meanwhile. The SSH host was
on the same machine, so a slow or distant one was not. Neither was `localhost` over
IPv6, which this machine doesn't have.

No real board was ever plugged in. Hardware was tried with an ESP32-S3 in Espressif's
emulator. Its device goes away with every reset, and DTR and RTS were wired to it once as
on a board with a USB-to-serial chip, and once as Espressif documents the built-in port.
The real `esptool` flashed 3 MB of firmware into it from Podman over SSH, in 70 seconds
instead of 66 without Mindhead, and the firmware's messages came back. Untested: `idf.py`,
other boards, `espressif/idf` as an image, and Mindhead's code for a Mac's serial ports.

Searching conversations was tried with unit tests for the matching, the snippets, the transcript
readers (with sample files of Claude Code's and Codex's sessions) and the terminal. Its
end-to-end test passed on a real container with a scripted harness: a hit in the terminal names
the line it is on, a transcript is read in preference to the terminal, what an agent says at the
end of a turn is kept, and a stopped workspace says what wasn't searched. That test ran alone,
with a local shim that is not part of the repository: the environment this was developed in has
a nested Podman that takes neither a build context nor a seccomp profile from stdin, and no
`/dev/net/tun`, so the end-to-end suite as it is doesn't run there. The window was looked at in
headless Chromium, with seeded conversations and one running workspace: the palette, the search
in an agent's header, the scope, a hit shown next to the agent, and a terminal hit going to its
line with the word marked. Not tried: a real Claude Code or Codex session, a remote host, the
phone layout and the light theme.

Shared skills were tried with a stand-in harness in real containers: delivery, a
running update and removal, a workspace's own folder, and a restart. No real harness
was seen loading a shared skill, and the window's Skills page was not tried in a browser.

The window was tried in Chrome only, at desktop and phone sizes, not on a phone.

Not tried: hosts with AppArmor (Ubuntu) or SELinux (Fedora) enforcing, Docker on
cgroup v2, arm64, and a Mac or WSL as the machine Mindhead runs on. There is code for
all of them. `mindhead doctor --deep` tells you in a minute or two whether a host is
fine.
