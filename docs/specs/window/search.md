# Search

Domain: Window
Identifier: SRC

## 1. Purpose

Many agents work at the same time, and a person cannot remember which one said something.
The search finds words in what persons, agents and Mindhead said, and leads to the place where they said it.
The timeline shows what one agent did, in sequence, so that a person can follow its work without the terminal.

## 2. Scope

This specification includes:

- the search for words in what was said, with its sources, its limits and its results
- the search in the text of stopped and removed workspaces
- the way from a hit to its place
- the search for pages, agents, settings and commands of the window
- the Timeline view: its steps, their sequence, their groups and the steps without a record.

This specification does not include:

- how the chat reads back to a hit and shows it. Refer to CHT-26 to CHT-34 of Chat.
- how the window gets activity events and keeps them. Refer to CHT-1 to CHT-17 of Chat.
- how a component knows what an agent does, and the record of each harness. Refer to AST-1 to AST-19 of Agent status and HRN-1 of Harnesses.
- the search from the command line. Refer to CLI-25 of Command line.
- the page addresses. Refer to NAV-39 to NAV-43 of Navigation.
- the restore of a checkpoint. Refer to SNP-31 to SNP-37 of Snapshot and REV-29 to REV-33 of Review.
- the use of the search with a keyboard or a screen reader. Refer to ACC-2 and ACC-19 of Accessibility.
- the search in the files of a repository. It is not in the first complete case. A person uses a shell in the workspace.

## 3. Terms

| Term | Definition |
| --- | --- |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| store | The database in which the controller keeps its records. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| goal | The result that the person wants for a project. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| turn | The work of an agent in response to one input. |
| report | The message in which an agent gives its result. |
| conversation | The history that a harness keeps and can continue after a new start. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| repository | The git repository of the workspace, in `/workspace`. |
| record of a harness | The files in which a harness writes its conversation. |
| activity event | One item of the record of an agent, with an identifier and a time. |
| coverage | The value `full` if the record of the harness is in the event page, or `messages` if it is not. |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. |
| hit | The message that a search result or an address names. |
| terminal | The text interface that gives input to a program and shows its output. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| volume | A file system that the engine manages and keeps when a container stops. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| link | The data connection between the controller and one supervisor. |
| message queue | The messages of a person that wait for an agent, in sequence. |
| MiB | A mebibyte, or 1048576 bytes. |
| test run | One execution of a test command in a workspace, with its result. |
| page address | The text after `#` in the browser address. It names the page, the view and the selected item. |
| view | A part of the page of an agent or a project that a person selects, for example the chat. |
| note | A text of a person about one line of a diff, which goes to the agent. |
| query | The words and phrases that a person types into the search. |
| phrase | Some words in quote marks that the search must find together, in the same sequence. |
| passage | The part of a text around a hit that the search shows. |
| kept text | The text that the controller keeps in its store for the search. |
| own words | The text that an agent wrote in a conversation, without its tool calls and their results. |
| search gap | A part of the sources that a search did not examine, with its cause. |
| step | One line of the Timeline view. It shows one activity event. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| secret value | A credential, a secret, the server token or a sign-in code. |
| test command | The command of a project that starts its tests. |
| screen reader | A program that speaks the contents of the screen or sends them to a braille display. |
| first complete case | The one set of items for which the product is complete, with tests, before a second set comes. |

## 4. Concepts

### 4.1 What the search examines

The search examines what somebody said. It does not examine files, commands or the output of commands.
There are two types of sources.

Table 1. The sources of the search

| Source | Location | Contents |
| --- | --- | --- |
| Kept text | The store of the controller | The task prompt, messages to the agent, questions, answers, reports, tasks and notes that are not sent |
| Kept text | The store of the controller | Entries of the message queue, and the last text of the agent in each turn |
| Copy of the own words | The store of the controller | The own words from the record of the harness, up to the last completed turn |
| Own words | The home volume of the workspace | The record of a harness, if Mindhead can read it |
| Own words | The memory of the supervisor | The lines of the agent terminal, if there is no record that Mindhead can read |

The controller has the kept text and the copy of the own words also when the host does not answer.
After each completed turn, the controller gets the new own words from the supervisor and stores them.
Only the supervisor can read the own words, and it runs only in a workspace that runs.
The controller sends the query to each supervisor. The supervisor sends back only the passages, not the full record.

One text can be in two sources. A message that Mindhead typed into the terminal is also in the record of the harness.
Without a comparison, the search shows it two times.

The chat and the search use the same readers for the records of the harnesses. Two sets of readers can disagree about one conversation.
The search does not examine tool calls and their output, because they are large and can contain secret values.
The filter of the Timeline view finds words in them.

### 4.2 The query

A query contains words and phrases.
For example, `login "too old"` finds a text that contains "login" and also contains "too old".
A phrase can continue on the next line of a text, because a terminal and a person break lines at different places.

A person changes the query during a search.
The answer to an old query can arrive after the answer to the new one.

### 4.3 Limits

A conversation can have a record of hundreds of megabytes, and a person can have hundreds of workspaces.
Thus the search has limits for the time, the data and the number of hits.
Each limit removes something from the result.
A person who gets "nothing found" from such a search draws a wrong conclusion, if the window does not show the search gap.

Table 2. The causes of a search gap

| Cause | Definition |
| --- | --- |
| Stopped | The workspace does not run, and the controller does not have all its own words. |
| Removed | The workspace is absent, and the controller does not have all its own words. |
| No contact | The link to the supervisor is down. |
| No answer in time | The supervisor did not answer before the time limit. |
| Error | The supervisor answered with an error, or its answer was not correct. |
| Only a part | The record is larger than the limit. The supervisor examined the newest part. |
| Old text deleted | The controller deleted the oldest kept text or own words because of a limit. |

### 4.4 Stopped and removed workspaces

A person frequently searches for work that ended.
At that time, the workspace is usually stopped or removed.
The home volume of a stopped workspace still contains the record of the harness, but no supervisor runs that can read it.
A removal deletes the home volume and the record.

Thus only the store answers a question about this work, with the kept text and the copy of the own words.
A harness without a readable record has no copy. The kept text then contains each question, each report and the last text of each turn.

This text can also contain private data that a person typed. The person can thus change the time for which the controller keeps it.
The default is 90 days after the removal, because most questions about old work come early.
The copies have a limit for each workspace and a limit for all workspaces together. Without the second limit, many workspaces fill the disk.

### 4.5 From a hit to its place

A hit names a workspace, a time and some words.
The place of a hit is usually a message in the chat. The page address of the chat contains the time and the words.
Chat gives the method that reads back to this message.

Some hits have no such place:

- A line of a terminal has a line number but no time. The program can delete the line before the person gets there.
- A note that is not sent is in the Changes view.
- A text of a removed workspace has no chat.

For these hits, the passage itself is the answer.

### 4.6 The search for pages and commands

A second search finds things of the window by their names: pages, agents, projects, settings and commands.
It uses the state that the window has. It does not ask the workspaces.
A command from this search does the same as the control on the page.

### 4.7 The Timeline view

The chat is for a person who reads. The Timeline view is for a person who examines what occurred.
The two views use the same activity events, which Chat describes.
The Timeline view shows each activity event as a step.

Table 3. The kinds of steps

| Kind | Activity events |
| --- | --- |
| Messages | Text of the person, of the agent and of other agents |
| Commands | Tool calls that start a command |
| Edits | Tool calls that change a file |
| Reads | Tool calls that read a file, search in files or read a web page |
| Tests | Commands for which the supervisor recorded a test run |
| Mindhead | Questions, answers, reports, publications, checkpoints, restores, task changes, starts, exits and sign-outs |

A command can look like a test in its text only.
For example, `echo "npm test"` contains the words of a test command and starts no test.
A recorded test run is a fact, and the text of a command is not.

### 4.8 Turns

The Timeline view puts the steps of one turn together.
A turn starts with its cause, for example a message or an answer. It ends when the agent waits for new input.
Two messages can arrive in one turn of the harness. The view then starts a new group at the second message.
Some steps are between two turns, for example a restore.

A turn that is closed shows a summary: its start, its duration and the number of its steps of each kind.

### 4.9 Steps without a full record

A tool call has no result when it starts. The result arrives later with the same identifier.
If the harness ends, or does not record the result, the result never arrives.
A step that shows "in progress" for hours is then wrong, and a step without a sign looks like a success.

For some harnesses, Mindhead has no record of the conversation.
For others, the record is not readable for a time.
The controller then has only the activity events that it knows itself.
A summary that counts the steps then gives "0 commands", which is wrong.

The controller keeps a limited number of its own activity events. The oldest ones disappear.
The view does not know from a list alone if something is absent between two steps.

For some events, the controller knows only the time at which it saw the result.
An example is a publication that occurred before the controller started.

## 5. Requirements

### The query and the sources

- **SRC-1** The search must find only texts that contain each word and each phrase of the query.
- **SRC-2** The search must not make a difference between capital letters and small letters.
- **SRC-3** The search must find a phrase that continues on the next line of the text.
- **SRC-4** The search must let the person select all agents, one project or one agent.
- **SRC-5** The controller must examine the kept text and the stored own words of each workspace in the selection.
- **SRC-6** The controller must send the query to each supervisor in the selection that it can reach.
- **SRC-7** If the supervisor can read the record of the harness, it must examine that record and not the terminal.
- **SRC-52** The search and the chat must read the records of the same harnesses with the same readers.
- **SRC-8** If two sources contain the same text of one time, the search must show one hit.

### The kept text

- **SRC-9** The controller must keep each text of table 1 with the source "Kept text", its author and its time.
- **SRC-10** The controller must keep the newest messages of each workspace up to 5 MiB.
- **SRC-11** If the controller deletes or cuts kept text because of a limit, it must record this for the workspace.
- **SRC-12** When the controller removes a workspace, it must keep its kept text and own words for 90 days by default.
- **SRC-13** When a person deletes the kept text of a removed workspace, the controller must delete it and the own words.
- **SRC-48** After each completed turn, the controller must get the new own words of a readable record and store them.
- **SRC-49** The controller must keep the newest 16 MiB of own words for each workspace.
- **SRC-50** Above 1 GiB for all workspaces, the controller must delete the oldest own words, those of removed workspaces first.
- **SRC-51** The person must be able to set the time of SRC-12 from 0 to 3650 days.

### Limits and search gaps

- **SRC-14** If a supervisor does not answer in 2 seconds, the controller must complete the search without its answer.
- **SRC-15** The supervisor must examine at least the newest 16 MiB of each record and 48 MiB of all records.
- **SRC-16** The search must show the 12 newest hits of each workspace and at most 240 hits in total.
- **SRC-17** If the limit of 240 removes hits, the search must keep at least one hit of each workspace.
- **SRC-18** If the search does not show all hits, it must show the number of the other hits.
- **SRC-19** The search must show each search gap with the name of the workspace and one cause from table 2.
- **SRC-20** If a search with a search gap has no hits, the window must not say that the words are absent.
- **SRC-21** If the search fails, the window must show the failure and not "nothing found".

### The results

- **SRC-22** The search must put the hits of one agent together and show the newest hit first.
- **SRC-23** For each hit, the search must show the author, the type of the text, the time and the passage.
- **SRC-24** The search must mark the words of the query in the passage.
- **SRC-25** The search must show a passage as text and must not use a link or HTML from it.
- **SRC-26** For a hit of a stopped or removed workspace, the search must show the state of that workspace.
- **SRC-27** The window must ignore an answer to a query that is not the present query.

### The place of a hit

- **SRC-28** If the chat can show a hit, the search must open the page address of its message in the chat.
- **SRC-29** If a hit is a line of a terminal, the search must open the terminal view and mark that line.
- **SRC-30** If the window cannot show the place of a hit, it must show the passage and the cause.
- **SRC-31** When the person uses "Back" from a hit, the window must show the search with the same query and hit.
- **SRC-32** In the search of one agent, the window must have controls for the next hit and the previous hit.

### The search for pages and commands

- **SRC-33** The window must find each page, agent, project, setting and command by the words of its name.
- **SRC-34** A command from the search must need the same confirmation as the same command on its page.

### The Timeline view

- **SRC-35** The Timeline view must show each activity event as a step with a kind from table 3.
- **SRC-36** The Timeline view must show the steps in the sequence of their times.
- **SRC-37** If an older activity event arrives late, the Timeline view must put it at its time.
- **SRC-38** The Timeline view must put the steps of one turn below the cause of that turn.
- **SRC-39** For each turn, the Timeline view must show the start, the duration and the number of failed steps.
- **SRC-40** If a turn ended and a tool call has no result, the step must show that no result is known.
- **SRC-41** With the coverage `messages`, the Timeline view must show the cause and must not show counts of tool calls.
- **SRC-42** If activity events are absent between two steps because of a limit, the Timeline view must show a gap there.
- **SRC-43** If the controller knows only when it saw an event, the step must show that its time is approximate.
- **SRC-44** The Timeline view must show a command as a test only if the supervisor recorded a test run for it.
- **SRC-45** The Timeline view must let the person filter the steps by kind, words, file and failure.
- **SRC-46** If older steps are not loaded, a filter without a result must tell this and offer to load them.
- **SRC-47** If the window cannot read one activity event, the Timeline view must mark it and show the others.

## 6. Verification

Use known conversations, and a test supervisor that can delay its answers and give incorrect answers.

| Requirement | Procedure |
| --- | --- |
| SRC-1, SRC-2, SRC-3 | Search for two words, for a phrase and for a phrase over a line break, in capital letters. Compare the hits with the known texts. |
| SRC-4 | Put the same word in two projects and three agents. Search with each selection. Compare the hits. |
| SRC-5 | Put a word into a message to a workspace in each stored state. Search for it. Look for one hit from each workspace. |
| SRC-6, SRC-7 | Let an agent write a word that is in its record and on its terminal. Look for a hit that leads to the chat. |
| SRC-8 | Send a message to an agent with a record. Search for its words during the turn and after it. Make sure that there is one hit each time. |
| SRC-9 | Make one text of each type in table 1. Search for each one. Compare the author and the time. |
| SRC-10, SRC-11 | Send messages with 5 MiB in total, and then one more. Search for the first and for the last message. Look for the search gap. |
| SRC-12 | Remove a workspace with a report. Search for the report. Set the clock to 89 days later and search again. Look for the hit. Set the clock to 91 days later. Make sure that the store does not have the words. |
| SRC-13 | Delete the kept text of a removed workspace. Examine the store for its words. |
| SRC-14 | Delay the answer of one supervisor by 10 seconds. Measure the time of the search and look for the hits of the others. |
| SRC-15 | Make a record of 20 MiB with one word near its start and one near its end. Look for the second word and for the search gap. |
| SRC-16, SRC-18 | Put a word into 20 messages of each of 25 workspaces. Count the hits, and compare the number of the others. |
| SRC-17 | Do the procedure for SRC-16, and give one workspace only old hits. Look for one hit of that workspace. |
| SRC-19 | Cause each search gap of table 2. Compare the names and the causes. |
| SRC-20 | Break the link during a turn, then stop the workspace. Search for a word that is only in the record of that turn. Read the message. |
| SRC-21 | Make the server answer with an error. Look for the failure. |
| SRC-22, SRC-23, SRC-24 | Search for a word with hits from three agents. Compare the sequence, the data and the marks with the known texts. |
| SRC-25 | Let an agent write HTML and a link around a word. Search for the word. Make sure that the passage shows only characters. |
| SRC-26 | Search for words of a stopped workspace and of a removed one. Look for the two states. |
| SRC-27 | Delay the first answer, change the query and send the first answer last. Make sure that the hits of the second query stay. |
| SRC-28 | Select a hit in an old message. Copy the page address into a new tab. Make sure that the two tabs show the message. |
| SRC-29 | Select a hit on a terminal. Look for the marked line. |
| SRC-30 | Clear the terminal before you select its hit. Repeat with a note that is not sent and with a removed workspace. Look for the passage and the cause. |
| SRC-31 | Select the third hit, then use "Back". Compare the query and the selected hit. |
| SRC-32 | Search in one agent with three hits. Go forward and back through all of them. |
| SRC-33 | List the names of all pages, agents, projects, settings and commands. Search for each one. |
| SRC-34 | Start a removal from the search and from the page of the agent. Compare the questions. |
| SRC-35 | Send one activity event of each type. Compare its kind with table 3. |
| SRC-36, SRC-37 | Send activity events, then one with an earlier time. Compare the sequence with the times. |
| SRC-38, SRC-39 | Send two turns with known steps and two failures. Compare the groups and the summaries. |
| SRC-40 | Send a tool call without a result, then the end of the turn. Read the step before and after the end. |
| SRC-41 | Use a harness without a readable record. Look for the cause, and for no count of commands or edits. |
| SRC-42 | Make more activity events than the controller keeps. Look for the gap. |
| SRC-43 | Publish a branch when the controller is stopped. Start the controller. Look at the time of the step. |
| SRC-44 | Let the agent start `echo "npm test"` and a real test command. Compare the kinds of the two steps. |
| SRC-45 | Use each filter with known steps. Compare the steps with the expected ones. |
| SRC-46 | Filter for a word that is only in an older event page. Look for the message and load the older steps. |
| SRC-47 | Send one activity event with an unknown kind between two correct ones. Look for the mark and the two steps. |
| SRC-48 | Let an agent write a word in its record and complete the turn. Stop the workspace and search. Remove the workspace and search again. Look for the hit each time, without a search gap. |
| SRC-49 | Make own words of 17 MiB in one workspace. Make sure that the store has the newest 16 MiB and that the search shows the cause "Old text deleted". |
| SRC-50 | Fill the store with own words of 70 workspaces, of which 10 are removed. Make sure that the total is at most 1 GiB and that the removed ones lost their words first. |
| SRC-51 | Set the time to 0, 3650 and 3651 days. Make sure that the controller refuses only the last value. With 0, remove a workspace. Make sure that its words are absent. |
| SRC-52 | For each harness with full coverage in the chat, search for a word of an earlier message. Look for the hit. |
