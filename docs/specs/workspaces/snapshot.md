# Snapshot

Domain: Workspaces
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
- the location, the list, the deletion and the recovery of the saved work
- the work on a host that is lost
- the contents, the number and the restoration of checkpoints.

This specification does not include:

- the states of a workspace during a removal. Refer to Lifecycle.
- the results of engine commands. Refer to Engine results.
- the store, and the write of the removal record in one change. Refer to Store.
- the automatic start of tasks in new workspaces. Refer to Supervision.
- the transport of the data between a host and the controller. Refer to Transport.
- the permission of a person to publish a branch. Refer to Git flow. CMP-3 of Components gives the route of the push.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| store | The database in which the controller keeps its records. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| volume | A file system that the engine manages and keeps when a container stops. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| handover | The copy of the commits of one workspace into a different workspace of the same project. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| turn | The work of an agent in response to one input. |
| engine command | One call of the engine program on a host. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| repository | The git repository of the workspace, in `/workspace`. |
| working tree | The files of the repository on the disk, without the data of git. |
| index | The git data that contains the staged files. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| stash | Changes that git keeps apart from the branches. |
| hook | A program that git starts at some of its operations. |
| filter | A program that git starts to change the contents of a file during a checkout or an addition. |
| tracked file | A file that is in the index. |
| untracked file | A file in the working tree that is not in the index. |
| ignored file | A file that git does not track because of an ignore rule. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| saved work | A snapshot that is in the mirror. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| automatic checkpoint | A checkpoint that the supervisor makes before or after a turn, without a command from a person. |
| undo point | The checkpoint that the supervisor makes immediately before a restore or the undo of a change. |
| restore | The operation that makes the working tree and the index the same as in a checkpoint. |
| nested repository | A git repository in a directory of the working tree. A submodule is also a nested repository. |
| unreadable file | A file or a directory that the supervisor cannot read. |
| large file | A file that is larger than the large-file limit. |
| large-file limit | The maximum size of a file that the supervisor must save. It is 1 GB, which is 1000000000 bytes. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |
| complete snapshot | A snapshot without omitted items. |
| incomplete snapshot | A snapshot with one omitted item or more. |
| failed snapshot | An operation that did not give a snapshot. |
| snapshot run | A run of the main container only for a snapshot. The controller starts no agent in it. |
| recovery of saved work | The operation that makes a new workspace with the contents of saved work. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| record | One item in the store, with a kind and an identifier. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| data directory | The directory in which the controller keeps the mirrors. |

## 4. Concepts

### 4.1 Where the work of an agent is

An agent works in the git repository at `/workspace`. This directory is the code volume of the workspace.
The work is in these locations:

- the commits on the current branch
- the commits on other branches, and the stashes
- the index
- the working tree.

All of them are on the host, and a removal deletes them.
The work that is not in a commit is usually the newest work. No other copy of it is available.

### 4.2 The index, and the types of files

Git has three versions of a file: the version in the last commit, the version in the index and the version in the working tree.
The command `git add` copies a file from the working tree to the index. The file is then a staged file.
The command `git commit` makes a commit from the index and not from the working tree.
Thus an agent can stage a file and then change it again. The two versions are then different, and each one is work.

The supervisor finds these types of files in the working tree:

| Type | Description | In a snapshot |
| --- | --- | --- |
| Tracked file | Git knows the file from the index. The agent can change, rename or delete it. | Yes |
| Untracked file | The agent made the file, and it is not in the index. Git does not keep it. | Yes |
| Ignored file | A rule of the project, for example in `.gitignore`, tells git to ignore the file. | No, but the report names it |

Section 4.4 gives the exceptions for a large file and for an unreadable file.

Most ignored files are the output of a build or downloaded libraries. A program can make them again, and they are frequently very large.
Some ignored files are not of this type. A file with local settings, for example `.env`, is possibly the only copy.
Thus the client names the ignored files before a removal. They do not stop the removal.

### 4.3 A commit without a change to the branch or the index

A snapshot is a commit, because git can copy a commit to a different repository and can compare its contents.
The usual commands `git add` and `git commit` change the index and the branch.
The agent can be at work at the same time, and such a change can cause an error in its work.

Git can make a commit in a different way:

1. The supervisor makes a temporary copy of the index and tells git to use this copy.
2. It adds all tracked and untracked files to the copy. The files on the disk stay the same.
3. It writes the contents of the copy as a tree. A tree is the git object that lists the files of a commit.
4. It makes a commit from the tree. The last commit of the current branch is the parent of this commit.
5. It sets a git reference of Mindhead to the new commit, and deletes the temporary copy.

The branch does not move, and the index of the agent stays the same.
If there is work only in commits, the snapshot is the last commit of the branch.
Because the last commit is the parent, the snapshot also leads to all commits of the branch.

The tree of step 3 contains only one version of each file.
To keep the staged versions also, git needs a second tree from the index before step 2.
A second commit can hold this tree. The snapshot has this commit as one more parent. A stash uses the same method.

**The time of the index.** To save time, git does not read each file.
It compares the size and the time of the file with the values in the index.
If the file changed at the same moment as the index, these values can be the same although the contents are different.
Git finds this condition through the time of the index file itself, and then it reads the contents.
A copy of the index with a newer time hides the condition, and git then misses the change.

**The settings of the repository.** The agent can change the git settings of its repository.
A hook is a program that git starts at some of its operations.
A file monitor is a program that tells git which files changed.
A filter is a program that changes the contents of a file before git keeps them.
Each of these programs can cause an incorrect snapshot, if it fails, stops or gives incorrect data.

### 4.4 Items that need a separate step

The method of section 4.3 does not save each item, and git does not always report this.
The supervisor saves some of these items in a separate step. It reports the others as omitted items.

- **Nested repository with commits.** Git writes only the identifier of its last commit into the tree.
  The files and the commits are not in the tree. The identifier alone is of no use after the removal.
  Thus the supervisor makes a separate snapshot in each nested repository, with the same method.
  This snapshot has git references of its own, and the report gives them together with the path.
- **Nested repository without a commit.** Git has no identifier for it, and the command that adds the files fails.
  This failure can stop the addition of all other files. The separate snapshot also saves these files.
- **Unreadable file.** A program with a different user identifier or a changed permission can make a file unreadable.
  The command fails for this file, and this failure can also stop the addition of all other files.
  The supervisor does not change the permission, because a snapshot must not change the working tree. The file is an omitted item.
- **Unreadable directory.** Git writes a message about the directory and ends with exit code 0. The files in the directory are not in the tree.
- **Commits on other branches and stashes.** They are not parents of the snapshot. Thus a copy of the snapshot commit does not contain them.
  Each of them gets a git reference of its own in the mirror. The cost is low, because git sends only the new objects.
- **Large file.** Git can save it, but the file stays in the mirror and uses space there.
  A file above the large-file limit is an omitted item. The limit is high, because a lost file is worse than a large mirror.
- **Git LFS file.** Git LFS keeps the data of a large file outside the normal objects. The commit contains only a small pointer.
  A copy of the commits does not contain the data. The supervisor sends the data that the mirror does not have in a separate step.

Two results are thus dangerous.
In the first one, a failure looks like a repository without changes.
In the second one, git reports a success for a snapshot with absent files.
A comparison of the snapshot with the repository finds the two conditions. The exit code of git does not.

### 4.5 The mirror and the saved work

The controller has one mirror for each project, in its data directory on the machine of the person.
The mirror is a git repository without a working tree. It contains the commits of the origin of the project.
The volumes of a workspace are on the host. Thus the mirror stays available after a removal or after the loss of a host.

To save the work, the controller starts git in the main container through an engine command.
Git sends the commits that the mirror does not have. The copy is complete only when the mirror contains all of them.

Git deletes a commit that no git reference leads to. Thus the mirror needs a git reference for each saved work.
Mindhead uses names below `refs/mindhead/<workspace identifier>/`.

Table 1: The git references of saved work, below `refs/mindhead/<workspace identifier>/`

| Git reference | Contents |
| --- | --- |
| `snapshot` | The current branch, the index and the working tree |
| `branches/<branch>`, `tags/<tag>` | The other branches and tags that have commits which the mirror did not have |
| `stash/<number>` | Each stash |
| `nested/<number>/` | The same git references for one nested repository. The report gives its path. |

These names are not branches of the mirror, and the mirror does not send them to the origin of the project.

A person can get the saved work with git, the path of the mirror and the git reference:

```sh
git -C <mirror path> show --stat refs/mindhead/<workspace identifier>/snapshot
```

The removal record stays in the store after the workspace is absent.
It tells who removed the workspace, when, and the git reference of the saved work.

Saved work stays until a person deletes it. An age limit can delete the only copy of work that nobody looked at.
The mirror thus becomes larger with time. A list with the sizes shows the person what to delete.

A person does not need git to continue saved work.
A recovery of saved work makes a new workspace in the same project.
Its branch has the name of the new workspace and starts at the last commit of the saved branch.
The controller sends the commits directly into the code volume, the same as in a handover.
The files that were not in a commit come back as files without a commit. The saved work stays in the mirror.

### 4.6 The sequence of a removal

If a start is in progress, the controller ends it first. LFC-28 and LFC-43 of Lifecycle give the rules.
The removal then has this sequence:

1. The supervisor makes the snapshot and reports the omitted items.
2. The controller copies the snapshot to the mirror.
3. The controller shows the ignored files and the size of the other volumes to a person who removes the workspace.
   If the snapshot failed or is incomplete, it asks the person for a loss confirmation.
4. The workspace gets the state `removing`.
5. The controller deletes the containers, then the volumes and the network, and writes the removal record.

The agent can write files between step 1 and step 5.
Such a file is not in the snapshot, although the snapshot was complete.
After the containers stop, no process can change the repository. But the supervisor also stops then.

Only the supervisor makes a snapshot, and it runs only in the main container.
A stopped workspace has its volumes but no supervisor.
To save its work, the main container runs again for a short time. This is a snapshot run.
The supervisor does not start an agent by itself. Thus a snapshot run does not continue the work of the agent.
A workspace in `error` also gets a snapshot run, because a later start can fail when the volumes contain work.
If the main container is absent, the controller makes it again with the same volumes.
The audit applies to a snapshot run. A container that fails the audit must not run, and the snapshot then fails.

If an engine command fails after the snapshot, the workspace gets the state `error`, and a part of its volumes can be absent.
The saved work of this removal is still valid if no main container ran after it. A second removal then needs no new snapshot.

A workspace whose agent-start mark is `none` never had an agent. It has no work, and its removal needs no snapshot.
This condition and a workspace without a repository are the only cases without a snapshot or a loss confirmation.

The snapshot contains only the repository.
The home volume and the volume of the nested engine also go away. The home volume contains the conversation of the agent.
The client shows the size of these volumes before a removal, so that the person can copy something first.

### 4.7 The loss confirmation

Sometimes the controller cannot save all work, but the person wants to remove the workspace.
An example is a repository with damaged data, or a host that does not answer.
The loss confirmation is the answer of the person to a specific list of items that the removal deletes.
It is not a general permission. If the list changes, the person did not see the new items.

Force is a loss confirmation and not a different permission. An example is `mindhead rm <workspace> --force`.
A removal without force that needs a loss confirmation shows the list and stops. The same command with force is the answer to this list.
If the person did not see the present list, the controller shows it and does not accept force.
There is no other exception to the rules for a snapshot.

An agent, an orchestrator and an automatic operation cannot give this answer.
They cannot know if the work is important to the person, and the person cannot get the work back.

**A task that needs a new workspace.** A new attempt of a task replaces the old workspace.
If its snapshot fails or is incomplete, a removal needs an answer of a person, and the task can wait for hours.
Thus the old workspace stays, and the new attempt starts in a new workspace.
The person can examine the old workspace later. SUP-40 to SUP-42 of Supervision give the exception to SUP-14 for this condition.

**A host that is lost.** A person can give a loss confirmation for a host that does not answer.
The controller then cannot make a snapshot of its workspaces.
The mirror has only the commits and the snapshots that the controller copied before.
The person sees this for each workspace before the answer. Section 4.13 of Lifecycle gives the effect on the records.

### 4.8 Checkpoints and restores

A checkpoint is for a person who wants to go back to an earlier condition of the files.
An example is a turn in which the agent damaged correct work.
The supervisor makes a checkpoint with the method of section 4.3, thus with the two trees.
Each checkpoint has a number and a git reference in the repository of the workspace.
The supervisor makes it before and after each turn, and when a person tells it to do this.

There are four differences between a checkpoint and a snapshot:

- A checkpoint stays in the code volume. It is not in the mirror, and a removal deletes it.
- A workspace has many checkpoints, but only one snapshot.
- A checkpoint is for a restore in the same workspace. A snapshot is for the time after a removal.
- A checkpoint does not contain a nested repository. It is an omitted item, and a restore does not change it.

A restore has this sequence:

1. The supervisor makes an undo point.
2. It writes the staged files of the checkpoint into the index.
3. It deletes the untracked files that the checkpoint does not contain, because they came after the checkpoint.
4. It writes the files of the checkpoint into the working tree.

The branch keeps its commits, unless the person also tells the supervisor to move the branch.
Ignored files stay the same.

The undo point makes a restore safe. If the result is not correct, the person restores the undo point.
The supervisor also makes an undo point before it undoes one change of a file. REV-15 of Review gives this rule.
But the undo point is a checkpoint, and it can have omitted items.
If a restore deletes an item that the undo point does not contain, no copy of the item is available.

## 5. Requirements

### Contents of a snapshot

- **SNP-1** The supervisor must include all commits of the current branch in the snapshot.
- **SNP-2** The supervisor must include the present contents of each tracked file in the snapshot.
- **SNP-3** The supervisor must include each untracked file that is not an ignored file in the snapshot.
- **SNP-4** If the staged contents of a file are different from the working tree, the supervisor must include the two versions.
- **SNP-5** If a file and the index changed at the same time, the supervisor must include the new contents.
- **SNP-6** The supervisor must not change the branch, the index or the working tree when it makes a snapshot.
- **SNP-38** For a snapshot, the supervisor must not start a hook, a file monitor or a filter of the repository.

SNP-13 and SNP-46 give the exceptions to SNP-2, SNP-3 and SNP-4.
For a Git LFS file, the supervisor uses its own Git LFS program and not a program that the repository names.

### Report of a snapshot

- **SNP-7** The supervisor must compare each snapshot with the repository and report a complete, an incomplete or a failed snapshot.
- **SNP-8** The supervisor must give the path and the cause for each omitted item.
- **SNP-9** If the supervisor cannot save one item, it must save all the other items.
- **SNP-10** If a git command fails, the supervisor must not report that the repository has no changes.

### Special items

- **SNP-11** The supervisor must apply SNP-1 to SNP-16 and SNP-46 to each nested repository and save its files and commits.
- **SNP-45** If the supervisor cannot save a nested repository, it must report it as an omitted item.
- **SNP-12** If a snapshot has only the commit identifier of a nested repository, the supervisor must report an omitted item.
- **SNP-13** The supervisor must report each unreadable file as an omitted item.
- **SNP-14** The supervisor must save each file whose size is not more than the large-file limit.
- **SNP-46** The supervisor must report each large file as an omitted item with its size.
- **SNP-15** The supervisor must report the paths and the total size of the ignored files separately from the omitted items.
- **SNP-16** The supervisor must save each commit that only a different branch, a tag or a stash leads to.
- **SNP-47** The supervisor must save the data of each Git LFS file that the mirror does not have.

SNP-14 and SNP-46 also apply to the data of a Git LFS file.

### Conditions for a removal

SNP-18 to SNP-24, SNP-48 and SNP-49 are the conditions for transition T14 of Lifecycle.
Thus the controller has the snapshot or a loss confirmation before the workspace gets the state `removing`.
SNP-17, SNP-22 and SNP-23 also apply in the state `removing`, until the controller deletes the volumes.
If one of them needs a new snapshot or a new loss confirmation in that state and it is absent, transition T15 of Lifecycle occurs.
After a loss confirmation for a failed snapshot, there is no snapshot, and SNP-17 and SNP-23 have no effect.

- **SNP-17** If there is a snapshot, the controller must not delete a volume before the mirror contains the full snapshot.
- **SNP-18** If the snapshot failed, the controller must not delete a container or a volume without a loss confirmation.
- **SNP-19** If the snapshot is incomplete, the controller must not delete a container or a volume without a loss confirmation.
- **SNP-20** Before the controller accepts a loss confirmation, it must show the failure or all the omitted items to the person.
- **SNP-21** The controller must refuse a loss confirmation that comes from an agent, an orchestrator or an automatic operation.
- **SNP-22** If the omitted items change after a loss confirmation, the controller must get a new loss confirmation before the removal.
- **SNP-23** If the repository changes after the snapshot, the controller must make a new snapshot before it deletes a volume.
- **SNP-24** If a workspace has a repository, the controller must not remove it without a snapshot or a loss confirmation.
- **SNP-48** If the agent-start mark is `none`, the controller must continue the removal without a snapshot.
- **SNP-49** The controller must treat force for a removal as a loss confirmation and apply SNP-20 to SNP-22 to it.
- **SNP-53** Before a person removes a workspace, the client must show the paths and the total size of the ignored files.
- **SNP-54** Before a person removes a workspace, the client must show the size of each other volume of the workspace.

SNP-48 is the only exception to SNP-24. If a size is not known, ENG-29 of Engine results applies, and the removal can continue.

### Snapshot run

- **SNP-39** For the removal of a workspace in `stopped` or `error`, the controller must do a snapshot run.
- **SNP-40** In a snapshot run, the controller must not start the agent.
- **SNP-41** If the removal does not continue after a snapshot run, the controller must stop the main container again.
- **SNP-50** Before a snapshot run starts, the controller must store that the run is a snapshot run.
- **SNP-51** If a new controller finds an incomplete snapshot run, it must stop the main container of that run.
- **SNP-52** If the audit fails in a snapshot run, the controller must stop the main container and report a failed snapshot.

After SNP-51, the stored state is the same as before, and the removal needs a new request.
SNP-39 does not apply with SNP-48, or if the saved work of an earlier try is still valid. Section 4.6 gives this condition.

### Replacement of a task workspace

- **SNP-55** If the snapshot before a replacement fails or is incomplete, the controller must keep the old workspace and its volumes.
- **SNP-56** After SNP-55, the controller must one time tell the person and the orchestrator the cause, omitted items and next step.
- **SNP-57** After SNP-55, the controller must start the replacement in a new workspace without a loss confirmation.

For a replacement, an incomplete snapshot has the same effect as a failed snapshot. SUP-42 of Supervision stops the old workspace.
SNP-18 to SNP-24 apply when somebody removes the old workspace later.

### Lost host

- **SNP-58** For a lost host, the client must first show the last saved commit and its time for each workspace.
- **SNP-59** After a loss confirmation for a host, the controller must keep all git references of its workspaces in the mirror.
- **SNP-60** For a lost host, the controller must write the git references and the unsaved work in each removal record.

The client does SNP-58 before it accepts the loss confirmation.
The unsaved work is all work after the last saved commit. If the mirror has no commit of a workspace, SNP-28 applies.
SNP-21 also applies to a loss confirmation for a host.

### Location of the saved work

- **SNP-25** The controller must keep the saved work in the mirror below the git reference `refs/mindhead/<workspace identifier>/`.
- **SNP-26** After a removal, the controller must send the mirror path, the git reference and the omitted items to the client.
- **SNP-27** The controller must write the git reference and the omitted items in the removal record.
- **SNP-28** If the controller removes a workspace without saved work, it must write this fact in the removal record.
- **SNP-29** The controller must keep the old saved work of a workspace until the new saved work is in the mirror.
- **SNP-30** When a person removes a project, the controller must keep the saved work of its workspaces.
- **SNP-61** The controller must keep saved work until a person deletes it.
- **SNP-62** The client must show each saved work with its workspace, its time and its size.
- **SNP-69** On a command of a person, the controller must delete the git references of the selected saved work.
- **SNP-63** The controller must refuse a deletion of saved work by an agent, an orchestrator or an automatic operation.

### Recovery of saved work

- **SNP-64** On a command of a person, the controller must make a new workspace from saved work.
- **SNP-65** In that workspace, the supervisor must make the files, the index, the commits and the stashes the same as before.
- **SNP-66** If the recovery fails, the controller must show the cause and must not start the agent.

### Checkpoints

- **SNP-31** The supervisor must apply SNP-2 to SNP-10, SNP-12 to SNP-15, SNP-38 and SNP-46 to each checkpoint.
- **SNP-67** The supervisor must report each nested repository as an omitted item of a checkpoint.
- **SNP-32** The supervisor must show the omitted items of a checkpoint before a person restores it.
- **SNP-33** Before a restore changes a file, the supervisor must make an undo point.
- **SNP-34** If the supervisor cannot make the undo point, it must stop the restore before it changes a file.
- **SNP-35** During a restore, the supervisor must not delete or change an item that the undo point does not contain.
- **SNP-36** When a person restores the undo point, the supervisor must make the files and the index the same as before.
- **SNP-37** After a restore, the supervisor must give the path of each item that stayed the same because of SNP-35.
- **SNP-42** The supervisor must make a checkpoint before and after each turn, unless the last checkpoint has the same contents.
- **SNP-43** The supervisor must keep only the 40 newest automatic checkpoints.
- **SNP-44** The supervisor must not delete an undo point or a checkpoint that a person made.
- **SNP-68** The supervisor must keep the checkpoint before the undo of a change as an undo point.

## 6. Verification

Each procedure uses a real git repository in a temporary directory.
The procedures for the removal and for the saved work also use a controller, an engine and a mirror.
The user of the procedures must not be `root`, because `root` can read each file.

| Requirement | Procedure |
| --- | --- |
| SNP-1 | Make three commits. Make a snapshot. Make sure that the snapshot leads to the three commit identifiers. |
| SNP-2 | Change, rename and delete tracked files. Make a snapshot. Make sure that its files are the same as the working tree. |
| SNP-3 | Make new files in new directories. Make a snapshot. Make sure that it contains each new file with the same contents. |
| SNP-4 | Stage a file, then change the file. Make a snapshot. Make sure that you can read the two versions from it. |
| SNP-5 | Change a file and the index at the same moment, and keep the size of the file. Make a snapshot. Make sure that it has the new contents. |
| SNP-6 | Calculate a checksum of the branch, the index and all files before and after a snapshot. Make sure that the checksums are the same. |
| SNP-7 | Make a snapshot of a normal repository, of one with an unreadable file, and of one with damaged data. Make sure that the reports are complete, incomplete and failed. |
| SNP-8 | Put one omitted item of each type in a repository. Make a snapshot. Make sure that the report gives the path and the cause of each item. |
| SNP-9 | Put a new file adjacent to an unreadable file and to a nested repository without a commit. Make a snapshot. Make sure that it contains the new file. |
| SNP-10 | Change a file. Make a different git command fail in each of many snapshots. Make sure that no report says that the repository has no changes. |
| SNP-11 | Make a snapshot with a nested repository without a commit, one with commits, and a submodule. Make sure that you can read the files and the commits of each one from the mirror. |
| SNP-12 | Make a nested repository with one commit. Make a snapshot. If the snapshot has only the commit identifier, make sure that the report names the nested repository. |
| SNP-13 | Remove the read permission from a file and from a directory. Make a snapshot. Make sure that the report names the two items. |
| SNP-14, SNP-46 | Make a file of 1000000000 bytes and one that is one byte larger. Make a snapshot. Make sure that it contains the first file, and that the report gives the second file and its size. |
| SNP-15 | Make ignored files with a known total size. Make a snapshot. Make sure that the report gives their paths and this size, and does not name them as omitted items. |
| SNP-16 | Make a commit on a second branch, one with only a tag, and a stash. Make a snapshot. Make sure that the saved work contains the three. |
| SNP-17 | Request a removal and stop the copy to the mirror before its end. Make sure that the volumes stay. |
| SNP-18 | Make the snapshot fail. Request a removal. Make sure that the containers and the volumes stay. |
| SNP-19 | Put an unreadable file in the workspace. Request a removal. Make sure that the containers and the volumes stay. |
| SNP-20 | Request a removal with two omitted items. Make sure that the window and the command show the two items before they ask for the loss confirmation. |
| SNP-21 | Make the snapshot fail for a workspace of a task that ended. Make sure that the volumes stay until a person answers. Send a loss confirmation from an agent. Make sure that the controller refuses it. |
| SNP-22 | Give a loss confirmation, then add an unreadable file before the removal starts. Make sure that the controller asks again. |
| SNP-23 | Write a file after the snapshot and before the controller deletes the volumes. Make sure that the saved work contains the file. |
| SNP-24 | Make the snapshot fail for a workspace with a repository and for one without a repository. Request the two removals. Make sure that only the workspace without a repository goes away. Do a removal of a workspace in each stored state. Make sure that each one has a snapshot, a loss confirmation or the mark `none`. |
| SNP-25 | Remove a workspace. List the git references in the mirror. Make sure that the saved work is below `refs/mindhead/<workspace identifier>/`. |
| SNP-26 | Remove a workspace with `mindhead rm`. Make sure that you can get the files with only the path and the git reference from the answer. |
| SNP-27 | Remove a workspace with an omitted item after a loss confirmation. Start the controller again. Make sure that the removal record has the git reference and the omitted item. |
| SNP-28 | Remove a workspace after a failed snapshot and a loss confirmation. Make sure that the removal record says that there is no saved work. |
| SNP-29 | Save the work two times, and stop the second copy before its end. Make sure that the first saved work is available. |
| SNP-30 | Remove a project with its workspaces. Make sure that you can read the saved work from the mirror. |
| SNP-31, SNP-67 | Do the procedures for SNP-2 to SNP-10, SNP-12 to SNP-15 and SNP-38 with a checkpoint. Make sure that the results are the same, and that the report names each nested repository. |
| SNP-32 | Make a checkpoint of a repository with an unreadable file. Request a restore. Make sure that the client shows the omitted item before the restore starts. |
| SNP-33 | Restore a checkpoint. Make sure that the list of checkpoints has a new undo point with the files from before the restore. |
| SNP-34 | Make the undo point fail. Request a restore. Make sure that the checksums of all files stay the same. |
| SNP-35 | Make a checkpoint, then add a new file, an unreadable file and a nested repository. Restore the checkpoint. Make sure that each item that the undo point does not contain stays the same. |
| SNP-36 | Do the procedure for SNP-35, then restore the undo point. Make sure that the checksums of all files and of the index contents are the same as before. |
| SNP-37 | Do the procedure for SNP-35. Make sure that the answer gives the path of each item that the undo point does not contain. |
| SNP-38 | Put a hook, a file monitor and a filter in the repository that write a file when they start. Make a snapshot. Make sure that this file is absent and that the snapshot has the contents of the disk. |
| SNP-39, SNP-40 | Stop a workspace that has a file without a commit. Remove the workspace. Make sure that the saved work contains the file and that no agent process started. Repeat with a workspace in `error` whose later start failed, and with one whose main container is absent. |
| SNP-41 | Stop a workspace that has an unreadable file. Request a removal and give no loss confirmation. Make sure that the main container does not run and that the stored state is `stopped`. |
| SNP-42 | Let the agent change a file in a turn. Make sure that there is a checkpoint with the old contents and one with the new contents. |
| SNP-43 | Let the agent do turns that make 50 automatic checkpoints. Make sure that the list has only the 40 newest ones. |
| SNP-44 | Make a checkpoint as a person, and make an undo point with a restore. Do the procedure for SNP-43. Make sure that the two checkpoints are in the list. |
| SNP-45 | Damage the data of a nested repository. Make a snapshot. Make sure that the report names its path and the cause. |
| SNP-47 | Make a commit with a new Git LFS file. Remove the workspace. Make sure that you can get the full contents of the file from the mirror. |
| SNP-48 | Make the first start fail before the agent starts. Remove the workspace. Make sure that it goes away without a snapshot and without a question. |
| SNP-49 | Put an unreadable file in the workspace. Send a removal with force. Make sure that the client shows the file and that the volumes stay. Send the command again. Make sure that the workspace goes away. Send a removal with force from an agent. Make sure that the controller refuses it. |
| SNP-50, SNP-51 | End the controller during a snapshot run. Start a new controller. Make sure that the main container does not run, that the stored state did not change and that no agent process started. |
| SNP-52 | Make the audit fail for a workspace in `error`. Request a removal. Make sure that the main container does not run and that the controller asks for a loss confirmation. |
| SNP-53, SNP-54 | Make ignored files and a file in the home volume with known sizes. Request a removal. Make sure that the window and the command show the paths and the sizes before the volumes go away. |
| SNP-55 to SNP-57 | Make the snapshot of a task workspace fail. Request a new attempt. Make sure that the volumes of the old workspace stay, and that the task starts in a new workspace. Make sure that the person and the orchestrator get one message each. Repeat with a file above the large-file limit, which makes the snapshot incomplete. Make sure that the result is the same and that each message names the file. |
| SNP-58 to SNP-60 | Use a host with one workspace that has a commit in the mirror and one that has none. Stop the host. Give a loss confirmation for the host. Make sure that the client first shows the commit and its time, and the value "none". Make sure that the removal records have the same data and that git can read the commit. Send the loss confirmation from an agent. Make sure that the controller refuses it. |
| SNP-61, SNP-63 | Remove a workspace. Set a test clock to one year later and do the cleanup of git in the mirror. Make sure that the saved work is available. Send a deletion from an agent. Make sure that the controller refuses it. |
| SNP-62, SNP-69 | Save the work of two workspaces. Make sure that the client shows the two with time and size. Delete one. Make sure that its git references are absent and that the other one stays. |
| SNP-64, SNP-65 | Remove a workspace with commits, a staged file, a file without a commit, a stash and a nested repository. Do a recovery of its saved work. Make sure that the new workspace has the same items and that the saved work stays. |
| SNP-66 | Stop the copy during a recovery. Make sure that the client shows the cause and that no agent process starts. |
| SNP-68 | Undo a change of a file. Do the procedure for SNP-43. Make sure that the checkpoint from before the undo is in the list. |
