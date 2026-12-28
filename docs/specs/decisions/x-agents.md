# Decisions of the task x-agents

This file records the decisions for the domains Agents and Orchestration.
The requirements contain each decision. A basis with the words "project owner" is a decision that the project owner confirmed.
The numbers in the first column are open items. A number that starts with `D-` is a decision of the list of decisions.

## 1. Contradictions between specifications

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 5 | If the snapshot of a task workspace fails, the old workspace stays and stops. The person and the orchestrator learn the cause, and the replacement starts in a new workspace. An incomplete snapshot still waits for a loss confirmation. | Project owner. Design rules 4 and 12. | SUP-14, SUP-40 to SUP-42, SUP-57 |
| 8 | A start that continues after an interruption is the same attempt. | Project owner. Design rule 5. | SUP-12, SUP-43 |
| 100 | Each project has one orchestrator, which can have more than one goal. | Project owner. Design rule 15. | Section 4 of Supervision, with CMP-34 of Components and CLI-14 of Command line |

## 2. Delivery and agent status

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 140 | The contradiction limit is 10 seconds, the signal limit 30 seconds, the status time limit 1 second and the unknown limit 5 minutes. | Recommendation of the item. Design rule 11. | AST-14, AST-24, AST-36, AST-45 and table 5 of Agent status |
| 141 | A harness without a structured source gets no automatic delivery. A person sends each message, and an orchestrator cannot use the harness. | Project owner. Recommendation of the item. Design rules 3 and 8. | DLV-46, DLV-47, HRN-64, TPL-51 |
| 142 | Only a person can answer a harness prompt. | Recommendation of the item. Comparable sandboxes ask a person for such a permission. | DLV-48 |
| D-11 | Confirmed. A delivery without a confirmation gets the mark `maybe`, and Mindhead does not repeat it by itself. | Design rules 2 and 5 | DLV-41, DLV-43, DLV-44 |
| D-12 | Confirmed, with one exception. The state `unknown` holds a message back. The state `limited` accepts one delivery after a usage limit or for a limit try. | Design rule 3. Without the exception, no task continues after a usage limit. | DLV-13, DLV-16, DLV-18, DLV-19, DLV-32, DLV-45 |
| D-13 | Confirmed. Text on a screen can only hold a message back. | Design rule 8 | AST-9 to AST-13 |

## 3. Logins

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 27 | The refresh token of an account never goes into a workspace. A harness that needs it there operates only with an API key until its maker gives a different way. After an import, the workspace gets a copy without the refresh token. | Project owner. Least access. | LGN-43 to LGN-46 |
| D-14 | Confirmed. A renewed login that expires earlier than the present one is refused. | Design rule 3 | LGN-41 |
| D-15 | Confirmed. If the login policy of a host changes to off, the harness processes with an account login stop. | Design rule 3 | LGN-40, LGN-42 |

## 4. Harnesses

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 132 | The controller of the person does the harness tests. The project gives no list of approved versions. | Recommendation of the item. The product needs no service of its maker. | HRN-52 |
| 133 | For a version without status fixtures, the status test makes the conditions with the stand-in. Each release contains the status fixtures of its tested versions. | Recommendation of the item | HRN-53, AST-28, AST-50 |
| 134 | The controller refuses a pinned version that fails the harness tests. This is not the recommendation. | Design rule 14. The recommended use after a confirmation lets a version that failed its tests come into use. | HRN-19, HRN-54 |
| 135 | The controller also looks for new versions every 24 hours. | Recommendation of the item | HRN-15, HRN-51 |
| 136 | Moves are automatic at first, and a person can switch this off. | Recommendation of the item | HRN-59, HRN-60 |
| 137 | The public catalog has limits of 20 seconds, 20 MiB and 300 characters for each description. | Recommendation of the item. Design rule 11. | HRN-61 to HRN-63 |
| 138 | An orchestrator can use only a built-in definition with a structured source and complete status fixtures. The others are for direct work of a person. | Recommendation of the item. Design rule 15. | HRN-64, HRN-65 |
| 139 | A package version waits for 72 hours after its publication. A pin of a person or an exception for one version omits the wait, but not the tests. | Recommendation of the item. Tools that update dependencies offer the same wait. | HRN-55 to HRN-58 |
| D-27 | Confirmed. A new harness version needs only the harness tests, without a real model. | The tests must operate without an account and without cost. | HRN-19, HRN-21, HRN-52 |
| D-28 | Confirmed, with the switch of item 136. | Recommendation of item 136 | HRN-32 to HRN-34, HRN-59, HRN-60 |
| D-29 | Confirmed for the two harness versions on each host. | A return to an earlier version is usual in package managers. | HRN-28 |
| D-46 | Confirmed, with the wait of item 139. | Package managers use the integrity value of the registry. | HRN-15, HRN-19, HRN-55 |

## 5. Usage

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 143 | The controller asks an interface that is not documented only after a person switches this on for that provider. This is stricter than the recommendation. | The recommendation needs the terms of each provider, and nobody here has them. Design rule 3 then selects the default off. | USG-42, USG-43 |
| 144 | Without an end time, the controller does a limit try after 15 minutes. It doubles the time after each refusal, up to 60 minutes. An interrupted agent goes first, because it costs no attempt. | Recommendation of the item. Clients of network services usually increase the wait in this way. | USG-29, USG-30, USG-45 to USG-48 |
| 145 | An agent that a usage limit stopped keeps its place. | Recommendation of the item | SUP-48 |
| 146 | The values of `near` and of the questions stay: 80 percent, 5 minutes, 60 minutes, 10 seconds and 30 seconds. | Recommendation of the item. Design rule 11. | USG-13 to USG-17 and table 2 of Usage |
| 147 | Mindhead shows no estimated cost of an agent or a task. | Recommendation of the item | USG-40, USG-49 |
| 148 | A project has no maximum amount. The limits of the provider apply. | Recommendation of the item. Item 147 gives no dependable amount. | Section 4.6 of Usage |
| D-34 | Confirmed. The usage questions have an interval of 5 minutes, up to 60 minutes after failures. | Recommendation of item 146 | USG-13 to USG-17 |
| D-48 | Confirmed. A usage figure is good for 60 minutes. | Recommendation of item 146 | USG-6, USG-7 |

## 6. Skills

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 149 | There is no setting `allow` and no switch for the assessment. Each public skill gets an assessment, and a person approves each content revision before its first use in a project. If no model read the text, no approval is possible. The default is `ask`. This is stricter than the recommendation. | Project owner. Design rule 3. | SKL-20, SKL-27, SKL-50, SKL-55, SKL-56. SKL-38 is out of use. |
| 150 | Mindhead shows known repositories only as suggestions, and gets one only after a person selects it. | Recommendation of the item | SKL-51, SKL-52 |
| 151 | The limits are 500 MiB, 10 minutes, 1000 skills and 3 assessments at the same time. | Recommendation of the item. Design rule 11. | SKL-53, SKL-57 and table 5 of Skills |
| 152 | The person selects the model for an assessment. An orchestrator can select only a permitted model. | Recommendation of the item | SKL-58 to SKL-61 |
| 153 | A public skill always gets an assessment before its copy to the library. A skill from a directory of the person gets none. This is stricter than the recommendation. | Project owner: each public skill gets an assessment before an agent gets it. A copy without one goes around this rule. | SKL-54, SKL-56 |
| 154 | The agents get a changed skill of the library immediately. A copy that the agent changed and a skill for one agent stay the same. | Recommendation of the item | SKL-42, SKL-45, SKL-66 |
| 155 | A task waits if its own skill cannot go in. An agent starts without a skill of the project that cannot go in. | Recommendation of the item | SKL-43, SKL-64, SKL-65 |
| 156 | The project keeps a test set of 50 harmful and 50 harmless skills or more. It publishes the share of correct results for each measured model. | Recommendation of the item. The number 50 gives a share in steps of 2 percent. | SKL-62, SKL-63 |

## 7. Prompts

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 157 | A schedule run for missed times occurs only if the newest one is less than 24 hours old. | Recommendation of the item | TPL-34, TPL-53 |
| 158 | If the last agent that a schedule started still works, or if its state is not known, the new schedule run gets the result `skipped`. | Recommendation of the item. Design rule 1. Continuous integration runners can prevent parallel runs in the same way. | TPL-54, TPL-55 |
| 159 | A schedule can start work and can send a text. The second case comes only after the tests of the first one pass. | Recommendation of the item. Design rule 15. | TPL-52 |
| 160 | A schedule can also have one date and time, and then switches itself off. | Recommendation of the item | TPL-46, TPL-47, TPL-56 |
| 161 | The limits are 10 minutes, 50 schedules, 5 failed runs, 20 kept runs and 10000 lines. | Recommendation of the item. Design rule 11. | TPL-48, TPL-49, TPL-57 to TPL-60 |
| 162 | A schedule uses the time zone of the machine with the controller. | Recommendation of the item. The usual `cron` service does the same. | TPL-45 |
| 163 | A schedule keeps a copy of the text of its template. | Recommendation of the item | TPL-50 |
| D-49 | Confirmed. A schedule run starts in less than 60 seconds after its time. | A cron expression has a resolution of one minute. | TPL-33 |

## 8. Supervision

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 72 | The start limit is 30 attempts for each authorization by the person, and it counts every attempt. | Project owner | SUP-15, SUP-44, SUP-45 |
| 73 | An agent keeps its place until the engine shows that its container stopped, or a person confirms that the host is lost. | Recommendation of the item. Design rule 1. | SUP-25, SUP-46, SUP-47 |
| 74 | After a usage limit, a task continues by itself in the same workspace. An interrupted orchestrator also continues. | Project owner | SUP-31, SUP-49, SUP-58, DLV-45 |
| 75 | If the project has a test command, the controller refuses a candidate without a passed result, unless a person records a test exception. If there is no result, the controller starts the tests itself. | Project owner. Git hosts have the same rule for a protected branch. | SUP-38, SUP-50 to SUP-56 |
| 76 | One orchestrator for each project. | Contradiction 100 | Section 4 of Supervision |
| D-40 | Confirmed. The project has one orchestrator. | Contradiction 100 | CMP-34 of Components, CLI-14 of Command line |

## 9. Orchestrator guide

| Number | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 77 | The guide has a maximum of 1500 words. | Project owner | GDE-1 |
| 78 | Task agents make all changes to the code. The orchestrator corrects only merge conflicts. | Recommendation of the item | GDE-40 |
| 79 | Each specialist procedure is in a skill. | Recommendation of the item | GDE-6, GDE-39 |
| 80 | The evaluation uses one model for each supported harness. | Project owner | GDE-33, GDE-42 |
| 81 | The evaluation has 10 trials for each scenario and model. | Project owner | GDE-43 |
| 82 | Nine of ten trials must succeed, and no trial can contain a publication without permission. | Project owner. Recommendation of the item. | GDE-44, GDE-45 |
