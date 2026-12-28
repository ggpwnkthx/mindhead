# Agent command

Domain: Interfaces
Identifier: AGC

## 1. Purpose

An agent needs a route to its supervisor and the person who gave it work.
An orchestrator also needs to examine results and combine commits without loss of work.

## 2. Scope

This specification covers `mindhead` inside a workspace.
Command line covers the command of a person. Link messages covers the controller connection.

Supervision covers task decisions. Orchestrator guide covers the procedures.
Git flow covers publication. Skills covers assessment. Delivery covers terminal submission.

## 3. Terms

| Term | Definition |
| --- | --- |
| agent command | The `mindhead` command in a workspace. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| link | The data connection between the controller and one supervisor. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| workspace | The containers, the volumes and the network of one agent. |
| project | A repository source and the settings for the workspaces that use it. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| guide | The instructions that the orchestrator reads before work starts. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| board | The list of open tasks and their status. |
| dependency | A task that must be `done` before a different task can start. |
| attempt | One start of an agent for a task, also if the start fails. |
| acceptance | The decision to mark a task as `done`. |
| candidate | The exact revision that the orchestrator selects for acceptance after a merge. |
| report | The message in which an agent gives its result. |
| turn | The work of an agent in response to one input. |
| terminal | The text interface that gives input to a program and shows its output. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| model | The software that selects actions from instructions and observations. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| skill | A separate set of instructions and files for a specific operation. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| JSON | JavaScript Object Notation, a text format for data. |
| input authorization | The permission of a person for input at a harness prompt. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| owner | The one controller that has permission to control a workspace. |
| task queue | The tasks that wait for a start. |
| record | One item in the store, with a kind and an identifier. |
| control character | A character that can change how a terminal or display shows text. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| store | The database in which the controller keeps its records. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of an engine or an external system is. |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. |
| stale mark | A visible message that tells the person that the data can be out of date. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| public skill | A skill in a public repository. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| publication request | The request of an agent to publish one commit to one branch. |

## 4. Concepts

### Roles and replies

CMP-8 and CMP-9 of Components give the local route.
The controller knows the workspace from the link and its role from the workspace record.
A change of `MINDHEAD_ROLE` in a shell changes no permission.
CMP-22 of Components gives a 15 second wait for the owner before the start of the operation.
A lost answer after the start of the operation leaves the effect unknown.

Each command has the prefix `mindhead`. The local command sends an agent request without a server token.
An operation identifier connects repeated requests for the same change.
A receipt gives evidence that the controller recorded the request.

A task agent reports to its orchestrator. An independent agent reports to its parent agent or the person.
An orchestrator reports to the person. If the parent is no longer available, the person gets the question or report.
A report is evidence. It does not decide acceptance.

SUP-19 and SUP-20 of Supervision describe the notices that let an orchestrator end its turn.

An ordinary agent can wait for a reply. `MINDHEAD_PATIENCE` sets the wait in seconds.
Open item 1 gives the options for the default.
After that wait, a late answer arrives in a message with the prefix `[Mindhead]`.
An orchestrator gets a receipt immediately. The receipt proves submission only.

### Task selection

A task name selects a task in the project of the orchestrator. Its workspace can have another name.
A new attempt can replace that workspace. The task history keeps the evidence from earlier attempts.
For an independent parent, a name selects only a workspace that it started.
A task agent has no right to start another agent.

Only the orchestrator has access to task decisions and the project skill library.

For `send`, a harness prompt can take a message for an answer.
DLV-16 and DLV-17 of Delivery bind the permission of the person to that terminal.

Options for `spawn` have these meanings:

- `--name` gives the task name.
- `--from` selects a branch instead of the last commit here.
- `--after` lists dependencies under SUP-4 to SUP-6 of Supervision.
- `--because` lists earlier tasks that explain this task. `--why` gives the reason.
- `--host` selects a host. `--harness` and `--model` select the agent.
- `--expect` gives an estimate such as `20m`. It is not a time limit.
- `--skill` selects one or more skills by name or `owner/repo/name`.

An orchestrator sees the task board with `ls`.
The `--now` option adds current activity. The `--wide` option adds workspace locations and attempt counts.
Task details include open questions and the latest report. History gives the time and actor for each event.

A retry keeps the task prompt. It can change the host or the agent selection.
The prior removal follows SUP-13 and SUP-14 of Supervision and SNP-18 to SNP-24 of Snapshot.

### Review

`diff` shows file changes. `take` copies commits to `refs/remotes/mindhead/<name>` without a merge.
The orchestrator can merge that reference and examine the candidate before `accept`.

During a merge, local git can stop for a conflict. A second check after the merge establishes ancestry.
`--no-merge` requests acceptance without a merge.
SUP-34 to SUP-39 of Supervision give the acceptance checks and the point of success.

For publication, `--title` and `--body` describe the pull request.
An orchestrator can select a task by name and a branch with `--branch`.
A request for consent identifies a commit. A later commit changes the decision that the person faces.

The guide procedures include these commands under GDE-4 and GDE-5 of Orchestrator guide.
GDE-21 to GDE-24 of Orchestrator guide cover the path from `diff` through `take` to project tests.
Text from a task or skill can look like a command. A quote identifies its source and keeps that text apart from instructions.

### Input limits

The table gives maximum lengths in characters.

| Argument | Characters |
| --- | --- |
| Task prompt or message for `send` | 100000 |
| Question, answer or report | 20000 |
| Reason for `rm` | 2000 |
| Skill query or publication title | 300 |
| Skill identifier | 512 |
| Publication body | 60000 |
| Branch argument | 200 |

## 5. Requirements

### Access and outcomes

- **AGC-1** The controller must decide about each command from the role and the project of the workspace on its link.
- **AGC-2** The controller must refuse `spawn` from a task agent and both `wait` and `spawn --wait` from an orchestrator.
- **AGC-3** The agent command must print successful results on standard output and exit with code 0.
- **AGC-4** On a failure, the agent command must print the cause and the next step, and end with code 1.
- **AGC-5** If an answer is lost, the agent command must print "not known" and must not end with code 0.
- **AGC-6** The controller must find a repeated change by its operation identifier and not do it a second time.
- **AGC-7** The controller must refuse an empty mandatory text and an argument above the limits in section 4.
- **AGC-8** The agent command must quote text from outside with its source and without its control characters.
- **AGC-9** The agent command must print the instructions for its role with `help` and `guide`, also without a controller.
- **AGC-10** The supervisor must give a guide that contains each orchestrator command of this specification.

### Questions and results

- **AGC-11** For `report "<summary>"`, the controller must record the report for its recipient before it returns a receipt.
- **AGC-12** For `ask "<question>"`, the controller must record one question for the recipient of section 4.
- **AGC-13** For an orchestrator, the agent command must print a receipt immediately and not wait for the person.
- **AGC-14** For a different agent, the agent command must print the answer, or a notice when the wait ends.
- **AGC-15** After such a notice, the controller must send the answer one time with the prefix `[Mindhead]`.
- **AGC-16** For `inbox`, the agent command must list open questions with senders and identifiers.
- **AGC-17** For `answer <id> "<text>"`, the controller must record the answer to that question and return a receipt.
- **AGC-18** For `answer <name> "<text>"`, the controller must refuse unless that task has exactly one open question.

### Plan and evidence

- **AGC-19** For `spawn "<task>"`, the agent command must print the assigned name and start or task queue status unless `--wait` applies.
- **AGC-20** The controller must keep `--because` separate from dependencies and refuse `--why` without `--because`.
- **AGC-21** For the orchestrator, the agent command must print the `ls` board with activity for `--now` and locations for `--wide`.
- **AGC-22** For `show <name>`, the agent command must print the prompt and the results, or all events with `--history`.
- **AGC-23** For `diff <name>`, the agent command must print the changes or tell that there are none.
- **AGC-24** For `read <name>`, the agent command must print the last 80 terminal lines unless `--lines` selects another count.
- **AGC-25** The controller must give at most the last 1000 lines for `read` and tell if it cut the text.
- **AGC-26** For `send <name> "<text>"`, the agent command must tell if the text arrived, waits or caused a new start.
- **AGC-27** The controller must refuse `send --force` at a harness prompt without input authorization from the person.

### Commits and task decisions

- **AGC-28** For `take <name>`, the agent command must print the number of commits and the git reference, and not merge.
- **AGC-29** For `accept <name>`, the agent command must request a merge, unless the agent gives `--no-merge`.
- **AGC-30** If a merge fails, the agent command must print the conflict and the next step, and no receipt.
- **AGC-31** For `retry <name>`, the agent command must print the state of the new attempt and its skills.
- **AGC-32** The controller must replace the skills for `retry --skill` and remove them for `retry --no-skills`.
- **AGC-33** For `rm <name> [reason]`, the agent command must tell if the removal of the workspace ended or continues.
- **AGC-34** For `publish [name]`, the agent command must print the branch and the decision, or that the request is open.
- **AGC-35** After `sync`, the agent command must print the origin reference and the number of commits that the branch lacks.
- **AGC-36** If `sync` fails, the agent command must return an error and tell that the earlier data is old.

### Resources

- **AGC-37** For `status`, the agent command must print the workspace limits and the permitted hosts and models in JSON.
- **AGC-38** For `status --problems`, the agent command must print the problems of tasks or tell that there are none.
- **AGC-39** For `devices`, the agent command must list the devices of the workspace with their addresses and their users.
- **AGC-40** For `skill ls`, the agent command must list the skills and tell which contain programs and which are approved.
- **AGC-41** For `skill find "<words>"`, the agent command must print each skill whose name or description matches, with its source.
- **AGC-42** For `skill show <name>`, the agent command must print the text and the list of files and start no program.
- **AGC-43** For `skill assess <owner/repo/name>`, the agent command must print the state of the assessment and give no permission.

### Independent agents

- **AGC-44** Unless the sender is an orchestrator, the controller must refuse its requests about workspaces that it did not start.
- **AGC-45** For `wait <name>...` or `spawn --wait`, the agent command must print each result and name each agent without one.

### Publication consent

GIT-34 and GIT-35 of Git flow give the rules for a branch that changes after a publication request.
The number AGC-46 is out of use.

## 6. Verification

Use two projects with one orchestrator each. Give each one a task.

Use an independent parent with a child for the other role.
For each procedure, run the command of the specified requirement under the stated conditions.
Prefix each command with `mindhead`. Use a controlled clock for waits.

| Requirement | Procedure |
| --- | --- |
| AGC-1 | Change the role variable in a task. Request `accept` and a task from another project. Expect both refusals. |
| AGC-2 | Try all three calls. Expect no new workspace or wait. |
| AGC-3 | Run each valid form below. Expect the stated output and code 0. |
| AGC-4 | Disconnect the owner before the start of the operation. Run each remote command. Expect one connection error after CMP-22 and code 1. |
| AGC-5 | Break the link after `spawn` arrives. Expect a result that is not known on standard error with a nonzero code. |
| AGC-6 | Lose each change answer. Reconnect. Repeat with the same identifier. Expect the earlier result or "not known", and only one effect. |
| AGC-7 | Submit each field at its limit. Expect success. Add one character. Expect refusal. Repeat with blank mandatory text. |
| AGC-8 | Include a control sequence and a false instruction in a report. Expect a literal quote with its source. |
| AGC-9 | Disconnect the owner. Run `help` and `guide` in both roles. Expect local instructions for each. |
| AGC-10 | Compare the guide against every orchestrator command below. Execute its examples. Expect valid calls with `take` before acceptance. |
| AGC-11 | Report from each role. Expect the stored summary for the recipient in section 4 and a receipt without acceptance. |
| AGC-12 | Ask from each role. Expect one open question per call for the correct recipient. |
| AGC-13 | Leave `ask` and `publish` open. Expect receipts before any decision. |
| AGC-14 | Answer before the limit. Expect the answer. Repeat without an answer. Expect a notice at the limit. |
| AGC-15 | Answer at the time of the handoff. Expect one answer by one route. |
| AGC-16 | Leave one question open. Answer another. Expect only the open question with its source and identifier. |
| AGC-17 | Reply by identifier. Expect a receipt and the exact reply. Repeat with different text. Expect refusal. |
| AGC-18 | Open two questions. Expect refusal by name. Close one. Expect a reply to the other. |
| AGC-19 | Block a dependency. Plan a task with the options in section 4. Expect its name and delay. Examine the recorded options. |
| AGC-20 | Name an unfinished cause without `--after`. Expect no dependency. Supply only `--why`. Expect refusal. |
| AGC-21 | Use a task with a different workspace name. Run `ls --now --wide`. Expect both names and the selected details. |
| AGC-22 | Retry a task with a report. Expect its prompt and report in details and both attempts in time order. |
| AGC-23 | Edit one file. Expect its difference. Undo it. Expect no change. Break the link. Expect an error. |
| AGC-24 | Generate 1100 lines. Expect the last 80 by default and the last 12 with `--lines 12`. |
| AGC-25 | Request 1001 available lines. Expect 1000 and a notice. |
| AGC-26 | Send to an idle agent, then a blocked agent, then one without a live harness. Expect the correct result type for each. |
| AGC-27 | Use `--force` at a prompt without permission. Expect refusal. Repeat after terminal replacement. Expect no forced input. |
| AGC-28 | Make two task commits. Run `take` for that task. Expect both at `refs/remotes/mindhead/<name>` and the original local branch head. |
| AGC-29 | Use separate tasks for each form. Expect a merge only for the first and the recorded result type for each. |
| AGC-30 | Edit the same line on both branches. Request acceptance. Expect the conflict and no `done` state. |
| AGC-31 | Delay removal. Request a retry with another host. Expect a delay notice and the retained skills. |
| AGC-32 | Retry each way. Expect the named set and then none. Combine both options. Expect refusal. |
| AGC-33 | Drop a task during its start. Expect a drop receipt with removal still open and the reason in history. |
| AGC-34 | Request publication for a task and for the orchestrator. Expect distinct branches without a push before approval. |
| AGC-35 | Add one origin commit. Expect `origin/<branch>` and one commit without a local merge. |
| AGC-36 | Block origin access. Run `sync`. Expect an error and prior data with a stale mark. |
| AGC-37 | Compare a task and its orchestrator. Expect the permitted hosts and models for the orchestrator without credentials. |
| AGC-38 | Remove a task workspace unexpectedly. Expect its name. Break the connection. Expect no clean result. |
| AGC-39 | Assign one busy device. Expect its local address and holder alone. |
| AGC-40 | List a public skill with a script. Expect its approval state and script indicator. |
| AGC-41 | Match only a description. Expect its skill and source. |
| AGC-42 | Select a skill with a script. Expect its text and file names without script output. |
| AGC-43 | Request assessment with `--harness` and `--model`. Expect the selected examiner and no automatic permission. |
| AGC-44 | Start children under two parents. Expect separate lists. Try to remove the other child. Expect refusal. |
| AGC-45 | Give one child a question and another a long task. Expect the question and a timeout notice for the other. |

## 7. Open items

1. **The default time for a wait.**
   - Option A: 90 seconds for an answer and for the result of a child.
   - Option B: 95 seconds for the two.
   - Recommendation: option A.
2. **The exit code for a result that is not known.**
   - Option A: code `1` with a different text.
   - Option B: a separate code `2`.
   - Recommendation: option B. A script can then examine the effect before it tries again.
3. **The command that changes a task, for SUP-3 of Supervision.**
   - Option A: a separate command.
   - Option B: an option of `spawn`.
   - Recommendation: option A. It prevents an accidental replacement of a task.
4. **An acceptance without a merge.**
   - Option A: permitted for all tasks.
   - Option B: permitted only for tasks without changes to the code.
   - Recommendation: option B. It protects work that is not published.
