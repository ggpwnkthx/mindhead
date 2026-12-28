# M3-S14 Second engine: rootful Docker

Milestone: M3 agent
Sprint: M3-S14
Depends on: M3-S13
Requirements: none
Specifications: none
Tasks: 11
New dependencies: none

## Goal

Each end-to-end test passes on rootful Docker 27.1 or newer, with the same limits for an agent as on rootless Podman.
Each difference between the two engines has a test that names its requirement.
The exit demonstration of M3 passes on the three test targets.

## Prerequisites

A person installed Docker 27.1 or newer, and the build user can run `docker` without `sudo`.
Membership in the group `docker` is equal to root privileges on this machine. Use a machine for tests.

```sh
bun run check
docker version --format '{{.Server.Version}}'
docker info --format '{{json .SecurityOptions}}'
bun run test:e2e
```

Expected: exit code 0; a version of 27.1 or newer; a list with `name=seccomp` and without `name=rootless` and `name=userns`; `0 fail` on `podman@local`.

## Deliveries

- D1: `MINDHEAD_E2E_HOSTS=docker@local bun run test:e2e` passes (M3-S14-T02 to M3-S14-T10).
- D2: The audit, the gate and the nested engine hold their limits on rootful Docker; each difference to Podman has a test that names its requirement (M3-S14-T03, M3-S14-T04, M3-S14-T05, M3-S14-T07).
- D3: The host examination reports Docker with its version and mode, and refuses a version below 27.1 (M3-S14-T01).
- D4: `sh scripts/demo/m3.sh` passes with each of the three test targets (M3-S14-T11).

## Tasks

### M3-S14-T01 Examine a Docker host

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/specs/hosts/hosts.md section 4.3 with table 1 and section 4.4; docs/specs/hosts/engine-results.md section 4 "Four places where an answer can stop" and "The three results"; docs/specs/product/definition.md table 5, row Engine
- Files: change `src/controller/hosts/` (the host examination); create `src/controller/hosts/docker-facts.ts`; create `src/controller/hosts/docker-facts.test.ts`; create `tests/e2e/docker-host.test.ts`

**Goal.** The host examination gives the correct facts for rootful Docker, and no workspace starts on a Docker version below 27.1.

**Steps**
1. In `docker-facts.ts`, export `parseDockerInfo(text: string): Outcome<DockerFacts, "bad_answer">` for the output of `docker info --format '{{json .}}'`, with a `zod` schema.
2. Read the version from `ServerVersion`, the volume location from `DockerRootDir` plus `/volumes`, the processors from `NCPU`, the memory from `MemTotal`, and the processor type from `Architecture`.
3. Read the mode from `SecurityOptions`: `name=rootless` means rootless, else the engine has root privileges. `name=userns` means that the user namespace is on. `name=seccomp`, `name=apparmor` and `name=selinux` give the three security functions. An absent list gives `not known` for each of them.
4. If `ServerErrors` has an entry or `ServerVersion` is empty, the engine service did not answer. The result is `unknown("no_answer", ...)`, also with exit code 0. The `docker` program can print facts about itself in this case.
5. Compare the version with the constant `MINIMUM_DOCKER_VERSION = "27.1" // PRD-26`, as numbers for each part. A lower version refuses each workspace start on the host and shows the two versions.
6. Keep the sequence of HST-11 and the stored selection of HST-12: `host add --engine docker` on a machine with the two engines uses only `docker` after the first read.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-16: the facts of a rootful Docker are read` | `src/controller/hosts/docker-facts.test.ts` | A recorded answer of Docker 27.1 gives the version, root privileges, no user namespace, seccomp and AppArmor. |
| `HST-17: an absent security list gives not known` | same | An answer without `SecurityOptions` gives `not known` for the three functions, and not `off`. |
| `ENG-5: an answer without the engine service is unknown` | same | `ServerErrors` with one entry and exit code 0 gives `unknown`. |
| `PRD-26: Docker 27.0 gets no workspace` | same | The versions `27.0.3` and `26.1` are refused with the two versions in the message. `27.1.0`, `27.10` and `28.0` are permitted. |
| `HST-10 HST-16: a host added with --engine docker reports Docker` | `tests/e2e/docker-host.test.ts` | On `docker@local`, `mindhead status --json` shows `docker`, its version and `online`. A `podman` wrapper in `PATH` got no command after the first read. |

**Acceptance**

```sh
bun test src/controller/hosts/docker-facts.test.ts
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e/docker-host.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The recorded answers are in `src/testing/fixtures/` and have no host name and no identifier of a real machine.
- [ ] `tests/e2e/docker-host.test.ts` selects its target with `forEachTarget` and has an assertion for a Podman target also: it reports `podman`.

**Common mistakes.** Do not compare versions as texts: `27.10` is newer than `27.9`.

### M3-S14-T02 Build and find the images with Docker

- Size: medium
- Depends on: M3-S14-T01
- Implements: none
- Read: docs/specs/hosts/images.md sections 4.4 and 4.5; docs/build/conventions.md section 6.4
- Files: change the files of `src/controller/images/` that a failed test names; create `src/controller/images/docker-build.test.ts`

**Goal.** The end-to-end tests of the images pass on Docker, with the same names and labels as on Podman.

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. Send the build context as a tar stream to the standard input of `docker build --file <name in the context> --tag <name> -`. Set `DOCKER_BUILDKIT=1` in the environment of the command.
3. Read the progress from standard error. BuildKit writes its progress there also for a success, thus only the exit code tells the result.
4. Read an image with `docker image inspect`. `No such image` in the error text is the value absent. Podman uses a different text for the same fact: keep one table with the texts of each engine in the module of M1-S1.
5. Read labels from `Config.Labels`. An image without labels has `null` there. This is an empty list and not a fault.
6. Use `docker create --pull=never` for each container, so that the engine never contacts a registry by itself.
7. An image that only one of the engines has does not count as present for the other one. The name is the same, the store of the engine is not.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-20 IMG-21: Docker reuses an image with the calculated name` | `src/controller/images/docker-build.test.ts` | The engine stand-in answers `image inspect` as Docker does. With a present image, no `build` is sent. With `No such image`, one `build` is sent. |
| `ENG-10 ENG-11: another error of Docker is not absent` | same | `Cannot connect to the Docker daemon` gives `unknown`, and no `build` is sent. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(IMG|TST-3|TST-47|TST-51|TST-59|TST-60)"
bun test src/controller/images
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] `docker images --filter label=mindhead.managed=1` lists the base image, the workspace image, the gate image and the engine image.
- [ ] No code compares an error text of an engine outside the one table.

**Out of scope.** The subordinate identifiers of the engine image (T07).

### M3-S14-T03 Create the workspace containers on Docker

- Size: medium
- Depends on: M3-S14-T02
- Implements: none
- Read: docs/specs/isolation/containers.md section 4 "Process privileges" and "Files and limits"; docs/specs/interfaces/data-model.md section 5, DAT-20 to DAT-29
- Files: change the files of `src/controller/containers/` that a failed test names; create `src/controller/containers/docker-options.test.ts`; create `tests/e2e/docker-containers.test.ts`

**Goal.** The containers and volumes of a workspace on Docker have the settings of ISO-1 to ISO-20.

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. Send the seccomp profile through standard input: `--security-opt seccomp=/dev/stdin`. The `docker` program reads the file on the client side and sends its contents.
3. Use `--security-opt no-new-privileges`, `--cap-drop ALL`, `--read-only`, `--user 59000:59000` and `--pids-limit`. Rootful Docker has no user namespace: user 59000 in the container is user 59000 on the host.
4. A new named volume of Docker gets the owner and the mode of its mount directory in the image. Make sure that `/workspace` and `/home/agent` exist in the workspace image with the owner `59000:59000`. Do not start a container as root to change the owner.
5. Write each `tmpfs` mount with its size and `nosuid,nodev,exec`. Docker sets `noexec` by default on a `tmpfs` mount, thus `exec` must be explicit (ISO-16).
6. Read labels from `Config.Labels` of `docker inspect`. Do not divide the text of `docker ps` at commas: a label value can contain a comma.
7. Create the container with the restart rule that M2-S1 selected, and make sure that the stop command of Mindhead ends it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-16 ISO-17: the tmpfs mounts of Docker permit execution` | `src/controller/containers/docker-options.test.ts` | The recorded options have `exec,nosuid,nodev` for `/tmp`, `/var/tmp` and `/run`. |
| `ISO-1 ISO-12 ISO-13: the agent can write to its volumes on each engine` | `tests/e2e/docker-containers.test.ts` | On each target, `id -u` prints `59000`, and a file in `/workspace` and in `/home/agent` can be made. `touch /usr/x` fails. |
| `DAT-20: a label with a comma and a quote comes back unchanged` | same | On each target, the label data of a workspace whose name has a comma are the same after the read. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(ISO-([1-9]|1[0-9]|20)|DAT-2[0-9])\b"
bun test src/controller/containers
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] The differences of the two engines are in one options file, selected by the stored engine of the host.
- [ ] No container of the tests runs as user 0.

**Common mistakes.** Do not make a volume writable with the mode `0777`. The owner must be correct.

### M3-S14-T04 Pass the audit on Docker

- Size: medium
- Depends on: M3-S14-T03
- Implements: none
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence" and section 5 "Checks of the engine report"
- Files: change the files of `src/controller/containers/` that a failed test names; create `src/controller/containers/docker-report.ts`; create `src/controller/containers/docker-report.test.ts`

**Goal.** The audit reads the report of Docker into the same facts as the report of Podman, and refuses each setting that differs from the request.

**Steps**
1. In `docker-report.ts`, export `parseDockerReport(text: string): Outcome<ContainerReport, "bad_answer">` with a `zod` schema for `docker inspect`. `ContainerReport` is the type that the audit of M2-S2 already uses.
2. `BoundingCaps` is absent on Docker. Use `CapDrop` with `ALL` and an empty `CapAdd`. An absent or `null` `CapDrop` fails the audit.
3. `SecurityOpt` has `seccomp=<the full JSON text>`. Compare the parsed profile with the Mindhead profile for the role, not the text. An absent entry means the default profile of Docker, which fails the audit.
4. `no-new-privileges` can have the forms `no-new-privileges`, `no-new-privileges:true` and `no-new-privileges=true`. Each other form fails.
5. A field that is absent and that a check needs gives a failed check with the text `not known`. It never gives a passed check.
6. Run the kernel checks through the link without a change. They are the same on the two engines.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-25 ISO-26 ISO-28: a correct Docker report passes` | `src/controller/containers/docker-report.test.ts` | A recorded report of a workspace gives a success in each check. |
| `ISO-25 ISO-27 ISO-28 ISO-29 ISO-30 ISO-33 ISO-34: each changed setting fails the audit` | same | For each of these changes, one check fails: an added capability, no `CapDrop`, `Privileged`, a writable root, a device, a bind mount, the default seccomp profile, no `no-new-privileges`. |
| `ISO-29: an absent field fails closed` | same | The report without `HostConfig.SecurityOpt` fails with `not known`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(ISO-(2[1-9]|3[0-9]|4[0-4])|TST-12)\b"
bun test src/controller/containers
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] The checks of the audit are the same code for the two engines. Only the parse of the report differs.
- [ ] A test shows a container that somebody started with `docker run --privileged` and the labels of the workspace. The audit refuses it.

**Common mistakes.** Do not permit a value because Docker does not show it. Read `docker inspect` and find the field that shows it.

### M3-S14-T05 Hold the network limits on Docker

- Size: medium
- Depends on: M3-S14-T04
- Implements: none
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes" and section 5 "Workspace network" and "Network reuse and gate replacement"
- Files: change the files of `src/controller/network-access/` that a failed test names; create `src/controller/network-access/docker-network.test.ts`; create `tests/e2e/docker-network.test.ts`

**Goal.** A workspace on Docker has no route and no name resolution around the gate.

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. Create the internal network with `docker network create --driver bridge --internal --subnet <subnet> --opt com.docker.network.bridge.gateway_mode_ipv4=isolated` and the labels (EGR-5). With this mode, the bridge has no address of the host.
3. Do not send `--disable-dns` to Docker. It is an option of Podman only (EGR-4).
4. When the controller reads a network again, compare the driver, `Internal`, the subnet and the option of the gateway mode from `docker network inspect`. A network with the correct name and a different option is not reused.
5. Connect the gate to `mindhead-out` before its start (EGR-7), with the fixed address at offset 2 on the workspace network. Create a second connection with `docker network connect --ip`.
6. `docker network rm` fails while a container is connected. Read the containers of the network first, and delete the network only after they are absent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-4 EGR-5: Docker gets the isolated gateway mode and no --disable-dns` | `src/controller/network-access/docker-network.test.ts` | The recorded command has the option of step 2. The command for Podman has `--disable-dns` and not that option. |
| `EGR-5: a network without the isolated mode is not reused` | same | An inspection without the option gives a new network, or a failure with the cause. |
| `EGR-5: the workspace does not reach the host or a name server` | `tests/e2e/docker-network.test.ts` | On each target, in `public` mode without the proxy variables: a connection to the first address of the subnet fails, a query for a public name fails, and a connection to a listening port of the host fails. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(EGR-[0-9]+|TST-14)\b"
bun test src/controller/network-access
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] The test of the last row runs on `podman@local` also and passes there.
- [ ] No firewall rule of the host is changed by Mindhead.

**Common mistakes.** Containers on a Docker network can always ask the address `127.0.0.11`. It must give no answer for a public name on the internal network. Test the answer, not the absence of the address.

### M3-S14-T06 Run the link and the lifecycle on Docker

- Size: medium
- Depends on: M3-S14-T05
- Implements: none
- Read: docs/specs/hosts/engine-results.md section 4 "Four places where an answer can stop" and "Why not known is not absent"; docs/specs/workspaces/lifecycle.md section 4.8
- Files: change the files of `src/controller/transport/`, `src/controller/lifecycle/` and `src/controller/engine-results/` that a failed test names; create `src/controller/engine-results/docker-answers.test.ts`

**Goal.** A workspace on Docker starts, stops, restarts and is found again, and a Docker service that stops is never "no containers".

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. Add the texts of Docker to the table of absent answers in the module of M1-S1: `No such container`, `No such object`, `no such volume` and `network <name> not found`. The match needs exit code 1 and the name of the requested object in the text.
3. `Cannot connect to the Docker daemon`, `error during connect` and an exit code of a signal give `unknown`.
4. Read the container list as one JSON object for each line (`docker ps -a --no-trunc --format '{{json .}}'`). A line that cannot be parsed makes the full list `unknown`. An empty output with exit code 0 is an empty list only if `docker version` of the server also answers.
5. Start the link with `docker exec -i <container> mindhead connect`. Exit code 126, 127 or 137 of `docker exec` closes the link. It does not mean that the container stopped.
6. Read the end of a container from `State.Status`, `State.ExitCode`, `State.OOMKilled` and `State.FinishedAt`. Docker uses the status `exited` and `created`, Podman has more words. Convert the two to the same type.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-9 ENG-10: the absent texts of Docker` | `src/controller/engine-results/docker-answers.test.ts` | Each text of step 2 with the correct name gives `found: false`. With the name of a different object it gives `failure`. |
| `ENG-5 ENG-12: a Docker service that stopped gives an unknown list` | same | The texts of step 3 give `unknown`, and no workspace state changes. |
| `LFC-31: the exit code and the memory fault come from Docker` | same | A recorded state with code 137 and `OOMKilled: true` gives the two values in the record. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(ENG|TRN|LNK|LFC|CMP|STO|HST|GIT-(17|18|21|22))-?[0-9]*\b"
bun test src/controller/engine-results src/controller/lifecycle
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] A test stops the answers of `docker` in the middle of a workspace start, and the store has no `stopped` and no `error` from it.
- [ ] The module of the engine results has one table for each engine and one function for the two.

### M3-S14-T07 Run the nested engine on rootful Docker

- Size: medium
- Depends on: M3-S14-T06
- Implements: none
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities" and "Devices and access controls"
- Files: change the files of `src/controller/nested-engine/` and `images/` that a failed test names; create `src/controller/nested-engine/docker-engine.test.ts`; create `tests/e2e/docker-nested.test.ts`

**Goal.** The nested engine operates on rootful Docker, and root of a nested container is an unprivileged user on the host.

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. The host fact "user namespace" is off for rootful Docker. Build the engine image with 65536 subordinate identifiers from `2000000000` for users and groups (NST-16). This value is a build input. Thus the image has a different name than the one for rootless Podman.
3. Create the engine container with `--security-opt systempaths=unconfined` (NST-25), and with `--security-opt apparmor=unconfined` if the host uses AppArmor (NST-27). Send no `unmask` option to Docker (NST-26 is for Podman).
4. Add only `SETUID` and `SETGID` to the bounding set, and only the devices `/dev/net/tun` and `/dev/fuse` (NST-20 to NST-24). Do not set `no-new-privileges` for this container (NST-21).
5. Put the engine container into the network namespace of the main container with `--network container:<main container>`.
6. In the audit of the engine container, `docker inspect` shows `systempaths=unconfined` as empty lists `MaskedPaths` and `ReadonlyPaths`. Permit this only for the role `engine`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-25 NST-26 NST-27: the options of each engine` | `src/controller/nested-engine/docker-engine.test.ts` | The recorded options for Docker have `systempaths=unconfined` and no `unmask`. Those for Podman have `unmask=ALL` and no `systempaths`. |
| `NST-16: a host without a user namespace gets the high identifiers` | same | The build input for Docker has `2000000000` and 65536. The two image names are different. |
| `NST-13 NST-16: nested root is not root on the host` | `tests/e2e/docker-nested.test.ts` | On each target, a nested container runs `sleep`. The user identifier of its process, read on the host from `/proc/<pid>/status`, is not 0. On Docker, a nested user 1 is `2000000000` or above on the host. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(NST-[0-9]+|TST-13|HST-2[3-6])\b"
bun test src/controller/nested-engine
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] The engine container on Docker is not privileged and has no volume of the host.
- [ ] A main container or a gate with empty `MaskedPaths` fails the audit.

**Common mistakes.** Do not correct a nested engine that does not start with `--privileged` or with an added capability. Read the host condition in table 2 of Hosts first.

### M3-S14-T08 Run agents and their tools on Docker

- Size: medium
- Depends on: M3-S14-T07
- Implements: none
- Read: docs/build/conventions.md sections 6.4 and 7
- Files: change the files of `src/` that a failed test names, at most 6

**Goal.** The end-to-end tests of the agent start, status, delivery, harness versions and logins pass on Docker.

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. For each failed test, find the cause in this sequence: an option of the engine that Podman has and Docker does not; an answer in a different format; the owner of a file in a volume; the time that Docker needs for a step; a stand-in server that the container cannot reach.
3. A stand-in server of a test (package registry, account server) runs on the local machine. On Docker, the gate reaches it only through an address of the machine. Use the same function of the end-to-end target for the two engines, and change that function, not the tests.
4. The copy of a login into a workspace goes through the link or through standard input of `docker exec -i`. Do not use `docker cp`: it writes files as root.
5. Correct the product code or the target helper. Do not add a condition for the engine to a test, and do not raise a time limit.
6. If more than 6 files need a change, write a question with the list of the causes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The end-to-end tests of M3-S3 to M3-S8 are the tests of this task. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(AST|DLV|HRN|LGN|PRJ-(3[1-9]|40|6[0-6])|TST-(11|48|63|64))"
MINDHEAD_E2E_HOSTS=podman@local bun test tests/e2e -t "(AST|DLV|HRN|LGN|PRJ-(3[1-9]|40|6[0-6])|TST-(11|48|63|64))"
bun run check
```

Expected: `0 fail` and the same number of `pass` in the two test runs; exit code 0.

**Done when**
- [ ] No test of `tests/e2e/` has a branch on the text `docker`, except in the files `docker-*.test.ts`.
- [ ] `git diff` shows no changed time limit.

### M3-S14-T09 Save, publish and remove on Docker

- Size: medium
- Depends on: M3-S14-T08
- Implements: none
- Read: docs/specs/workspaces/snapshot.md section 4.6; docs/specs/workspaces/lifecycle.md section 5, table 3
- Files: change the files of `src/` that a failed test names, at most 6; create `tests/e2e/docker-removal.test.ts`

**Goal.** The end-to-end tests of the git flow, the checkpoints, the snapshot and the removal pass on Docker, and no object stays.

**Steps**
1. Run the first acceptance command one time and write the names of the failed tests into your notes.
2. `docker volume rm` fails with `volume is in use` while a container has the volume, also a container that does not run. The sequence of the removal is: all containers, then the volumes, then the network.
3. Do not use `docker rm -v`: only `deleteWorkspaceObjects` deletes volumes, by their names.
4. For a snapshot run, `docker start` applies the restart rule of the container. Make sure that the stop after the run ends it, and that a restart of the Docker service does not start it again.
5. Correct the product code, not the tests. If more than 6 files need a change, write a question with the list of the causes.
6. In the new test, write objects of a second controller with different labels first, and make sure that the removal and the project removal leave them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-17 HST-59: a removal leaves only the objects of a different controller` | `tests/e2e/docker-removal.test.ts` | On each target, make a volume and a container with the labels of a second controller. Remove a workspace and its project. The lists have only the objects of the second controller. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(GIT|SNP|PRJ|LFC|TST-(15|16|17))"
bun test src/controller/snapshot src/controller/lifecycle/removal src/controller/projects
bun run check
```

Expected: `0 fail` and at least one `pass` in each test run; exit code 0.

**Done when**
- [ ] After the run, `docker ps -a`, `docker volume ls` and `docker network ls` with the filter `label=mindhead.managed=1` list no object of the tests, other than the images.
- [ ] No product code uses `docker system prune` or `docker volume prune`.

### M3-S14-T10 Pass the full suite on the three targets

- Size: small
- Depends on: M3-S14-T09
- Implements: none
- Read: docs/build/conventions.md sections 6.4 and 9
- Files: change `.github/workflows/e2e.yml`; change `scripts/workflows.test.ts`; change the files that a failed test names, at most 4

**Goal.** One command runs each end-to-end test on rootless Podman, on the SSH target and on rootful Docker, and the build service runs the same command.

**Steps**
1. Run the first acceptance command. Correct each fault that occurs only with more than one target, for example a fixed port, or a name that two targets use at the same time.
2. Each test must pass alone and in each sequence (TST-39). Run the suite one time with a different sequence of the targets in the variable.
3. In `.github/workflows/e2e.yml`, make sure that the runner has Docker 27.1 or newer. Print the version with `docker version` before the suite. If it is older, the job fails.
4. Set `MINDHEAD_E2E_HOSTS` in the workflow to the three entries: `podman@local`, the output of `sh scripts/e2e/sshd-start.sh`, and `docker@local`.
5. Add the assertion for the three targets to the workflow test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-52 TST-10: the end-to-end workflow has the three test targets` | `scripts/workflows.test.ts` | The workflow file sets `MINDHEAD_E2E_HOSTS` with `podman@local`, `docker@local` and the entry of the start script, and runs `bun run test:e2e`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS="podman@local,$(sh scripts/e2e/sshd-start.sh),docker@local" bun run test:e2e; echo "exit $?"
sh scripts/e2e/sshd-stop.sh
bun test scripts/workflows.test.ts
bun run check
```

Expected: `0 fail` and `exit 0`; `0 fail`; exit code 0.

**Done when**
- [ ] The number of passed tests on `docker@local` is the same as on `podman@local`.
- [ ] No test was deleted, skipped or changed in its assertion in this sprint: `git diff` of `tests/e2e/` for the commits of this sprint shows only new files and target helpers.

### M3-S14-T11 Complete the exit demonstration of M3

- Size: medium
- Depends on: M3-S14-T10
- Implements: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s14.ts`; change `scripts/demo/m3.sh`

**Goal.** `sh scripts/demo/m3.sh` passes with each of the three test targets, and one script shows the limits of a workspace on Docker.

**Steps**
1. In `scripts/demo/m3.sh`, accept `docker@local`. Use the engine program of the target for each read of the script. The local host of Mindhead gets its engine with `mindhead host set <host> --engine docker` before its first workspace.
2. Remove the text `target not supported before M3-S14`. A target of a different form prints `bad test target` and exits with 2.
3. Print the target and the engine version in the text of step 1. Print the manual step 7 only one time, after the automatic steps.
4. Create `scripts/dev/demo-m3-s14.ts` for `docker@local`. Step 1 prints the host examination with `docker`, its version and its mode. Step 2 starts a workspace and prints its audit. Step 3 lets the agent run `id`, `touch /usr/x` and a connection to `169.254.169.254`, and prints that the last two fail. Step 4 runs a nested container and prints the user identifier of its process on the host. Step 5 shows with the engine stand-in that Docker 27.0 is refused with the two versions. Step 6 removes the workspace and prints the empty lists.
5. The two scripts remove their engine objects also after a failure, with the label of their controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s14.ts
sh scripts/demo/m3.sh podman@local; echo "exit $?"
sh scripts/demo/m3.sh docker@local; echo "exit $?"
sh scripts/demo/m3.sh "$(sh scripts/e2e/sshd-start.sh)"; echo "exit $?"; sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: the last line `M3-S14 DEMO PASSED`; three times `M3 DEMO PASSED` and `exit 0`; exit code 0.

**Done when**
- [ ] The three runs of `m3.sh` print the same step lines, with only the target and the version different.
- [ ] No container, volume or network with the label of the demonstration stays on an engine.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
MINDHEAD_E2E_HOSTS="podman@local,$(sh scripts/e2e/sshd-start.sh),docker@local" bun run test:e2e
sh scripts/e2e/sshd-stop.sh
bun run trace M3-S14
```

Expected: each command exits with 0; the end-to-end suite has `0 fail` for the three targets; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s14.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 1 shows `docker` with a version of 27.1 or newer and root privileges. Step 4 shows a user identifier that is not 0. Step 5 shows `27.0` and `27.1`. The last line is `M3-S14 DEMO PASSED`. Then a person runs the exit demonstration of M3 in `docs/build/roadmap.md`, with its manual step 7.
