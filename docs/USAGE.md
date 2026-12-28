# Usage

How much of each plan or key is used up, when it starts over, and whether a
service is turning requests away right now.

- **Under Usage**, in the navigation: every service, with all of its limits.
  Amber from 80% on, red when the service turns requests away. "Ask again" asks them all.
  Next to its name you say whether orchestrators should [prefer or spare it](#prefer-or-spare-a-service).
- **On Overview**, under "Room": each service that something runs on, with its fullest limit.
  It stands out when it is nearly used up, or turns requests away.
- **In Settings, Logins and keys**, on each provider's card: the same meters with their reset
  times. "Look now" in the card's menu asks again.
- **On the command line**:

```sh
mindhead usage            # what is known and which services you prefer or spare
mindhead usage --now      # ask every service that can tell, then show it
```

Mindhead says where each number comes from: *measured by the service*, *told by
Claude Code*, *seen by Mindhead*, or *nothing known*.

## Prefer or spare a service

On the Usage page, each service that is signed in or has a key has three choices: "Use less",
"No preference" and "Use more". The one you pick is saved at once, and one that isn't "No
preference" is in blue. "Reset preferences" sets all back to no preference; it can't be pressed
while none is set. On the command line, with the provider's id:

```sh
mindhead usage bias openai more       # prefer OpenAI
mindhead usage bias anthropic less    # spare Anthropic
mindhead usage bias openai none       # no preference for OpenAI
mindhead usage bias --reset           # no preference for any service
```

[Orchestrators](ORCHESTRATION.md) in all projects prefer or spare these services when they
choose a harness and model, among what the project allows. Your defaults and what you pick by
hand stay as they are, and no model is ever switched because of it.

## What the services tell

| Service | Asked with | What it says | Where that is from |
| --- | --- | --- | --- |
| Anthropic | the Claude account | 5-hour limit, weekly limits (all models, Opus, Sonnet, other apps), extra usage; with a `claude setup-token` login only the 5-hour and the weekly limit | the address Claude Code's `/usage` reads, or else the Claude Code agents that run (see below) |
| OpenAI | the ChatGPT account | 5-hour and weekly limits, further limits by model, a spending limit, credits | the address Codex's `/status` reads |
| GitHub | the GitHub login, or the token for Copilot CLI | premium requests used of the month's quota | the address GitHub's own programs read |
| OpenRouter | API key | credits used of the credits bought | its API documentation |
| RouterPlus | API key (`TM_API_KEY`) | prepaid credit balance and total spent | [`GET /v1/usage`](https://app.routerplus.com/docs/api-usage) |
| DeepSeek | API key | balance | its API documentation |
| Moonshot AI | API key | balance | its API documentation |
| MiniMax | the API key of a plan | 5-hour window and weekly window | its API documentation |
| Kimi Code | the API key of the membership | weekly limit, and others | the address Kimi CLI's `/usage` reads |

An API key for Anthropic or OpenAI has no plan to ask about. For services without
a documented usage address, Mindhead goes by what it sees.

RouterPlus does not document a way to read the Pass's monthly allowance, usage, or
renewal date with an API key. See **RouterPlus Pass** in [Billing](https://app.routerplus.com/console/billing)
for those numbers. Mindhead reads the prepaid balance and lifetime spend when the
key can see them.
Keys bound to a workspace or principal do not see the organization's credit ledger.

**With a login made by `claude setup-token`**, which is the one Mindhead offers,
Anthropic's usage address isn't expected to tell: such a login may only send
messages, and Claude Code itself doesn't ask the address with one. (That it
refuses was not tried with a real login.) The numbers then come from the Claude
Code agents that run anyway: Claude Code gets them with every answer and hands
them to its status line command, and Mindhead gives it one that passes them on.
That costs nothing, and Mindhead never sends Anthropic a message itself.

- They are as fresh as the last answer one of the agents got (within a minute,
  when nothing changed), and there are none until one has run and got an answer.
  A window that has started over since is left out until the next answer.
- Only the 5-hour and the weekly limit are known this way, not the weeks of single
  models, and not extra usage. So a window that is full counts as limited until it
  starts over, also where extra usage would pay for more.
- Only agents on the account that is signed in now count: not those on an API key,
  a gateway or another service, nor those started before the last sign-in.
- Where the usage address does tell a login, what it says goes first.

Claude Code has room for one status line command, and the one Mindhead gives it goes
before a `statusLine` in a project's or a person's own settings. So such a line
doesn't show in a workspace. Mindhead's prints nothing.

Mindhead uses the login as it is. It reads the token, sends it to the service it
belongs to, and never renews or changes a login. The part that renews a ChatGPT
login is never sent.

## What Mindhead sees

An agent that isn't at work, and whose screen or harness says it was turned
away: a 429, "usage limit reached", "quota exceeded", "hit your usage limit".
Mindhead remembers that per service, with the time the message gives for when it
ends ("try again in 4 hours 12 minutes", "reset at 5pm (Europe/Berlin)", a
timestamp). A message that gives none is taken to last a quarter of an hour.

That ends when the time has passed, or when an agent on that service gets
through again. The same line still on the screen isn't taken for a new one, and
only the last lines of an agent that isn't working are read, so that code about
rate limits isn't taken for a limit.

## How often it asks

- Every five minutes per service, and only for services that something runs on:
  a workspace, a schedule, or a project's choice of model. An archived workspace
  and a schedule that is switched off don't count. From the machine Mindhead
  runs on, never from a workspace.
- A service that doesn't answer is left twice as long each time, up to an hour.
  One that doesn't accept the login or doesn't tell it is left an hour, and
  Anthropic's a day while agents tell. After a new sign-in it is asked at once.
- What a service said is kept in Mindhead's database, across restarts. A service
  that can't be reached doesn't take the numbers away.
- "Ask again" and "Look now" ask at once, but not more often than every half minute per
  service.

## For other parts of Mindhead

`app.usageFor({ harness, model, projectId, hostId? })` on the controller says
what is known about the service that would serve that harness and model in that
project: a `ProviderUsage` (see `src/shared/types.ts`), or `undefined` when no
provider would serve it (a gateway of the project's own, a harness that works
with many services and was given no model, a model whose key isn't there). The
helpers in `src/shared/usage.ts` tell what to make of it: `levelOf` ("limited",
"near", "ok", "unknown"), `isLimited`, `fullest`, `byNeed`. The API method is
`usage.refresh`; what is known is in `AppState.usage`.
