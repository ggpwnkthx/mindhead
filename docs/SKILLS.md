# Skills

A skill is a folder of instructions and files for an agent to use when a task calls
for them. Its `SKILL.md` says what it is for and how to use it. Add a folder from
this machine, or write one in Settings > Skills. There a skill's other files can be
added, edited when they are text, marked as runnable and removed. Settings and
`mindhead skill` say which workspaces have not taken a skill, and why.

```sh
mindhead skill                                  # list skills
mindhead skill add ./review-changes              # or name its SKILL.md
mindhead skill add ./review-changes --project shop
mindhead skill show review-changes
mindhead skill share review-changes --project shop
mindhead skill share review-changes --off        # keep it, but give it to nobody by itself
mindhead skill share review-changes               # every project again
mindhead skill rm review-changes
```

- **Who gets it.** Share with every project, including future ones, or pick some.
  Both are picked on the skill, in Settings > Skills; a project's settings list what
  its agents get. Every harness gets the skills for its project, where it
  looks for them. Changes reach the files of running agents too, except for a skill
  that you gave to a [single agent](#a-skill-for-one-agent): it is kept as you picked
  it. See below for when each harness notices a new skill.
- **For one agent.** Give a skill to an independent agent when it starts or
  while it runs. See [below](#a-skill-for-one-agent).
- **For one task.** An orchestrator can give any skill in the library to a single task,
  also one that is shared with other projects or with nobody. See
  [below](#a-skill-for-one-task).
- **Their own skills.** A folder an agent made in its workspace is left alone, even
  if a shared skill has the same name. Only a folder that is an exact copy of the
  shared skill is taken for it, and then only if the workspace has lost its record
  of what it was given. Skills in the repository itself, such as `.claude/skills`,
  belong to the repository and are untouched.
- **Only you manage the library.** An agent can't add or change its shared skills.
  It can change its own copy; a later shared update can replace those changes.
- **Limits.** `SKILL.md` must be at the top, with YAML frontmatter naming the skill
  and describing it. Names are 1 to 64 lowercase letters, digits or hyphens, starting
  with a letter or digit. Mindhead reserves `mindhead` and `find-skills`. An old
  `find-skills` stays in your library. No agent gets that copy. Add it again
  under another name with `mindhead skill add ./find-skills --name my-search`.
  Up to 200 files, 1 MB per file and
  4 MB in all. Links inside a folder aren't imported. An import from a folder loses
  executable permissions; they can be set afterwards under Edit.

## A skill for one agent

Pick **Skills** in the new agent box, or open an agent's **Environment** tab
to give a skill or take one back.

```sh
mindhead new "Test the checkout page" --skill webapp-testing
mindhead skill give webapp-testing checkout-tests
mindhead skill take webapp-testing checkout-tests
mindhead skill give anthropics/skills/webapp-testing checkout-tests
```

Only a person can do this. An agent started by another independent agent can
get a skill from you too. An orchestrator's task agent has its skills fixed at
the start.

Choose any skill in your library or one in a repository you added. Choosing a
repository skill approves that copy for this workspace. Mindhead keeps its
repository, commit, content revision and files. Updates to the library or
repository leave the workspace's copy alone, even when Mindhead or the
workspace is started again. Give the same skill again to pick up a new copy.

The workspace receives your choices together with the skills shared with its
project. A skill you give takes precedence over a shared skill with the same
folder name. Taking a skill back removes Mindhead's copy. A folder the agent
made itself stays, and the project can still share a skill with that name.
Use the full repository skill id to take back a skill given from a repository.

### When a running agent sees a new skill

| Harness | When it sees it | Checked with |
| --- | --- | --- |
| Claude Code | In the running session | 2.1.358 skill list and [skills docs](https://code.claude.com/docs/en/skills) |
| Codex | In the running session | 0.180.0 skill picker and [skills docs](https://learn.chatgpt.com/docs/build-skills) |
| OpenCode | After starting the agent again | 1.19.6 skill API and [OpenCode issue](https://github.com/anomalyco/opencode/issues/27956) |
| Gemini CLI | After `/skills reload` or a restart | 0.74.1 skill list and [skills docs](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/using-agent-skills.md) |
| Pi | After `/reload` or a restart | 1.12.0 skill picker and [CLI docs](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/cli.md) |
| GitHub Copilot CLI | After `/skills reload` or a restart | 1.0.129 skill list and [CLI reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) |
| Qwen Code | In the running session | 0.32.0 skill panel and [skills docs](https://github.com/QwenLM/qwen-code/blob/main/docs/users/features/skills.md) |
| Crush | After starting the agent again | 1.2.1 skill panel and [Crush issue](https://github.com/charmbracelet/crush/issues/3303) |

These checks added a new skill folder after launch and looked at discovery in
the harness without sending prompts to a model.

To be sure that an agent sees a skill, whatever its harness, restart it with the skills:
`mindhead restart <workspace> --skill <name>,<name>`, or "Restart with…" in the window. The
names replace the set picked for that agent, so name all you want it to have. The skills
shared with the project stay. The harness is started again, so every harness with a skills
folder sees them, and the [conversation goes on](WORKSPACES.md#restarting-with-new-settings).

## A skill for one task

Only the orchestrator gets Mindhead's `find-skills` skill and these commands
in its workspace. It looks for a tool, format or framework the task calls for.

```sh
mindhead skill find "test a web page in a browser"
mindhead skill show webapp-testing
mindhead skill show anthropics/skills/webapp-testing
```

The controller searches names and descriptions locally. No task text leaves
the machine for the search. More matching words come first, then matches in
the name. A tie goes to your library. Public skills come only from repositories
you picked for the project, and none appear with public skills off. A skill
that failed the checks is left out, and so is one whose content you refused for the
project, until that changes. Each result says where it came from, whether it has
scripts and whether it is ready, needs approval or has to be assessed first.
`show` gives the text of `SKILL.md` and lists the files. Public text and file
names are quoted as the author's words.

The project's orchestrator knows what each task needs. It sees the library with
`mindhead skill ls`: each skill's name and description, and whether it has files that
can run. It gives one or more to a task when it plans it, without asking you:

```sh
mindhead spawn --name ui-tests --skill webapp-testing "Test the checkout page ... Done when ..."
mindhead retry ui-tests                        # starts it over with the same skills
mindhead retry ui-tests --skill review-changes # with this one instead
mindhead retry ui-tests --no-skills            # with none
mindhead restart ui-tests --skill review-changes   # keeps the work, with this one
mindhead restart ui-tests --no-skills              # keeps the work, with none
```

- **Only that agent gets it,** together with the skills shared with the project, and
  before its first turn. Its task names the skill.
- **Fixed once the agent starts.** The orchestrator can't give a skill to an agent that
  is running. It can [restart](ORCHESTRATION.md#restarting-a-task) it with other skills, which keeps
  the work, or `retry` the task, which starts it over. Agents that start others can't give any.
- **Refused at planning:** a skill that isn't in the library, and a harness that has no
  skills folder.
- **Your changes still reach it.** If you change a skill, the running agent has the new
  one at once, and if you delete it, the agent loses it. Taking the skill from the
  project with `share --off` doesn't take it from the task.
- **When it can't be delivered,** because it was deleted, the workspace has a folder of
  its own with that name, or something went wrong, Mindhead tells the orchestrator, once for each
  reason. The agent goes on without it.

The skills are kept with the task and with its workspace, so they are still there after a
restart of either. `mindhead show` names them, and so do the task's details in the Tasks tab
and the workspace's Environment tab, which lists the project's too. There a
[public one](#a-public-skill-for-one-task) has its repository and commit, and each skill that wasn't delivered
has the reason.

The skill that explains `mindhead` inside a workspace to an agent is in
[ORCHESTRATION.md](ORCHESTRATION.md).

## A public skill for one task

The orchestrator can also give a task a skill from a [public repository](#public-repositories)
that you picked for its project. `mindhead skill ls` in its workspace lists them after the
library's, each with whether it is ready, is assessed first, needs approval or was refused:

```sh
mindhead spawn --name ui-tests --skill anthropics/skills/webapp-testing "Test the checkout page ..."
```

A public skill is a stranger's text and code, so you say how far that goes, for each project:

| Public skills | |
| --- | --- |
| off | no agent gets one |
| ask, unless you choose otherwise | you approve each content once, before the first agent gets it |
| allow | any skill in the repositories you picked, also after an update |

It is in the project's settings, at its orchestrator, or
`mindhead orchestrate --project shop --public-skills allow`.

- **What you approve is the content,** in that project: all of its files, by their hash. If an
  update of the repository changes one, you are asked again.
- **The request is in the Inbox.** It says which task wants the skill, from which repository and
  commit, and shows its text and files as quotes. What can run comes first: scripts,
  the commands in `SKILL.md` that Claude Code runs before its model reads it (``!`command` ``),
  the tools that `allowed-tools` lets it use without asking, hooks, characters that can't be seen, and
  the addresses in its files.
  These are found by looking for them; that nothing was found doesn't make a skill harmless.
- **Its task waits, the others go on.** After your approval it starts by itself. If you
  refuse, the task can't start with the skill, and the orchestrator hears why, in your words if
  you gave a reason.
- **A refusal stays,** also under allow. You aren't asked about that content again. To change
  your mind, open the project's settings: "Decided about public skills" lists each
  decision, to approve, to refuse, or to be asked again. Agents that have a skill keep it.
- **The agent gets what you approved,** byte for byte. Mindhead keeps a copy from the moment
  the task is planned, and doesn't look into the repository again. `mindhead retry` and `mindhead restart`
  keep that content; with `--skill` the orchestrator takes what the repository has now.
- **The library wins.** An agent has one folder for a name. If the library gives it a skill with
  the same name, the public one is left out, and planning says so.
- **Taking it away** stops new use: removing the repository, taking the project from it, or switching to
  off. Tasks that still wait for one of its skills can't start with it, and the orchestrator is told.
  That also holds while a workspace is being made: until its agent is started, what you allow at that
  moment decides. If a skill may not be used any more, the workspace is removed and its task is where it
  would be if you had done it before: it waits for you or the assessment, or can't start. An agent that
  was started with the skill keeps it.

The orchestrator can't add a repository. It can suggest one with `mindhead ask`.

### Assessment

A project can have a model look over each public skill before anything else happens with it. It is
off at first, and worth turning on next to allow, where nobody else looks. It is in the project's settings,
below the public skills, or:

```sh
mindhead orchestrate --project shop --assess-skills on             # the orchestrator may pick who does it
mindhead orchestrate --project shop --assess-skills claude/haiku   # always this one
mindhead orchestrate --project shop --assess-skills off
```

The task waits for the result. What follows from it:

| Result | under ask | under allow |
| --- | --- | --- |
| nothing found | you are asked, with the result | the agent gets it |
| something found | you are asked, findings first | you are asked |
| failed or unclear | you are asked, and told so | you are asked |

- **It never approves for you.** Under allow it can only hold a skill back. "Nothing found" is what a
  model says after reading it, and doesn't mean that the skill is safe:
  [what it is worth](SECURITY.md#git-and-credentials).
- **What it looks for:** sending away keys, logins or code; downloading and running things; telling
  the agent to hide something from you or to ignore its task; hidden or encoded text; commands that run
  as soon as the skill is loaded; and doing something else than its description says. Each
  finding has a file, a line and a quote.
- **Who does it.** The one you fix in the setting. Otherwise the orchestrator can pick one with
  `mindhead skill assess <skill> --harness h --model m`, among the harnesses and models the project
  allows. Otherwise it is the cheapest of those, by the prices Mindhead knows. Claude Code and Codex can
  do it, and a harness of your own [that can answer one question](CONFIGURATION.md#configmindheadharnessesjson).
- **Once for each content.** The result is kept by the hash of the files, with the model and the
  date, for all projects. Each orchestrator that asked for it is told, by its own name for the skill, also if
  another project's assessment of the same content was under way already. New content is assessed again. One that failed or is unclear can be tried again
  with another model.
- **An approval is about a result.** One you gave before the result was there, say while assessment was off,
  doesn't count any more, whatever the result is: you are asked again, with it. Only where nothing was
  found under allow does the agent get it without that. While a skill still has to be assessed, it can't be
  approved. A request from before you switched assessment on goes from the Inbox, and comes back with the result.
- **What the orchestrator reads.** `mindhead skill show` gives it a public skill's text only after a model
  looked at it and answered in the right form, also if it found something or can't tell. After a failure (no
  harness that can, no answer in time or in the wrong form, a skill that is too large) it is told why it can't
  read it and what it can do.
- **Size.** A skill is assessed whole or not at all. The limit is 200 kB of text, line numbers included:
  some 50,000 tokens as a rule and 200,000 at the very worst, where the smallest of the cheap models in
  `mindhead status` takes 262,000. A larger one is "unclear", and so is one with files that
  aren't text, unless something was found in the rest. A model that doesn't answer within 5
  minutes has failed, and so has one that says anything besides the result it was asked for.
- **What can run** is still found by Mindhead itself, without a model, and shown whatever the result is: scripts,
  commands, tools, hooks, characters that can't be seen, and the addresses in its files.
- Skills in your library aren't assessed. They are yours.

## Public repositories

In Settings > Skills, add a public git repository by its GitHub name or an
`https://host/owner/repo` URL. The suggestions there are just names: nothing is
fetched from one until you click it. [Three repositories](#the-three-that-come-with-mindhead)
are in the list from the start.

```sh
mindhead skill repo add anthropics/skills --project shop
mindhead skill repo ls
mindhead skill repo guide                       # which of the three to choose
mindhead skill show anthropics/skills/webapp-testing
mindhead skill add anthropics/skills/webapp-testing --project shop
mindhead skill repo share anthropics/skills --project shop --off
mindhead skill repo update anthropics/skills
mindhead skill repo rm anthropics/skills
```

- **Browse.** Every folder with a `SKILL.md` counts, at any depth. If a name
  occurs twice, use the id shown by `repo ls`, with `@path` after the name.
  A skill that fails the checks above is listed with the reason, and so is one whose
  id is over 512 characters or has a comma, a control character or a space at the end,
  which `skill show` and `--skill` couldn't name. Check the
  text, license and files, including which can run, before copying.
- **Copy.** A copy is yours. Agents get it like any library skill, without
  approval or assessment. On `skill add`, `--project shop` gives it to shop.
  Without that flag a new copy goes to every project. A replacement keeps
  the old projects. Use `--name` to keep both. The library remembers the
  repository, commit and folder the copy came from.
- **Projects.** On `repo add`, `--project shop` lets shop's orchestrator give
  its skills to tasks, [as far as the project allows](#a-public-skill-for-one-task).
  Leave it out for no projects. Use `repo share` to add a
  project or give it `--off` to remove one. These choices have no bearing on
  library copies.
- **Update.** The repository stays at the commit you added until you ask for
  an update. Mindhead tells you which skills are new, changed or gone.
  Updating or removing a repository leaves copies and running agents alone.

### The three that come with Mindhead

| If your harness priority is… | Choose |
| --- | --- |
| Maximum portability | Matt Pocock |
| Autonomous development | Superpowers |
| Consistent engineering discipline | Superpowers |
| Long-term project maintainability | Compound Engineering |
| Building your own harness | Matt Pocock |
| Multiple clients and repositories | Matt Pocock + Compound Engineering |
| One framework with minimal customization | Superpowers |

The same table is in Settings > Skills under "Which one to choose", and
`mindhead skill repo guide` prints it.

| Name | Repository | Pinned to | Skills | Left out |
| --- | --- | --- | --- | --- |
| Matt Pocock | `mattpocock/skills` | `a4351dd7ce` | 27 | `skills/in-progress`, `skills/misc` |
| Superpowers | `obra/superpowers` | `522986dabe` | 15 | nothing |
| Compound Engineering | `EveryInc/compound-engineering-plugin` | `3caca6887f` | 36 | `.agents`, `tests` |

All three repositories have the MIT license. It is in a file at their top and not in each
skill, so the lists say that a skill gives no license.

- **What Mindhead fetches by itself.** Its release has none of these skills in it, only the
  three addresses and a commit for each. After it starts, it fetches exactly those commits
  from GitHub, in the background. That happens once for each repository, also in an
  installation from before Mindhead had them. If you had added one of them yourself, yours
  stays as it is.
- **No project has them.** An orchestrator can't give their skills to a task until you pick
  its project at the repository, or with `mindhead skill repo share`.
- **Until one is fetched** it is in the list without skills, as "Not fetched yet". If that
  didn't work, say without a network, the entry says so. Mindhead tries again the next time it
  starts, and **Try again** or `mindhead skill repo update <owner/repo>` does so at once.
  After that, an update takes the newest commit, as with any repository.
- **Removing one is for good.** Remove it in Settings > Skills or with `mindhead skill repo rm`.
  No start or update of Mindhead brings it back. It is then among the suggestions, and adding it
  takes the newest commit. To never get them, set `defaultSkillRepos` to `false` in
  [config.json](CONFIGURATION.md#configmindheadconfigjson) before the first start.
- **What is left out** is what the authors' own plugins don't give to users: in Matt Pocock's
  repository drafts that may change or go without notice and tools that are no longer looked after,
  and in Compound Engineering a skill for work on the plugin itself (`ce-skill-work`) and a
  fixture of its tests. This holds after an update, too, and a skill whose folder has such a
  folder in it comes without those files. If you added the repository before Mindhead left these
  out, you keep them until you update it.

These repositories are made to be installed whole, as plugins. Mindhead gives an agent single
skills, and none of a plugin's commands, agents or hooks. So a skill may refer to things that
aren't there:

- Most name others of the same repository, as `/tdd`, `superpowers:writing-plans` or
  `/ce-work`. Give a task those as well if it should go that far. Without the plugin their names
  have no `superpowers:` or `compound-engineering:` in front.
- In Superpowers, `executing-plans` and `writing-skills` point to files of other skills next to
  them, such as `../subagent-driven-development/scripts/`. A hook of the plugin loads
  `using-superpowers` in each session; here that happens only if the agent decides to.
- Several skills of Matt Pocock's expect what `setup-matt-pocock-skills` writes into a project: its
  issue tracker, labels and documents.
- Compound Engineering's reviewers and researchers are prompts inside its skills, so they come
  along. Its skills are written for harnesses that can start agents of their own, and some
  want `gh`, a browser or Python.
- Skills with `disable-model-invocation: true` are meant to be started by a person. Claude Code
  doesn't pick them by itself.
