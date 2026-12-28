# Configuration

## Projects

Projects are set up in the window, in the Settings tab of the project's page, or with
`mindhead project set`: what new agents start with (harness, model, host, network,
containers, virtual machines), setup command, test command, main branch, image, ports, limits, and whether
agents may publish without asking. What is picked for one agent goes first, then the
project's setting.

`mindhead project set shop --containers on` gives new agents their own container
engine. `mindhead project set shop --vms on` enables emulated QEMU. Use
`--vms kvm` to allow hardware acceleration with emulation as a fallback, or
`--vms off` to turn virtual machines off (the default). The window has the same
choices under **Containers** and **Virtual machines**. See
[Virtual machines](WORKSPACES.md#virtual-machines) for what agents can run.

**The test command** is what "Run tests" runs in a workspace, with `bash`, at the top of
the repository. Left empty, Mindhead guesses one from what the repository has
(`package.json` scripts, Vitest, Jest, Mocha, Go, Cargo, pytest or Bun).

```sh
mindhead project set shop --test-command "bun test src"
```

See [INTERFACE.md](INTERFACE.md#tests).

**Your own image.** Any glibc image with your toolchain works. Mindhead puts its
own tools in `/opt/mindhead`, with their own C library, and leaves the rest alone.

**Removing one.** `mindhead project rm shop` refuses while workspaces belong to it. With
`--agents` its orchestrator, agents and archived workspaces go first. The work of each is
saved in the project's mirror, and the command says where, unless `--force` says that it
doesn't matter. If one can't be removed, because its host is away for example, the project
stays and you are told which. The repository itself isn't touched.

## `~/.config/mindhead/config.json`

```json
{
  "baseImage": "docker.io/library/ubuntu:26.04",
  "build": { "network": "host", "caFile": "/etc/ssl/corp-ca.pem", "registry": "https://npm.corp.example" },
  "allow": ["registry.npmjs.org", "pypi.org"],
  "usageBias": { "openai": "more", "anthropic": "less" },
  "modelCatalog": "https://models.dev/api.json",
  "defaultSkillRepos": true
}
```

Harnesses are installed from `registry`, if there is one, and asked for there. With an
empty `modelCatalog`, Mindhead reads none, and the notes stay as they came with it.

`usageBias` tells orchestrators in every project which services to prefer (`more`)
or spare (`less`). Leave a provider out for no preference. Mindhead ignores unknown
provider ids and values other than `more` and `less`. [`mindhead usage bias`](USAGE.md)
changes only the entry for the named provider, preserving ignored entries for other
providers. Deleting a custom service removes its entry. The `--reset` option clears
the whole setting.

With `defaultSkillRepos` set to `false`, Mindhead neither adds nor fetches the
[three public skill repositories that come with it](SKILLS.md#the-three-that-come-with-mindhead).
Those it has added already stay until you remove them. Which ones an installation was given is kept
in its database, not here.

## `~/.config/mindhead/ssh-keys.json`

The [SSH keys for agents](LOGINS.md#ssh-keys-for-agents): each one's two halves, what it is
for, its hosts and the projects that have it. Only you can read it (mode 600). The private
halves are in it unencrypted, so treat it like a private key file, backups included.
Mindhead writes it; change keys in the window or with `mindhead ssh-key`, not here.

## `~/.config/mindhead/harnesses.json`

Adds a harness, or changes one by its `id`:

```json
[{ "id": "continue", "name": "Continue", "npm": "@continuedev/cli", "bin": "cn",
   "args": ["--auto"], "prompt": { "via": "arg" }, "resume": ["--resume"],
   "secrets": ["ANTHROPIC_API_KEY"], "domains": ["*.continue.dev", "*.anthropic.com"] }]
```

`login` says how to sign in to it. Say what to run, which file has the login, and
what is in that file once it's there:

```json
"credentials": [".continue/auth.json"],
"login": { "ways": [{ "label": "Browser", "command": ["cn", "login"] }], "ready": "accessToken" }
```

One that can work with an account Mindhead has already says where it wants it:

```json
"accounts": { "openai": { "file": ".continue/auth.json", "at": "openai", "value": { "token": "$access", "expires": "$expires_ms" } } }
```

One that can answer a single question and end can [assess public skills](SKILLS.md#assessment). It gets the
question on its standard input, and all it prints on its standard output is the answer. Leave it no tools,
and name only the hosts of its models: nothing else can be reached from there.

```json
"answer": { "args": ["-p", "--readonly"], "hosts": ["api.anthropic.com"] }
```

`install` instead of `npm` is shell that puts a program into `$PREFIX/bin`. Mindhead can't tell
when there is something newer then; `mindhead harness update <id>` installs it anew. The
fields are described in [types.ts](../src/shared/types.ts), under `Harness`.

Harnesses are set not to add a line of their own to commits and pull requests. Claude Code
is told at every start; for Copilot, Qwen Code and Crush it is a file in the home folder,
which only a new workspace gets, and replacing their `seed` here puts their lines back.
Codex is the exception: what it adds follows the ChatGPT account it is signed in to.

## `~/.config/mindhead/providers.json`

Changes a provider by its `id`, or adds one. Here Claude Code and Codex get another usual
model from MiniMax, and OpenCode a service that it knows and Mindhead doesn't:

```json
[{ "id": "minimax", "claude": { "url": "https://api.minimax.io/anthropic", "model": "MiniMax-M3" },
   "codex": { "url": "https://api.minimax.io/v1", "model": "MiniMax-M3" } },
 { "id": "upstage", "name": "Upstage", "keys": ["UPSTAGE_API_KEY"],
   "readers": { "opencode": "UPSTAGE_API_KEY" }, "hosts": ["api.upstage.ai"] }]
```

`claude` without a `model` is for a service that knows Claude's own names. With `"any": true`
it is for one where Claude Code can have any of the service's models, and one has to be named.

What you add under "Another provider" ends up in the same file.

`mindhead --help` has every command. Signing in, and which model an agent gets, is in
[LOGINS.md](LOGINS.md).
