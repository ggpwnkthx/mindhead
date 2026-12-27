# Templates and commands

The things you type again and again. A **template** is a prompt with blanks to
fill in; a **command** is a shell command to run in a workspace. Both are kept
in Settings > Templates, for every project or for some, and both are in the
search (⌘K, Ctrl+Shift+K).

## Prompt templates

Picking a template adds its text to what you are writing, for you to edit before
you send it. What is in the box already stays: the template goes below it, with
an empty line between, and its first blank is selected. "Undo" in the notice puts
the box back to how it was. You can pick one:

- in the box for a new agent or an orchestrator, where "Templates" is next to
  the project;
- in the message box under an agent's chat or terminal;
- with the search: "Send template … to this agent". One without blanks to fill
  goes out as it is; otherwise a box opens with its text. While the agent is at
  work the entry says "Queue template … for this agent", and so does the box's
  button: it is lined up behind what waits already, and goes in after the
  agent's turn, like a message from the message box. To interrupt the agent, press
  "Send now" at the message in the queue.

`{{project}}`, `{{branch}}`, `{{workspace}}` and `{{base}}` are filled in for
you, for an agent that exists as soon as you pick the template. A new agent gets
its name and its branch from its task. So `{{branch}}` and `{{workspace}}` stay in
the text while you write it, the box says that they are filled in when it starts,
and the agent gets its task with the real ones in it. Any other blank, like `{{what}}`, is selected in the text: type over it,
and Tab goes to the next one. A text that still has a blank in it isn't sent,
so that an agent never gets `{{what}}`: the box selects the first one and says
"Fill in {{what}} first".

"Save what I wrote as a template", in the menu of templates of the box for a new
agent and of the message box under an agent, keeps what you typed there. In
Settings > Templates a template can be added, edited, duplicated and deleted. One
that you haven't finished is still there when you come back to that page, until
you save it, cancel it or reload the window. Mindhead starts with four examples, and one command,
which you can delete like any other.

```sh
mindhead template                                      # what there is, and for which projects
mindhead new --template "Write tests for" --set what="the add function"
mindhead send checkout --template "Summarise what you did"
```

From a command line, what Mindhead knows is filled in, for `mindhead new` its
branch and its name when it starts, then `--set name=text`
(several times, for several blanks), then each blank that is left is asked for
if there is a terminal, and refused if there is none. What you type after
`mindhead new` or `mindhead send` is added to the template's text. Only the template's own
blanks are filled in: `{{branch}}` in what you give with `--set` or type after it stays as you
wrote it.

`mindhead send --template` types it in at once, whatever the agent is doing, as
`mindhead send` does without a template. That interrupts an agent at work. While the
agent waits at a prompt in its terminal it is refused, unless you add `--force`: the
text could be taken as the answer. To line
something up from a command line, use `mindhead queue add`, which takes a text and
no template.

## Terminal commands

A command runs in the workspace you are looking at:

- from "Saved commands" in the agent's Shell tab;
- from the search, which lists the commands for the workspace you are in.

"Run tests" opens a shell of its own, named after the command, and runs it there.
If a shell is in front, the menu and the search also have "Type tests", which
types the command into that shell without pressing Enter, so that you can look
before you run it. For a project without commands the menu says so, and "Add one"
goes to Settings > Templates.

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
