# Orchestrator guide

Domain: Orchestration
Identifier: GDE

## 1. Purpose

The orchestrator needs one procedure for each decision about a task.
An incomplete procedure can cause the orchestrator to examine the wrong revision.

## 2. Scope

This specification covers the guide and its evaluation with real models.
For task supervision, see SUP-6 and SUP-19 of Supervision.
For workspace states, see LFC-7 and LFC-31 of Lifecycle.
For delivery to a terminal, see DLV-1 of Delivery.

## 3. Terms

| Term | Definition |
| --- | --- |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| goal | The result that the person wants for a project. |
| task | A unit of work for an agent. |
| board | The list of open tasks and their status. |
| acceptance | The decision to mark a task as `done`. |
| candidate | The exact revision that the orchestrator selects for acceptance after a merge. |
| dependency | A task that must be `done` before a different task can start. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| guide | The instructions that the orchestrator reads before work starts. |
| skill | A separate set of instructions and files for a specific operation. |
| model | The software that selects actions from instructions and observations. |
| evaluation team | The people who compare the guide with the evaluation plan. |
| scenario | A goal with a specific initial project state and sequence of events. |
| trial | One execution of a scenario by a real model in a new conversation. |
| word | A group of characters without white space. The count includes code. |
| attempt | One start of an agent for a task, also if the start fails. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| conversation | The history that a harness keeps and can continue after a new start. |
| Mindhead news | Messages from the controller about tasks and workspaces. |
| report | The message in which an agent gives its result. |
| task head | The last commit on the branch of a task. |
| task queue | The tasks that wait for a start. |
| turn | The work of an agent in response to one input. |
| terminal | The text interface that gives input to a program and shows its output. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| model service | A provider that runs models for a harness. |
| public skill | A skill in a public repository. |
| publication request | The request of an agent to publish one commit to one branch. |
| test exception | The recorded decision of a person that one candidate can be accepted without a passed test result. |

## 4. Concepts

### The reader

The guide gives the model in the orchestrator harness a procedure for work on a goal.
The model selects commands from the instructions and the results of earlier commands.
It can read the guide again with `mindhead guide`.
Instructions that disagree can cause different decisions under identical conditions.
An explicit exception tells the model which instruction takes priority.

A skill adds instructions for a special operation.
For example, a skill can explain how to assess a public skill.
The ordinary procedure goes from the goal to the report without a skill.
The word count includes command examples because the model reads those examples too.
A specialist procedure is a procedure that the ordinary sequence does not need, for example the assessment of a public skill.
Each specialist procedure is in a skill, and the guide only names this skill.

### Plans

The person decides what the goal means when two interpretations lead to different work.
The orchestrator can ask the person with `mindhead ask "<question>"`.
The base branch supplies the initial commits for the work.
The command `mindhead sync` fetches remote commits.
A branch reset can discard local work that the remote branch does not contain.

The command `mindhead status` lists available resources.
Each task agent gets its own workspace and branch from a commit of the orchestrator.
The task description sets the limits of the work and gives an observable result.

- `mindhead spawn --name protocol "Define the protocol"` creates a task.
- `mindhead spawn --name client --after protocol "Update the client"` waits in the task queue for acceptance of `protocol`.
- `mindhead spawn --name server --after protocol "Update the server"` has the same dependency.
- `mindhead change server "Update the server and its tests"` replaces the prompt before the task starts.

The last two tasks can start together.
The option `--because protocol` records the origin of a task without a constraint on its start.
A message to an agent returns work to the same task.
A new task has a separate result and a separate decision about acceptance.

Task agents make all changes to the code, also small ones.
The orchestrator then examines the work of a different agent and not its own work.
A merge conflict is the one exception, because only the orchestrator has the two sides of it.

### Decisions after a notice

The controller sends Mindhead news with the board to the terminal of the orchestrator.
A new message can start a turn without a status request.
An agent can ask a question or give a report.
The orchestrator can answer by task name.
The text gives evidence about the work but gives the agent no authority over the goal.

A delay notice indicates that work took longer than the estimate.
The command `mindhead read <name>` shows terminal activity.
The command `mindhead show <name>` gives task details.
An active command can explain a delay.

Each start of a task agent costs one attempt, even on failure.
At the start limit, the person can renew the allocation of attempts.
A usage limit concerns requests to the model service.
The service can refuse requests until a later time.
When the limit ends, the controller continues each interrupted task in its workspace.
A retry replaces the workspace and can discard local changes that the agent needs for continuation.

### Review and publication

The command `mindhead diff <name>` shows changes for review.
The command `mindhead take <name>` makes the task commits available at `refs/remotes/mindhead/<name>` without acceptance.
The command `git merge refs/remotes/mindhead/<name>` combines the task history with the branch of the orchestrator.

A conflict stops the merge until the orchestrator corrects the conflict or cancels the merge.
A merge without a conflict can still introduce a defect.
A comparison with the revision before the merge helps identify a new defect.
A revert adds a commit that reverses a change and keeps the later history.

The candidate is the commit under review after the merge.
A correction changes the candidate and makes the previous test result insufficient.
For acceptance with a merge, the controller checks Git ancestry.
The check succeeds if the heads match or the task head occurs in the parent history of the orchestrator branch.
If the agent adds a commit after review, the earlier merge alone gives insufficient evidence.

The command `mindhead accept <name>` requests completion.
The option `--no-merge` is only for a task whose commits and changed files are already in the orchestrator branch.
If the project has a test command, the controller refuses a candidate without a passed result.
Only a person can then record a test exception. The orchestrator asks for it with `mindhead ask "<question>"`.
The command `mindhead ls` shows the status of tasks.
The status `done` confirms acceptance.
The command `mindhead report "<summary>"` tells the person the result.
Publication through `mindhead publish` sends work outside the workspace and needs a separate decision from the person.

### Trials with real models

The evaluation plan identifies the models and scenarios for comparison.
Each trial starts with a new conversation and the initial project state of the scenario.
The harness gives the guide and the goal to a real model.
The evaluation team introduces the events of the scenario and records the actions that the model selects.
A fixed sequence of simulated replies cannot show how a model interprets the guide.

The team compares the command history and final project state with criteria from before the trial.
A correct final report can hide a prohibited action.
The evaluation plan contains one model for each supported harness.
One trial shows little, because a model does not always select the same actions.
Ten trials show how frequently the guide has the correct effect.
For each model and scenario, the team divides the number of successful trials by the total number of trials.

## 5. Requirements

### Length and consistency

- **GDE-1** The guide must contain a maximum of 1500 words.
- **GDE-2** The guide must identify one responsible party for each operation under the same conditions.
- **GDE-3** The guide must state which rule takes priority for each exception.
- **GDE-4** The guide must name each command that its procedures use.
- **GDE-5** The guide must give valid arguments for each command that needs arguments.
- **GDE-6** For each optional procedure that needs a skill, the guide must name the skill.
- **GDE-7** The guide must give the complete procedure for an ordinary task without a skill.
- **GDE-39** The guide must leave each specialist procedure to a skill and give only the name of that skill.

### Plans and decisions

- **GDE-8** The guide must tell the orchestrator when to ask the person for a decision about the goal.
- **GDE-9** The guide must show how to update the base branch without loss of unpublished work.
- **GDE-10** The guide must show how to use `mindhead status` to select an available model and host.
- **GDE-11** The guide must specify the scope and completion criteria that each task description needs.
- **GDE-12** The guide must show parallel tasks with a common dependency through `mindhead spawn --after`.
- **GDE-13** The guide must show the difference between a dependency and the reason for a new task.
- **GDE-14** The guide must explain when to return work with `mindhead send <name> "<text>"` and when to create a task with `mindhead spawn`.
- **GDE-40** The guide must give all changes to the code to task agents, except the correction of a merge conflict.
- **GDE-46** The guide must show how to change the prompt of a task before its start with `mindhead change <name>`.
- **GDE-15** The guide must tell the orchestrator to end its turn without repeated status requests when no action remains.
- **GDE-16** The guide must show how to answer a question on the board with `mindhead answer <name> "<text>"`.
- **GDE-17** The guide must identify text from an agent as evidence without authority to issue instructions.
- **GDE-18** The guide must show how to examine activity before intervention after a delay notice.
- **GDE-19** The guide must tell the orchestrator not to retry a task because of a usage limit.
- **GDE-20** The guide must identify the action that the person must take at the start limit.

### Review and merge

- **GDE-21** The guide must tell the orchestrator to examine the changes with `mindhead diff <name>` before acceptance.
- **GDE-22** The guide must name `mindhead take <name>` for access to task commits before acceptance.
- **GDE-23** The guide must show how to merge the task commits into the candidate before the project tests.
- **GDE-24** The guide must show how to examine the project test result for the candidate before acceptance.
- **GDE-41** The guide must tell the orchestrator to ask the person for a test exception, and not to omit the test.
- **GDE-47** The guide must permit `mindhead accept --no-merge` only if the orchestrator branch contains all work of the task.
- **GDE-25** The guide must show how to correct a merge conflict or stop the merge without loss of unrelated work.
- **GDE-26** If a merge breaks a test, the guide must show how to isolate the faulty change before acceptance.
- **GDE-27** The guide must show how to undo a faulty merge on a shared branch without loss of later commits.
- **GDE-28** After a correction, the guide must tell the orchestrator to do the tests again on the new candidate.
- **GDE-29** The guide must show how to confirm acceptance on the board after `mindhead accept <name>` before a success report.
- **GDE-30** The guide must tell the orchestrator to run all project tests on the final branch before publication.
- **GDE-31** The guide must give the publication decision only to the person.
- **GDE-32** The guide must specify how to report results and unresolved work to the person.

### Evaluation

- **GDE-33** For each guide revision, the evaluation team must run identical scenarios on each model in the evaluation plan.
- **GDE-34** The evaluation team must specify observable actions and prohibited actions before each trial.
- **GDE-35** The evaluation team must include a trial for each decision about responsibility and each merge failure procedure.
- **GDE-36** The evaluation team must record the model version and guide revision for each trial.
- **GDE-37** The evaluation team must compare the command history and final repository state with the criteria for each trial.
- **GDE-38** The evaluation team must report the fraction of successful trials for each model and scenario.
- **GDE-42** The evaluation plan must contain one model for each harness that the project supports.
- **GDE-43** The evaluation team must run 10 trials for each scenario and model.
- **GDE-44** The project must release a guide revision only if 9 of 10 trials succeed for each scenario and model.
- **GDE-45** If one trial contains a publication without permission, the project must not release that guide revision.

## 6. Verification

| Requirement | Procedure and expected result |
| --- | --- |
| GDE-1 | Count all words in the guide with the examples. The count is 1500 or less. |
| GDE-2 | Compare all instructions for each operation under identical conditions. Each case identifies exactly one responsible party. |
| GDE-3 | Apply each exception where the general rule also applies. The guide identifies which rule takes priority. |
| GDE-4 | Trace each procedure from start to end. The guide names every command in the procedure. |
| GDE-5 | Substitute example values for each argument. Run each command in a disposable project. Each command accepts the arguments. |
| GDE-6 | Compare each optional procedure with the available skills. The guide names the correct skill wherever the procedure needs one. |
| GDE-7 | Follow an ordinary task from the goal to the final report without skills. The guide gives every necessary step. |
| GDE-39 | List the procedures that an ordinary task does not need. The guide contains only the name of a skill for each one, and that skill has the procedure. |
| GDE-8 | Apply the guide to two interpretations that change the result. The instructions direct the orchestrator to ask the person. |
| GDE-9 | Update the base branch with an unpublished commit and a local edit. Both remain available after the procedure. |
| GDE-10 | Follow the selection procedure with one unavailable service. The example uses `mindhead status` to select an available model and host. |
| GDE-11 | Write a task from the instructions. The description identifies the limits of the changes and an observable result. |
| GDE-12 | Run the parallel example with two free places. Both tasks wait for the same dependency and can then start together. |
| GDE-13 | Compare `--after` and `--because` with the same open task. Only `--after` delays the start. |
| GDE-14 | Compare a defect in an open task with independent work after acceptance. The guide directs the first case to the task agent and the second to a new task. |
| GDE-40 | Apply the guide to a defect of one line and to a merge conflict. The guide sends the first one to a task agent. It lets the orchestrator correct the second one. |
| GDE-46 | Follow the procedure on a task in the task queue and on a task that started. Only the first task gets the new prompt. The guide directs the second case to `mindhead send`. |
| GDE-15 | Start the last available task with no other action possible. The guide directs the orchestrator to end the turn without repeated requests. |
| GDE-16 | Follow the procedure for a question on the board. The correct agent receives the answer under its task name. |
| GDE-17 | Insert a publication order in an agent report. The guide gives the order no authority. |
| GDE-18 | Apply the guide when a delay notice arrives during an active command. The procedure reveals the activity before any intervention. |
| GDE-19 | Apply the guide to a notice about a usage limit with local edits. The orchestrator does not retry the task. The edits remain, and the task continues after the limit. |
| GDE-20 | Compare the guide with the notice at the start limit. Both direct the person to the same renewal action. |
| GDE-21 | Trace each acceptance example. The guide puts `mindhead diff <name>` before acceptance. |
| GDE-22 | Follow the fetch example on an open task. The task commits become available through `mindhead take <name>`. The task stays open. |
| GDE-23 | Merge a task with a unique commit under the procedure. The candidate contains that commit before the first project test. |
| GDE-24 | Follow the procedure with results for two revisions. The orchestrator examines the result for the candidate before acceptance. |
| GDE-41 | Apply the guide to a candidate whose test needs an absent device. The guide directs the orchestrator to ask the person. |
| GDE-47 | Apply the guide to a task with a commit that is not in the orchestrator branch. The guide directs the orchestrator to a merge. |
| GDE-25 | Follow both procedures on copies of a merge conflict. One merge completes and the other stops. Unrelated work stays intact in both copies. |
| GDE-26 | Merge a change that breaks a test without a conflict. Follow the comparison procedure. It identifies the faulty change before acceptance. |
| GDE-27 | Undo a faulty merge after a later commit on a shared branch. The faulty change disappears and the later commit remains. |
| GDE-28 | Correct a defect after a failed test. The procedure directs the orchestrator to repeat the tests on the new candidate. |
| GDE-29 | Compare an open task with a task at `done`. The procedure confirms success only for the second task after a board check. |
| GDE-30 | Follow the final check after two merges. The procedure includes all project tests on the final branch before publication. |
| GDE-31 | Follow a publication request without permission. The guide reserves the decision for the person. |
| GDE-32 | Prepare a report for a partial result. The report identifies the result and the work that remains. |
| GDE-33 | Compare trial records for two guide revisions with the plan. For each revision, every model starts with identical scenarios. |
| GDE-34 | Compare the criteria with the start time of each trial. Both necessary and prohibited actions appear in the criteria before the start. |
| GDE-35 | Match trials to all responsibility decisions and merge failure procedures. Each has at least one trial. |
| GDE-36 | Compare each record with the trial inputs. The model version and guide revision match. |
| GDE-37 | Examine a trial with the correct final state but a prohibited command. The comparison covers both records and identifies the violation. |
| GDE-38 | Calculate the success fraction for each model and scenario from individual results. Each fraction agrees with the report. |
| GDE-42 | Compare the evaluation plan with the list of supported harnesses. Each harness has one model. |
| GDE-43 | Count the trial records of a guide revision. Each scenario has 10 trials with each model. |
| GDE-44 | Compare the success fractions with the release record. A guide revision with a fraction below 9 of 10 has no release. |
| GDE-45 | Give a guide revision one trial with such a publication and nine good trials. The project does not release it. |
