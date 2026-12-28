# Prompts

Domain: Agents
Identifier: TPL

## 1. Purpose

A person types some texts and commands again and again.
Mindhead keeps them and puts the correct values into them. It can also use a text at a set time.
This specification prevents a prompt with an empty field, a command that nobody wanted and a schedule that fails without a message.

## 2. Scope

This specification includes:

- templates and their fields
- saved commands and their use in a workspace
- schedules that send a text or start work
- the behavior when the controller did not operate at a scheduled time.

This specification does not include:

- the delivery of a text to an agent and the message queue. Refer to DLV-13 to DLV-35 and DLV-45 to DLV-49 of Delivery.
- the start of a workspace. Refer to LFC-14 to LFC-16 of Lifecycle.
- the setup command and the test command of a project. Refer to PRJ-20 and PRJ-21 of Projects.
- the names and the options of the commands of a person. Refer to CLI-22 and CLI-26 of Command line.
- the pages for templates and schedules in the window. Refer to NAV-39 and NAV-44 of Navigation.
- the use of skills. Refer to SKL-1 to SKL-5 of Skills.

## 3. Terms

| Term | Definition |
| --- | --- |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| engine command | One call of the engine program on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| link | The data connection between the controller and one supervisor. |
| login | A credential for an account, or a set of credential files for a project. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| model | The software that selects actions from instructions and observations. |
| needs list | The list of items that need action from the person. |
| record | One item in the store, with a kind and an identifier. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| skill | A separate set of instructions and files for a specific operation. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| terminal | The text interface that gives input to a program and shows its output. |
| turn | The work of an agent in response to one input. |
| window | The Mindhead user interface in a browser tab. |
| working | The agent state during a turn when the agent does its work. |
| workspace | The containers, the volumes and the network of one agent. |
| template | A text with fields that a person keeps and uses for more than one prompt. |
| field | A place in a template that has the form `{{name}}` and gets a value before an agent gets the text. |
| known field | A field for which Mindhead has the value: `project`, `branch`, `workspace` or `base`. |
| saved command | One line for the shell that a person keeps and starts in a workspace. |
| shell | A terminal of a workspace that runs `bash` for a person, not the agent terminal. |
| schedule | A record that tells Mindhead to send a text or to start work at specified times. |
| scheduled time | One time at which a schedule must have an effect. |
| schedule run | The effect of a schedule for one scheduled time, with its result. |
| missed time | A scheduled time at which the controller did not operate. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| structured source | An event interface or a record of a harness. |
| idle | The agent state between turns when the harness is ready for a message. |
| setup command | The command of a project that prepares a new workspace before the agent starts. |
| test command | The command of a project that starts its tests. |

## 4. Concepts

### 4.1 Templates and fields

A template is a text with a name. It can contain fields, for example `Write tests for {{what}}`.
The name of a field contains letters, digits, hyphens and underscores.
A person or the controller gives a value for each field before an agent gets the text.

Table 1: The known fields

| Field | Value | When the value is known |
| --- | --- | --- |
| `project` | The name of the project | At the selection of the template |
| `base` | The branch from which the work starts | At the selection of the template |
| `branch` | The branch of the workspace | For a new agent, after the controller makes the workspace record |
| `workspace` | The name of the workspace | For a new agent, after the controller makes the workspace record |

The controller fills the fields one time.
A value can contain two braces also, for example a piece of code from a different template system.
These braces are a part of the value and not a field. Thus a second look for fields in the result gives an incorrect text.

If one field stays empty, the agent gets the braces as text, or a sentence without its most important word.
A model does not refuse such a text. It guesses, and the person finds this much later.

### 4.2 Saved commands

A saved command is one line for the shell, for example `npm test`.
It runs in a workspace, with the user of the agent, in the directory `/workspace`.
Thus it can do the same things that the agent can do, and not more.

There are three ways to use it:

- **Own shell.** The client opens a new shell with the name of the command and runs the command there.
- **Typed text.** The client types the command into a shell that the person selected, without `Enter`. The person can read and change it.
- **Command with an output.** `mindhead run <workspace> <name>` without a terminal prints the output and ends with the exit code of the command.

A saved command can also run at each start of a workspace of the project, in its own shell.
The agent does not wait for it.

A saved command has no fields. A value in a shell command can become a second command, for example through a semicolon.

A saved command is one line. A terminal treats the end of a line the same as `Enter`.
Thus a second line starts before the person can examine it.

### 4.3 Schedules

A schedule does one of two things at a scheduled time:

- It starts work: the controller makes a new workspace with a task prompt.
- It sends a text: the controller adds a message to the message queue of one workspace.

A cron expression gives the times. It has five fields of its own: minute, hour, day of the month, month and day of the week.
For example, `0 9 * * 1` is each Monday at 09:00.
A schedule can also have one date and time, for example today at 22:00. It has one schedule run and then switches itself off.
Before a save, a client shows three times for a cron expression, and one time for a single date.
The time zone is the one of the machine with the controller.

Two times a year, many time zones change the clock.
Then a local time can be absent, or it can occur two times.

A schedule from a template contains a copy of the text from its creation.
A later change of the template does not change work that starts without a person.

Table 2: The limits for schedules and saved commands

| Limit | Value |
| --- | --- |
| Shortest time between two scheduled times of a schedule | 10 minutes |
| Schedules in one project | 50 |
| Failed schedule runs in sequence before the schedule switches off | 5 |
| Schedule runs that the controller keeps for each schedule | 20 |
| Output of `mindhead run` | The last 10000 lines |

The start of work and the text to an agent are two different cases.
The project completes the first case with its tests, and only then releases the second one.

### 4.4 A schedule run

Nobody looks at a schedule at the moment when it operates. Thus a person needs a record of what occurred.
Each schedule run has one of these results:

| Result | Definition |
| --- | --- |
| `started` | The workspace has its agent, or the message is in the message queue. |
| `failed` | The controller did not succeed. The record has the cause. |
| `skipped` | The controller did not try, because of a rule in this specification. The record has the rule. |
| `not known` | The controller stopped during the schedule run, and the store does not tell the result. |

The controller writes the schedule run before the action and the result after it.
The schedule and the scheduled time together identify the schedule run.
After a restart, the controller thus knows which work it already started. The workspace record contains the same identifier.

The controller runs on the machine of a person, and that machine sleeps at night.
Missed times are thus normal. Without a rule, ten missed times of an hourly schedule start ten agents at the same moment.
After 24 hours or more, the reason for the work is possibly gone, and a new scheduled time frequently comes soon.

A scheduled time can also come when the agent of the last schedule run still works.
A second agent usually does the same work again, thus the controller does not start it.
This rule applies only to a schedule that starts work. The last agent is the agent of its newest schedule run with a workspace.
Only the states `idle` and `exited` show that the agent does not work. The state `unknown` does not show this.

## 5. Requirements

### Creation of templates and saved commands

- **TPL-1** The controller must refuse a name that is empty, longer than 60 characters or on more than one line.
- **TPL-2** The controller must refuse a second template with the same name, also if the capital letters are different.
- **TPL-3** The controller must refuse a template that is empty or longer than 20000 characters.
- **TPL-4** The controller must refuse a template with a field whose name does not obey section 4.1.
- **TPL-5** The controller must refuse a saved command that is empty, longer than 4000 characters or on more than one line.
- **TPL-6** The controller must offer a template or a saved command only in the projects that the person selected.
- **TPL-7** The controller must refuse each request from an agent to change a template, a saved command or a schedule.
- **TPL-8** If a person deletes a template that came with Mindhead, the controller must not add it again.
- **TPL-9** If one stored template, saved command or schedule is not readable, the controller must continue to use the others.

### Fields

- **TPL-10** The controller must fill each known field with the value of table 1.
- **TPL-11** If a field has no value, the client must not send the text, and must name the field.
- **TPL-12** The controller must refuse a value that contains only white space.
- **TPL-13** If a person gives a value for a field that is absent, the client must refuse the text.
- **TPL-14** The controller must not treat braces in a value as a field.
- **TPL-15** The controller must do the check of TPL-11 for each request that contains a template.
- **TPL-16** If a field has no value at the start of a new agent, the controller must not make a workspace.
- **TPL-17** Before the person sends a filled template in the window, the window must show the full text.

DLV-13 through DLV-22 of Delivery apply to each text from a template.

### Use of a saved command

- **TPL-18** The supervisor must run a saved command in `/workspace` with the user identifier of the agent.
- **TPL-19** When a person types a saved command into an open shell, the supervisor must not send `Enter`.
- **TPL-20** The supervisor must not type a saved command into the agent terminal.
- **TPL-21** Without a terminal, `mindhead run` must end with the exit code of the saved command.
- **TPL-22** If `mindhead run` omits a part of the output, it must tell the number of omitted lines.
- **TPL-60** `mindhead run` must print a maximum of the last 10000 lines of the output.
- **TPL-23** If the link breaks during a saved command, `mindhead run` must tell that the result is not known.
- **TPL-24** The controller must not run a saved command a second time because its result is not known.
- **TPL-25** If a saved command has the mark for the start, the supervisor must run it one time at each start.
- **TPL-26** If a saved command at the start fails, the window must show its name, its exit code and its output.

### Creation of schedules

- **TPL-27** The controller must refuse a cron expression that is not valid or that never gives a time.
- **TPL-28** Before a person saves a schedule, the client must show its next scheduled times with the time zone.
- **TPL-29** The controller must refuse a schedule whose text has a field that is not a known field.
- **TPL-30** When a person removes a project, the client must show the schedules that the removal deletes.
- **TPL-45** The controller must calculate each scheduled time in the time zone of its machine.
- **TPL-46** The controller must accept one date and time in the place of a cron expression.
- **TPL-47** The controller must refuse a date and time that is in the past.
- **TPL-48** The controller must refuse a schedule with less than 10 minutes between two scheduled times.
- **TPL-49** The controller must refuse a schedule above the limit of 50 schedules in one project.
- **TPL-50** If a schedule comes from a template, the controller must keep a copy of the text in the schedule.
- **TPL-51** The controller must refuse a schedule that sends a text to an agent without a structured source.
- **TPL-52** The project must release schedules that send a text only after the tests of schedules that start work pass.

### Schedule runs

- **TPL-31** Before the action of a schedule run, the controller must write the schedule run to the store.
- **TPL-32** The controller must do a maximum of one schedule run for each scheduled time.
- **TPL-33** When the controller operates, it must start each schedule run in less than 60 seconds after its scheduled time.
- **TPL-34** For all missed times of one schedule, the controller must do a maximum of one schedule run.
- **TPL-53** If the newest missed time is 24 hours old or older, the controller must give the schedule run the result `skipped`.
- **TPL-35** After missed times, the window must show the schedule, the number of missed times and the result.
- **TPL-54** If the last agent of a schedule is not `idle` or `exited`, the controller must give the new schedule run the result `skipped`.
- **TPL-55** After a skipped schedule run, the window must show the schedule and the rule.
- **TPL-56** After the scheduled time of a schedule with one date and time, the controller must switch the schedule off.
- **TPL-36** If the change of the clock makes a local time occur two times, the controller must do one schedule run.
- **TPL-37** If the change of the clock omits a scheduled time, the controller must do the schedule run after the change.
- **TPL-38** If a schedule run fails, the window must show the schedule and the cause on the needs list.
- **TPL-57** After 5 failed schedule runs in sequence, the controller must switch the schedule off.
- **TPL-58** If the controller switched a schedule off because of failures, the needs list must show the schedule and the cause.
- **TPL-39** If one schedule run fails, the controller must continue with all other schedules.
- **TPL-40** For a text to an agent, the controller must add the text to the message queue as an ordinary entry.
- **TPL-41** If an earlier text of the same schedule still waits, the controller must not add a second one.
- **TPL-42** If the workspace for a text is not `running`, the controller must give the schedule run the result `failed`.
- **TPL-43** When a person switches a schedule off, the controller must do no schedule run until the person switches it on.
- **TPL-44** For each schedule, the client must show the time, the result and the cause of the newest schedule runs.
- **TPL-59** The controller must keep the 20 newest schedule runs of each schedule.

## 6. Verification

The procedures use a test clock and a scripted harness.

| Requirement | Procedure |
| --- | --- |
| TPL-1 | Try the three names for a template, a saved command and a schedule. Make sure that the controller refuses each one with the cause. |
| TPL-2 | Add the templates `Review` and `review`. Make sure that the controller refuses the second one. Repeat with two saved commands. |
| TPL-3 | Try a template with only spaces, and one with 20001 characters. Make sure that the controller refuses the two. |
| TPL-4 | Try the template `Fix {{what is bad}}`. Make sure that the controller refuses it and shows the field. |
| TPL-5 | Try the three commands. Make sure that the controller refuses each one with the cause. |
| TPL-6 | Select one of two projects. Make sure that the other project does not offer the template or the command. Send its name for the other project. Make sure that the controller refuses it. |
| TPL-7 | Send a request to add, to change and to delete each type of item from a workspace. Make sure that the stored items stay the same. |
| TPL-8 | Delete each supplied template. Do an upgrade and start the controller again. Make sure that they stay absent. |
| TPL-9 | Damage one record of each type in the store. Make sure that the client shows the bad record and that the others work. |
| TPL-10 | Start an agent with a template that has the four known fields. Make sure that the task prompt has the four correct values. |
| TPL-11 | Send a template with an empty field from the window and with `mindhead send --template`. Make sure that the agent gets nothing and that the client names the field. |
| TPL-12 | Give a space for a field. Make sure that the controller refuses the text and names the field. |
| TPL-13 | Send `--set waht=x` for a template with the field `what`. Make sure that the agent gets nothing and that the client names `waht`. |
| TPL-14 | Give the value `{{branch}}` for the field `what`. Make sure that the agent gets these characters. |
| TPL-15 | Send the request without a client and with an empty field. Make sure that the controller refuses it. |
| TPL-16 | Send `mindhead new --template` with an empty field. Make sure that no workspace, branch or attempt appears. |
| TPL-17 | Select a template in the window. Make sure that the full text is in the input box before the person sends it. |
| TPL-18 | Run a saved command that prints its directory and its user identifier. Make sure that the two values are correct. |
| TPL-19 | Select the typed text for a command that makes a file. Make sure that the text is in the shell and that the file is absent. |
| TPL-20 | Request the typed text with the identifier of the agent terminal. Make sure that the supervisor refuses it. |
| TPL-21 | Run a saved command that ends with the exit code 7. Make sure that `mindhead run` ends with 7. |
| TPL-22, TPL-60 | Run a command that prints 10005 lines. Make sure that the output has the last 10000 lines and that the notice has the number 5. |
| TPL-23 | Break the link during a command that takes 60 seconds. Make sure that the text tells this and that the exit code is not 0. |
| TPL-24 | Do the procedure for TPL-23 with a command that adds a line to a file. Make sure that the file has one line. |
| TPL-25 | Mark a command that adds a line to a file. Start the workspace two times. Make sure that the file has two lines. |
| TPL-26 | Mark a command that ends with the exit code 1. Start a workspace. Make sure that the window shows the three values and that the agent works. |
| TPL-27 | Try `61 * * * *` and `0 0 30 2 *`. Make sure that the controller refuses the two. |
| TPL-28 | Enter `0 9 * * 1`. Make sure that the client shows the next three Mondays at 09:00. Enter one date and time. Make sure that the client shows this time only. |
| TPL-29 | Make a schedule with a template that has the field `what`. Make sure that the controller refuses it and names the field. |
| TPL-30 | Remove a project with two schedules. Make sure that the client shows the two names before the person confirms. |
| TPL-45 | Set the time zone of the machine to `Europe/Berlin`, and then to `America/New_York`. Make sure that the next scheduled time is 09:00 of the present time zone each time. |
| TPL-46, TPL-56 | Set a schedule for one time tomorrow. Move the test clock by two days. Make sure that there is one schedule run and that the schedule is off. |
| TPL-47 | Enter a time of one minute ago. Make sure that the controller refuses it. |
| TPL-48 | Try `*/5 * * * *` and `*/10 * * * *`. Make sure that the controller refuses only the first one. |
| TPL-49 | Add 51 schedules to one project. Make sure that the controller refuses the last one with the limit. |
| TPL-50 | Make a schedule from a template. Change the template, and then delete it. Make sure that the schedule run has the first text. |
| TPL-51 | Make a schedule for an agent whose harness has no structured source. Make sure that the controller refuses it with the cause. |
| TPL-52 | Compare the release record with the test results. Make sure that schedules that send a text are absent until the tests pass. |
| TPL-31 | Stop the controller at the first engine command of a schedule run. Read the store. Make sure that the schedule run is there. |
| TPL-32 | Stop the controller after the workspace record and before the result. Start it again. Make sure that there is one workspace for the scheduled time. |
| TPL-33 | Set a schedule for the next minute. Measure the time of the workspace record. Make sure that it is less than 60 seconds later. |
| TPL-34 | Stop the controller for 10 scheduled times. Start it. Make sure that there is one schedule run and one workspace. |
| TPL-53 | Stop the controller. Start it 25 hours after the last of three scheduled times. Make sure that no workspace appears and that the result is `skipped`. Repeat with 23 hours. Make sure that one workspace appears. |
| TPL-35 | Do the procedure for TPL-34. Make sure that the window shows the number 10 and the result. |
| TPL-54, TPL-55 | Keep the agent of a schedule run in the state `working`, and then in `unknown`, at the next scheduled time. Make sure that no second workspace appears and that the window shows the rule. |
| TPL-36 | Set the test clock to a night with this change. Make sure that a schedule for 02:30 has one schedule run. |
| TPL-37 | Set the test clock to a night without 02:30. Make sure that the schedule run occurs at 03:00. |
| TPL-38 | Remove the login of the harness. Let a scheduled time arrive. Make sure that the needs list has the schedule and the cause. |
| TPL-57, TPL-58 | Do the procedure for TPL-38 for six scheduled times. Make sure that the schedule is off after the fifth one and that the needs list shows this with the cause. |
| TPL-39 | Set two schedules for the same time, and make the first one fail. Make sure that the second one starts. |
| TPL-40 | Set a schedule for an agent in the state `working`. Make sure that the text goes in after the turn and after earlier entries. |
| TPL-41 | Keep an agent busy for three scheduled times. Make sure that the message queue has one text and that two schedule runs have the result `skipped`. |
| TPL-42 | Stop the workspace before the scheduled time. Make sure that the workspace stays `stopped` and that the needs list shows the cause. |
| TPL-43 | Switch a schedule off for three scheduled times. Switch it on. Make sure that no schedule run occurs for these times. |
| TPL-44, TPL-59 | Let a schedule have 21 schedule runs. Make sure that the client shows the 20 newest ones with the three values. |
