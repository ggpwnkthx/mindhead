# Snapshot before removal, and checkpoints

Group: Target
Identifier: SNP

## 1. Purpose

A removal deletes the volumes of a workspace, and with them all work that is not in a different location.
The snapshot keeps this work.
With this specification, a person knows about each item that a snapshot does not contain, before the removal deletes it.

## 2. Scope

This specification includes:

- the contents of a snapshot
- the report about the items that a snapshot does not contain
- the conditions for a removal after a snapshot
- the location of the saved work
- the contents and the restoration of a checkpoint.

This specification does not include:

- the states of a workspace during a removal: refer to `target/lifecycle.md`
- the results of engine commands: refer to `target/engine-results.md`
- the store, and the write of the removal record in one change: refer to `target/store.md`
- the automatic start of tasks in new workspaces: refer to `target/supervision.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| store | The database in which the controller keeps its records. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| volume | A file system that the engine manages and keeps when a container stops. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| engine command | One call of the engine program on a host. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| stored state | The state of a workspace in the store. Table 1 of `target/lifecycle.md` gives the values. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| repository | The git repository of the workspace, in `/workspace`. |
| working tree | The files of the repository on the disk, without the data of git. |
| index | The git data that contains the staged files. |
| stash | Changes that git keeps apart from the branches. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| saved work | A snapshot that is in the mirror. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| undo point | The checkpoint that the supervisor makes immediately before a restore. |
| nested repository | A git repository in a folder of the working tree. A submodule is also a nested repository. |
| ignored file | A file that git does not track because of an ignore rule. |
| unreadable file | A file or a folder that the supervisor cannot read. |
| large file | A file that is larger than the large-file limit. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |
| complete snapshot | A snapshot without omitted items. |
| incomplete snapshot | A snapshot with one omitted item or more. |
| failed snapshot | An operation that did not give a snapshot. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |

## 4. Requirements

### 4.1 Contents of a snapshot

- **SNP-1** The supervisor must include all commits of the current branch in the snapshot.
- **SNP-2** The supervisor must include the present contents of each tracked file in the snapshot.
- **SNP-3** The supervisor must include each untracked file that is not an ignored file in the snapshot.
- **SNP-4** If the staged contents of a file are different from the working tree, the supervisor must include the two versions.
- **SNP-5** If a file and the index changed at the same time, the supervisor must include the new contents.
- **SNP-6** The supervisor must not change the branch, the index or the working tree when it makes a snapshot.

### 4.2 Report of a snapshot

- **SNP-7** The supervisor must compare each snapshot with the repository and report a complete, an incomplete or a failed snapshot.
- **SNP-8** The supervisor must give the path and the cause for each omitted item.
- **SNP-9** If the supervisor cannot save one item, it must save all the other items.
- **SNP-10** If a git command fails, the supervisor must not report that the repository has no changes.

### 4.3 Special items

- **SNP-11** The supervisor must save the files and the commits of a nested repository, or report it as an omitted item.
- **SNP-12** If a snapshot has only the commit identifier of a nested repository, the supervisor must report an omitted item.
- **SNP-13** The supervisor must report each unreadable file as an omitted item.
- **SNP-14** The supervisor must save each large file, or report the large file as an omitted item with its size.
- **SNP-15** The supervisor must report the paths and the total size of the ignored files separately from the omitted items.
- **SNP-16** The supervisor must save the commits that are only on other branches or in a stash, or report them.

### 4.4 Conditions for a removal

SNP-18 to SNP-24 are the conditions for transition T14 of `target/lifecycle.md`.
Thus the controller has the snapshot or a loss confirmation before the workspace gets the state `removing`.
SNP-17 and SNP-23 also apply in the state `removing`, until the controller deletes the volumes.
If SNP-23 needs a new snapshot in that state and the snapshot fails, transition T15 occurs.

- **SNP-17** Before the controller deletes a volume, it must make sure that the mirror contains the full snapshot.
- **SNP-18** If the snapshot failed, the controller must not delete a container or a volume without a loss confirmation.
- **SNP-19** If the snapshot is incomplete, the controller must not delete a container or a volume without a loss confirmation.
- **SNP-20** Before the controller accepts a loss confirmation, it must show the failure or all the omitted items to the person.
- **SNP-21** The controller must refuse a loss confirmation that comes from an agent, an orchestrator or an automatic operation.
- **SNP-22** If the omitted items change after a loss confirmation, the controller must get a new loss confirmation before the removal.
- **SNP-23** If the repository changes after the snapshot, the controller must make a new snapshot before it deletes a volume.
- **SNP-24** If a workspace has a repository, the controller must not remove it without a snapshot or a loss confirmation.

### 4.5 Location of the saved work

- **SNP-25** The controller must keep the saved work in the mirror below a git reference that contains the workspace identifier.
- **SNP-26** After a removal, the controller must send the mirror path, the git reference and the omitted items to the client.
- **SNP-27** The controller must write the git reference and the omitted items in the removal record.
- **SNP-28** If the controller removes a workspace without saved work, it must write this fact in the removal record.
- **SNP-29** The controller must keep the old saved work of a workspace until the new saved work is in the mirror.
- **SNP-30** When a person removes a project, the controller must keep the saved work of its workspaces.

### 4.6 Checkpoints

- **SNP-31** The supervisor must apply SNP-2 through SNP-15 to each checkpoint.
- **SNP-32** The supervisor must show the omitted items of a checkpoint before a person restores it.
- **SNP-33** Before a restore changes a file, the supervisor must make an undo point.
- **SNP-34** If the supervisor cannot make the undo point, it must stop the restore before it changes a file.
- **SNP-35** During a restore, the supervisor must not delete or change an item that the undo point does not contain.
- **SNP-36** When a person restores the undo point, the supervisor must make the files and the index the same as before.
- **SNP-37** After a restore, the supervisor must give the path of each item that stayed the same because of SNP-35.

## 5. Verification

Each test uses a real git repository in a temporary folder.
The tests for section 4.4 and section 4.5 also use a controller and a mirror.
The user of the tests must not be `root`, because `root` can read each file.

| Requirement | Test or procedure |
| --- | --- |
| SNP-1 | Make three commits. Make a snapshot. Compare the commit identifiers. |
| SNP-2 | Change, rename and delete tracked files. Make a snapshot. Compare its files with the working tree. |
| SNP-3 | Make new files in new folders. Make a snapshot. Compare its files with the working tree. |
| SNP-4 | Stage a file, then change the file. Make a snapshot. Read the two versions from it. |
| SNP-5 | Change a file and the index at the same moment, and keep the size of the file. Make a snapshot. Compare the contents. |
| SNP-6 | Calculate a checksum of the branch, the index and all files before and after a snapshot. Compare the checksums. |
| SNP-7 | Make a snapshot of a normal repository, of one with an unreadable file, and of one with damaged data. Examine the three reports. |
| SNP-8 | Put one omitted item of each type in a repository. Compare the report with the list of items. |
| SNP-9 | Put a new file adjacent to an unreadable file and a nested repository without a commit. Make sure that the snapshot contains the new file. |
| SNP-10 | Make a different git command fail in each of many snapshots. Examine each report. |
| SNP-11 | Do the test with a nested repository without a commit, one with commits, and a submodule. Compare the snapshot and the report. |
| SNP-12 | Make a nested repository with one commit. If the snapshot has only its commit identifier, make sure that the report names it. |
| SNP-13 | Remove the read permission from a file and from a folder. Examine the report. |
| SNP-14 | Make a file that is one byte larger than the large-file limit. Examine the snapshot and the report. |
| SNP-15 | Make ignored files with a known total size. Compare the report with this size. |
| SNP-16 | Make a commit on a second branch and a stash. Examine the snapshot and the report. |
| SNP-17 | Stop the copy to the mirror before its end. Make sure that the volumes stay. |
| SNP-18 | Make the snapshot fail. Request a removal. Make sure that the containers and the volumes stay. |
| SNP-19 | Put an unreadable file in the workspace. Request a removal. Make sure that the containers and the volumes stay. |
| SNP-20 | Request a removal with two omitted items. Make sure that the window and the command show the two items. |
| SNP-21 | Make the snapshot fail for a workspace of a dropped task. Make sure that the volumes stay until a person answers. |
| SNP-22 | Give a loss confirmation, then add an unreadable file before the removal starts. Make sure that the controller asks again. |
| SNP-23 | Write a file after the snapshot and before the controller deletes the volumes. Make sure that the saved work contains the file. |
| SNP-24 | Request a removal of a workspace without a repository and of one with a repository. Compare the two results. |
| SNP-25 | Remove a workspace. List the git references in the mirror. |
| SNP-26 | Remove a workspace with `mindhead rm`. Get the files with only the path and the reference from the answer. |
| SNP-27 | Remove a workspace after a loss confirmation. Examine the removal record after a restart of the controller. |
| SNP-28 | Remove a workspace after a failed snapshot and a loss confirmation. Examine the removal record. |
| SNP-29 | Save the work two times, and stop the second copy before its end. Make sure that the first saved work is available. |
| SNP-30 | Remove a project with its workspaces. Read the saved work from the mirror. |
| SNP-31 | Do the tests for SNP-2 through SNP-15 with a checkpoint. |
| SNP-32 | Make a checkpoint with a nested repository. Examine the plan of the restore. |
| SNP-33 | Restore a checkpoint. Make sure that the list has a new undo point. |
| SNP-34 | Make the undo point fail. Request a restore. Compare the checksums of all files. |
| SNP-35 | Make a checkpoint, then add a new file, an unreadable file and a nested repository. Restore the checkpoint. Compare the last two items. |
| SNP-36 | Do the test for SNP-35, then restore the undo point. Compare the checksums of all files and the index. |
| SNP-37 | Do the test for SNP-35. Examine the list of paths in the answer. |

## 6. Present behavior

The descriptions below agree with the code at commit `aaf803a`.
Tests with git 2.53.0 in temporary repositories showed the results in section 6.1 and section 6.2.

### 6.1 Snapshot

- The supervisor stages all files in a copy of the index, with `git add -A` (`src/guest/repo.ts:121`).
  The snapshot uses this function (`src/guest/repo.ts:254`), and the function ignores a failure.
- One unreadable file or one nested repository without a commit makes `git add -A` fail for all files.
  The copy of the index then has no new contents, and the snapshot reports that nothing changed.
  The removal continues and deletes the volumes (`src/core/workspaces.ts:1497`).
- For an unreadable folder, `git add -A` gives only a message and exit code 0.
  The snapshot then has no files from this folder, and no message tells the person.
- A nested repository with commits becomes a commit identifier in the snapshot.
  The snapshot does not contain its files, and no message tells the person.
- The snapshot contains only the files of the working tree.
  It loses staged contents that are different from the working tree.
- The controller gets only `HEAD` and the snapshot (`src/core/workspaces.ts:1348`).
  Commits on other branches and stashes disappear with the volume.
- The agent can write files after the snapshot, because the controller stops the containers later (`src/core/workspaces.ts:1493`).
- If the snapshot fails and the request has no `force`, the workspace stays (`src/core/workspaces.ts:1482`).
  For a workspace that a task does not use now, the controller then tries again with `force` (`src/core/orchestrators.ts:557`).
  Thus an automatic operation deletes work that the controller did not save.

### 6.2 Checkpoints

- A checkpoint also ignores the failure of `git add -A` (`src/guest/checkpoints.ts:93`).
- A restore deletes each untracked file that the checkpoint does not contain (`src/guest/checkpoints.ts:250`).
  The undo point has the same defect, and thus it does not contain these files.
  In the test, a restore deleted a new file, and the undo point did not bring it back.
  In a second test, the restore also deleted the unreadable file.

### 6.3 Properties to keep

- The supervisor uses a copy of the index and keeps its timestamps (`src/guest/repo.ts:109`).
  The branch, the index and the files stay the same, and git finds a change from the same moment.
- The supervisor makes an undo point before each restore (`src/guest/checkpoints.ts:237`).
- A checkpoint contains the staged files separately (`src/guest/checkpoints.ts:92`).
- The saved work has the reference `refs/mindhead/<id>/snapshot` in the mirror (`src/core/repos.ts:214`).
- The removal record contains this reference (`src/core/workspaces.ts:1508`).

## 7. Open items

1. **Nested repositories (SNP-11).**
   Option A: the snapshot contains the files and the commits of each nested repository.
   Option B: the snapshot contains only the files.
   Option C: the report names the nested repository, and the person decides.
   The recommendation is option A, with option C if the supervisor cannot read the nested repository.
2. **Ignored files (SNP-15).**
   Option A: the report names them, and the removal continues.
   Option B: the snapshot contains the ignored files below a size limit.
   Option C: the removal waits for a loss confirmation.
   The recommendation is option A, because most ignored files are the output of a build.
   A file like `.env` is an exception, and the report makes it visible.
3. **Large files (SNP-14).**
   Option A: there is no limit, and the snapshot contains each file.
   Option B: the limit is 100 megabytes, and a larger file is an omitted item.
   Option C: the limit is 1 gigabyte, and a larger file is an omitted item.
   The recommendation is option C, because a lost file is worse than a large mirror.
4. **Unreadable files (SNP-13).**
   Option A: the supervisor only reports the file.
   Option B: the supervisor first tries to get the read permission, if the agent owns the file.
   The recommendation is option A, because option B changes the working tree.
5. **Other branches and stashes (SNP-16).**
   Option A: the snapshot contains them.
   Option B: the report names them as omitted items.
   The recommendation is option A, because git can copy them at a low cost.
6. **Removal without a person (SNP-21).**
   When the snapshot fails after a task ends, the workspace stays until a person answers.
   Option A: the task waits for the person.
   Option B: the task continues in a new workspace, and the old workspace stays.
   The recommendation is option B, because one failure then does not stop the other work.
7. **Time for which the mirror keeps saved work (SNP-25).**
   Option A: the mirror keeps it until a person deletes it. This is the present behavior.
   Option B: the controller deletes it after 90 days.
   The recommendation is option A, with a list that shows the size of the saved work.
8. **Work in other volumes.**
   The home folder and the nested engine have their own volumes, and a removal deletes them also.
   Option A: the snapshot does not include them, and the documentation says this.
   Option B: the report names the size of these volumes before a removal.
   The recommendation is option B.
9. **Recovery of saved work.**
   Option A: a person uses git with the path and the reference from SNP-26.
   Option B: a command makes a new workspace from the saved work.
   The recommendation is option B, because it does not need knowledge of git.
