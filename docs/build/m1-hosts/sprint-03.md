# M1-S3 Image build

Milestone: M1 hosts
Sprint: M1-S3
Depends on: M1-S2
Requirements: IMG 1-7, 15-26, 39-45; TST 30-31, 47, 51, 59-60
Specifications: docs/specs/hosts/images.md, docs/specs/quality/testing.md
Tasks: 18
New dependencies: none

## Goal

The controller builds the base image, the helper image and the workspace image on the host, through the standard input of the engine.
Each download is pinned and checked, an image is named by its contents, and a build that fails tells its cause.

## Prerequisites

```sh
bun run check
bun run test:e2e
openssl version
podman run --rm docker.io/library/ubuntu:26.04 cat /etc/os-release
```

Expected: exit code 0 for the first two commands; an OpenSSL version; `ID=ubuntu` in the last output.

The build of the base image needs a connection to the container registry of Ubuntu, to the package server of Ubuntu and to the package registry.
All tests of a refused or damaged download use the stand-in servers of M1-S3-T06 and M1-S3-T07.
The base image is about 1 gigabyte: the machine needs 10 gigabytes of free space.

## Deliveries

- D1: The image definitions in `images/` build on the local host through standard input of the engine, TRN-6 (M1-S3-T01, M1-S3-T11, M1-S3-T11b, M1-S3-T12, M1-S3-T12b).
- D2: Each download in an image definition has a pinned version and an integrity check, and a wrong hash stops the build, TST-30, TST-31, TST-47, TST-51, TST-59 and TST-60 (M1-S3-T02, M1-S3-T07, M1-S3-T08, M1-S3-T10, M1-S3-T11, M1-S3-T11b).
- D3: An image gets its name and labels from its contents, and a second build with the same inputs reuses it, IMG-20 to IMG-26 (M1-S3-T03, M1-S3-T04, M1-S3-T05).
- D4: A failed build gives failure or not known with the cause, and leaves no image in use, IMG-39 to IMG-43 (M1-S3-T04, M1-S3-T14, M1-S3-T15, M1-S3-T15b).
- D5: No secret goes into an image, a label, a build argument or the history of an image (M1-S3-T13).

## Tasks

### M1-S3-T01 Build one image from an image definition

- Size: medium
- Depends on: none
- Implements: IMG-22
- Read: docs/specs/hosts/images.md section 4.1; docs/specs/interfaces/data-model.md table 11 rows `mindhead.managed` and `mindhead.image`; docs/build/conventions.md section 2 row "Images"
- Files: create `images/helper/Containerfile`; create `src/shared/image-type.ts`; create `src/controller/images/image-modules.d.ts`; create `src/controller/images/image-files.ts`; create `src/controller/images/build.ts`; create `src/controller/images/build.test.ts`; create `tests/e2e/images.test.ts`
- Gives:
  - `ImageType` in `src/shared/image-type.ts`: `type ImageType = "base" | "harness" | "workspace" | "helper" | "engine"`
  - `HELPER_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const HELPER_CONTAINERFILE: string`
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }`
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineCall` in `src/controller/engine-results/engine.ts`: `type EngineCall = { args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; timeLimitMs?: number; onOutput?: HostCommand["onOutput"] }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `MadeObject` in `src/controller/engine-results/make-object.ts`: `type MadeObject = { data: ObjectData; made: boolean }` (M1-S1-T10)
  - `ensureObject` in `src/controller/engine-results/make-object.ts`: `ensureObject(engine: EngineAccess, make: MakeObject): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S1-T10)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `makeTar` in `src/shared/tar.ts`: `makeTar(files: readonly { path: string; mode: number; contents: Uint8Array }[]): Uint8Array` (M1-S1-T13)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `FakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `interface FakeEngine { readonly program: string; setRules(rules: FakeRule[]): void; calls(): { argv: string[]; stdin: string }[]; remove(): void }` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** One function sends an image definition to the engine of a host and gives the image. This is the thin path that the other cards make wider.

**Steps**
1. Create `images/helper/Containerfile` with the three lines `ARG FROM_IMAGE`, `FROM ${FROM_IMAGE}` and `USER 59000:59000`. M1-S3-T12b adds the programs.
2. In `image-modules.d.ts`, declare the modules `*Containerfile` and `*.sh`, each with the body `const text: string; export { text as default };`.
3. In `image-files.ts`, import `images/helper/Containerfile` with the import attribute `with { type: "text" }` and export it as `HELPER_CONTAINERFILE`. Each later card adds its files of `images/` here in the same way. No other file imports from `images/`, except the one that reads the pins (M1-S3-T02).
4. In `image-type.ts`, export `ImageType`. In `build.ts`, export `ImageDefinition`. One of its `files` has the path `Dockerfile`: engines read this name from an archive.
5. Export `buildImage`. It calls `ensureObject` with the object `{ kind: "image", name }`, with `stdin` from `makeTar(definition.files)`, with the `signal` and the `onOutput` of `call`, and with an `isOurs` that is `true` only if the label `mindhead.image` is `definition.type`.
6. The arguments are `build`, `--tag`, the name, then `--label <name>=<value>` for `mindhead.managed=1`, `mindhead.image=<type>` and each of `labels`, then `--build-arg <name>=<value>` for each of `args`, then `--network <network>` if the definition has a `network`, then `-` as the last one. For the kind `docker`, add `--progress=plain` after `build`.
7. In the end-to-end test, build a `helper` definition whose `Dockerfile` is `HELPER_CONTAINERFILE` and whose `FROM_IMAGE` is `docker.io/library/ubuntu:26.04`, with the name `localhost/mindhead-test-<target.runId>:helper`. Remove the image with `removeObject` in `afterAll`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-22: a build goes to the engine of the host as one command` | `src/controller/images/build.test.ts` | The fake engine answers the first `image inspect` with exit code 125 and `Error: x: image not known`, `build` with exit code 0 and the second `image inspect` with the image. `calls()` has these three commands in this sequence. The arguments of `build` have `mindhead.managed=1` and `mindhead.image=helper` after `--label`, `FROM_IMAGE=x` after `--build-arg`, and `-` at the end. Its input contains the bytes `Dockerfile` and `ustar`. |
| `IMG-22: no command gets or sends a Mindhead image` | same | After the same build, no entry of `calls()` has the word `pull` or `push`. |
| `IMG-22: the image is on the host with its labels` | `tests/e2e/images.test.ts` | `inspectObject` gives `found: true`, the label `mindhead.managed` is `1` and `mindhead.image` is `helper`. `Config.User` of `raw` is `59000:59000`. |

**Acceptance**

```sh
bun test src/controller/images/build.test.ts
bun test tests/e2e/images.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `podman images --filter label=mindhead.managed=1` does not list the image of the test after the test.
- [ ] The text of an image definition is in `images/`, not in a TypeScript text.

**Common mistakes.** Do not write the archive to a file. Do not name the definition file `Containerfile` in the archive. Do not name the declaration file `image-files.d.ts`: the type check ignores a `.d.ts` file with the same name as a `.ts` file.

### M1-S3-T02 Pin the operating system image and the downloads

- Size: medium
- Depends on: M1-S3-T01
- Implements: TST-59
- Secondary: TST-30
- Read: docs/specs/quality/testing.md section 4 "Downloads of the image builds"; docs/build/conventions.md section 6.7
- Files: create `src/testing/public-access.ts`; create `images/pins.json`; create `scripts/images/newest-pins.ts`; create `scripts/images/newest-pins.test.ts`; create `src/controller/images/pins.ts`; create `src/controller/images/pins.test.ts`; change `tests/e2e/images.test.ts`; change `tests/e2e/engine-input.test.ts`
- Gives:
  - `requirePublicAccess` in `src/testing/public-access.ts`: `requirePublicAccess(host: string, env: Record<string, string | undefined>): void`
  - `PinnedPackage` in `src/controller/images/pins.ts`: `type PinnedPackage = { name: string; integrity: string }`
  - `Pins` in `src/controller/images/pins.ts`: `type Pins = { osImage: { name: string; digest: string }; packages: { node: { version: string; x86_64: PinnedPackage; arm64: PinnedPackage }; bun: { version: string; x86_64: PinnedPackage; arm64: PinnedPackage }; npm: { version: string; name: string; integrity: string } } }`
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins`
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string`
  - `RegistryPackage` in `scripts/images/newest-pins.ts`: `type RegistryPackage = { versions: Record<string, { dist: { integrity: string } }> }`
  - `readImageDigest` in `scripts/images/newest-pins.ts`: `readImageDigest(repository: string, tag: string): Promise<Outcome<string, "no_digest">>`
  - `images/pins.json`: `pinned download versions, digests and integrity values by processor`
  - `scripts/images/newest-pins.ts`: `bun scripts/images/newest-pins.ts --write`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)

**Goal.** One file has the digest of Ubuntu and the exact versions and hashes of Node, Bun and npm, and a tool finds the newest values.

**Steps**
1. In `public-access.ts`, export `requirePublicAccess`. If `env.MINDHEAD_ALLOW_PUBLIC` is not `1`, it writes `Set MINDHEAD_ALLOW_PUBLIC=1 to contact <host>.` to standard error and calls `process.exit(1)`.
2. In `pins.ts`, export the `zod` schema `pinsSchema` for the type `Pins`. A digest matches `^sha256:[0-9a-f]{64}$`, an `integrity` matches `^sha512-[A-Za-z0-9+/]{86}==$`, and a version matches `^\d+\.\d+\.\d+$`. Export `PINS`, the contents of `images/pins.json` after this schema, and `DEFAULT_OS_IMAGE`, the text `<name>@<digest>`.
3. In `newest-pins.ts`, export the pure function `makePins(digest: string, packages: Record<string, RegistryPackage>): Pins`. The packages are `node-linux-x64`, `node-linux-arm64`, `@oven/bun-linux-x64`, `@oven/bun-linux-aarch64` and `npm`. The name of the operating system image is `docker.io/library/ubuntu`. Import the type `Pins` with `import type`.
4. The version of a package is its highest version without a hyphen, compared by its three numbers. For Node, it is the highest one with an even main number. The version of Node and of Bun must be in the packages of the two processor types. Do not use the tag `latest`: for Node it names a version before a release.
5. Export `readImageDigest`. It gets an anonymous token from `https://auth.docker.io/token?service=registry.docker.io&scope=repository:<repository>:pull`, then sends `HEAD https://registry-1.docker.io/v2/<repository>/manifests/<tag>` with `Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json`. The digest is the header `docker-content-digest`.
6. The main part (`if (import.meta.main)`) calls `requirePublicAccess("registry.npmjs.org", process.env)` first. It reads `https://registry.npmjs.org/<package>` for the five packages and the digest of `library/ubuntu` with the tag `26.04`. It prints the new `pins.json`; with `--write` it writes the file and prints nothing.
7. Run `MINDHEAD_ALLOW_PUBLIC=1 bun scripts/images/newest-pins.ts --write` one time. It makes `images/pins.json`.
8. In the two end-to-end files, replace `docker.io/library/ubuntu:26.04` by `DEFAULT_OS_IMAGE`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-59: the default operating system image has a digest` | `src/controller/images/pins.test.ts` | `DEFAULT_OS_IMAGE` matches `^docker\.io/library/ubuntu@sha256:[0-9a-f]{64}$`. |
| `TST-30: each package has an exact version and a hash` | same | `pinsSchema.safeParse` accepts `PINS`. With `npm.version` set to `^1.2.3`, then to `latest`, and with `npm.integrity` set to `sha1-abc=`, `success` is `false`. |
| `TST-59: the newest values come from the answers of the registries` | `scripts/images/newest-pins.test.ts` | The input of the test has Node 24.1.0, 24.2.0, 25.0.0 and 26.0.0-rc.1, Bun 1.9.0 and 1.10.0, and npm 11.0.0. `makePins` gives Node `24.2.0`, Bun `1.10.0`, npm `11.0.0`, the integrity value of each one, and the digest of the input. |
| `TST-59: the tool contacts a server only with permission` | same | `runProgram` with `bun scripts/images/newest-pins.ts` and `MINDHEAD_ALLOW_PUBLIC` empty exits with 1, and standard error is `Set MINDHEAD_ALLOW_PUBLIC=1 to contact registry.npmjs.org.`. |

**Acceptance**

```sh
bun test src/controller/images/pins.test.ts scripts/images/newest-pins.test.ts
MINDHEAD_ALLOW_PUBLIC=1 bun scripts/images/newest-pins.ts | head -2
bun test tests/e2e/images.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; the lines `{` and `  "osImage": {`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test contacts a registry: `newest-pins.test.ts` calls `makePins`, and the program only without the permission.
- [ ] The digest is that of the image index, which has the two processor types.

**Common mistakes.** `podman image inspect` can give the digest of one platform. Use only the header of the registry.

### M1-S3-T03 Name an image by its build inputs

- Size: small
- Depends on: M1-S3-T02
- Implements: IMG-20
- Read: docs/specs/hosts/images.md section 4.5
- Files: create `src/controller/images/image-name.ts`; create `src/controller/images/image-name.test.ts`
- Gives:
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string`
  - `isMindheadImageName` in `src/controller/images/image-name.ts`: `isMindheadImageName(text: string): boolean`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)

**Goal.** Two builds with the same inputs have the same name, and each change of an input gives a new name.

**Steps**
1. Export `imageName`. The result is `localhost/mindhead/<type>:<hash>`. The hash is the first 32 hexadecimal digits (addition to the specification) of the SHA-256 of one JSON text.
2. The JSON text is the list `[type, network or null, args, labels, files]`. `args` and `labels` are lists of the pairs `[name, value]` in the sequence of their names. `files` is a list of `[path, mode, <SHA-256 of the contents>]` in the sequence of their paths. Sort by code units (`<`), not with `localeCompare`.
3. Take the fields with `const { type, files, args, labels, network, ...rest } = definition;` and then `const complete: Record<string, never> = rest;`. The type check then fails for a new field that the hash does not have.
4. Export `isMindheadImageName`. It is `true` for the pattern `^localhost/mindhead/(base|harness|workspace|helper|engine):[0-9a-f]{32}$`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-20: each build input changes the name` | `src/controller/images/image-name.test.ts` | Start from one definition with one file, the arguments `OS_IMAGE`, `NODE_VERSION`, `REGISTRY` and `FROM_IMAGE`, one certificate file and a network. Change one at a time: a byte of the file, its mode, its path, each of the four arguments, a byte of the certificate, the network, a label and the type. All 12 names, with the first one, are different. |
| `IMG-20: the sequence of the inputs has no effect` | same | The same files, arguments and labels in the opposite sequence give the same name. |
| `IMG-20: the name has its form` | same | `isMindheadImageName(imageName(definition))` is `true`. It is `false` for `docker.io/mindhead/base:` and 32 digits, and for `localhost/mindhead/base:latest`. |

**Acceptance**

```sh
bun test src/controller/images/image-name.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function reads no time and no random value.
- [ ] The name of the operating system image, the versions, the package registry, the certificates and the digest of a custom image have no code of their own here: each is an argument or a file of the definition.

### M1-S3-T04 Reuse an image and build it one time for many callers

- Size: medium
- Depends on: M1-S3-T03
- Implements: IMG-21, IMG-23, IMG-24, IMG-43
- Read: docs/specs/hosts/images.md sections 4.5 and 4.6
- Files: create `src/controller/images/image-builder.ts`; create `src/controller/images/image-builder.test.ts`
- Gives:
  - `BuildRefusal` in `src/controller/images/image-builder.ts`: `type BuildRefusal = EngineRefusal | "not_ours"`
  - `ImageRequest` in `src/controller/images/image-builder.ts`: `type ImageRequest = { hostId: string; engine: EngineAccess; definition: ImageDefinition; signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }`
  - `BuiltImage` in `src/controller/images/image-builder.ts`: `type BuiltImage = { name: string; id: string; built: boolean }`
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<Outcome<BuiltImage, BuildRefusal>> }`
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineCall` in `src/controller/engine-results/engine.ts`: `type EngineCall = { args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; timeLimitMs?: number; onOutput?: HostCommand["onOutput"] }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `FakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `interface FakeEngine { readonly program: string; setRules(rules: FakeRule[]): void; calls(): { argv: string[]; stdin: string }[]; remove(): void }` (M1-S1-T05)

**Goal.** Two starts that need the same absent image cause one build, and the end of one start does not end the build of the other.

**Steps**
1. Export the types of `Gives` and `createImageBuilder`. `ensure` calls `buildImage` with `imageName(definition)`. That function reads the image first, thus an image that is on the host needs no build. `built` is the field `made` of its result.
2. Keep a `Map` of the builds in progress with the key `<hostId> <name>`. An entry has the promise, its own `AbortController`, and the list of the requests that wait. A second request with the same key joins the entry.
3. Give each piece of output to the `onOutput` of each request that waits at that time.
4. If the `signal` of one request aborts, that request gets `unknown("interrupted", CAUSE_TEXT.interrupted)` at once and leaves the entry. The other requests continue to wait.
5. If no request waits any more, delete the entry from the map, then abort its `AbortController`. A later request then starts with a new read.
6. Delete the entry when the build ends, with each result, in a `finally`. Do it only if the map still has this entry for the key. Keep no list of failed builds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-21: an image that is on the host needs no build` | `src/controller/images/image-builder.test.ts` | The fake engine answers `image inspect` with the image. `calls()` has no `build`, and `built` is `false`. |
| `IMG-23: two requests give one build` | same | Two calls of `ensure` without an `await` between them, for an absent image (`image inspect` exits with 125 and `Error: x: image not known`). `calls()` has one `build`, and the two results have the same `id`. |
| `IMG-24: the build continues for the second request` | same | `build` has the rule `hang`. After `calls()` has the `build`, the test aborts the first of two requests. Its result is `unknown` with `interrupted`. The second promise is still open after 200 ms of real time. |
| `IMG-23: the last request that ends also ends the build` | same | The same with an abort of the two requests. After at most 3000 ms of real time, no file `/proc/<pid>/cmdline` contains the directory of `FakeEngine.program`. |
| `IMG-43: a new request after a failed build starts a new build` | same | The first `build` exits with 125 and `invalid reference format`, the second one with 0. The first result is `failure`, the second one `success`, and `calls()` has two `build` commands. |

**Acceptance**

```sh
bun test src/controller/images/image-builder.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A failed build gives no name that a caller can use: only `success` has a `BuiltImage`.
- [ ] Requests for different hosts share nothing, because the key has the host.

**Common mistakes.** The test must abort the second request at its end, so that no process of the fake engine stays.

### M1-S3-T05 Limit the time of a build and of a download

- Size: small
- Depends on: M1-S3-T04
- Implements: IMG-25, IMG-26
- Read: docs/specs/hosts/engine-results.md section 5, the list after ENG-8
- Files: change `src/controller/images/build.ts`; create `src/controller/images/pull.ts`; create `src/controller/images/time-limits.test.ts`
- Gives:
  - `pullImage` in `src/controller/images/pull.ts`: `pullImage(engine: EngineAccess, reference: string, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<ObjectData, EngineRefusal>>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineCall` in `src/controller/engine-results/engine.ts`: `type EngineCall = { args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; timeLimitMs?: number; onOutput?: HostCommand["onOutput"] }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `FakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `interface FakeEngine { readonly program: string; setRules(rules: FakeRule[]): void; calls(): { argv: string[]; stdin: string }[]; remove(): void }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `FakeRule` in `src/testing/fake-engine/fake-engine.ts`: `type FakeRule = { match: readonly string[]; times?: number; answer: FakeAnswer }` (M1-S1-T05)
  - `FakeAnswer` in `src/testing/fake-engine/fake-engine.ts`: `type FakeAnswer = { stdout?: string; stderr?: string; exitCode?: number; hang?: true; cutStdoutAt?: number }` (M1-S1-T05)
  - `EngineObject` in `src/controller/engine-results/objects.ts`: `type EngineObject = { kind: ObjectKind; name: string }` (M1-S1-T08)

**Goal.** A build ends after 45 minutes and the download of an image after 30 minutes, with the result not known.

**Steps**
1. In `build.ts`, export `BUILD_TIME_LIMIT_MS = 2700000 // IMG-25`. In `buildImage`, add the field `timeLimitMs: BUILD_TIME_LIMIT_MS` to the object with `object` and `args` that it already gives to the function of M1-S1-T10.
2. In `pull.ts`, export `PULL_TIME_LIMIT_MS = 1800000 // IMG-26` and `pullImage`. A `reference` that does not match `^[a-z0-9][A-Za-z0-9._:/-]*@sha256:[0-9a-f]{64}$` throws a `Bug`: the caller made it.
3. `pullImage` first calls `inspectObject(engine, { kind: "image", name: reference })`. For `found: true`, give `success` with the `item` and send no `pull`. A `failure` or an `unknown` goes back to the caller unchanged, also without a `pull`.
4. For `found: false`, call `changeEngine(engine, { args: ["pull", reference], timeLimitMs: PULL_TIME_LIMIT_MS, signal, onOutput })` with the two fields of `call`, each one only if it is there. After each result, call `inspectObject` one time again. For `found: true`, give `success` with the `item`.
5. If the second read does not find the image and the `pull` was a `failure` or an `unknown`, give the result of the `pull`. If the `pull` was a `success`, also with `found: false` in it, give `unknown("bad_answer", "the engine does not have the image after the download")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-25: a build stops after 45 minutes` | `src/controller/images/time-limits.test.ts` | The engine is `{ kind: "podman", program: fake.program, route: { kind: "local" }, clock }` with a `TestClock` at 0. The rules are `{ match: ["image", "inspect"], answer: { stderr: "Error: x: image not known\n", exitCode: 125 } }` and `{ match: ["build"], answer: { hang: true } }`. Call `buildImage(engine, "mindhead-base:t", { type: "base", files: [], args: {}, labels: {} }, {})`. Read `calls()` each 10 ms of real time, at most 5000 ms, until one `argv` has `build`. After `advance(2699999)` and 50 ms of real time the promise is open. After `advance(1)` it gives `unknown` with `timeout`. The last call is `image inspect`. |
| `IMG-26: a download stops after 30 minutes` | same | The same with the rule `{ match: ["pull"], answer: { hang: true } }` and `pullImage(engine, reference, {})`, whose `reference` is `docker.io/a/b@sha256:` and 64 times `1`: open after `advance(1799999)`, `unknown` with `timeout` after `advance(1)`. |
| `IMG-26: a download that is not necessary is not sent` | same | `image inspect` answers with `stdout` `[{"Id":"sha256:1","RepoTags":["docker.io/a/b:1"],"Config":{"Labels":{}}}]` and exit code 0: the result is `success`, and `calls()` has no `pull`. With `stderr` `xyz` and exit code 125, `calls()` has no `pull`, and the result is `unknown` with `error_text_not_known`. |

**Acceptance**

```sh
bun test src/controller/images/time-limits.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `BUILD_TIME_LIMIT_MS` and `PULL_TIME_LIMIT_MS` are the only time limits of image commands above 120 seconds.
- [ ] `image-builder.ts` sets no limit: a request that joins a build does not start the limit of `buildImage` again.

### M1-S3-T06 Make the stand-in for a download server

- Size: medium
- Depends on: M1-S3-T05
- Implements: none
- Read: docs/build/conventions.md section 6.5; docs/specs/hosts/images.md section 4.4
- Files: create `src/testing/certificates.ts`; create `src/testing/download-server.ts`; create `src/testing/download-server.test.ts`
- Gives:
  - `TestAuthority` in `src/testing/certificates.ts`: `type TestAuthority = { certificate: string; key: string }`
  - `TestCertificate` in `src/testing/certificates.ts`: `type TestCertificate = { certificate: string; key: string; authorityPem: string }`
  - `makeTestAuthority` in `src/testing/certificates.ts`: `makeTestAuthority(): Promise<TestAuthority>`
  - `makeTestCertificate` in `src/testing/certificates.ts`: `makeTestCertificate(authority: TestAuthority, host?: "127.0.0.1" | "localhost"): Promise<TestCertificate>`
  - `ServerMode` in `src/testing/download-server.ts`: `type ServerMode = { kind: "normal" } | { kind: "status"; status: number } | { kind: "change_one_byte"; path: string } | { kind: "stop_after"; path: string; bytes: number }`
  - `DownloadServer` in `src/testing/download-server.ts`: `type DownloadServer = { url: string; serve(path: string, body: Uint8Array, headers?: Record<string, string>): void; remove(path: string): void; requests(): { path: string; authorization?: string }[]; setMode(mode: ServerMode): void; stop(): Promise<void> }`
  - `startDownloadServer` in `src/testing/download-server.ts`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>`
  - `servePackage` in `src/testing/download-server.ts`: `servePackage(server: DownloadServer, name: string, version: string, files: Record<string, string>): { integrity: string }`
- Uses:
  - `makeTar` in `src/shared/tar.ts`: `makeTar(files: readonly { path: string; mode: number; contents: Uint8Array }[]): Uint8Array` (M1-S1-T13)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** Tests get a real HTTP or HTTPS server on this machine that serves set files, refuses, or changes one byte.

**Steps**
1. In `certificates.ts`, export `makeTestAuthority`. In a temporary directory it runs `openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 2 -subj "/CN=Mindhead test authority" -addext "keyUsage=critical,keyCertSign" -keyout ca.key -out ca.crt` with `runProgram`.
2. Export `makeTestCertificate`. Write `ca.crt`, `ca.key` and `ext.txt` with `subjectAltName=IP:127.0.0.1` by default or `subjectAltName=DNS:localhost` for `localhost`.
3. Run `openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -subj /CN=<host> -keyout server.key -out server.csr`, then `openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 2 -extfile ext.txt -out server.crt`.
4. The two functions give the files as text and delete their temporary directory before they return. An exit code that is not 0 throws an error with the standard error of `openssl`.
5. In `download-server.ts`, export `startDownloadServer`. It uses `Bun.serve` with the host name `127.0.0.1`, the port 0 and, with `tls`, the certificate and the key. `url` has no `/` at its end.
6. `serve` sets the answer of a path, `remove` takes it away. A path without an answer gives 404. Each request goes into `requests()`, with the header `Authorization` if it has one.
7. The mode `status` answers each request with this status. `change_one_byte` changes the lowest bit of the last byte of the body of its path. `stop_after` sends only `bytes` bytes of its path and then breaks the connection. All other paths stay normal.
8. Export `servePackage`. It makes a `.tgz` with each file below `package/` and the mode 0755 (`makeTar` and `Bun.gzipSync`). It serves it at `/<name>/-/<last part of the name>-<version>.tgz`, for example `/@oven/bun-linux-x64/-/bun-linux-x64-1.0.0.tgz`. It gives `sha512-` and the base64 of the SHA-512.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the server serves, refuses and changes a byte` | `src/testing/download-server.test.ts` | `curl` through `runProgram` gets the body `abc`. In the mode `status` with 401, `--write-out '%{http_code}'` prints `401`. In the mode `change_one_byte`, the body is `abb`. |
| `a package has the hash that npm uses` | same | The test downloads the package with `curl` to a file. `integrity` equals `sha512-` and the output of `openssl dgst -sha512 -binary <file>` in base64. |
| `a certificate is valid only with its authority` | same | `curl --cacert <file with authorityPem>` exits with 0. `curl` without this option exits with 60. |
| `the server records each request` | same | After requests for `/a` and `/b`, the paths in `requests()` are `/a` and `/b`. |
| `a test certificate can name localhost` | same | Parse the PEM with `X509Certificate` from `node:crypto`. With `host` set to `localhost`, `checkHost("localhost")` returns `localhost` and `checkIP("127.0.0.1")` returns `undefined`. |

**Acceptance**

```sh
bun test src/testing/download-server.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After `stop()`, a request to `url` gives a connection error.
- [ ] No file below `src/testing/` contains a private key: each run makes new ones.

**Out of scope.** The stand-in `registry-server.ts` with the metadata of a package (M3-S6-T02) uses this server.

### M1-S3-T07 Refuse a damaged operating system image

- Size: medium
- Depends on: M1-S3-T06
- Implements: TST-60
- Read: docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `src/testing/container-registry.ts`; create `src/testing/container-registry.test.ts`; create `tests/e2e/image-digest.test.ts`
- Gives:
  - `PushedImage` in `src/testing/container-registry.ts`: `type PushedImage = { digest: string; manifestPath: string; layerPath: string }`
  - `ContainerRegistry` in `src/testing/container-registry.ts`: `type ContainerRegistry = { address: string; server: DownloadServer; push(name: string, tag: string, files: Record<string, string>): PushedImage; remove(name: string, digest: string): void; engineEnvironment(): Record<string, string>; stop(): Promise<void> }`
  - `startContainerRegistry` in `src/testing/container-registry.ts`: `startContainerRegistry(): Promise<ContainerRegistry>`
- Uses:
  - `DownloadServer` in `src/testing/download-server.ts`: `type DownloadServer = { url: string; serve(path: string, body: Uint8Array, headers?: Record<string, string>): void; remove(path: string): void; requests(): { path: string; authorization?: string }[]; setMode(mode: ServerMode): void; stop(): Promise<void> }` (M1-S3-T06)
  - `startDownloadServer` in `src/testing/download-server.ts`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>` (M1-S3-T06)
  - `makeTar` in `src/shared/tar.ts`: `makeTar(files: readonly { path: string; mode: number; contents: Uint8Array }[]): Uint8Array` (M1-S1-T13)
  - `pullImage` in `src/controller/images/pull.ts`: `pullImage(engine: EngineAccess, reference: string, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<ObjectData, EngineRefusal>>` (M1-S3-T05)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `HELPER_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const HELPER_CONTAINERFILE: string` (M1-S3-T01)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** Tests get a small container registry on this machine, and an image whose contents do not match its digest stops the work.

**Steps**
1. Export `startContainerRegistry` on top of `startDownloadServer`. A download from a container registry reads static paths only: `/v2/` (the body `{}`), `/v2/<name>/manifests/<tag or digest>` and `/v2/<name>/blobs/<digest>`. `address` is `127.0.0.1:<port>`.
2. `push` makes one uncompressed layer with `makeTar` and serves it as a blob of the media type `application/vnd.oci.image.layer.v1.tar`.
3. It makes the config JSON `{ architecture, os: "linux", config: {}, rootfs: { type: "layers", diff_ids: [<digest of the layer>] } }` and serves it as a blob. `architecture` is `amd64` for the `process.arch` `x64`, and `arm64` for `arm64`.
4. It makes the manifest (`schemaVersion` 2, `mediaType` `application/vnd.oci.image.manifest.v1+json`, the descriptors of the config and the layer) and serves it at the tag and at its digest, with that `Content-Type` and the header `Docker-Content-Digest`. A second `push` with the same tag moves the tag and keeps the old digest.
5. `remove` takes the manifest at the digest away. `engineEnvironment` writes `registries.conf` with `[[registry]]`, `location = "<address>"` and `insecure = true` into a temporary directory, and gives `{ CONTAINERS_REGISTRIES_CONF: <path> }`. `stop` stops the server and deletes the directory.
6. In the end-to-end test, use an engine access `{ ...target.engine, route: { ...target.engine.route, env: { ...target.engine.route.env, ...registry.engineEnvironment() } } }`. Push the image `mindhead-test-<target.runId>` with one text file.
7. Set the mode `change_one_byte` for `layerPath`, then for `manifestPath`, and call `pullImage` with `<address>/<name>@<digest>` each time. For the build, use a `helper` definition with `HELPER_CONTAINERFILE`, whose `FROM_IMAGE` is this reference.
8. In `afterAll`, remove the images of the test with `removeObject`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-60: the registry gives the same manifest by tag and by digest` | `src/testing/container-registry.test.ts` | The bodies of the two manifest paths are equal, and `sha256:` with their SHA-256 is `digest`. The two blob paths that the manifest names give status 200. |
| `TST-60: a moved tag keeps the old digest` | same | After two pushes with the tag `1` and different files, the header `Docker-Content-Digest` of the tag is the second digest, and the path of the first digest gives 200. |
| `TST-60: an image that does not match its digest is refused` | `tests/e2e/image-digest.test.ts` | With one changed byte in the layer, and then in the manifest, the `kind` of the result of `pullImage` is not `success`, and `inspectObject` gives `found: false` for the reference. |
| `TST-60: a build from a damaged operating system image makes no image` | same | With the changed layer, the result of `buildImage` is not `success`, and `inspectObject` gives `found: false` for `imageName(definition)`. |
| `TST-60: the undamaged image is accepted` | same | In the mode `normal`, the same reference gives `success`, and `inspectObject` gives `found: true`. |

**Acceptance**

```sh
bun test src/testing/container-registry.test.ts
bun test tests/e2e/image-digest.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The undamaged case runs last, so that no layer is in the store of the engine before the damaged cases.
- [ ] No product code has an option that switches the certificate check of a registry off.

### M1-S3-T08 Download a package only with the correct hash

- Size: medium
- Depends on: M1-S3-T07
- Implements: IMG-16, IMG-44, TST-31
- Read: docs/specs/hosts/images.md section 4.4; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `images/base/Containerfile`; create `images/scripts/fetch-package.sh`; change `src/controller/images/image-files.ts`; create `src/controller/images/base-image.ts`; create `src/controller/images/base-image.test.ts`; create `src/testing/image-definitions.ts`; create `tests/e2e/image-downloads.test.ts`
- Gives:
  - `BASE_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const BASE_CONTAINERFILE: string`
  - `FETCH_PACKAGE_SH` in `src/controller/images/image-files.ts`: `const FETCH_PACKAGE_SH: string`
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }`
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition`
  - `downloadsStage` in `src/testing/image-definitions.ts`: `downloadsStage(definition: ImageDefinition): ImageDefinition`
  - `standInPins` in `src/testing/image-definitions.ts`: `standInPins(server: DownloadServer): Pins`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `Pins` in `src/controller/images/pins.ts`: `type Pins = { osImage: { name: string; digest: string }; packages: { node: { version: string; x86_64: PinnedPackage; arm64: PinnedPackage }; bun: { version: string; x86_64: PinnedPackage; arm64: PinnedPackage }; npm: { version: string; name: string; integrity: string } } }` (M1-S3-T02)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `DownloadServer` in `src/testing/download-server.ts`: `type DownloadServer = { url: string; serve(path: string, body: Uint8Array, headers?: Record<string, string>): void; remove(path: string): void; requests(): { path: string; authorization?: string }[]; setMode(mode: ServerMode): void; stop(): Promise<void> }` (M1-S3-T06)
  - `startDownloadServer` in `src/testing/download-server.ts`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>` (M1-S3-T06)
  - `servePackage` in `src/testing/download-server.ts`: `servePackage(server: DownloadServer, name: string, version: string, files: Record<string, string>): { integrity: string }` (M1-S3-T06)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The first stage of the base image gets Node, Bun and npm from the package registry of the settings, and stops for a wrong hash.

**Steps**
1. Create `images/scripts/fetch-package.sh` with `set -eu` and the arguments name, version, integrity value and target directory. It downloads `${REGISTRY}/<name>/-/<last part of the name>-<version>.tgz` with `curl --silent --show-error --output <file> --write-out '%{http_code}'`, without `--location`. If `curl` fails, exit with 1.
2. Examine the status in the script: 401 or 403 prints `mindhead-cause: registry_sign_in`, 404 prints `mindhead-cause: not_found`, and each other status that is not 200 prints `fetch-package: status <status>`. Each one exits with 1. A redirect is thus a failure.
3. Compare `sha512-$(openssl dgst -sha512 -binary <file> | openssl base64 -A)` with the integrity value. If it differs, delete the file, print `mindhead-cause: hash_not_correct` and exit with 1. Else unpack with `tar -xzf <file> -C <directory> --strip-components=1` after `mkdir -p`.
4. Create `images/base/Containerfile`: `ARG OS_IMAGE`, `FROM ${OS_IMAGE} AS downloads`, `ARG REGISTRY`, an `apt-get update` with `apt-get install --yes --no-install-recommends ca-certificates curl openssl`, `COPY scripts/ /opt/mindhead-build/`, one `RUN sh /opt/mindhead-build/fetch-package.sh ...` for each package, and the last line `# end of stage downloads`.
5. The stage has the arguments `NODE_NAME`, `NODE_VERSION`, `NODE_INTEGRITY`, and the same three for `BUN` and `NPM`, without default values. The target directories are `/opt/mindhead/node`, `/opt/mindhead/bun` and `/opt/mindhead/npm`.
6. In `base-image.ts`, export `BuildSettings` and `baseImageDefinition`. It gives the type `base`, the files `Dockerfile` and "scripts/fetch-package.sh" (mode 0755), the arguments of the steps 4 and 5 from its two parameters, with the package names of `settings.processor`, and `network` only if the settings have it.
7. In `image-definitions.ts`, export `downloadsStage`, which cuts the text of `Dockerfile` after the line `# end of stage downloads`, and `standInPins`. This one serves the packages of the names of `PINS` with `servePackage` and one file each (`bin/node`, `bin/bun`, `bin/npm-cli.js`), and gives `PINS` with the new integrity values.
8. The end-to-end test builds `downloadsStage(baseImageDefinition(settings, standInPins(server)))` with `osImage: DEFAULT_OS_IMAGE`, `network: "host"`, `registry: server.url` and no certificates. Each case starts its own server. It collects the pieces of `onOutput` as one text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-31: a package with one changed byte stops the build` | `tests/e2e/image-downloads.test.ts` | For the path of each of the three packages in the mode `change_one_byte`, one at a time: the result is not `success`, the output has `mindhead-cause: hash_not_correct`, and `inspectObject` gives `found: false` for the name. |
| `IMG-16: each package comes from the registry of the settings` | same | The result is `success`, `requests()` has the three package paths, and the output does not contain `registry.npmjs.org`. |
| `IMG-44: a registry that needs a sign-in stops the build` | same | In the mode `status` with 401, the result is not `success`, and the output has `mindhead-cause: registry_sign_in`. |
| `IMG-16: the definition has one address for all packages` | `src/controller/images/base-image.test.ts` | With `registry` `https://npm.example`, the argument `REGISTRY` is this text, and no argument and no file of the definition contains `registry.npmjs.org`. |
| `TST-31: each package has its pinned hash in the definition` | same | For `x86_64` and then for `arm64`, `NODE_INTEGRITY`, `BUN_INTEGRITY` and `NPM_INTEGRITY` are the values of `PINS` for this processor type. |

**Acceptance**

```sh
bun test src/controller/images/base-image.test.ts
bun test tests/e2e/image-downloads.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `fetch-package.sh` is the only file in `images/` that calls `curl`.
- [ ] No file of `images/` contains `--insecure` or `curl -k`.

**Common mistakes.** One server for all cases: the engine keeps the layer of a good download. A new server has a new port, thus a new value of `REGISTRY` and no old layer.

### M1-S3-T09 Trust the certificates of the person

- Size: medium
- Depends on: M1-S3-T08
- Implements: IMG-17, IMG-18, IMG-19
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/controller/images/certificates.ts`; create `src/controller/images/certificates.test.ts`; change `images/base/Containerfile`; change `src/controller/images/base-image.ts`; change `tests/e2e/image-downloads.test.ts`
- Gives:
  - `readCertificateFile` in `src/controller/images/certificates.ts`: `readCertificateFile(path: string): Outcome<string[], "file_not_readable" | "no_certificate">`
  - `certificateFiles` in `src/controller/images/base-image.ts`: `certificateFiles(certificates: readonly string[]): ImageDefinition["files"]`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `downloadsStage` in `src/testing/image-definitions.ts`: `downloadsStage(definition: ImageDefinition): ImageDefinition` (M1-S3-T08)
  - `standInPins` in `src/testing/image-definitions.ts`: `standInPins(server: DownloadServer): Pins` (M1-S3-T08)
  - `startDownloadServer` in `src/testing/download-server.ts`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>` (M1-S3-T06)
  - `makeTestAuthority` in `src/testing/certificates.ts`: `makeTestAuthority(): Promise<TestAuthority>` (M1-S3-T06)
  - `makeTestCertificate` in `src/testing/certificates.ts`: `makeTestCertificate(authority: TestAuthority, host?: "127.0.0.1" | "localhost"): Promise<TestCertificate>` (M1-S3-T06)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)

**Goal.** A build in a company with its own certificate authority works, and a server that nobody trusts is still refused.

**Steps**
1. In `certificates.ts`, export `readCertificateFile`. It gives each block from `-----BEGIN CERTIFICATE-----` to `-----END CERTIFICATE-----` as one text. A file that it cannot read gives `failure("file_not_readable", "The certificate file <path> is not readable.")`.
2. A file with the text `PRIVATE KEY` gives `failure("no_certificate", "The file <path> has a private key. It must contain certificates only.")`. A file without a block gives `failure("no_certificate", "The file <path> has no certificate.")`.
3. In `base-image.ts`, export `certificateFiles`. It gives one file `certificates/mindhead-<n>.crt` for each text, with `n` from 1 and the mode 0644, and always the empty file `certificates/none`, so that `COPY` has a source. `baseImageDefinition` adds these files.
4. In `images/base/Containerfile`, after the installation of `ca-certificates` and before the first `fetch-package.sh`, add `COPY certificates/ /usr/local/share/ca-certificates/` and `RUN update-ca-certificates`.
5. In the end-to-end test, start a server for each case with `startDownloadServer({ tls })`, where `tls` comes from `makeTestCertificate(await makeTestAuthority())`. Build one time with `certificates: [tls.authorityPem]` and one time with `certificates: []`.
6. After the build with the authority, run `run --rm --network host <image> curl --silent --show-error --fail <server.url>/npm/-/npm-<version>.tgz --output /dev/null` with `readEngine`. The version is `PINS.packages.npm.version`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-17: a build trusts the authority of the certificate file` | `tests/e2e/image-downloads.test.ts` | With the authority, the result is `success` and `requests()` has the three package paths. The command of step 6 gives `found: true`. |
| `IMG-19: a certificate that nobody trusts stops the build` | same | Without the authority, the result is not `success`, the output has `curl: (60)`, and `requests()` is empty. |
| `IMG-18: an absent certificate file stops before the build` | `src/controller/images/certificates.test.ts` | The path `/nonexistent/ca.pem` and a file with the mode 0000 give `failure` with `file_not_readable`, and `message` contains the path. |
| `IMG-17: each certificate is one file of the definition` | same | A file with two blocks gives two texts, and the definition has `certificates/mindhead-1.crt` and `certificates/mindhead-2.crt`. A file with a block and `PRIVATE KEY` gives `no_certificate`. |

**Acceptance**

```sh
bun test src/controller/images/certificates.test.ts
bun test tests/e2e/image-downloads.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rnE "insecure|strict-ssl|no-check-certificate" images/` prints nothing.
- [ ] The certificate texts are in the image name, because they are files of the definition.

**Out of scope.** The variable for the certificates of Node in the last stage (M1-S3-T11).

### M1-S3-T10 Refuse a wrong system and an unsigned package

- Size: medium
- Depends on: M1-S3-T09
- Implements: IMG-45, TST-47
- Read: docs/specs/hosts/images.md section 4.4, the last three paragraphs; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `images/scripts/check-system.sh`; create `images/scripts/install-packages.sh`; change `images/base/Containerfile`; change `src/controller/images/image-files.ts`; change `src/controller/images/base-image.ts`; create `tests/e2e/image-system.test.ts`
- Gives:
  - `CHECK_SYSTEM_SH` in `src/controller/images/image-files.ts`: `const CHECK_SYSTEM_SH: string`
  - `INSTALL_PACKAGES_SH` in `src/controller/images/image-files.ts`: `const INSTALL_PACKAGES_SH: string`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `downloadsStage` in `src/testing/image-definitions.ts`: `downloadsStage(definition: ImageDefinition): ImageDefinition` (M1-S3-T08)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `startDownloadServer` in `src/testing/download-server.ts`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>` (M1-S3-T06)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A build stops for an operating system image that is not Ubuntu, and for an operating system package without a correct signature.

**Steps**
1. Create `images/scripts/check-system.sh`. It reads `/etc/os-release` with `while read -r line` and exits with 0 at the line `ID=ubuntu`. Else it prints `mindhead-cause: system_not_ubuntu` and exits with 1. It calls no other program, because the image can have none.
2. Create `images/scripts/install-packages.sh` with `set -eu`. Its arguments are package names. It runs `apt-get update --error-on=any`, then `apt-get install --yes --no-install-recommends "$@"`, then deletes the files below `/var/lib/apt/lists/`. It uses no option that accepts an unsigned list.
3. In `images/base/Containerfile`, move `COPY scripts/ /opt/mindhead-build/` to the start of the stage. Run `sh /opt/mindhead-build/check-system.sh` as the first `RUN`, then `sh /opt/mindhead-build/install-packages.sh ca-certificates curl openssl` in the place of the `apt-get` commands. `baseImageDefinition` adds the two scripts below `scripts/`.
4. In the end-to-end test, build two test images from `DEFAULT_OS_IMAGE` with `buildImage`, as definitions of the type `helper` with only a `Dockerfile`. The first one, `localhost/mindhead-test-<runId>:debian`, runs `sed -i 's/^ID=.*/ID=debian/' /etc/os-release`.
5. The second one, `localhost/mindhead-test-<runId>:unsigned`, replaces `/etc/apt/sources.list.d/ubuntu.sources` by the lines `Types: deb`, `URIs: <server.url>/`, `Suites: test`, `Components: main` and `Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg`.
6. The stand-in server serves only `/dists/test/Release` with the lines `Origin: test`, `Suite: test`, `Codename: test`, `Components: main`, `Date: <now in UTC>` and `SHA256:`. It has no `InRelease` and no `Release.gpg`. `apt-get` then says that the repository is not signed.
7. Build `downloadsStage(baseImageDefinition({ ..., osImage: <test image>, network: "host" }, PINS))` for each test image, and collect the output of `onOutput`. Remove the test images with `removeObject` in `afterAll`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-45: an image that is not Ubuntu stops the build` | `tests/e2e/image-system.test.ts` | The result is not `success`, the output has `mindhead-cause: system_not_ubuntu`, and `requests()` of the stand-in server is empty. |
| `TST-47: a package list without a signature stops the build` | same | The result is not `success`, the output has `is not signed`, and `inspectObject` gives `found: false` for the name. |
| `TST-47: no definition switches the signature check off` | same | The test reads each file below `images/`. None contains `allow-unauthenticated`, `trusted=yes` or `AllowInsecureRepositories`. |

**Acceptance**

```sh
bun test tests/e2e/image-system.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `install-packages.sh` is the only file in `images/` that calls `apt-get install`.
- [ ] `check-system.sh` runs before each network access of the stage.

### M1-S3-T11 Put the tools into the base image

- Size: medium
- Depends on: M1-S3-T10
- Implements: TST-30
- Secondary: IMG-1, IMG-17
- Read: docs/specs/hosts/images.md table 2
- Files: change `images/base/Containerfile`; create `src/testing/target-images.ts`; create `src/controller/images/definitions.test.ts`; create `tests/e2e/base-image.test.ts`
- Gives:
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings`
  - `targetBaseImage` in `src/testing/target-images.ts`: `targetBaseImage(target: E2eTarget): Promise<string>`
- Uses:
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<Outcome<BuiltImage, BuildRefusal>> }` (M1-S3-T04)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)

**Goal.** The base image has the tools of table 2 without the container clients, with Node, Bun and npm in the pinned versions.

**Steps**
1. In `images/base/Containerfile`, add the stage `FROM ${OS_IMAGE} AS tools`. It starts as the stage `downloads`: the copy of `scripts/`, `check-system.sh`, `install-packages.sh`, then the copy of `certificates/` and `update-ca-certificates`.
2. Give `install-packages.sh` one list: `git git-lfs gh patch diffutils ripgrep fd-find jq less file curl openssl openssh-client zip unzip xz-utils zstd bzip2 python3 python3-pip python3-venv gcc g++ make pkg-config procps lsof tini ca-certificates libatomic1 libstdc++6`.
3. Make the link `/usr/local/bin/fd` to `/usr/bin/fdfind`: Ubuntu gives the program this name. Set `ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt`, because Node has its own list of authorities.
4. Add the last stage `FROM tools AS base`. Copy `/opt/mindhead` from the stage `downloads`. Make links in `/usr/local/bin`: `node` to `/opt/mindhead/node/bin/node`, `bun` to `/opt/mindhead/bun/bin/bun`, `npm` to `/opt/mindhead/npm/bin/npm-cli.js` and `npx` to `/opt/mindhead/npm/bin/npx-cli.js`.
5. In `target-images.ts`, export `targetBuildSettings`: `DEFAULT_OS_IMAGE`, the registry `https://registry.npmjs.org`, no certificates, no network, and the processor type of `process.arch` (`x64` is `x86_64`).
6. Export `targetBaseImage`. It calls `ensure` of one `ImageBuilder` of the module with `baseImageDefinition(targetBuildSettings(target), PINS)` and gives the name. A result that is not `success` throws an error with its message. It does not remove the image: its content name lets the next run use it.
7. In `base-image.test.ts`, call `targetBaseImage` in `beforeAll` with a time limit of 2700000 ms. Run the commands in one container with `run --rm <image> bash -c '<script>'` through `readEngine` and a `timeLimitMs` of 120000. The script prints `<command> <exit code>` for each command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-1: each tool of table 2 without the clients starts in the base image` | `tests/e2e/base-image.test.ts` | `git git-lfs gh patch diff rg fd jq less file curl xz zstd node npm bun python3 gcc make pkg-config ps tini` with `--version`, `zip -v`, `unzip -v`, `lsof -v`, `openssl version`, `ssh -V`, `bzip2 --help`, `python3 -m pip --version` and `python3 -m venv /tmp/v` each have the exit code 0. |
| `TST-30: the image has the pinned versions of Node, Bun and npm` | same | `node --version` prints `v` and `PINS.packages.node.version`. `bun --version` and `npm --version` print the versions of `PINS`. |
| `IMG-17: Node trusts the certificates of the image` | same | `node -p process.env.NODE_EXTRA_CA_CERTS` prints `/etc/ssl/certs/ca-certificates.crt`. |
| `TST-30: a definition has no version that can change` | `src/controller/images/definitions.test.ts` | The test reads each file below `images/`. No file contains the word `latest`, and no line that starts with `ARG` contains `=`. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/base-image.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A second run of the end-to-end file sends no `build` command.
- [ ] `docs/specs/hosts/images.md` table 2 has no tool without a command in the test, except `docker`, `podman` and `docker compose`.

**Common mistakes.** The first build takes several minutes. Do not change the time limit of `forEachTarget`: the limit of `beforeAll` is for the build. `src/controller/images/base-image.test.ts` is a different file.

### M1-S3-T11b Add the container clients to the base image

- Size: medium
- Depends on: M1-S3-T11
- Implements: IMG-1, TST-51
- Read: docs/specs/hosts/images.md table 2; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `images/scripts/fetch-clients.sh`; change `images/base/Containerfile`; change `src/controller/images/image-files.ts`; change `src/controller/images/base-image.ts`; change `src/controller/images/definitions.test.ts`; change `tests/e2e/base-image.test.ts`
- Gives:
  - `FETCH_CLIENTS_SH` in `src/controller/images/image-files.ts`: `const FETCH_CLIENTS_SH: string`
- Uses:
  - `targetBaseImage` in `src/testing/target-images.ts`: `targetBaseImage(target: E2eTarget): Promise<string>` (M1-S3-T11)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)

**Goal.** The base image has the clients `docker`, `docker compose` and `podman`, but no engine, and each download of a definition has an integrity check.

**Steps**
1. Create `images/scripts/fetch-clients.sh` with `set -eu`. In a new directory it runs `apt-get update --error-on=any` and `apt-get download docker.io docker-compose-v2`, then `dpkg-deb --extract <file> /opt/mindhead-clients` for each file. `apt-get download` compares each hash with the signed package list.
2. Run this script at the end of the stage `downloads`, before the line `# end of stage downloads`. `baseImageDefinition` adds it below `scripts/`.
3. In the stage `base`, copy only `/opt/mindhead-clients/usr/bin/docker` to `/usr/local/bin/docker`, and `/opt/mindhead-clients/usr/libexec/docker/cli-plugins/docker-compose` to `/usr/libexec/docker/cli-plugins/docker-compose`. The full package `docker.io` contains an engine that a workspace must not have.
4. Add `podman-remote` to the list of `install-packages.sh` in the stage `tools`, and make the link `/usr/local/bin/podman` to `/usr/bin/podman-remote`.
5. In `definitions.test.ts`, read each file below `images/` and make a list of the lines that contain `curl `, `wget`, `apt-get`, `npm install`, `ADD ` or start with `FROM`, each with its file. First join each line that ends with `\` with the next one. Leave out the lines that start with `#` or call `install-packages.sh`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-1: the three container clients start in the base image` | `tests/e2e/base-image.test.ts` | `docker --version`, `docker compose version` and `podman --version` have the exit code 0. |
| `IMG-1: the image contains no engine` | same | `command -v dockerd`, `command -v containerd` and `command -v runc` print nothing. |
| `TST-51: each download of a definition has an integrity check` | `src/controller/images/definitions.test.ts` | Each `curl ` line is in `fetch-package.sh`. Each `apt-get` line is in `install-packages.sh` or `fetch-clients.sh`. Each `FROM` line names `${OS_IMAGE}`, `${FROM_IMAGE}` or a stage of its file. No line has `wget`, `npm install` or `ADD `. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/base-image.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The files `docker-proxy`, `docker-init` and `docker-trust` of the packages are not in the last stage.
- [ ] The base image of `docs/specs/hosts/images.md` table 2 is complete.

### M1-S3-T12 Put the Mindhead programs into the workspace image

- Size: medium
- Depends on: M1-S3-T11b
- Implements: IMG-2, IMG-4
- Read: docs/specs/hosts/images.md sections 4.1 and 4.2
- Files: create `images/scripts/bundle-programs.sh`; change `images/base/Containerfile`; change `src/controller/images/image-files.ts`; change `src/controller/images/base-image.ts`; create `src/testing/old-system.ts`; change `src/controller/images/definitions.test.ts`; create `tests/e2e/workspace-image.test.ts`
- Gives:
  - `BUNDLE_PROGRAMS_SH` in `src/controller/images/image-files.ts`: `const BUNDLE_PROGRAMS_SH: string`
  - `OLD_OS_IMAGE` in `src/testing/old-system.ts`: `const OLD_OS_IMAGE: string`
- Uses:
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `targetBaseImage` in `src/testing/target-images.ts`: `targetBaseImage(target: E2eTarget): Promise<string>` (M1-S3-T11)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The directory `/opt/mindhead` of the base image has the programs of Mindhead with the libraries that they need, so that a copy of it operates in an older image.

**Steps**
1. In `images/base/Containerfile`, add the stage `FROM tools AS bundle` before `base`. It copies `/opt/mindhead` and `/opt/mindhead-clients` from `downloads`, installs `patchelf` with `install-packages.sh`, and runs the new `bundle-programs.sh`.
2. `bundle-programs.sh` starts with `set -eu`. It copies `node`, `tini` and `docker` to `/opt/mindhead/bin/`, `docker-compose` to `/opt/mindhead/libexec/docker-compose`, and `podman-remote` to `/opt/mindhead/libexec/podman`.
3. For each of the five, run `ldd`. A line with `not found` stops the script with exit code 1. Copy each file that `ldd` names to `/opt/mindhead/lib/` with `cp -L`. The loader is `ld-linux-x86-64.so.2`, on `arm64` `ld-linux-aarch64.so.1`.
4. For `node`, `tini` and `docker`, run `patchelf --set-rpath /opt/mindhead/lib <file>`, then `patchelf --set-interpreter /opt/mindhead/lib/<loader> <file>` as a second command. The other sequence, or one command for the two, makes a `node` that ends with a segmentation fault.
5. For `docker-compose` and `podman`, write a script of the same name in `/opt/mindhead/bin/` with `#!/bin/sh` and `exec /opt/mindhead/lib/<loader> --library-path /opt/mindhead/lib /opt/mindhead/libexec/<name> "$@"`. A change with `patchelf` breaks these two programs.
6. The stage `base` copies `/opt/mindhead` from `bundle`, and nothing more from `downloads`. In `/usr/local/bin`, the links `node`, `npm`, `npx`, `bun`, `docker` and `podman` lead to the same names in `/opt/mindhead/bin/`. `/usr/libexec/docker/cli-plugins/docker-compose` leads to `/opt/mindhead/bin/docker-compose`.
7. Do not change `bun`: a program that Bun makes keeps data after its own end, and it needs only an old `glibc`. Make links in `/opt/mindhead/bin/`: `bun` to `../bun/bin/bun`, `npm` to `../npm/bin/npm-cli.js` and `npx` to `../npm/bin/npx-cli.js`. Delete `/opt/mindhead/node/bin/node`.
8. In the test, copy `/opt/mindhead` into an older system: build an image with `FROM <base image> AS programs`, `FROM <OLD_OS_IMAGE>` and `COPY --from=programs /opt/mindhead /opt/mindhead`. `OLD_OS_IMAGE` in `old-system.ts` is `docker.io/library/ubuntu@sha256:8feb4d8ca5354def3d8fce243717141ce31e2c428701f6682bd2fafe15388214`. Remove the built image in `afterAll`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-2: each Mindhead program is below its directory` | `tests/e2e/workspace-image.test.ts` | In the base image, `readlink -f` of `node`, `npm`, `bun`, `docker` and `podman` in `/usr/local/bin` starts with `/opt/mindhead/`. |
| `IMG-2: the bundled programs use the bundled library` | same | `/opt/mindhead/bin/node -p process.execPath` prints `/opt/mindhead/bin/node`. `LD_DEBUG=libs /opt/mindhead/bin/node -p 1` prints a line with `calling init: /opt/mindhead/lib/libc.so.6` on standard error, and no such line with `/usr/lib/`. |
| `IMG-2: the programs operate in an image with an older library` | same | In the image of step 8, `node`, `tini`, `docker` and `podman` with `--version` and `docker-compose version`, each below `/opt/mindhead/bin/`, have the exit code 0. |
| `IMG-4: a definition exists for each processor type` | `src/controller/images/definitions.test.ts` | `baseImageDefinition` with `processor` `x86_64` and with `arm64` gives two different values of `NODE_NAME` and of `BUN_NAME`, and two different values of `imageName`. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/workspace-image.test.ts
bun test tests/e2e/base-image.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `/opt/mindhead/lib` has the loader and `libc.so.6`.
- [ ] `patchelf` is in no image that a workspace uses: it is only in the stage `bundle`.

**Out of scope.** The workspace image and the helper image (M1-S3-T12b).

**Common mistakes.** `OLD_OS_IMAGE` is Ubuntu 20.04 with `glibc` 2.31. It is test data: do not put it into `images/pins.json`.

### M1-S3-T12b Make the workspace image and the helper image

- Size: medium
- Depends on: M1-S3-T12
- Implements: IMG-3
- Secondary: IMG-2
- Read: docs/specs/hosts/images.md sections 4.1 and 4.2
- Files: create `images/workspace/Containerfile`; change `images/helper/Containerfile`; create `images/scripts/add-agent-user.sh`; change `src/controller/images/image-files.ts`; create `src/controller/images/workspace-image.ts`; change `src/controller/images/definitions.test.ts`; change `tests/e2e/images.test.ts`; change `tests/e2e/workspace-image.test.ts`
- Gives:
  - `WORKSPACE_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const WORKSPACE_CONTAINERFILE: string`
  - `ADD_AGENT_USER_SH` in `src/controller/images/image-files.ts`: `const ADD_AGENT_USER_SH: string`
  - `MindheadFiles` in `src/controller/images/workspace-image.ts`: `type MindheadFiles = readonly { path: string; mode: number; contents: Uint8Array }[]`
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles`
  - `workspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `workspaceImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition`
  - `helperImageDefinition` in `src/controller/images/workspace-image.ts`: `helperImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `HELPER_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const HELPER_CONTAINERFILE: string` (M1-S3-T01)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `targetBaseImage` in `src/testing/target-images.ts`: `targetBaseImage(target: E2eTarget): Promise<string>` (M1-S3-T11)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The workspace image has the user of the agent, and the workspace image and the helper image have the files of Mindhead below `/opt/mindhead`.

**Steps**
1. In `workspace-image.ts`, export `MindheadFiles` and `productPrograms`. For now it gives one file, `/opt/mindhead/version`, with `PRODUCT_VERSION` and a line end, and the mode 0644. M2-S3-T02b makes the list that also has the program for containers.
2. Export `workspaceImageDefinition` and `helperImageDefinition`. Each one gives the argument `FROM_IMAGE`, the network of the settings if there is one, `Dockerfile`, and each program as the file `programs/<path without its first />`. A path that does not start with `/opt/mindhead/` throws a `Bug`. `workspaceImageDefinition` also adds `ADD_AGENT_USER_SH` as "scripts/add-agent-user.sh" (mode 0755).
3. Create `images/scripts/add-agent-user.sh` with `set -eu`. If `getent passwd 59000` or `getent group 59000` gives a name that is not `agent`, exit with 1. If the user is absent, run `groupadd --gid 59000 agent` and `useradd --uid 59000 --gid 59000 --create-home --home-dir /home/agent --shell <shell> agent`.
4. The shell is `/bin/bash` if this file exists, else `/bin/sh`. Then make `/workspace` with `mkdir -p` and give it to `59000:59000` with `chown`.
5. Create `images/workspace/Containerfile`: `ARG FROM_IMAGE`, `FROM ${FROM_IMAGE}`, `USER 0:0`, `COPY programs/ /`, `COPY scripts/ /opt/mindhead-build/`, `RUN sh /opt/mindhead-build/add-agent-user.sh && rm -r /opt/mindhead-build`, `ENV PATH=/home/agent/.local/bin:/opt/mindhead/bin:${PATH}`, `WORKDIR /workspace` and `USER 59000:59000`.
6. In `images/helper/Containerfile`, add `USER 0:0` and `COPY programs/ /` before the line `USER 59000:59000`. In `images.test.ts`, build with `helperImageDefinition(DEFAULT_OS_IMAGE, productPrograms(), ...)`.
7. In `workspace-image.test.ts`, build the two images from `targetBaseImage(target)` with their `imageName`. Do not remove them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-3: the image has the user of the agent` | `tests/e2e/workspace-image.test.ts` | In the workspace image, `id` prints `uid=59000(agent) gid=59000(agent) groups=59000(agent)`, `getent passwd agent` ends with `:/home/agent:/bin/bash`, and `stat -c %u /workspace` prints `59000`. |
| `IMG-2: the two images have the files of Mindhead` | same | `cat /opt/mindhead/version` prints `PRODUCT_VERSION` in the workspace image and in the helper image. |
| `IMG-2: a program outside the directory is refused` | `src/controller/images/definitions.test.ts` | `workspaceImageDefinition` with the path `/usr/bin/x`, and `helperImageDefinition` with the same path, throw a `Bug`. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/workspace-image.test.ts
bun test tests/e2e/images.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `MindheadFiles` is the only way for a program of Mindhead to get into an image.
- [ ] The helper image has no harness.

**Out of scope.** The harness image (M3-S3 with the scripted harness, M3-S6 with the first harness) and the engine image (M2-S10).

**Common mistakes.** `images.test.ts` must import `DEFAULT_OS_IMAGE` already (M1-S3-T02). Do not write a second path for the user: the identifier is 59000 in each image.

### M1-S3-T13 Keep secrets out of images and settings

- Size: medium
- Depends on: M1-S3-T12b
- Implements: IMG-5, IMG-6, IMG-7
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/shared/registry-address.ts`; create `src/shared/registry-address.test.ts`; change `src/controller/images/build.ts`; change `src/controller/images/build.test.ts`; change `src/controller/images/base-image.ts`; create `tests/e2e/image-secrets.test.ts`
- Gives:
  - `parseRegistryAddress` in `src/shared/registry-address.ts`: `parseRegistryAddress(text: string): Outcome<string, "address_not_valid" | "address_has_login">`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `workspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `workspaceImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `helperImageDefinition` in `src/controller/images/workspace-image.ts`: `helperImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** An address with a password is refused, and nothing that the controller knows as a secret can get into an image.

**Steps**
1. Export `parseRegistryAddress`. It accepts an `http` or `https` address without a query and without a fragment, and gives it without a `/` at its end. A user name or a password gives `failure("address_has_login", "The address of the package registry has a user name or a password.")`. All else gives `failure("address_not_valid", "The address of the package registry is not valid.")`.
2. In `buildImage`, throw a `Bug` before the first command if the name of an argument or of a label matches `/(token|secret|password|key)/i`.
3. In `base-image.ts`, write above the field `registry` of `BuildSettings`: `// comes from parseRegistryAddress only (IMG-7)`.
4. In the end-to-end test, make four random texts of 32 hexadecimal digits. Set two as `process.env.MINDHEAD_TEST_TOKEN` and `process.env.NPM_TOKEN`. Write one into `<target.home>/config/keys.json`, and one into a file of a repository from `makeGitRepository`.
5. Build the base, the helper and the workspace image, each definition with the added label `mindhead.test` = `<target.runId>`, so that the engine makes them new.
6. For each image, run `image inspect <name>`, `history --no-trunc --format json <name>` and `save --output <file> <name>` with `runProgram`, the program `target.engine.program` and the environment `target.engine.route.env`. Give `save` a time limit of 280000 ms.
7. Unpack the archive with `tar -xf` into a temporary directory. Read each file of it as a stream, through `gunzip` if it starts with the bytes 1f 8b, and search for the four texts. Keep the last 31 bytes of a piece for the search in the next one.
8. In `afterAll`, delete the directory and remove the three images, first the two that come from the base image.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-7: an address with a user name or a password is refused` | `src/shared/registry-address.test.ts` | `https://a:b@registry.example` and `https://token@registry.example` give `address_has_login`, and `message` contains neither `a:b` nor `token@`. `ftp://x`, `x` and `https://r.example/?a=1` give `address_not_valid`. `https://registry.example/npm/` gives `https://registry.example/npm`. |
| `IMG-6: a definition with the name of a secret is refused` | `src/controller/images/build.test.ts` | A definition with the argument `NPM_TOKEN`, and one with the label `my.password`, throw a `Bug`. `calls()` of the fake engine is empty. |
| `IMG-5 IMG-6: no known secret is in an image` | `tests/e2e/image-secrets.test.ts` | For each of the three images, the number of hits of the four texts is 0 in the inspect report, in the history and in the archive. As a control, the search finds the text `mindhead.test` in the archive. |

**Acceptance**

```sh
bun test src/shared/registry-address.test.ts src/controller/images/build.test.ts
bun test tests/e2e/image-secrets.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The type `ImageDefinition` has no field for a secret.
- [ ] Each `ARG` of a file in `images/` has its value in `args` of the definition.

### M1-S3-T14 Tell the cause of a failed build

- Size: medium
- Depends on: M1-S3-T13
- Implements: IMG-40, IMG-41, IMG-42
- Read: docs/specs/hosts/images.md section 4.9 with table 3
- Files: create `src/shared/build-failure.ts`; create `src/shared/build-failure.test.ts`; change `src/controller/images/image-builder.ts`; change `src/controller/images/image-builder.test.ts`
- Gives:
  - `BuildCause` in `src/shared/build-failure.ts`: `type BuildCause = "no_connection" | "certificate" | "refused" | "registry_sign_in" | "system_not_ubuntu" | "not_found" | "hash_not_correct" | "no_space" | "programs_absent" | "time_limit" | "not_known"`
  - `BuildReport` in `src/shared/build-failure.ts`: `type BuildReport = { type: ImageType; cause: BuildCause; lines: readonly string[] }`
  - `findBuildCause` in `src/shared/build-failure.ts`: `findBuildCause(output: string, unknownCause: UnknownCause | undefined): BuildCause`
  - `buildFailureText` in `src/shared/build-failure.ts`: `buildFailureText(report: BuildReport): { what: string; cause: string; nextStep: string; output: string[] }`
  - `ImageResult` in `src/controller/images/image-builder.ts`: `type ImageResult<T> = Outcome<T, BuildRefusal> & { build?: BuildReport }`
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<ImageResult<BuiltImage>> }`
- Uses:
  - `ImageType` in `src/shared/image-type.ts`: `type ImageType = "base" | "harness" | "workspace" | "helper" | "engine"` (M1-S3-T01)
  - `BuildRefusal` in `src/controller/images/image-builder.ts`: `type BuildRefusal = EngineRefusal | "not_ours"` (M1-S3-T04)
  - `ImageRequest` in `src/controller/images/image-builder.ts`: `type ImageRequest = { hostId: string; engine: EngineAccess; definition: ImageDefinition; signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }` (M1-S3-T04)
  - `BuiltImage` in `src/controller/images/image-builder.ts`: `type BuiltImage = { name: string; id: string; built: boolean }` (M1-S3-T04)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `FakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `interface FakeEngine { readonly program: string; setRules(rules: FakeRule[]): void; calls(): { argv: string[]; stdin: string }[]; remove(): void }` (M1-S1-T05)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** A person who reads a failed build gets the type of the image, one of the causes of table 3, the next step and the last 40 lines.

**Steps**
1. In `build-failure.ts`, export `BuildCause` (one value for each row of table 3, in its sequence), `BuildReport` and `LAST_OUTPUT_LINES = 40 // IMG-41`.
2. Export `findBuildCause`. First, a line `mindhead-cause: <word>` with a word of `BuildCause` gives this word. Second, `unknownCause` `timeout` gives `time_limit`. Then compare the output, without a difference between capital and small letters, with the lists of the steps 3 and 4 in sequence. No match gives `not_known`.
3. First part of the list: `no space left on device` gives `no_space`. `certificate verify failed`, `certificate problem`, `unknown authority`, `unable to get local issuer certificate` and `self-signed certificate` give `certificate`. `digest .*(mismatch|did not match)`, `sha256.*mismatch`, `hash sum mismatch` and `is not signed` give `hash_not_correct`.
4. Second part: `manifest unknown`, `unable to locate package` and `404 not found` give `not_found`. `access to the resource is denied`, `unauthorized`, `authentication required` and `403 forbidden` give `refused`. `could not resolve`, `temporary failure resolving`, `no such host`, `connection refused`, `connection timed out`, `network is unreachable` and `i/o timeout` give `no_connection`.
5. Export `buildFailureText`. `what` is `The build of the <type> image did not succeed.`. `cause` and `nextStep` are the texts of the two columns of table 3 for the cause, copied exactly. `output` has the last 40 lines of `lines`, each through `stripControlCharacters(outsideText(line, "service"))`.
6. In `image-builder.ts`, export `ImageResult` and give `ensure` this result type. For each build, keep the last 40 full lines of the two streams.
7. For a result that is not `success`, add the field `build` with the type of the definition, the cause of `findBuildCause(<kept lines and externalText>, <cause of an unknown result>)` and the kept lines. A request that ended with `interrupted` gets no `build`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-40: each condition of table 3 gives its cause and its next step` | `src/shared/build-failure.test.ts` | One output for each of the 11 rows gives its cause, for example `curl: (60) SSL certificate problem: unable to get local issuer certificate` gives `certificate`, and `E: The repository 'http://x test Release' is not signed.` gives `hash_not_correct`. `nextStep` for `certificate` is ``Set `build.caFile`.``. |
| `IMG-41: the last 40 lines are shown` | same | With `lines` of `line 1` to `line 100`, `output` has 40 entries from `line 61` to `line 100`. The line `ESC[31mred` with the byte 1b gives an entry without this byte. |
| `IMG-42: an unknown text gives a cause that is not known` | same | `findBuildCause("exit status 1: xyz", undefined)` gives `not_known`. `buildFailureText` then has the cause `Not known` and the next step `Read the last lines of the output.`. |
| `IMG-40 IMG-41: a failed build gives type, cause and lines` | `src/controller/images/image-builder.test.ts` | The fake engine prints 50 lines, the last one `write /x: no space left on device`, and exits with 1. The field `build` has the type `base`, the cause `no_space` and 40 lines. |

**Acceptance**

```sh
bun test src/shared/build-failure.test.ts src/controller/images/image-builder.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `findBuildCause` never gives a cause only because of the exit code.
- [ ] The output of a build goes to a person only, and never into a command.

**Common mistakes.** The next step for `hash_not_correct` must not tell the person to try again.

### M1-S3-T15 Show the progress of a build and use its network

- Size: medium
- Depends on: M1-S3-T14
- Implements: IMG-15, IMG-39
- Secondary: IMG-21
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/controller/images/image-set.ts`; create `src/controller/images/image-set.test.ts`; change `src/testing/target-images.ts`; change `tests/e2e/workspace-image.test.ts`
- Gives:
  - `ImageProgress` in `src/controller/images/image-set.ts`: `type ImageProgress = { type: ImageType; line: string }`
  - `ImageSetRequest` in `src/controller/images/image-set.ts`: `type ImageSetRequest = { hostId: string; engine: EngineAccess; settings: BuildSettings; programs: MindheadFiles; pins?: Pins; signal?: AbortSignal; onProgress: (progress: ImageProgress) => void }`
  - `ImageSet` in `src/controller/images/image-set.ts`: `type ImageSet = { base: string; helper: string; workspace: string; built: ImageType[] }`
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>`
  - `targetImages` in `src/testing/target-images.ts`: `targetImages(target: E2eTarget): Promise<{ base: string; helper: string; workspace: string }>`
- Uses:
  - `ImageType` in `src/shared/image-type.ts`: `type ImageType = "base" | "harness" | "workspace" | "helper" | "engine"` (M1-S3-T01)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<ImageResult<BuiltImage>> }` (M1-S3-T14)
  - `ImageResult` in `src/controller/images/image-builder.ts`: `type ImageResult<T> = Outcome<T, BuildRefusal> & { build?: BuildReport }` (M1-S3-T14)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `MindheadFiles` in `src/controller/images/workspace-image.ts`: `type MindheadFiles = readonly { path: string; mode: number; contents: Uint8Array }[]` (M1-S3-T12b)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `workspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `workspaceImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `helperImageDefinition` in `src/controller/images/workspace-image.ts`: `helperImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** One call makes the images of a workspace in their sequence, reports each line of progress, and uses the network of the settings.

**Steps**
1. In `image-set.ts`, export `ensureWorkspaceImages`. It makes the base image with `baseImageDefinition(settings, pins ?? PINS)`, then the helper image and then the workspace image from its name, one after the other, with `builder.ensure`.
2. Stop at the first result that is not `success` and give it back with its field `build`. `built` has the type of each image whose `built` was `true`.
3. Change each piece of output into text with one `TextDecoder` for each stream and `{ stream: true }`. Keep an incomplete line until its end comes. For each piece that has a full line, call `onProgress` with the last full line that is not empty, through `stripControlCharacters(outsideText(line, "service"))`, and the type of the image.
4. In `target-images.ts`, export `targetImages`. It calls `ensureWorkspaceImages` with the builder of the module, `productPrograms()` and `hostId` `target.name`. A result that is not `success` throws an error with its message. It removes no image.
5. In `workspace-image.test.ts`, get all images from `targetImages(target)` in the place of the builds of the test itself. For the new test, call `ensureWorkspaceImages` again with an engine access whose `observe` keeps each command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-15: each build uses the network of the settings` | `src/controller/images/image-set.test.ts` | With `network: "host"`, each of the three `build` calls of the fake engine has `--network` and then `host`. Without a value, no call has `--network`. |
| `IMG-39: the progress has the type and the last line` | same | The test uses an `ImageBuilder` of its own whose `ensure` calls `onOutput` with the pieces `STEP 1\nSTEP` and ` 2\nSTEP 3\n`. For the base image, `onProgress` gets `{ type: "base", line: "STEP 1" }`, then `{ type: "base", line: "STEP 3" }`. |
| `IMG-21: a second call makes nothing` | `tests/e2e/workspace-image.test.ts` | The second call gives the same three names, `built` is `[]`, and no command that `observe` got has the word `build`. |

**Acceptance**

```sh
bun test src/controller/images/image-set.test.ts
bun test tests/e2e/workspace-image.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function names no harness. A harness image between the base image and the workspace image comes with M3-S3 and M3-S6: leave no code for it now.
- [ ] `targetImages` is the one way of an end-to-end test to get the images of a workspace.

### M1-S3-T15b Add the demonstration of the image build

- Size: small
- Depends on: M1-S3-T15
- Implements: none
- Read: docs/build/conventions.md section 6.7
- Files: create `scripts/dev/demo-m1-s3.ts`
- Gives: none
- Uses:
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `ImageSetRequest` in `src/controller/images/image-set.ts`: `type ImageSetRequest = { hostId: string; engine: EngineAccess; settings: BuildSettings; programs: MindheadFiles; pins?: Pins; signal?: AbortSignal; onProgress: (progress: ImageProgress) => void }` (M1-S3-T15)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `buildFailureText` in `src/shared/build-failure.ts`: `buildFailureText(report: BuildReport): { what: string; cause: string; nextStep: string; output: string[] }` (M1-S3-T14)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One script shows the image build with `podman` on this machine.

**Steps**
1. Step 1 makes the images with `ensureWorkspaceImages` for the engine access `{ kind: "podman", program: "podman", route: { kind: "local" }, clock: systemClock }`, with `DEFAULT_OS_IMAGE`, the registry `https://registry.npmjs.org` and no certificates. It prints each `<type>: <line>` whose type is new or whose line starts with `STEP`.
2. Step 2 prints the name, the labels and the `id` of the three images with `inspectObject`. Step 3 makes them again and prints `reused` if `built` is empty.
3. Step 4 calls `ensureWorkspaceImages` with `pins` equal to `PINS` with the last letter of the integrity value of `npm` before `==` changed (`A`, or `Q` if it is `A`). It prints `cause` and `nextStep` of `buildFailureText`. The step fails if the result is `success`.
4. Step 5 runs `run --rm <workspace image> id` with `readEngine` and prints the output.
5. The script prints `STEP <n> OK: <text>` after each step and `M1-S3 DEMO PASSED` as the last line. At the first step that fails, it prints `STEP <n> FAILED: <cause>` and exits with 1.

**Tests**

(none)

**Acceptance**

```sh
bun scripts/dev/demo-m1-s3.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK`, then the last line `M1-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] Step 4 prints the cause `A hash or a signature that is not correct`.
- [ ] `podman images --filter label=mindhead.managed=1` prints the same list before and after step 4.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| IMG-2 | The harness is below `/opt/mindhead`. | M3-S16 |
| IMG-2 | The supervisor and the agent command are below `/opt/mindhead`. | M2-S11 |
| IMG-3 | The account data of a workspace image that comes from a custom image. | M1-S4 |
| IMG-4 | A start of a workspace on `x86_64` from these images. The build of `arm64` images is partly deferred. | M2-S11 |
| IMG-5 | A real login and a project secret are absent from all images. | M3-S16 |
| IMG-6 | A real login and a project secret are absent from labels and history. | M3-S16 |
| IMG-7 | The check of the global settings file uses `parseRegistryAddress`. | M1-S5 |
| IMG-16 | The harness package comes from `build.registry`. | M3-S16 |
| IMG-17 | The engine image trusts the certificates. | M2-S10 |
| IMG-18 | A start of a workspace with an absent certificate file shows the path. | M2-S11 |
| IMG-23 | Two starts of real workspaces at the same time cause one build. | M2-S11 |
| IMG-24 | The end of one of these starts does not stop the build. | M2-S11 |
| IMG-39 | `mindhead` shows the type and the last line during a start. | M3-S15 |
| IMG-39 | The window shows the type and the last line during a start. | M4-S12 |
| IMG-40 | `mindhead` shows the text of `buildFailureText`. | M3-S15 |
| IMG-41 | `mindhead` shows the last 40 lines. | M3-S15 |
| IMG-42 | `mindhead` shows that the cause is not known. | M3-S15 |
| TST-51 | The definitions of the harness image. | M3-S16 |
| TST-51 | The definition of the engine image. | M2-S10 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| TST-30 | The test compares the versions with the pins. The build at two dates is a check by hand: before a release, a person builds with `podman build --no-cache` and compares the three versions with those of the last release. |

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M1-S3
podman images --filter label=mindhead.managed=1 --format '{{.Repository}}:{{.Tag}}'
```

Expected: the first three commands exit with 0; `bun run trace` prints `0 requirements without a test`; the last command lists one image each of the types `base`, `helper` and `workspace` for the present definitions.

## Demonstration

```sh
bun scripts/dev/demo-m1-s3.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows `reused`. Step 4 shows the cause of a hash that is not correct and its next step. Step 5 shows `uid=59000(agent)`. The last line is `M1-S3 DEMO PASSED`.

## Coverage

Each requirement of the sprint, with the cards that implement it. `carried` names the sprint that shows the rest.

| Requirement | Task | Carried to |
| --- | --- | --- |
| IMG-1 | M1-S3-T11b (M1-S3-T11 in part) | none |
| IMG-2 | M1-S3-T12, M1-S3-T12b | M2-S11, M3-S16 |
| IMG-3 | M1-S3-T12b | M1-S4 |
| IMG-4 | M1-S3-T12 | M2-S11 |
| IMG-5 to IMG-6 | M1-S3-T13 | M3-S16 |
| IMG-7 | M1-S3-T13 | M1-S5 |
| IMG-15 | M1-S3-T15 | none |
| IMG-16 | M1-S3-T08 | M3-S16 |
| IMG-17 | M1-S3-T09 (M1-S3-T11 in part) | M2-S10 |
| IMG-18 | M1-S3-T09 | M2-S11 |
| IMG-19 | M1-S3-T09 | none |
| IMG-20 | M1-S3-T03 | none |
| IMG-21 | M1-S3-T04 | none |
| IMG-22 | M1-S3-T01 | none |
| IMG-23 to IMG-24 | M1-S3-T04 | M2-S11 |
| IMG-25 to IMG-26 | M1-S3-T05 | none |
| IMG-39 | M1-S3-T15 | M3-S15, M4-S12 |
| IMG-40 to IMG-42 | M1-S3-T14 | M3-S15 |
| IMG-43 | M1-S3-T04 | none |
| IMG-44 | M1-S3-T08 | none |
| IMG-45 | M1-S3-T10 | none |
| TST-30 | M1-S3-T11 (M1-S3-T02 in part) | none |
| TST-31 | M1-S3-T08 | none |
| TST-47 | M1-S3-T10 | none |
| TST-51 | M1-S3-T11b | M2-S10, M3-S16 |
| TST-59 | M1-S3-T02 | none |
| TST-60 | M1-S3-T07 | none |
