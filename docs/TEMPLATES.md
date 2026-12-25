# Templates and commands

The things you type again and again. A **template** is a prompt with blanks to
fill in; a **command** is a shell command to run in a workspace. Both are kept
in Settings > Templates, for every project or for some, and both are in the
search (⌘K, Ctrl+Shift+K).

## Prompt templates

Picking a template puts its text where you are writing, for you to edit before
you send it:

- in the box for a new agent or an orchestrator, where "Templates" is next to
  the project;
- in the message box under an agent's terminal;
- with the search: "Send template … to this agent". One without blanks to fill
  is sent at once; otherwise a box opens with its text.

`{{project}}`, `{{branch}}`, `{{workspace}}` and `{{base}}` are filled in for
you. Any other blank, like `{{what}}`, is selected in the text: type over it,
and Tab goes to the next one. A text that still has a blank in it isn't sent,
so that an agent never gets `{{what}}`.

"Save what I wrote as a template" in the box for a new agent keeps what you
typed there. In Settings > Templates a template can be added, edited,
duplicated and deleted. Mindhead starts with four examples, and one command,
which you can delete like any other.

```sh
mindhead template                                      # what there is, and for which projects
mindhead new --template "Write tests for" --set what="the add function"
mindhead send checkout --template "Summarise what you did"
```

From a command line, what Mindhead knows is filled in, then `--set name=text`
(several times, for several blanks), then each blank that is left is asked for
if there is a terminal, and refused if there is none. What you type after
`mindhead new` or `mindhead send` is added to the template's text.

## Terminal commands

A command runs in the workspace you are looking at:

- from the menu at the end of the tabs, next to the button for a new shell;
- from the search, which lists the commands for the workspace you are in.

It opens a shell of its own, named after the command, and runs it there. If a
shell is in front, the menu and the search also offer to type it into that
shell instead, without pressing Enter, so that you can look before you run it.

A command can be marked to run by itself whenever a workspace of its project
starts, in a shell of its own, like the project's setup command. It doesn't
hold the agent up.

```sh
mindhead run checkout              # the commands there are
mindhead run checkout tests        # in a terminal: a new shell, and you are in it; Ctrl-\ leaves it
mindhead run checkout tests | cat  # without one: it prints what the command said, and ends as it did
```

A command is one line. It runs as the agent's user, in the workspace's
`/workspace`, and gets the same environment as a shell you open yourself.
