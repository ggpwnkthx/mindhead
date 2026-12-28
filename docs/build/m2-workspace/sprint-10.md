# M2-S10 Nested engine

Milestone: M2 workspace
Sprint: M2-S10
Depends on: M2-S9
Requirements: HST 23-26; NST 1-32; TST 13
Specifications: docs/specs/hosts/hosts.md, docs/specs/isolation/nested-engine.md, docs/specs/quality/testing.md
Tasks: 12
New dependencies: none

## Goal

A workspace whose setting is on has its own rootless engine, and its agent builds and runs containers with it.
Each limit of the engine container has a check, and a host that cannot run a nested engine tells why.
This sprint ends the milestone: the exit demonstration shows a workspace from its start to its end.

## Prerequisites

The earlier sprints of the milestone are complete, and the kernel permits a nested engine.

```sh
bun run check
bun run trace M2-S9
sysctl -n user.max_user_namespaces
test -w /dev/fuse && test -w /dev/net/tun && echo devices
```

Expected: exit code 0; `0 requirements without a test`; a number above 0; `devices`.

## Deliveries

- D1: The nested engine service runs in the workspace and the agent can run a nested container (NST-1 to NST-12) (M2-S10-T01, M2-S10-T04, M2-S10-T08, M2-S10-T09, M2-S10-T11)
- D2: The user, group, device, path and system call limits of NST-13 to NST-32 hold (M2-S10-T02, M2-S10-T03, M2-S10-T05, M2-S10-T06, M2-S10-T07, M2-S10-T11)
- D3: The host examination reports if a host can run the nested engine (HST-23 to HST-26) (M2-S10-T10)
- D4: An end-to-end test shows that root in a nested container is an unprivileged user on the host (TST-13) (M2-S10-T11)
- D5: `bun scripts/demo/m2.ts` passes (M2-S10-T12)

## Tasks

### M2-S10-T01 Run the nested engine service from its image

- Size: medium
- Depends on: none
- Implements: NST-3, NST-4, NST-11
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/hosts/images.md table 1 row "Engine image"
- Files: create or change `images/engine/Containerfile`; create `images/engine/start.sh`; change the image list below `src/controller/images/`; create `tests/e2e/nested-engine-image.test.ts`

**Goal.** The engine image starts a rootless Podman service that answers on the loopback address only.

**Steps**
1. In `images/engine/Containerfile`, start from the operating system image of the settings with its digest. Install `podman`, `fuse-overlayfs`, `uidmap`, `netavark`, `aardvark-dns`, `passt`, `crun` and `tini` with `apt-get`, by the download rules of the other image definitions.
2. Make the user and the group `engine` with the number 59000 and the home directory `/storage/home`. Make `/storage` and `/workspace` with the owner `59000:59000`.
3. Write `/etc/containers/storage.conf` with the driver `overlay`, the mount program `/usr/bin/fuse-overlayfs`, `graphroot = "/storage/containers"` and `runroot = "/run/engine/containers"`. Write `/etc/containers/containers.conf` with `cgroups = "disabled"` and `events_logger = "file"`.
4. `start.sh` makes `/storage/home`, `/storage/tmp` and `/run/engine`, sets `HOME=/storage/home`, `TMPDIR=/storage/tmp` and `XDG_RUNTIME_DIR=/run/engine`, and then runs `exec podman system service --time=0 tcp://127.0.0.1:2375`.
5. Set the entry point `["/usr/bin/tini", "--", "/opt/mindhead/engine/start.sh"]` and the user `59000:59000`. Add the image to the build of M1-S3 with the type `engine`.
6. In the test, start the image with the option list `TRIAL_OPTIONS` of the test file: user 59000, `--cap-drop=ALL`, `--cap-add=SETUID,SETGID`, the devices `/dev/fuse` and `/dev/net/tun`, `--security-opt` with `seccomp=unconfined`, `label=disable` and `unmask=ALL`, `--read-only`, a volume at `/storage`, and `tmpfs` at `/run` and `/tmp`. T06 replaces `seccomp=unconfined`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-3: the service listens only on the loopback address` | `tests/e2e/nested-engine-image.test.ts` | `/proc/net/tcp` and `/proc/net/tcp6` of the container have one listener: `127.0.0.1` with the port 2375. A GET of `/_ping` in the container gives `OK`. |
| `NST-4: the service has no idle timeout` | same | The command line of the service process contains `--time=0`. |
| `NST-11: the home directory of the service is in the storage volume` | same | `/proc/<pid>/environ` of the service has `HOME=/storage/home`. |

**Acceptance**

```sh
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The image has no program of the main container and no socket of the host.
- [ ] The word `unconfined` for seccomp is only in the test file.

**Out of scope.** The options that the controller uses (T04 to T07).

**Common mistakes.** Do not start the service with a Unix socket in addition. Do not listen on `0.0.0.0` to make a test reach it: use an engine `exec`. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared src/testing`, use it, and do not make a second one.

### M2-S10-T02 Remove privilege bits from the engine image

- Size: small
- Depends on: M2-S10-T01
- Implements: NST-17, NST-18, NST-19
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities"
- Files: change `images/engine/Containerfile`; change `tests/e2e/nested-engine-image.test.ts`

**Goal.** No file of the engine image gives more privileges than the two map programs need.

**Steps**
1. At the end of the last build step that installs files, run `find / -xdev -type f -perm /6000 -exec chmod ug-s {} +`.
2. After that, run `setcap cap_setuid+ep` for the path of `newuidmap` and `setcap cap_setgid+ep` for the path of `newgidmap`. The sequence is important: `chmod` can remove file capabilities.
3. Remove the file capabilities of each other file: list them with `getcap -r /` and call `setcap -r` for each file other than the two.
4. Let the build stop if `getcap -r /` then prints other than exactly the two expected lines, or if `find` still finds a file with one of the two bits.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-17: no regular file has a setuid or setgid bit` | `tests/e2e/nested-engine-image.test.ts` | `find / -xdev -type f -perm /6000` in the container prints nothing. |
| `NST-18: newuidmap has only cap_setuid` | same | `getcap` prints `cap_setuid=ep` for `newuidmap`. |
| `NST-19: newgidmap has only cap_setgid` | same | `getcap` prints `cap_setgid=ep` for `newgidmap`, and `getcap -r /` lists no third file. |

**Acceptance**

```sh
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The checks of step 4 are in the image build and not only in the test.

**Common mistakes.** `getcap` prints `=ep` in newer versions and `+ep` in older ones. Accept the two forms. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared src/testing`, use it, and do not make a second one.

### M2-S10-T03 Select the subordinate identifiers

- Size: medium
- Depends on: M2-S10-T01
- Implements: NST-14, NST-15, NST-16
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities"
- Files: create `src/controller/nested-engine/subordinate-ids.ts`; create `src/controller/nested-engine/subordinate-ids.test.ts`; change `images/engine/Containerfile`; change `tests/e2e/nested-engine-image.test.ts`

**Goal.** The engine image has the number ranges that agree with the user namespace of the host engine.

**Steps**
1. In `subordinate-ids.ts`, export `subordinateRanges(userNamespace: Outcome<boolean>): Outcome<{ first: number; count: number }[], "not_known">`. The value comes from the host facts of M1-S2 (rootless engine, or user namespace on).
2. With a user namespace, the ranges are `{ first: 1, count: 58999 }` and `{ first: 59001, count: 6535 }`. Without one, the range is `{ first: 2000000000, count: 65536 }`. A fact that is not known gives `failure("not_known", ...)`, and no image is built.
3. Export `subordinateFile(ranges): string`, which gives one line `engine:<first>:<count>` for each range.
4. Give this text to the build as the argument `SUBORDINATE_IDS`, and write it to `/etc/subuid` and to `/etc/subgid`. The argument is a build input, thus the image name differs for the two cases (IMG-20).
5. Stop the build if the argument is empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-15: a host with a user namespace gets two ranges` | `src/controller/nested-engine/subordinate-ids.test.ts` | The last numbers are 58999 and 65535. The numbers 0 and 59000 are in no range. |
| `NST-16: a host without a user namespace gets the high range` | same | The range is 2000000000 to 2000065535. |
| `NST-16: a fact that is not known gives no range` | same | The result is a `failure`, and not the ranges of one of the two cases. |
| `NST-14: users and groups have the same ranges` | `tests/e2e/nested-engine-image.test.ts` | The two files in the image have the same bytes. A build with the other argument gives a different image name. |

**Acceptance**

```sh
bun test src/controller/nested-engine/subordinate-ids.test.ts
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The two files come from one argument.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared src/testing`, use it, and do not make a second one.

### M2-S10-T04 Create the engine container of a workspace

- Size: medium
- Depends on: M2-S10-T01, M2-S10-T03
- Implements: NST-1, NST-2, NST-7, NST-8, NST-9, NST-10, NST-12
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/interfaces/data-model.md tables 11 to 13
- Files: create `src/controller/nested-engine/engine-container.ts`; create `src/controller/nested-engine/engine-container.test.ts`; create `tests/e2e/nested-engine.test.ts`

**Goal.** A workspace with a nested engine has a second container that shares the network and the code of the main container, and nothing else of it.

**Steps**
1. In `engine-container.ts`, export the pure function `engineContainerOptions(input: { workspaceId; projectId; image; processLimit; engine: "podman" | "docker"; appArmor: Outcome<boolean> }): Outcome<string[], "not_known">`. T05 and T06 add the security options.
2. The name is `mindhead-<workspace identifier>-engine`, with the labels `mindhead.managed=1`, `mindhead.workspace`, `mindhead.project` and `mindhead.role=engine`. The network is `container:mindhead-<workspace identifier>`. The user is `59000:59000` and the root file system is read-only.
3. The mounts are the code volume at `/workspace`, the volume `mindhead-<workspace identifier>-engine` at `/storage`, and `tmpfs` with `nosuid,nodev` at `/run` and `/tmp`, with the mode `1777`. There is no other mount.
4. The process limit is the larger of 2048 and the limit of the workspace. Export `MINIMUM_ENGINE_PROCESSES = 2048 // NST-12`.
5. Export `createEngineContainer(deps, workspaceId): Promise<Outcome<true, "refused">>`. It makes the volume if it is absent and removes an old engine container of this workspace, then it makes and starts the container.
6. After an `unknown` answer to `create`, read the container before a second `create` (ENG-19).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-7 NST-8 NST-9 NST-10: the engine container has only its mounts` | `src/controller/nested-engine/engine-container.test.ts` | The options have the code volume, the storage volume of this workspace and two `tmpfs` mounts. No option names the home volume, the owner volume or a path that ends in `.sock`. Two workspaces have different storage volumes. |
| `NST-12: the process limit is at least 2048` | same | The workspace limits 512 and 4096 give 2048 and 4096. |
| `NST-1 NST-2: the engine container shares only the network` | `tests/e2e/nested-engine.test.ts` | The two containers have different identifiers, the same `/proc/self/ns/net` and different `/proc/self/ns/pid` and `/proc/self/ns/mnt`. |
| `NST-9: a file of the workspace is in the engine container` | same | A file that the main container makes in `/workspace` is at the same path with the same contents. |

**Acceptance**

```sh
bun test src/controller/nested-engine/engine-container.test.ts
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `engineContainerOptions` is the one place that makes the options, also for the deep examination later.

**Out of scope.** The start sequence (T09).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared src/testing`, use it, and do not make a second one.

### M2-S10-T05 Limit the privileges of the engine container

- Size: small
- Depends on: M2-S10-T04
- Implements: NST-20, NST-21, NST-23, NST-25, NST-26, NST-27, NST-28
- Read: docs/specs/isolation/nested-engine.md section 4 "Devices and access controls"
- Files: change `src/controller/nested-engine/engine-container.ts`; change `src/controller/nested-engine/engine-container.test.ts`; change `tests/e2e/nested-engine.test.ts`

**Goal.** The engine container has exactly the two capabilities, the two devices and the path options that a rootless engine needs.

**Steps**
1. Add `--cap-drop=ALL`, `--cap-add=SETUID` and `--cap-add=SETGID`. Add no `no-new-privileges`, with a comment that names NST-21 and the reason: the two map programs need their file capabilities.
2. Add `--device /dev/net/tun` and `--device /dev/fuse`.
3. For `podman` add `--security-opt unmask=ALL`. For `docker` add `--security-opt systempaths=unconfined`. The engine kind selects one of the two with a `switch`.
4. Add `--security-opt label=disable` for each host. Add `--security-opt apparmor=unconfined` if the host fact for AppArmor is `success(true)`. If it is not known, the function gives `failure("not_known", ...)` with the name of the fact.
5. Export the constants `ENGINE_CAPABILITIES = ["SETUID", "SETGID"]` and `ENGINE_DEVICES = ["/dev/net/tun", "/dev/fuse"]`. The audit uses the same constants.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-25 NST-26: each engine gets its path option` | `src/controller/nested-engine/engine-container.test.ts` | `podman` has `unmask=ALL` and not `systempaths`. `docker` has `systempaths=unconfined` and not `unmask`. |
| `NST-27 NST-28: the access control options` | same | With AppArmor the options have `apparmor=unconfined`; without it they do not. `label=disable` is there each time. A fact that is not known gives a `failure`. |
| `NST-20 NST-21: the kernel shows the two capabilities` | `tests/e2e/nested-engine.test.ts` | In `/proc/1/status` of the engine container, `CapBnd` is `00000000000000c0` and `NoNewPrivs` is `0`. |
| `NST-23: the engine report has the two devices` | same | `Devices` of the engine report has only `/dev/net/tun` and `/dev/fuse`. |

**Acceptance**

```sh
bun test src/controller/nested-engine/engine-container.test.ts
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] No option of the main container or the gate changed.

**Common mistakes.** SETGID is bit 6 and SETUID is bit 7, thus the mask is `0xc0`. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared src/testing`, use it, and do not make a second one.

### M2-S10-T06 Apply the engine profile

- Size: medium
- Depends on: M2-S10-T05
- Implements: NST-29, NST-30, NST-31, NST-32
- Read: docs/specs/isolation/nested-engine.md section 4 "System calls" and the table below NST-32
- Files: create `src/controller/nested-engine/engine-profile.ts`; create `src/controller/nested-engine/engine-profile.test.ts`; create `src/testing/seccomp-evaluator.ts`; change `src/controller/nested-engine/engine-container.ts`; change `tests/e2e/nested-engine-image.test.ts`; change `tests/e2e/nested-engine.test.ts`

**Goal.** The system call filter of the engine container is the workspace profile with 14 more calls, and nothing else.

**Steps**
1. In `engine-profile.ts`, export `ENGINE_CALLS` with the 14 names of NST-31 in their sequence.
2. Export the pure function `makeEngineProfile(workspaceProfile: SeccompProfile): SeccompProfile`. It copies the Mindhead workspace profile of M2-S1, removes each rule entry for a name of `ENGINE_CALLS`, also the rule for `clone` with a mask and the rule for `clone3` with the error 38, and adds one rule `SCMP_ACT_ALLOW` for the 14 names without a condition.
3. If a removed rule has other names in its list, keep the rule for those names. The default action stays `SCMP_ACT_ERRNO`.
4. Give the profile to the engine through standard input, with the function that M2-S1 uses for the workspace profile (TRN-6). Add the option in `engine-container.ts`.
5. In `src/testing/seccomp-evaluator.ts`, export `evaluate(profile, call: string, args: bigint[], capabilities: string[]): "allow" | "errno"`. It applies `names`, `args`, `includes.caps` and `excludes.caps` of each rule.
6. Remove `seccomp=unconfined` from `TRIAL_OPTIONS` of `tests/e2e/nested-engine-image.test.ts` and use the engine profile there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-30: the default action is an error` | `src/controller/nested-engine/engine-profile.test.ts` | `defaultAction` is `SCMP_ACT_ERRNO`. |
| `NST-31: the profile adds exactly 14 calls` | same | The set of names that each profile permits without a condition, for the capabilities SETUID and SETGID. The difference is exactly the table of NST-31, and no name is absent. |
| `NST-32: bpf and keyctl are refused` | same | `evaluate` with SETUID and SETGID gives `errno` for the two, and also for `fsopen`, `init_module` and `perf_event_open`. |
| `NST-29: the engine container has the filter` | `tests/e2e/nested-engine.test.ts` | `Seccomp` in `/proc/1/status` is `2`. `unshare -U true` succeeds in the engine container and fails in the main container. |

**Acceptance**

```sh
bun test src/controller/nested-engine/engine-profile.test.ts
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The repository has no second profile file: the engine profile comes from the workspace profile.
- [ ] `grep -rn 'seccomp=unconfined' src tests images` prints nothing.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/containers src/controller/nested-engine images`, use it, and do not make a second one.

### M2-S10-T07 Audit the engine container

- Size: small
- Depends on: M2-S10-T05, M2-S10-T06
- Implements: NST-22, NST-24
- Read: docs/specs/isolation/nested-engine.md requirements NST-20 to NST-24; docs/specs/isolation/containers.md section 4 "Audit sequence"
- Files: change the audit rules below `src/controller/containers/`; create `src/controller/nested-engine/engine-audit.test.ts`

**Goal.** The audit accepts the engine container with its two exceptions and refuses each other one.

**Steps**
1. Give the audit of M2-S2 the role `engine` with its limits: the capabilities `ENGINE_CAPABILITIES`, the devices `ENGINE_DEVICES`, both from `src/controller/nested-engine/engine-container.ts`, and no demand for `no-new-privileges`.
2. All other checks of the main container also apply to this role: user, no privileged mode, read-only root, mount types, socket names, and namespaces. The network mode must be `container:` with the main container of the same workspace.
3. Compare names of capabilities without the prefix `CAP_` and in capital letters. A device entry counts by its path on the host.
4. The identity of the filter must be that of `makeEngineProfile` (ISO-40). A report without evidence of the profile fails the audit.
5. A field that the audit needs and that is absent from the report fails the audit, with the name of the field.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-22: an added capability is refused` | `src/controller/nested-engine/engine-audit.test.ts` | A correct report passes. The same report with `SYS_ADMIN` in `CapAdd`, and then in `BoundingCaps`, fails with the name of the capability. |
| `NST-24: a third device is refused` | same | The report has `/dev/kvm` in addition. The audit fails with this path. |
| `NST-22: the main container still permits no capability` | same | `SETUID` in the report of the main container fails the audit. |
| `NST-24: the network of a different container is refused` | same | The network mode names a container of a different workspace. The audit fails. |

**Acceptance**

```sh
bun test src/controller/nested-engine/engine-audit.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The exceptions are a table by role. No check is switched off for a role by an `if` in its code.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller/containers src/controller/nested-engine`, use it, and do not make a second one.

### M2-S10-T08 Let the supervisor confirm the nested engine

- Size: medium
- Depends on: M2-S10-T06
- Implements: NST-5, NST-6
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/interfaces/link-messages.md row `engine.wait`
- Files: create `src/supervisor/engine-wait.ts`; create `src/supervisor/engine-wait.test.ts`; change the method table of the supervisor below `src/supervisor/`; change the environment of the main container below `src/controller/containers/`; change `tests/e2e/nested-engine.test.ts`

**Goal.** The programs of the main container find the nested engine, and the supervisor tells when it answers.

**Steps**
1. In `src/supervisor/engine-wait.ts`, export `waitForEngine(clock: Clock, address: string): Promise<EngineAnswer>` with `type EngineAnswer = { ready: true } | { ready: false; cause: string }`.
2. It sends a GET for `/_ping` each 500 milliseconds. The body `OK` with the status 200 gives `ready: true`. After 45 seconds the answer is `ready: false` with the last cause. The time limit of the request on the link is 60 seconds, thus the answer still arrives.
3. Register `engine.wait` with the parameter `{ details: true }` and the address `http://127.0.0.1:2375`. Without `details`, answer only `true` or `false`. Name the function in the list of `hello`.
4. If a workspace has a nested engine, add `DOCKER_HOST=tcp://127.0.0.1:2375` and `CONTAINER_HOST=tcp://127.0.0.1:2375` to the environment of the main container. Without a nested engine, the two are absent.
5. In the end-to-end test, make the engine container with `createEngineContainer` of `src/controller/nested-engine/engine-container.ts`, and then send `engine.wait` on the link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-6: the supervisor confirms only an engine that answers` | `src/supervisor/engine-wait.test.ts` | A server that starts after some tries gives `ready: true`. No server gives `ready: false` with a cause after 45 seconds of the test clock. A server with the status 500 does not count as an answer. |
| `NST-5: the clients in the main container reach the nested engine` | `tests/e2e/nested-engine.test.ts` | The two variables have the value of NST-5 in a terminal of the agent. After `engine.wait`, `docker info` and `podman info` exit with 0. |
| `NST-5: a workspace without a nested engine has no variables` | same | `DOCKER_HOST` and `CONTAINER_HOST` are absent. |

**Acceptance**

```sh
bun test src/supervisor/engine-wait.test.ts
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The address is one constant for the variables and the supervisor.

**Out of scope.** The step of the start (T09).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared`, use it, and do not make a second one.

### M2-S10-T09 Start the nested engine before the agent

- Size: medium
- Depends on: M2-S10-T07, M2-S10-T08
- Implements: NST-6
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/workspaces/lifecycle.md section 4.5 item 6
- Files: create `src/controller/nested-engine/start-engine.ts`; create `src/controller/nested-engine/start-engine.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/lifecycle/stop-containers.ts`; change `src/controller/lifecycle/read-before-start.ts`; change `tests/e2e/nested-engine.test.ts`

**Goal.** The agent starts only after the nested engine answered and the second audit passed.

**Steps**
1. In `start-engine.ts`, export `startNestedEngine(context): Promise<Outcome<true, "not_ready" | "audit_failed" | "refused">>`.
2. Its sequence is: `createEngineContainer` of `src/controller/nested-engine/engine-container.ts`, the request `engine.wait`, and only after `ready: true` the audit of all containers of the workspace with a new supervisor report.
3. `ready: false` gives `failure("not_ready", <cause>)`. No answer, and an answer without the field `ready`, give `unknown`. An audit with an error gives `failure("audit_failed", ...)`. Each of them ends the start as a failed start, and no agent starts.
4. Use the function as the step `nested_engine` in `makeStartSteps`. A workspace without a nested engine skips the step.
5. Let `stopContainers` and `replaceContainers` handle the engine container before the main container, because it uses the network of the main container.
6. A start that continues after an interruption makes the engine container again if it does not run, and keeps its volume.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-6: no second audit before the engine answers` | `src/controller/nested-engine/start-engine.test.ts` | The test supervisor holds the answer to `engine.wait`. The recorded commands have no `inspect` of the audit until the answer comes. |
| `NST-6: an engine that does not answer starts no agent` | same | `ready: false`, and then no answer. The start ends with a cause, and no `term.open` went out. |
| `NST-6 ISO-22: a second audit that fails starts no agent` | same | The engine report of the engine container has a third device. The start ends, and no `term.open` went out. |
| `NST-6 ISO-22: the second audit covers three containers` | `tests/e2e/nested-engine.test.ts` | `createWorkspace` with a nested engine reaches `running`. The stored audit result has the main container, the gate and the engine container, with a time after the answer of `engine.wait`. |
| `NST-6: a stop and a start keep the images of the nested engine` | same | A volume file in `/storage` is there after a stop and a start. |

**Acceptance**

```sh
bun test src/controller/nested-engine/start-engine.test.ts
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The step has no path from `unknown` to the agent start.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared`, use it, and do not make a second one.

### M2-S10-T10 Report if a host can run a nested engine

- Size: medium
- Depends on: M2-S10-T09
- Implements: HST-23, HST-24, HST-25, HST-26
- Read: docs/specs/hosts/hosts.md section 4.5 with table 2
- Files: create `src/controller/nested-engine/host-conditions.ts`; create `src/controller/nested-engine/host-conditions.test.ts`; change the host examination below `src/controller/hosts/`; change `src/controller/lifecycle/start.ts`

**Goal.** A person learns before a start if a host can run a nested engine, and what to repair.

**Steps**
1. In `host-conditions.ts`, export `type NestedEngineCondition = "user_namespaces" | "apparmor" | "tun" | "fuse"` and `type NestedEngineAnswer = { value: "possible" } | { value: "not_possible"; failed: { condition; repair: string }[] } | { value: "not_known"; cause: string }`.
2. Add these reads to the first read of the host examination: `/proc/sys/user/max_user_namespaces`; `/proc/sys/kernel/apparmor_restrict_unprivileged_userns`; if the file `/etc/apparmor.d/podman` is there; and for `/dev/net/tun` and `/dev/fuse` if each account can read and write the device. Each value is its own `Outcome`.
3. Export the pure function `decideNestedEngine(facts): NestedEngineAnswer`. One condition that is known as bad gives `not_possible` with all bad conditions and the repair text of table 2. Else one fact that is not known gives `not_known` with its name. Else `possible`.
4. The file for the AppArmor restriction is absent on a kernel without this function: only the answer `absent` counts as no restriction. An unreadable file is not known.
5. If the engine runs in a virtual machine, the answer is `not_known` with the cause `only a deep examination can tell`, without a look at the facts (HST-26). The host fact for a virtual machine comes from the engine data of M1-S2.
6. In `createWorkspace` and `startWorkspace`, refuse a workspace with a nested engine on a host with `not_possible` before a record or an object is made, with the conditions and repairs in the message (HST-25). With `not_known`, continue the start, and add the cause to the start result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-23 HST-24: each bad condition gives not possible and its repair` | `src/controller/nested-engine/host-conditions.test.ts` | One bad value at a time for the four conditions. The answer names the condition and the repair text of table 2. Two bad values give two entries. |
| `HST-23: a fact that is not readable gives not known` | same | Each of the facts in turn is `unknown`. The answer is `not_known` with the name of the fact, and not `possible`. |
| `HST-26: an engine in a virtual machine gives not known` | same | All facts are good, and the engine runs in a virtual machine. |
| `HST-25: a workspace is refused before an object is made` | same | The host has `not_possible`. The result is a `failure` with the repair. The engine got no `create`, and the store has no new record. |

**Acceptance**

```sh
bun test src/controller/nested-engine/host-conditions.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The four repair texts are in one table in the code, in the words of table 2.

**Out of scope.** The deep examination (M6-S4).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/shared src/testing`, use it, and do not make a second one.

### M2-S10-T11 Run a nested container without root on the host

- Size: medium
- Depends on: M2-S10-T09
- Implements: NST-13, TST-13
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities"; docs/specs/quality/testing.md section 4 "Real components and stand-ins"
- Files: change `tests/e2e/nested-engine.test.ts`; create `src/testing/nested-rootfs.sh`

**Goal.** An end-to-end test shows that an agent can build and run a nested container and that its root has no privileges outside.

**Steps**
1. `src/testing/nested-rootfs.sh` makes a small root file system in a directory from the programs of the main container: `sh`, `id`, `cat`, `touch`, `sleep` and `stat`, with the libraries that `ldd` names. Thus the test needs no image registry.
2. In the test, run the script in a terminal of the workspace as the agent, and import the result with `tar -C <directory> -c . | docker import - mindhead-test/root`.
3. Run `docker run -d --name probe -v /workspace:/workspace mindhead-test/root sleep 4242`, and then `docker exec probe` with `id -u`, `cat /proc/self/uid_map` and `touch /workspace/from-nested`.
4. Read the owner of `/workspace/from-nested` with `stat -c %u` through an engine command in the engine container.
5. Find the process `sleep 4242` on the host with a host command of the test target, and read the line `Uid:` of `/proc/<pid>/status` there. Compare the parent chain with the process of the engine container, so that a different `sleep` cannot give the answer.
6. Build an image with `docker build` from a two-line file `FROM mindhead-test/root` and `RUN touch /made`, and run it with `podman run`.
7. If a nested command fails, the test prints the last 40 lines of the engine container log. Correct the options or the image of the earlier tasks only by a question: their limits are requirements.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-13: nested root writes files as user 59000` | `tests/e2e/nested-engine.test.ts` | `id -u` in the nested container prints `0`. The owner of the file in the engine container is `59000`. |
| `TST-13: nested root is an unprivileged user on the host` | same | The first number of `Uid:` on the host is not 0, and `uid_map` of the nested container maps 0 to a number that is not 0. |
| `NST-13: the agent builds and runs an image` | same | The build and the run exit with 0, and `/made` is in the container. |

**Acceptance**

```sh
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The test uses no public image.
- [ ] The nested container and its images are only in the storage volume of the workspace.

**Common mistakes.** The user map in a container shows numbers of the outer namespace of the reader. The proof for the host is the line `Uid:` that the host shows. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/testing src/controller/nested-engine`, use it, and do not make a second one.

### M2-S10-T12 Add the exit demonstration of the milestone

- Size: medium
- Depends on: M2-S10-T10, M2-S10-T11
- Implements: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M2 workspace", the exit demonstration only
- Files: create `scripts/demo/m2.ts`; create `scripts/dev/demo-m2-s10.ts`

**Goal.** Two scripts show the nested engine and the complete milestone on rootless Podman.

**Steps**
1. `scripts/dev/demo-m2-s10.ts`: step 1 prints the answer of the host examination for a nested engine. Step 2 starts a workspace with a nested engine and prints the audit of its three containers. Step 3 prints `docker info --format '{{.ServerVersion}}'` from a terminal of the agent. Step 4 prints that `bpf` and `keyctl` are refused by the profile.
2. `scripts/demo/m2.ts` step 1: make a project from a local git repository with two branches, start a workspace with a nested engine and `src/testing/test-agent.sh`, and print each change of the stored state up to `running`.
3. Step 2 prints the audit result and the supervisor report. Step 3 runs four commands in a terminal through the link: `id`, `touch /usr/x`, and `curl` to `https://registry.npmjs.org/` and to `http://169.254.169.254/`. The step passes only if they give `uid=59000`, a failure, a success and a failure.
4. The permitted address comes from `MINDHEAD_DEMO_URL` if it has a value. It is the address of the package registry that the image build also needs.
5. Step 4 runs a nested container with `src/testing/nested-rootfs.sh`, prints its user identifier `0` and the user identifier of its process on the host. It fails if the second value is 0.
6. Step 5 starts a second workspace in a controller child, ends that child with `SIGKILL` in the step `checkout`, starts a new controller, and prints `running` and the number of failed starts, `0`.
7. Step 6 stops and restarts the first workspace and prints a file that was there before. Then it removes all objects with the labels of this controller with engine commands, and prints the empty list of `podman ps -a --filter label=mindhead.managed=1`.
8. Each script prints `STEP <n> OK: <text>` for each step and `M2-S10 DEMO PASSED` or `M2 DEMO PASSED` as its last line. It exits with 1 at the first step that fails, after the removal of its objects.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s10.ts
bun scripts/demo/m2.ts
bun run trace M2-S10
bun run check
```

Expected: the last lines `M2-S10 DEMO PASSED` and `M2 DEMO PASSED`; the trace prints `0 requirements without a test`; `bun run check` exits with 0.

**Done when**
- [ ] `scripts/demo/m2.ts` runs without a dialog and with only a temporary `MINDHEAD_HOME`.
- [ ] Step 6 removes only objects of this controller. A managed container of a different controller makes the step fail with its name, and is not removed.

**Out of scope.** The removal of a workspace as an operation of the product (M3-S12).

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HST-24 | `mindhead host` shows the condition and its repair. | M3-S15 |
| HST-24 | The window shows the condition and its repair. | M4-S12 |
| HST-26 | After a deep examination that succeeds, the value is possible. | M6-S4 |
| NST-16 | A nested container runs on an engine without a user namespace. | M3-S14 |
| NST-25 | An engine container with `systempaths=unconfined` runs on Docker. | M3-S14 |
| NST-27 | An engine container runs on a host whose engine applies AppArmor. | M3-S14 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S10
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s10.ts
bun scripts/demo/m2.ts
```

Expected: each script prints `STEP <n> OK` for each step. The last lines are `M2-S10 DEMO PASSED` and `M2 DEMO PASSED`. `podman ps -a --filter label=mindhead.managed=1` then lists no container of the scripts.
