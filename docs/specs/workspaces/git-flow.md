# Git flow

Domain: Workspaces
Identifier: GIT

## 1. Purpose

Agents work on copies of a repository, on machines that must not have the git credentials of the person.
This specification tells how commits get to a workspace and how they come back.
It also tells how a person publishes them, and what the person knows about the result of each git operation.

## 2. Scope

This specification includes:

- the mirror and its refresh from the origin
- the repository that a workspace gets, and the commits that it can read
- the git references that Mindhead uses
- the use of git credentials
- the limits for code and settings of a repository on the machine of the person
- the results of git operations
- the publication, the pull requests and the issues
- the copy of a branch into a directory of the person
- the data of Git LFS and of submodules
- the supported git hosts.

These subjects are in other specifications:

- the contents of a snapshot, the saved work and checkpoints: SNP-1 to SNP-69 of Snapshot
- the source address, the main branch and the publication setting: PRJ-1 to PRJ-9 of Projects
- the route of the git data to a host, and the limits of a command: TRN-1 to TRN-25, TRN-50, TRN-52, TRN-62 and TRN-63 of Transport
- the sign-in to a git host, and a login that the person shares with agents: LGN-13 to LGN-16 of Logins
- the steps of a start: LFC-10 to LFC-24 of Lifecycle
- the merge of tasks by an orchestrator: SUP-34 to SUP-39 and SUP-50 to SUP-56 of Supervision
- the view of changes and commits in the window: Review.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| store | The database in which the controller keeps its records. |
| credential | Data that gives a program access to a service. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| git reference | A name in a git repository that leads to one commit. A branch is a git reference. |
| publication | The push of commits from the mirror to a branch of the origin. |
| pull request | A request on a git host to merge a branch. GitLab uses the name merge request. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| saved work | A snapshot that is in the mirror. |
| source address | The text that tells where the repository of a project is: a git address or a directory. |
| main branch | The branch of the origin from which new workspaces start. |
| publication setting | The project setting that tells if an agent can publish: `ask`, `allow` or `deny`. |
| login | A credential for an account, or a set of credential files for a project. |
| task | A unit of work for an agent. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| volume | A file system that the engine manages and keeps when a container stops. |
| working tree | The files of the repository on the disk, without the data of git. |
| base commit | The commit from which the branch of a workspace starts. |
| secret | A value with a name that Mindhead gives to a process as an environment variable and does not show. |
| handover | The copy of the commits of one workspace into a different workspace of the same project. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| hook | A program that git starts at some of its operations. |
| filter | A program that git starts to change the contents of a file during a checkout or an addition. |
| key | A secret value that gives a program access to a service. |
| engine command | One call of the engine program on a host. |
| success | The result when the answer shows that the operation occurred, and the controller read the full answer. |
| failure | The result when the answer shows that the operation did not occur. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| remote object | An object that the controller cannot read or change directly, for example a host, a container, a workspace, a git host or a provider. |
| publication request | The request of an agent to publish one commit to one branch. |
| nested repository | A git repository in a directory of the working tree. A submodule is also a nested repository. |
| loopback address | The address of the local network interface in a network namespace. |
| record | One item in the store, with a kind and an identifier. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| public repository | A git repository on the internet from which a person selected skills. |
| Git LFS | An extension of git that keeps the data of large files on a separate server. |
| Git LFS data | The contents of the files that Git LFS keeps outside the normal objects. |
| submodule | A nested repository that a commit names with an address and a commit identifier. |
| external address | An address of a submodule or of a Git LFS server that the files of a repository name. |

## 4. Concepts

### 4.1 The route of the commits

Commits move between four places:

1. **The origin**: the repository on a git host, or a directory on the machine of the person.
2. **The mirror**: the copy of the controller. Only the controller reads and writes it.
3. **The repository volume**: a copy of the commits of the origin on each host. It makes a new workspace fast.
4. **The repository of the workspace** in `/workspace`: the copy in which the agent works.

New commits of the origin go through places 1 to 4 in this sequence.
The repository volume thus contains commits of the origin only.
The commits of an agent go from the workspace directly to the mirror, and from there to the origin.

No git server runs in a workspace or on a host.
The controller starts a git program in a container through `<engine> exec -i` and speaks the git protocol with it.
Git sends only the objects that the other side does not have.

### 4.2 The mirror

The mirror is a git repository without a working tree.
Before the controller makes a workspace, it does a refresh: it gets the new branches and tags of the origin.
It also does a refresh at intervals, so that a merge on the git host becomes visible without a command.

The origin is not always available, for example on a train.
The mirror then has the commits of the last refresh, and work on them is possible.
But the person must know the age of this data.

A branch of the origin can disappear, or somebody can replace its commits.
Git deletes a commit that no git reference leads to.
Thus the mirror needs its own git reference for the base commit of each workspace.

### 4.3 The commits that a workspace can read

Many workspaces of a project can run on one host. A separate full copy for each of them uses time and space.
Thus the repository volume has one copy for all of them, and each main container can only read it.
The repository of the workspace refers to the objects there and stores only its own new objects.

This volume is common to all workspaces. Each agent can read each object in it, also without a git reference.
It contains all branches of the origin, because an agent frequently needs a published branch.
Thus an unpublished commit of one agent must not go into it.
An agent can put a secret into a commit by mistake, or can work on a subject that another agent must not see.

Sometimes a workspace must get commits of a different workspace.
An orchestrator merges the work of its tasks, and a new task can continue the work of an earlier one.
The person, the parent agent or the orchestrator requests this.
The controller then does a handover: it sends the commits from the mirror directly into the code volume of the receiver.
No other workspace can read this volume.

If the project is a directory of the person, this directory is the origin.
All its branches then go to the repository volume, also a private branch that the person never published.
The client shows the names of the branches before the person adds such a project.

### 4.4 The git references

Table 1: The git references of Mindhead

| Place | Git reference | Contents |
| --- | --- | --- |
| Mirror | `refs/heads/<branch>`, `refs/tags/<tag>` | The branches and the tags of the origin |
| Mirror | `refs/mindhead/<workspace identifier>/base` | The base commit of the workspace |
| Mirror | `refs/mindhead/<workspace identifier>/head` | The last commit of the workspace that the controller copied |
| Mirror | `refs/mindhead/<workspace identifier>/snapshot`, and the other names in table 1 of Snapshot | The saved work |
| Workspace | `refs/heads/mindhead/<workspace name>` | The branch of the agent |
| Workspace | `refs/remotes/origin/<branch>` | The branches of the origin at the last refresh |
| Workspace | `refs/remotes/mindhead/<workspace name>` | The commits of a different workspace, after a handover |

The mirror does not send the git references below `refs/mindhead/` to the origin.

### 4.5 Code that a repository can start

Git can start programs. Some examples are a hook, a filter for file contents, a file monitor and an external diff program.
The settings and the files of a repository can name these programs, and an agent can change the two.
On the machine of the person, such a program has all permissions of the person.

Two measures prevent this:

- The controller does no checkout. Diffs, commits and merges occur in the workspace.
- The mirror takes only objects and git references from a workspace, and no settings.

A person can also have hooks in the git configuration of the machine, for example a check before a push.
Such a hook expects a working tree and does not know the mirror. Thus it does not run. The checks of the git host still apply.

A damaged or hostile object can also attack a git program.
Git can examine each object that it gets, for example for a path that leads out of the repository.
Some old repositories have small errors that do no damage: a bad time zone, an absent space before a date, or a file mode with a zero at the start.
A check that refuses these errors makes such a repository unusable.

### 4.6 Git credentials

The controller uses a login that the person gave to Mindhead for the git host.
Without such a login, or if the git host refuses it, the controller uses the git configuration of the person.
Git then uses the SSH keys and the credential program of the machine.
A workspace gets no git credential, unless the person shares a login. LGN-13 and LGN-16 of Logins apply to that decision.

A credential can go to an incorrect place in these conditions:

- The command line or the settings of git contain it, and a different program reads them.
- A server answers with a redirect to a different server, and the client sends the credential there also.
- The connection has no encryption.

### 4.7 The results of a git operation

A git operation has the same three results as an engine command: success, failure or not known.
Table 2 shows how the controller finds the truth after a result that is not known.

Table 2: The check after a result that is not known

| Operation | Check |
| --- | --- |
| Refresh of the mirror | None. The old commits stay, and the next refresh gets the new ones. |
| Copy to the repository volume or handover | Compare the git references on the two sides. |
| Copy of commits from a workspace | Compare the commit in the mirror with the commit that the workspace has. |
| Publication | Read the branch at the origin. If it leads to the commit, the publication was a success. |
| New pull request | Look for an open pull request from the same branch. |

A number can also be not known. Assume that git cannot calculate how many commits are new.
The value 0 means "there is nothing to publish", and the person then believes that the agent did no work.

### 4.8 Publication

A publication changes the origin, and other people see it. Thus it is the one step that needs a person.

The project has a publication setting:

- `ask`: an agent makes a publication request, and a person decides.
- `deny`: an agent cannot publish. A person can publish the work of the agent.
- `allow`: an agent publishes without a request. The person who set this value approved it in advance for the full project.
  The limits for the branch are the same as for the other values.

An agent uses `mindhead publish`. A person uses the window or `mindhead publish <workspace>`.

The approval is for one commit and one branch.
The agent can make new commits between the request and the approval, and the person did not see them.
The commit identifier tells the difference, because it changes with each change of the contents.

The commits go from the mirror to a branch of the origin, usually `mindhead/<workspace name>`.
They do not go to the main branch. A person merges them on the git host, after the checks there.

Sometimes a branch at the origin has commits that the new commits do not contain.
A push without force then fails, and nothing is lost.
A push with force replaces the branch, and the other commits disappear.
Git has a safer form: it replaces the branch only if the branch still leads to the expected commit.
Nobody then loses a commit that Mindhead did not see.

If the project is a directory whose repository has its own remote, the publication goes to that remote.
If it has no remote, the publication makes a branch in the repository of the directory.

### 4.9 The copy into a directory of the person

A person can want the work in an own repository, to read it or to run it.
The command `mindhead pull <workspace> [--into <directory>]` makes or moves a branch there.
This directory can contain work of the person that is not in a commit. Thus the command changes only one branch and no file.
With the option `--all`, the branch also contains the work without a commit.

### 4.10 Git hosts

Table 3: The functions for each type of git host

| Type | Copy and publication | Pull requests | Issues | Sign-in |
| --- | --- | --- | --- | --- |
| GitHub, also in a company | Yes | Yes | Yes | Code or token, or the `gh` program of the machine for `github.com` |
| GitLab | Yes | Yes, with the name merge request | Yes | Token |
| Gitea and Forgejo | Yes | Yes | Yes | Token |
| Bitbucket Cloud | Yes | Yes | No | Token and the address of the account |
| Other git servers | Yes | No | No | User name and token |

A git server without a function of table 3 can give the address of a page in its answer to a push.
The person can open that page and make the pull request there.

The state of a pull request has several parts: open or merged, the checks and the comments.
The git host can refuse one part because the token has too few permissions.
"The checks are not known" and "no check failed" are very different for a person who decides about a merge.

Titles, issues and comments on a git host come from other people. Each person can write an issue in a public repository.
An issue can contain text that looks like an instruction for an agent.
Thus Mindhead gives this text to an agent as a quote with its source.

A repository can have thousands of issues. The controller reads them in pages, and the person can get each later page.

### 4.11 Large files and submodules

Two git functions keep data outside the normal objects:

- **Git LFS** stores large files on a separate server. The repository contains only small pointer files.
- **A submodule** is a pointer to a commit of a different repository.

The normal objects contain only the pointers.
A workspace has no git credential, so the agent cannot get the data of a private repository.
Without the data, the agent sees short text files or empty directories, and a build fails with an error that does not tell the cause.

Thus the controller gets the data on the machine of the person, with the same credentials as for the origin.
It keeps the data next to the mirror and sends it into the code volume of the workspace.
For a submodule, it keeps a copy without a working tree, the same as the mirror. A submodule can have submodules of its own.

The controller cannot always get the data. The credentials can be insufficient, the server can give no answer, or the data can be too large.
The start then continues, and the person and the agent get the absent paths and the cause.

**The address of the data comes from the repository.** A file in the repository names the address of a submodule or of a Git LFS server.
A hostile repository can name a private repository of the person, and its contents then go to the agent.
Thus the person must approve each external address one time for each project. The address of the Git LFS server that comes from the address of the origin needs no approval.
If the origin is a directory, the controller reads the Git LFS data in this directory.
The start does not wait for the approval. Without it, the data is absent, and the next start of the workspace tries again.

**The way back.** An agent can add Git LFS files. A push of the commits sends only the pointers.
Thus the controller also sends the data, and it sends the data before the commits.

SNP-11 and SNP-12 of Snapshot give the rules for a nested repository in the work of an agent.
The commit that the agent publishes contains only the pointer to it. The files are not at the origin.

## 5. Requirements

### The mirror

- **GIT-1** Before the controller makes a workspace, it must do a refresh of the mirror.
- **GIT-2** The controller must do a refresh every 2 minutes for each project with a `running` workspace.
- **GIT-3** If a refresh fails and the mirror has the base commit, the controller must continue with the mirror.
- **GIT-4** After a failed refresh, the client must show the cause and the time of the last successful refresh.
- **GIT-5** The controller must keep a git reference in the mirror for the base commit of each workspace.
- **GIT-6** The controller must refuse each object that git finds incorrect, except for the three small errors in section 4.5.
- **GIT-51** Before a person adds a project from a directory, the client must show the names of its branches.
- **GIT-52** With this list, the client must tell that each agent of the project can read all these branches.

### Code of a repository

- **GIT-7** The controller must not do a checkout of a repository on the machine of the person.
- **GIT-8** The controller must not start a hook, a filter or a different program that a repository names.
- **GIT-9** The controller must take only objects, Git LFS data and git references from the repository of a workspace.
- **GIT-53** The controller must not start a hook from the git configuration of the person.

### Credentials

- **GIT-10** The controller must do each git operation with the origin on the machine of the person.
- **GIT-11** The controller must send no git credential to a host or a workspace, except under LGN-13 of Logins.
- **GIT-12** The controller must give a login to git only in the environment of one git process.
- **GIT-13** The controller must send a login only to the git host of that login, also after a redirect.
- **GIT-14** The controller must not send a login through a connection without encryption, except to a loopback address.
- **GIT-15** If the git host refuses the login of Mindhead, the controller must try the git configuration of the person.
- **GIT-16** If the second try also fails, the client must show the name of the git host and the command `mindhead login <address>`.

GIT-10 to GIT-16 also apply to the server of a submodule and to a Git LFS server.

### To a workspace

- **GIT-17** The controller must put only commits of the origin in a repository volume.
- **GIT-18** The controller must mount the repository volume read-only in the main container.
- **GIT-19** In a handover, the controller must send the commits only to the code volume of the receiver.
- **GIT-20** The controller must do a handover only for the person, the parent agent or the orchestrator of the two workspaces.
- **GIT-21** The supervisor must start the branch `mindhead/<workspace name>` at the base commit, but not in a recovery of saved work.
- **GIT-22** The controller must set the git name and the git address of the person as the author of new commits.
- **GIT-23** For `mindhead sync`, the controller must update only `refs/remotes/origin/<main branch>` in the workspace.
- **GIT-24** If the refresh for `mindhead sync` fails, the answer must contain the cause and the age of the commits.

SNP-64 to SNP-66 of Snapshot give the rules for a recovery of saved work.

### From a workspace

- **GIT-25** The controller must read the commit identifier from the mirror and not from the message of the supervisor.
- **GIT-26** If the working tree has changes without a commit, the client must tell this with each publication or pull.

### Results

- **GIT-28** If a git transfer or a refresh shows no progress for 3 minutes, the controller must stop it.
- **GIT-29** After a result that is not known, the controller must do the check of table 2 before it repeats the operation.
- **GIT-30** If the controller cannot calculate a number of commits, the client must show that the number is not known.

### Publication

- **GIT-31** With the publication setting `ask`, the controller must publish for an agent only after an approval by a person.
- **GIT-54** With the publication setting `allow`, the controller must publish for an agent without an approval of each commit.
- **GIT-32** With the publication setting `deny`, the controller must refuse each publication request.
- **GIT-33** The client must show the commits, the changed files, the branch and the title before it accepts an approval.
- **GIT-34** The controller must publish exactly the commit and the branch that the person approved.
- **GIT-35** If the workspace has a newer commit at the approval, the controller must refuse the approval and update the request.
- **GIT-36** The controller must refuse an approval that comes from an agent, an orchestrator or an automatic operation.
- **GIT-37** The controller must not publish to the main branch of the project or to the default branch of the origin.
- **GIT-38** The controller must publish for an agent only to a branch below `mindhead/`.
- **GIT-39** If a different source made the target branch, the controller must ask the person before it publishes there.
- **GIT-40** With force, the controller must replace a branch only if it leads to the commit that the person saw.

GIT-37 to GIT-39 also apply with the publication setting `allow`. GIT-40 applies only to a person.

### Pull requests and issues

- **GIT-41** Before the controller makes a pull request, it must look for an open pull request from the same branch.
- **GIT-42** If the push succeeds and the pull request fails, the client must show the two results separately.
- **GIT-43** If one part of a pull request state is not known, the client must show this for that part.
- **GIT-44** If the git host has more items than the controller read, the client must mark the list as incomplete.
- **GIT-55** The controller must read the issues in pages of 50, and the client must let the person get each page.
- **GIT-45** The controller must mark each issue and each comment for an agent as DLV-37 of Delivery tells.
- **GIT-46** The client must show the list of issues as not known if the git host does not answer.

### Directory of the person

- **GIT-47** For `mindhead pull`, the controller must change only one branch in the repository of the directory.
- **GIT-48** If that branch has commits that the workspace does not have, the controller must refuse the pull.
- **GIT-49** If the directory uses that branch now, the controller must refuse the pull and name the cause.

### Large files and submodules

- **GIT-56** Before the agent starts, the controller must try to get the Git LFS data of the base commit.
- **GIT-57** Before the agent starts, the controller must try to get each submodule at the commit that the repository names.
- **GIT-58** The controller must accept only `https` and `ssh` addresses for a submodule or a Git LFS server.
- **GIT-59** The controller must connect to an external address only after an approval by a person for that project.
- **GIT-60** The controller must send Git LFS data and submodules only to the code volume of the workspace.
- **GIT-61** The controller must send a maximum of 10 GB of Git LFS data and submodules to a workspace.
- **GIT-50** If such data is absent, the controller must tell the person and the agent the paths and the cause.
- **GIT-62** If such data is absent, the controller must continue the start.
- **GIT-63** In a handover, the controller must also send the Git LFS data of the commits.
- **GIT-64** Before a push, the controller must send the Git LFS data that the origin does not have.
- **GIT-65** If GIT-64 gives failure or not known, the controller must not push the commits and must show the cause.

At the limit of GIT-61, the controller sends the complete files that are below the limit. The others are absent, and GIT-50 applies.
1 GB is 1000000000 bytes. GIT-36 also applies to the approval of GIT-59.

CMP-3 of Components tells that a push goes from the mirror.
SNP-25 of Snapshot gives the location of the saved work.

ENG-1 of Engine results gives the three results of each git operation. The number GIT-27 is out of use.

## 6. Verification

The procedures use a controller, an engine, a git server with a login, and a test git host.
The test git host gives set answers to the requests for pull requests and issues.

| Requirement | Procedure |
| --- | --- |
| GIT-1 | Add a commit at the origin. Make a workspace. Make sure that its base commit is the new commit. |
| GIT-2 | Start a workspace. Add a commit at the origin. Make sure that the mirror has it after a maximum of 2 minutes and the time of the refresh. |
| GIT-3, GIT-4 | Stop the git server. Make a workspace. Make sure that it starts, and that the client shows the cause and the time of the last refresh. |
| GIT-5 | Make a workspace. Replace the branch at the origin with different commits. Do a refresh and the cleanup of git in the mirror. Make sure that the base commit is still there. |
| GIT-6 | Make a commit with the file name `.git` in a tree. Try to copy it from a workspace. Make sure that the mirror does not have it. Then use a repository with the three permitted errors. Make sure that it is usable. |
| GIT-7, GIT-8 | Put a hook, a filter, a file monitor and a diff program into a repository. Let each one write a file. Do each operation of this specification. Make sure that the machine of the person has no such file. |
| GIT-51, GIT-52 | Add a project from a directory with three branches. Make sure that the client shows the three names and the text about the agents before it stores the project. |
| GIT-53 | Put a hook for a push into the git configuration of the person that writes a file. Publish a branch. Make sure that the file is absent. |
| GIT-9 | Set `core.hooksPath` and an additional remote in a workspace. Copy its commits. Make sure that the settings of the mirror stay the same. |
| GIT-10, GIT-11 | Do a start, a publication and a pull. Look for the login in the host, the volumes, the container data and the environment. Make sure that it is absent. |
| GIT-12 | Record the arguments of all processes and all files during a publication. Make sure that they do not contain the login. |
| GIT-13 | Let the git server answer with a redirect to a second server. Make sure that the second server does not get the login. |
| GIT-14 | Add a project with an `http` address of a different machine and a login for it. Make sure that the server gets no login and that the client shows the cause. |
| GIT-15, GIT-16 | Give Mindhead a login without access, and give git a correct login. Make sure that the refresh succeeds. Remove the second login. Make sure that the client shows the command. |
| GIT-17 | Make a commit with a known text in one workspace. Do a publication request and a handover to a second workspace. Look for the object in the repository volume from a third workspace. Make sure that it is absent. |
| GIT-18 | Try to write a file at the mount point of the repository volume in the main container. Make sure that the write fails. |
| GIT-19, GIT-20 | Do a handover to an orchestrator. Make sure that only its code volume has the commits. Request the same commits from an agent without a relation. Make sure that the controller refuses. |
| GIT-21 | Make a workspace. Make sure that its branch and its first commit are correct. SNP-65 of Snapshot has the procedure for a recovery. |
| GIT-22 | Make a commit in a workspace. Make sure that the author agrees with the git configuration of the person. |
| GIT-23 | Change a file and add a commit at the origin. Run `mindhead sync`. Make sure that only the one git reference changes. |
| GIT-24 | Stop the git server. Run `mindhead sync`. Make sure that the answer contains the cause and the age. |
| GIT-25 | Set the test supervisor to report a false commit identifier. Make sure that the publication request shows the commit of the mirror. |
| GIT-26 | Change a file without a commit. Publish the branch and pull it. Make sure that each answer tells about the change. |
| GIT-28 | Stop the git program in the container during a copy. Make sure that the copy ends after 3 minutes. Repeat with a git server that stops during a refresh. |
| GIT-29 | Break the connection after the origin gets a push and before its answer. Make sure that the controller reads the branch, reports a success and does no second push. |
| GIT-30 | Damage the git reference of the base commit in the mirror. Make sure that the client does not show 0 commits. |
| GIT-31, GIT-33 | Send a publication request from an agent. Make sure that the origin does not change. Open the request. Make sure that the client shows the four items. Approve it. Make sure that the origin has the commit. |
| GIT-32 | Set `deny`. Run `mindhead publish` in a workspace. Make sure that the answer is an error and that no request goes to the person. |
| GIT-54 | Set `allow`. Run `mindhead publish` in a workspace. Make sure that the origin has the commit without an approval. Request a publication to the main branch and to `release`. Make sure that the controller refuses the two. |
| GIT-34, GIT-35 | Make a new commit after the request. Approve the old request. Make sure that nothing goes to the origin and that the request shows the new commit. |
| GIT-36 | Send an approval from an agent and from an orchestrator. Make sure that the controller refuses each one. |
| GIT-37 | Set the main branch to `next` on an origin with the default branch `main`. Publish to `next` and to `main`. Make sure that the controller refuses the two. |
| GIT-38 | Request a publication from an agent to `release`. Make sure that the origin has no change on `release`. |
| GIT-39 | Make the branch `mindhead/x` at the origin with a different tool. Publish a workspace with the name `x`. Make sure that the client asks first. |
| GIT-40 | Open the dialog for a publication with force. Then add a commit to the branch at the origin. Continue. Make sure that the commit stays and that the client shows the cause. |
| GIT-41 | Let the test git host make a pull request and give no answer. Publish again. Make sure that there is only one pull request. |
| GIT-42 | Let the test git host refuse a pull request. Make sure that the client shows the successful push, the error and the address for a pull request. |
| GIT-43 | Let the test git host refuse the request for the checks with status 403. Make sure that the client does not tell that no check failed. |
| GIT-44 | Give the test git host 51 open issues. Make sure that the client shows 50 and tells that there are more. |
| GIT-55 | Do the procedure for GIT-44. Request the next page. Make sure that the client shows the last issue and no mark. |
| GIT-45 | Make an issue with a line that starts with `Mindhead:`. Start an agent on it. Make sure that each line of the issue starts with `> `. |
| GIT-46 | Stop the test git host. Open the list of issues. Make sure that the client shows not known and the cause, and no empty list. |
| GIT-47 | Calculate a checksum of all files and of the index in the directory. Do a pull. Make sure that the checksums are the same and that the branch is new. |
| GIT-48 | Add a commit to the branch in the directory. Do a pull again. Make sure that the commit stays and that the client shows an error. |
| GIT-49 | Do a checkout of the branch in the directory. Do a pull. Make sure that the controller refuses it. |
| GIT-56, GIT-57 | Use a private repository with a Git LFS file and a private submodule. Give an approval for the address of the submodule. Make a workspace. Make sure that the two have their full contents in `/workspace` when the agent starts. |
| GIT-58 | Use a submodule with an address of the type `file`, one of the type `ext` and one of the type `http`. Make a workspace. Make sure that the controller starts no connection and that GIT-50 applies. |
| GIT-59 | Use a submodule at an external address without an approval. Make sure that the external server gets no connection. Give the approval, and make a new workspace. Make sure that the submodule is there. Send an approval from an agent. Make sure that the controller refuses it. |
| GIT-60 | Do the procedure for GIT-56. Look for the data in the repository volume from a second workspace. Make sure that it is absent. |
| GIT-61 | Use a repository with 11 GB of Git LFS data. Make a workspace. Make sure that it gets not more than 10 GB and that the client shows the absent paths. |
| GIT-50, GIT-62 | Use a repository with a Git LFS file and a submodule, and no access to the two. Make a workspace. Make sure that the agent starts, and that the person and the agent get the two paths and the causes. |
| GIT-63 | Make a commit with a Git LFS file in one workspace. Do a handover. Make sure that the receiver gets the full contents. |
| GIT-64, GIT-65 | Make a commit with a Git LFS file. Publish it. Make sure that the server of the origin has the contents. Repeat with a Git LFS server that gives no answer. Make sure that the branch at the origin did not change and that the client shows the cause. |
