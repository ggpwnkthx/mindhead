# Logins and models

![Settings, Logins and keys: OpenAI, which needs a new sign-in and has reached its limit, Anthropic and OpenRouter with how much of each is used, and GitHub, with which projects' agents may use git with it](logins.png)

## Signing in

Once per service, not per harness. In Settings > Logins and keys, or here:

```sh
mindhead login                    # who is signed in, and what that is for
mindhead login openai             # for Codex, OpenCode, Pi and Crush, on every host
mindhead login anthropic --key    # an API key instead of an account
mindhead login minimax --key      # more than thirty others have only that
mindhead login github             # clones, pushes, pull requests, and Copilot's models
mindhead login git.example.com    # the same on a GitLab, Gitea, Forgejo, Bitbucket, ...
mindhead logout openai            # on every host at once
```

The service's own sign-in runs in a throwaway container. What comes out of it is
kept on the machine Mindhead runs on. Every agent whose harness can use it gets it,
in the form that harness expects, on every host, also those that are running.
One that sat at its sign-in screen starts by itself.

## Models

| | The account is for | An API key is for |
| --- | --- | --- |
| Anthropic | Claude Code | Claude Code, OpenCode, Pi, Crush |
| OpenAI | Codex, OpenCode, Pi, Crush | the same, and Qwen Code |
| Google | Gemini CLI | Gemini CLI, OpenCode, Pi, Crush |
| GitHub (Copilot) | Copilot CLI, OpenCode, Pi, Crush | Copilot CLI, with a token just for that |
| MiniMax, Z.AI (GLM), Kimi Code, DeepSeek | | Claude Code, Codex, OpenCode, Pi, Crush |
| Moonshot AI, OpenRouter, Alibaba (Qwen) | | Claude Code, Codex, OpenCode, Crush, and Pi or Qwen Code |
| RouterPlus | | Claude Code, OpenCode, Pi, Crush |
| Hugging Face, Fireworks, Vercel, Deep Infra | | Claude Code, and whichever of OpenCode, Pi and Crush know them |
| xAI, Mistral, Groq, Cerebras, Together, NVIDIA and others | | whichever of OpenCode, Pi and Crush know them |

Two of these accounts stay with one harness because their owners want it so.
[Anthropic](https://code.claude.com/docs/en/legal-and-compliance) keeps Claude plans
to its own programs, and [Google](https://geminicli.com/docs/resources/faq/) does the
same with the Gemini CLI sign-in. The others need an API key there.

A ChatGPT login is one that changes when it is renewed, and the old one is dead. If
each agent had all of it, the first to renew it would sign out the others. So agents
get it without the part that renews, Mindhead renews it days before it runs out, and
running agents go on with the new one. It lasts about ten days, so let Mindhead run
now and then. OpenCode, Pi and Crush get what their own sign-in to ChatGPT through
Codex would give them. OpenAI has a
[newer way](https://developers.openai.com/siwc/token-sharing-open-source) for other
programs, where you approve each one by name. Its tokens last an hour, so agents
would stop an hour after you close the laptop; Mindhead doesn't use it.

A GitHub login brings Copilot's models to four harnesses. GitHub
[supports](https://github.blog/changelog/2026-01-16-github-copilot-now-supports-opencode/)
that for OpenCode. Pi and Crush have Copilot sign-ins of their own, which introduce
themselves to GitHub as VS Code; with Mindhead's login they do the same. Mindhead asks
GitHub whether your account has Copilot. If it says no, only Copilot CLI's agents get
the login.

Any account can be kept from a harness: untick it in the login's menu, or
`mindhead login share github --for copilot,opencode`.

A GitHub login can also be kept from all harnesses at once, so that it is for git
only: "None, for git only" in the login's menu, or
`mindhead login share github --models off`. No agent gets it for models then, Copilot
CLI included, and Mindhead doesn't ask GitHub about Copilot with it. A harness added
later doesn't get it either. Clones, pushes, pull requests and the projects you share
it with are as before, and so is a token of its own for Copilot CLI. What you unticked
is kept, so `--models on` brings the ticks back as they were.

With an account and a key, harnesses that can use the account do, unless you choose
the key. A key for one project (`mindhead secret set OPENAI_API_KEY --project shop`)
goes before either.

### MiniMax, GLM, Kimi and the like

Store the key, and every harness that can work with the service has it. Programs have
different names for the same key, and Mindhead gives each the one it expects.

OpenCode, Pi and Crush list the service's models themselves. For Claude Code and Codex
they are in Mindhead's **Model** menu, next to the harness, wherever you start an agent.
For a service with a long list, open **Model** and choose **All … models of OpenRouter**
(or the service you use). Type words from the name, maker or description in any order.
Filter by maker or sort by release date, input price, output price or context size.
Prices are in dollars per million tokens. Use ↑ and ↓ and press Enter to pick a model.

In the project's orchestrator settings, **Only these models** opens the same list for
each harness. Enter ticks or unticks a model. **Picked only** shows your choices, and
**Done** closes the list. You can still choose **Another model** to type a name.

For a model from another service, put the service in front of its name.

![The box for a new agent, opened up: harness, model, host, network and containers, with the Model menu and a line on what each model is good for and what it costs](models.png)

```sh
mindhead login minimax --key
mindhead new "Fix the flaky timer test" --model minimax/MiniMax-M4     # or just minimax
mindhead new "Fix the flaky timer test" --harness codex --model minimax
mindhead model                       # what there is to pick from
mindhead orchestrate "Add invoices" --agents claude:minimax,codex      # its agents, on MiniMax and on OpenAI
```

If you aren't signed in to Anthropic, you don't have to pick anything: Claude Code takes
the first service that you have a key for. The same goes for Codex without OpenAI. Mindhead
shows which one it is before you start.

OpenCode, Pi and Crush pick for themselves when you pick nothing: one of the services you
have a login or a key for. There is one exception. OpenCode has free models of its own, from
OpenCode Zen, that need no key, and it takes those before a service that Mindhead has to tell
it of: RouterPlus, or one you added yourself. If it gets no account and no key for another
service, Mindhead settles the model: the first one in the Model menu, which then has no
"Default". `mindhead model` and `mindhead status` name it.

That is only a default. Mindhead writes it as `model` into `~/.config/opencode/opencode.json`
in the workspace, and takes it out when it no longer applies. A `model` in the repository's
own `opencode.json` goes before it, and so does one that somebody wrote into that file in
the workspace. A model that you or an orchestrator picked, or the first of those you allow
an orchestrator's agents, goes before all of them. A conversation keeps the model that it
began with. With no login and no key at all, OpenCode still works on its free models.

A project's secrets count as keys, too, by any name that OpenCode takes for one, like
`GOOGLE_GENERATIVE_AI_API_KEY`. That goes for `AWS_ACCESS_KEY_ID`, `CLOUDFLARE_API_TOKEN` or
`GITLAB_TOKEN` as well, whatever you have them for: OpenCode then goes to that service by
itself. Pick a model for the project if it shouldn't.

**Switching.** Claude Code, Codex and Pi can go on with another model in the middle of a
conversation, another service's too: click the model below the message box, or

```sh
mindhead model flaky-timer minimax   # and "default" to go back
```

The program starts over and picks up where it was, and an agent that was at work is told
to go on. `mindhead restart <workspace> --model` does the same, after the turn, and
[`--harness`](WORKSPACES.md#restarting-with-new-settings) changes the harness. What another service has encrypted, like its reasoning, stays behind. The new
service gets the conversation so far. The other harnesses switch in their own terminal.

Claude Code and Codex work with one service at a time. In Claude Code, `/model` has the
models of that one. Codex always lists OpenAI's there, which another service doesn't have,
so switch it in Mindhead. They run with the settings that the service itself documents, and it
never sees your Anthropic or OpenAI login. With Anthropic or OpenAI they run as ever:
nothing of Mindhead's sits in between. Anthropic doesn't
[support](https://code.claude.com/docs/en/llm-gateway) Claude Code on other models.

Which model is the usual one changes over time. Pick "Another model", or change it for
good in `providers.json` (see [CONFIGURATION.md](CONFIGURATION.md)).

Some plans are only meant for certain tools. Z.AI
[says so](https://docs.z.ai/devpack/faq) about its Coding Plan, for example. The services
are the international ones, not those in China.

### RouterPlus and its pass

`mindhead login routerplus --key` takes a key from
[RouterPlus](https://app.routerplus.com/console/keys), `tm_vk_...`. A
[RouterPlus Pass](https://routerplus.com/deepseek-pass/) needs nothing else: it belongs to
your organization there, and every key of it uses the pass. Pick RouterPlus's model in the
Model menu, `routerplus/deepseek/deepseek-v4.1-flash-1214`, or just say `routerplus`.
Crush can't be told a model; it picks in its own terminal.

- The pass covers that one model by that exact name. Everything else, also
  `deepseek/deepseek-v4.1-flash` without the number, is paid from credits. So is all that a
  key does that is set to "Use credit only" or has a routing policy.
- When the pass's allowance is used up, RouterPlus goes on with your credits, if you have any. That
  is on unless you turn it off in Billing in their console.
- If a renewal isn't paid, the pass stops. Until you pay, requests use your credits at the model's
  regular price, if going on with credits is still on.
- The smallest pass takes 5 requests at once, the others 10 and 20. More agents than that at work at the
  same time wait for each other.
- RouterPlus has many other models. Mindhead has no list of them, since they aren't in the public
  catalog: choose **Another model** and type `routerplus/` and the name from
  [their list](https://routerplus.com/models/). Crush only has the pass's model.
- Codex isn't offered RouterPlus for now. What it needs there is a preview for all models but
  OpenAI's: the model's reasoning isn't kept from one turn to the next, and hosted tools, web
  search among them, are dropped.
- Claude Code's own web search doesn't work with this model there.

### What each is good for

Mindhead has a note on every harness and on the models worth knowing: what it is for, what it
costs, how much it can take in. They are in the Model menu, under Settings, Harnesses, and
in `mindhead harness` and `mindhead model`. An orchestrator goes by them when it decides who does
what.

![Settings, Harnesses: Claude Code with its version, what it is good for, and its models with a line on each](harnesses.png)

You can't edit them. Mindhead writes the words, after what the makers say about their models.
Prices, context sizes and new models come from the public catalog at
[models.dev](https://models.dev), which OpenCode uses as well. Mindhead reads it each time it
starts, if you have a login or a key for any service, and the notes for your services
change with it: a new price, a successor in the place of an old model, one that is gone. For
a new model that Mindhead has no words for, it quotes the catalog and says so. Without a
network, what was known last stays.

Some services sell hundreds of models of many makers: OpenRouter, Vercel, Hugging Face and
others. The notes only say how many, and how they are named, like
`openrouter/<maker>/<model>`. Mindhead keeps the whole list from the catalog, with prices and
context sizes, for you to look through and for an orchestrator to
[search](ORCHESTRATION.md). Models that are retired, or can't call tools, aren't in it.

Claude Code is offered all models of Hugging Face, Fireworks, Vercel and Deep Infra, since
those services document that. Name one, like `huggingface/zai-org/GLM-5.3`: Claude's own names
may mean nothing there. At OpenRouter, Claude Code, OpenCode and Pi can pick from the whole
list. [OpenRouter](https://openrouter.ai/docs/cookbook/coding-agents/claude-code-integration)
guarantees only Anthropic's models with Claude Code. Others may not work correctly.
**Claude's models at OpenRouter** still leaves the name up to Claude Code.

When you open the list, Mindhead asks [OpenRouter](https://openrouter.ai/docs/api_reference/models)
which models the project's key can use. The menu counts them all until the first answer.
The list says how many are left if the key limits them. If the check fails, you get
the whole list and a warning; open it again to have Mindhead ask again. It asks anew once
an answer is five minutes old.

That only narrows what is shown: this list, what `mindhead models` finds and what
`mindhead status` names. Mindhead refuses no model because of it, since OpenRouter takes more
names than it lists. OpenRouter does the refusing, when the agent sends a request. An
orchestrator that starts a task with a model that isn't in the list is told that the key may
not allow it. A model you allowed by name stays allowed.

To see who serves a model, tick **Choose providers** before picking it, or press
Shift+Enter on it. Compare prices per million tokens in and out, context, speed and
quantization. OpenRouter publishes the providers of a model but doesn't tell an ordinary
key which of them it allows. It checks that when the agent asks for an answer.

Leave the choice to OpenRouter, or [prefer speed or a low price](https://openrouter.ai/docs/guides/routing/provider-selection).
In OpenCode and Pi, tick one provider or several in the order to try them. If none can
serve the request, it fails. Claude Code can't send that order. You can give it the
slug of an existing [OpenRouter preset](https://openrouter.ai/docs/guides/features/presets)
that sets one. Check the preset first. It can add prompts and tools too.

With an account instead of a key, the prices don't apply; those plans have limits. The
orchestrator is told which it is.

**A provider that isn't in the list,** or a server of your own, like vLLM, LiteLLM or
Ollama on another machine: "Add", then "Another provider", or

```sh
mindhead login add "Our gateway" --url https://llm.example.com/v1 --models big,small
mindhead login add "Team Claude" --speaks anthropic --url https://llm.example.com/anthropic --models claude-x
```

| It speaks | For |
| --- | --- |
| `chat`, OpenAI's older protocol, which nearly everything has | OpenCode, Pi, Crush |
| `responses`, OpenAI's newer one | Codex, and those |
| `anthropic` | Claude Code, and those |

Clouds that need more than a key, like Amazon Bedrock, Azure or Vertex, aren't in the
list. Their variables can go under "Keys and variables" on the same page, project by
project.

## Usage

Mindhead shows how much of each plan or key is used up, when it starts over, and
whether a service is turning requests away: on each card under Logins and keys, under
Usage, and with `mindhead usage`. See [USAGE.md](USAGE.md).

A project's orchestrator sees the same in `mindhead status`, for the harnesses and
models it may use, and goes by it when it picks one for a task: it spreads tasks over
the services, and a task on a service that is limited waits until the limit ends.
Where several would do and have room, `mindhead usage bias` tells orchestrators which
to prefer or spare. This leaves your own choice of harness and model alone. See
[ORCHESTRATION.md](ORCHESTRATION.md).

## Git

With a login for a git host, Mindhead clones private repositories, pushes, opens pull
or merge requests, reads their reviews and failed checks, starts agents from issues,
and offers your repositories when you add a project. Addresses like
`git@github.com:you/shop.git` go over the login as well.

| | |
| --- | --- |
| GitHub, GitHub Enterprise | sign in with a code, or with a token |
| GitLab, Gitea, Forgejo, Codeberg, Bitbucket | a token; Mindhead says where to make it and what it needs |
| Any other server | a user name and a token; clone and push only |

Without one, or when it doesn't reach a repository, Mindhead falls back to git's own
login on its machine: your ssh keys, credential helper and `gh`.

Agents don't get these logins. They publish through Mindhead, which asks you. To let a
project's agents use git and `gh` on that host by themselves, choose the project next
to the login, or `mindhead login share github --project shop`. They can then do whatever
the login can, in all your repositories.

**Agents that use Copilot's models have your GitHub login** whatever you choose
there, because that is what Copilot works with: Copilot CLI's always, and OpenCode's,
Pi's and Crush's if your account has Copilot. If they shouldn't, untick them, or keep
the login for git only (`mindhead login share github --models off`), which is one
switch for all four. Copilot CLI can have a token of its own instead
(`mindhead login github --key`). The other three only work with the login, so it is
that or nothing for them.

## SSH keys for agents

For an agent that has to log in somewhere over SSH: push to one repository with a deploy
key, run a deploy script on a server, fetch a backup. Mindhead makes the key, you put its
public half where the agent has to get in, and you share the key with a project. **The
private half stays on the machine Mindhead runs on.** A workspace only gets the public half
and a socket that signs, so an agent can use a key but can't read it. It can still do all
that the key opens; [SECURITY.md](SECURITY.md#git-and-credentials) says what that means.
Your own SSH keys have no part in this and can't be imported.

In the window it is all on Settings > SSH keys. From a terminal:

```sh
mindhead ssh-key new deploy-shop --note "Deploy the shop to staging"   # prints the public half
mindhead ssh-key host deploy-shop staging.example.com --port 2222 --user deploy
mindhead ssh-key share deploy-shop --project shop                      # --off takes it back
mindhead ssh-key                      # each key: what for, hosts, projects, last use
mindhead ssh-key show deploy-shop     # the public half again
mindhead ssh-key log deploy-shop      # who used it, and when
mindhead ssh-key host rm deploy-shop staging.example.com
mindhead ssh-key rm deploy-shop       # gone for good
```

### Where the public half goes

Keep small what it opens: whatever it opens is open to the agent, and to whatever the agent
reads.

- **At a git host,** add the line as a deploy key of one repository (on GitHub: the
  repository's Settings > Deploy keys), and leave write access off if reading is enough. A
  host takes a deploy key for one repository only, so make a key for each.
- **On a server,** make a user for it with few rights, and put the line in that user's
  `~/.ssh/authorized_keys` with `restrict` in front, which takes away forwarding and
  terminals:

  ```
  restrict ssh-ed25519 AAAA... mindhead:deploy-shop
  ```

  `restrict,command="/path/to/deploy"` leaves that one command.

### Naming the host

Say which host a key is for, with its port and the user to log in as. Mindhead asks the host
for its own key and shows the fingerprint; it keeps it only after you say so. Compare it with
what the service says on its web page or console first. For a host that your machine can't
reach, give its key yourself (`--host-key`, or a line from a `known_hosts` file on standard
input, with `--yes`).

In the workspace `ssh <host>` then uses the key, the port and the user by itself, and a host
that shows another key is refused. An agent with an allowlist can reach that host on that
port without further setup.

A host name can stand for several places, each with its own port, user and keys. These are
the names ssh knows, and `mindhead ssh-keys` says which to use wherever the plain host name
won't do:

- `<host>` is one of them: the one on port 22 if there is one, else the first named (by the
  keys' names, then in the order the hosts were named), with its keys only.
- `<host>-<key>` is where that key is for on that host, with that key alone, as in
  `git clone git@github.com-deploy-shop:you/shop.git`. It is there with one key as with
  several, so what you save under it goes on working. A key for several ports of one host
  has this name for the one on port 22, else the first named. In the rare case that the
  same text would mean two things (host `a-b` with key `c`, host `a` with key `b-c`),
  neither has it.
- `<host>+<key>+<port>`, such as `git.example+backup+2222`, always means just that.

**Where the project's agents also have your login for that git host**
(`mindhead login share`), git sends `git@host:...` addresses over HTTPS with the login, and
the key isn't used for them. Use one or the other for a host.

### Sharing and taking back

A key is shared with a project: every agent of it has it, the orchestrator too. Taking it
back ends its use at once, though a connection that is open already can last. Deleting it
does the same for every project; remove the public half where you put it, too. If a change
doesn't get to an agent, Mindhead names it and says why, and tries again when its link is back
or it starts. A key that was taken back is of no use there in the meantime. Hosts that
logins are kept off (`mindhead host set <name> --logins off`) get no keys.

### What the agent sees

`mindhead ssh-keys` in a workspace lists the keys it has, what each is for and their hosts.
Their public halves are in `~/.ssh/mindhead/`, and Mindhead marks its part of `~/.ssh/config`
and `~/.ssh/known_hosts`; the agent's own files and lines stay as they are.
`ssh`, `scp`, `sftp`, `rsync` and git over SSH use them without being told to.

## Anything else

Package registries, container registries, clouds: "Add", then "Another service", opens a terminal
to sign in in, shows the files that wrote, and shares the ones you pick, with every
project or with some. Or from your own machine: `mindhead login npm --files .npmrc
--project shop`. Not for logins that change when they are renewed.

**Hosts you trust less.** An agent can read the login it works with, and so can
root on its host. `mindhead host set build-server --logins off` keeps them away from
one. API keys still go there.

**Coming from 0.4,** the logins of Claude Code, Codex and Gemini are the providers'
now, by themselves. Sign in to GitHub again for Copilot, and to a provider for
OpenCode, Pi and Crush. The first agent on each host waits for new images.

**Coming from 0.5.0,** a GitHub login now also goes to OpenCode, Pi and Crush, unless
GitHub says that your account has no Copilot.
