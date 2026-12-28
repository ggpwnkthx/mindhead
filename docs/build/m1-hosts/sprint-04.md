# M1-S4 Image upkeep and host removal

Milestone: M1 hosts
Sprint: M1-S4
Depends on: M1-S3
Requirements: HST 49-50, 58-60; IMG 8-14, 27, 32-38, 46-52
Specifications: docs/specs/hosts/hosts.md, docs/specs/hosts/images.md
Tasks: 14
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

- D1: A project can name a custom image, and the controller checks it before use, IMG-8 to IMG-14, IMG-46 and IMG-47 (M1-S4-T04, M1-S4-T05, M1-S4-T05b, M1-S4-T06).
- D2: The controller finds that an image is older than its definition and builds the newer one without a change to containers that run (M1-S4-T07, M1-S4-T08).
- D3: The removal of images deletes only Mindhead images that no workspace uses, IMG-34 to IMG-38 (M1-S4-T01, M1-S4-T02, M1-S4-T03).
- D4: The removal of a host obeys HST-49, HST-50 and HST-58 to HST-60 (M1-S4-T09, M1-S4-T10, M1-S4-T11, M1-S4-T11b, M1-S4-T11c).

## Tasks

### M1-S4-T01 List the Mindhead images of a host

- Size: small
- Depends on: none
- Implements: IMG-37
- Read: docs/specs/interfaces/data-model.md table 11 rows `mindhead.image`, `mindhead.harness` and `mindhead.version`
- Files: create `src/controller/images/image-list.ts`; create `src/controller/images/image-list.test.ts`; create `tests/e2e/image-upkeep.test.ts`
- Gives:
  - `MindheadImage` in `src/controller/images/image-list.ts`: `type MindheadImage = { id: string; names: string[]; type: ImageType; harness?: string; version?: string; usedBy: string[] }`
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `ImageType` in `src/shared/image-type.ts`: `type ImageType = "base" | "harness" | "workspace" | "helper" | "engine"` (M1-S3-T01)
  - `isMindheadImageName` in `src/controller/images/image-name.ts`: `isMindheadImageName(text: string): boolean` (M1-S3-T03)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The controller gets the complete list of the images that Mindhead made, with the containers that use them, and never an image of a different program.

**Steps**
1. Export `MindheadImage` and `listMindheadImages`. `usedBy` has the names of the containers. First send `images --no-trunc --quiet --filter label=mindhead.image` with `readEngine`. Keep each identifier one time. No line gives `success([])`.
2. Read each image with `inspectObject` and the identifier as its name. `names` comes from `RepoTags` of `raw` (`null` is an empty list), `harness` and `version` from the labels `mindhead.harness` and `mindhead.version`. Leave an image out only if its own answer is absent.
3. Leave out each image whose label `mindhead.image` is not a value of `ImageType`, or that has a name for which `isMindheadImageName` is `false`. An image without a name stays in the list.
4. Then read all containers, not only those of Mindhead. For Podman: `ps --all --no-trunc --format "{{.ImageID}} {{.Names}}"`, as one argument after `--format`.
5. For Docker: `ps --all --no-trunc --quiet`, then `container inspect --format "{{.Image}} {{.Name}}"` with all identifiers, if there is one. Remove the `/` at the start of a name. Compare the identifiers of images without the start `sha256:`.
6. A `failure` or `unknown` of one of these reads is the result of the function: `unknown` with its cause, or `unknown("error_text_not_known", <message>)` for a `failure`. An absent answer to `container inspect` is also `unknown`, with `bad_answer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-37: an image of a different program is not in the list` | `src/controller/images/image-list.test.ts` | The fake engine has an image with the label `mindhead.image=other`, one with `mindhead.image=base` and the name `localhost/shop:1`, and one with `mindhead.image=base` and a name of `imageName`. The list has only the third one. |
| `IMG-37: a list that is not complete is not known` | same | The `image inspect` of the second image answers `xyz` with exit code 125, then in a second case `ps` does. Each result is `unknown` with `error_text_not_known`. |
| `IMG-37: a container of each program counts as a use` | same | The answer of `ps` has the line `<image id> shop`. `usedBy` of the image is `["shop"]`. The same for the kind `docker` with the answer `sha256:<image id> /shop`. |
| `IMG-37: the real engine gives the images and their use` | `tests/e2e/image-upkeep.test.ts` | The test builds two `helper` images from `DEFAULT_OS_IMAGE` with the labels `mindhead.test=<runId>-1` and `-2` and their `imageName`, and creates the container `mindhead-test-<runId>` from the first one. The list has the two names, and `usedBy` is this container name for the first and `[]` for the second. |

**Acceptance**

```sh
bun test src/controller/images/image-list.test.ts
bun test tests/e2e/image-upkeep.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function sends no command that changes the host.
- [ ] The end-to-end test removes its container, then its two images, in `afterAll`.

### M1-S4-T02 Remove old images

- Size: medium
- Depends on: M1-S4-T01
- Implements: IMG-34, IMG-35, IMG-36
- Secondary: ENG-1
- Read: docs/specs/hosts/images.md sections 4.7 and 4.8; docs/specs/agents/harnesses.md requirement HRN-28
- Files: create `src/shared/prune-view.ts`; create `src/controller/images/prune.ts`; create `src/controller/images/prune.test.ts`; change `src/controller/engine-results/classify.ts`; change `src/controller/engine-results/classify.test.ts`; change `tests/e2e/image-upkeep.test.ts`
- Gives:
  - `PruneResult` in `src/shared/prune-view.ts`: `type PruneResult = { removed: { name: string; type: ImageType }[]; failed: { name: string; type: ImageType; known: boolean; cause: string }[] }`
  - `KeepRules` in `src/controller/images/prune.ts`: `type KeepRules = { currentNames: ReadonlySet<string>; lastGood: ReadonlyMap<string, string>; keptVersions: ReadonlyMap<string, readonly string[]> }`
  - `selectOldImages` in `src/controller/images/prune.ts`: `selectOldImages(images: readonly MindheadImage[], keep: KeepRules): MindheadImage[]`
  - `pruneImages` in `src/controller/images/prune.ts`: `pruneImages(engine: EngineAccess, keep: KeepRules): Promise<Outcome<PruneResult, EngineRefusal>>`
- Uses:
  - `ImageType` in `src/shared/image-type.ts`: `type ImageType = "base" | "harness" | "workspace" | "helper" | "engine"` (M1-S3-T01)
  - `MindheadImage` in `src/controller/images/image-list.ts`: `type MindheadImage = { id: string; names: string[]; type: ImageType; harness?: string; version?: string; usedBy: string[] }` (M1-S4-T01)
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `classifyAnswer` in `src/controller/engine-results/classify.ts`: `classifyAnswer(output: { exitCode: number; stderr: string }): EngineAnswer` (M1-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The controller removes the unused old images of a host in the correct sequence, and keeps the current ones and those that it can still need.

**Steps**
1. In `src/shared/prune-view.ts`, export the type `PruneResult`. M1-S4-T03 adds the lines for the person.
2. In `prune.ts`, export `KeepRules`. `lastGood` gives an image name for each harness. `keptVersions` gives the versions of HRN-28 for each harness. Until M3-S6 fills them, the two maps of the product are empty.
3. Export the pure function `selectOldImages`. It leaves out each image with an entry in `usedBy`, with a name in `currentNames` or in the values of `lastGood`, and with a `harness` and a `version` that `keptVersions` has.
4. It sorts the result by type in the sequence `workspace`, `helper`, `engine`, `harness`, `base`. A workspace image thus goes before the image below it.
5. Export `pruneImages`. It calls `listMindheadImages`. A result that is not `success` goes back to the caller, and nothing is removed.
6. Else remove each selected image with `removeObject`, one after the other, by its first name, or by its identifier without a name. Continue after a `failure` or an `unknown`: add the image to `failed` with `known: true` for a `failure` and `known: false` for an `unknown`. `cause` is `message`, then `: ` and `externalText` if there is one.
7. In `classify.ts`, add `dependent child` and `image is in use by` to the texts that give `object_in_use`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-34: only unused old images go away` | `src/controller/images/prune.test.ts` | Of six images (one in `currentNames`, one with `usedBy` `["a"]`, one in `lastGood`, one with a kept version, an old `base` and an old `workspace`), the result has the old `workspace` and then the old `base`. |
| `IMG-36: the last good image stays` | same | Two images of the harness `h` have the versions 1 and 2. `currentNames` has the name of version 2 and `lastGood` gives `h` the name of version 1. The result is `[]`. |
| `IMG-35: no command has a force option` | same | After `pruneImages` with two old images, `calls()` has two `rmi`, and no argument is `-f` or `--force`. |
| `IMG-34: a list that is not known removes nothing` | same | `images` answers `xyz` with exit code 125. The result is `unknown`, and `calls()` has no `rmi`. |
| `IMG-34: the real engine keeps a used image` | `tests/e2e/image-upkeep.test.ts` | The test makes three images. `currentNames` has the first one and each name of `listMindheadImages` that the test did not make. The second one has a stopped container. After `pruneImages`, only the third one is absent. |
| `ENG-1: an image with a dependent image is in use` | `src/controller/engine-results/classify.test.ts` | `conflict: unable to remove repository reference "x" (must force) - image has dependent child images` with exit code 1 gives `{ kind: "refused", reason: "object_in_use" }`. |

**Acceptance**

```sh
bun test src/controller/images/prune.test.ts src/controller/engine-results/classify.test.ts
bun test tests/e2e/image-upkeep.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `selectOldImages` reads no clock and sends no command.
- [ ] The end-to-end test does not remove the images of the product that other tests use.

### M1-S4-T03 Show what prune did

- Size: small
- Depends on: M1-S4-T02
- Implements: IMG-38
- Read: docs/specs/hosts/images.md section 4.8
- Files: change `src/shared/prune-view.ts`; create `src/shared/prune-view.test.ts`
- Gives:
  - `pruneLines` in `src/shared/prune-view.ts`: `pruneLines(hostName: string, result: PruneResult): string[]`
  - `pruneUnknownLine` in `src/shared/prune-view.ts`: `pruneUnknownLine(hostName: string, cause: string): string`
- Uses:
  - `PruneResult` in `src/shared/prune-view.ts`: `type PruneResult = { removed: { name: string; type: ImageType }[]; failed: { name: string; type: ImageType; known: boolean; cause: string }[] }` (M1-S4-T02)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** The person gets one line for each removed image and one line with the cause for each image that stays because of a failure.

**Steps**
1. Export `pruneLines`. The texts of this card are an addition to the specification. The first line is `<hostName>: <n> images removed, <m> not removed`.
2. Then add one line `removed <type> <name>` for each removed image, and one line `not removed <type> <name>: <cause>` for each entry of `failed`. For an entry with `known: false`, the cause has `not known: ` in front of it.
3. Give each cause through `stripControlCharacters(outsideText(cause, "service"))`, and replace each line end in it by one space.
4. Export `pruneUnknownLine` for a host whose list is not known: `<hostName>: images not known: <cause>. Nothing was removed.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-38: each removed image and each failure is shown` | `src/shared/prune-view.test.ts` | For the host `This machine`, two removed images, one failure with the cause `image is in use` and one with `known: false` and `time limit` give five lines. The first is `This machine: 2 images removed, 2 not removed`. The last is `not removed base localhost/mindhead/base:1: not known: time limit`. |
| `IMG-38: a host without an answer shows no number` | same | `pruneUnknownLine("h", "time limit")` is `h: images not known: time limit. Nothing was removed.`. |
| `IMG-38: no old image gives one line` | same | An empty result for the host `h` gives `["h: 0 images removed, 0 not removed"]`. |

**Acceptance**

```sh
bun test src/shared/prune-view.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/prune-view.ts` imports only from `src/shared/`.
- [ ] One entry of `failed` gives one line, also with an engine text of three lines.

**Out of scope.** The command `mindhead prune` (M6-S4).

### M1-S4-T04 Get and keep the digest of a custom image

- Size: medium
- Depends on: none
- Implements: IMG-12, IMG-13, IMG-14, IMG-46, IMG-47
- Read: docs/specs/hosts/images.md section 4.3; docs/specs/interfaces/data-model.md table 2, and table 3 row "Project"
- Files: create `src/shared/custom-image.ts`; create `src/controller/images/custom-image.ts`; create `src/controller/images/custom-image.test.ts`; create `tests/e2e/custom-image.test.ts`
- Gives:
  - `StoredCustomImage` in `src/shared/custom-image.ts`: `type StoredCustomImage = { name: string; digest: string; at: number }`
  - `customImageLine` in `src/shared/custom-image.ts`: `customImageLine(image: StoredCustomImage): string`
  - `requestCustomImage` in `src/controller/images/custom-image.ts`: `requestCustomImage(engine: EngineAccess, name: string, clock: Clock, signal?: AbortSignal): Promise<Outcome<StoredCustomImage, EngineRefusal | "no_digest">>`
  - `customImageReference` in `src/controller/images/custom-image.ts`: `customImageReference(image: StoredCustomImage): string`
  - `getCustomImage` in `src/controller/images/custom-image.ts`: `getCustomImage(engine: EngineAccess, image: StoredCustomImage, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<ObjectData, EngineRefusal>>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineCall` in `src/controller/engine-results/engine.ts`: `type EngineCall = { args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; timeLimitMs?: number; onOutput?: HostCommand["onOutput"] }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `ObjectData` in `src/controller/engine-results/objects.ts`: `type ObjectData = { id: string; name: string; labels: Readonly<Record<string, string>>; running?: boolean; raw: unknown }` (M1-S1-T08)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `pullImage` in `src/controller/images/pull.ts`: `pullImage(engine: EngineAccess, reference: string, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<ObjectData, EngineRefusal>>` (M1-S3-T05)
  - `workspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `workspaceImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `startContainerRegistry` in `src/testing/container-registry.ts`: `startContainerRegistry(): Promise<ContainerRegistry>` (M1-S3-T07)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A custom image has one digest for all hosts, and only a request of a person changes it.

**Steps**
1. In `src/shared/custom-image.ts`, export `StoredCustomImage` and `customImageLine`. The line is `<name> <digest> (from <time>)`, with the time as `new Date(at).toISOString()`.
2. In `src/controller/images/custom-image.ts`, export `requestCustomImage`. It sends `pull <name>` with `changeEngine` and the constant `PULL_TIME_LIMIT_MS` of `src/controller/images/pull.ts`, also if the host has an image with this name. Only the two functions for a request of a person call it (M1-S5-T08).
3. If the pull is not `success` with `found: true`, give its result, or `unknown("bad_answer", "the engine did not find the image")` for an absent answer. Do not use an image that the host has under this name.
4. Then read the image with `inspectObject` and take the digests of `RepoDigests` of `raw` whose part before `@` is the repository of the name. If one of them is not equal to the field `Digest` of `raw`, take it: it is the digest of the index for all processor types. Else take the first one.
5. Without such an entry, give `failure("no_digest", "The engine gave no digest for <name>.")`. The repository of a name is the name without its tag: a colon after the last `/` starts the tag, a colon before it belongs to a port. `at` is `clock.now()`.
6. Export `customImageReference`: the repository of the name, then `@` and the digest. Export `getCustomImage`, which calls `pullImage` with this reference and `call`. It never uses the name with the tag.
7. In the end-to-end test, use `startContainerRegistry` and an engine access whose `route.env` also has the variables of `engineEnvironment()`. The test compares the contents of an image by its digests in `RepoDigests`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-12: the digest is a build input` | `src/controller/images/custom-image.test.ts` | `workspaceImageDefinition` with the references of two images that differ only in the digest gives two values of `imageName`. |
| `IMG-13: the digest and its time are shown` | same | `customImageLine({ name: "docker.io/a/b:1", digest: "sha256:0", at: 0 })` is `docker.io/a/b:1 sha256:0 (from 1970-01-01T00:00:00.000Z)`. |
| `IMG-13: the digest of the index is stored` | same | The fake engine answers `pull` with exit code 0, and `image inspect` with `Digest` `sha256:<64 times 1>` and `RepoDigests` with this digest and `sha256:<64 times 2>` for the same repository. `requestCustomImage` gives the digest with 2 and `at` of the `TestClock`. |
| `IMG-46: a host without the image gets the stored digest` | same | For the name `127.0.0.1:5000/tools:1`, `getCustomImage` sends `pull 127.0.0.1:5000/tools@<digest>`, and no argument of `calls()` ends with `tools:1`. |
| `IMG-14 IMG-46: new contents come only on request` | `tests/e2e/custom-image.test.ts` | The test pushes the tag `1`, calls `requestCustomImage`, pushes other files with the tag `1`, and removes the image from the engine. `getCustomImage` gives an image with the first digest in `RepoDigests`. A new `requestCustomImage` gives the second digest and a greater `at`. |
| `IMG-47: a digest that the registry does not have stops the work` | same | The test removes the image from the engine and calls `registry.remove(name, digest)`. The result of `getCustomImage` is not `success`, `externalText` is not empty, and `inspectObject` for the name with the tag gives `found: false`. |

**Acceptance**

```sh
bun test src/controller/images/custom-image.test.ts
bun test tests/e2e/custom-image.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `requestCustomImage` is the only function that sends a tag to a registry.
- [ ] The end-to-end test changes no file of the person and removes its images.

### M1-S4-T05 Check a custom image and add git

- Size: medium
- Depends on: M1-S4-T04
- Implements: IMG-10
- Secondary: IMG-3
- Read: docs/specs/hosts/images.md section 4.3
- Files: create `images/scripts/prepare-custom.sh`; create `images/workspace/custom.Containerfile`; change `images/workspace/Containerfile`; change `src/controller/images/image-files.ts`; change `src/controller/images/workspace-image.ts`; change `src/controller/images/definitions.test.ts`; create `tests/e2e/custom-image-check.test.ts`
- Gives:
  - `customWorkspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `customWorkspaceImageDefinition(from: string, base: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition`
- Uses:
  - `MindheadFiles` in `src/controller/images/workspace-image.ts`: `type MindheadFiles = readonly { path: string; mode: number; contents: Uint8Array }[]` (M1-S3-T12b)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `WORKSPACE_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const WORKSPACE_CONTAINERFILE: string` (M1-S3-T12b)
  - `certificateFiles` in `src/controller/images/base-image.ts`: `certificateFiles(certificates: readonly string[]): ImageDefinition["files"]` (M1-S3-T09)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `targetBaseImage` in `src/testing/target-images.ts`: `targetBaseImage(target: E2eTarget): Promise<string>` (M1-S3-T11)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A workspace image can come from a custom image, and the build adds `git` if the image does not have it.

**Steps**
1. Create `images/scripts/prepare-custom.sh` for `/bin/sh` with `set -eu`. If none of the files `/lib64/ld-linux-x86-64.so.2`, `/lib/ld-linux-aarch64.so.1` and `/usr/lib/ld-linux-aarch64.so.1` exists, print `mindhead-cause: programs_absent glibc` and exit with 1. Use only `[`, `echo` and `exit` for this part.
2. Next, if the directory `/opt/mindhead-build/certificates` has a `.crt` file: copy these files to `/usr/local/share/ca-certificates/` and run `update-ca-certificates` if this program exists, else to `/etc/pki/ca-trust/source/anchors/` and run `update-ca-trust` if that one exists. With neither program, print `mindhead-cause: programs_absent update-ca-certificates or update-ca-trust` and exit with 1.
3. Next, if `command -v git` fails: with `apt-get`, run `apt-get update --error-on=any` and `apt-get install --yes --no-install-recommends git`; else with `dnf`, run `dnf install --assumeyes git`. If `git` is then still absent, print `mindhead-cause: programs_absent git, apt-get or dnf` and exit with 1.
4. Last, run `mkdir -p /usr/libexec/docker/cli-plugins` and link `docker-compose` in it to `/opt/mindhead/bin/docker-compose` with `ln -sf`.
5. Create `custom.Containerfile`: `ARG BASE_IMAGE`, `ARG FROM_IMAGE`, `FROM ${BASE_IMAGE} AS mindhead`, `FROM ${FROM_IMAGE}`, `USER 0:0`, `COPY scripts/ /opt/mindhead-build/`, `COPY certificates/ /opt/mindhead-build/certificates/`, `RUN sh /opt/mindhead-build/prepare-custom.sh`, `COPY --from=mindhead /opt/mindhead /opt/mindhead`.
6. In `images/workspace/Containerfile`, add the line `# common end` after `USER 0:0`. `image-files.ts` exports `CUSTOM_CONTAINERFILE` and `PREPARE_CUSTOM_SH`. `customWorkspaceImageDefinition` joins `CUSTOM_CONTAINERFILE` with the text of `WORKSPACE_CONTAINERFILE` after that line, so that the end exists one time.
7. The definition has the type `workspace`, the arguments `BASE_IMAGE` (`base`) and `FROM_IMAGE` (`from`), the scripts `prepare-custom.sh` and `add-agent-user.sh`, `certificateFiles(settings.certificates)`, the programs and the network. In `definitions.test.ts`, permit `apt-get` lines in `prepare-custom.sh` and `${BASE_IMAGE}` in a `FROM` line, and refuse the text `nogpgcheck`.
8. The test image for `dnf` comes from `DEFAULT_OS_IMAGE` with `buildImage`: delete `/usr/bin/apt-get`, and add `/usr/bin/dnf`, a script that writes its arguments to `/dnf-arguments` and makes `/usr/bin/git` with the output `git version 0`. Its `USER` is `1000`. Run a program in an image with `run --rm --entrypoint <program> <image>` through `readEngine`. Remove the test images in `afterAll`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-10: git comes from apt-get` | `tests/e2e/custom-image-check.test.ts` | The build from `DEFAULT_OS_IMAGE` is `success`, and `git --version` in the image starts with `git version 2`. |
| `IMG-10: git comes from dnf` | same | The build from the `dnf` image is `success`, and `cat /dnf-arguments` prints `install --assumeyes git`. |
| `IMG-3: the custom workspace image has the user of the agent` | same | In the image from the `dnf` image, `id` prints `uid=59000(agent) gid=59000(agent) groups=59000(agent)`, and `cat /opt/mindhead/version` has the exit code 0. |

**Acceptance**

```sh
bun test tests/e2e/custom-image-check.test.ts
bun test src/controller/images/definitions.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test gets an image from a public registry other than `DEFAULT_OS_IMAGE`.
- [ ] In an image that has `git`, and without certificates, the script changes only the link of step 4.

### M1-S4-T05b Name the programs that a custom image lacks

- Size: medium
- Depends on: M1-S4-T05
- Implements: IMG-9, IMG-11
- Read: docs/specs/hosts/images.md sections 4.3 and 4.9
- Files: change `src/shared/build-failure.ts`; change `src/shared/build-failure.test.ts`; change `tests/e2e/custom-image-check.test.ts`
- Gives: none
- Uses:
  - `BuildReport` in `src/shared/build-failure.ts`: `type BuildReport = { type: ImageType; cause: BuildCause; lines: readonly string[] }` (M1-S3-T14)
  - `buildFailureText` in `src/shared/build-failure.ts`: `buildFailureText(report: BuildReport): { what: string; cause: string; nextStep: string; output: string[] }` (M1-S3-T14)
  - `findBuildCause` in `src/shared/build-failure.ts`: `findBuildCause(output: string, unknownCause: UnknownCause | undefined): BuildCause` (M1-S3-T14)
  - `customWorkspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `customWorkspaceImageDefinition(from: string, base: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S4-T05)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `ImageResult` in `src/controller/images/image-builder.ts`: `type ImageResult<T> = Outcome<T, BuildRefusal> & { build?: BuildReport }` (M1-S3-T14)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)

**Goal.** An image that cannot work stops the build with the names of the programs that it needs.

**Steps**
1. In `buildFailureText`, for the cause `programs_absent`: find the line of `lines` that contains `mindhead-cause: programs_absent `. If the text after it is not empty, `cause` is `A custom image that does not have the necessary programs: <that text>`. Else the text of table 3 stays.
2. In the end-to-end test, make the test image without `apt-get` and `dnf` from `DEFAULT_OS_IMAGE` with `RUN rm /usr/bin/apt-get`.
3. Make the test image without `glibc` with two stages: the first one, from `DEFAULT_OS_IMAGE`, runs `apt-get update` and `apt-get install --yes busybox-static`; the second one is `FROM scratch` with `COPY --from=0 /usr/bin/busybox /bin/sh`.
4. Build `customWorkspaceImageDefinition` from each one with `createImageBuilder().ensure`, and give the field `build` of the result to `buildFailureText`. Remove the test images in `afterAll`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-9: an image without glibc stops the build` | `tests/e2e/custom-image-check.test.ts` | The result is not `success`, `inspectObject` gives `found: false` for the image name, and `cause` is `A custom image that does not have the necessary programs: glibc`. |
| `IMG-11: an image without a way to get git stops the build` | same | The result is not `success`, and `cause` is `A custom image that does not have the necessary programs: git, apt-get or dnf`. |
| `IMG-9 IMG-11: the cause has the programs of the script` | `src/shared/build-failure.test.ts` | `findBuildCause("mindhead-cause: programs_absent glibc", undefined)` gives `programs_absent`. `buildFailureText` with this line ends its `cause` with `: glibc`, and without a line it gives `A custom image that does not have the necessary programs`. |

**Acceptance**

```sh
bun test src/shared/build-failure.test.ts
bun test tests/e2e/custom-image-check.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `nextStep` for this cause is still the text of table 3.

### M1-S4-T06 Run the Mindhead programs in an older system

- Size: small
- Depends on: M1-S4-T05b
- Implements: IMG-8
- Read: docs/specs/hosts/images.md section 4.2
- Files: create `tests/e2e/older-system.test.ts`
- Gives: none
- Uses:
  - `customWorkspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `customWorkspaceImageDefinition(from: string, base: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S4-T05)
  - `OLD_OS_IMAGE` in `src/testing/old-system.ts`: `const OLD_OS_IMAGE: string` (M1-S3-T12)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `targetBaseImage` in `src/testing/target-images.ts`: `targetBaseImage(target: E2eTarget): Promise<string>` (M1-S3-T11)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The programs below `/opt/mindhead` operate in a workspace image from a custom image whose C library is older than that of the base image.

**Steps**
1. In `beforeAll`, build `customWorkspaceImageDefinition` from `OLD_OS_IMAGE` and `targetBaseImage(target)`, with a time limit of 2700000 ms. Remove this image in `afterAll` and keep `OLD_OS_IMAGE`.
2. Run each command with `run --rm <image>` through `readEngine`: `node`, `npm`, `bun`, `tini`, `docker` and `podman`, each as `/opt/mindhead/bin/<name> --version`, and `/opt/mindhead/bin/docker compose version`.
3. For the second Node process, run `/opt/mindhead/bin/node -e 'console.log(require("node:child_process").execFileSync(process.execPath, ["--version"], { encoding: "utf8" }))'`, because a harness starts a process in this way.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-8: the image has an older C library` | `tests/e2e/older-system.test.ts` | The first line of `ldd --version` ends with `2.31` in the image. In the base image it ends with a number whose second part is greater than 31. |
| `IMG-8: each Mindhead program starts in the older system` | same | Each of the seven commands of step 2 has the exit code 0 and prints a text with a digit. |
| `IMG-8: a Node process can start a second one` | same | The output is `v` and `PINS.packages.node.version`. |
| `IMG-8: the programs of the custom image keep their own library` | same | `/bin/ls /` has the exit code 0, and `env` prints no line that starts with `LD_LIBRARY_PATH=`. |

**Acceptance**

```sh
bun test tests/e2e/older-system.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No environment variable of the image names a directory of libraries.
- [ ] If a program fails because of a library, the executor writes a question: that is a fault of `bundle-programs.sh` (M1-S3-T12).

**Out of scope.** The supervisor in an older system (M2-S11 adds its program to this test).

### M1-S4-T07 Select the image for a start

- Size: small
- Depends on: M1-S4-T01
- Implements: IMG-27, IMG-48, IMG-49, IMG-50
- Secondary: ENG-10
- Read: docs/specs/hosts/images.md section 4.6
- Files: create `src/controller/images/select-image.ts`; create `src/controller/images/select-image.test.ts`
- Gives:
  - `StartKind` in `src/controller/images/select-image.ts`: `type StartKind = "first_start" | "restart_by_person" | "other_start"`
  - `ImageQuestion` in `src/controller/images/select-image.ts`: `type ImageQuestion = { workspace: string; start: StartKind; newerImages: boolean; currentName: string; lastName?: string; lastImage: "present" | "absent" | "not_known" }`
  - `SelectedImage` in `src/controller/images/select-image.ts`: `type SelectedImage = { name: string; moves: boolean }`
  - `selectImage` in `src/controller/images/select-image.ts`: `selectImage(question: ImageQuestion): Outcome<SelectedImage, "last_image_absent" | "last_image_not_known">`
- Uses: none

**Goal.** One pure function decides which image a start uses: the current one, the one of the last start, or none.

**Steps**
1. Export the types of `Gives` and the pure function `selectImage`. `workspace` is the name of the workspace, for the messages. `lastImage` tells what the engine answered for `lastName`. `moves` is `true` if there is a `lastName` and the selected name is different.
2. `first_start` and `restart_by_person` give `currentName`, with each value of `newerImages` and of `lastImage`. `other_start` with `newerImages` `true` also gives `currentName`.
3. `other_start` with `newerImages` `false` gives `lastName` if `lastImage` is `present`. Without a `lastName`, treat `lastImage` as `absent`.
4. For `absent`, give `failure("last_image_absent", "The image of the last start is not on the host. Run \"mindhead restart <workspace>\" to move the workspace to the current image.")`.
5. For `not_known`, give `failure("last_image_not_known", "The host did not tell if the image of the last start is there. Examine the host, then start the workspace again.")`. This message does not offer the move.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-27: a start uses the current image if the project permits it` | `src/controller/images/select-image.test.ts` | `other_start`, `newerImages` `true`, `currentName` `b` and `lastName` `a` give `{ name: "b", moves: true }`. |
| `IMG-48: a start keeps the last image if the project does not permit it` | same | The same with `newerImages` `false` and `present` gives `{ name: "a", moves: false }`. |
| `IMG-49: an absent last image refuses the start and offers the move` | same | With `absent` and the workspace `shop`, the reason is `last_image_absent`, and `message` contains `mindhead restart shop`. |
| `IMG-50: the first start and a restart of a person use the current image` | same | For the two kinds, each value of `newerImages` and each value of `lastImage` (12 cases), `name` is `b`. |
| `ENG-10: an image that is not known is not absent` | same | With `not_known`, the reason is `last_image_not_known`, and `message` does not contain `mindhead restart`. |

**Acceptance**

```sh
bun test src/controller/images/select-image.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function has no parameter for the state of the agent: a start occurs only for a workspace that does not run.
- [ ] The function ends with `assertNever` for a new value of `StartKind`.

**Out of scope.** A pinned harness version and a version that the host cannot install: HRN-25 and HRN-30 select the version before this function (M3-S6).

### M1-S4-T08 Mark an old image and permit a move

- Size: medium
- Depends on: M1-S4-T07
- Implements: IMG-32, IMG-33, IMG-51, IMG-52
- Read: docs/specs/hosts/images.md section 4.6
- Files: create `src/controller/images/move.ts`; create `src/controller/images/move.test.ts`; create `src/shared/move-view.ts`; create `src/shared/move-view.test.ts`
- Gives:
  - `imageAge` in `src/controller/images/move.ts`: `imageAge(usedName: string | undefined, currentName: string, at: number): Known<"current" | "older">`
  - `AgentActivity` in `src/controller/images/move.ts`: `type AgentActivity = "working" | "waiting" | "idle" | "ended" | "not_known"`
  - `mayMoveWithoutCommand` in `src/controller/images/move.ts`: `mayMoveWithoutCommand(input: { newerImages: boolean; age: Known<"current" | "older">; activity: AgentActivity }): Outcome<true, "not_permitted_by_project" | "no_newer_image" | "agent_works" | "not_known">`
  - `MoveView` in `src/shared/move-view.ts`: `type MoveView = { workspace: string; processes: Known<{ name: string; terminal?: string }[]> }`
  - `moveQuestion` in `src/shared/move-view.ts`: `moveQuestion(view: MoveView): string[]`
  - `olderImageLine` in `src/shared/move-view.ts`: `olderImageLine(workspace: string): string`
- Uses:
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)

**Goal.** The controller knows if a workspace has an old image, and permits a move without a command only when no work can be lost.

**Steps**
1. In `move.ts`, export `imageAge`. The same name gives `known("current", at)`, a different one `known("older", at)`. An absent `usedName` gives `notKnown("the image of the workspace is not known")`.
2. Export `AgentActivity`. M5-S7 maps the agent states of Agent status to it.
3. Export `mayMoveWithoutCommand`. Examine in this sequence: `newerImages` `false` gives `not_permitted_by_project`; an age that is not known gives `not_known`; the age `current` gives `no_newer_image`.
4. Then examine `activity` in a `switch` with a case for each value: `working` and `waiting` give `agent_works`, `not_known` gives `not_known`, `idle` and `ended` give `success(true)`. The default case is `assertNever`. The message of each `failure` is its reason with spaces in the place of `_`.
5. In `move-view.ts`, export `moveQuestion` (texts: addition to the specification). The first line is `A move of <workspace> ends these processes:`. Then each process has one line `- <name>`, or `- <name> (terminal <terminal>)`. An empty list gives `A move of <workspace> ends no process.` as the first line. The last line is `Move <workspace> to the current image?`.
6. For processes that are not known, the first line is `processes: not known: <cause>`, and the second one is `A move ends all processes of <workspace>.`. The last line stays.
7. Export `olderImageLine`: `<workspace> uses an older image. Run "mindhead restart <workspace>" to move it.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-33: a workspace with an older image is marked` | `src/controller/images/move.test.ts` | `imageAge("a", "b", 5)` has the value `older` and `at` 5, `imageAge("b", "b", 5)` has `current`, and `imageAge(undefined, "b", 5)` has `known: false`. |
| `IMG-51: no move starts during the work of an agent` | same | With `newerImages` `true` and the age `older`: `working` and `waiting` give `agent_works`, `not_known` gives `not_known`, `idle` and `ended` give `success`. |
| `IMG-52: a project that does not permit newer images gets no move` | same | With `newerImages` `false`, the age `older` and `idle`, the reason is `not_permitted_by_project`. |
| `IMG-32: the client names the processes that a move ends` | `src/shared/move-view.test.ts` | For `shop` with the processes `node server.js` and `bash` in the terminal `t2`, the lines are the four texts of step 5. With `notKnown("time limit")`, the first line is `processes: not known: time limit`. |
| `IMG-33: the client offers the move` | same | `olderImageLine("shop")` is `shop uses an older image. Run "mindhead restart shop" to move it.`. |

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
- Secondary: HST-1
- Read: docs/specs/hosts/hosts.md section 4.11
- Files: create `src/testing/record-examples.ts`; create `src/controller/hosts/host-removal.ts`; create `src/controller/hosts/host-removal.test.ts`
- Gives:
  - `exampleProject` in `src/testing/record-examples.ts`: `exampleProject(change?: Partial<ProjectRecord>): ProjectRecord`
  - `exampleWorkspace` in `src/testing/record-examples.ts`: `exampleWorkspace(change?: Partial<WorkspaceRecord>): WorkspaceRecord`
  - `HostUse` in `src/controller/hosts/host-removal.ts`: `type HostUse = { workspaces: { name: string; archived: boolean }[]; projects: { name: string }[]; badRecords: { kind: "workspace" | "project"; key: string }[] }`
  - `RemovalRefusal` in `src/controller/hosts/host-removal.ts`: `type RemovalRefusal = "local_host" | "has_workspaces" | "used_by_projects"`
  - `readHostUse` in `src/controller/hosts/host-removal.ts`: `readHostUse(store: Store, hostId: string): HostUse`
  - `mayRemoveHost` in `src/controller/hosts/host-removal.ts`: `mayRemoveHost(hostId: string, use: HostUse): Outcome<true, RemovalRefusal>`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `BadRecord` in `src/controller/store/load-records.ts`: `type BadRecord = { kind: string; parts: readonly string[] | null; key: string; cause: string }` (M0-S2-T10)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `LOCAL_HOST_ID` in `src/controller/hosts/host-records.ts`: `const LOCAL_HOST_ID = "local"` (M1-S2-T01)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The record of a host stays until no workspace and no project needs it, and the person gets the names.

**Steps**
1. In `record-examples.ts`, export `exampleProject` and `exampleWorkspace`. Each one gives a record that its schema accepts, with a fixed value for each necessary field, and with the fields of `change` on top. The state of the workspace is `stopped`. The tests write the records with `store.transact`.
2. In `host-removal.ts`, export `HostUse` and `readHostUse`. `workspaces` has each record of `store.list(workspaceKind)` whose `hostId` is this host, also with `archived` `true`. `projects` has each record of `store.list(projectKind)` whose `settings.host` is this host.
3. `badRecords` has each entry of `store.badRecords()` of the kind `workspace` or `project`. The controller cannot read which host such a record names, thus each one counts as a use of each host (addition to the specification).
4. Export the pure function `mayRemoveHost`. `LOCAL_HOST_ID` gives `failure("local_host", "The local host always stays.")`.
5. A workspace, or a bad record of the kind `workspace`, gives `has_workspaces` with the message `The host has these workspaces: <names>.`. The names have `, ` between them. An archived one has ` (archived)` after its name, and a bad record has the text `<key> (record not readable)`.
6. Then a project, or a bad record of the kind `project`, gives `used_by_projects` with the message `These projects use the host: <names>. Run "mindhead project set <project> --host <other host>" for each one.`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-49: a host with workspaces stays, also with an archived one` | `src/controller/hosts/host-removal.test.ts` | A real store has the workspaces `shop` and `old` (`archived: true`) of the host `aaaaaaaaaa`. The reason is `has_workspaces` with the text `The host has these workspaces: shop, old (archived).` For the host `bbbbbbbbbb` the result is `success`. |
| `HST-50: a host that a project uses stays` | same | A project `web` with `settings.host` `aaaaaaaaaa` gives `used_by_projects` with a text that starts with `These projects use the host: web. `. |
| `HST-49: a bad record counts as a use` | same | The test closes the store, writes the value `{}` into a workspace row with `bun:sqlite`, and opens the store again. `mayRemoveHost` for `bbbbbbbbbb` gives `has_workspaces` with the text `The host has these workspaces: <key of the row> (record not readable).` |
| `HST-1: the local host stays` | same | `mayRemoveHost("local", { workspaces: [], projects: [], badRecords: [] })` gives `local_host`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readHostUse` reads records and changes none.
- [ ] A host with workspaces and with projects gives `has_workspaces` first.

### M1-S4-T10 Delete the images and volumes of a removed host

- Size: medium
- Depends on: M1-S4-T02, M1-S4-T09
- Implements: HST-58, HST-59
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/interfaces/data-model.md table 12
- Files: create `src/shared/host-removal-view.ts`; create `src/controller/hosts/host-cleanup.ts`; create `src/controller/hosts/host-cleanup.test.ts`; create `tests/e2e/host-removal.test.ts`
- Gives:
  - `HostObjectEnd` in `src/shared/host-removal-view.ts`: `type HostObjectEnd = { object: string; kind: "image" | "volume"; result: "removed" | "stays"; cause?: string }`
  - `cleanHost` in `src/controller/hosts/host-cleanup.ts`: `cleanHost(engine: EngineAccess, projectIds: ReadonlySet<string>, onlyImages?: ReadonlySet<string>): Promise<HostObjectEnd[]>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `selectOldImages` in `src/controller/images/prune.ts`: `selectOldImages(images: readonly MindheadImage[], keep: KeepRules): MindheadImage[]` (M1-S4-T02)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** Before the controller forgets an online host, it deletes its images and its repository volumes there, and nothing of a different controller.

**Steps**
1. In `host-removal-view.ts`, export the type `HostObjectEnd`. In `host-cleanup.ts`, export `cleanHost`. `projectIds` has the identifiers of all projects of the store. `onlyImages` is for tests: with it, `cleanHost` removes only images with a name of this set.
2. List the volumes with `volume ls --quiet --filter label=mindhead.managed=1` through `readEngine`, and read each one with `inspectObject`. Take a volume only if its name is `mindhead-repo-<id>`, its label `mindhead.project` is the same `<id>`, and `projectIds` has `<id>`. The volume `mindhead-host` is thus never taken.
3. Remove each taken volume with `removeObject`. The engine refuses the removal of a volume that a container uses.
4. Then list the images with `listMindheadImages`. An image with an entry in `usedBy` gets `stays` with the cause `a container uses it`, and no command.
5. Remove the other images one after the other with `removeObject`, in the sequence of `selectOldImages(images, { currentNames: new Set(), lastGood: new Map(), keptVersions: new Map() })`. `object` is the first name, or the identifier.
6. `success` gives `removed`. A `failure` and an `unknown` give `stays`; `cause` is `message`, then `: ` and `externalText` if there is one.
7. If a list of step 2 or step 4 is `failure` or `unknown`, continue with the other one. Add one entry with the object `repository volumes` and the kind `volume`, or `images of Mindhead` and the kind `image`, with `stays` and the cause. If one volume is not known, add it with `stays` in the same way.
8. In the end-to-end test, make for each of two controllers one volume `mindhead-repo-<id>` with the two labels, and one `helper` image with a label `mindhead.test` of its own. A container of the second one uses its volume and its image. Call `cleanHost` with the first `<id>` and the two image names as `onlyImages`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-58: the images and the repository volumes go away` | `src/controller/hosts/host-cleanup.test.ts` | The fake engine has two repository volumes of `projectIds` and three images without a use. `calls()` has two `volume rm` and three `rmi`, and the result has five entries with `removed`. |
| `HST-59: a volume of an unknown project stays` | same | `mindhead-repo-ffffffffff` with a project that is not in `projectIds`, and `mindhead-repo-aaaaaaaaaa` with the label `mindhead.project=bbbbbbbbbb`, are in no `volume rm`. |
| `HST-59: an image that a container uses stays` | same | The entry of the image has `stays` and the cause `a container uses it`. `calls()` has no `rmi`, `-f` or `--force`. |
| `HST-58: a list without an answer is told` | same | `volume ls` answers `Cannot connect to the Docker daemon` with exit code 1. The images are removed, and one entry has the object `repository volumes`, `stays`, and a cause that contains `no connection to the engine service`. |
| `HST-58 HST-59: two controllers on one engine` | `tests/e2e/host-removal.test.ts` | After `cleanHost` for the first controller, its volume and its image are absent. The volume, the container and the image of the second one, and the volume `mindhead-host` if it was there before, are there. |

**Acceptance**

```sh
bun test src/controller/hosts/host-cleanup.test.ts
bun test tests/e2e/host-removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command of `cleanHost` has a force option.
- [ ] The end-to-end test removes the objects of the second controller in `afterAll`.

**Common mistakes.** The end-to-end test runs on an engine with the images of the product. Never call `cleanHost` there without `onlyImages`.

### M1-S4-T11 Remove a host and show what stays

- Size: medium
- Depends on: M1-S4-T03, M1-S4-T06, M1-S4-T08, M1-S4-T10
- Implements: HST-60
- Secondary: HST-49
- Read: docs/specs/hosts/hosts.md section 4.11
- Files: change `src/shared/host-removal-view.ts`; create `src/shared/host-removal-view.test.ts`; change `src/controller/hosts/host-service.ts`; change `src/controller/hosts/host-service.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `hostRemovalLines` in `src/shared/host-removal-view.ts`: `hostRemovalLines(hostName: string, ends: readonly HostObjectEnd[]): string[]`
  - `HostServiceDeps.store` in `src/controller/hosts/host-service.ts`: `store: Store`
  - `HostService.remove` in `src/controller/hosts/host-service.ts`: `remove(hostId: string): Promise<Outcome<{ stays: HostObjectEnd[] }, RemovalRefusal | "not_found" | "not_saved">>`
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks, view and remove have their own member signatures`
- Uses:
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost; problems: Problems; countRunning: (hostId: string) => number }): HostService` (M1-S2-T14)
  - `HostObjectEnd` in `src/shared/host-removal-view.ts`: `type HostObjectEnd = { object: string; kind: "image" | "volume"; result: "removed" | "stays"; cause?: string }` (M1-S4-T10)
  - `cleanHost` in `src/controller/hosts/host-cleanup.ts`: `cleanHost(engine: EngineAccess, projectIds: ReadonlySet<string>, onlyImages?: ReadonlySet<string>): Promise<HostObjectEnd[]>` (M1-S4-T10)
  - `readHostUse` in `src/controller/hosts/host-removal.ts`: `readHostUse(store: Store, hostId: string): HostUse` (M1-S4-T09)
  - `mayRemoveHost` in `src/controller/hosts/host-removal.ts`: `mayRemoveHost(hostId: string, use: HostUse): Outcome<true, RemovalRefusal>` (M1-S4-T09)
  - `RemovalRefusal` in `src/controller/hosts/host-removal.ts`: `type RemovalRefusal = "local_host" | "has_workspaces" | "used_by_projects"` (M1-S4-T09)
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks and view have their own member signatures` (M1-S2-T13)
  - `HostServiceDeps` in `src/controller/hosts/host-service.ts`: `type HostServiceDeps = { records: HostRecords; clock: Clock; ids: IdSource; accessOf: (host: HostRecord) => Outcome<HostAccess, "not_supported">; countWorkspaces: (hostId: string) => number; canRead: (path: string) => boolean }` (M1-S2-T08)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `removeHostRecords` in `src/controller/data-model/remove-others.ts`: `removeHostRecords(store: Store, hostId: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "in_use">>` (M0-S3-T09b)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** The removal of a host ends its checks and its record, and the person gets each object that stays there with the cause.

**Steps**
1. Add the field `store` to `HostServiceDeps`. Give it in `start-controller.ts` at the call of `createHostService`, and in each test of the file. Add the method `remove` to `HostService`. An unknown identifier gives `failure("not_found", "The host is not in the store.")`.
2. `remove` first calls `readHostUse` and `mayRemoveHost`. A refusal goes back to the caller: it sends no command and changes nothing.
3. If the state of the host is `online`, call `cleanHost` with the access of its stored engine (`accessOf(host)`, then `programs[engine]`) and the identifiers of all records of `projectKind`. `stays` has its entries with the result `stays`.
4. For each other state, send no command. `stays` has one entry for each project, with the object `mindhead-repo-<id>` and the kind `volume`, and one with the object `images of Mindhead` and the kind `image`. The cause of each one is `the host is offline`.
5. Then stop the checks of this host and call `removeHostRecords`. The record goes away also if objects stay. If this change is not `success`, start the checks again and give `failure("not_saved", <its message>)`.
6. In `host-removal-view.ts`, export `hostRemovalLines` (texts: addition to the specification). Each entry with `stays` gives `stays on <hostName>: <kind> <object>: <cause>`, with the cause through `stripControlCharacters(outsideText(cause, "service"))` and in one line. Without such an entry, the one line is `<hostName> has no object of this controller`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-60: a volume that the engine does not remove is shown` | `src/controller/hosts/host-service.test.ts` | The fake engine refuses `volume rm` with `volume is being used`. The host record is absent after `remove`, and `stays` has the name of the volume and a cause that contains `volume is being used`. |
| `HST-60: an offline host shows each object that the controller knows` | same | An `offline` host and two projects in the store give three entries with the cause `the host is offline`. `calls()` of the fake engine is the same before and after `remove`. |
| `HST-49: a refused removal changes nothing` | same | A host with one workspace gives `has_workspaces`. Its record is there, `calls()` has no `rm` and no `rmi`, and after `advance(45000)` of the `TestClock` the host gets one more check. |
| `HST-60: the lines name the object, the host and the cause` | `src/shared/host-removal-view.test.ts` | One volume `v` with `stays` and the cause `c` on the host `h` gives `["stays on h: volume v: c"]`. An empty list gives `["h has no object of this controller"]`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-service.test.ts src/shared/host-removal-view.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After `remove`, no timer of the host is active: `advance(45000)` sends no command for it.
- [ ] The local host cannot be removed through `HostService.remove`.

**Out of scope.** The command `mindhead host rm` (M3-S15).

### M1-S4-T11b Add the demonstration of the custom image

- Size: small
- Depends on: M1-S4-T11
- Implements: none
- Read: docs/specs/hosts/images.md sections 4.3 and 4.6
- Files: create `scripts/dev/demo-m1-s4.ts`
- Gives: none
- Uses:
  - `requestCustomImage` in `src/controller/images/custom-image.ts`: `requestCustomImage(engine: EngineAccess, name: string, clock: Clock, signal?: AbortSignal): Promise<Outcome<StoredCustomImage, EngineRefusal | "no_digest">>` (M1-S4-T04)
  - `customImageLine` in `src/shared/custom-image.ts`: `customImageLine(image: StoredCustomImage): string` (M1-S4-T04)
  - `startContainerRegistry` in `src/testing/container-registry.ts`: `startContainerRegistry(): Promise<ContainerRegistry>` (M1-S3-T07)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `customWorkspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `customWorkspaceImageDefinition(from: string, base: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S4-T05)
  - `selectImage` in `src/controller/images/select-image.ts`: `selectImage(question: ImageQuestion): Outcome<SelectedImage, "last_image_absent" | "last_image_not_known">` (M1-S4-T07)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One script shows the custom image and the selection of an image with `podman` on this machine.

**Steps**
1. The engine access is `{ kind: "podman", program: "podman", route: { kind: "local", env: registry.engineEnvironment() }, clock: systemClock }`. The settings are `DEFAULT_OS_IMAGE`, the registry `https://registry.npmjs.org`, no certificates and the processor type of this machine.
2. Step 1 pushes an image `demo` with the tag `1` and one text file to `startContainerRegistry`, calls `requestCustomImage` and prints `customImageLine`.
3. Step 2 makes the images of the product with `ensureWorkspaceImages`. Then it builds `customWorkspaceImageDefinition` from `DEFAULT_OS_IMAGE` and the base image, with the added label `mindhead.demo` = `1`, through `ensure` of the same builder, and prints its name.
4. Step 3 calls `selectImage` for `other_start`, the current name `new`, the last name `old` and `present`, with `newerImages` `true` and then `false`. It prints `on: <name>` and `off: <name>`.
5. The script prints `STEP <n> OK: <text>` after each step. At the first step that fails, it prints `STEP <n> FAILED: <cause>`, removes its objects and exits with 1.

**Tests**

(none)

**Acceptance**

```sh
bun scripts/dev/demo-m1-s4.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 3 OK`; exit code 0.

**Done when**
- [ ] Step 1 prints a digest that starts with `sha256:`.
- [ ] Step 3 prints `on: new` and `off: old`.

### M1-S4-T11c Add the removal to the demonstration

- Size: small
- Depends on: M1-S4-T11b
- Implements: none
- Read: docs/specs/hosts/hosts.md section 4.11
- Files: change `scripts/dev/demo-m1-s4.ts`
- Gives: none
- Uses:
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `pruneImages` in `src/controller/images/prune.ts`: `pruneImages(engine: EngineAccess, keep: KeepRules): Promise<Outcome<PruneResult, EngineRefusal>>` (M1-S4-T02)
  - `pruneLines` in `src/shared/prune-view.ts`: `pruneLines(hostName: string, result: PruneResult): string[]` (M1-S4-T03)
  - `cleanHost` in `src/controller/hosts/host-cleanup.ts`: `cleanHost(engine: EngineAccess, projectIds: ReadonlySet<string>, onlyImages?: ReadonlySet<string>): Promise<HostObjectEnd[]>` (M1-S4-T10)
  - `hostRemovalLines` in `src/shared/host-removal-view.ts`: `hostRemovalLines(hostName: string, ends: readonly HostObjectEnd[]): string[]` (M1-S4-T11)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)

**Goal.** The same script shows what the removal of old images and the cleanup of a host do.

**Steps**
1. Step 4 calls `pruneImages`. `currentNames` has each name of `listMindheadImages` except the custom workspace image of step 2, and the two maps are empty. It prints `pruneLines("This machine", ...)`.
2. Step 5 creates the volume `mindhead-repo-<id>` with the labels `mindhead.managed=1` and `mindhead.project=<id>`, for a random `<id>` of 10 hexadecimal digits, and a container from the workspace image that uses this volume.
3. It calls `cleanHost` with this `<id>` and an empty set as `onlyImages`, and prints `hostRemovalLines("demo host", ...)`. Then it removes the container and the volume with `removeObject`.
4. The script removes the image of step 1. The last line is `M1-S4 DEMO PASSED`.

**Tests**

(none)

**Acceptance**

```sh
bun scripts/dev/demo-m1-s4.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK`, then the last line `M1-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] Step 4 prints a line that starts with `removed workspace localhost/mindhead/workspace:`.
- [ ] Step 5 prints one line that starts with `stays on demo host: volume mindhead-repo-`.
- [ ] The images of the product stay on the machine.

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
| HST-49 to HST-50 | M1-S4-T09 | M3-S2, M3-S15 |
| HST-58 | M1-S4-T10 | M3-S16 |
| HST-59 | M1-S4-T10 | none |
| HST-60 | M1-S4-T11 | M3-S15 |
| IMG-8 | M1-S4-T06 | M2-S11 |
| IMG-9 | M1-S4-T05b | none |
| IMG-10 | M1-S4-T05 | none |
| IMG-11 | M1-S4-T05b | none |
| IMG-12 | M1-S4-T04 | none |
| IMG-13 | M1-S4-T04 | M3-S15, M4-S12 |
| IMG-14 | M1-S4-T04 | M1-S5 |
| IMG-27 | M1-S4-T07 | M2-S8 |
| IMG-32 | M1-S4-T08 | M3-S15 |
| IMG-33 | M1-S4-T08 | M3-S15, M4-S12 |
| IMG-34 | M1-S4-T02 | M3-S16, M6-S4 |
| IMG-35 | M1-S4-T02 | none |
| IMG-36 | M1-S4-T02 | M3-S16 |
| IMG-37 | M1-S4-T01 | none |
| IMG-38 | M1-S4-T03 | M6-S4 |
| IMG-46 | M1-S4-T04 | M3-S16 |
| IMG-47 | M1-S4-T04 | M2-S11 |
| IMG-48 to IMG-50 | M1-S4-T07 | M2-S8 |
| IMG-51 to IMG-52 | M1-S4-T08 | M5-S7 |
