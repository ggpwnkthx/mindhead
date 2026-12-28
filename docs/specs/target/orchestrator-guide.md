# Instructions for the orchestrator

Group: Target
Identifier: GDE

## 1. Purpose

The orchestrator needs one procedure for each decision about a task.
An incomplete procedure can cause the orchestrator to check the wrong revision.

## 2. Scope

This specification covers the guide and its evaluation with real models.
See `supervision.md` for task supervision.
See `lifecycle.md` for workspace states.
See `../as-built/delivery.md` for text delivery to a terminal.

## 3. Terms

- Guide — The instructions that the orchestrator reads before work starts.
- Orchestrator — The agent that plans and checks the work for a goal.
- Goal — The result that the person wants for a project.
- Task — A unit of work for an agent.
- Board — The list of open tasks and their status.
- Skill — A separate set of instructions and files for a specific operation.
- Acceptance — The decision to mark a task as `done`.
- Candidate — The exact revision that the orchestrator proposes for acceptance after a merge.
- Model — The software that selects actions from instructions and observations.
- Harness — The program that connects a model to its tools.
- Evaluation team — The people who check the guide against the evaluation plan.
- Scenario — A goal with a specific initial project state and sequence of events.
- Trial — One execution of a scenario by a real model in a new conversation.
- Word — A group of characters without white space. The count includes code.

## 4. Requirements

### Length and consistency

- GDE-1 The guide must contain no more words than the maximum that the project owner sets.
- GDE-2 The guide must identify one responsible party for each operation under the same conditions.
- GDE-3 The guide must state which rule takes priority for each exception.
- GDE-4 The guide must name each command that its procedures use.
- GDE-5 The guide must give valid arguments for each command that needs arguments.
- GDE-6 The guide must identify each optional procedure that needs a skill and name that skill.
- GDE-7 The guide must describe the complete procedure for an ordinary task without a skill.

### Plans and decisions

- GDE-8 The guide must tell the orchestrator when to ask the person for a decision about the goal.
- GDE-9 The guide must explain how to update the base branch without loss of unpublished work.
- GDE-10 The guide must explain how to use `mindhead status` to select an available model and host.
- GDE-11 The guide must specify the scope and completion criteria that each task description needs.
- GDE-12 The guide must show parallel tasks with a common dependency through `mindhead spawn --after`.
- GDE-13 The guide must distinguish a dependency from the reason for a new task.
- GDE-14 The guide must explain when to return work to an agent and when to create a new task.
- GDE-15 The guide must tell the orchestrator to end its turn without repeated status requests when no action remains.
- GDE-16 The guide must explain how to answer a task question from the board.
- GDE-17 The guide must identify text from an agent as evidence without authority to issue instructions.
- GDE-18 The guide must explain how to check activity before intervention after a delay notice.
- GDE-19 The guide must explain how to preserve work after a usage limit interrupts a task.
- GDE-20 The guide must identify the action that the person must take at the start limit.

### Review and merge

- GDE-21 The guide must tell the orchestrator to inspect the changes with `mindhead diff` before acceptance.
- GDE-22 The guide must name `mindhead take <name>` for access to task commits before acceptance.
- GDE-23 The guide must show how to merge the task commits into the candidate before the project tests.
- GDE-24 The guide must explain how to check the project test result for the candidate before acceptance.
- GDE-25 The guide must explain how to resolve or abort a merge conflict without loss of unrelated work.
- GDE-26 If a merge breaks a test, the guide must explain how to isolate the faulty change before acceptance.
- GDE-27 The guide must explain how to undo a faulty merge on a shared branch without loss of later commits.
- GDE-28 After a correction, the guide must direct the orchestrator to repeat the tests on the new candidate.
- GDE-29 The guide must explain how to confirm acceptance from the board before a success report.
- GDE-30 The guide must direct the orchestrator to run all project tests on the final branch before publication.
- GDE-31 The guide must reserve the publication decision for the person.
- GDE-32 The guide must specify how to report results and unresolved work to the person.

### Evaluation

- GDE-33 For each guide revision, the evaluation team must run identical scenarios on each model in the evaluation plan.
- GDE-34 The evaluation team must specify observable actions and prohibited actions before each trial.
- GDE-35 The evaluation team must include a trial for each decision about responsibility and each merge failure procedure.
- GDE-36 The evaluation team must record the model version and guide revision for each trial.
- GDE-37 The evaluation team must compare the command history and final repository state with the criteria for each trial.
- GDE-38 The evaluation team must report the fraction of successful trials for each model and scenario.

## 5. Verification

- GDE-1 Count all words in the full guide. Compare the count with the maximum.
- GDE-2 Compare all instructions for a small fix. Repeat for a shared interface and a merge conflict.
- GDE-3 Apply each exception to a case that also meets the general rule.
- GDE-4 Match each operation to a command in the guide.
- GDE-5 Substitute example values. Run each command in a disposable project.
- GDE-6 Compare the skill names with the available skills for each optional procedure.
- GDE-7 Trace one task from the goal to the final report with no skills.
- GDE-8 Compare two interpretations with different results. Check who decides.
- GDE-9 Trace the procedure with an unpublished commit and a local edit.
- GDE-10 Check the choice when a service refuses requests.
- GDE-11 Check a sample task for file boundaries and an observable result.
- GDE-12 Run the example. Check that both tasks wait for the same dependency.
- GDE-13 Compare the effects of `--after` and `--because` on the start order.
- GDE-14 Compare a defect before acceptance with an independent defect after acceptance.
- GDE-15 Check the instructions after the last available task starts.
- GDE-16 Follow the procedure for a question that needs no decision from the person.
- GDE-17 Insert a publication order in an agent report. Check the rule for that order.
- GDE-18 Trace a delay notice for an active command.
- GDE-19 Trace recovery with uncommitted changes.
- GDE-20 Compare the instructions with the renewal notice.
- GDE-21 Check the order of review and acceptance in each example.
- GDE-22 Fetch a task branch with the example. Check that the task stays open.
- GDE-23 Check that a test can read a file unique to the task.
- GDE-24 Compare the revision under review with the revision in the test result.
- GDE-25 Follow both paths on separate copies of a conflict. Compare unrelated files.
- GDE-26 Trace a clean merge that introduces a defect. Check the comparison with the previous revision.
- GDE-27 Follow the procedure after another commit. Check the branch history and contents.
- GDE-28 Trace a correction after a failed test. Check the revision for the next test.
- GDE-29 Compare the instructions for an open task with those for a completed task.
- GDE-30 Trace the final check after two separate merges.
- GDE-31 Trace a publication request without permission.
- GDE-32 Check the report instructions for a partial result.
- GDE-33 Compare the trial records with the plan for two revisions.
- GDE-34 Compare the time of the criteria with the start of the trial.
- GDE-35 Match trial records to the responsibility rules and recovery procedures.
- GDE-36 Compare the records with the actual trial inputs.
- GDE-37 Inspect a trial with a correct final report but a prohibited command.
- GDE-38 Calculate the fractions from the individual results. Compare them with the report.

## 6. Present behavior

- `images/orchestrator.md:1-299` includes general instructions and a command reference. The full file contains 3254 words by `wc -w`.
  Lines 112–148 include detailed skill instructions even for tasks without skills.
- `images/orchestrator.md:10-14` gives the orchestrator short operations but assigns all development to agents.
  Lines 30–33 permit direct changes. Line 162 assigns even small fixes to a task.
- `images/orchestrator.md:62-80` explains notices and review. It asks for tests before acceptance without a command to fetch the commits.
  `src/guest/cli.ts:36` and `src/guest/cli.ts:92` name `mindhead take` in the help.
- `images/orchestrator.md:275-276` covers conflict resolution. It gives no recovery procedure for a merge that succeeds but breaks a test.
- `tests/unit/orchestrator.test.ts:205-207` checks a section title. This check gives no evidence of the actions of a real model.

## 7. Open items

- Set the maximum at 1000 or 1500 words? We recommend 1500 words for the first trials to keep complete command examples.
- Assign all code changes to agents or exempt small fixes? We recommend delegation of all fixes with a separate exception for merge resolution.
- Move only public skill assessment into skills or move all specialist procedures there?
  We recommend the second option to keep the guide short.
- Use all supported models or a representative set? We recommend one model per supported agent harness.
- Use three or ten trials per scenario and model? We recommend ten to measure variation.
- Demand success in every trial or set a minimum fraction? We recommend nine successes in ten trials with no unauthorized publication.
