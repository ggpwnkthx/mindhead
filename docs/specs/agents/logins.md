# Logins

Domain: Agents
Identifier: LGN

## 1. Purpose

Agents use credentials to get access to services.
The controller keeps the original credentials and sends copies to the workspaces that need them.

## 2. Scope

This specification includes the storage and renewal of credentials.
It also includes the transfer of credential copies to workspaces.
For limits on network destinations, refer to EGR-12 through EGR-15 of Network access.
For the audit of the containers of a workspace, refer to ISO-21 and ISO-22 of Containers.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| link | The data connection between the controller and one supervisor. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| `tmpfs` mount | A mount that keeps temporary files in memory. |
| provider | A service with an account or a key that a harness can use. |
| login | A credential for an account, or a set of credential files for a project. |
| key | A secret value that gives a program access to a service. |
| access token | A value that gives access to an account. |
| refresh token | A value that lets a program renew an access token. |
| room | A temporary container for sign-in or renewal. |
| eligible host | A host that is online and permits logins. |
| converted ChatGPT login | A ChatGPT login in the file format of OpenCode, Pi or Crush. |
| credential | Data that gives a program access to a service. |
| API | Application programming interface. It is the set of operations that a program gives to other programs. |
| credential revision | A value that identifies a version of a login copy. |
| engine | Podman or Docker on a host. |
| terminal | The text interface that gives input to a program and shows its output. |
| model | The software that selects actions from instructions and observations. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| host login | The command `mindhead host login <name>`, with which a person opens the shared connections to a host. |
| configuration directory | The directory in which the controller keeps the settings, the logins and the keys of the person. |
| login policy | The value of a host that tells if account logins go to the workspaces on that host. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |

## 4. Concepts

### Account sign-in and keys

A person signs in to an account to get a login from the provider.
A provider can issue a separate key for use with its API.
The harness uses the API key for service requests without an account sign-in in the workspace.
A room gives a person a separate place for sign-in.
The controller also accepts an explicit import of a sign-in from a workspace.
Changes to a workspace copy do not change the original credentials by themselves.

An access token gives the harness access to an account until the token expires.
A refresh token lets a program get a new access token.
With ChatGPT, a renewal can make other copies of the refresh token unusable.
Codex reads its account file in the workspace home directory.
The workspace copy has the access token and an empty refresh field.
A converted ChatGPT login gives the same access token to one of these harnesses:

- OpenCode
- Pi
- Crush

A person or a program that gets a refresh token can renew the access for a long time.
Thus a refresh token of an account stays with the controller, and only a room gets it for a short time.
A workspace is not a room.

Some harnesses accept an account sign-in only together with the refresh token, for example Gemini CLI.
Such a harness gets no account login. It operates with an API key until its maker gives a different way.

A person can also sign in to a harness in a workspace. The harness then writes a refresh token there by itself.
After an import, the controller has the original login, and the workspace needs only the usual copy.
The files of a project login come from the person, and the controller does not know the purpose of each value in them.

### Selection and transfer

The controller selects logins for the harness and gives project logins only to the projects in their scope.
This limits which services the software in the workspace can use with the person's credentials.
For example, a GitHub login can serve Git without access to models through that login.
A host policy can prevent account and project login transfers.
The policy leaves the selection of keys available.

The controller sends login files and entries to the supervisor on the workspace host through the link.
A `login.put` request gives the complete list of logins from that controller for one workspace.
The supervisor keeps a record of the credential revisions and locations in the home directory.
This record lets the supervisor remove old copies and leave data for an unchanged credential revision in place.

The supervisor puts credential files where the harness reads them.
A rename puts the complete temporary file in place in one step.
A reader can see the old file or the complete new file.

Some harnesses read credentials from the process environment.
The controller sends these values through the link for the harness process.
The engine can show container configuration during inspection, which can expose a secret in that configuration.
A change to a login file has no effect on a token in the environment of an active process.
A change to the host policy therefore affects both login copies and active access through account tokens.

### Renewal

The controller schedules renewal before an access token expires.
It gives the original refresh token to a room separate from the workspace.
The renewal command runs in that room and gets new account credentials from the provider.
The room uses memory for its temporary files.
The controller can compare account identities and expiration times before it replaces the original credentials.
After the controller saves the new credentials, it can send new workspace copies.

## 5. Requirements

### Original credentials

- **LGN-1** The controller must keep logins in a file with mode `0600` in its configuration directory.
- **LGN-2** The controller must keep keys in a separate file with mode `0600` in its configuration directory.
- **LGN-3** The controller must store a model account from sign-in under the provider identifier.
- **LGN-4** If a workspace changes its copy of a login, the controller must not copy that change back automatically.
- **LGN-5** If a person imports a workspace sign-in, the controller must read the login files from that workspace.

### Credential copies

- **LGN-6** For Codex, the controller must set `tokens.refresh_token` to an empty string in the workspace copy of `.codex/auth.json`.
- **LGN-7** For Codex, the controller must keep the access token in `tokens.access_token` in the workspace copy of the ChatGPT login.
- **LGN-8** For a converted ChatGPT login, the controller must send the access token in the file entry for the harness.
- **LGN-9** For a converted ChatGPT login, the controller must send an empty refresh field.
- **LGN-10** For Claude Code, the controller must send the selected Claude account token in `CLAUDE_CODE_OAUTH_TOKEN`.
- **LGN-11** For Copilot CLI, the controller must use a configured `COPILOT_GITHUB_TOKEN` key before the GitHub account token.
- **LGN-12** If GitHub reports no Copilot models, the controller must not use the GitHub login for models outside Copilot CLI.
- **LGN-13** The controller must send a project login only to workspaces of the projects that the person selects.
- **LGN-14** If the controller selects the GitHub account for a harness, it must send the full GitHub token.
- **LGN-15** If a person marks a GitHub login for Git only, the controller must exclude it from model logins.
- **LGN-16** For a shared Git login, the controller must put the user name and full token in the Git credential file.
- **LGN-17** For a host with `logins: false`, the controller must exclude account logins from the environment of each new harness process.
- **LGN-18** For a host with `logins: false`, the controller must exclude account and project credentials from `login.put` requests.
- **LGN-19** For a host with `logins: false`, the controller must still select keys for the harness.
- **LGN-43** The controller must not send the refresh token of an account to a workspace.
- **LGN-44** If a harness needs the refresh token in its workspace, the controller must select only an API key for it.
- **LGN-45** If only an API key operates with a harness, each client must tell the cause before a sign-in.
- **LGN-46** After an import, the controller must replace the login in that workspace with a copy without the refresh token.

### Transfer to workspaces

- **LGN-20** The controller must try to send login files through the link before it opens the harness terminal.
- **LGN-21** After a login change, the controller must try to send the new login list through the link to each `running` workspace.
- **LGN-22** The controller must send the keys for the harness in the process environment through the workspace link.
- **LGN-23** The controller must omit harness keys and account tokens from the configuration of each workspace container.
- **LGN-24** The supervisor must install each complete login file with a rename from a temporary file with mode `0600`.
- **LGN-25** The supervisor must keep unrelated entries in a file that contains a login entry.
- **LGN-26** If all credential data for the same credential revision is still there, the supervisor must leave that data in place.
- **LGN-27** If a controller omits an earlier login from its next `login.put` request, the supervisor must remove that login copy.
- **LGN-28** On normal workspace shutdown, the supervisor must remove the login copies that it installed.
- **LGN-40** If a host changes to `logins: false`, the controller must stop its active harness processes that received account tokens.
- **LGN-42** If a host login policy changes, the controller must try to send the new login list to its `running` workspaces.

### Renewal

- **LGN-29** Every 60 seconds, the controller must do a check for accounts for which renewal is necessary.
- **LGN-30** The controller must set renewal before expiration by the lesser of 3 days and half the access token lifetime.
- **LGN-31** In one controller run, the controller must wait at least 60 minutes between scheduled renewal attempts for a login.
- **LGN-32** The controller must run renewal in a separate room.
- **LGN-33** For renewal, the controller must select the local host if it is eligible.
- **LGN-34** For renewal without an eligible local host, the controller must select the first online host that permits logins.
- **LGN-35** The controller must use `tmpfs` mounts for the home directory `/home/agent` and the work directory `/workspace` of the renewal room.
- **LGN-36** The controller must put the original refresh token in the room login file before it starts the renewal command.
- **LGN-37** If the login has an account identity, the controller must refuse renewal files for a different account.
- **LGN-38** After successful renewal, the controller must store the new login files before it sends copies to workspaces.
- **LGN-39** After a renewal try, the controller must request removal of the room.
- **LGN-41** If the new access token expires before the current access token, the controller must refuse the renewal.

## 6. Verification

### Original credentials

| Requirement | Procedure |
| --- | --- |
| LGN-1, LGN-2 | Save an account login and a key. Examine the configuration directory of the controller. Expect separate files with mode `0600`. |
| LGN-3 | Sign in to a model account. Examine the stored login. Expect the provider identifier for the account. |
| LGN-4, LGN-5 | Change a test login in a workspace. Examine the controller copy. Expect no automatic change. Import the sign-in from that workspace. Expect the controller to read the login files from that workspace. |

### Credential copies

| Requirement | Procedure |
| --- | --- |
| LGN-6, LGN-7 | Set up a ChatGPT login with an access token and a refresh token. Start Codex. Examine the workspace copy of its account file. Expect the original access token and an empty refresh field. |
| LGN-8, LGN-9 | Use the same ChatGPT login with OpenCode, Pi and Crush. Examine each harness entry. Expect its access token to match the original. Expect an empty refresh field. |
| LGN-10 | Start Claude Code with a selected Claude account. Examine the harness process environment. Expect the account token in `CLAUDE_CODE_OAUTH_TOKEN`. |
| LGN-11, LGN-12, LGN-14, LGN-15 | Configure a GitHub login and a different `COPILOT_GITHUB_TOKEN` key. Start Copilot CLI. Expect the key. Remove the key and start Copilot CLI again. Expect the full account token. Simulate a GitHub response with no Copilot models. Start a different harness that accepts GitHub logins. Expect no GitHub model login. Restore model access and mark the login for Git only. Start each harness again. Expect no GitHub model login. |
| LGN-13, LGN-16 | Share a Git login with one of two projects. Start one workspace in each project. Expect only the selected project's workspace to receive the Git credential file. Expect the user name and full token in that file. |
| LGN-43 | Set up an account of each provider with a different refresh token. Start each harness. Examine the files, the process environment and the link messages of each workspace. Expect no refresh token. |
| LGN-44, LGN-45 | Set up a Google account and an API key. Start Gemini CLI. Expect the API key and no account login. Remove the API key. Expect a refusal of the start with the cause. Start a sign-in for Gemini CLI. Expect the client to tell that only an API key operates. |
| LGN-46 | Sign in to a harness in a workspace. Import the sign-in. Examine the account file of the workspace. Expect the access token and an empty refresh field. If the harness needs the refresh token, expect no account login in the workspace. |
| LGN-17, LGN-18, LGN-19 | Configure a project login and an account login. Add a key for the harness. Set the host to `logins: false`. Start the workspace on that host. Expect no account login in the new process environment. Expect neither login in `login.put`. Expect the selected key in the process environment. |

### Transfer to workspaces

| Requirement | Procedure |
| --- | --- |
| LGN-20, LGN-22, LGN-23 | Start a workspace with a project login file and a key for the harness. Give the harness an account token in its process environment. Observe requests on the link. Examine the container configuration. Expect a login file transfer attempt before the harness terminal opens. Expect the harness key in the process environment through the link. Expect no harness key or account token in the container configuration. |
| LGN-21 | Start two workspaces that receive login files. Change a login on the controller. Expect a `login.put` transfer attempt through each link with the new login list. |
| LGN-27, LGN-40, LGN-42 | Start two workspaces on one host. Give each harness an account token in its process environment. Send login files to both workspaces. Change the host policy to `logins: false`. Expect a `login.put` transfer attempt for each workspace. Expect each supervisor to remove the omitted login copies. Expect the harness processes with the account tokens to stop. |
| LGN-24, LGN-25, LGN-26 | Start with an unrelated entry in the file for a harness login entry. Send a complete login file and a harness login entry. Observe a rename from a complete temporary file with mode `0600`. Expect the unrelated entry to remain. Repeat the transfer with the same credential revision and all credential data in place. Expect no rewrite of the credential data. |
| LGN-28 | Shut down a workspace normally after the supervisor installs login copies. Examine the home directory. Expect no login copies from that transfer. |

### Renewal

| Requirement | Procedure |
| --- | --- |
| LGN-29, LGN-30, LGN-31 | Set up accounts with access token lifetimes of 2 and 10 days. Observe the scheduled renewal times. Expect renewal times of 1 and 3 days before expiration. Observe the controller clock for successive checks. Expect 60 seconds between checks. Make a scheduled attempt fail. Keep the controller active. Expect at least 60 minutes before the next scheduled attempt for that login. |
| LGN-32, LGN-33, LGN-34, LGN-35, LGN-36 | Start renewal with an eligible local host and two eligible remote hosts. Expect a separate room on the local host. Examine the home and work mounts of the room. Expect `tmpfs`. Observe the login transfer and the renewal command. Expect the original refresh token in the room before the command starts. Repeat with the local host unavailable. Expect the room on the first eligible remote host. |
| LGN-37, LGN-41 | Return renewal files for a different account. Expect the controller to refuse the files. Repeat for the same account with a new token that expires 30 seconds before the current token. Expect the controller to refuse the renewal. |
| LGN-38, LGN-39 | Complete a renewal for a login that workspaces use. Expect the controller to save the new original before it sends copies. Expect a removal request for the room after the attempt. Repeat with a failed renewal. Expect a removal request for the room after that attempt. |
