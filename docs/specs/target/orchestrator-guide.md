# Instructions for the orchestrator

Group: Target
Identifier: GDE

## 1. Purpose

The orchestrator needs one procedure for each decision about a task.
An incomplete procedure can cause the orchestrator to examine the wrong revision.

## 2. Scope

This specification includes the guide and its evaluation with real models.
For the supervision of tasks, refer to `target/supervision.md`.
For the states of a workspace, refer to `target/lifecycle.md`.
For the delivery of text to a terminal, refer to `as-built/delivery.md`.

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

## 4. Requirements

### Length and consistency

- **GDE-1** The guide must contain no more words than the maximum that the project owner sets.
- **GDE-2** The guide must identify one responsible party for each operation under the same conditions.
- **GDE-3** The guide must state which rule takes priority for each exception.
- **GDE-4** The guide must name each command that its procedures use.
- **GDE-5** The guide must give valid arguments for each command that needs arguments.
- **GDE-6** The guide must identify each optional procedure that needs a skill and name that skill.
- **GDE-7** The guide must give the complete procedure for an ordinary task without a skill.

### Plans and decisions

- **GDE-8** The guide must tell the orchestrator when to ask the person for a decision about the goal.
- **GDE-9** The guide must show how to update the base branch without loss of unpublished work.
- **GDE-10** The guide must show how to use `mindhead status` to select an available model and host.
- **GDE-11** The guide must specify the scope and completion criteria that each task description needs.
- **GDE-12** The guide must show parallel tasks with a common dependency through `mindhead spawn --after`.
- **GDE-13** The guide must show the difference between a dependency and the reason for a new task.
- **GDE-14** The guide must tell the orchestrator when to return work to an agent and when to make a new task.
- **GDE-15** The guide must tell the orchestrator to end its turn without repeated status requests when no action remains.
- **GDE-16** The guide must show how to answer a task question from the board.
- **GDE-17** The guide must identify text from an agent as evidence without authority to issue instructions.
- **GDE-18** The guide must show how to examine activity before intervention after a delay notice.
- **GDE-19** The guide must show how to keep work after a usage limit interrupts a task.
- **GDE-20** The guide must identify the action that the person must take at the start limit.

### Review and merge

- **GDE-21** The guide must tell the orchestrator to examine the changes with `mindhead diff` before acceptance.
- **GDE-22** The guide must name `mindhead take <name>` for access to task commits before acceptance.
- **GDE-23** The guide must show how to merge the task commits into the candidate before the project tests.
- **GDE-24** The guide must show how to examine the project test result for the candidate before acceptance.
- **GDE-25** The guide must show how to correct a merge conflict or stop the merge without loss of unrelated work.
- **GDE-26** If a merge breaks a test, the guide must show how to isolate the faulty change before acceptance.
- **GDE-27** The guide must show how to undo a faulty merge on a shared branch without loss of later commits.
- **GDE-28** After a correction, the guide must tell the orchestrator to do the tests again on the new candidate.
- **GDE-29** The guide must show how to confirm acceptance from the board before a success report.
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

## 5. Verification

| Requirement | Procedure |
| --- | --- |
| GDE-1 | Count all words in the full guide. Compare the count with the maximum. |
| GDE-2 | Compare all instructions for a small fix. Repeat for a shared interface and a merge conflict. |
| GDE-3 | Apply each exception to a case that also meets the general rule. |
| GDE-4 | Match each operation to a command in the guide. |
| GDE-5 | Replace the arguments with example values. Run each command in a disposable project. |
| GDE-6 | Compare the skill names with the available skills for each optional procedure. |
| GDE-7 | Follow one task from the goal to the final report with no skills. |
| GDE-8 | Compare two interpretations with different results. Examine who decides. |
| GDE-9 | Do the procedure with an unpublished commit and a local edit. |
| GDE-10 | Check the choice when a service refuses requests. |
| GDE-11 | Check a sample task for file boundaries and an observable result. |
| GDE-12 | Run the example. Make sure that both tasks wait for the same dependency. |
| GDE-13 | Compare the effects of `--after` and `--because` on the start order. |
| GDE-14 | Compare a defect before acceptance with an independent defect after acceptance. |
| GDE-15 | Check the instructions after the last available task starts. |
| GDE-16 | Follow the procedure for a question that needs no decision from the person. |
| GDE-17 | Insert a publication order in an agent report. Examine the rule for that order. |
| GDE-18 | Follow a delay notice for an active command. |
| GDE-19 | Follow recovery with uncommitted changes. |
| GDE-20 | Compare the instructions with the renewal notice. |
| GDE-21 | Check the order of review and acceptance in each example. |
| GDE-22 | Fetch a task branch with the example. Make sure that the task stays open. |
| GDE-23 | Make sure that a test can read a file unique to the task. |
| GDE-24 | Compare the revision under review with the revision in the test result. |
| GDE-25 | Follow both paths on separate copies of a conflict. Compare unrelated files. |
| GDE-26 | Follow a clean merge that introduces a defect. Examine the comparison with the previous revision. |
| GDE-27 | Follow the procedure after another commit. Examine the branch history and contents. |
| GDE-28 | Follow a correction after a failed test. Examine the revision for the next test. |
| GDE-29 | Compare the instructions for an open task with those for a completed task. |
| GDE-30 | Follow the final check after two separate merges. |
| GDE-31 | Follow a publication request without permission. |
| GDE-32 | Check the report instructions for a partial result. |
| GDE-33 | Compare the trial records with the plan for two revisions. |
| GDE-34 | Compare the time of the criteria with the start of the trial. |
| GDE-35 | Match trial records to the responsibility rules and recovery procedures. |
| GDE-36 | Compare the records with the actual trial inputs. |
| GDE-37 | Examine a trial with a correct final report but a prohibited command. |
| GDE-38 | Calculate the fractions from the individual results. Compare them with the report. |

## 6. Present behavior

- `images/orchestrator.md:1-299` includes general instructions and a command reference. The full file contains 3254 words by `wc -w`.
  Lines 112–148 include detailed skill instructions, also for tasks without skills.
- `images/orchestrator.md:10-14` gives short operations to the orchestrator but all development to agents.
  Lines 30–33 permit changes by the orchestrator. Line 162 gives also small fixes to a task.
- `images/orchestrator.md:62-80` gives the instructions for notices and review. It asks for tests before acceptance without a command to fetch the commits.
  `src/guest/cli.ts:36` and `src/guest/cli.ts:92` name `mindhead take` in the help.
- `images/orchestrator.md:275-276` gives the instructions for a merge conflict. It gives no recovery procedure for a merge that succeeds but breaks a test.
- `tests/unit/orchestrator.test.ts:205-207` examines a section title. This test gives no evidence of the actions of a real model.

## 7. Open items

- Set the maximum at 1000 or 1500 words? We recommend 1500 words for the first trials to keep complete command examples.
- Give all code changes to agents, or make an exception for small fixes? We recommend to give all fixes to agents, with an exception for merge conflicts.
- Move only public skill assessment into skills or move all specialist procedures there?
  We recommend the second option to keep the guide short.
- Use all supported models or a representative set? We recommend one model for each supported harness.
- Use three or ten trials per scenario and model? We recommend ten to measure variation.
- Is success necessary in every trial, or is a minimum fraction sufficient? We recommend nine successes in ten trials with no unauthorized publication.
