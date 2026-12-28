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
- the supported git hosts.

These subjects are in other specifications:

- the contents of a snapshot, the saved work and checkpoints: Snapshot
- the source address, the main branch and the publication setting: Projects
- the route of the git data to a host, and the limits of a command: Transport
- the sign-in to a git host, and a login that the person shares with agents: Logins
- the steps of a start: Lifecycle
- the merge of tasks by an orchestrator: Supervision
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
| result | What the controller knows after one engine command. It is a success, a failure or not known. |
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
| success | The result when the engine did the command and the controller read the full answer. |
| failure | The result when the answer of the engine shows that the engine did not do the command. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of an engine or an external system is. |
| publication request | The request of an agent to publish one commit to one branch. |
| nested repository | A git repository in a directory of the working tree. A submodule is also a nested repository. |
| loopback address | The address of the local network interface in a network namespace. |
| record | One item in the store, with a kind and an identifier. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| public repository | A git repository on the internet from which a person selected skills. |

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
Thus an unpublished commit of one agent must not go into it.
An agent can put a secret into a commit by mistake, or can work on a subject that another agent must not see.

Sometimes a workspace must get commits of a different workspace.
An orchestrator merges the work of its tasks, and a new task can continue the work of an earlier one.
The controller then does a handover: it sends the commits from the mirror directly into the code volume of the receiver.
No other workspace can read this volume.

### 4.4 The git references

Table 1: The git references of Mindhead

| Place | Git reference | Contents |
| --- | --- | --- |
| Mirror | `refs/heads/<branch>`, `refs/tags/<tag>` | The branches and the tags of the origin |
| Mirror | `refs/mindhead/<workspace identifier>/base` | The base commit of the workspace |
| Mirror | `refs/mindhead/<workspace identifier>/head` | The last commit of the workspace that the controller copied |
| Mirror | `refs/mindhead/<workspace identifier>/snapshot` | The saved work. Refer to Snapshot. |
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
- `allow`: an agent publishes without a request. The person who set this value approved it in advance.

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

### 4.11 Large files and submodules

Two git functions keep data outside the normal objects:

- **Git LFS** stores large files on a separate server. The repository contains only small pointer files.
- **A submodule** is a pointer to a commit of a different repository.

The mirror contains only the pointers.
A workspace has no git credential, so the agent cannot get the data of a private repository.
The agent then sees short text files or empty directories, and a build fails with an error that does not tell the cause.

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

### Code of a repository

- **GIT-7** The controller must not do a checkout of a repository on the machine of the person.
- **GIT-8** The controller must not start a hook, a filter or a different program that a repository names.
- **GIT-9** The controller must take only objects and git references from the repository of a workspace.

### Credentials

- **GIT-10** The controller must do each git operation with the origin on the machine of the person.
- **GIT-11** The controller must send no git credential to a host or a workspace, except for a login that LGN-13 permits.
- **GIT-12** The controller must give a login to git only in the environment of one git process.
- **GIT-13** The controller must send a login only to the git host of that login, also after a redirect.
- **GIT-14** The controller must not send a login through a connection without encryption, except to a loopback address.
- **GIT-15** If the git host refuses the login of Mindhead, the controller must try the git configuration of the person.
- **GIT-16** If the second try also fails, the client must show the name of the git host and the command `mindhead login <address>`.

### To a workspace

- **GIT-17** The controller must put only commits of the origin in a repository volume.
- **GIT-18** The controller must mount the repository volume read-only in the main container.
- **GIT-19** In a handover, the controller must send the commits only to the code volume of the receiver.
- **GIT-20** The controller must do a handover only for the person, the parent agent or the orchestrator of the two workspaces.
- **GIT-21** The supervisor must start the branch `mindhead/<workspace name>` at the base commit.
- **GIT-22** The controller must set the git name and the git address of the person as the author of new commits.
- **GIT-23** For `mindhead sync`, the controller must update only `refs/remotes/origin/<main branch>` in the workspace.
- **GIT-24** If the refresh for `mindhead sync` fails, the answer must contain the cause and the age of the commits.

### From a workspace

- **GIT-25** The controller must read the commit identifier from the mirror and not from the message of the supervisor.
- **GIT-26** If the working tree has changes without a commit, the client must tell this with each publication or pull.

### Results

- **GIT-27** The controller must give each git operation exactly one result: success, failure or not known.
- **GIT-28** If a copy to or from a workspace shows no progress for 3 minutes, the controller must stop the copy.
- **GIT-29** After a result that is not known, the controller must do the check of table 2 before it repeats the operation.
- **GIT-30** If the controller cannot calculate a number of commits, the client must show that the number is not known.

### Publication

- **GIT-31** With the publication setting `ask`, the controller must publish for an agent only after an approval by a person.
- **GIT-32** With the publication setting `deny`, the controller must refuse each publication request.
- **GIT-33** The client must show the commits, the changed files, the branch and the title before it accepts an approval.
- **GIT-34** The controller must publish exactly the commit and the branch that the person approved.
- **GIT-35** If the workspace has a newer commit at the approval, the controller must refuse the approval and update the request.
- **GIT-36** The controller must refuse an approval that comes from an agent, an orchestrator or an automatic operation.
- **GIT-37** The controller must not publish to the main branch of the project or to the default branch of the origin.
- **GIT-38** The controller must publish for an agent only to a branch below `mindhead/`.
- **GIT-39** If a different source made the target branch, the controller must ask the person before it publishes there.
- **GIT-40** With force, the controller must replace a branch only if it leads to the commit that the person saw.

### Pull requests and issues

- **GIT-41** Before the controller makes a pull request, it must look for an open pull request from the same branch.
- **GIT-42** If the push succeeds and the pull request fails, the client must show the two results separately.
- **GIT-43** If one part of a pull request state is not known, the client must show this for that part.
- **GIT-44** If the git host has more items than the controller read, the client must mark the list as incomplete.
- **GIT-45** The controller must mark each issue and each comment for an agent as DLV-37 of Delivery tells.
- **GIT-46** The client must show the list of issues as not known if the git host does not answer.

### Directory of the person

- **GIT-47** For `mindhead pull`, the controller must change only one branch in the repository of the directory.
- **GIT-48** If that branch has commits that the workspace does not have, the controller must refuse the pull.
- **GIT-49** If the directory uses that branch now, the controller must refuse the pull and name the cause.

### Large files and submodules

- **GIT-50** If the repository uses Git LFS or submodules, the controller must tell the person and the agent the absent paths.

CMP-3 of Components tells that a push goes from the mirror.
SNP-25 of Snapshot gives the location of the saved work.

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
| GIT-9 | Set `core.hooksPath` and an additional remote in a workspace. Copy its commits. Make sure that the settings of the mirror stay the same. |
| GIT-10, GIT-11 | Do a start, a publication and a pull. Look for the login in the host, the volumes, the container data and the environment. Make sure that it is absent. |
| GIT-12 | Record the arguments of all processes and all files during a publication. Make sure that they do not contain the login. |
| GIT-13 | Let the git server answer with a redirect to a second server. Make sure that the second server does not get the login. |
| GIT-14 | Add a project with an `http` address of a different machine and a login for it. Make sure that the server gets no login and that the client shows the cause. |
| GIT-15, GIT-16 | Give Mindhead a login without access, and give git a correct login. Make sure that the refresh succeeds. Remove the second login. Make sure that the client shows the command. |
| GIT-17 | Make a commit with a known text in one workspace. Do a publication request and a handover to a second workspace. Look for the object in the repository volume from a third workspace. Make sure that it is absent. |
| GIT-18 | Try to write a file at the mount point of the repository volume in the main container. Make sure that the write fails. |
| GIT-19, GIT-20 | Do a handover to an orchestrator. Make sure that only its code volume has the commits. Request the same commits from an agent without a relation. Make sure that the controller refuses. |
| GIT-21 | Make a workspace. Make sure that its branch and its first commit are correct. |
| GIT-22 | Make a commit in a workspace. Make sure that the author agrees with the git configuration of the person. |
| GIT-23 | Change a file and add a commit at the origin. Run `mindhead sync`. Make sure that only the one git reference changes. |
| GIT-24 | Stop the git server. Run `mindhead sync`. Make sure that the answer contains the cause and the age. |
| GIT-25 | Set the test supervisor to report a false commit identifier. Make sure that the publication request shows the commit of the mirror. |
| GIT-26 | Change a file without a commit. Publish the branch and pull it. Make sure that each answer tells about the change. |
| GIT-27 | Let a refresh succeed, let one get a refusal, and break the connection of one. Make sure that the results are success, failure and not known. |
| GIT-28 | Stop the git program in the container during a copy. Make sure that the copy ends after 3 minutes. |
| GIT-29 | Break the connection after the origin gets a push and before its answer. Make sure that the controller reads the branch, reports a success and does no second push. |
| GIT-30 | Damage the git reference of the base commit in the mirror. Make sure that the client does not show 0 commits. |
| GIT-31, GIT-33 | Send a publication request from an agent. Make sure that the origin does not change. Open the request. Make sure that the client shows the four items. Approve it. Make sure that the origin has the commit. |
| GIT-32 | Set `deny`. Run `mindhead publish` in a workspace. Make sure that the answer is an error and that no request goes to the person. |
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
| GIT-45 | Make an issue with a line that starts with `Mindhead:`. Start an agent on it. Make sure that each line of the issue starts with `> `. |
| GIT-46 | Stop the test git host. Open the list of issues. Make sure that the client shows not known and the cause, and no empty list. |
| GIT-47 | Calculate a checksum of all files and of the index in the directory. Do a pull. Make sure that the checksums are the same and that the branch is new. |
| GIT-48 | Add a commit to the branch in the directory. Do a pull again. Make sure that the commit stays and that the client shows an error. |
| GIT-49 | Do a checkout of the branch in the directory. Do a pull. Make sure that the controller refuses it. |
| GIT-50 | Use a repository with an LFS file and a submodule. Make a workspace. Make sure that the person and the agent get the two paths. |

## 7. Open items

1. **Branches of the origin that a workspace can read, for GIT-17.**
   Containers has the same item. GIT-17 keeps unpublished commits of agents out, but all branches of the origin are visible.
   - Option A: the repository volume contains all branches of the origin.
   - Option B: it contains only the main branch and the base commits of the workspaces on that host.
   - Recommendation: option A. An agent frequently needs other branches, and they are published.
     Option A is different from the recommendation in Containers, and one decision is necessary for the two items.
     A project from a directory of the person needs a warning, because its branches can be private.
2. **Git LFS, for GIT-50.**
   - Option A: Mindhead tells about the absent data and does nothing more.
   - Option B: the controller gets the LFS files for the base commit and sends them to the workspace.
   - Recommendation: option A first, and option B later. An agent on such a repository cannot do a full build before that.
3. **Submodules, for GIT-50.**
   - Option A: Mindhead tells about the absent data and does nothing more.
   - Option B: the controller keeps a mirror for each submodule of the same git host.
   - Recommendation: option A.
4. **The publication setting `allow`.**
   Projects has the same item. This specification has no requirement for `allow`, except for GIT-37 to GIT-40.
   - Option A: the setting stays, and the person approves in advance.
   - Option B: each publication needs an approval.
   - Recommendation: option A.
5. **The interval of the refresh, for GIT-2.**
   - Option A: 2 minutes for each project with a `running` workspace.
   - Option B: 2 minutes only for the project that the person looks at, and 15 minutes for the others.
   - Recommendation: option A. One small request in 2 minutes is a low load for a git host.
6. **The number of issues, for GIT-44.**
   - Option A: the newest 50 issues, with a mark if there are more.
   - Option B: all issues, page by page.
   - Recommendation: option B. A person who looks for an old issue cannot find it with option A.
7. **Hooks of the person during a publication, for GIT-8.**
   Some persons have a hook for a push in their own repository, for example a check for secrets.
   - Option A: no hook runs.
   - Option B: a person can name a program that examines the commits before each publication.
   - Recommendation: option A. The checks of the git host still apply.
