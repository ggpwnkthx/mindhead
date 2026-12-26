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
  looks for them. Changes go to running agents at once, too.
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
  with a letter or digit; `mindhead` is reserved. Up to 200 files, 1 MB per file and
  4 MB in all. Links inside a folder aren't imported. An import from a folder loses
  executable permissions; they can be set afterwards under Edit.

## A skill for one task

The project's orchestrator knows what each task needs. It sees the library with
`mindhead skill ls`: each skill's name and description, and whether it has files that
can run. It gives one or more to a task when it plans it, without asking you:

```sh
mindhead spawn --name ui-tests --skill webapp-testing "Test the checkout page ... Done when ..."
mindhead retry ui-tests                        # starts it over with the same skills
mindhead retry ui-tests --skill review-changes # with this one instead
mindhead retry ui-tests --no-skills            # with none
```

- **Only that agent gets it,** together with the skills shared with the project, and
  before its first turn. Its task names the skill.
- **Fixed once the agent starts.** The orchestrator can't give a skill to an agent that
  is running. Agents that start others can't give any.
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
and the workspace's Environment tab, which lists the project's too.

The skill that explains `mindhead` inside a workspace to an agent is in
[ORCHESTRATION.md](ORCHESTRATION.md).

## A public skill for one task

The orchestrator can also give a task a skill from a [public repository](#public-repositories)
that you picked for its project. `mindhead skill ls` in its workspace lists them after the
library's, each with whether it is ready, needs approval or was refused:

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
  the tools that `allowed-tools` lets it use without asking, hooks, and characters that can't be seen.
  These are found by looking for them; that nothing was found doesn't make a skill harmless.
- **Its task waits, the others go on.** After your approval it starts by itself. If you
  refuse, the task can't start with the skill, and the orchestrator hears why, in your words if
  you gave a reason.
- **A refusal stays,** also under allow. You aren't asked about that content again. To change
  your mind, open the project's settings: "Decided about public skills" lists each
  decision, to approve, to refuse, or to be asked again. Agents that have a skill keep it.
- **The agent gets what you approved,** byte for byte. Mindhead keeps a copy from the moment
  the task is planned, and doesn't look into the repository again. `mindhead retry` keeps that content;
  with `--skill` the orchestrator takes what the repository has now.
- **The library wins.** An agent has one folder for a name. If the library gives it a skill with
  the same name, the public one is left out, and planning says so.
- **Taking it away** stops new use: removing the repository, taking the project from it, or switching to
  off. Tasks that still wait for one of its skills can't start with it, and the orchestrator is told.

The orchestrator can't add a repository. It can suggest one with `mindhead ask`. No program looks
a skill over for you yet.

## Public repositories

In Settings > Skills, add a public git repository by its GitHub name or an
`https://host/owner/repo` URL. The suggestions are just names. Mindhead ships
none of those skills and fetches nothing until you add a repository.

```sh
mindhead skill repo add anthropics/skills --project shop
mindhead skill repo ls
mindhead skill show anthropics/skills/webapp-testing
mindhead skill add anthropics/skills/webapp-testing --project shop
mindhead skill repo share anthropics/skills --project shop --off
mindhead skill repo update anthropics/skills
mindhead skill repo rm anthropics/skills
```

- **Browse.** Every folder with a `SKILL.md` counts, at any depth. If a name
  occurs twice, use the id shown by `repo ls`, with `@path` after the name.
  A skill that fails the checks above is listed with the reason. Check the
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
