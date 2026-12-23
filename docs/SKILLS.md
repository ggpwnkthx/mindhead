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
mindhead skill share review-changes --off        # keep it, but give it to nobody
mindhead skill share review-changes               # every project again
mindhead skill rm review-changes
```

- **Who gets it.** Share with every project, including future ones, or pick some.
  A project's settings can pick individual skills; a skill for every project can't
  be switched off there. Every harness gets the skills for its project, where it
  looks for them. Changes go to running agents at once, too.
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

The skill that explains `mindhead` inside a workspace to an agent is in
[ORCHESTRATION.md](ORCHESTRATION.md).
