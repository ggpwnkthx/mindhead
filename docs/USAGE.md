# Usage

How much of each plan or key is used up, when it starts over, and whether a
service is turning requests away right now.

- **In the sidebar's foot**, under the list of agents: for every service something
  runs on, the window that is fullest. Amber from 80% on, red when the service
  turns requests away. Hover for every window, click for all of it.
- **Under Logins**, on each provider's card: the same meters with their reset
  times. "Look now" in the card's menu asks again.
- **On the command line**:

```sh
mindhead usage            # what is known
mindhead usage --now      # ask every service that can tell, then show it
```

Mindhead says where each number comes from: *measured by the service*, *seen by
Mindhead*, or *nothing known*.

## What the services tell

| Service | Asked with | What it says | Where that is from |
| --- | --- | --- | --- |
| Anthropic | the Claude account | 5-hour limit, weekly limits (all models, Opus, Sonnet, other apps), extra usage; with a `claude setup-token` login the 5-hour and the weekly limit, and extra usage where it is on | the address Claude Code's `/usage` reads, or else what comes with the answer to a message (see below) |
| OpenAI | the ChatGPT account | 5-hour and weekly limits, further limits by model, a spending limit, credits | the address Codex's `/status` reads |
| GitHub | the GitHub login, or the token for Copilot CLI | premium requests used of the month's quota | the address GitHub's own programs read |
| OpenRouter | API key | credits used of the credits bought | its API documentation |
| DeepSeek | API key | balance | its API documentation |
| Moonshot AI | API key | balance | its API documentation |
| MiniMax | the API key of a plan | 5-hour window and weekly window | its API documentation |
| Kimi Code | the API key of the membership | weekly limit, and others | the address Kimi CLI's `/usage` reads |

An API key for Anthropic or OpenAI has no plan to ask about, and the other
services in the list have no such address that is documented. There Mindhead
goes by what it sees.

**With a login made by `claude setup-token`**, which is the one Mindhead offers,
Anthropic's usage address refuses to tell: such a login may only send messages.
Mindhead then sends the smallest message there is, one word to the cheapest
model (Haiku) with an answer of at most one token, and reads the limits from the
headers of the answer. That is how Claude Code itself learns them. It is sent as
often as any service is asked: every five minutes while something runs on
Anthropic, and on "Look now". It counts toward the plan like any message, which
is next to nothing, but it can also start a new 5-hour window when none is
running. The usage address is tried again once a day, when the login changes,
and after Mindhead was restarted.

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
  One that doesn't accept the login or doesn't tell it is left an hour.
- What a service said is kept in Mindhead's database, across restarts. A service
  that can't be reached doesn't take the numbers away.
- "Look now" asks at once, but not more often than every half minute per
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
