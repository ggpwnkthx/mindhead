# Status

## What it doesn't do (yet)

Not here: a chat view next to the terminal, a design mode that picks elements in a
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

Timers. The fields of Claude Code's and Codex's records of a conversation were taken from
the projects that read them for a cache timer (juzser/vam pull 524,
mileschintw/claude-cache-timer) and from Anthropic's and OpenAI's documentation. No
real account was at hand, so no live transcript was read. The reading was tried with
sample lines, and with files: the end of a long record, one that ends in half a line,
Codex's own conversation among the records of its helpers. Claude Code's time is
taken from the prompt or tool result before the answer, because Anthropic counts an
entry's life from the start of the request; whether Claude Code stamps those lines at
that moment was not checked against a real record.

How long an entry stays, where the record doesn't say, is what the service's own
documentation says. The pages of Anthropic, OpenAI, Moonshot and Groq were read on 25
December 2026. The other services in the list either name no time or have no page
that could be found, so there is no countdown for them. Whether a harness's requests
really keep a cache that long is untested, and so is whether OpenAI's 30 minutes hold
for a Codex that is signed in with a ChatGPT account. For a harness that Mindhead
only watches, the time is when it last printed something, which is later than its
last request by however long the answer took.

The supervisor's part was not run in a container: its end-to-end test is in
tests/e2e, but this workspace's Podman is a remote client that can't take a build
context or a seccomp profile from stdin, so no workspace could be started. The
existing end-to-end tests fail there the same way. The window was looked at in
Chromium with made-up workspaces: the rows, the status bar, the tooltip, the two
switches under General, and a countdown that went cold and disappeared. Not tried:
the notification, and a phone-sized window.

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

Shared skills were tried with a stand-in harness in real containers: delivery, a
running update and removal, a workspace's own folder, and a restart. No real harness
was seen loading a shared skill, and the window's Skills page was not tried in a browser.

The window was tried in Chrome only, at desktop and phone sizes, not on a phone.

Not tried: hosts with AppArmor (Ubuntu) or SELinux (Fedora) enforcing, Docker on
cgroup v2, arm64, and a Mac or WSL as the machine Mindhead runs on. There is code for
all of them. `mindhead doctor --deep` tells you in a minute or two whether a host is
fine.
