# M3-S13 Remote host over SSH

Milestone: M3 agent
Sprint: M3-S13
Depends on: M3-S12
Requirements: HST 34-38, 61-66; TRN 3, 8-20, 51-55, 62-63; SNP 58-60
Specifications: docs/specs/hosts/hosts.md, docs/specs/hosts/transport.md, docs/specs/workspaces/snapshot.md
Tasks: 14
New dependencies: none

## Goal

The controller operates the engine of a remote machine through the `ssh` program of the person, with shared connections.
A person signs in with `mindhead host login` when the machine asks a question.
A person can confirm that a host is lost, and the work that the mirror has stays.

## Prerequisites

The machine needs the program `sshd` of the package `openssh-server`. No SSH service must run.
The third command looks for the names of earlier sprints that the cards of this sprint use.
If it prints a name, a person corrects the name in this file before the first task.

```sh
bun run check
ssh -V && test -x /usr/sbin/sshd && echo sshd
for n in runHostCommand runEngineCommand examineHost openLink forgetWorkspacesOfLostHost removalEffect effectIdentifier adoptWorkspace saveWork forEachTarget runProgram listenOnFreePort pathInside resolveDirectories runWithAnswer; do grep -rqE "export (async )?(function|const) $n\b" src || echo "missing $n"; done
sh scripts/demo/m3.sh podman@local
```

Expected: exit code 0; a version line and `sshd`; the third command prints nothing; `M3 DEMO PASSED`.

## Deliveries

- D1: The controller runs engine commands on a host with SSH settings through `ssh`, with the targets and options of TRN-8 to TRN-14 (M3-S13-T02, M3-S13-T03).
- D2: The SSH connections are shared in slots with the rules of TRN-15 to TRN-20, TRN-51 to TRN-55, TRN-62 and TRN-63 (M3-S13-T04, M3-S13-T05, M3-S13-T06, M3-S13-T07, M3-S13-T08).
- D3: `mindhead host login` opens the slots, and a refused login shows that command (M3-S13-T08, M3-S13-T09).
- D4: A lost host is confirmed only by a person, and the work that the mirror has stays (M3-S13-T10, M3-S13-T11, M3-S13-T12).
- D5: The end-to-end suite passes with the SSH test target of conventions.md in `MINDHEAD_E2E_HOSTS` (M3-S13-T01, M3-S13-T13).

## Tasks

### M3-S13-T01 Start an SSH server for the tests

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md section 6.4
- Files: create `scripts/e2e/sshd-start.sh`; create `scripts/e2e/sshd-stop.sh`; create `tests/e2e/sshd-scripts.test.ts`; change `src/testing/e2e-target.ts`

**Goal.** Two scripts start and end an SSH server without privileges on the local machine, so that the same machine is also a remote host for the tests.

**Steps**
1. `sshd-start.sh` makes the directory `$XDG_RUNTIME_DIR/mindhead-e2e-sshd`, or `/tmp/mindhead-e2e-sshd-<user id>` if the variable is absent, with the mode `0700`. The variables `MINDHEAD_E2E_SSHD_DIR` and `MINDHEAD_E2E_SSHD_PORT` replace the directory and the port 2222. If a server of this directory runs, the script prints its entry again and ends.
2. It makes a host key and a client key with `ssh-keygen -t ed25519 -N ''`, and an `authorized_keys` file with the client key.
3. It writes an `sshd_config` with `ListenAddress 127.0.0.1`, `Port 2222`, the `HostKey`, `AuthorizedKeysFile`, `PidFile`, `UsePAM no`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `StrictModes no` and `MaxSessions 10`. It starts `/usr/sbin/sshd -f <file>`.
4. It writes a client configuration `ssh_config` in the directory: `Host 127.0.0.1`, `Port 2222`, `IdentityFile`, `IdentitiesOnly yes`, and `UserKnownHostsFile` with the host key from step 2. It never writes into `~/.ssh`.
5. It waits until the port answers, for a maximum of 10 seconds, and prints one line: `podman@ssh://<user>@127.0.0.1:2222`. A failure prints the log of the server on standard error and exits with 1.
6. `sshd-stop.sh` ends the server by its process file and each connection process of it, waits for their end, and deletes the directory.
7. In `src/testing/e2e-target.ts`, accept entries of the form `<engine>@ssh://<user>@<host>[:<port>]`. For such a target, put a directory with a program `ssh` first into `PATH`. This program calls the real `ssh` with `-F <directory>/ssh_config` and then the given arguments. The product code thus has no option for tests.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the start script prints an entry that works` | `tests/e2e/sshd-scripts.test.ts` | After the start, `ssh -F <dir>/ssh_config 127.0.0.1 echo ok` prints `ok`. |
| `a second start gives the same entry` | same | The second call prints the same line, and one server runs. |
| `the stop script leaves nothing` | same | After the stop, the port refuses a connection and the directory is absent. |
| `forEachTarget reads an SSH entry` | same | The entry gives the engine, the user, the host `127.0.0.1` and the port 2222. A bad entry throws with its text. |

**Acceptance**

```sh
bun test tests/e2e/sshd-scripts.test.ts
sh scripts/e2e/sshd-start.sh && sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: `4 pass`, `0 fail`; one line that starts with `podman@ssh://`; exit code 0.

**Done when**
- [ ] No file of the scripts is in the home directory of the user.
- [ ] The keys are made at each start and are not in the build tree.

**Common mistakes.** If `/usr/sbin/sshd` is absent, the test fails with the name of the package `openssh-server`. It does not skip. The test uses its own directory and a free port, so that it does not end a server that a person started.

### M3-S13-T02 Run an engine command through ssh

- Size: medium
- Depends on: M3-S13-T01
- Implements: TRN-3, TRN-9, TRN-10, TRN-11, TRN-12, TRN-13, TRN-15
- Read: docs/specs/hosts/transport.md section 4 "The route to a host", "SSH without questions" and "SSH functions that are off"
- Files: create `src/controller/transport/ssh-arguments.ts`; create `src/controller/transport/ssh-arguments.test.ts`; create `src/testing/fake-ssh.ts`; create `src/testing/fake-ssh.test.ts`; change `src/controller/transport/host-command.ts`; create `tests/e2e/ssh.test.ts`

**Goal.** A host with SSH settings gets each engine command through the `ssh` program with the correct options.

**Steps**
1. In `ssh-arguments.ts`, export `type SshSettings = { target: string; port?: number; identityFile?: string }` and `sshArguments(ssh: SshSettings, controlPath: string, mode: "batch" | "login"): string[]`. The function is pure.
2. It returns, in this sequence: `-o BatchMode=yes` (only for `batch`), `-o ConnectTimeout=10`, `-o ServerAliveInterval=15`, `-o ServerAliveCountMax=3`, `-o ForwardAgent=no`, `-o ForwardX11=no`, `-o ClearAllForwardings=yes`, `-o PermitLocalCommand=no`, `-o ControlMaster=auto`, `-o ControlPersist=600`, `-o ControlPath=<controlPath>`, `-p <port>` and `-i <identityFile>` if they have values, `--`, `<target>`.
3. In `runHostCommand` (M1-S1), if the host has SSH settings, start `ssh` with these arguments and one more word: the command line that the quote function of TRN-7 (M1-S1) makes from the words. Add `-T`. Give the standard input of the command to `ssh`.
4. Exit code 255 of `ssh` gives `unknown("connection_lost", ...)`, or `failure("host-refused", ...)` for `Permission denied` and `Host key verification failed`. Each other exit code comes from the remote command and has the same meaning as on the local host.
5. Use the control path `<control socket directory>/t02` for now. T04 and T05 replace it.
6. `src/testing/fake-ssh.ts` makes a directory with a program `ssh`. It appends its arguments as one JSON line to a log file. A rule file selects its action: answer with a text and an exit code, refuse with `Permission denied`, or give no answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-3: only a host with SSH settings uses ssh` | `src/controller/transport/ssh-arguments.test.ts` | One command to a remote and one to the local host. The log of the stand-in has one line. |
| `TRN-9 TRN-10 TRN-11 TRN-12 TRN-13 TRN-15: the options are complete` | same | The line has each option of step 2, and `--` comes immediately before the target. |
| `TRN-3: a lost connection is unknown and a refusal is a failure` | same | Exit code 255 with `Connection reset` gives `unknown`. With `Permission denied` it gives `failure` `host-refused`. Exit code 1 of the remote command is not a connection fault. |
| `TRN-3: the stand-in records, answers, refuses and hangs` | `src/testing/fake-ssh.test.ts` | Each action of step 6. |
| `TRN-3: the engine of the remote host answers through ssh` | `tests/e2e/ssh.test.ts` | With the server of `scripts/e2e/sshd-start.sh`, `podman version` through `runHostCommand` gives `success` with a version. |

**Acceptance**

```sh
bun test src/controller/transport/ssh-arguments.test.ts src/testing/fake-ssh.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ssh` is started at one place of the controller, and `sshArguments` is the only place with its options.
- [ ] `tests/e2e/ssh.test.ts` starts and stops its own server with `MINDHEAD_E2E_SSHD_DIR` and `MINDHEAD_E2E_SSHD_PORT`, so that it passes alone and beside the SSH test target.

**Common mistakes.** The first `ssh` process becomes the shared connection and can keep standard error open. Take the result when the process ends, not when the output closes.

### M3-S13-T03 Refuse bad targets and unknown host keys

- Size: small
- Depends on: M3-S13-T02
- Implements: TRN-8, TRN-14
- Read: docs/specs/hosts/transport.md section 4 "SSH without questions", the last two paragraphs
- Files: change `src/controller/transport/ssh-arguments.ts`; change `src/controller/transport/ssh-arguments.test.ts`; change `src/controller/hosts/` (the addition of a host); change `tests/e2e/ssh.test.ts`

**Goal.** A target cannot become an option of `ssh`, and only the person accepts a host key.

**Steps**
1. Export `parseSshTarget(text: string): Outcome<string, "bad_target">` with the pattern of TRN-8: `^[A-Za-z0-9_][A-Za-z0-9_.@:%[\]-]*$`. Use no flag, so that `$` means the end of the text and a text with a line break does not match.
2. Call it in the addition of a host (M1-S2, `host.add`) before the store write, and again in `runHostCommand` before the start of `ssh`. A record with a bad target gives `failure("bad_target", ...)` and starts no process.
3. Make sure that `sshArguments` has no option with `HostKey`, `KnownHosts`, `StrictHostKeyChecking` or `UpdateHostKeys`.
4. For `Host key verification failed`, the message has the `ssh` command that shows the key (HST-9), with the port and the identity file of the host. It does not have an option that accepts the key.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-8: bad targets are refused and start no ssh` | `src/controller/transport/ssh-arguments.test.ts` | `-oProxyCommand=x`, `a b`, `x;y`, `$(id)`, an empty text and `a` with a line break give `failure`. The log of the stand-in is empty. `user@host.example`, `[::1]` after a user name and an alias give `success`. |
| `TRN-14: no argument changes the host key settings` | same | The recorded line has none of the four names of step 3. |
| `TRN-14: an unknown host key is not accepted` | `tests/e2e/ssh.test.ts` | A connection to the test server with an empty known hosts file gives `failure` `host-refused`, and the file is still empty. |

**Acceptance**

```sh
bun test src/controller/transport/ssh-arguments.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The pattern of TRN-8 is in one constant.
- [ ] `[::1]` alone is refused, because the pattern does not permit `[` as the first character.

### M3-S13-T04 Protect the directory of the control sockets

- Size: small
- Depends on: M3-S13-T03
- Implements: TRN-54, TRN-55
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections", the last paragraph
- Files: create `src/controller/transport/control-directory.ts`; create `src/controller/transport/control-directory.test.ts`; change `src/controller/transport/host-command.ts`

**Goal.** Only the account of the controller can open the control sockets, and `ssh` does not start if the directory is not safe.

**Steps**
1. In `control-directory.ts`, export `openControlDirectory(path: string, userId: number): Promise<Outcome<string, "symbolic_link" | "wrong_owner" | "wrong_mode" | "not_a_directory" | "no_permission">>`. The path is `controlSockets` of `resolveDirectories` (`src/controller/installation/directories.ts`).
2. If the path is absent, make it with `mkdir` and the mode `0700`. Do not use `recursive` for the last part, because a directory that somebody makes at the same moment must then be examined.
3. Read the path with `lstat`, not with `stat`. A symbolic link gives `failure("symbolic_link", ...)`. An owner other than `userId` gives `failure("wrong_owner", ...)`.
4. If the owner is correct and the mode permits a group or other accounts, set the mode to `0700` and read it again. If it is still not `0700`, give `failure("wrong_mode", ...)`.
5. In `runHostCommand`, call this function before each start of `ssh`. Continue only on `success`. The error names the directory and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-54: the directory has the mode 0700 and the owner of the controller` | `src/controller/transport/control-directory.test.ts` | A new directory has the mode `0700`. A directory with the mode `0755` gets `0700`. |
| `TRN-55: a symbolic link stops ssh` | same | The path is a link to a directory of the same account. The command gives `failure`, and the log of the `ssh` stand-in is empty. |
| `TRN-55: a different owner stops ssh` | same | The test calls the function with a `userId` that is not the owner. The result is `failure` `wrong_owner`, and no `ssh` starts. |

**Acceptance**

```sh
bun test src/controller/transport/control-directory.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller never deletes a directory that it did not make.
- [ ] The check runs before each `ssh` process and not only at the start of the controller.

### M3-S13-T05 Give each connection its slot

- Size: medium
- Depends on: M3-S13-T04
- Implements: TRN-16, TRN-17, TRN-18
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections" with the table of slots
- Files: create `src/controller/transport/slots.ts`; create `src/controller/transport/slots.test.ts`; change `src/controller/transport/host-command.ts`; change the link module of `src/controller/transport/`; change `tests/e2e/ssh.test.ts`

**Goal.** Commands use slot 0, links use the slots from 1 on, and each combination of target, port, identity file and slot has its own control socket.

**Steps**
1. In `slots.ts`, export `slotForSession(session: number | null): number`. `null` gives 0. A number `n` gives `1 + floor(n / 8)`. The constant is `LINKS_PER_SLOT = 8 // TRN-18`.
2. Export `controlPath(directory: string, ssh: SshSettings, slot: number): string`. The file name is the first 32 hexadecimal digits of the SHA-256 of the JSON array `[target, port ?? null, identityFile ?? null, slot]`.
3. Refuse a control path above 90 bytes with a clear message. `ssh` adds up to 17 characters while it makes the socket, and the limit of the system is 108 bytes.
4. Export `class SessionNumbers` with `take(hostId: string): number`, which gives the lowest free number of that host, and `release(hostId: string, session: number): void`.
5. `runHostCommand` gets the optional field `session: number`. Commands without it use slot 0.
6. The link (M2-S5) takes a number when it starts its `ssh` process for a remote host and gives it back when that process ended, also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-16: a different target, port or identity file has a different socket` | `src/controller/transport/slots.test.ts` | Four hosts that differ in one value each give four `ControlPath` values in the log of the `ssh` stand-in. |
| `TRN-17 TRN-18: the links 0, 7 and 8 and a command use three sockets` | same | The links 0 and 7 have the same `ControlPath`. The link 8 and a command without a number have two other values. |
| `TRN-18: a new link gets the lowest free number` | same | Take 0, 1, 2, release 1, take again: the result is 1. |
| `TRN-17: more than 10 sessions operate on the test server` | `tests/e2e/ssh.test.ts` | Open 9 long commands with the numbers 0 to 8 and 7 commands without a number at the same time. All give `success`, and two link slots have a socket. |

**Acceptance**

```sh
bun test src/controller/transport/slots.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The temporary control path of T02 is absent.
- [ ] A link that ends always releases its number one time.

### M3-S13-T06 Limit the collected commands of a host

- Size: medium
- Depends on: M3-S13-T05
- Implements: TRN-19, TRN-51, TRN-52, TRN-53
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections", the paragraphs about the wait
- Files: create `src/controller/transport/wait-queue.ts`; create `src/controller/transport/wait-queue.test.ts`; change `src/controller/transport/host-command.ts`

**Goal.** A maximum of 7 collected commands runs on slot 0 of a host, and a command that waits has a known end.

**Steps**
1. In `wait-queue.ts`, export `class WaitQueue` with the constructor `(limit: number, waitLimitMs: number, clock: Clock)` and `run<T>(work: () => Promise<Outcome<T>>, signal?: AbortSignal): Promise<Outcome<T>>`.
2. If fewer than `limit` works run, start the new one at once. Else it waits, in the sequence of the calls.
3. After `waitLimitMs`, end the wait with `failure("host-no-answer", ...)`. The message says that 7 commands run on the host. The command was not sent, thus the result is a known failure and not `unknown`.
4. If the signal aborts during the wait, end the wait immediately with `failure("cancelled", ...)`.
5. After steps 3 and 4, never start the work (TRN-53).
6. Export the constants `COLLECTED_LIMIT = 7 // TRN-19` and `COLLECTED_WAIT_MS = 30000 // TRN-51`. In `runHostCommand`, use one queue for each remote host identifier. The time limit of the command starts when its process starts, not during the wait.
7. Commands of the host examination use the same queue. The local host uses no queue.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-19: only 7 collected commands run at the same time` | `src/controller/transport/wait-queue.test.ts` | The `ssh` stand-in gives no answer. After 8 commands and one host examination between them, its log has 7 lines. |
| `TRN-51 TRN-53: command 8 ends after 30 seconds and does not start later` | same | The test clock moves 30000 ms. Command 8 gives `failure` `host-no-answer`. When command 1 ends, no new process starts. |
| `TRN-52 TRN-53: a cancelled command gives its result immediately` | same | The abort of command 8 gives a result without a move of the clock, and no process starts later. |
| `TRN-19: the next command starts when one ends` | same | Command 1 ends. Command 8 starts, and its time limit counts from this moment. |
| `TRN-19: two hosts have separate limits` | same | 7 commands on the first host do not delay a command on the second host. |

**Acceptance**

```sh
bun test src/controller/transport/wait-queue.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `WaitQueue` starts no process itself and has no name of `ssh`.
- [ ] A work that throws or gives `unknown` also frees its place.

### M3-S13-T07 Limit the git transfers of a host

- Size: small
- Depends on: M3-S13-T06
- Implements: TRN-62, TRN-63
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections", the paragraphs about git transfers
- Files: change `src/controller/transport/wait-queue.ts`; change `src/controller/transport/host-command.ts`; create `src/controller/transport/git-transfer.test.ts`

**Goal.** A maximum of 3 git transfers uses slot 0 of a host, and long transfers do not delay the short commands.

**Steps**
1. Export the constants `GIT_TRANSFER_LIMIT = 3 // TRN-62` and `GIT_TRANSFER_WAIT_MS = 1800000 // TRN-63` from `wait-queue.ts`.
2. In `runHostCommand`, the option `kind: "collected" | "git-transfer"` (M1-S1 has it for the idle limit of TRN-22) selects the queue. Each remote host has one queue for each kind. If the option has a different name in the code, use the present one.
3. The two queues are independent: the total on slot 0 is a maximum of 10 sessions.
4. Send each fetch and push between the mirror and a workspace, and each transfer of Git LFS data, with the kind `git-transfer`.
5. An abort of a git transfer that waits ends its wait at once, by the function of `WaitQueue`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-62: a fourth transfer waits and a short command passes` | `src/controller/transport/git-transfer.test.ts` | Four transfers that do not end give 3 processes. A collected command then gets its answer. |
| `TRN-63: transfer 4 ends its wait after 30 minutes` | same | The test clock moves 1800000 ms. Transfer 4 gives `failure` `host-no-answer`, and no process starts for it when transfer 1 ends. |
| `TRN-62: a cancelled transfer frees no place that it did not have` | same | The abort of transfer 4 gives its result at once. Transfer 5 still waits. |

**Acceptance**

```sh
bun test src/controller/transport/git-transfer.test.ts src/controller/transport/wait-queue.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A search for the start of git transfers shows no caller without the kind `git-transfer`.
- [ ] The two limits are separate constants, each with its requirement.

### M3-S13-T08 Open the connections with host login

- Size: medium
- Depends on: M3-S13-T07
- Implements: TRN-20, HST-35, HST-36, HST-37
- Read: docs/specs/hosts/hosts.md section 4.7; docs/specs/interfaces/server-interface.md section 4, the paragraph about commands that use no method
- Files: create `src/controller/hosts/host-login.ts`; create `src/controller/hosts/host-login.test.ts`; create `src/cli/commands/host-login.ts`; change the command table of `src/cli/`; change `tests/e2e/ssh.test.ts`

**Goal.** `mindhead host login <host>` opens the shared connections in the terminal of the person, and later commands use them without a question.

**Steps**
1. In `host-login.ts`, export `loginSlots(workspaces: number): number[]`. It gives slot 0 and `ceil(workspaces / 8)` more slots. The default of `workspaces` is 8. Thus 8 gives `[0, 1]` and 20 gives `[0, 1, 2, 3]`.
2. Export `openSlots(ssh: SshSettings, slots: number[], directory: string): Promise<Outcome<number, "login_failed">>`. For each slot, it starts `ssh` with `sshArguments(ssh, controlPath(directory, ssh, slot), "login")` and the remote command `true`. The standard input, output and error of the process are those of the terminal of the person.
3. After each process with exit code 0, make sure that the connection is open with `ssh -O check` and the same `ControlPath`. Stop at the first slot that fails. The failure message has the number of open connections.
4. The controller code never reads the terminal of this process. Write no log entry with the output of `ssh`. The log entry has only the host identifier, the slot and the exit code.
5. The command runs in the process of the CLI. It gets the SSH settings of the host with the method that lists the hosts. It refuses a host without SSH settings and `--workspaces` outside 1 to 800, with exit code 2.
6. If standard input is not a terminal, still start `ssh`. It then fails by itself if it must ask.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-35: the number of connections agrees with --workspaces` | `src/controller/hosts/host-login.test.ts` | With the `ssh` stand-in, no option opens 2 connections and `--workspaces 20` opens 4. |
| `HST-36: a connection that fails gives the number of open connections` | same | The third connection fails. The exit code is not 0, and the error has the number 2. |
| `TRN-20: the login uses the same control sockets without BatchMode` | same | The `ControlPath` values are equal to those of a later command and of the links 0 and 8, and no line has `BatchMode=yes`. |
| `HST-37: an answer of the person is in no store, log or output` | same | The stand-in asks a question in a pseudo terminal, and the test types a random text. A search of `MINDHEAD_HOME` and of the output does not find it. |
| `TRN-20: a command after the login opens no new connection` | `tests/e2e/ssh.test.ts` | After the login to the test server, stop its listening process and keep the open connections. `podman version` still gives `success`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-login.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The host login and the usual commands use the same functions `sshArguments` and `controlPath`.
- [ ] The host login works without a running server, except for the read of the host record through CLI-8.

**Common mistakes.** Do not record the arguments of a question. `ssh` shows its questions on the terminal and not on standard error of the CLI.

### M3-S13-T09 Tell the person to sign in and examine the host

- Size: small
- Depends on: M3-S13-T08
- Implements: HST-34, HST-38
- Read: docs/specs/hosts/hosts.md section 4.7
- Files: change `src/controller/hosts/` (the host check and its cause); change `src/cli/commands/host-login.ts`; create `src/cli/commands/host-login.test.ts`; change `tests/e2e/ssh.test.ts`

**Goal.** A refused login shows the exact command to use, and a successful host login brings the host `online` without a second command.

**Steps**
1. If a host command gives `failure("host-refused", ...)` with `Permission denied`, the host gets the state `offline`. Its cause contains `Run: mindhead host login <name>`, with the name of the host record.
2. `Host key verification failed` has a different next step: the `ssh` command of HST-9. Do not name the host login there.
3. `mindhead status`, `mindhead host add` and each command that needs the host show this cause one time on standard error.
4. After `openSlots` gives `success`, `mindhead host login` calls the method `host.probe` with `deep: false`, waits for its result, and prints the new state and the engine of the host.
5. If the examination fails, print its cause and end with a code that is not 0. The connections stay open.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-34: a refused login shows the command with the host name` | `src/cli/commands/host-login.test.ts` | The `ssh` stand-in answers `Permission denied` for a host with the name `build-1`. `mindhead status` prints `mindhead host login build-1`. |
| `HST-34: an unknown host key does not show the login command` | same | The stand-in answers `Host key verification failed`. The output has the `ssh` command and not `host login`. |
| `HST-38: a host login makes an offline host online` | `tests/e2e/ssh.test.ts` | The test server refuses the key at first, and the host is `offline`. Permit the key and run `mindhead host login`. `mindhead status --json` gives `online` without a different command. |

**Acceptance**

```sh
bun test src/cli/commands/host-login.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of the command is made at one place, and a host name with special characters is quoted.
- [ ] `BatchMode=yes` is still in each command other than the host login.

### M3-S13-T10 Accept a host-loss confirmation

- Size: medium
- Depends on: M3-S13-T09
- Implements: HST-61, HST-62, HST-64, HST-65, SNP-59, SNP-60
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/workspaces/snapshot.md section 5 "Lost host"
- Files: change `src/controller/hosts/lost-host.ts`; change `src/controller/hosts/lost-host.test.ts`; create or change `src/server/methods/host.ts`; change `src/server/methods/effect.ts`

**Goal.** The method `host.lost` replaces the workspaces of an offline host by removal records with the saved work and the loss, and accepts this only from a person.

**Steps**
1. `src/controller/hosts/lost-host.ts` has `forgetWorkspacesOfLostHost(hostId, actor, operationId)` from M3-S12. It gives `not_offline` and `not_a_person`. Keep the two checks and read the state of the host in the same store transaction as the writes.
2. Export `lostHostEffect(hostId: string): Promise<Outcome<Effect, "not_found" | "not_offline">>`. It has one item for each workspace with the action `delete`. It has one loss for each workspace, with the workspace name as `path`, the type `workspace`, and the cause `all work after <commit> of <time>` or `all work: there is no saved work`.
3. The last saved commit of a workspace is the newest of: the `savedWork` of its record, and the commits that a publication or a fetch brought into the mirror (M3-S9). Its time is the time of that copy.
4. Give the removal record the field `saved` with the references that exist in the mirror below `refs/mindhead/<id>/`, and put the text of the loss into `failure` (SNP-60, HST-65).
5. If the mirror has only a fetched commit, set `refs/mindhead/<id>/snapshot` to it before the record changes, so that the cleanup of git cannot delete it (SNP-59).
6. Add the method `host.lost` with the parameters `id`, `effect` and `loss: true`. A different effect identifier gives `effect-changed`. Answer `effect.get` for `method: "host.lost"` with `lostHostEffect`.
7. The operation deletes no reference in a mirror and sends no command to the host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-61: a host that is online or connecting is refused` | `src/controller/hosts/lost-host.test.ts` | The call gives `failure` `not_offline`, and no record changes. |
| `HST-62: a confirmation of an agent is refused` | same | An agent, an orchestrator and an automatic operation give `failure` `not_a_person`, and no record changes. |
| `HST-64 HST-65: each workspace gets a removal record with its data` | same | A host with two workspaces, one with saved work. The store has two removal records, with `hostLost`, the reference of the first and the loss of each. No workspace record of the host stays, and `host.remove` succeeds. |
| `SNP-59: the references in the mirror stay` | same | `git for-each-ref refs/mindhead/` is the same before and after, except for the new `snapshot` of step 5. After `git gc --prune=now`, the commit can be read. |
| `SNP-60: a workspace without a commit in the mirror says so` | same | Its removal record has no `saved` and the text `there is no saved work`. |

**Acceptance**

```sh
bun test src/controller/hosts/lost-host.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The build tree has one function that does the transition T18.
- [ ] The effect names a workspace also if its mirror cannot be read, with the text `not known` for the saved work.

**Common mistakes.** A mirror that cannot be read does not mean "no saved work". Show `not known` (ENG-29).

### M3-S13-T11 Confirm a lost host from the command line

- Size: small
- Depends on: M3-S13-T10
- Implements: HST-63, SNP-58
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/interfaces/command-line.md section 4, the row `host lost`
- Files: create `src/cli/commands/host-lost.ts`; create `src/cli/commands/host-lost.test.ts`; change the command table of `src/cli/`

**Goal.** `mindhead host lost <host>` shows each workspace with its last saved commit and its possible loss, and then asks the person.

**Steps**
1. The command calls `effect.get` for `host.lost`. For a host that is not `offline`, it prints the state of the host and ends with the error code of a refused operation.
2. Print one table row for each workspace: the name, the last saved commit, its time, the git reference in the mirror, and the possible loss. Without saved work, the commit column has the word `none`. A value that is not known has the words `not known`.
3. Print the sentence that all later work on this host is lost for Mindhead, and that the workspaces come back as adopted workspaces if the host answers again.
4. Ask `Confirm that <host> does not come back? [y/N]`. Send `host.lost` with `loss: true` and the effect identifier only after `y`. If the effect changed, show the new table and ask again.
5. After the success, print the removal records with the mirror path and the reference, and name the next step `mindhead host rm <host>`.
6. Without a terminal, make a confirmation request and end with the code 3 (CLI-53), with the function that `mindhead rm --force` uses.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-63 SNP-58: the command shows each workspace before the question` | `src/cli/commands/host-lost.test.ts` | With `runWithAnswer` of `src/testing/run-with-answer.ts` (a real process in a pseudo terminal), for an `offline` host with two workspaces, one with saved work: the output has the two names, the commit with its time, the git reference and the word `none`, all before the question. |
| `HST-63: the answer no changes nothing` | same | After `n`, the host and the workspace records are the same. |
| `HST-63: the answer yes writes the removal records` | same | After `y`, `mindhead removed --json` has the two records, and `mindhead host rm` succeeds. |

**Acceptance**

```sh
bun test src/cli/commands/host-lost.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command has no option that skips the question.
- [ ] `mindhead host --help` names `host lost`.

### M3-S13-T12 Adopt the workspaces of a host that comes back

- Size: medium
- Depends on: M3-S13-T11
- Implements: HST-66
- Read: docs/specs/hosts/hosts.md section 4.11, the last three paragraphs; docs/specs/workspaces/lifecycle.md section 4.13
- Files: create `tests/e2e/lost-host.test.ts`; change `src/controller/hosts/lost-host.ts`; change `src/controller/hosts/lost-host.test.ts`

**Goal.** If a lost host answers again, its containers and volumes stay, and the clients show its workspaces as adopted.

**Steps**
1. After `host.lost`, the host record stays with the state `offline`, and the host checks continue.
2. When the host becomes `online`, the discovery (M2-S8) finds the containers with the labels of a workspace that has no record. It calls `adoptWorkspace`. The owner on the host is still this controller, but the record is an adopted one, and control needs a takeover (LFC-59).
3. Make sure that the host cleanup (M3-S12) and the removal of images leave each volume and image of such a workspace.
4. Make sure that no operation of before the confirmation continues for these workspaces: a stop, a start or a removal in progress ended with the result `unknown`.
5. In the end-to-end test, use the test server of `scripts/e2e/sshd-start.sh` as the host. End the server and close the control sockets to make the host `offline`. Set the interval of the host checks with the test clock, or call the host check function.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-66: a lost host that answers again gives adopted workspaces` | `tests/e2e/lost-host.test.ts` | Two workspaces on the SSH target. End the server, wait for `offline`, confirm the loss, start the server again. The host uses its own server directory and port. The engine has the same containers and volumes, and `mindhead ls` shows the two with the word `adopted`. |
| `HST-66: a removal that was in progress does not continue` | `src/controller/hosts/lost-host.test.ts` | A workspace in `removing` on the lost host. After the host answers, the test engine gets no command that deletes, and the workspace is adopted. |

**Acceptance**

```sh
bun test src/controller/hosts/lost-host.test.ts
bun test tests/e2e/lost-host.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the test, the engine has no object with the label of the test controller.
- [ ] A takeover of such a workspace works with the command of M2-S9 and M3-S2, and its removal then writes a new removal record.

### M3-S13-T13 Pass the end-to-end suite on the SSH target

- Size: medium
- Depends on: M3-S13-T12
- Implements: none
- Read: docs/build/conventions.md section 6.4; docs/specs/hosts/transport.md section 4 "The engine and its command line"
- Files: change the files of `tests/e2e/` and `src/` that a failed test names, at most 6; create `tests/e2e/remote-host.test.ts`

**Goal.** Each end-to-end test passes with the remote host in the place of the local one, and Mindhead leaves no program outside the engine there.

**Steps**
1. Start the test server: `export MINDHEAD_E2E_HOSTS="$(sh scripts/e2e/sshd-start.sh)"`. Run `bun run test:e2e` one time and write the names of the failed tests into your notes.
2. For each failed test, find the cause in this sequence: a path of the local machine that the engine command uses; a file that must go through standard input (TRN-6); a word that is not quoted (TRN-7); a command that does not go through `runHostCommand`; a time limit that includes the wait of a queue.
3. Correct the product code. Do not add a condition for the test target to a test, and do not raise a time limit.
4. A test that speaks to the engine directly uses the engine function of `target`, not a program name in its own code.
5. In `remote-host.test.ts`, add the host with `mindhead host add <user>@127.0.0.1 --port 2222 --identity <file> --logins off`, start a workspace with the scripted harness, and remove it. Compare a list of the processes and of the files below the home directory, outside the storage of the engine, before and after.
6. If more than 6 files need a change, write a question with the list of the causes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-2 TRN-6: a workspace on a remote host leaves no program there` | `tests/e2e/remote-host.test.ts` | The workspace is `running`, its commit comes into the mirror, and the two lists of step 5 differ in no program, service or copy of a seccomp profile. |

**Acceptance**

```sh
bun run test:e2e
MINDHEAD_E2E_HOSTS="$(sh scripts/e2e/sshd-start.sh)" bun run test:e2e; echo "exit $?"
sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: `0 fail` for `podman@local`; `0 fail` and `exit 0` for the SSH target; exit code 0.

**Done when**
- [ ] No test has a branch on the text `ssh`.
- [ ] `git diff` shows no change of a time limit in `tests/e2e/`.

**Common mistakes.** The SSH target and the local target are the same machine. A test that passes because it reads a local file is wrong: look for `Bun.file` and `node:fs` with a path of the host.

### M3-S13-T14 Show the remote host in the demonstrations

- Size: small
- Depends on: M3-S13-T13
- Implements: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s13.ts`; change `scripts/demo/m3.sh`; change `.github/workflows/e2e.yml`

**Goal.** The exit demonstration of M3 passes on the SSH test target, and one script shows the parts of this sprint.

**Steps**
1. In `scripts/demo/m3.sh`, accept a target of the form `podman@ssh://<user>@<host>[:<port>]`. Add the host with `mindhead host add` and use `--host` for the workspace. Use the `ssh` program that `src/testing/e2e-target.ts` makes for the test server.
2. A target with the engine `docker` still prints `target not supported before M3-S14` and exits with 2.
3. Create `scripts/dev/demo-m3-s13.ts`. Step 1 starts the test server and adds the host. Step 2 runs `mindhead host login --workspaces 20` and prints the 4 control sockets. Step 3 starts a workspace on the host and prints its commit in the mirror. Step 4 ends the server, waits for `offline`, and runs `mindhead host lost` with the answer `y`. Step 5 starts the server again and prints `mindhead ls` with the word `adopted`. Step 6 does a takeover, removes the workspace and prints the empty engine lists.
4. In `.github/workflows/e2e.yml`, install `openssh-server`, start the test server with the script, and run `bun run test:e2e` with `podman@local` and the printed entry in `MINDHEAD_E2E_HOSTS`.
5. Each command that asks gets its answer through `bun src/testing/run-with-answer.ts y -- <command>`. The scripts end the server and remove their engine objects also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s13.ts
sh scripts/demo/m3.sh "$(sh scripts/e2e/sshd-start.sh)"; echo "exit $?"; sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: the last line `M3-S13 DEMO PASSED`; `M3 DEMO PASSED` and `exit 0`; exit code 0.

**Done when**
- [ ] The workflow file has only `bun run` commands and the two scripts of `scripts/e2e/`.
- [ ] No `sshd` of the scripts runs after the demonstration.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HST-34 | The window shows the command `mindhead host login <name>` for a refused login. | M4-S12 |
| HST-63 | The window shows each workspace, its saved work and the possible loss before the confirmation. | M4-S12 |
| SNP-58 | The window shows the last saved commit and its time for each workspace of a lost host. | M4-S12 |
| HST-62 | An agent request that tries to confirm a lost host is refused at the agent command. The controller function refuses it now. | M5-S12 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| TRN-54 | The unit test shows the mode and the owner. A person with a second user account on the machine opens a shared connection, then tries to list the directory and to connect to a socket in it. The two tries fail. |
| TRN-55 | The unit test shows the link and a wrong owner through a parameter. A person makes the directory with a second user account and sees that a command to the host gives an error. |

## Sprint check

```sh
bun run check
MINDHEAD_E2E_HOSTS="podman@local,$(sh scripts/e2e/sshd-start.sh)" bun run test:e2e
sh scripts/e2e/sshd-stop.sh
bun run trace M3-S13
```

Expected: each command exits with 0; the end-to-end suite has `0 fail` for the two targets; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s13.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 2 shows 4 control sockets. Step 4 shows the last saved commit before the question. Step 5 shows the word `adopted`. The last line is `M3-S13 DEMO PASSED`.
