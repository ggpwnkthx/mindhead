# Review

Domain: Window
Identifier: REV

## 1. Purpose

A person decides if the work of an agent is good.
For this, the person reads the files and the changes, writes notes, starts the tests and compares agents that had the same task.
Each result must tell to which version of the files it applies, because the agent can change the files at any time.

## 2. Scope

This specification includes:

- the file tree and the limits of the editor
- the changes of a workspace against its base
- the undo of one change
- notes on lines and their way to the agent
- the list of checkpoints, and a restore from the window
- the test runs of a workspace, their results and the failures that go to the agent
- the comparison of agents, and the selection of one agent.

This specification does not include:

- open files, file drafts, conflicts and the write of a file. Refer to CLS-28 to CLS-35 of Client state.
- the contents of a checkpoint, the undo point and the steps of a restore. Refer to SNP-31 to SNP-37 of Snapshot.
- the delivery of a message to an agent. Refer to DLV-1 to DLV-22 of Delivery.
- commits from the window, publication and the comparison with the origin. Refer to GIT-22 and GIT-31 to GIT-43 of Git flow.
- the test command as a value of the project. Refer to PRJ-9 of Projects.
- the acceptance of a task after its tests. Refer to SUP-37 and SUP-38 of Supervision.
- the errors of a page in the preview. Refer to PRV-19 to PRV-27 of Preview.
- the archive of a workspace and the work in it. Refer to section 4.10 of Lifecycle and SNP-17 to SNP-24 of Snapshot.

## 3. Terms

| Term | Definition |
| --- | --- |
| window | The Mindhead user interface in a browser tab. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| model | The software that selects actions from instructions and observations. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| turn | The work of an agent in response to one input. |
| terminal | The text interface that gives input to a program and shows its output. |
| store | The database in which the controller keeps its records. |
| repository | The git repository of the workspace, in `/workspace`. |
| working tree | The files of the repository on the disk, without the data of git. |
| index | The git data that contains the staged files. |
| untracked file | A file in the working tree that is not in the index. |
| ignored file | A file that git does not track because of an ignore rule. |
| nested repository | A git repository in a directory of the working tree. A submodule is also a nested repository. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| undo point | The checkpoint that the supervisor makes immediately before a restore. |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. |
| file draft | The unsaved text for a file in the window. |
| stale mark | A visible message that tells the person that the data can be out of date. |
| volume | A file system that the engine manages and keeps when a container stops. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| acceptance | The decision to mark a task as `done`. |
| preview | The part of the window that shows a port of a workspace. |
| automatic checkpoint | A checkpoint that the supervisor makes before or after a turn, without a command from a person. |
| link | The data connection between the controller and one supervisor. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| `maybe` | The mark for a delivery that needs a person to check the terminal before a retry. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| control character | A character that can change how a terminal or display shows text. |
| MiB | A mebibyte, or 1048576 bytes. |
| base | The commit from which the window counts the changes of a workspace. |
| diff | The list of lines that are different between two versions of the files. |
| hunk | A group of changed lines in a diff that are near each other, with some lines around them that did not change. |
| viewed mark | The mark of a person that they examined the changes of one file. |
| note | A text of a person about one line of a diff, which goes to the agent. |
| test command | The command of a project that starts its tests. |
| test run | One execution of a test command in a workspace, with its result. |
| test report | The data from which the supervisor reads the result of each test of a test run. |
| newly failed test | A test that failed in this test run and passed in the previous comparable test run. |
| comparison | The page that shows two to four agents of one project adjacent to each other. |
| page address | The text after `#` in the browser address. It names the page, the view and the selected item. |

## 4. Concepts

### 4.1 The files of a workspace

The files are in the code volume of the workspace, below `/workspace`.
Only the supervisor reads and writes them for the window.
The file tree shows one directory at a time. The window reads a directory when the person opens it.

A read can fail, for example because of a lost link or a permission.
A directory whose read failed looks the same as an empty directory, if the window does not show the failure.
The person then thinks that the agent deleted the files.

A file can be larger than a browser can show. A file can also contain data that is not text.

### 4.2 The base and the diff

An agent starts at a commit of the project. This commit is the base.
When the agent merges new commits of the origin into its branch, the base becomes the newest common commit.
Without this change, the diff also shows the work of other persons.

The diff compares the base with the working tree.
Thus it contains the changes in commits, the staged changes and the changes without a commit.
It also contains each untracked file that is not an ignored file, because a new file is work of the agent.

Some changes have no lines to show: a binary file, a new name, a new permission, a link and a nested repository.
The person must know about these changes also.

A diff can be very long, for example when the agent adds generated files.
The supervisor then sends only a part. A person who does not know this approves files that they did not see.

A file name and a line come from the agent.
A control character, or a character that changes the direction of text, can make a line look different from its real contents.
A compiler reads the real contents.

### 4.3 The viewed mark

The person marks a file when its examination is complete.
The mark applies to the changes that the person saw. If the agent changes the file again, the mark is not correct any more.
The window can calculate a hash of the diff of the file and compare it.

### 4.4 The undo of one change

The person can undo one hunk or all changes of one file.
The supervisor then writes the old lines of the base into the working tree. The commits and the index stay the same.

The agent can change the file between the moment when the person looks and the moment of the undo.
The supervisor thus compares the hunk of the request with the hunk in the file at that moment.

An undo deletes work. The checkpoint method of Snapshot can keep this work:
it copies the full working tree and the index and does not change the branch.
A checkpoint has a number, and the person can restore it later.

### 4.5 Notes

A note belongs to a file, a line and one of the two versions of the diff.
The person writes many notes and then sends them together, because one message for each note interrupts the agent many times.
Before the send, the notes are work of the person. They must not depend on one browser tab.

The line of a note can move or change before the person sends the note.
The line number is then wrong, but the text of the line from the time of the note still shows what the person meant.

The message goes to the agent as Delivery tells.
The result of a delivery can be a success, a failure or the mark `maybe`.
The message contains text from the files of the agent. This text is data, and a quote keeps it apart from the words of the person.

### 4.6 Checkpoints in the window

The supervisor makes a checkpoint before and after each turn. The Changes view shows the list of them.
A restore changes the files under an agent that can be at work.
Thus the person must know what the restore changes, and the agent must know that its files are different.

A restore can also move the branch back to the commit of the checkpoint.
The commits after the checkpoint are then only in the undo point.
If the origin already has these commits, the branch and the origin are different after the move.
The controller finds this from its mirror, after it asks the origin. The origin does not always answer.

### 4.7 The test run

A test command starts in the main container, with the permissions of the agent.
The supervisor finds the result from the exit code and from a test report.
Many test programs can write a test report, for example in the formats JUnit XML, TAP or JSON.
Without a test report, only the exit code and the output are available.

Table 1. The states of a test run

| State | Definition |
| --- | --- |
| in progress | The test command did not end. |
| passed | The exit code is 0, and no test in the test report failed. |
| failed | The exit code is not 0, or a test in the test report failed. |
| cancelled | A person ended the test run. |
| not completed | The time limit, a stop of the workspace or a failed start of the command ended the test run. |

The exit code and the test report can disagree.
For example, a compiler error gives the exit code 1 and a test report without a failed test.
The text "0 failed" is then wrong for the person.

An agent also starts tests itself.
Some harnesses report each command to the supervisor, and the supervisor can record a test run from that.
The agent has control of the workspace. It can change the tests, the test command and the files with the results.
Thus a result from a workspace shows what occurred there. It is not proof against a hostile agent.

### 4.8 Comparable test runs

A failed test is more important if the test passed before the work of the agent.
To find such tests, the supervisor compares two test runs. This is correct only under these conditions:

- The two test runs had the same test command.
- The two test runs ended with the state "passed" or "failed".
- The two test reports contain all their tests.

A failed test can be absent from the previous test run, because it is new or because its name changed.
The person cannot know from the comparison if the agent broke it. It is thus a third group, with its own words.

A test can also change between "passed" and "failed" without a change of the files. Its result is then not stable.

### 4.9 The comparison of agents

A person can give the same task to two, three or four agents with different harnesses or models.
The comparison shows their state, changes, tests, time and commits adjacent to each other.
It also shows one file in the versions of the agents.

Two versions of a file are comparable only if the agents have the same base.
With different bases, a difference can come from a different start and not from the agents.

After the comparison, the person keeps one agent.
The window then puts the other agents out of use with the archived mark. Their volumes stay, and the person can bring them back.
Nothing merges by itself. A merge or a publication is a separate decision.

## 5. Requirements

### Files

- **REV-1** If the read of a directory fails, the file tree must show the failure and not an empty directory.
- **REV-2** The file tree must mark each file that has a file draft.
- **REV-3** If a file is larger than 20 MiB, the window must show its size and not open it.
- **REV-4** If a file does not contain text or an image, the window must show this and not open an editor.
- **REV-5** If a page address names a line that the file does not have, the window must tell the person.

### Changes

- **REV-6** The diff must contain each change between the base and the working tree, with and without a commit.
- **REV-7** The diff must contain each untracked file that is not an ignored file.
- **REV-8** The Changes view must show the branch and the commit identifier of the base.
- **REV-9** For a changed file without changed lines, the Changes view must show the type of the change.
- **REV-10** If the read of the diff fails, the Changes view must show the failure and not "no changes".
- **REV-11** If the diff is larger than the approved limit, the Changes view must name each absent or cut file.
- **REV-12** In a diff, the window must show each control character and each direction character as a visible sign.
- **REV-13** After a change of the working tree, the Changes view must show the stale mark until the new diff arrives.
- **REV-14** If the changes of a file change, the window must remove the viewed mark of that file.

### The undo of a change

- **REV-15** Before the supervisor undoes a hunk or a file, it must make a checkpoint.
- **REV-16** If that checkpoint fails or does not contain the file, the supervisor must not undo the change.
- **REV-17** If the file does not contain the hunk that the person saw, the supervisor must refuse the undo.
- **REV-18** After an undo, the window must show the number of the checkpoint and a control that restores the file.

### Notes

- **REV-19** The window must let the person write a note on each line of the old and the new version.
- **REV-20** The controller must keep each note in the store until the person sends it or deletes it.
- **REV-21** If the text of the line changed after the note, the window must show this and keep the note.
- **REV-22** The controller must send all notes of a workspace that wait as one message, with one delivery identifier.
- **REV-23** For each note, the message must contain the file, the line number and the text of the line.
- **REV-24** The controller must quote file names and lines in the message so that their text cannot end the quote.
- **REV-25** The window must show a note as sent only after the supervisor confirms the delivery of the message.
- **REV-26** If the message gets the mark `maybe`, the window must show this mark on its notes.

### Checkpoints and restore

SNP-32 to SNP-37 of Snapshot give the rules for the restore.

- **REV-27** The Changes view must show the number, the time and the cause of each checkpoint.
- **REV-28** The window must show the diff between a checkpoint and the working tree, or between two checkpoints.
- **REV-29** Before a restore, the window must show the files that it changes and the commits after the checkpoint.
- **REV-30** If the agent is in a turn, the controller must not start a restore without a confirmation from the person.
- **REV-31** If the origin has a commit after the checkpoint, the controller must refuse to move the branch back.
- **REV-32** If the controller cannot ask the origin, the window must show this before a move of the branch.
- **REV-33** After a restore, the controller must tell the agent, unless the person switched this message off.

### Test runs

- **REV-34** If the project has no test command, the window must show a proposed command and wait for the person.
- **REV-35** The supervisor must do a test run in the main container, with the permissions of the agent.
- **REV-36** If a test run continues for more than the approved time, the supervisor must end all its processes.
- **REV-37** The supervisor must give each test run one state from table 1.
- **REV-38** If a test run failed without a failed test in its report, the window must not show "0 failed".
- **REV-39** For each test run, the supervisor must record the command, the commit and the changes without a commit.
- **REV-40** If the files changed after a test run, the window must show that its result is for older files.
- **REV-41** The controller must keep the 20 newest test runs of each workspace, also when the workspace does not run.
- **REV-42** The supervisor must compare a test run only with a test run that obeys the conditions of section 4.8.
- **REV-43** The Tests view must show newly failed tests separately from failed tests without a previous result.
- **REV-44** If the supervisor removes tests or output from a result because of a limit, the Tests view must show this.
- **REV-45** The window must send the selected failures to the agent as one quoted message of at most 6000 characters.

### The comparison

- **REV-46** The comparison must show the state, the changes, the last test run and the commits of two to four agents.
- **REV-47** If a value of an agent is not known, the comparison must show this and not zero or "none".
- **REV-48** If two agents have different bases, the comparison must tell this and not compare their files line by line.
- **REV-49** Before the window archives the other agents, it must name them and get a confirmation from the person.
- **REV-50** If the archive of one agent fails, the comparison must show the result for each agent.

## 6. Verification

Use a workspace with a scripted agent, so that the test controls each change of a file.

| Requirement | Procedure |
| --- | --- |
| REV-1 | Remove the read permission from a directory and open it. Repeat with a broken link. Look for the failure in the file tree. |
| REV-2 | Edit a file and do not save it. Look for the mark on the file, and on its directory after you close the directory. |
| REV-3 | Open a file of 20 MiB and a file that is one byte larger. Compare the two results. |
| REV-4 | Open a program file and an image. Make sure that no editor opens. |
| REV-5 | Open a page address with line 500 of a file that has 10 lines. Look for the message. |
| REV-6, REV-7 | Make a commit, stage a change, change a file and add a new file and an ignored file. Compare the diff with the repository. |
| REV-8 | Merge a new commit of the origin into the branch. Compare the base in the window with the newest common commit. |
| REV-9 | Rename a file, change a permission, change an image, add a link and change a nested repository. Look for the type of each change. |
| REV-10 | Make the git command fail. Look for the failure in the Changes view. |
| REV-11 | Make changes in 20 files that are together larger than the approved limit. Compare the names in the message with the files that the view does not show. |
| REV-12 | Put `U+202E` and `U+001B` into a line and into a file name. Look for a visible sign for each one. |
| REV-13 | Change a file and delay the new diff. Look for the stale mark until the new diff arrives. |
| REV-14 | Mark two files. Change one of them. Compare the two viewed marks. |
| REV-15, REV-18 | Undo a hunk. Restore the checkpoint that the window names. Compare the file with its contents before the undo. |
| REV-16 | Make the checkpoint fail. Request an undo. Make sure that the file stays the same. |
| REV-17 | Open the Changes view, let the agent change the hunk, then undo it from the view. Look for the refusal and compare the file. |
| REV-19 | Write a note on a deleted line and on an added line. Make sure that each note is at its line. |
| REV-20 | Write a note. Start the controller again and open a different browser. Look for the note. |
| REV-21 | Write a note on a line, then let the agent change the line. Look for the message and the text of the note. |
| REV-22, REV-23 | Write three notes and send them. Compare the one message in the terminal with the notes. |
| REV-24 | Write a note on a line that contains quote marks and backticks. Make sure that the quote contains the full line. |
| REV-25, REV-26 | Discard the answer to the delivery as in the procedure for DLV-11 of Delivery. Compare the marks on the notes with the queue. |
| REV-27, REV-28 | Make checkpoints before and after a turn. Compare the list and the diffs with the repository. |
| REV-29 | Make a checkpoint, a commit and a change. Request a restore. Compare the files and commits in the window with the repository. |
| REV-30 | Request a restore during a turn. Make sure that no file changes before the confirmation. |
| REV-31 | Publish a commit after a checkpoint. Request to move the branch back. Look for the refusal. |
| REV-32 | Disconnect the origin. Request to move the branch back. Look for the message before the confirmation. |
| REV-33 | Do a restore with the message on, then off. Examine the terminal of the agent. |
| REV-34 | Open the Tests view of a project without a test command. Make sure that no process starts before the person agrees. |
| REV-35 | Use a test command that prints its user, host name and capabilities. Compare them with a shell of the agent. |
| REV-36 | Use a test command that starts a process in the background and waits. After the approved time, look for the two processes. |
| REV-37 | Cause each state of table 1. Include a workspace that stops during a test run. |
| REV-38 | Use a test command that writes an empty test report and ends with exit code 1. Look for the state "failed" without a count. |
| REV-39, REV-40 | Do a test run, then change a file. Compare the record with the repository, and look for the message about older files. |
| REV-41 | Do 21 test runs. Stop the workspace. Make sure that the window shows the 20 newest ones. |
| REV-42 | Do test runs with two different commands, and one that you cancel. Make sure that the window does not compare them. |
| REV-43 | Break a test that passed, and add a new test that fails. Make sure that the two tests are in different groups. |
| REV-44 | Make more tests and output than the limits permit. Look for the message in the Tests view. |
| REV-45 | Select 100 failures with long messages and send them. Count the characters. Make sure that the message gives the number of absent failures. |
| REV-46 | Give one task to four agents. Compare the values with the page of each agent. |
| REV-47 | Disconnect the host of one agent. Make the read of the diff fail for a second agent. Look for the values that are not known. |
| REV-48 | Compare two agents that started from different commits. Look for the message. |
| REV-49 | Keep one of three agents. Make sure that the two others stay the same before the confirmation, and that their volumes stay after it. |
| REV-50 | Make one of two archive requests fail. Compare the message with the state of each agent. |

## 7. Open items

1. **The largest diff, for REV-11.**
   - Option A: 4 MiB for the full diff, with a list of the files that are absent or cut.
   - Option B: no limit for the full diff, and the window reads the diff of one file at a time.
   - Recommendation: option B when it is available, because a person can then examine each file. Option A is sufficient for the first version.
2. **Checkpoints of an undo, for REV-15.**
   SNP-43 of Snapshot keeps only the 40 newest automatic checkpoints, and SNP-44 keeps undo points and checkpoints of a person.
   The checkpoint before the undo of a hunk is in neither group.
   - Option A: it is an undo point, and Snapshot changes the definition of this term.
   - Option B: it is an automatic checkpoint, and a new one can replace it after 40 turns.
   - Recommendation: option A, because the undo of a person is a command and deletes work.
3. **A move of the branch without an answer from the origin, for REV-32.**
   - Option A: the window shows the condition, and the person decides.
   - Option B: the controller refuses the move.
   - Recommendation: option A. The undo point keeps the commits, thus the person can go back.
4. **The time limit of a test run, for REV-36.**
   - Option A: 10 minutes for all projects.
   - Option B: 10 minutes, and a project can set a value of up to 60 minutes.
   - Recommendation: option B, because the tests of a large project can take longer.
5. **The number of tests in one result, for REV-44.**
   - Option A: 500 tests, with the failed tests first, and the last 32 KiB of the output.
   - Option B: all tests, in a file that the window reads part by part.
   - Recommendation: option A. A comparison with an incomplete test report is then not possible, as section 4.8 tells.
6. **A test run that the agent cannot influence.**
   - Option A: tests run only in the workspace of the agent.
   - Option B: a person or the orchestrator can also start the tests in a new workspace with the same commit.
   - Recommendation: option A for the first version, and option B for the examination before an acceptance.
7. **Tests for the comparison, for REV-46.**
   - Option A: the person starts the tests of each agent.
   - Option B: one control in the comparison starts the tests of all its agents.
   - Recommendation: option B, because results for different commands or old files are not comparable.
