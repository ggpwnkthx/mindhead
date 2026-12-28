# M3-S13 Remote host over SSH

Milestone: M3 agent
Sprint: M3-S13
Depends on: M3-S12
Requirements: HST 34-38, 61-66; TRN 3, 8-20, 51-55, 62-63; SNP 58-60
Specifications: docs/specs/hosts/hosts.md, docs/specs/hosts/transport.md, docs/specs/workspaces/snapshot.md
Tasks: 17
New dependencies: none

## Goal

The controller operates the engine of a remote machine through the `ssh` program of the person, with shared connections.
A person signs in with `mindhead host login` when the machine asks a question.
A person can confirm that a host is lost, and the work that the mirror has stays.

## Prerequisites

The machine needs the program `sshd` of the package `openssh-server`. No SSH service must run.

```sh
bun run check
ssh -V && test -x /usr/sbin/sshd && echo sshd
sh scripts/demo/m3.sh podman@local
```

Expected: exit code 0; a version line and `sshd`; the last line `M3 DEMO PASSED`.

## Deliveries

- D1: The controller runs engine commands on a host with SSH settings through `ssh`, with the targets and options of TRN-8 to TRN-14 (M3-S13-T02, M3-S13-T02b, M3-S13-T03).
- D2: The SSH connections are shared in slots with the rules of TRN-15 to TRN-20, TRN-51 to TRN-55, TRN-62 and TRN-63 (M3-S13-T04, M3-S13-T05, M3-S13-T06, M3-S13-T07, M3-S13-T08).
- D3: `mindhead host login` opens the slots, and a refused login shows that command (M3-S13-T08, M3-S13-T08b, M3-S13-T09).
- D4: A lost host is confirmed only by a person, and the work that the mirror has stays (M3-S13-T10, M3-S13-T10b, M3-S13-T11, M3-S13-T12).
- D5: The end-to-end suite passes with the SSH test target of conventions.md in `MINDHEAD_E2E_HOSTS` (M3-S13-T01, M3-S13-T02b, M3-S13-T13).

## Tasks

### M3-S13-T01 Start an SSH server for the tests

- Size: small
- Depends on: none
- Implements: none
- Secondary: TST-10
- Read: docs/build/conventions.md section 6.4
- Files: create `scripts/e2e/sshd-start.sh`; create `scripts/e2e/sshd-stop.sh`; create `tests/e2e/sshd-scripts.test.ts`
- Gives:
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config`
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** Two scripts start and end an SSH server without privileges on the local machine, so that the same machine is also a remote host for the tests.

**Steps**
1. `sshd-start.sh` makes the directory `$XDG_RUNTIME_DIR/mindhead-e2e-sshd`, or `/tmp/mindhead-e2e-sshd-<user id>` if the variable is absent, with the mode `0700`. The variable `MINDHEAD_E2E_SSHD_DIR` replaces it, and `MINDHEAD_E2E_SSHD_PORT` replaces the port 2222. If a server of this directory runs, the script prints its entry again and ends.
2. It makes a host key and a client key with `ssh-keygen -t ed25519 -N ''`, and a file `authorized_keys` with the client key.
3. It writes `sshd_config` with `ListenAddress 127.0.0.1`, `Port`, `HostKey`, `AuthorizedKeysFile`, `PidFile`, `UsePAM no`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `StrictModes no` and `MaxSessions 10`. It starts `/usr/sbin/sshd -f <file>`.
4. It writes `ssh_config` with `Host 127.0.0.1`, `Port`, `IdentityFile`, `IdentitiesOnly yes`, and `UserKnownHostsFile` with the host key of step 2. It writes the program `bin/ssh`, which starts the real `ssh` with `-F <directory>/ssh_config` and its own arguments. It never writes into `~/.ssh`.
5. It waits until the port answers, for a maximum of 10 seconds, and prints one line: `podman@ssh://<user>@127.0.0.1:<port>`. A failure prints the log of the server on standard error and exits with 1.
6. `sshd-stop.sh` ends the server by its process file and each connection process of it, waits for their end, and deletes the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-10: the start script prints an entry for a server that answers` | `tests/e2e/sshd-scripts.test.ts` | Standard output is one line that matches `^podman@ssh://[^@]+@127\.0\.0\.1:\d+$`. `<directory>/bin/ssh 127.0.0.1 echo ok` prints `ok`. |
| `TST-10: a second start gives the same entry` | same | The second call prints the same line, and the process identifier in the process file is the same. |
| `TST-10: the stop script leaves nothing` | same | After the stop, a connection to the port gives `ECONNREFUSED`, and the directory is absent. |

**Acceptance**

```sh
bun test tests/e2e/sshd-scripts.test.ts
sh scripts/e2e/sshd-start.sh && sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: `3 pass`, `0 fail`; one line that starts with `podman@ssh://`; exit code 0.

**Done when**
- [ ] No file of the scripts is in the home directory of the user.
- [ ] The keys are made at each start and are not in the build tree.

**Common mistakes.** If `/usr/sbin/sshd` is absent, the start script prints `openssh-server is not installed` and exits with 1. The test does not skip. The test sets its own directory and a free port, so that it does not end a server that a person started.

### M3-S13-T02 Run an engine command through ssh

- Size: medium
- Depends on: M3-S13-T01
- Implements: TRN-9, TRN-10, TRN-11, TRN-12, TRN-13, TRN-15
- Secondary: TRN-3
- Read: docs/specs/hosts/transport.md section 4 "The route to a host", "SSH without questions" and "SSH functions that are off"
- Files: create `src/controller/transport/ssh-arguments.ts`; create `src/controller/transport/ssh-route.ts`; create `src/controller/transport/ssh-route.test.ts`; create `src/testing/fake-ssh.ts`; create `src/testing/fake-ssh.test.ts`; change `src/controller/transport/host-command.ts`
- Gives:
  - `SshSettings` in `src/controller/transport/ssh-arguments.ts`: `type SshSettings = { target: string; port?: number; identityFile?: string }`
  - `sshArguments` in `src/controller/transport/ssh-arguments.ts`: `sshArguments(ssh: SshSettings, controlPath: string, mode: "batch" | "login"): string[]`
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; env?: Record<string, string>; withoutEnv?: readonly string[] }`
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute`
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Record<string, string>; withoutEnv?: readonly string[] } | { kind: "shell"; prefix: readonly string[]; env?: Record<string, string>; withoutEnv?: readonly string[] } | SshRoute`
  - `routeCommand` in `src/controller/transport/host-command.ts`: `routeCommand(route: HostRoute, argv: readonly string[]): Outcome<string[], string>`
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>`
  - `FakeSsh` in `src/testing/fake-ssh.ts`: `type FakeSsh = { directory: string; lines(): string[][]; setAction(a: { kind: "answer"; stdout: string; exitCode: number } | { kind: "refuse"; stderr: string } | { kind: "hang" } | { kind: "ask"; question: string }, times?: number): void; remove(): Promise<void> }`
- Uses:
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = ({ kind: "local" } | { kind: "shell"; prefix: readonly string[] }) & { env?: Readonly<Record<string, string>>; withoutEnv?: readonly string[] }` (M1-S5-T01)
  - `quoteCommand` in `src/controller/transport/quote.ts`: `quoteCommand(argv: readonly string[]): string` (M1-S1-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[]): ByteProcess` (M2-S5-T06b)

**Goal.** `runHostCommand` has a route `ssh`, which starts the `ssh` program with the correct options.

**Steps**
1. In `ssh-arguments.ts`, export `sshArguments`. It is pure and gives in this sequence: `-T`, `-o BatchMode=yes` (only for `batch`), `-o ConnectTimeout=10`, `-o ServerAliveInterval=15`, `-o ServerAliveCountMax=3`, `-o ForwardAgent=no`, `-o ForwardX11=no`, `-o ClearAllForwardings=yes`, `-o PermitLocalCommand=no`.
2. Then come `-o ControlMaster=auto`, `-o ControlPersist=600`, `-o ControlPath=` with the parameter `controlPath`, `-p <port>` and `-i <identityFile>`, if they have values, `--` and `<target>`.
3. In `ssh-route.ts`, export `makeSshRoute`. `directory` is the directory of the control sockets. The control path is `<directory>/0` until T05.
4. In `host-command.ts`, export `routeCommand`. It gives the words of the local process: `argv` for the route `local`, `[...prefix, quoteCommand(argv)]` for `shell`, and `["ssh", ...sshArguments(...), quoteCommand(argv)]` for `ssh`. Let `runHostCommand` and `openHostStream` use it. A `failure` of it gives a stream that ends at once with the message as the cause.
5. For the route `ssh`, the exit codes 255 and 127 have the same meaning as for `shell`: `unknown` with the cause `connection_lost` or `no_engine_program`, and standard error as `externalText`.
6. In `fake-ssh.ts`, export `makeFakeSsh`. It makes a temporary directory with a program `ssh`, which writes its arguments as one JSON line to a log file and does the action of a rule file. `ask` prints the question on `/dev/tty`, reads one line from it and exits with 0. The program is a Bun script with a line `#!`.
7. A test puts `directory` first into the `PATH` of `env` of the route.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-9 TRN-10 TRN-11 TRN-12 TRN-13 TRN-15: the options are complete` | `src/controller/transport/ssh-route.test.ts` | The line of the stand-in is equal to the full list of steps 1 and 2 for a host with the port 2222 and the identity file `/k`. The last two words before the command are `--` and the target. |
| `TRN-10: only the login mode has no BatchMode` | same | `sshArguments(ssh, "/c", "login")` is the list of `batch` without the two words `-o` and `BatchMode=yes`. |
| `TRN-3: the remote command is one quoted line` | same | The argv `["podman", "ps", "--filter", "a b"]` gives the last word `podman ps --filter 'a b'`. |
| `TRN-3: a lost connection is unknown and a remote exit code is an answer` | same | The exit code 255 with `Connection reset` gives `unknown` with the cause `connection_lost`. The exit code 1 gives `success` with `exitCode: 1`. |
| `TRN-3: the stand-in records, answers, refuses, asks and hangs` | `src/testing/fake-ssh.test.ts` | Each action gives its exit code and text (`refuse` gives 255), `hang` ends only by a signal, and `lines()` has one entry for each call. |

**Acceptance**

```sh
bun test src/controller/transport/ssh-route.test.ts src/testing/fake-ssh.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `sshArguments` is the only place of the build tree with `ssh` options.

**Common mistakes.** The first `ssh` process becomes the shared connection and can keep standard error open. Take the result when the process ends, not when the output closes.

### M3-S13-T02b Reach the engine of a remote host

- Size: medium
- Depends on: M3-S13-T02
- Implements: TRN-3
- Secondary: TST-10
- Read: docs/specs/hosts/transport.md section 4 "The route to a host"; docs/build/conventions.md section 6.4
- Files: change `src/controller/hosts/host-service.ts`; change `src/controller/hosts/host-service.test.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/git-flow/engine-address.ts`; change `src/controller/git-flow/engine-push.ts`; change `src/testing/e2e-target.ts`; change `src/testing/e2e-target.test.ts`; create `tests/e2e/ssh.test.ts`
- Gives:
  - `sshAccess` in `src/controller/hosts/host-service.ts`: `sshAccess(host: HostRecord, options: { directory: string; clock: Clock; ids: IdSource; env?: Record<string, string> }): HostAccess`
  - `productAccess` in `src/controller/hosts/host-service.ts`: `productAccess(programs: EnginePrograms, options: { directory: string; clock: Clock; ids: IdSource }): HostServiceDeps["accessOf"]`
- Uses:
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `routeCommand` in `src/controller/transport/host-command.ts`: `routeCommand(route: HostRoute, argv: readonly string[]): Outcome<string[], string>` (M3-S13-T02)
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `localAccess` in `src/controller/hosts/host-service.ts`: `localAccess(programs: EnginePrograms, clock: Clock, ids: IdSource): HostServiceDeps["accessOf"]` (M1-S2-T08)
  - `enginePrograms` in `src/controller/hosts/select-engine.ts`: `enginePrograms(route: HostRoute, clock: Clock): EnginePrograms` (M1-S2-T04)
  - `engineAddress` in `src/controller/git-flow/engine-address.ts`: `engineAddress(engine: EngineAccess, args: readonly string[]): { address: string; env: Record<string, string> }` (M3-S9-T01)
  - `enginePush` in `src/controller/git-flow/engine-push.ts`: `enginePush(engine: EngineAccess, input: { mirror: string; container: string; directory: string; references: readonly string[]; prune: boolean }): Promise<Outcome<true, GitRefusal>>` (M2-S7-T06)

**Goal.** A host record with SSH settings gets its engine commands through `ssh`, and the end-to-end tests accept the SSH test target.

**Steps**
1. In `host-service.ts`, export `sshAccess`. `route` is that of `makeSshRoute`, and `programs` are those of `enginePrograms` for this route.
2. Export `productAccess`: `localAccess` for a host without `ssh`, and `sshAccess` for one with it. `start-controller.ts` uses it in each place of `localAccess`, one time for all parts. `directory` is `controlSockets` of the directories. Keep one route object for each host identifier, so that all commands of a host share it. Make a new one only if the SSH settings differ.
3. In `engineAddress`, take the words from `routeCommand` for a route `ssh`. A `failure` of it gives the address `ext::false`, thus git fails and no `ssh` starts. Let `enginePush` make its address with `engineAddress` for each route.
4. In `e2e-target.ts`, delete the error `the SSH test target needs M3-S13`. For a target with `ssh://`, `engine.route` comes from `makeSshRoute` with the user, the host and the port of the entry.
5. For such a target, put `bin` of the directory of `sshd-start.sh` first into `PATH` of the route and of `process.env`. The product code thus has no option for tests.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-3: only a host with SSH settings uses ssh` | `src/controller/hosts/host-service.test.ts` | Add one host with SSH settings and use the local one, with the `ssh` stand-in and the fake engine in `PATH`. `lines()` has only the commands of the first host. |
| `TST-10: an SSH entry gives a target with the ssh route` | `src/testing/e2e-target.test.ts` | `podman@ssh://me@127.0.0.1:2222` gives a target whose `engine.route.ssh` is `{ target: "me@127.0.0.1", port: 2222 }`. |
| `TRN-3: the engine of the remote host answers through ssh` | `tests/e2e/ssh.test.ts` | The test starts its own server with a free port. `version` with `readEngine` and the route of `sshAccess` gives `success`, and the log of the server has one accepted connection. |

**Acceptance**

```sh
bun test src/controller/hosts/host-service.test.ts src/testing/e2e-target.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `17 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `tests/e2e/ssh.test.ts` starts and stops its own server with `MINDHEAD_E2E_SSHD_DIR` and `MINDHEAD_E2E_SSHD_PORT`, so that it passes alone and beside the SSH test target.

### M3-S13-T03 Refuse bad targets and unknown host keys

- Size: small
- Depends on: M3-S13-T02b
- Implements: TRN-8, TRN-14
- Read: docs/specs/hosts/transport.md section 4 "SSH without questions", the last two paragraphs
- Files: change `src/controller/transport/ssh-arguments.ts`; change `src/controller/transport/ssh-route.test.ts`; change `src/controller/transport/host-command.ts`; change `src/controller/hosts/host-values.ts`; change `tests/e2e/ssh.test.ts`
- Gives:
  - `parseSshTarget` in `src/controller/transport/ssh-arguments.ts`: `parseSshTarget(text: string): Outcome<string, "bad_target">`
- Uses:
  - `sshArguments` in `src/controller/transport/ssh-arguments.ts`: `sshArguments(ssh: SshSettings, controlPath: string, mode: "batch" | "login"): string[]` (M3-S13-T02)
  - `routeCommand` in `src/controller/transport/host-command.ts`: `routeCommand(route: HostRoute, argv: readonly string[]): Outcome<string[], string>` (M3-S13-T02)
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `checkNewHost` in `src/controller/hosts/host-values.ts`: `checkNewHost(input: NewHost, others: readonly HostRecord[], canRead: (path: string) => boolean): Outcome<{ name: string; ssh: { target: string; port?: number; identityFile?: string } }, HostRefusal>` (M1-S2-T07)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)

**Goal.** A target cannot become an option of `ssh`, and only the person accepts a host key.

**Steps**
1. In `ssh-arguments.ts`, export `parseSshTarget` with the constant `SSH_TARGET = /^[A-Za-z0-9_][A-Za-z0-9_.@:%[\]-]*$/ // TRN-8`. Use no flag: then a text with a line break does not match.
2. In `checkNewHost`, call it for the target. A bad one gives `target_not_valid`, before the store write.
3. In `routeCommand`, call it again for the route `ssh`. A bad target of a stored record gives `failure("bad_target", ...)`. `runHostCommand` then gives this `failure` and starts no process.
4. An unknown host key has no special case here: `ssh` with `BatchMode=yes` ends with 255, and `externalText` has its text. T09 shows the next step to the person.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-8: bad targets are refused and start no ssh` | `src/controller/transport/ssh-route.test.ts` | `-oProxyCommand=x`, `a b`, `x;y`, `$(id)`, an empty text, `[::1]` and `a` with a line break give `bad_target` in `routeCommand` and `target_not_valid` in `checkNewHost`. `lines()` is empty. `user@host.example`, `me@[::1]` and `alias` give `success`. |
| `TRN-14: no argument changes the host key settings` | same | No word of the line of the stand-in contains `HostKey`, `KnownHosts` or `StrictHostKeyChecking`. |
| `TRN-14: an unknown host key is not accepted` | `tests/e2e/ssh.test.ts` | The test replaces the known hosts file by an empty file. `runHostCommand` gives `unknown` with `Host key verification failed` in `externalText`, and the file still has 0 bytes. |

**Acceptance**

```sh
bun test src/controller/transport/ssh-route.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The pattern of TRN-8 is in one constant.

### M3-S13-T04 Protect the directory of the control sockets

- Size: small
- Depends on: M3-S13-T03
- Implements: TRN-54, TRN-55
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections", the last paragraph
- Files: create `src/controller/transport/control-directory.ts`; create `src/controller/transport/control-directory.test.ts`; change `src/controller/transport/host-command.ts`
- Gives:
  - `openControlDirectory` in `src/controller/transport/control-directory.ts`: `openControlDirectory(path: string, userId: number): Outcome<string, "symbolic_link" | "wrong_owner" | "wrong_mode" | "not_a_directory" | "no_permission">`
- Uses:
  - `routeCommand` in `src/controller/transport/host-command.ts`: `routeCommand(route: HostRoute, argv: readonly string[]): Outcome<string[], string>` (M3-S13-T02)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)

**Goal.** Only the account of the controller can open the control sockets, and `ssh` does not start if the directory is not safe.

**Steps**
1. In `control-directory.ts`, export `openControlDirectory`. It uses the synchronous functions of `node:fs`, because `routeCommand` is synchronous.
2. If the path is absent, make its parent directories, and then the last part with `mkdirSync` and the mode `0700`, without `recursive`. If somebody made it at the same moment (`EEXIST`), continue with step 3.
3. Read the path with `lstatSync`, not with `statSync`. A symbolic link gives `symbolic_link`, another file `not_a_directory`, and an owner other than `userId` gives `wrong_owner`. The error `EACCES` gives `no_permission`.
4. If the mode permits something to the group or to others, set `0700` and read it again. If it is still different, give `wrong_mode`.
5. In `routeCommand`, for the route `ssh`, call it with `route.directory` and `process.getuid()`. Return its `failure`: `runHostCommand` then starts no process. The message has the path and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-54: the directory has the mode 0700 and the owner of the controller` | `src/controller/transport/control-directory.test.ts` | A new directory has the mode `0700` and the present user. One with the mode `0755` gets `0700`. |
| `TRN-55: a symbolic link stops ssh` | same | The path is a link to a directory of the same account. `runHostCommand` gives `failure` with the reason `symbolic_link`, and `lines()` is empty. |
| `TRN-55: a different owner is refused` | same | `openControlDirectory(path, <user id + 1>)` gives `failure` with the reason `wrong_owner`, and the mode of the directory does not change. |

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
- Files: create `src/controller/transport/slots.ts`; create `src/controller/transport/slots.test.ts`; change `src/controller/transport/ssh-route.ts`; change `src/controller/transport/host-command.ts`; change `src/controller/containers/host-engine.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `tests/e2e/ssh.test.ts`
- Gives:
  - `slotForSession` in `src/controller/transport/slots.ts`: `slotForSession(session: number | null): number`
  - `controlPath` in `src/controller/transport/slots.ts`: `controlPath(directory: string, ssh: SshSettings, slot: number): Outcome<string, "path_too_long">`
  - `SessionNumbers` in `src/controller/transport/slots.ts`: `class SessionNumbers { take(): number; release(session: number): void }`
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; sessions: SessionNumbers; env?: Record<string, string>; withoutEnv?: readonly string[] }`
  - `routeCommand` in `src/controller/transport/host-command.ts`: `routeCommand(route: HostRoute, argv: readonly string[], session?: number): Outcome<string[], string>`
  - `HostEngine.openStream` in `src/controller/containers/host-engine.ts`: `openStream(args: string[], options?: { link?: boolean }): ByteProcess`
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[], session?: number): ByteProcess`
- Uses:
  - `SshSettings` in `src/controller/transport/ssh-arguments.ts`: `type SshSettings = { target: string; port?: number; identityFile?: string }` (M3-S13-T02)
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; env?: Record<string, string>; withoutEnv?: readonly string[] }` (M3-S13-T02)
  - `routeCommand` in `src/controller/transport/host-command.ts`: `routeCommand(route: HostRoute, argv: readonly string[]): Outcome<string[], string>` (M3-S13-T02)
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }` (M2-S5-T06b)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `openHostStream` in `src/controller/transport/host-command.ts`: `openHostStream(route: HostRoute, argv: readonly string[]): ByteProcess` (M2-S5-T06b)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)

**Goal.** Commands use slot 0, links use the slots from 1 on, and each combination of target, port, identity file and slot has its own control socket.

**Steps**
1. In `slots.ts`, export `slotForSession`. `null` gives 0, a number `n` gives `1 + floor(n / 8)`. The constant is `LINKS_PER_SLOT = 8 // TRN-18`.
2. Export `controlPath`. The file name is the first 32 hexadecimal digits of the SHA-256 of the JSON array `[target, port ?? null, identityFile ?? null, slot]`. A path above 90 bytes gives `path_too_long`: `ssh` adds up to 17 characters while it makes the socket, and the system permits 108 bytes.
3. Export `SessionNumbers`. `take()` gives the lowest free number from 0, `release` makes it free again. A `release` of a free number is a `Bug`.
4. `makeSshRoute` makes one `SessionNumbers` for its host. `routeCommand` uses `controlPath` with the slot of `session`, in the place of `<directory>/0`.
5. `openHostStream` gets the optional session number and gives it to `routeCommand`. In `openStream` with `link: true` and a route `ssh`, take a number before the start and release it one time when the process ended, also if the start failed. Without `link`, the stream uses slot 0.
6. In `open-lifecycle.ts`, open the stream of each link with `{ link: true }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-16: a different target, port or identity file has a different socket` | `src/controller/transport/slots.test.ts` | Four routes that differ in one value each give four values of `ControlPath` in `lines()`. |
| `TRN-17 TRN-18: the links 0, 7 and 8 and a command use three sockets` | same | Open 9 streams with `link: true` and run one command. The streams 0 and 7 have the same `ControlPath`. The stream 8 and the command have two other values. |
| `TRN-18: a new link gets the lowest free number` | same | Take 0, 1 and 2, release 1, and take again: the result is 1. |
| `TRN-16: a path that is too long is refused` | same | A directory of 80 characters gives `failure` with the reason `path_too_long`. |
| `TRN-17: more than 10 sessions operate on the test server` | `tests/e2e/ssh.test.ts` | Open 9 streams `sleep 20` with `link: true` and run 7 commands `echo ok` at the same time. Each command prints `ok`, and the directory has 3 sockets. |

**Acceptance**

```sh
bun test src/controller/transport/slots.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The control path of T02 is absent.
- [ ] `src/controller/containers/host-engine.ts` is the only file that takes a session number.

### M3-S13-T06 Limit the collected commands of a host

- Size: medium
- Depends on: M3-S13-T05
- Implements: TRN-19, TRN-51, TRN-52, TRN-53
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections", the paragraphs about the wait; docs/specs/hosts/engine-results.md table 1, the row "Time limit"
- Files: create `src/controller/transport/wait-queue.ts`; create `src/controller/transport/wait-queue.test.ts`; change `src/controller/transport/ssh-route.ts`; change `src/controller/transport/host-command.ts`
- Gives:
  - `WaitQueue` in `src/controller/transport/wait-queue.ts`: `class WaitQueue { constructor(limit: number, waitLimitMs: number, clock: Clock); run<T>(work: () => Promise<Outcome<T>>, signal?: AbortSignal): Promise<Outcome<T>> }`
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; sessions: SessionNumbers; collected: WaitQueue; env?: Record<string, string>; withoutEnv?: readonly string[] }`
- Uses:
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; sessions: SessionNumbers; env?: Record<string, string>; withoutEnv?: readonly string[] }` (M3-S13-T05)
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `HostCommand` in `src/controller/transport/host-command.ts`: `type HostCommand = { argv: readonly string[]; stdin?: Uint8Array; timeLimitMs: number | null; signal?: AbortSignal; killDelayMs?: number; idleLimitMs?: number; onOutput?: (chunk: Uint8Array, stream: "stdout" | "stderr") => void }` (M1-S1-T03)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>` (M1-S2-T05)
  - `sshAccess` in `src/controller/hosts/host-service.ts`: `sshAccess(host: HostRecord, options: { directory: string; clock: Clock; ids: IdSource; env?: Record<string, string> }): HostAccess` (M3-S13-T02b)

**Goal.** A maximum of 7 collected commands runs on slot 0 of a host, and a command that waits has a known end.

**Steps**
1. In `wait-queue.ts`, export `WaitQueue`. If fewer than `limit` works run, `run` starts the new one at once. Else it waits, in the sequence of the calls.
2. After `waitLimitMs`, end the wait with `unknown("timeout", "<limit> commands run on the host. This command was not sent.")`. Engine results gives the wait limit the cause "Time limit".
3. If the signal aborts during the wait, end the wait immediately with `unknown("interrupted", ...)`.
4. After steps 2 and 3, never start the work (TRN-53). A work that throws or gives `unknown` also frees its place.
5. Export `COLLECTED_LIMIT = 7 // TRN-19` and `COLLECTED_WAIT_MS = 30000 // TRN-51`. `makeSshRoute` makes one queue for its host with these values.
6. In `runHostCommand`, run each command of a route `ssh` in `route.collected`. The time limit of the command starts when its process starts, not during the wait. The routes `local` and `shell` use no queue.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-19: only 7 collected commands run at the same time` | `src/controller/transport/wait-queue.test.ts` | The `ssh` stand-in hangs. After 4 commands, one `examineHost` with the same access, and 4 more commands, `lines()` has 7 entries. |
| `TRN-51 TRN-53: command 8 ends after 30 seconds and does not start later` | same | The test clock moves 30000 ms. Command 8 gives `unknown` with the cause `timeout`. When command 1 ends, `lines()` still has 7 entries. |
| `TRN-52 TRN-53: a cancelled command gives its result immediately` | same | The abort of command 8 gives `unknown` with the cause `interrupted` without a move of the clock. When command 1 ends, `lines()` still has 7 entries. |
| `TRN-19: the next command starts when one ends` | same | Command 8 waits 20000 ms and has a time limit of 60000 ms. Command 1 ends, and command 8 starts. It gives `unknown` with the cause `timeout` 60000 ms after its start. |
| `TRN-19: two hosts have separate limits` | same | 7 commands of the first route hang. A command of a second route starts at once. |

**Acceptance**

```sh
bun test src/controller/transport/wait-queue.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `wait-queue.ts` starts no process and has no word `ssh`.

### M3-S13-T07 Limit the git transfers of a host

- Size: medium
- Depends on: M3-S13-T06
- Implements: TRN-62, TRN-63
- Read: docs/specs/hosts/transport.md section 4 "Shared SSH connections", the paragraphs about git transfers
- Files: change `src/controller/transport/ssh-route.ts`; change `src/controller/transport/host-command.ts`; create `src/controller/transport/git-transfer.test.ts`; change `src/controller/git-flow/workspace-refs.ts`; change `src/controller/git-flow/engine-push.ts`; change `src/controller/git-flow/collect-lfs.ts`
- Gives:
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; sessions: SessionNumbers; collected: WaitQueue; transfers: WaitQueue; env?: Record<string, string>; withoutEnv?: readonly string[] }`
  - `runTransfer` in `src/controller/transport/host-command.ts`: `runTransfer<T, R extends string>(route: HostRoute, work: () => Promise<Outcome<T, R>>, signal?: AbortSignal): Promise<Outcome<T, R>>`
- Uses:
  - `WaitQueue` in `src/controller/transport/wait-queue.ts`: `class WaitQueue { constructor(limit: number, waitLimitMs: number, clock: Clock); run<T>(work: () => Promise<Outcome<T>>, signal?: AbortSignal): Promise<Outcome<T>> }` (M3-S13-T06)
  - `SshRoute` in `src/controller/transport/ssh-route.ts`: `type SshRoute = { kind: "ssh"; ssh: SshSettings; directory: string; sessions: SessionNumbers; collected: WaitQueue; env?: Record<string, string>; withoutEnv?: readonly string[] }` (M3-S13-T06)
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `openHostEngine` in `src/controller/containers/host-engine.ts`: `openHostEngine(access: EngineAccess, facts: HostEngineFacts): HostEngine` (M2-S1-T01)
  - `fetchFromWorkspace` in `src/controller/git-flow/fetch-workspace.ts`: `fetchFromWorkspace(deps: LifecycleDeps, workspaceId: string, call: { directory: string; refs: { from: string; to: string }[] }): Promise<Outcome<true, "no_ref" | "bad_object" | "git_failed">>` (M3-S11-T02b)
  - `copyLfsObjects` in `src/controller/git-flow/collect-lfs.ts`: `copyLfsObjects(deps: LifecycleDeps, workspaceId: string, directory: string, objects: LfsData[]): Promise<Outcome<true, "absent_object" | "bad_hash">>` (M3-S11-T08b)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `enginePush` in `src/controller/git-flow/engine-push.ts`: `enginePush(engine: EngineAccess, input: { mirror: string; container: string; directory: string; references: readonly string[]; prune: boolean }): Promise<Outcome<true, GitRefusal>>` (M2-S7-T06)
  - `takeCommits` in `src/controller/git-flow/workspace-refs.ts`: `takeCommits(clock: Clock, mirror: string, workspaceId: string, source: CommitSource, branch: string): Promise<Outcome<{ commit: string }, GitRefusal>>` (M1-S5-T10)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Record<string, string>; withoutEnv?: readonly string[] } | { kind: "shell"; prefix: readonly string[]; env?: Record<string, string>; withoutEnv?: readonly string[] } | SshRoute` (M3-S13-T02)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)

**Goal.** A maximum of 3 git transfers uses slot 0 of a host, and long transfers do not delay the short commands.

**Steps**
1. In `ssh-route.ts`, export `GIT_TRANSFER_LIMIT = 3 // TRN-62` and `GIT_TRANSFER_WAIT_MS = 1800000 // TRN-63`. `makeSshRoute` makes the queue `transfers` with them. The two queues are independent: slot 0 has a maximum of 10 sessions.
2. In `host-command.ts`, export `runTransfer`. For the route `ssh`, it runs `work` in `route.transfers`. For each other route, it runs `work` at once.
3. `work` sends its data with git or with a stream, and not with `runHostCommand`: a git transfer is not a collected command and takes no place in `collected`.
4. In `enginePush`, in `copyLfsObjects` and in the one function of `workspace-refs.ts` that fetches for `takeCommits` and `fetchFromWorkspace`, do the command that moves data in `runTransfer` with the route of the engine.
5. A `runTransfer` in a `runTransfer` uses a second place and can block. Thus no function of step 4 calls a different one of them in its `work`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-62: a fourth transfer waits and a short command passes` | `src/controller/transport/git-transfer.test.ts` | The `ssh` stand-in hangs three times and then answers. Four calls of `enginePush` give 3 entries in `lines()`, each with `receive-pack`. Then `read(["version"])` of `openHostEngine` gives `success`. |
| `TRN-63: transfer 4 ends its wait after 30 minutes` | same | The test clock moves 1800000 ms. Transfer 4 gives `unknown` with the cause `timeout`. When transfer 1 ends, `lines()` has no new entry. |
| `TRN-62: a cancelled transfer frees no place that it did not have` | same | Four calls of `runTransfer` with the same route, each with a promise that stays open. The abort of transfer 4 gives `unknown` with the cause `interrupted` at once. Transfer 5 still waits: its work did not start. |

**Acceptance**

```sh
bun test src/controller/transport/git-transfer.test.ts
bun test src/controller/git-flow/fetch-workspace.test.ts src/controller/git-flow/collect-lfs.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rln 'upload-pack\|receive-pack' src/controller` shows only files that call `runTransfer`.
- [ ] The two limits are separate constants, each with its requirement.

### M3-S13-T08 Open the shared connections of a host

- Size: small
- Depends on: M3-S13-T07
- Implements: TRN-20
- Secondary: HST-36
- Read: docs/specs/hosts/hosts.md section 4.7
- Files: create `src/controller/hosts/host-login.ts`; create `src/controller/hosts/host-login.test.ts`
- Gives:
  - `loginSlots` in `src/controller/hosts/host-login.ts`: `loginSlots(workspaces: number): number[]`
  - `openSlots` in `src/controller/hosts/host-login.ts`: `openSlots(ssh: SshSettings, slots: number[], directory: string, env?: Record<string, string>): Promise<Outcome<number, "login_failed" | "directory_not_safe">>`
- Uses:
  - `SshSettings` in `src/controller/transport/ssh-arguments.ts`: `type SshSettings = { target: string; port?: number; identityFile?: string }` (M3-S13-T02)
  - `sshArguments` in `src/controller/transport/ssh-arguments.ts`: `sshArguments(ssh: SshSettings, controlPath: string, mode: "batch" | "login"): string[]` (M3-S13-T02)
  - `controlPath` in `src/controller/transport/slots.ts`: `controlPath(directory: string, ssh: SshSettings, slot: number): Outcome<string, "path_too_long">` (M3-S13-T05)
  - `openControlDirectory` in `src/controller/transport/control-directory.ts`: `openControlDirectory(path: string, userId: number): Outcome<string, "symbolic_link" | "wrong_owner" | "wrong_mode" | "not_a_directory" | "no_permission">` (M3-S13-T04)
  - `parseSshTarget` in `src/controller/transport/ssh-arguments.ts`: `parseSshTarget(text: string): Outcome<string, "bad_target">` (M3-S13-T03)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `makeSshRoute` in `src/controller/transport/ssh-route.ts`: `makeSshRoute(ssh: SshSettings, options: { directory: string; clock: Clock; env?: Record<string, string> }): SshRoute` (M3-S13-T02)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)

**Goal.** One function opens the shared connections of a host in the terminal of the present process.

**Steps**
1. In `host-login.ts`, export `loginSlots`. It gives slot 0 and `ceil(workspaces / 8)` more slots: 8 gives `[0, 1]`, 20 gives `[0, 1, 2, 3]`.
2. Export `openSlots`. It first calls `parseSshTarget` and `openControlDirectory`. A `failure` of the second one gives `directory_not_safe`.
3. For each slot, start `ssh` with `sshArguments(ssh, <controlPath of the slot>, "login")` and the remote command `true`. Standard input, output and error of the process are those of the present process (`inherit`).
4. After an exit code 0, run `ssh -O check -o ControlPath=<path> -- <target>`. Its exit code 0 shows that the connection is open.
5. Stop at the first slot that fails, with `failure("login_failed", "<n> of <m> connections are open.")`. The open connections stay. The `success` value is the number of open connections.
6. Do not read the terminal and write no log entry with a text of `ssh`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-20: the login uses the same control sockets without BatchMode` | `src/controller/hosts/host-login.test.ts` | `openSlots(ssh, [0, 1, 2], ...)`. The values of `ControlPath` are equal to those of a later command and of the links 0 and 8. No line has `BatchMode=yes`. |
| `HST-36: a connection that fails gives the number of open connections` | same | The third login refuses. The result is `failure` with the reason `login_failed` and the message `2 of 4 connections are open.` |
| `TRN-20: a directory that is not safe starts no login` | same | The directory is a symbolic link. The result is `directory_not_safe`, and `lines()` is empty. |

**Acceptance**

```sh
bun test src/controller/hosts/host-login.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The host login and the usual commands use the same functions `sshArguments` and `controlPath`.

### M3-S13-T08b Sign in to a host from the command line

- Size: small
- Depends on: M3-S13-T08
- Implements: HST-35, HST-36, HST-37
- Secondary: TRN-20
- Read: docs/specs/hosts/hosts.md section 4.7; docs/specs/interfaces/command-line.md section 4, the row `host login`
- Files: change `src/cli/commands/host.ts`; create `src/cli/commands/host-login.test.ts`; change `tests/e2e/ssh.test.ts`
- Gives:
  - `mindhead host login` in `src/cli/commands/host.ts`: `mindhead host login <host> [--workspaces <n>]`
- Uses:
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]` (M3-S2-T06b)
  - `loginSlots` in `src/controller/hosts/host-login.ts`: `loginSlots(workspaces: number): number[]` (M3-S13-T08)
  - `openSlots` in `src/controller/hosts/host-login.ts`: `openSlots(ssh: SshSettings, slots: number[], directory: string, env?: Record<string, string>): Promise<Outcome<number, "login_failed" | "directory_not_safe">>` (M3-S13-T08)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)

**Goal.** `mindhead host login <host>` opens the shared connections in the terminal of the person, and later commands use them without a question.

**Steps**
1. In `host.ts`, replace the answer `function-not-available` of `host login`. Get the host with `selectHost` from the hosts of the method `state`.
2. A host without SSH settings gives a failure with the text `<host> is not a remote host.` `--workspaces` takes an integer from 1 to 100, the limit of the workspace maximum. The default is 8. Another value is a usage failure.
3. Call `openSlots` in the process of the command, with `loginSlots(<n>)` and `controlSockets` of `resolveDirectories`. Use no server method for it.
4. After a success, print `<n> connections to <host> are open.` After a failure, print its message on standard error and end with the exit code 1.
5. If standard input is not a terminal, still start `ssh`. It then fails by itself if it must ask.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-35: the number of connections agrees with --workspaces` | `src/cli/commands/host-login.test.ts` | With the `ssh` stand-in, the command without an option gives 2 lines without `-O`, and `--workspaces 20` gives 4. |
| `HST-36: a connection that fails gives the number of open connections` | same | The third login fails. The exit code is 1, and standard error contains `2 of 4 connections are open.` |
| `HST-37: an answer of the person is in no store, log or output` | same | The stand-in asks `password: `, and `runWithAnswer` types a random text of 20 characters. No file below `MINDHEAD_HOME` and not the text after the question contains it, except the echo of the terminal. |
| `TRN-20: a command after the login opens no new connection` | `tests/e2e/ssh.test.ts` | After the login to the test server, end its listening process and keep the open connections. `version` through the route of the host still gives `success`. |

**Acceptance**

```sh
bun test src/cli/commands/host-login.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command writes no log entry with a text of `ssh`.

**Common mistakes.** `ssh` shows its questions on the terminal and not on standard error of the command. The stand-in turns the echo off (`stty -echo`) before it reads, as `ssh` does.

### M3-S13-T09 Tell the person to sign in and examine the host

- Size: medium
- Depends on: M3-S13-T08b
- Implements: HST-34, HST-38
- Secondary: HST-9
- Read: docs/specs/hosts/hosts.md section 4.7
- Files: change `src/controller/hosts/host-service.ts`; change `src/controller/hosts/host-service.test.ts`; change `src/controller/hosts/host-check.ts`; change `src/cli/commands/host.ts`; change `src/cli/commands/host-login.test.ts`; change `tests/e2e/ssh.test.ts`
- Gives:
  - `sshHint` in `src/controller/hosts/host-service.ts`: `sshHint(host: HostRecord, externalText: string): string | undefined`
- Uses:
  - `openSlots` in `src/controller/hosts/host-login.ts`: `openSlots(ssh: SshSettings, slots: number[], directory: string, env?: Record<string, string>): Promise<Outcome<number, "login_failed" | "directory_not_safe">>` (M3-S13-T08)
  - `sshHint` in `src/controller/hosts/host-service.ts`: `sshHint(target: string, externalText: string): string | undefined` (M1-S2-T08)
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `checkHost` in `src/controller/hosts/host-check.ts`: `checkHost(deps: CheckDeps, hostId: string, engine: EngineAccess, status: HostStatus): Promise<HostStatus>` (M1-S2-T09)
  - `host.probe` in `src/shared/api/hosts.ts`: `host.probe({ id: string; deep?: boolean }): { checks: Check[]; facts?: HostFacts }` (M3-S2-T06)
  - `mindhead host login` in `src/cli/commands/host.ts`: `mindhead host login <host> [--workspaces <n>]` (M3-S13-T08b)
  - `mindhead status` in `src/cli/commands/status.ts`: `mindhead status [--json]` (M3-S2-T02)
  - `quoteCommand` in `src/controller/transport/quote.ts`: `quoteCommand(argv: readonly string[]): string` (M1-S1-T04)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** A refused login shows the exact command to use, and a successful host login brings the host `online` without a second command.

**Steps**
1. In `host-service.ts`, change `sshHint` to the parameter `host`. `Permission denied` in the text gives `mindhead host login <name>`.
2. `Host key verification failed` or `authenticity of host` gives `ssh <target>`, with `-p <port>` and `-i <file>` before the target if the host has them. Make each of the two commands with `quoteCommand`. Do not name the host login for a host key.
3. Put the hint into `HostStatus.hint` in `add`, `examine` and in `checkHost`: each path that sets `offline` from an answer of `ssh`. A successful check deletes it.
4. In the CLI, `mindhead status` and `mindhead host add` print `Run: <hint>` on standard error for a host with a hint, one time for each host. Put this into the function of `host.ts` that prints a host.
5. After `openSlots` gives `success`, `mindhead host login` calls `host.probe` with `deep: false`. Print `<host> is online` and the engine with its version.
6. If a check of the probe fails, print its cause and end with the exit code 1. The connections stay open.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-34: a refused login gives the command with the host name` | `src/controller/hosts/host-service.test.ts` | The stand-in refuses with `Permission denied (publickey).` for the host `build-1`. `status().hint` is `mindhead host login build-1`. |
| `HST-34: the client shows the command` | `src/cli/commands/host-login.test.ts` | `mindhead status` prints `Run: mindhead host login build-1` on standard error. |
| `HST-9: an unknown host key shows the ssh command` | `tests/e2e/ssh.test.ts` | The known hosts file of the test server is empty. `mindhead host add <user>@127.0.0.1 --port <port> --logins off` prints `Run: ssh -p <port> <user>@127.0.0.1` and not `host login`. |
| `HST-38: a host login makes an offline host online` | same | The file `authorized_keys` is empty at first, and the host is `offline`. Write the key and run `mindhead host login`. The exit code is 0, and `mindhead status --json` gives the state `online`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-service.test.ts src/cli/commands/host-login.test.ts
bun test tests/e2e/ssh.test.ts
bun run check
```

Expected: `16 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of the command is made in `sshHint` only.

### M3-S13-T10 Calculate the loss of a lost host

- Size: medium
- Depends on: M3-S13-T09
- Implements: HST-61, HST-62, HST-64, HST-65, SNP-59, SNP-60
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/workspaces/snapshot.md section 5 "Lost host"
- Files: change `src/controller/hosts/lost-host.ts`; change `src/controller/hosts/lost-host.test.ts`
- Gives:
  - `lostHostEffect` in `src/controller/hosts/lost-host.ts`: `lostHostEffect(deps: LifecycleDeps, hostId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "not_offline">>`
  - `forgetWorkspacesOfLostHost` in `src/controller/hosts/lost-host.ts`: `forgetWorkspacesOfLostHost(deps: LifecycleDeps, hostId: string, command: { by: ActionCaller; effect: string }, operationId: string): Promise<Outcome<Removal[], "not_offline" | "person_only" | "not_found" | "not_saved" | "effect_changed">>`
- Uses:
  - `forgetWorkspacesOfLostHost` in `src/controller/hosts/lost-host.ts`: `forgetWorkspacesOfLostHost(deps: LifecycleDeps, hostId: string, by: ActionCaller, operationId: string): Promise<Outcome<Removal[], "not_offline" | "person_only" | "not_found" | "not_saved">>` (M3-S12-T08)
  - `RemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `type RemovalEffect = { items: EffectItem[]; losses: OmittedItem[]; failure?: string }` (M3-S12-T03)
  - `stableEffect` in `src/controller/server-interface/effects.ts`: `stableEffect(effect: RemovalEffect): RemovalEffect // each item has an empty name` (M3-S12-T04)
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string` (M3-S2-T09)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: ActionCaller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `workspace.savedWork` in `src/shared/records/projects.ts`: `workspace record, new field savedWork?: SavedWork & { valid: boolean }` (M3-S11-T09b)
  - `readRef` in `src/controller/git-flow/workspace-refs.ts`: `readRef(clock: Clock, mirror: string, ref: string): Promise<Outcome<Found<string>, GitRefusal>>` (M1-S5-T10)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleDeps.hostState` in `src/controller/lifecycle/start.ts`: `hostState(hostId: string): HostState` (M3-S12-T07c)
  - `LifecycleBench.setHostState` in `src/testing/lifecycle-bench.ts`: `setHostState(hostId: string, state: HostState): void` (M3-S12-T07c)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)

**Goal.** The confirmation of a lost host replaces its workspaces by removal records with the saved work and the loss, and only for the list that the person saw.

**Steps**
1. For each workspace, find its last saved commit in `controllerFiles(deps.dirs).mirror(<project>)`: the reference `refs/mindhead/<id>/snapshot`, else `refs/mindhead/<id>/head`, which a fetch or a publication set. Its time is `git show -s --format=%ct <commit>`.
2. Export `lostHostEffect`. It has one item `{ kind: "workspace", id, name, action: "delete" }` and one loss for each workspace. The `path` of the loss is the workspace name, and its type is `other`.
3. The `cause` of the loss is `Saved: commit <12 digits> of <time in the ISO form in UTC>, reference <reference>. All later work is lost.`, or `Saved: none. All work is lost.` If git gives `failure` or `unknown`, it is `Saved: not known. Work can be lost.`
4. `id` is `effectIdentifier(stableEffect(effect))`. In `forgetWorkspacesOfLostHost`, compare it with `command.effect` after the checks of the person and of the host state. A difference gives `effect_changed`.
5. Put the `cause` into `confirmedLoss` of the removal record, in the place of the fixed text of M3-S12-T08.
6. If only `head` exists, set `refs/mindhead/<id>/snapshot` to its commit with `git update-ref` before the records change. The `savedWork` for `makeRemovalRecord` then has a report with `result: "incomplete"`, this commit as `head` and `snapshot`, `index: null`, and the one reference.
7. Read `deps.hostState(hostId)` a second time immediately before the store write. The operation deletes no reference and sends no command to the host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-61: a host that is online or connecting is refused` | `src/controller/hosts/lost-host.test.ts` | After `setHostState` with each of the two states, the two functions give `not_offline`, and no record changes. |
| `HST-62: a confirmation of an agent is refused` | same | The kinds `agent`, `orchestrator` and `automatic` give `person_only`, and no record changes. |
| `HST-64 HST-65: each workspace gets a removal record with its data` | same | A host with two workspaces, one with a snapshot. The store has two removal records with `hostLost: true` and no workspace record of the host. The first one has `saved`, and each `confirmedLoss` is equal to the `cause` of the effect. |
| `SNP-59: the references in the mirror stay` | same | `git for-each-ref refs/mindhead/` prints the same lines as before, and one new `snapshot` for the workspace that had only `head`. After `git gc --prune=now`, `git cat-file -t <commit>` prints `commit`. |
| `SNP-60: a workspace without a commit in the mirror says so` | same | Its removal record has no `saved`, and `confirmedLoss` is `Saved: none. All work is lost.` |
| `HST-61: a new workspace makes the confirmation invalid` | same | Add a workspace record after the effect was read. The result is `effect_changed`, and no record changes. |

**Acceptance**

```sh
bun test src/controller/hosts/lost-host.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The build tree has one function that does the transition T18.

**Common mistakes.** A mirror that cannot be read does not mean "no saved work". The text is then `not known` (ENG-29).

### M3-S13-T10b Serve the confirmation of a lost host

- Size: medium
- Depends on: M3-S13-T10
- Implements: none
- Secondary: HST-61, HST-64
- Read: docs/specs/interfaces/server-interface.md section 4 table 18, the row `host.lost`
- Files: change `src/shared/api/hosts.ts`; change `src/controller/hosts/calls.ts`; change `src/controller/hosts/calls.test.ts`
- Gives:
  - `host.lost` in `src/shared/api/hosts.ts`: `host.lost({ id: string; effect: string; loss: true }): { removed: Removal[] }`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `hostHandlers` in `src/controller/hosts/calls.ts`: `hostHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T06)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `lostHostEffect` in `src/controller/hosts/lost-host.ts`: `lostHostEffect(deps: LifecycleDeps, hostId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "not_offline">>` (M3-S13-T10)
  - `forgetWorkspacesOfLostHost` in `src/controller/hosts/lost-host.ts`: `forgetWorkspacesOfLostHost(deps: LifecycleDeps, hostId: string, command: { by: ActionCaller; effect: string }, operationId: string): Promise<Outcome<Removal[], "not_offline" | "person_only" | "not_found" | "not_saved" | "effect_changed">>` (M3-S13-T10)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** A client confirms a lost host after it saw the effect.

**Steps**
1. In `src/shared/api/hosts.ts`, define `host.lost` with the class `record`. `loss` is `z.literal(true)`: a call without it gives `parameter-not-valid`.
2. In `src/controller/hosts/calls.ts`, register the effect of `host.lost` with `controller.effects.register`. Its function calls `lostHostEffect`.
3. In `hostHandlers`, add `host.lost`. It calls `forgetWorkspacesOfLostHost` with `by: { kind: "person" }` and the effect of the call. The operation identifier is the first 32 hexadecimal digits of the SHA-256 of `host-lost:<operation>`.
4. Map the reasons: `not_found` to `object-not-known`, `not_offline` to `state-not-permitted`, `effect_changed` to `effect-changed`, `not_saved` to `store-not-writable`, `person_only` to `internal-error`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-61: host.lost of an online host is refused` | `src/controller/hosts/calls.test.ts` | On `startTestController` with an engine that answers, the effect and the call give `failure` with the reason `state-not-permitted`. |
| `HST-64: host.lost with the present effect gives the removal records` | same | On `startTestController`, the engine of `makeFakeEngine` stops to answer, thus one host check gives `offline`. The host has two workspace records. `removed` has two entries with `hostLost: true`, and a later `host.remove` gives `success`. |

**Acceptance**

```sh
bun test src/controller/hosts/calls.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The handler does not read the state of the host itself.

### M3-S13-T11 Confirm a lost host from the command line

- Size: small
- Depends on: M3-S13-T10b
- Implements: HST-63, SNP-58
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/interfaces/command-line.md section 4, the row `host lost`
- Files: change `src/cli/commands/host.ts`; create `src/cli/commands/host-lost.test.ts`
- Gives:
  - `mindhead host lost` in `src/cli/commands/host.ts`: `mindhead host lost <host>`
- Uses:
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]` (M3-S2-T06b)
  - `host.lost` in `src/shared/api/hosts.ts`: `host.lost({ id: string; effect: string; loss: true }): { removed: Removal[] }` (M3-S13-T10b)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult` (M3-S2-T09b)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `mindhead removed` in `src/cli/commands/removed.ts`: `mindhead removed` (M3-S11-T12c)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** `mindhead host lost <host>` shows each workspace with its last saved commit and its possible loss, and then asks the person.

**Steps**
1. In `host.ts`, replace the answer `function-not-available` of `host lost`. Find the host with `selectHost`.
2. Before the question, print on standard error `Mindhead forgets the workspaces of <host>. If the host answers again, they come back as adopted workspaces.`
3. Call `confirmEffect` for `host.lost`. It prints each workspace and each loss with the commit, its time and the reference, and asks. Without a terminal, it makes a confirmation request, and the command ends with the code 3.
4. After its `success`, send `host.lost` with the effect identifier and `loss: true`. For each other result, return `confirmResult`.
5. After the success, print one line for each removal record: `<name>: <mirror> <saved>`, or `<name>: no saved work`. Then print `Next step: mindhead host rm <host>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-63 SNP-58: the command shows each workspace before the question` | `src/cli/commands/host-lost.test.ts` | `runWithAnswer` against `serveController` of a `startTestController` whose engine gives no answer. Its `offline` host has the workspaces `red` (with a snapshot) and `blue` (without) in the store. The output before `Continue? [y/N]` contains `red`, `blue`, the first 12 digits of the commit, its time, its reference and `Saved: none`. |
| `HST-63: the answer no changes nothing` | same | After `n`, the exit code is 1, and the two workspace records and the host record are the same as before. |
| `HST-63: the answer yes writes the removal records` | same | After `y`, the exit code is 0, `mindhead removed` prints `red` and `blue`, and `mindhead host rm <host>` exits with 0. |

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
- Files: change `src/controller/hosts/lost-host.ts`; change `src/controller/hosts/lost-host.test.ts`; create `tests/e2e/lost-host.test.ts`
- Gives: none
- Uses:
  - `forgetWorkspacesOfLostHost` in `src/controller/hosts/lost-host.ts`: `forgetWorkspacesOfLostHost(deps: LifecycleDeps, hostId: string, command: { by: ActionCaller; effect: string }, operationId: string): Promise<Outcome<Removal[], "not_offline" | "person_only" | "not_found" | "not_saved" | "effect_changed">>` (M3-S13-T10)
  - `endStart` in `src/controller/lifecycle/start.ts`: `endStart(deps: LifecycleDeps, workspaceId: string, cause: "stop_command" | "removal_command"): Promise<void>` (M2-S8-T03)
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }` (M2-S7-T02)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId, projectId, deps, clock, engine, directory, addWorkspace, read, stop` (M2-S7-T01b)
  - `mindhead host lost` in `src/cli/commands/host.ts`: `mindhead host lost <host>` (M3-S13-T11)
  - `mindhead ls` in `src/cli/commands/workspaces.ts`: `mindhead ls [--archived] [--json]` (M3-S2-T08b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `connectLifecycle` in `src/controller/lifecycle/host-events.ts`: `connectLifecycle(deps: LifecycleDeps, continueRemoval?: ContinueRemoval): { reconcile: ReconcileHost; settled(): Promise<void>; stop(): void }` (M2-S8-T05)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** If a lost host answers again, its containers and volumes stay, and the clients show its workspaces as adopted.

**Steps**
1. After `forgetWorkspacesOfLostHost`, the host record stays with the state `offline`, and the host checks continue. When the host answers, `reconcile` of `connectLifecycle` adopts each workspace that has no record (M2-S8-T08). A takeover then gives control (LFC-59).
2. In `forgetWorkspacesOfLostHost`, run the store write in the lock of each workspace of the host, in the sequence of the identifiers. A stop, a start or a removal in progress ends first: its engine command gets the abort signal of `WorkspaceLocks` and gives `unknown`.
3. After the write, no sequence for these workspaces is in the lock, thus none continues when the host answers.
4. In the end-to-end test, call `serveTarget`, start a test server with its own directory and port, add it as a host and make two workspaces on it. Then end the server and its connections: the next host check gives `offline`.
5. Confirm the loss with `mindhead host lost`, start the server again with the same directory, and wait for the state `online`. After the test, remove the engine objects of the two workspaces with the cleanup of the target.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-66: a lost host that answers again gives adopted workspaces` | `tests/e2e/lost-host.test.ts` | `ps --all` and `volume ls` of the engine print the same names before the loss and after the return. `mindhead ls` prints the two workspaces with the word `adopted`. |
| `HST-66: a removal that was in progress does not continue` | `src/controller/hosts/lost-host.test.ts` | The bench holds `volume rm` of a workspace in `removing` with `engine.hold`. After the loss, `setHostState` with `online` and one `reconcile` with its container, `commands()` has no new `rm`, and the workspace record has `adopted: true`. |

**Acceptance**

```sh
bun test src/controller/hosts/lost-host.test.ts
bun test tests/e2e/lost-host.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the test, the engine has no object with the label of the test controller.

**Common mistakes.** `sshd-stop.sh` deletes the directory with the keys. To end the server and keep the keys, end the process of the process file and its connection processes in the test.

### M3-S13-T13 Pass the end-to-end suite on the SSH target

- Size: medium
- Depends on: M3-S13-T12
- Implements: none
- Secondary: TRN-2, TRN-6
- Read: docs/build/conventions.md section 6.4; docs/specs/hosts/transport.md section 4 "The engine and its command line"
- Files: create `tests/e2e/remote-host.test.ts`
- Gives: none
- Uses:
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `mindhead new` in `src/cli/commands/workspaces.ts`: `mindhead new "<task>" [--project <name>] [--host <name>] [--harness <name>] [--model <name>] [--name <name>] [--base <branch>]` (M3-S2-T08b)
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]` (M3-S2-T11)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `mindhead host add` in `src/cli/commands/host.ts`: `mindhead host add <SSH target> [--name <name>] [--port <n>] [--identity <file>] [--engine <engine>] [--logins on|off]` (M3-S2-T06b)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** Each end-to-end test passes with the remote host in the place of the local one, and Mindhead leaves no program outside the engine there.

**Steps**
1. In `remote-host.test.ts`, call `serveTarget`, add the host with `mindhead host add <user>@127.0.0.1 --port <port> --logins off`, start a workspace on it with the scripted harness, and remove it with `mindhead rm`.
2. Before the start and after the removal, record the files below the home directory of the user, outside the storage of the engine, and the processes of the user whose command contains `mindhead`.
3. Run the complete suite one time with `podman@local` and one time with the SSH target, as `Acceptance` shows.
4. This card changes no product code and no other test. If a test fails only on the SSH target, write a question into `docs/build/questions.md` with the name of the test, its output and the cause. Look for: a path of the local machine in an engine command; a file that must go through standard input (TRN-6); a word that is not quoted (TRN-7); a time limit that includes a wait.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-2 TRN-6: a workspace on a remote host leaves no program there` | `tests/e2e/remote-host.test.ts` | The workspace is `running`, and its commit is in the mirror. The two lists of files are equal, and the list of processes has no new entry, except the processes of the test itself. |

**Acceptance**

```sh
bun test tests/e2e/remote-host.test.ts
bun run test:e2e
MINDHEAD_E2E_HOSTS="$(sh scripts/e2e/sshd-start.sh)" bun run test:e2e; echo "exit $?"
sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: `1 pass`, `0 fail`; `0 fail`; `0 fail` and `exit 0`; exit code 0; exit code 0.

**Done when**
- [ ] No test of `tests/e2e/` has a branch on the text `ssh`, other than the tests that start their own server.
- [ ] `git diff` shows no change of a time limit in `tests/e2e/`.

### M3-S13-T14 Show the remote host in the demonstrations

- Size: small
- Depends on: M3-S13-T13
- Implements: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s13.ts`; change `scripts/demo/m3.sh`; change `.github/workflows/e2e.yml`
- Gives:
  - `scripts/dev/demo-m3-s13.ts`: `bun scripts/dev/demo-m3-s13.ts`
- Uses:
  - `scripts/demo/m3.sh`: `sh scripts/demo/m3.sh [<test target>]` (M3-S12-T13)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `mindhead host login` in `src/cli/commands/host.ts`: `mindhead host login <host> [--workspaces <n>]` (M3-S13-T08b)
  - `mindhead host lost` in `src/cli/commands/host.ts`: `mindhead host lost <host>` (M3-S13-T11)
  - `mindhead ls` in `src/cli/commands/workspaces.ts`: `mindhead ls [--archived] [--json]` (M3-S2-T08b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `mindhead host add` in `src/cli/commands/host.ts`: `mindhead host add <SSH target> [--name <name>] [--port <n>] [--identity <file>] [--engine <engine>] [--logins on|off]` (M3-S2-T06b)

**Goal.** The exit demonstration of M3 passes on the SSH test target, and one script shows the parts of this sprint.

**Steps**
1. In `scripts/demo/m3.sh`, accept a target `podman@ssh://<user>@<host>[:<port>]`. Add the host with `mindhead host add` and use `--host` for the workspace. If the directory of `sshd-start.sh` has `bin/ssh`, put this `bin` first into `PATH`.
2. A target with the engine `docker` prints `target not supported before M3-S14` and exits with 2.
3. Create `scripts/dev/demo-m3-s13.ts`. Step 1 starts the test server and adds the host. Step 2 runs `mindhead host login <host> --workspaces 20` and prints the number of control sockets, 4. Step 3 starts a workspace on the host and prints its commit in the mirror.
4. Step 4 ends the server, waits for `offline`, and runs `mindhead host lost` with the answer `y`. Step 5 starts the server again and prints `mindhead ls` with the word `adopted`. Step 6 does a takeover, removes the workspace and prints the empty engine lists.
5. In `.github/workflows/e2e.yml`, install `openssh-server`, start the test server with the script, and run `bun run test:e2e` with `podman@local` and the printed entry in `MINDHEAD_E2E_HOSTS`.
6. Each command that asks gets its answer through `bun src/testing/run-with-answer.ts y -- <command>`. The scripts end the server and remove their engine objects also after a failure.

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
