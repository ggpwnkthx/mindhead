# M1-S4 Image upkeep and host removal

Milestone: M1 hosts
Sprint: M1-S4
Depends on: M1-S3
Requirements: HST 49-50, 58-60; IMG 8-14, 27, 32-38, 46-52
Specifications: docs/specs/hosts/hosts.md, docs/specs/hosts/images.md
Tasks: 11
New dependencies: none

## Goal

A project can use its own image with a fixed digest, and the workspace image that comes from it contains the Mindhead programs.
The controller knows which image a start must use, which images are old, and which ones it can delete.
A host can be removed, and the person learns what stays there.

## Prerequisites

```sh
bun run check
bun run test:e2e
bun scripts/dev/demo-m1-s3.ts
```

Expected: exit code 0 for each command; the last line of the third one is `M1-S3 DEMO PASSED`.

## Deliveries

- D1: A project can name a custom image, and the controller checks it before use, IMG-8 to IMG-14, IMG-46 and IMG-47 (M1-S4-T04, M1-S4-T05, M1-S4-T06).
- D2: The controller finds that an image is older than its definition and builds the newer one without a change to containers that run (M1-S4-T07, M1-S4-T08).
- D3: The removal of images deletes only Mindhead images that no workspace uses, IMG-34 to IMG-38 (M1-S4-T01, M1-S4-T02, M1-S4-T03).
- D4: The removal of a host obeys HST-49, HST-50 and HST-58 to HST-60 (M1-S4-T09, M1-S4-T10, M1-S4-T11).

## Tasks

### M1-S4-T01 List the Mindhead images of a host

- Size: small
- Depends on: none
- Implements: IMG-37
- Read: docs/specs/interfaces/data-model.md table 11 rows `mindhead.image`, `mindhead.harness` and `mindhead.version`
- Files: create `src/controller/images/image-list.ts`; create `src/controller/images/image-list.test.ts`; create `tests/e2e/image-upkeep.test.ts`

**Goal.** The controller gets the complete list of the images that Mindhead made, with the containers that use them, and never an image of a different program.

**Steps**
1. Export `type MindheadImage = { id: string; names: string[]; type: ImageType; harness?: string; version?: string; usedBy: string[] }`. `ImageType` is in `src/controller/images/build.ts`. `usedBy` has the names of the containers.
2. Export `listMindheadImages(engine: EngineAccess): Promise<HostOutcome<MindheadImage[], EngineRefusal>>`.
3. First command: `images --no-trunc --quiet --filter label=mindhead.image` with `readEngine` of `src/controller/engine-results/engine.ts`. Remove identifiers that occur two times. No line gives `success([])`.
4. Then read each image with `inspectObject(engine, { kind: "image", name: id })` of `src/controller/engine-results/objects.ts`. Leave an image out only if its own answer is absent. A `failure` or `unknown` gives `hostUnknown` for the list.
5. Leave out each image whose label `mindhead.image` is not one of the five types, or that has a name for which `isMindheadImageName` of `image-name.ts` is `false`. An image without a name stays in the list.
6. Then read all containers, not only those of Mindhead: `ps --all --no-trunc --format "{{.ImageID}} {{.Names}}"` for Podman. For Docker, use `ps --all --no-trunc --quiet` and `container inspect --format "{{.Image}} {{.Name}}"`. Compare identifiers without the start `sha256:`.
7. If the containers are not known, the list is not known.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-37: an image of a different program is not in the list` | `src/controller/images/image-list.test.ts` | The engine has an image without the label, one with the label `mindhead.image=other` and one with the correct label but the name `localhost/shop:1`. The list has none of the three. |
| `IMG-37: a list that is not complete is not known` | same | The read of the second image hangs, and then `ps` hangs. Each result is `unknown`. |
| `IMG-37: a container of each program counts as a use` | same | A container without a Mindhead label uses a Mindhead image. `usedBy` has its name. |
| `IMG-37: the real engine gives the images and their use` | `tests/e2e/image-upkeep.test.ts` | Build two small images with `imageName` names and a different label value, and make a container from one of them. The list has the two images, and one has the container in `usedBy`. |

**Acceptance**

```sh
bun test src/controller/images/image-list.test.ts
bun test tests/e2e/image-upkeep.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function sends no command that changes the host.
- [ ] The test removes its images and its container.

### M1-S4-T02 Remove old images

- Size: medium
- Depends on: M1-S4-T01
- Implements: IMG-34, IMG-35, IMG-36
- Read: docs/specs/hosts/images.md sections 4.7 and 4.8; docs/specs/agents/harnesses.md requirement HRN-28
- Files: create `src/controller/images/prune.ts`; create `src/controller/images/prune.test.ts`; change `src/controller/engine-results/classify.ts`; change `src/controller/engine-results/classify.test.ts`; change `tests/e2e/image-upkeep.test.ts`

**Goal.** The controller removes the unused old images of a host in the correct sequence, and keeps the current ones and those that it can still need.

**Steps**
1. Export `type KeepRules = { currentNames: ReadonlySet<string>; lastGood: ReadonlyMap<string, string>; keptVersions: ReadonlyMap<string, readonly string[]> }`. `lastGood` gives an image name for each harness. `keptVersions` gives the versions of HRN-28 for each harness; M3-S6 fills it. Until then it is empty.
2. Export the pure function `selectOldImages(images: readonly MindheadImage[], keep: KeepRules): MindheadImage[]`. It leaves out each image with an entry in `usedBy`, with a name in `currentNames` or in the values of `lastGood`, and with a harness and a version in `keptVersions`.
3. Sort the result by type: `workspace`, `helper`, `engine`, `harness`, `base`. A workspace image thus goes before the image below it.
4. Export `type PruneResult = { removed: { name: string; type: ImageType }[]; failed: { name: string; type: ImageType; cause: string }[] }` and `pruneImages(engine: EngineAccess, keep: KeepRules): Promise<HostOutcome<PruneResult, EngineRefusal>>`.
5. Remove each image with `removeObject(engine, { kind: "image", name })` of `src/controller/engine-results/end-object.ts`, one after the other. Use the name, or the identifier if the image has no name. Continue after a failure and add it to `failed` with its cause and the text of the engine.
6. If the list is not known, remove nothing and return the result of the list.
7. In `classify.ts`, add `dependent child` and `image is in use by` to the texts that give `object_in_use`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-34: only unused old images go away` | `src/controller/images/prune.test.ts` | Of six images (current, used by a stopped container, last good, a kept version, two old ones), the function selects the two old ones, the workspace image before its base image. |
| `IMG-36: the last good image stays` | same | A newer image of a harness exists, but `lastGood` names the older one. The older one is not in the selection. |
| `IMG-35: no command has a force option` | same | After `pruneImages`, no call of the fake engine has `-f` or `--force`. |
| `IMG-34: a list that is not known removes nothing` | same | `images` hangs. The result is `unknown`, and there is no `rmi` in `calls()`. |
| `IMG-34: the real engine keeps a used image` | `tests/e2e/image-upkeep.test.ts` | Of three test images, one is current and one has a stopped container. Only the third one is absent after `pruneImages` with `currentNames` of all other images of the host. |
| `ENG-1: an image with a dependent image is in use` | `src/controller/engine-results/classify.test.ts` | The Docker text `image has dependent child images` gives `refused` with `object_in_use`. |

**Acceptance**

```sh
bun test src/controller/images/prune.test.ts src/controller/engine-results/classify.test.ts
bun test tests/e2e/image-upkeep.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `selectOldImages` is pure.
- [ ] The end-to-end test does not remove the images of the product that other tests use.

### M1-S4-T03 Show what prune did

- Size: small
- Depends on: M1-S4-T02
- Implements: IMG-38
- Read: docs/specs/hosts/images.md section 4.8
- Files: create `src/shared/prune-view.ts`; create `src/shared/prune-view.test.ts`; change `src/controller/images/prune.ts`

**Goal.** The person gets one line for each removed image and one line with the cause for each image that stays because of a failure.

**Steps**
1. Move the type `PruneResult` to `src/shared/prune-view.ts`, and import it in `prune.ts`.
2. Export `pruneLines(hostName: string, result: PruneResult): string[]`. The first line is `<hostName>: <n> images removed, <m> not removed`.
3. Then add one line `removed <type> <name>` for each removed image, and one line `not removed <type> <name>: <cause>` for each failure.
4. A cause that is not known has the words `not known: ` in front of its text. Use `showKnown` of `src/shared/known.ts` for these words.
5. Export `pruneUnknownLine(hostName: string, cause: string): string` for a host whose list is not known: `<hostName>: images not known: <cause>. Nothing was removed.`
6. Text of the engine has no control characters in a line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-38: each removed image and each failure is shown` | `src/shared/prune-view.test.ts` | A result with two removed images and one failure gives four lines, with the cause of the failure in the last one. |
| `IMG-38: a host without an answer shows no number` | same | `pruneUnknownLine` has no `0 images` and has the cause. |

**Acceptance**

```sh
bun test src/shared/prune-view.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/prune-view.ts` imports only from `src/shared/`.
- [ ] A result with no old image gives the line `<hostName>: 0 images removed, 0 not removed`.

**Out of scope.** The command `mindhead prune` (M6-S4).

### M1-S4-T04 Get and keep the digest of a custom image

- Size: medium
- Depends on: none
- Implements: IMG-12, IMG-13, IMG-14, IMG-46, IMG-47
- Read: docs/specs/hosts/images.md section 4.3; docs/specs/interfaces/data-model.md table 2, and table 3 row "Project"
- Files: create `src/controller/images/custom-image.ts`; create `src/controller/images/custom-image.test.ts`; create `tests/e2e/custom-image.test.ts`

**Goal.** A custom image has one digest for all hosts, and only a request of a person changes it.

**Steps**
1. Export `type StoredCustomImage = { name: string; digest: string; at: number }`. A project record keeps it. The fields of the client interface are `image`, `imageDigest` and `imageAt`.
2. Export `requestCustomImage(engine: EngineAccess, name: string, clock: Clock, signal?: AbortSignal): Promise<HostOutcome<StoredCustomImage, EngineRefusal | "no_digest">>`. A caller uses it only when a person sets the image or requests its update. It sends `pull <name>` with `changeEngine` and `PULL_TIME_LIMIT_MS` of `src/controller/images/pull.ts`, also if the host has an image with this name.
3. If the pull is not `success`, return its result. Do not use an image that the host has under the name.
4. Then read the image with `inspectObject`. Take the digests of `RepoDigests` for the repository of the name. If there is one that is not equal to the field `Digest`, take that one: it is the digest of the list for all processor types. Else take the only one. No entry gives `hostFailure("no_digest", <name>)`.
5. Export `customImageReference(image: StoredCustomImage): string`: the name without its tag, then `@` and the digest. A colon after the last `/` starts the tag; a colon before it belongs to a port.
6. Export `getCustomImage(engine: EngineAccess, image: StoredCustomImage, call): Promise<HostOutcome<ObjectData, EngineRefusal>>`. It calls `pullImage` of `pull.ts` with this reference. It never uses the name with the tag.
7. The definition of a workspace image gets the reference as `FROM_IMAGE`. The digest is thus a part of the image name.
8. Export `customImageLine(image: StoredCustomImage): string` with the name, the digest and the time in UTC.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-12: the digest is a build input` | `src/controller/images/custom-image.test.ts` | `workspaceImageDefinition` with two references that differ only in the digest gives two image names. |
| `IMG-13: the digest and its time are shown` | same | `customImageLine` has the digest of the engine answer and the time of the `TestClock`. |
| `IMG-46: a host without the image gets the stored digest` | same | `getCustomImage` sends `pull <repository>@<digest>`, and no call has the tag. For `127.0.0.1:5000/tools:1`, the reference keeps the port. |
| `IMG-14 IMG-46: new contents come only on request` | `tests/e2e/custom-image.test.ts` | With `startContainerRegistry`: push, request, push new contents with the same tag, remove the image from the engine, `getCustomImage`. The file of the image has the old text. After a new request, it has the new text, and the time is newer. |
| `IMG-47: a digest that the registry does not have stops the work` | same | Remove the image from the engine and the digest from the registry. `getCustomImage` is not `success`, its cause has the text of the engine, and there is no image with the tag. |

**Acceptance**

```sh
bun test src/controller/images/custom-image.test.ts
bun test tests/e2e/custom-image.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `requestCustomImage` is the only function that uses a tag.
- [ ] A test adds `engineEnvironment()` of the registry to `route.env`, and changes no file of the person.

### M1-S4-T05 Check a custom image and add git

- Size: medium
- Depends on: M1-S4-T04
- Implements: IMG-9, IMG-10, IMG-11
- Read: docs/specs/hosts/images.md section 4.3
- Files: create `images/scripts/prepare-custom.sh`; change `images/workspace/Containerfile`; change `src/controller/images/image-files.ts`; change `src/controller/images/workspace-image.ts`; change `src/shared/build-failure.ts`; create `tests/e2e/custom-image-check.test.ts`

**Goal.** A workspace image can come from a custom image, and an image that cannot work stops the build with the name of what it needs.

**Steps**
1. Create `prepare-custom.sh` for `/bin/sh` with `set -eu`. If none of `/lib64/ld-linux-x86-64.so.2`, `/lib/ld-linux-aarch64.so.1` and `/usr/lib/ld-linux-aarch64.so.1` exists, print `mindhead-cause: programs_absent glibc` and exit with 1.
2. If `command -v git` fails: with `apt-get`, run `apt-get update --error-on=any` and `apt-get install --yes --no-install-recommends git`; else with `dnf`, run `dnf install --assumeyes git`. If there is neither, or if `git` is still absent, print `mindhead-cause: programs_absent git, apt-get or dnf` and exit with 1.
3. If the build has certificates: copy them to `/usr/local/share/ca-certificates` and run `update-ca-certificates`, or to `/etc/pki/ca-trust/source/anchors` and run `update-ca-trust`, by the program that is there. Do this before the installation of `git`.
4. In `workspace-image.ts`, export `customWorkspaceImageDefinition(from: string, base: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition`. Its `Containerfile` text starts with `FROM <base> AS mindhead`, then `FROM <from>`, `USER 0`, the script, `COPY --from=mindhead /opt/mindhead /opt/mindhead`, and then the same end as the workspace image.
5. Write the two parts of `images/workspace/Containerfile` so that the common end exists one time. `workspace-image.ts` joins the parts.
6. In `build-failure.ts`, the text after `programs_absent` goes into the cause: `the image has no glibc`, or `the image has no git, and the build found no apt-get and no dnf`.
7. The test images come from `DEFAULT_OS_IMAGE`: for `dnf`, delete `apt-get` and add a script `/usr/bin/dnf` that writes its arguments to a file and makes `/usr/bin/git`; for "neither", delete `apt-get`; for "no glibc", copy `/bin/busybox` of the package `busybox-static` as `/bin/sh` into an image from `scratch`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-9: an image without glibc stops the build` | `tests/e2e/custom-image-check.test.ts` | The build is not `success`, the image name is absent, and the cause of `buildFailureText` contains `glibc`. |
| `IMG-10: git comes from apt-get or from dnf` | same | The build from the plain `DEFAULT_OS_IMAGE` succeeds and `git --version` works. The build from the `dnf` image succeeds, and the file has `install --assumeyes git`. |
| `IMG-11: an image without a way to get git stops the build` | same | The build from the image with neither program is not `success`. The cause names `git`, `apt-get` and `dnf`. |
| `IMG-3: the custom workspace image has the user of the agent` | same | `id` prints `uid=59000(agent)`, also if the custom image sets a different `USER`. |

**Acceptance**

```sh
bun test tests/e2e/custom-image-check.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test gets an image from a public registry other than `DEFAULT_OS_IMAGE`.
- [ ] The script changes nothing in an image that has `git` and no certificates.

**Common mistakes.** `definitions.test.ts` of M1-S3 permits `apt-get install` only in `install-packages.sh`. Add `prepare-custom.sh` to its list with the reason that the package manager checks the signature, and refuse the option `--nogpgcheck` there.

### M1-S4-T06 Run the Mindhead programs in an older system

- Size: small
- Depends on: M1-S4-T05
- Implements: IMG-8
- Read: docs/specs/hosts/images.md section 4.2
- Files: create `tests/e2e/pins.json`; create `tests/e2e/older-system.test.ts`; change `images/scripts/bundle-programs.sh`

**Goal.** The programs below `/opt/mindhead` work in an image whose C library is older than that of the base image.

**Steps**
1. Create `tests/e2e/pins.json` with `{ "olderSystem": "docker.io/library/ubuntu@sha256:<digest>" }`. Get the digest of the manifest list of `ubuntu:20.04` in the same way as `scripts/images/newest-pins.ts` does for the default image. This system has the `glibc` version 2.31 from 2020.
2. In the test, build `customWorkspaceImageDefinition` of `src/controller/images/workspace-image.ts` from this reference.
3. Run each program in one container of the image: `node`, `npm`, `bun`, `tini`, `docker`, `docker compose` and `podman`, each by its path below `/opt/mindhead/bin` and with its version option.
4. Run a Node program that starts a second Node process through `process.execPath`, because harnesses do this.
5. If a program fails because of a library, correct `bundle-programs.sh`: copy the library that `ldd` names in the stage `bundle`. Do not install a package in the custom image.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-8: the image has an older C library` | `tests/e2e/older-system.test.ts` | `ldd --version` of the image gives `2.31`, and that of the base image a higher version. |
| `IMG-8: each Mindhead program starts in the older system` | same | Each of the seven programs exits with 0 and prints its version. |
| `IMG-8: a Node process can start a second one` | same | The second process prints the version of `images/pins.json`. |
| `IMG-8: the programs of the custom image keep their own library` | same | `/bin/ls` of the image works, and the variable `LD_LIBRARY_PATH` is absent. |

**Acceptance**

```sh
bun test tests/e2e/older-system.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No environment variable of the image names a directory of libraries.
- [ ] The test removes the custom workspace image and keeps the older system image.

**Out of scope.** The supervisor in an older system (M2-S5 adds its program to this test).

### M1-S4-T07 Select the image for a start

- Size: small
- Depends on: M1-S4-T01
- Implements: IMG-27, IMG-48, IMG-49, IMG-50
- Read: docs/specs/hosts/images.md section 4.6
- Files: create `src/controller/images/select-image.ts`; create `src/controller/images/select-image.test.ts`

**Goal.** One pure function decides which image a start uses: the current one, the one of the last start, or none.

**Steps**
1. Export `type StartKind = "first_start" | "restart_by_person" | "other_start"`.
2. Export `type ImageQuestion = { start: StartKind; newerImages: boolean; currentName: string; lastName?: string; lastImage: "present" | "absent" | "not_known" }`. `lastImage` tells what the engine answered for `lastName`.
3. Export `selectImage(question: ImageQuestion): Outcome<{ name: string; moves: boolean }, "last_image_absent" | "last_image_not_known">`. `moves` is `true` if there is a `lastName` and the selected name is different.
4. `first_start` and `restart_by_person` give `currentName`, with each value of `newerImages`.
5. `other_start` with `newerImages` gives `currentName`.
6. `other_start` without `newerImages`: `lastName` if it is `present`. `absent` gives `failure("last_image_absent", ...)`. `not_known` gives `failure("last_image_not_known", ...)`.
7. The message for `last_image_absent` says that the image of the last start is absent, and offers the move with `mindhead restart <workspace>`. The message for `last_image_not_known` does not offer it, and names the state of the host as the cause.
8. A pinned harness version and a version that the host cannot install are not a subject of this function: HRN-25 and HRN-30 select the version before it (M3-S6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-27: a start uses the current image if the project permits it` | `src/controller/images/select-image.test.ts` | `other_start` with `newerImages` and a different last image gives the current name and `moves` `true`. |
| `IMG-48: a start keeps the last image if the project does not permit it` | same | `other_start` without `newerImages` and with `present` gives the last name and `moves` `false`. |
| `IMG-49: an absent last image refuses the start and offers the move` | same | The result is `failure` with `last_image_absent`, and the message has `mindhead restart`. |
| `IMG-50: the first start and a restart of a person use the current image` | same | The two kinds with `newerImages` `false` give the current name. |
| `ENG-10: an image that is not known is not absent` | same | `not_known` gives `last_image_not_known`, and the message does not offer the move. |

**Acceptance**

```sh
bun test src/controller/images/select-image.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A table in the test has all combinations of `start`, `newerImages` and `lastImage`.
- [ ] The function has no parameter for the state of the agent: a start occurs only for a workspace that does not run.

### M1-S4-T08 Mark an old image and permit a move

- Size: small
- Depends on: M1-S4-T07
- Implements: IMG-32, IMG-33, IMG-51, IMG-52
- Read: docs/specs/hosts/images.md section 4.6
- Files: create `src/controller/images/move.ts`; create `src/controller/images/move.test.ts`; create `src/shared/move-view.ts`; create `src/shared/move-view.test.ts`

**Goal.** The controller knows if a workspace has an old image, and starts a move without a command only when no work can be lost.

**Steps**
1. In `move.ts`, export `imageAge(usedName: string | undefined, currentName: string): Known<"current" | "older">`. `Known` is in `src/shared/known.ts`. An absent `usedName` gives `notKnown("the image of the workspace is not known")`.
2. Export `type AgentActivity = "working" | "waiting" | "idle" | "ended" | "not_known"` for the caller; M5-S7 maps the agent states of Agent status to it.
3. Export `mayMoveWithoutCommand(input: { newerImages: boolean; age: Known<"current" | "older">; activity: AgentActivity }): Outcome<true, "not_permitted_by_project" | "no_newer_image" | "agent_works" | "not_known">`.
4. It gives `success` only if `newerImages` is `true`, the age is known and `older`, and the activity is `idle` or `ended`. `working` and `waiting` give `agent_works`. Each value that is not known gives `not_known`.
5. In `move-view.ts`, export `type MoveView = { workspace: string; processes: Known<{ name: string; terminal?: string }[]> }` and `moveQuestion(view: MoveView): string[]`. It names each process that the move ends, one in each line, then asks for the confirmation.
6. If the processes are not known, the lines say `processes: not known: <cause>` and that the move ends all processes of the workspace.
7. Export `olderImageLine(workspace: string): string`: `<workspace> uses an older image. Run "mindhead restart <workspace>" to move it.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-33: a workspace with an older image is marked` | `src/controller/images/move.test.ts` | A different name gives `older`, the same name gives `current`, and no name is not known. |
| `IMG-51: no move starts during the work of an agent` | same | `working`, `waiting` and `not_known` give a `failure` with each value of the other fields. |
| `IMG-52: a project that does not permit newer images gets no move` | same | `newerImages` `false` with an idle agent gives `not_permitted_by_project`. |
| `IMG-32: the client names the processes that a move ends` | `src/shared/move-view.test.ts` | A view with a workspace server and a shell gives two lines with their names before the question. An unknown list gives `not known` and no empty list. |
| `IMG-33: the client offers the move` | same | `olderImageLine("shop")` has `mindhead restart shop`. |

**Acceptance**

```sh
bun test src/controller/images/move.test.ts src/shared/move-view.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mayMoveWithoutCommand` has no default case that gives `success`.
- [ ] No code of this sprint starts a move by itself.

**Out of scope.** The other conditions for a move of an idle agent (HRN-32 to HRN-34, M5-S7).

### M1-S4-T09 Refuse the removal of a host that is in use

- Size: small
- Depends on: none
- Implements: HST-49, HST-50
- Read: docs/specs/hosts/hosts.md section 4.11
- Files: create `src/controller/hosts/host-removal.ts`; create `src/controller/hosts/host-removal.test.ts`

**Goal.** The record of a host stays until no workspace and no project needs it, and the person gets the names.

**Steps**
1. Export `type HostUse = { workspaces: { name: string; archived: boolean }[]; projects: { name: string }[] }` and `readHostUse(store, hostId: string): Outcome<HostUse, ...>`. It lists the workspace records whose host is this host, also with the archived mark, and the project records whose default host is this host.
2. Run `grep -rn "^export" src/controller/store src/shared/records` for the functions of the store and for the schemas of the two records. A bad record that names this host counts as a use: add its identifier as its name.
3. Export `type RemovalRefusal = "local_host" | "has_workspaces" | "used_by_projects"` and the pure function `mayRemoveHost(hostId: string, use: HostUse): Outcome<true, RemovalRefusal>`.
4. `LOCAL_HOST_ID` of `src/controller/hosts/host-records.ts` gives `local_host`. Workspaces come before projects.
5. The message names each workspace, with `(archived)` after an archived one, or each project. The next step for a project is `mindhead project set <project> --host <other host>`.
6. An error of the store is not an empty use: return it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-49: a host with workspaces stays, also with an archived one` | `src/controller/hosts/host-removal.test.ts` | One workspace and one archived workspace in a real store give `has_workspaces`. The message has the two names. |
| `HST-50: a host that a project uses stays` | same | A project with this default host gives `used_by_projects` with its name. |
| `HST-49: a bad record of the host counts as a use` | same | A workspace record with this host and one invalid field gives `has_workspaces`. |
| `HST-1: the local host stays` | same | `mayRemoveHost("local", <no use>)` gives `local_host`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readHostUse` reads records and changes none.
- [ ] A different host with workspaces has no effect on the result.

### M1-S4-T10 Delete the images and volumes of a removed host

- Size: medium
- Depends on: M1-S4-T02, M1-S4-T09
- Implements: HST-58, HST-59
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/interfaces/data-model.md table 12
- Files: create `src/controller/hosts/host-cleanup.ts`; create `src/controller/hosts/host-cleanup.test.ts`; create `tests/e2e/host-removal.test.ts`

**Goal.** Before the controller forgets an online host, it deletes its images and its repository volumes there, and nothing of a different controller.

**Steps**
1. Export `type HostObjectEnd = { object: string; kind: "image" | "volume"; result: "removed" | "stays"; cause?: string }`.
2. Export `cleanHost(engine: EngineAccess, projectIds: ReadonlySet<string>): Promise<HostOutcome<HostObjectEnd[], EngineRefusal>>`. `projectIds` has the identifiers of all projects of the store.
3. List the volumes with `volume ls --quiet --filter label=mindhead.managed=1`, and read each one with `inspectObject`. Take a volume only if its name is `mindhead-repo-<id>`, its label `mindhead.project` is the same `<id>`, and `projectIds` has `<id>`.
4. Remove each of these volumes with `removeObject` of `src/controller/engine-results/end-object.ts`. A volume that a container uses stays, because the engine refuses the command.
5. Then list the images with `listMindheadImages` of `src/controller/images/image-list.ts`. An image with an entry in `usedBy` gets `stays` with the cause `a container uses it` and gets no command. Remove the others in the sequence of `selectOldImages`, with empty keep rules.
6. Do not touch the volume `mindhead-host`. It is not a repository volume.
7. If one of the two lists is not known, continue with the other one, and add one entry with the object `images` or `repository volumes`, the result `stays` and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-58: the images and the repository volumes go away` | `src/controller/hosts/host-cleanup.test.ts` | The fake engine has two repository volumes of the store and three images without a use. Five removals are in `calls()`. |
| `HST-59: a volume of an unknown project stays` | same | A volume `mindhead-repo-ffffffffff` whose project is not in `projectIds`, and one whose label does not agree with its name, get no command. |
| `HST-59: an image that a container uses stays` | same | The image has the result `stays` with its cause. No call has a force option. |
| `HST-58: a list without an answer is told` | same | `volume ls` hangs. The images are still removed, and one entry has the object `repository volumes` with the cause `time limit`. |
| `HST-58 HST-59: two controllers on one engine` | `tests/e2e/host-removal.test.ts` | Make one repository volume and one image for each of two controllers, and a container of the second one. After `cleanHost` for the first, the volume, the container and the image of the second are there, and the volume of the first is absent. |

**Acceptance**

```sh
bun test src/controller/hosts/host-cleanup.test.ts
bun test tests/e2e/host-removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The host mark `mindhead-host` is there after the end-to-end test.
- [ ] A `failure` and an `unknown` of a removal both give `stays`.

**Common mistakes.** The end-to-end test runs on an engine with the images of the product. Give the test images of the two controllers a label and pass a filter list to `cleanHost` through an optional parameter `only?: ReadonlySet<string>`, so that the other tests keep their images.

### M1-S4-T11 Remove a host and show what stays

- Size: medium
- Depends on: M1-S4-T03, M1-S4-T06, M1-S4-T08, M1-S4-T10
- Implements: HST-60
- Read: docs/specs/hosts/hosts.md section 4.11
- Files: create `src/shared/host-removal-view.ts`; create `src/shared/host-removal-view.test.ts`; change `src/controller/hosts/host-service.ts`; change `src/controller/hosts/host-service.test.ts`; create `scripts/dev/demo-m1-s4.ts`

**Goal.** The removal of a host ends its checks and its record, and the person gets each object that stays there with the cause.

**Steps**
1. Add `remove(hostId: string): Promise<Outcome<{ stays: HostObjectEnd[] }, RemovalRefusal | "not_found">>` to `HostService`. First call `readHostUse` and `mayRemoveHost` of `host-removal.ts`. A refusal sends no command and changes nothing.
2. For an `online` host, call `cleanHost` of `host-cleanup.ts`. The entries with the result `stays` go into the answer.
3. For each other state, send no command. Add one entry for each repository volume that the controller can know: `mindhead-repo-<id>` for each project of the store, with the cause `the host is offline`, and one entry with the object `images of Mindhead` and the same cause.
4. Then stop the checks of the host, and delete its record and the records of table 8 of Data model for a host in one transaction. The record goes away also if objects stay.
5. Move the type `HostObjectEnd` to `host-removal-view.ts`. Export `hostRemovalLines(hostName: string, stays: readonly HostObjectEnd[]): string[]`. Each entry gives `stays on <hostName>: <kind> <object>: <cause>`. No entry gives `<hostName> has no object of this controller`.
6. Create `scripts/dev/demo-m1-s4.ts`. Step 1 requests a custom image from the stand-in container registry and prints its digest. Step 2 builds the workspace image from it. Step 3 prints the results of `selectImage` for an old image, with the project setting on and off. Step 4 runs `pruneImages` for the images of the demonstration and prints `pruneLines`. Step 5 adds a second host record with a route to the same machine and a stand-in host mark, removes it, and prints `hostRemovalLines`.
7. The script prints `STEP <n> OK: <text>` after each step and `M1-S4 DEMO PASSED` as the last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-60: a volume that the engine does not remove is shown` | `src/controller/hosts/host-service.test.ts` | The fake engine refuses one `volume rm`. The host record is absent, and the answer has the name of the volume and the text of the engine. |
| `HST-60: an offline host shows each object that the controller knows` | same | An `offline` host with two projects in the store gives two volumes and the entry for the images, each with the cause. The fake engine got no command. |
| `HST-49: a refused removal changes nothing` | same | A host with a workspace keeps its record and its checks. `calls()` has no `rm` and no `rmi`. |
| `HST-60: the lines name the object, the host and the cause` | `src/shared/host-removal-view.test.ts` | One entry gives one line with the three values. An empty list gives the line of step 5. |

**Acceptance**

```sh
bun test src/controller/hosts/host-service.test.ts src/shared/host-removal-view.test.ts
bun scripts/dev/demo-m1-s4.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M1-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] After `remove`, no timer of the host is active.
- [ ] The demonstration removes its images and its volumes, and keeps the images of the product.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HST-49 | `mindhead host rm` prints the names. | M3-S2 |
| HST-50 | `mindhead host rm` prints the projects. | M3-S15 |
| HST-58 | The removal of a real second host. | M3-S16 |
| HST-60 | `mindhead host rm` prints the lines of `hostRemovalLines`. | M3-S15 |
| IMG-8 | The supervisor operates in the older system. | M2-S11 |
| IMG-13 | `mindhead` shows the line of `customImageLine` for a project. | M3-S15 |
| IMG-13 | The window shows the digest and its time. | M4-S12 |
| IMG-14 | A person requests the update through the project functions. | M1-S5 |
| IMG-46 | Two workspaces on two hosts have the same contents. | M3-S16 |
| IMG-47 | A start of a workspace stops, and no container starts. | M2-S11 |
| IMG-27 | A real workspace gets the current image at its next start. | M2-S8 |
| IMG-48 | A real workspace keeps its image with the project setting `off`. | M2-S8 |
| IMG-49 | A real start is refused after the image went away. | M2-S8 |
| IMG-50 | A first start and a restart command of a real workspace. | M2-S8 |
| IMG-32 | `mindhead restart` shows the processes and asks. | M3-S15 |
| IMG-33 | `mindhead status` marks the workspace. | M3-S15 |
| IMG-33 | The window marks the workspace and offers the move. | M4-S12 |
| IMG-51 | A new version during a turn of an agent starts no move. | M5-S7 |
| IMG-52 | An idle workspace of a project with the setting `off` stays. | M5-S7 |
| IMG-34 | `keptVersions` has the versions of HRN-28. | M3-S16 |
| IMG-34 | The command `mindhead prune`. | M6-S4 |
| IMG-36 | The controller sets `lastGood` when an image of a harness starts a workspace. | M3-S16 |
| IMG-38 | `mindhead prune` prints the lines of `pruneLines`. | M6-S4 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M1-S4
podman volume inspect mindhead-host --format '{{.Name}}'
```

Expected: the first three commands exit with 0; `bun run trace` prints `0 requirements without a test`; the last command prints `mindhead-host`.

## Demonstration

```sh
bun scripts/dev/demo-m1-s4.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 shows a `sha256:` digest. Step 3 shows the current image for the setting `on` and the old one for `off`. Step 5 shows what stays on the host. The last line is `M1-S4 DEMO PASSED`.

## Coverage

Each requirement of the sprint, with the cards that implement it. `carried` names the sprint that shows the rest.

| Requirement | Task | Carried to |
| --- | --- | --- |
| HST-49 to HST-50 | M1-S4-T09 | M3-S2 |
| HST-58 | M1-S4-T10 | M3-S13 |
| HST-59 | M1-S4-T10 | none |
| HST-60 | M1-S4-T11 | M3-S2 |
| IMG-8 | M1-S4-T06 | M2-S5 |
| IMG-9 to IMG-11 | M1-S4-T05 | none |
| IMG-12 | M1-S4-T04 | none |
| IMG-13 | M1-S4-T04 | M3-S2, M4-S3 |
| IMG-14 | M1-S4-T04 | M1-S5 |
| IMG-27 | M1-S4-T07 | M2-S8 |
| IMG-32 | M1-S4-T08 | M3-S2 |
| IMG-33 | M1-S4-T08 | M3-S2, M4-S3 |
| IMG-34 | M1-S4-T02 | M3-S6, M6-S4 |
| IMG-35 | M1-S4-T02 | none |
| IMG-36 | M1-S4-T02 | M3-S6 |
| IMG-37 | M1-S4-T01 | none |
| IMG-38 | M1-S4-T03 | M6-S4 |
| IMG-46 | M1-S4-T04 | M3-S13 |
| IMG-47 | M1-S4-T04 | M2-S7 |
| IMG-48 to IMG-50 | M1-S4-T07 | M2-S8 |
| IMG-51 to IMG-52 | M1-S4-T08 | M5-S7 |
