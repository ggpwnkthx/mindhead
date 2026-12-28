# M1-S3 Image build

Milestone: M1 hosts
Sprint: M1-S3
Depends on: M1-S2
Requirements: IMG 1-7, 15-26, 39-45; TST 30-31, 47, 51, 59-60
Specifications: docs/specs/hosts/images.md, docs/specs/quality/testing.md
Tasks: 15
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

- D1: The image definitions in `images/` build on the local host through standard input of the engine, TRN-6 (M1-S3-T01, M1-S3-T11, M1-S3-T12).
- D2: Each download in an image definition has a pinned version and an integrity check, and a wrong hash stops the build, TST-30, TST-31, TST-47, TST-51, TST-59 and TST-60 (M1-S3-T02, M1-S3-T07, M1-S3-T08, M1-S3-T10, M1-S3-T11).
- D3: An image gets its name and labels from its contents, and a second build with the same inputs reuses it, IMG-20 to IMG-26 (M1-S3-T03, M1-S3-T04, M1-S3-T05).
- D4: A failed build gives failure or not known with the cause, and leaves no image in use, IMG-39 to IMG-43 (M1-S3-T04, M1-S3-T14, M1-S3-T15).
- D5: No secret goes into an image, a label, a build argument or the history of an image (M1-S3-T13).

## Tasks

### M1-S3-T01 Build one image from an image definition

- Size: medium
- Depends on: none
- Implements: IMG-22
- Read: docs/specs/hosts/images.md section 4.1; docs/specs/interfaces/data-model.md table 11 rows `mindhead.managed` and `mindhead.image`; docs/build/conventions.md section 2 row "Images"
- Files: create `images/helper/Containerfile`; create `src/controller/images/image-files.d.ts`; create `src/controller/images/image-files.ts`; create `src/controller/images/build.ts`; create `src/controller/images/build.test.ts`; create `tests/e2e/images.test.ts`

**Goal.** One function sends an image definition to the engine of a host and gives the image. This is the thin path that the other cards make wider.

**Steps**
1. Create `images/helper/Containerfile` with `ARG FROM_IMAGE`, `FROM ${FROM_IMAGE}` and `USER 59000:59000`. M1-S3-T12 adds the contents.
2. In `image-files.d.ts`, declare the modules `*Containerfile` and `*.sh`, each with `const text: string; export { text as default };`. In `image-files.ts`, import each file of `images/` with `with { type: "text" }` and export it as a named constant, for example `HELPER_CONTAINERFILE`. The program file then contains the definitions. No other file imports from `images/`.
3. In `build.ts`, export `type ImageType = "base" | "harness" | "workspace" | "helper" | "engine"` and `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }`. One file has the path `Dockerfile`: engines read this name from an archive.
4. Export `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<HostOutcome<MadeObject, EngineRefusal | "not_ours">>`.
5. It calls `ensureObject` of `src/controller/engine-results/make-object.ts` with the object `{ kind: "image", name }`, `stdin` from `makeTar(definition.files)` of `src/shared/tar.ts`, and `isOurs` that compares the label `mindhead.image` with the type.
6. The arguments are `build --tag <name>`, then `--label <name>=<value>` for `mindhead.managed=1`, `mindhead.image=<type>` and each of `labels`, then `--build-arg <name>=<value>` for each of `args`, then `-`. For the engine kind `docker`, add `--progress=plain`.
7. In the end-to-end test, build the helper image from `docker.io/library/ubuntu:26.04` with a name that contains `target.runId`, and remove it with `removeObject` at the end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-22: a build goes to the engine of the host as one command` | `src/controller/images/build.test.ts` | The fake engine gets `image inspect`, `build`, `image inspect`. The `build` call has the labels, the arguments and `-`, and its input is a tar archive with `Dockerfile`. |
| `IMG-22: no command gets or sends a Mindhead image` | same | `calls()` has no `pull` and no `push`, and no name of a registry before `mindhead/`. |
| `IMG-22: the image is on the host with its labels` | `tests/e2e/images.test.ts` | `inspectObject` finds the image with `mindhead.managed` `1` and `mindhead.image` `helper`. Its user is `59000:59000`. |

**Acceptance**

```sh
bun test src/controller/images/build.test.ts
bun test tests/e2e/images.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `podman images --filter label=mindhead.managed=1` lists the image during the test, and does not list it after the test.
- [ ] The definition of an image is in `images/`, not in a TypeScript text.

**Common mistakes.** Do not write the archive to a file. Do not name the file `Containerfile` in the archive.

### M1-S3-T02 Pin the operating system image and the downloads

- Size: medium
- Depends on: M1-S3-T01
- Implements: TST-59
- Read: docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `images/pins.json`; create `scripts/images/newest-pins.ts`; create `scripts/images/newest-pins.test.ts`; create `src/controller/images/pins.ts`; create `src/controller/images/pins.test.ts`; change `src/testing/e2e-target.ts`

**Goal.** One file has the digest of Ubuntu and the exact versions and hashes of Node, Bun and npm, and a tool finds the newest values.

**Steps**
1. In `pins.ts`, import `images/pins.json`, check it with a `zod` schema and export `PINS`. The form is `{ osImage: { name, digest }, packages: { node: { version, x86_64: { name, integrity }, arm64: { name, integrity } }, bun: { ... the same ... }, npm: { version, name, integrity } } }`.
2. A digest matches `^sha256:[0-9a-f]{64}$`. An integrity value matches `^sha512-[A-Za-z0-9+/]{86}==$`. A version matches `^\d+\.\d+\.\d+$`.
3. The three downloads are packages of the npm type, because a build gets data from the package registry and from no other download server: `node-linux-x64` and `node-linux-arm64`, `@oven/bun-linux-x64` and `@oven/bun-linux-aarch64`, `npm`.
4. Export `DEFAULT_OS_IMAGE`, the text `<name>@<digest>` without a tag.
5. In `newest-pins.ts`, export the pure function `makePins(input): Pins` that takes the answers of the registries as data. The newest version of a package is the highest version without a hyphen; for Node, take the highest version with an even main number.
6. The main part of the script reads `https://registry.npmjs.org/<package>`, and the header `docker-content-digest` of the manifest list `library/ubuntu:26.04` from `registry-1.docker.io` with an anonymous token of `auth.docker.io`. It prints the new `pins.json`. With `--write` it writes the file.
7. Run `bun scripts/images/newest-pins.ts --write` one time. Set the test image of `src/testing/e2e-target.ts` and of the tests in `tests/e2e/` to `DEFAULT_OS_IMAGE`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-59: the default operating system image has a digest` | `src/controller/images/pins.test.ts` | `DEFAULT_OS_IMAGE` matches `^docker\.io/library/ubuntu@sha256:[0-9a-f]{64}$`. |
| `TST-30: each package has an exact version and a hash` | same | The schema accepts `images/pins.json`, and refuses a version `^1.2.3`, a version `latest` and a hash of the type `sha1`. |
| `TST-59: the newest values come from the answers of the registries` | `scripts/images/newest-pins.test.ts` | Recorded answers with a pre-release version and an odd Node version give the expected pins. |

**Acceptance**

```sh
bun test src/controller/images/pins.test.ts scripts/images/newest-pins.test.ts
bun scripts/images/newest-pins.ts | head -3
bun run check
```

Expected: `3 pass`, `0 fail`; the start of a JSON object with `osImage`; exit code 0.

**Done when**
- [ ] No test contacts a registry: `newest-pins.test.ts` calls `makePins` only.
- [ ] The digest is that of the manifest list, which has the two processor types, and not that of one platform.

**Common mistakes.** `podman image inspect --format '{{.Digest}}'` can give the digest of one platform. Use the header of the registry.

### M1-S3-T03 Name an image by its build inputs

- Size: small
- Depends on: M1-S3-T01
- Implements: IMG-20
- Read: docs/specs/hosts/images.md section 4.5
- Files: create `src/controller/images/image-name.ts`; create `src/controller/images/image-name.test.ts`

**Goal.** Two builds with the same inputs have the same name, and each change of an input gives a new name.

**Steps**
1. Export `imageName(definition: ImageDefinition): string`. `ImageDefinition` is in `build.ts`. The result is `localhost/mindhead/<type>:<hash>`.
2. The hash is the first 32 hexadecimal digits of the SHA-256 of one JSON text with: the type; the network or `null`; the arguments and the labels as lists of pairs in the sequence of their names; the files as a list of path, mode and SHA-256 of the contents, in the sequence of their paths.
3. Add nothing else to the hash. The name of the operating system image, the versions, the package registry, the certificates and the digest of a custom image are all in an argument or in a file of the definition.
4. Export `isMindheadImageName(text: string): boolean` for the pattern `^localhost/mindhead/(base|harness|workspace|helper|engine):[0-9a-f]{32}$`.
5. Change the type of the parameter `name` of `buildImage` in no way: a caller gives `imageName(definition)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-20: each build input changes the name` | `src/controller/images/image-name.test.ts` | Starting from one definition, change one at a time: one byte of a file, a mode, a path, the operating system image, a version, the package registry, the network, one certificate byte, the digest of a custom image. Each name is different from all others. |
| `IMG-20: the sequence of the inputs has no effect` | same | Files, arguments and labels in a different sequence give the same name. |
| `IMG-20: the name has its form` | same | The name passes `isMindheadImageName`. A name with a different first part does not. |

**Acceptance**

```sh
bun test src/controller/images/image-name.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The function reads no time and no random value.
- [ ] A new field of `ImageDefinition` cannot be forgotten: the function uses a destructuring of all fields, and the type check fails for a field that is not used.

### M1-S3-T04 Reuse an image and build it one time for many callers

- Size: medium
- Depends on: M1-S3-T03
- Implements: IMG-21, IMG-23, IMG-24, IMG-43
- Read: docs/specs/hosts/images.md sections 4.5 and 4.6
- Files: create `src/controller/images/image-builder.ts`; create `src/controller/images/image-builder.test.ts`

**Goal.** Two starts that need the same absent image cause one build, and the end of one start does not end the build of the other.

**Steps**
1. Export `createImageBuilder(): ImageBuilder` with `ensure(request: ImageRequest): Promise<HostOutcome<{ name: string; id: string; built: boolean }, BuildRefusal>>`.
2. `type ImageRequest = { hostId: string; engine: EngineAccess; definition: ImageDefinition; signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }`. `type BuildRefusal = EngineRefusal | "not_ours"`.
3. `ensure` calls `buildImage` of `build.ts` with `imageName(definition)`. That function reads the image first, thus an image that is there needs no build. `built` is `made` of its result.
4. Keep a map of builds in progress with the key `<hostId> <name>`. A second request with the same key waits for the same promise and gets the same output lines from then on.
5. Each build has its own `AbortController`. If `signal` of one request aborts, that request gets `hostUnknown("cancelled", ...)` at once. The build stops only when no request waits for it any more.
6. Delete the entry of the map when the build ends, with each result. Thus a new request after a failure starts a new build. Keep no list of failed builds.
7. Requests for different hosts share nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-21: an image that is on the host needs no build` | `src/controller/images/image-builder.test.ts` | The fake engine answers `image inspect`. `calls()` has no `build`, and `built` is `false`. |
| `IMG-23: two requests give one build` | same | Two requests at the same time for an absent image. `calls()` has one `build`, and the two results have the same `id`. |
| `IMG-24: the build continues for the second request` | same | The first request aborts during the build. It gets `cancelled`. The build ends, and the second request gets `success`. |
| `IMG-23: the last request that ends also ends the build` | same | The two requests abort. The process of the build gets `SIGTERM`. |
| `IMG-43: a new request after a failed build starts a new build` | same | The first build is refused, the second one succeeds. `calls()` has two `build` commands. |

**Acceptance**

```sh
bun test src/controller/images/image-builder.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The map has no entry after each test.
- [ ] A failed build leaves no name that a caller can use: the result has no `name`.

### M1-S3-T05 Limit the time of a build and of a download

- Size: small
- Depends on: M1-S3-T04
- Implements: IMG-25, IMG-26
- Read: docs/specs/hosts/engine-results.md section 5, the list after ENG-8
- Files: change `src/controller/images/build.ts`; create `src/controller/images/pull.ts`; create `src/controller/images/time-limits.test.ts`

**Goal.** A build ends after 45 minutes and the download of an image after 30 minutes, with the result not known.

**Steps**
1. In `build.ts`, export `BUILD_TIME_LIMIT_MS = 2700000 // IMG-25` and give it to `ensureObject` as `timeLimitMs`.
2. In `pull.ts`, export `PULL_TIME_LIMIT_MS = 1800000 // IMG-26` and `pullImage(engine: EngineAccess, reference: string, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<HostOutcome<ObjectData, EngineRefusal>>`.
3. `reference` must have a digest: `^[a-z0-9][A-Za-z0-9._:/-]*@sha256:[0-9a-f]{64}$`. A different text throws a `Bug`: the caller made it.
4. `pullImage` reads the image first with `inspectObject`. If it is there, send no `pull`. A read that is not `success` goes back to the caller.
5. Else send `pull <reference>` with `changeEngine` and the limit, then read the image again. After `unknown`, the read decides: an image that is there is `success`, all else gives the first result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-25: a build stops after 45 minutes` | `src/controller/images/time-limits.test.ts` | With a hanging `build` and a `TestClock`: open at 2699999 ms, `unknown` with `time_limit` at 2700000 ms. The process ends. The next call is `image inspect`. |
| `IMG-26: a download stops after 30 minutes` | same | The same for `pull` with 1799999 and 1800000 ms. |
| `IMG-26: a download that is not necessary is not sent` | same | The image is there: `calls()` has no `pull`. The read of the image hangs: `calls()` has no `pull`, and the result is `unknown`. |

**Acceptance**

```sh
bun test src/controller/images/time-limits.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two limits are the only time limits of image commands above 120 seconds.
- [ ] The time that a request waits for a build of a different request does not start the limit again.

### M1-S3-T06 Make the stand-in for a download server

- Size: medium
- Depends on: M1-S3-T05
- Implements: none
- Read: docs/build/conventions.md section 6.5; docs/specs/hosts/images.md section 4.4
- Files: create `src/testing/download-server.ts`; create `src/testing/download-server.test.ts`; create `src/testing/certificates.ts`

**Goal.** Tests get a real HTTP or HTTPS server on this machine that serves set files, refuses, or changes one byte.

**Steps**
1. Export `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>`. It listens on `127.0.0.1` and a free port with `Bun.serve`.
2. `DownloadServer` has `url: string`, `serve(path: string, body: Uint8Array, headers?: Record<string, string>): void`, `requests(): { path: string; authorization?: string }[]`, `setMode(mode: ServerMode): void` and `stop(): Promise<void>`.
3. `type ServerMode = { kind: "normal" } | { kind: "status"; status: number } | { kind: "change_one_byte"; path: string } | { kind: "stop_after"; path: string; bytes: number }`. `change_one_byte` changes the last byte of the body. An unknown path gives 404.
4. Export `servePackage(server, name: string, version: string, files: Record<string, string>): { integrity: string }`. It makes a `.tgz` with the files below `package/` (use `makeTar` of `src/shared/tar.ts` and `Bun.gzipSync`), serves it at `/<name>/-/<last part of name>-<version>.tgz`, and gives `sha512-<base64>`.
5. In `certificates.ts`, export `makeTestAuthority(): Promise<TestAuthority>` and `makeTestCertificate(authority): Promise<TestCertificate>` for the address `127.0.0.1` with a life of 2 days, through the program `openssl` and a temporary directory. A certificate has `{ certificate, key, authorityPem }` as text.
6. Each key is new for each run. Write no key into the build tree.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the server serves, refuses and changes a byte` | `src/testing/download-server.test.ts` | `curl` gets the exact bytes, status 401 in the mode `status`, and a body with one different byte in the mode `change_one_byte`. |
| `a package has the hash that npm uses` | same | The integrity value of `servePackage` equals `sha512-` and the base64 of `openssl dgst -sha512 -binary` for the downloaded file. |
| `a certificate is valid only with its authority` | same | `curl --cacert <authority>` succeeds. `curl` without it fails with exit code 60. |
| `the server records each request` | same | After two requests, `requests()` has the two paths. |

**Acceptance**

```sh
bun test src/testing/download-server.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `stop()` closes the port and removes the temporary directory.
- [ ] No file below `src/testing/` contains a private key.

**Out of scope.** The stand-in `registry-server` with a harness package (M3-S6) can use this server.

### M1-S3-T07 Refuse a damaged operating system image

- Size: medium
- Depends on: M1-S3-T06
- Implements: TST-60
- Read: docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `src/testing/container-registry.ts`; create `src/testing/container-registry.test.ts`; create `tests/e2e/image-digest.test.ts`

**Goal.** Tests get a small container registry on this machine, and an image whose contents do not match its digest stops the work.

**Steps**
1. Export `startContainerRegistry(): Promise<ContainerRegistry>` on top of `startDownloadServer` of `src/testing/download-server.ts`. The interface of a container registry for a download is a set of static paths: `/v2/` (status 200), `/v2/<name>/manifests/<tag or digest>` and `/v2/<name>/blobs/<digest>`.
2. `ContainerRegistry` has `address: string` (`127.0.0.1:<port>`), `push(name: string, tag: string, files: Record<string, string>): { digest: string }`, `remove(name: string, digest: string): void`, `server: DownloadServer` and `engineEnvironment(): Record<string, string>`.
3. `push` makes one uncompressed layer with `makeTar`, a config JSON (`architecture` `amd64`, `os` `linux`, `rootfs.diff_ids`) and a manifest of the type `application/vnd.oci.image.manifest.v1+json`. It serves them with the header `Docker-Content-Digest`. A second `push` with the same tag moves the tag and keeps the old digest.
4. `engineEnvironment` writes a file `registries.conf` with `[[registry]]`, `location = "<address>"` and `insecure = true` into a temporary directory, and gives `CONTAINERS_REGISTRIES_CONF=<path>`. A test adds it to `route.env` of the engine access.
5. In the end-to-end test, push an image, set the mode `change_one_byte` for the path of its layer, and call `pullImage` of `src/controller/images/pull.ts` with the digest. Do the same with the manifest path.
6. Then build a definition whose `FROM_IMAGE` is this reference and read the image name of the definition.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-60: the registry gives an image to a real client` | `src/testing/container-registry.test.ts` | A request for the manifest by tag and by digest gives the same bytes, and their SHA-256 is the digest. The blob paths give the layer and the config. |
| `TST-60: a moved tag keeps the old digest` | same | After two pushes with one tag, the tag gives the second digest and the first digest is still served. |
| `TST-60: an image that does not match its digest is refused` | `tests/e2e/image-digest.test.ts` | With one changed byte in the layer, and then in the manifest, `pullImage` is not `success`, and `inspectObject` says that the image is absent. |
| `TST-60: a build from a damaged operating system image makes no image` | same | `buildImage` is not `success`, and the name of the definition is absent on the host. |
| `TST-60: the undamaged image is accepted` | same | In the mode `normal`, the same reference gives `success`, and `inspectObject` gives the image. |

**Acceptance**

```sh
bun test src/testing/container-registry.test.ts
bun test tests/e2e/image-digest.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test removes its images from the engine.
- [ ] No product code has an option that switches the certificate check of a registry off.

### M1-S3-T08 Download a package only with the correct hash

- Size: medium
- Depends on: M1-S3-T06
- Implements: IMG-16, IMG-44, TST-31
- Read: docs/specs/hosts/images.md section 4.4; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `images/base/Containerfile`; create `images/scripts/fetch-package.sh`; change `src/controller/images/image-files.ts`; create `src/controller/images/base-image.ts`; create `src/controller/images/base-image.test.ts`; create `tests/e2e/image-downloads.test.ts`

**Goal.** The first stage of the base image gets Node, Bun and npm from the package registry of the settings, and stops for a wrong hash.

**Steps**
1. Create `fetch-package.sh` with `set -eu`. Its arguments are the package name, the version, the integrity value and a target directory. The address is `${REGISTRY}/<name>/-/<last part of name>-<version>.tgz`.
2. Download with `curl --silent --show-error --fail-with-body --output <file> --write-out '%{http_code}'` and without `--location`: a redirect to a different server is a failure. The status 401 or 403 prints `mindhead-cause: registry_sign_in` and exits with 1. The status 404 prints `mindhead-cause: not_found`.
3. Compare `sha512-$(openssl dgst -sha512 -binary <file> | openssl base64 -A)` with the integrity value. If it differs, delete the file, print `mindhead-cause: hash_not_correct` and exit with 1. Then unpack with `tar --strip-components=1`.
4. Create `images/base/Containerfile` with the first stage `downloads`: `ARG OS_IMAGE`, `FROM ${OS_IMAGE} AS downloads`, the installation of `ca-certificates`, `curl` and `openssl` with `apt-get install --yes --no-install-recommends`, and one `RUN` for each package with its arguments. Take the script from the build context with `COPY`.
5. In `base-image.ts`, export `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` and `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition`. The arguments `OS_IMAGE`, `REGISTRY`, and the name, version and integrity of each package come from its two parameters. It selects the package for the processor.
6. The end-to-end test builds a definition from `baseImageDefinition` with pins of `servePackage` packages, `network: "host"` and the address of the stand-in server. End the stage in the `Containerfile` with the comment line `# end of stage downloads`. The test uses a copy of the definition whose `Dockerfile` text stops at this line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-31: a package with one changed byte stops the build` | `tests/e2e/image-downloads.test.ts` | In the mode `change_one_byte` for each of the three packages, one at a time: the build is not `success`, the output has `mindhead-cause: hash_not_correct`, and the image name is absent. |
| `IMG-16: each package comes from the registry of the settings` | same | The build succeeds, `requests()` of the server has the three paths, and the output has no `registry.npmjs.org`. |
| `IMG-44: a registry that needs a sign-in stops the build` | same | In the mode `status` 401, the output has `mindhead-cause: registry_sign_in`. |
| `IMG-16: the definition has one address for all packages` | `src/controller/images/base-image.test.ts` | With `registry` `https://npm.example`, the only address of a package registry in the arguments is this one, and no file of the definition contains `registry.npmjs.org`. |
| `TST-31: each package has its pinned hash in the definition` | same | The arguments have the three integrity values of `PINS` for the processor type. |

**Acceptance**

```sh
bun test src/controller/images/base-image.test.ts
bun test tests/e2e/image-downloads.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `fetch-package.sh` is the only file in `images/` that calls `curl`.
- [ ] The option `--insecure` or `-k` is in no file of `images/`.

### M1-S3-T09 Trust the certificates of the person

- Size: medium
- Depends on: M1-S3-T08
- Implements: IMG-17, IMG-18, IMG-19
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/controller/images/certificates.ts`; create `src/controller/images/certificates.test.ts`; change `images/base/Containerfile`; change `src/controller/images/base-image.ts`; change `tests/e2e/image-downloads.test.ts`

**Goal.** A build in a company with its own certificate authority works, and a server that nobody trusts is still refused.

**Steps**
1. Export `readCertificateFile(path: string): Outcome<string[], "file_not_readable" | "no_certificate">`. It reads the file and gives each block from `-----BEGIN CERTIFICATE-----` to `-----END CERTIFICATE-----`. The message of a failure has the path.
2. A file with `PRIVATE KEY` in it gives `no_certificate` with a message that says that the file must contain certificates only.
3. `BuildSettings.certificates` has these texts. `baseImageDefinition` adds each one as the file `certificates/mindhead-<n>.crt` to the definition. Without a certificate, add an empty file `certificates/none`, so that `COPY certificates/ ...` always works.
4. In the `Containerfile`, in the stage `downloads` and in each later stage from the operating system image: install `ca-certificates`, then `COPY certificates/ /usr/local/share/ca-certificates/`, then `RUN update-ca-certificates`, before the first download with encryption.
5. Set `ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt` in the last stage, because Node has its own list of authorities.
6. In the end-to-end test, use `startDownloadServer({ tls })` with a certificate of `makeTestAuthority`, one time with the authority in `certificates` and one time without it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-17: a build trusts the authority of the certificate file` | `tests/e2e/image-downloads.test.ts` | With the authority, the three packages come from the HTTPS stand-in and the build succeeds. In a container of the image, `curl` to the same server succeeds without an option. |
| `IMG-19: a certificate that nobody trusts stops the build` | same | Without the authority, the build is not `success` and the output has the certificate error of `curl`. |
| `IMG-18: an absent certificate file stops before the build` | `src/controller/images/certificates.test.ts` | An absent path and a path without read permission give `file_not_readable` with the path in the message. |
| `IMG-17: each certificate is one file of the definition` | same | A file with two certificates gives two files in the definition of the base image. A file with a private key is refused. |

**Acceptance**

```sh
bun test src/controller/images/certificates.test.ts
bun test tests/e2e/image-downloads.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No definition file has an option that switches a certificate check off, shown by a search for `insecure`, `strict-ssl` and `no-check-certificate`.
- [ ] The certificate texts are in the image name, because they are files of the definition.

### M1-S3-T10 Refuse a wrong system and an unsigned package

- Size: medium
- Depends on: M1-S3-T09
- Implements: IMG-45, TST-47
- Read: docs/specs/hosts/images.md section 4.4, the last three paragraphs; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `images/scripts/check-system.sh`; create `images/scripts/install-packages.sh`; change `images/base/Containerfile`; change `src/controller/images/image-files.ts`; create `tests/e2e/image-system.test.ts`

**Goal.** A build stops for an operating system image that is not Ubuntu, and for an operating system package without a correct signature.

**Steps**
1. Create `check-system.sh`. If `/etc/os-release` has no line `ID=ubuntu`, it prints `mindhead-cause: system_not_ubuntu` and exits with 1. It uses only functions of `sh`, because the image can have no other program.
2. Create `install-packages.sh` with `set -eu`. Its arguments are package names. It runs `apt-get update` with `--error-on=any`, then `apt-get install --yes --no-install-recommends` for the names, then deletes `/var/lib/apt/lists/*`.
3. Do not use `--allow-unauthenticated`, `trusted=yes` or `Acquire::AllowInsecureRepositories`. `apt-get` then refuses a package list without a correct signature.
4. In `images/base/Containerfile`, run `check-system.sh` as the first `RUN` of each stage from the operating system image. Use `install-packages.sh` for each installation of a package, also for the one of the stage `downloads`.
5. In the end-to-end test, make a local test image from `DEFAULT_OS_IMAGE` whose `/etc/os-release` has `ID=debian`, and use its name as `osImage`.
6. Make a second test image from `DEFAULT_OS_IMAGE` whose `/etc/apt/sources.list.d/ubuntu.sources` names the stand-in server with the suite `test`. Serve `/dists/test/InRelease` with a text that has no signature, and a `Packages` file.
7. Remove the test images at the end of the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-45: an image that is not Ubuntu stops the build` | `tests/e2e/image-system.test.ts` | The build is not `success`, the output has `mindhead-cause: system_not_ubuntu`, and no package server got a request. |
| `TST-47: a package list without a signature stops the build` | same | The build from the second test image is not `success`, the output of `apt-get` says that the repository is not signed, and the image name is absent. |
| `TST-47: no definition switches the signature check off` | same | No file of `images/` has one of the three texts of step 3. |

**Acceptance**

```sh
bun test tests/e2e/image-system.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `install-packages.sh` is the only file in `images/` that calls `apt-get install`.
- [ ] The script `check-system.sh` runs before each network access.

### M1-S3-T11 Put the tools into the base image

- Size: medium
- Depends on: M1-S3-T10
- Implements: IMG-1, TST-30, TST-51
- Read: docs/specs/hosts/images.md table 2
- Files: change `images/base/Containerfile`; change `src/controller/images/base-image.ts`; create `src/controller/images/definitions.test.ts`; create `tests/e2e/base-image.test.ts`; change `src/testing/e2e-target.ts`

**Goal.** The base image has each tool of table 2, with Node, Bun and npm in the pinned versions.

**Steps**
1. Add the last stage `base` to the `Containerfile`: `FROM ${OS_IMAGE} AS base`, the system check, the certificates of M1-S3-T09, and one call of `install-packages.sh` with all packages.
2. The packages are: `git git-lfs gh patch diffutils ripgrep fd-find jq less file curl openssl openssh-client zip unzip xz-utils zstd bzip2 python3 python3-pip python3-venv gcc g++ make pkg-config procps lsof tini ca-certificates libatomic1 libstdc++6`.
3. Make the link `/usr/local/bin/fd` to `/usr/bin/fdfind`. Ubuntu gives the program this name.
4. Copy Node, Bun and npm from the stage `downloads` to `/opt/mindhead/node`, `/opt/mindhead/bun` and `/opt/mindhead/npm`. Make links in `/usr/local/bin` for `node`, `bun`, `npm` and `npx`. M1-S3-T12 changes the location of the libraries.
5. Get the clients with `apt-get download docker.io docker-compose-v2` and `dpkg-deb --extract` in the stage `downloads`, and copy only `/usr/bin/docker` and `/usr/libexec/docker/cli-plugins/docker-compose`. The full package `docker.io` contains an engine that a workspace must not have. `apt-get download` compares the hash with the signed package list. Install the package `podman-remote` in `base` and link `/usr/local/bin/podman` to it.
6. In `e2e-target.ts`, add `baseImage(): Promise<string>` to `E2eTarget`. It makes the image one time for each target with `createImageBuilder` and the pins of the product, and gives its name. It does not remove it, because its content name lets the next run use it.
7. In `definitions.test.ts`, read each file of `images/` as text and list each line with `curl`, `wget`, `apt-get`, `npm`, `ADD http` or `FROM`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-1: each tool of table 2 starts in the base image` | `tests/e2e/base-image.test.ts` | One container runs `git git-lfs gh patch diff rg fd jq less file curl openssl zip unzip xz zstd node npm bun python3 gcc make pkg-config docker podman ps lsof tini` with `--version`, `ssh -V`, `bzip2 --help`, `docker compose version`, `python3 -m pip --version` and `python3 -m venv /tmp/v`. Each exit code is 0. |
| `TST-30: the image has the pinned versions of Node, Bun and npm` | same | `node --version`, `bun --version` and `npm --version` give the versions of `images/pins.json`. |
| `TST-51: each download of a definition has an integrity check` | `src/controller/images/definitions.test.ts` | Each `curl` line is in `fetch-package.sh`; each `apt-get` line is in `install-packages.sh` or is `apt-get download`; each `FROM` names an argument or a stage; there is no `wget`, no `npm install` and no `ADD http`. |
| `TST-30: a definition has no version that can change` | same | No file of `images/` contains `latest`, and no argument for a version has a default value. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/base-image.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The image contains no program `dockerd` and no `containerd`.
- [ ] A second run of the test file sends no `build` command.

**Common mistakes.** The first build takes several minutes. Set no time limit in the test below that of `forEachTarget`; if 300000 ms is too short for the first build, build the image in `beforeAll` of the file with its own limit of 45 minutes.

### M1-S3-T12 Put the Mindhead programs into the workspace image

- Size: medium
- Depends on: M1-S3-T11
- Implements: IMG-2, IMG-3, IMG-4
- Read: docs/specs/hosts/images.md sections 4.1 and 4.2
- Files: create `images/workspace/Containerfile`; create `images/scripts/bundle-programs.sh`; create `images/scripts/add-agent-user.sh`; change `images/base/Containerfile`; create `src/controller/images/workspace-image.ts`; create `tests/e2e/workspace-image.test.ts`; change `src/controller/images/definitions.test.ts`

**Goal.** The workspace image has the user of the agent and all Mindhead programs below `/opt/mindhead`, with the libraries that they need.

**Steps**
1. Create `bundle-programs.sh`, which runs in a stage `bundle` of the base image. It copies `node`, `tini`, `docker`, `docker-compose` and the libraries that `ldd` names to `/opt/mindhead/bin` and `/opt/mindhead/lib`, with `/lib64/ld-linux-x86-64.so.2` (on `arm64`: `/lib/ld-linux-aarch64.so.1`). A line `not found` of `ldd` stops the build.
2. For these four programs, run `patchelf --set-interpreter /opt/mindhead/lib/<loader> --set-rpath /opt/mindhead/lib`. `patchelf` is a package of the stage `bundle` only. Do not change `bun` in this way: a program that Bun made keeps data after its own end. It needs only an old `glibc`.
3. Copy `podman-remote` to `/opt/mindhead/libexec/podman`, with its libraries, and write `/opt/mindhead/bin/podman` as a shell script that runs `exec /opt/mindhead/lib/<loader> --library-path /opt/mindhead/lib /opt/mindhead/libexec/podman "$@"`.
4. The base image takes `/opt/mindhead` from the stage `bundle`. All links of `/usr/local/bin` for `node`, `npm`, `npx`, `bun`, `docker` and `podman` lead into it. Link `/usr/libexec/docker/cli-plugins/docker-compose` to `/opt/mindhead/bin/docker-compose`.
5. Create `add-agent-user.sh`: make the group and the user `agent` with the identifier 59000, the home directory `/home/agent` and the shell `/bin/bash` (or `/bin/sh`). Make the directory `/workspace` for this user. If the identifier is in use by a different name, exit with 1.
6. In `workspace-image.ts`, export `type MindheadFiles = readonly { path: string; mode: number; contents: Uint8Array }[]` and `workspaceImageDefinition(from: string, programs: MindheadFiles): ImageDefinition`, and the same for `helperImageDefinition`. Each path must start with `/opt/mindhead/`. M2-S5 gives the supervisor and the agent command. Until then the product gives one file, `/opt/mindhead/version`, with the product version.
7. The workspace `Containerfile` has `FROM ${FROM_IMAGE}`, the copy of the programs, `add-agent-user.sh`, `ENV PATH=/home/agent/.local/bin:/opt/mindhead/bin:${PATH}` and `USER 59000:59000`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-2: each Mindhead program is below its directory` | `tests/e2e/workspace-image.test.ts` | Compare the file list of the image with that of `DEFAULT_OS_IMAGE` and the package lists of `dpkg`. Each other regular file is below `/opt/mindhead`, `/home/agent`, `/etc`, `/var` or `/usr/share`. `readlink -f` of `node` and `docker` is below `/opt/mindhead`. |
| `IMG-3: the image has the user of the agent` | same | `id` prints `uid=59000(agent) gid=59000(agent)`, and `getent passwd agent` has `/home/agent`. |
| `IMG-2: the bundled programs use the bundled library` | same | `patchelf --print-interpreter`, run in the base stage, gives `/opt/mindhead/lib/` for the four programs. `node -p process.execPath` is `/opt/mindhead/bin/node`. |
| `IMG-4: a definition exists for each processor type` | `src/controller/images/definitions.test.ts` | `baseImageDefinition` for `x86_64` and `arm64` gives different packages and different names. The image that the test target builds is that of its own processor. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/workspace-image.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `MindheadFiles` is the only way for a program of Mindhead to get into an image.
- [ ] The helper image has no harness and the same programs directory.

**Out of scope.** The harness image (M3-S6 with the first harness; M3-S3 with the scripted harness) and the engine image (M2-S10).

### M1-S3-T13 Keep secrets out of images and settings

- Size: small
- Depends on: M1-S3-T12
- Implements: IMG-5, IMG-6, IMG-7
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/shared/registry-address.ts`; create `src/shared/registry-address.test.ts`; create `tests/e2e/image-secrets.test.ts`; change `src/controller/images/build.ts`; change `src/controller/images/build.test.ts`

**Goal.** An address with a password is refused, and nothing that the controller knows as a secret can get into an image.

**Steps**
1. Export `parseRegistryAddress(text: string): Outcome<string, "address_not_valid" | "address_has_login">`. It accepts `http` and `https` addresses without a query and without a fragment, and gives the address without a `/` at its end. A user name or a password gives `address_has_login`. The message does not repeat the text of the address.
2. The parameter `registry` of `BuildSettings` comes from this function only. Add this to the comment of the field.
3. In `buildImage`, refuse a definition with a `Bug` if the name of an argument or a label matches `(token|secret|password|key)` without a difference between capital and small letters. The build arguments of the product have no such name.
4. The environment of the engine command contains the environment of the controller. The definitions must not use it: no `Containerfile` has an `ARG` that `ImageDefinition.args` does not set.
5. In the end-to-end test, set two environment variables with random texts, write one random text into `<home>/config/keys.json` and one into a file of a git repository. Build the base, the helper and the workspace image with a changed label, so that the engine makes them again.
6. Search for the four texts in `podman image inspect`, in `podman history --no-trunc --format json` and in the archive of `podman save`, read as a stream.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-7: an address with a user name or a password is refused` | `src/shared/registry-address.test.ts` | `https://a:b@registry.example`, `https://token@registry.example` and `ftp://x` are refused, and the message has neither `a:b` nor `token`. `https://registry.example/npm/` gives the address without the last `/`. |
| `IMG-6: a definition with the name of a secret is refused` | `src/controller/images/build.test.ts` | An argument `NPM_TOKEN` throws a `Bug`, and no command starts. |
| `IMG-5 IMG-6: no known secret is in an image` | `tests/e2e/image-secrets.test.ts` | The four random texts are absent from the files, the labels and the history of the three images. |

**Acceptance**

```sh
bun test src/shared/registry-address.test.ts src/controller/images/build.test.ts
bun test tests/e2e/image-secrets.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The type `ImageDefinition` has no field for a secret.
- [ ] The search reads the full archive, also compressed layers after their expansion.

### M1-S3-T14 Tell the cause of a failed build

- Size: medium
- Depends on: M1-S3-T13
- Implements: IMG-40, IMG-41, IMG-42
- Read: docs/specs/hosts/images.md section 4.9 with table 3
- Files: create `src/shared/build-failure.ts`; create `src/shared/build-failure.test.ts`; change `src/controller/images/image-builder.ts`; change `src/controller/images/image-builder.test.ts`

**Goal.** A person who reads a failed build gets the type of the image, one of the causes of table 3, the next step and the last 40 lines.

**Steps**
1. Export `type BuildCause = "no_connection" | "certificate" | "refused" | "registry_sign_in" | "system_not_ubuntu" | "not_found" | "hash_not_correct" | "no_space" | "programs_absent" | "time_limit" | "not_known"`, one for each row of table 3.
2. Export `findBuildCause(output: string, hostCause: HostCause | undefined): BuildCause`. A line `mindhead-cause: <word>` of a Mindhead script decides first. Then the host cause `time_limit` gives `time_limit`.
3. Then compare the output with an ordered list: `no space left on device`; `certificate` with `verify failed`, `unknown authority` or `self-signed`; `sha256` or `digest` with `mismatch` or `did not match`; `not signed` and `hash sum mismatch` (`hash_not_correct`); `manifest unknown`, `unable to locate package`, `not found`; `denied`, `unauthorized`, `authentication required`; `could not resolve`, `connection refused`, `connection timed out`, `network is unreachable`, `i/o timeout`. A text that no entry has gives `not_known`.
4. Export `buildFailureText(type: string, cause: BuildCause, lines: readonly string[]): { what: string; cause: string; nextStep: string; output: string[] }`. The texts for the cause and the next step are a table in this file, from table 3. `output` has the last 40 lines without control characters except the tab.
5. Export `LAST_OUTPUT_LINES = 40 // IMG-41`.
6. In `image-builder.ts`, keep the last 40 lines of each build. For a result that is not `success`, add `build: { type, cause, lines }` to the result: `type BuildFailure = (failure or unknown of HostOutcome) & { build: ... }`.
7. The output of a build is text from outside. It goes to a person only, and never into a command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-40: each condition of table 3 gives its cause and its next step` | `src/shared/build-failure.test.ts` | One recorded output for each row, from Podman, `apt-get` or a Mindhead script. Each one gives the cause of its row, and a next step with the text of the row, for example `build.caFile` or `mindhead prune`. |
| `IMG-41: the last 40 lines are shown` | same | An output of 100 lines gives the lines 61 to 100. An escape sequence in a line is absent. |
| `IMG-42: an unknown text gives a cause that is not known` | same | Exit code 1 with `xyz` gives `not_known`, and the text of the cause has the words `not known`. |
| `IMG-40 IMG-41: a failed build gives type, cause and lines` | `src/controller/images/image-builder.test.ts` | The fake engine prints 50 lines with `no space left on device` and exits with 1. The result has the type `base`, the cause `no_space` and 40 lines. |

**Acceptance**

```sh
bun test src/shared/build-failure.test.ts src/controller/images/image-builder.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `findBuildCause` never gives a cause only because of the exit code.
- [ ] The next step for `hash_not_correct` does not tell the person to try again.

### M1-S3-T15 Show the progress of a build and use its network

- Size: medium
- Depends on: M1-S3-T14
- Implements: IMG-15, IMG-39
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/controller/images/image-set.ts`; create `src/controller/images/image-set.test.ts`; change `src/controller/images/build.ts`; create `scripts/dev/demo-m1-s3.ts`; change `tests/e2e/workspace-image.test.ts`

**Goal.** One call makes the images of a workspace in their sequence, reports each line of progress, and uses the network of the settings.

**Steps**
1. In `build.ts`, add `--network <value>` to the arguments if `definition.network` has a value. Without a value, add no such option.
2. Export `type ImageProgress = { type: ImageType; line: string }` and `ensureWorkspaceImages(builder: ImageBuilder, request: { hostId: string; engine: EngineAccess; settings: BuildSettings; programs: MindheadFiles; signal?: AbortSignal; onProgress: (progress: ImageProgress) => void }): Promise<HostOutcome<{ base: string; helper: string; workspace: string; built: ImageType[] }, BuildRefusal>>`.
3. Make the base image first. Then make the helper image and the workspace image from it, one after the other. Each definition gets `settings.network`. Stop at the first result that is not `success` and return it.
4. Cut the output into lines. Call `onProgress` for the last full line of each piece of output, without control characters, with the type of the image. Keep an incomplete line until its end comes.
5. M3-S3 and M3-S6 put a harness image between the base image and the workspace image. Leave no code for this now.
6. Create `scripts/dev/demo-m1-s3.ts` with `podman`. Step 1 makes the images and prints each new type and line. Step 2 prints names, labels and digests. Step 3 makes them again and prints `reused`. Step 4 changes one pinned hash and prints the text of `buildFailureText`. Step 5 runs `id` in the workspace image.
7. The script prints `STEP <n> OK: <text>` after each step and `M1-S3 DEMO PASSED` as the last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-15: each build uses the network of the settings` | `src/controller/images/image-set.test.ts` | With `network: "host"`, each of the three `build` calls of the fake engine has `--network host`. Without a value, no call has `--network`. |
| `IMG-39: the progress has the type and the last line` | same | A fake build prints three lines in two pieces, one of them cut in a line. `onProgress` gets the type `base` and full lines only, and the lines change. |
| `IMG-21: a second call makes nothing` | `tests/e2e/workspace-image.test.ts` | The second call on the real engine gives the same names, `built` is empty, and `observe` saw no `build`. |

**Acceptance**

```sh
bun test src/controller/images/image-set.test.ts
bun test tests/e2e/workspace-image.test.ts
bun scripts/dev/demo-m1-s3.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M1-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The function names no harness.
- [ ] After step 4 of the demonstration, the host has no image with the changed name.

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
| IMG-1 | M1-S3-T11 | none |
| IMG-2 | M1-S3-T12 | M3-S6, M2-S5 |
| IMG-3 | M1-S3-T12 | M1-S4 |
| IMG-4 | M1-S3-T12 | M2-S7 |
| IMG-5 to IMG-6 | M1-S3-T13 | M3-S8 |
| IMG-7 | M1-S3-T13 | M1-S5 |
| IMG-15 | M1-S3-T15 | none |
| IMG-16 | M1-S3-T08 | M3-S6 |
| IMG-17 | M1-S3-T09 | M2-S10 |
| IMG-18 | M1-S3-T09 | M2-S7 |
| IMG-19 | M1-S3-T09 | none |
| IMG-20 | M1-S3-T03 | none |
| IMG-21 | M1-S3-T04 | none |
| IMG-22 | M1-S3-T01 | none |
| IMG-23 to IMG-24 | M1-S3-T04 | M2-S7 |
| IMG-25 to IMG-26 | M1-S3-T05 | none |
| IMG-39 | M1-S3-T15 | M3-S2, M4-S3 |
| IMG-40 to IMG-42 | M1-S3-T14 | M3-S2 |
| IMG-43 | M1-S3-T04 | none |
| IMG-44 | M1-S3-T08 | none |
| IMG-45 | M1-S3-T10 | none |
| TST-30 | M1-S3-T11 | none |
| TST-31 | M1-S3-T08 | none |
| TST-47 | M1-S3-T10 | none |
| TST-51 | M1-S3-T11 | M3-S6, M2-S10 |
| TST-59 | M1-S3-T02 | none |
| TST-60 | M1-S3-T07 | none |
