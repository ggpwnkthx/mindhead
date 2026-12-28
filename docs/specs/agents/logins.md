# Accounts, keys and renewal

Group: As-built
Identifier: LGN

## 1. Purpose

Agents use credentials to get access to services.
The controller keeps the original credentials and sends copies to the workspaces that need them.

## 2. Scope

This specification includes the storage of credentials, credential copies for workspaces and account renewal.
For access to network addresses, refer to `as-built/egress.md`.
For the audit of the containers, refer to `as-built/isolation.md`.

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

## 4. Requirements

### Credential store

- **LGN-1** The controller must keep logins in `logins.json` in its configuration directory with file mode `0600`.
- **LGN-2** The controller must keep keys in `secrets.json` in its configuration directory with file mode `0600`.
- **LGN-3** The controller must store a model account from sign-in under the provider identifier.
- **LGN-4** If a workspace changes its copy of a login, the controller must not copy that change back automatically.
- **LGN-5** If a person imports a workspace sign-in, the controller must read the login files from that workspace.

### Credential copies

- **LGN-6** For Codex, the controller must set `tokens.refresh_token` to an empty string in the workspace copy of `.codex/auth.json`.
- **LGN-7** For Codex, the controller must keep the access token in the workspace copy of the ChatGPT login.
- **LGN-8** For a converted ChatGPT login, the controller must send the access token in the file entry for the harness.
- **LGN-9** For a converted ChatGPT login, the controller must send an empty refresh field.
- **LGN-10** For Claude Code, the controller must send the selected Claude account token in `CLAUDE_CODE_OAUTH_TOKEN`.
- **LGN-11** For Copilot CLI, the controller must use a configured `COPILOT_GITHUB_TOKEN` key before the GitHub account token.
- **LGN-12** If GitHub reports no Copilot models, the controller must not use the GitHub login for models outside Copilot CLI.
- **LGN-13** The controller must send a project login only to workspaces in its project scope.
- **LGN-14** If the controller selects the GitHub account for a harness, it must send the full GitHub token.
- **LGN-15** If a person marks a GitHub login for Git only, the controller must exclude it from model logins.
- **LGN-16** For a shared Git login, the controller must put the user name and full token in the Git credential file.
- **LGN-17** For a host with `logins: false`, the controller must exclude account logins from the environment of a new harness process.
- **LGN-18** For a host with `logins: false`, the controller must exclude account and project credentials from `login.put` requests.
- **LGN-19** For a host with `logins: false`, the controller must still select keys for the harness.

### Transfer to workspaces

- **LGN-20** The controller must try to send login files through the link before it opens the harness terminal.
- **LGN-21** The controller must try to send login changes through the link to each workspace in the `running` state.
- **LGN-22** The controller must send the keys for the harness in the process environment through the workspace link.
- **LGN-23** The controller must omit harness keys from the workspace container configuration.
- **LGN-24** The supervisor must install each complete login file with a rename from a temporary file with mode `0600`.
- **LGN-25** The supervisor must keep unrelated entries in a file that contains a login entry.
- **LGN-26** If all credential data for the same revision is still there, the supervisor must leave that data in place.
- **LGN-27** If a controller omits an earlier login from its next `login.put` request, the supervisor must remove that login copy.
- **LGN-28** On normal workspace shutdown, the supervisor must remove the login copies that it installed.

### Renewal

- **LGN-29** Every 60 seconds, the controller must do a check for accounts for which renewal is necessary.
- **LGN-30** The controller must set the renewal time before expiration by the lesser of 3 days and half the token lifetime.
- **LGN-31** In one controller run, the controller must wait at least 60 minutes between scheduled renewal tries for a login.
- **LGN-32** The controller must run renewal in a separate room.
- **LGN-33** For renewal, the controller must select the local host if it is eligible.
- **LGN-34** For renewal without an eligible local host, the controller must select the first online host that permits logins.
- **LGN-35** The controller must use `tmpfs` mounts for the home and work directories of the renewal room.
- **LGN-36** The controller must put the original refresh token in the room login file before it starts the renewal command.
- **LGN-37** If the login has an account identity, the controller must refuse renewal files for a different account.
- **LGN-38** After successful renewal, the controller must store the new login files before it sends copies to workspaces.
- **LGN-39** After a renewal try, the controller must request removal of the room.

## 5. Verification

| Requirement | Test |
| --- | --- |
| LGN-1 | `tests/unit/logins.test.ts:73` |
| LGN-2 | No test |
| LGN-3 | `tests/e2e/lifecycle.test.ts:1046`, `tests/e2e/lifecycle.test.ts:1067` |
| LGN-4 | `tests/e2e/lifecycle.test.ts:1079` |
| LGN-5 | `tests/e2e/lifecycle.test.ts:1141` |
| LGN-6 | `tests/unit/logins.test.ts:23` |
| LGN-7 | `tests/unit/logins.test.ts:23` |
| LGN-8 | `tests/unit/logins.test.ts:93` |
| LGN-9 | `tests/unit/logins.test.ts:93` |
| LGN-10 | `tests/unit/logins.test.ts:108` |
| LGN-11 | `tests/unit/logins.test.ts:129` |
| LGN-12 | `tests/unit/logins.test.ts:139` |
| LGN-13 | `tests/e2e/lifecycle.test.ts:1101` |
| LGN-14 | `tests/unit/logins.test.ts:104`, `tests/unit/logins.test.ts:131` |
| LGN-15 | `tests/unit/logins.test.ts:165` |
| LGN-16 | `tests/unit/logins.test.ts:303` |
| LGN-17 | `tests/unit/logins.test.ts:122` |
| LGN-18 | `tests/e2e/lifecycle.test.ts:1087` |
| LGN-19 | `tests/unit/logins.test.ts:122` |
| LGN-20 | No test |
| LGN-21 | `tests/e2e/lifecycle.test.ts:1074` |
| LGN-22 | `tests/e2e/lifecycle.test.ts:148` |
| LGN-23 | `tests/e2e/lifecycle.test.ts:163` |
| LGN-24 | `tests/unit/logins.test.ts:331` |
| LGN-25 | `tests/unit/logins.test.ts:311` |
| LGN-26 | `tests/unit/logins.test.ts:340` |
| LGN-27 | `tests/unit/logins.test.ts:350` |
| LGN-28 | `tests/e2e/lifecycle.test.ts:1094` |
| LGN-29 | No test |
| LGN-30 | `tests/unit/logins.test.ts:48` |
| LGN-31 | No test |
| LGN-32 | `tests/e2e/lifecycle.test.ts:1074` |
| LGN-33 | No test |
| LGN-34 | No test |
| LGN-35 | No test |
| LGN-36 | `tests/e2e/lifecycle.test.ts:34`, `tests/e2e/lifecycle.test.ts:1074` |
| LGN-37 | No test |
| LGN-38 | `tests/e2e/lifecycle.test.ts:1074` |
| LGN-39 | `tests/e2e/lifecycle.test.ts:1135` |

## 6. Sources

| Requirement | Source |
| --- | --- |
| LGN-1 | `src/core/paths.ts:17`, `src/core/paths.ts:24`, `src/core/logins.ts:168`, `src/core/logins.ts:190` |
| LGN-2 | `src/core/paths.ts:17`, `src/core/paths.ts:23`, `src/core/store.ts:166`, `src/core/store.ts:196` |
| LGN-3 | `src/core/logins.ts:529` |
| LGN-4 | `src/core/logins.ts:453`, `src/core/logins.ts:600`, `src/server/api.ts:180`, `src/guest/logins.ts:33` |
| LGN-5 | `src/core/logins.ts:600`, `src/core/logins.ts:806` |
| LGN-6 | `src/core/providers.ts:53`, `src/core/providers.ts:63`, `src/core/harnesses.ts:166`, `src/core/logins.ts:111`, `src/core/logins.ts:416` |
| LGN-7 | `src/core/providers.ts:63`, `src/core/logins.ts:115`, `src/core/logins.ts:416` |
| LGN-8 | `src/core/logins.ts:119`, `src/core/logins.ts:417`, `src/core/harnesses.ts:93`, `src/core/harnesses.ts:202`, `src/core/harnesses.ts:248`, `src/core/harnesses.ts:314` |
| LGN-9 | `src/core/harnesses.ts:93`, `src/core/harnesses.ts:202`, `src/core/harnesses.ts:248`, `src/core/harnesses.ts:314`, `src/core/logins.ts:417` |
| LGN-10 | `src/core/harnesses.ts:124`, `src/core/logins.ts:316` |
| LGN-11 | `src/core/harnesses.ts:270`, `src/core/logins.ts:291`, `src/core/logins.ts:305` |
| LGN-12 | `src/core/logins.ts:291`, `src/core/logins.ts:953`, `src/core/harnesses.ts:204`, `src/core/harnesses.ts:250`, `src/core/harnesses.ts:316` |
| LGN-13 | `src/core/logins.ts:422`, `src/core/logins.ts:636` |
| LGN-14 | `src/core/logins.ts:119`, `src/core/logins.ts:316`, `src/core/harnesses.ts:204`, `src/core/harnesses.ts:250`, `src/core/harnesses.ts:270`, `src/core/harnesses.ts:316` |
| LGN-15 | `src/core/logins.ts:298`, `src/core/logins.ts:622` |
| LGN-16 | `src/core/logins.ts:425`, `src/core/forges.ts:233` |
| LGN-17 | `src/core/logins.ts:291`, `src/core/logins.ts:305`, `src/core/workspaces.ts:1046` |
| LGN-18 | `src/core/logins.ts:291`, `src/core/logins.ts:410`, `src/core/logins.ts:422`, `src/core/logins.ts:453` |
| LGN-19 | `src/core/logins.ts:291`, `src/core/logins.ts:305` |
| LGN-20 | `src/core/logins.ts:453`, `src/core/workspaces.ts:1031`, `src/core/workspaces.ts:1046` |
| LGN-21 | `src/core/logins.ts:453`, `src/core/logins.ts:458` |
| LGN-22 | `src/core/workspaces.ts:989`, `src/core/workspaces.ts:1046`, `src/guest/supervisor.ts:490` |
| LGN-23 | `src/core/workspaces.ts:539`, `src/core/workspaces.ts:1046` |
| LGN-24 | `src/guest/logins.ts:41`, `src/guest/logins.ts:105` |
| LGN-25 | `src/guest/logins.ts:121` |
| LGN-26 | `src/guest/logins.ts:41` |
| LGN-27 | `src/guest/logins.ts:33` |
| LGN-28 | `src/guest/supervisor.ts:210`, `src/guest/logins.ts:59` |
| LGN-29 | `src/core/logins.ts:225`, `src/core/logins.ts:846` |
| LGN-30 | `src/core/logins.ts:138` |
| LGN-31 | `src/core/logins.ts:846`, `src/core/logins.ts:854`, `src/core/logins.ts:906` |
| LGN-32 | `src/core/logins.ts:901`, `src/core/logins.ts:726` |
| LGN-33 | `src/core/logins.ts:663`, `src/core/logins.ts:907` |
| LGN-34 | `src/core/logins.ts:663`, `src/core/logins.ts:907` |
| LGN-35 | `src/core/logins.ts:726`, `src/core/logins.ts:735` |
| LGN-36 | `src/core/logins.ts:911`, `src/core/logins.ts:915`, `src/core/providers.ts:63` |
| LGN-37 | `src/core/logins.ts:935` |
| LGN-38 | `src/core/logins.ts:943` |
| LGN-39 | `src/core/logins.ts:929`, `src/core/logins.ts:694` |

## 7. Open items

- The controller sends the Google refresh token to Gemini CLI in the workspace. See `src/core/providers.ts:79` and `src/core/logins.ts:416`.
- A change to the host login policy can remove login files. The update does not clear account tokens from the environments of active harness processes. See `src/core/hosts.ts:78` and `src/core/logins.ts:498`.
- The controller can accept a new access token that expires less than 60 seconds before the current access token. See `src/core/logins.ts:941`.
