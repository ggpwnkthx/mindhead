# Usage

Domain: Agents
Identifier: USG

## 1. Purpose

A provider limits how much a person can use a plan or a key.
At the limit, agents stop, and new tasks fail at their start.
This specification tells how Mindhead learns the usage and the end of a limit.
It also tells who gets this information, and how it changes the start of tasks.

## 2. Scope

This specification includes:

- the usage figures of a provider, with their source and their age
- the status of a provider and the end time of a usage limit
- the information for an agent, an orchestrator and a person after a refusal
- the tasks that wait for the end of a usage limit
- the preferences of a person for providers
- the amounts of money that a client shows.

This specification does not include:

- the notices to an orchestrator about a usage limit, and the continuation of a task. Refer to SUP-29 through SUP-31 of Supervision.
- the credentials and their renewal. Refer to LGN-29 to LGN-41 of Logins.
- the state `limited` of an agent and its source. Refer to AST-1 to AST-3 of Agent status.
- the prices in the model catalog. Refer to HRN-39 to HRN-42 of Harnesses.
- the start limit and the limit of parallel tasks. Refer to SUP-10 and SUP-15 to SUP-18 of Supervision.
- the use of processor, memory and disk on a host. Refer to HST-41 to HST-44 of Hosts.

## 3. Terms

| Term | Definition |
| --- | --- |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| attempt | One start of an agent for a task, also if the start fails. |
| board | The list of open tasks and their status. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| HTTP | The Hypertext Transfer Protocol. |
| key | A secret value that gives a program access to a service. |
| login | A credential for an account, or a set of credential files for a project. |
| model | The software that selects actions from instructions and observations. |
| needs list | The list of items that need action from the person. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| place | Capacity for one agent below the limit of parallel tasks. |
| provider | A service with an account or a key that a harness can use. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| store | The database in which the controller keeps its records. |
| task | A unit of work for an agent. |
| task queue | The tasks that wait for a start. |
| terminal | The text interface that gives input to a program and shows its output. |
| turn | The work of an agent in response to one input. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| window | The Mindhead user interface in a browser tab. |
| workspace | The containers, the volumes and the network of one agent. |
| agent status | The agent state together with its status source, its age, its run identifier and its detail text. |
| structured source | An event interface or a record of a harness. |
| screen text | The characters that a terminal shows at one time. |
| agent run | One process of a harness that works as the agent, from its start to its end. |
| model catalog | The list of facts about models, with a source and an age for each fact. |
| usage figure | One value that tells how much of a plan or of a balance is used or available. |
| limit period | The time after which a provider starts its count again, for example 5 hours or one week. |
| plan | An account with a provider that includes an amount of use for a fixed price. |
| refusal | The answer of a provider that it does not process a request because of a usage limit. |
| end time | The time at which a usage limit ends. |
| provider status | The condition of one provider: `limited`, `near`, `ok` or `unknown`. Table 2 of Usage gives the definitions. |
| held task | A task that waits in the task queue because its provider has the status `limited`. |
| preference | The selection of a person that tells orchestrators to use a provider more or less. |
| documented interface | An interface that the provider describes for other programs in its public documents. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| access token | A value that gives access to an account. |
| project setting | One value of a project that a person can change. |

## 4. Concepts

### 4.1 Plans, keys and limits

A person can pay a provider in two ways:

- **Plan.** The person pays a fixed price for each month. The provider permits an amount of use in a limit period.
  Many plans have two limit periods at the same time, for example 5 hours and one week.
- **Key.** The person pays for each token. The provider takes the money from a balance or sends an invoice.

A token is a small piece of text. Providers count the tokens that go to a model and that come from it.

At a limit, a provider answers a request with a refusal. In HTTP, a refusal usually has the status code 429.
The answer sometimes contains the end time. A refusal can also have a different reason, for example too many requests in one minute.

All agents that use one account share its limits.
Thus one refusal is important for each agent and each task that uses the same provider and the same account.

### 4.2 The sources of a usage figure

Table 1: The sources, with the most trusted one first

| Order | Source | Name for the person |
| --- | --- | --- |
| 1 | The provider answers a question of the controller through a documented interface. | Measured by the provider |
| 2 | The provider answers a question of the controller through an interface that is not documented. | Measured by the provider, not documented |
| 3 | A harness gives the figures that it got with an answer of the provider. | Told by the harness |
| 4 | A structured source of an agent shows a refusal. | Seen in a refusal |

Screen text is not in this table. A model can write about usage limits, and code can contain the number 429.
The words on a screen thus do not show that the provider sent a refusal.

**Documented interfaces.** Some providers describe an address for the balance of a key, for example OpenRouter, DeepSeek and Moonshot AI.
Other providers have no such description for their plans. Their own harness gets the figures from an address that it knows.
A different program can ask at the same address with the account of the person.
But the provider can change or remove this address at any time, and nobody tells Mindhead.

**Figures from a harness.** A harness can get the usage with each answer and give it to a command.
This costs nothing, and it operates with credentials that cannot ask for the usage.
But the figures come from a workspace, where the agent can change them.
Thus they need limits: a share between 0 and 100 percent, and an end time that is not later than one limit period from now.

Figures are correct for one account only.
After a new sign-in, an agent run that started earlier can still use the old account.

### 4.3 The status of a provider

Table 2: The provider status

| Status | Definition |
| --- | --- |
| `limited` | The provider refuses requests, or one limit period has a usage of 100 percent. |
| `near` | The fullest limit period has a usage of 80 percent or more. |
| `ok` | There is a usage figure, and no figure gives `limited` or `near`. |
| `unknown` | There is no usage figure that applies now. |

The status `unknown` is usual. A key without a balance interface has no usage figure before the first refusal.
It does not tell that much is available, and it does not tell that nothing is available.

### 4.4 The end of a usage limit

There are three cases:

- The provider gave an end time. The limit ends at this time, but the provider can change it.
- The provider gave no end time. Then the end time is not known, and a guess looks like a fact.
- An agent gets an answer before the end time. The limit then ended early.

A request is the only certain test. A held task thus starts again in a careful sequence: first one task, and then the others.
If all start at the same time and the limit continues, each one uses an attempt for nothing.

### 4.5 Preferences

A person can have a reason that no figure shows.
For example, the person needs one plan for direct work, or a plan ends next week.
A preference has one of three values for each provider:

| Value | Text in the window | Effect |
| --- | --- | --- |
| `more` | Use more | Orchestrators prefer the provider if it is suitable for the task. |
| `less` | Use less | Orchestrators use a different provider if one is suitable. |
| `none` | No preference | No effect |

A preference is advice for an orchestrator. It is not a permission and not a prohibition.
The project settings give the providers and the models that an orchestrator can use.

### 4.6 Amounts of money

There are three different amounts, and they look the same:

- the balance or the spent amount that a provider gives
- the price for one million tokens from the model catalog
- an estimate from the number of tokens and the price.

Only the first amount is money of the person. The other two do not apply to a plan.
A person with a plan who sees an estimate can think that the agent spent this money.

## 5. Requirements

### Usage figures

- **USG-1** Each client must show the source from table 1 with each usage figure.
- **USG-2** Each client must show the age of each usage figure.
- **USG-3** If an interface is not documented, each client must show this mark with each figure from it.
- **USG-4** If there is no usage figure for a provider, each client must show that the usage is not known.
- **USG-5** The controller must not take a usage figure or a refusal from screen text.
- **USG-6** The controller must use the first source of table 1 whose figure is not older than 60 minutes.
- **USG-7** If each figure for a limit period is older than 60 minutes, the controller must use the newest one.
- **USG-8** When a limit period ends, the controller must not show its old figure as the present usage.
- **USG-9** When the controller starts again, it must show the stored usage figures with their correct age.

### Questions to a provider

- **USG-10** The controller must send a credential only to the provider that issued it.
- **USG-11** The controller must ask for the usage from its own machine and not from a workspace.
- **USG-12** The controller must not renew or change a credential because of a usage question.
- **USG-13** The controller must ask each provider in use at intervals of 5 minutes.
- **USG-14** If a provider does not answer in 10 seconds, the controller must stop the question and keep the last figures.
- **USG-15** After each question without an answer, the controller must double the interval for that provider, up to 60 minutes.
- **USG-16** If a provider refuses the credential for a usage question, the controller must wait 60 minutes before the next question.
- **USG-17** On `mindhead usage --now`, the controller must ask each provider that did not get a question in the last 30 seconds.
- **USG-18** If the answer of one provider is not readable, the controller must continue with all other providers.

### Figures from a harness

- **USG-19** The controller must refuse a usage figure from a workspace that is not between 0 and 100 percent.
- **USG-20** The controller must refuse an end time from a workspace that is later than one limit period from now.
- **USG-21** The controller must refuse a usage figure from an agent run that uses a different account than the present one.

### Refusals and limits

- **USG-22** When a structured source shows a refusal because of a usage limit, the controller must set the provider status `limited`.
- **USG-23** If a refusal has no end time, the controller must show that the end time is not known.
- **USG-24** When an agent gets an answer from a `limited` provider, the controller must end the limit.
- **USG-25** When the end time arrives, the controller must end the limit.
- **USG-26** If a harness continues by itself after a refusal, the controller must not set the provider status `limited`.
- **USG-27** If a usage limit stops an agent without an orchestrator, the needs list must show it with the end time.
- **USG-28** If a usage limit stops an orchestrator, the window must show it with the tasks that wait for it.
- **USG-29** During a usage limit, the controller must not send text to the terminal of an agent because of the limit.

SUP-29 and SUP-30 of Supervision give the messages to an orchestrator. SUP-31 gives the continuation of the work.

### Tasks that wait

- **USG-30** If the provider of a task is `limited` until a known time, the controller must hold the task until that time.
- **USG-31** The controller must not count an attempt for a held task.
- **USG-32** The board and the window must show the provider and the end time for each held task.
- **USG-33** The controller must start an independent task with a different provider although a held task waits.
- **USG-34** When a limit ends, the controller must start one held task of that provider before the others.
- **USG-35** If the provider of a new task is `limited` or `near`, the controller must tell the orchestrator the usage figure.

### Preferences

- **USG-36** The controller must keep the preference of a person for each provider in all projects.
- **USG-37** On `mindhead usage bias --reset`, the controller must set each preference to `none`.
- **USG-38** A preference must not change a model or a harness that a person or an orchestrator selected.
- **USG-39** The controller must refuse a change of a preference from an agent.

### Amounts of money

- **USG-40** Each client must show if an amount comes from the provider, from the model catalog or from an estimate.
- **USG-41** If an agent uses a plan, the client must not show a catalog price as a cost of that agent.

## 6. Verification

The procedures use a test clock, a stand-in for the model and a test server for each provider.

| Requirement | Procedure |
| --- | --- |
| USG-1 | Give the controller a figure from each source of table 1. Make sure that the window and `mindhead usage` show the four names. |
| USG-2 | Give a figure and move the test clock by 3 hours. Make sure that the clients show an age of 3 hours. |
| USG-3 | Give a figure from a source of order 2. Make sure that the mark is in the window, in `mindhead usage` and in the text for the orchestrator. |
| USG-4 | Use a key for a provider without an interface. Make sure that no client shows 0 percent or a word such as "free". |
| USG-5 | Let an agent print `429 usage limit reached, try again in 4 hours`. Make sure that the provider status does not change. |
| USG-6 | Give a figure from the provider and then a newer one from a harness. Make sure that the clients show the figure of the provider. Move the test clock by 61 minutes and give a new figure from the harness. Make sure that the clients show the new figure. |
| USG-7 | Give two figures and move the test clock by 2 hours. Make sure that the clients show the newest one with its source and its age. |
| USG-8 | Give a figure of 90 percent that ends in one minute. Move the test clock by two minutes. Make sure that the usage of this limit period is not known. |
| USG-9 | Store a figure, stop the controller for 10 minutes and start it again. Make sure that the figure has an age of 10 minutes or more. |
| USG-10 | Record all requests with a test server for each provider. Make sure that each credential goes only to its own provider. |
| USG-11 | Record the requests. Make sure that no gate of a workspace has a connection for them. |
| USG-12 | Let the test server refuse an expired access token. Make sure that the stored login stays the same. |
| USG-13 | Start an agent and move the test clock by 30 minutes. Make sure that its provider gets a question each 5 minutes and that other providers get none. |
| USG-14 | Let the test server give no answer. Make sure that the figures stay and that the clients show the cause. |
| USG-15 | Let the test server give errors. Make sure that the intervals are 10, 20, 40, 60 and 60 minutes. |
| USG-16 | Let the test server answer with the status code 401. Make sure that the next question comes after 60 minutes, or after a new sign-in. |
| USG-17 | Send the command two times in 10 seconds. Make sure that each provider gets one question and that the second answer tells the time to wait. |
| USG-18 | Let one test server send incomplete JSON. Make sure that the other figures are correct and that the client shows the cause for the first one. |
| USG-19 | Send figures of -5, 140 and `NaN` from a workspace. Make sure that the clients do not show them. |
| USG-20 | Send an end time in 30 days for a limit period of 5 hours. Make sure that the controller does not use it. |
| USG-21 | Start an agent, then sign in to a second account. Send a figure from the first agent run. Make sure that the figures of the second account do not change. |
| USG-22 | Let the stand-in refuse a request with an end time. Make sure that the provider has the status `limited` with this end time. |
| USG-23 | Let the stand-in refuse a request without a time. Make sure that no client and no message gives a time. |
| USG-24 | Set a limit with an end time in 2 hours. Let a turn of an agent on the same account succeed. Make sure that the status is not `limited`. |
| USG-25 | Set an end time in 10 minutes. Move the test clock by 11 minutes. Make sure that the status is not `limited`. |
| USG-26 | Let the stand-in refuse one request, and accept the same request after 5 seconds. Make sure that the status does not change. |
| USG-27 | Set a limit for an independent agent. Make sure that the needs list has the agent, the provider and the end time. |
| USG-28 | Set a limit for the provider of an orchestrator with two open tasks. Make sure that the needs list shows the orchestrator and the number 2. |
| USG-29 | Set a limit for an agent. Make sure that its terminal gets no input before the end of the limit. |
| USG-30 | Set a limit with an end time. Plan a task for this provider with a free place. Make sure that the task stays in the task queue. |
| USG-31 | Do the procedure for USG-30. Make sure that the number of attempts stays the same. |
| USG-32 | Do the procedure for USG-30. Make sure that the board and the window show the two values. |
| USG-33 | Do the procedure for USG-30. Plan a task for a provider with the status `ok`. Make sure that it starts. |
| USG-34 | Hold three tasks. End the limit. Make sure that only one task starts, and that the others start after it gets an answer. |
| USG-35 | Plan a task for a provider with a usage of 85 percent. Make sure that the answer to `mindhead spawn` gives the figure, its source and its age. |
| USG-36 | Send `mindhead usage bias openai more`. Start the controller again. Make sure that the orchestrators of two projects get the preference. |
| USG-37 | Set two preferences and send the command. Make sure that `mindhead usage` shows no preference. |
| USG-38 | Select a provider for an agent, and set its preference to `less`. Make sure that the agent starts with the selected provider. |
| USG-39 | Send the change from a workspace. Make sure that the preference stays the same. |
| USG-40 | Show an amount of each type. Make sure that the person can read its type. |
| USG-41 | Start one agent with a plan and one with a key for the same model. Make sure that only the second one has a price for tokens. |

## 7. Open items

1. **Interfaces that are not documented.**
   The figures for the plans of Anthropic, OpenAI, GitHub and Kimi come from such interfaces.
   - Option A: ask them, with the mark of USG-3. A setting for each provider can switch this off.
   - Option B: ask them only after a person switches this on.
   - Option C: do not ask them.
   - Recommendation: option A, if the terms of each provider permit it. Option B for each provider whose terms do not tell.
2. **A usage limit without an end time.**
   USG-30 applies only to a known time.
   - Option A: the controller starts one task after 15 minutes, and doubles the time after each refusal, up to 60 minutes.
   - Option B: the orchestrator decides for each task.
   - Option C: the tasks wait for a person.
   - Recommendation: option A. The clients must show the time of the next try as a try, and not as an end time.
3. **The place of an agent that a usage limit stopped.**
   - Option A: the agent keeps its place below the limit of parallel tasks.
   - Option B: the controller releases the place, and tasks of other providers can start.
   - Recommendation: option A. The container still uses memory, and the agent continues without a new start.
4. **The limits for `near` and for the questions.**
   Section 4 and USG-13 through USG-17 use 80 percent, 5 minutes, 60 minutes, 10 seconds and 30 seconds.
   - Option A: keep these values.
   - Option B: a setting of the person for the value of `near`.
   - Recommendation: option A.
5. **The estimated cost of an agent or a task.**
   - Option A: Mindhead shows only the figures of a provider and the prices of the model catalog.
   - Option B: Mindhead also shows an estimate for each task from the number of tokens in the record of the harness.
   - Recommendation: option A for the first version. Option B is of use only if the record of each harness has the tokens.
6. **A maximum amount for a project.**
   - Option A: no maximum. The limits of the provider apply.
   - Option B: the person sets a maximum amount for a project, and the controller stops new tasks at that amount.
   - Recommendation: option A until item 5 has a decision, because a maximum needs a dependable amount.
