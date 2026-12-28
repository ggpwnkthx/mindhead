# The tests and the status page

Group: As-built
Identifier: TST

## 1. Purpose

A new implementation must keep the test practice that shows that the product works.
This specification gives that practice.
It also tells you what the project says about the limits of its tests.

## 2. Scope

This specification includes:

- the unit suite and its isolation
- the end-to-end suites on a real engine
- the screen reader tests
- strict types
- the integrity check of the downloads in `images/base.Containerfile`
- the status page.

It does not include the behavior that the tests examine.
For that behavior, refer to the other specifications, for example `as-built/isolation.md`, `as-built/egress.md`, `as-built/chat.md` and `as-built/preview.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| CLI | The `mindhead` command on the machine of the person. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested container | A container that the nested engine creates. |
| volume | A file system that the engine manages and keeps when a container stops. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| unit suite | The tests in `tests/unit`. |
| end-to-end suite | The tests in `tests/e2e`. |
| screen reader suite | The tests in `tests/screenreader`. |
| test target | One item in `MINDHEAD_E2E_HOSTS`, which names an engine on this machine or on a remote host. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| transcript | The file that records what the screen reader said. |
| status page | The file `docs/STATUS.md`. |
| preview | The part of the window that shows a port of a workspace. |
| preview proxy | The HTTP server in front of a forward that adds the script. |
| page frame | An HTML frame in the page that the preview shows. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |

## 4. Requirements

### The unit suite

- **TST-1** The unit suite must run without an engine.
- **TST-2** Before each test file, the test runner must load `tests/home.ts`.
- **TST-3** The unit suite must keep these items of Mindhead in a temporary directory:

  - the configuration
  - the state
  - the data.
- **TST-4** The default configuration of the unit suite must not point to a public server.
- **TST-5** If a run made a directory in `/dev/shm`, the unit suite must remove it after the tests.
- **TST-6** If a test starts the server in a separate process, the test must hide the engine of the machine.
- **TST-7** The tests of the CLI must start it in a real process.
- **TST-8** The tests of checkpoints must use real git repositories.
- **TST-9** The tests of the preview proxy must use real network sockets.

### The end-to-end suites

- **TST-10** The end-to-end suite must run its lifecycle tests on each test target in `MINDHEAD_E2E_HOSTS`.
- **TST-11** The lifecycle tests must use a scripted harness, so that each test controls the events in a workspace.
- **TST-12** The lifecycle tests must show that a workspace process has no capabilities and cannot write to system files.
- **TST-13** The lifecycle tests must show that root in a nested container is an unprivileged user on the host.
- **TST-14** The lifecycle tests must show that a workspace connects only to addresses that its network mode permits.
- **TST-15** The lifecycle tests must show that no hook from a workspace repository runs on the controller machine.
- **TST-16** The lifecycle tests must show that publication occurs only after a person approves it.
- **TST-17** The lifecycle tests must show that none of these stays on the host after the removal of a workspace:

  - a container
  - a volume
  - a network.
- **TST-18** The assessment tests must show what the assessment container can read and which hosts it can reach.
- **TST-19** The assessment tests must show that no container or network of an assessment stays after it ends.
- **TST-20** If the machine has no browser, the preview suite must skip the browser tests and print one message.
- **TST-21** If `MINDHEAD_E2E_REQUIRE_BROWSER` is `1` and there is no browser, the preview suite must fail.
- **TST-22** The preview suite must use a real browser to show that a page frame cannot send messages for the page.

### The screen reader suite

- **TST-23** The type check and the unit suite must not include `tests/screenreader`.
- **TST-24** The project must let a person start the screen reader suite from GitHub for:

  - NVDA
  - VoiceOver
  - Orca.
- **TST-25** After each step, the screen reader suite must write what the screen reader said to a transcript.
- **TST-26** If the screen reader suite fails, the workflow must also publish the transcripts.
- **TST-27** The screen reader suite must examine the search and the search of one conversation.

### Types and downloads

- **TST-28** These parts of the project must pass the type check in strict mode:

  - the source
  - the tests
  - the scripts.
- **TST-29** The type check must include these options:

  - `noUncheckedIndexedAccess`
  - `noFallthroughCasesInSwitch`
  - `noImplicitOverride`.
- **TST-30** The base image build must download an exact version of each of these:

  - Node
  - Bun
  - npm.
- **TST-31** If the SHA-512 hash of a Node, Bun or npm download is incorrect, the base image build must stop.

### The status page

- **TST-32** The status page must list what the product does not do.
- **TST-33** The status page must state on which systems and engines the project did the end-to-end tests.
- **TST-34** If a test used a stand-in for a real service or harness, the status page must tell this.
- **TST-35** The status page must list the parts and systems that the project did not try.

## 5. Verification

| Requirement | Test or procedure |
| --- | --- |
| TST-1 | Procedure: run `bun run test` on a machine that has no engine. No test |
| TST-2 | No test |
| TST-3 | No test |
| TST-4 | No test |
| TST-5 | No test |
| TST-6 | `tests/unit/server.test.ts:13`, `tests/unit/demo.test.ts:325` |
| TST-7 | `tests/unit/server.test.ts:13`, `tests/unit/tasks-cli.test.ts:48`, `tests/unit/checkpoints.test.ts:673` |
| TST-8 | `tests/unit/checkpoints.test.ts:27`, `tests/unit/checkpoints.test.ts:53` |
| TST-9 | `tests/unit/preview-proxy.test.ts:19`, `tests/unit/preview-proxy.test.ts:196` |
| TST-10 | `tests/e2e/lifecycle.test.ts:80` |
| TST-11 | `tests/e2e/lifecycle.test.ts:28` |
| TST-12 | `tests/e2e/lifecycle.test.ts:141` |
| TST-13 | `tests/e2e/lifecycle.test.ts:172` |
| TST-14 | `tests/e2e/lifecycle.test.ts:653` |
| TST-15 | `tests/e2e/lifecycle.test.ts:369` |
| TST-16 | `tests/e2e/lifecycle.test.ts:369` |
| TST-17 | `tests/e2e/lifecycle.test.ts:1183` |
| TST-18 | `tests/e2e/assessment.test.ts:115` |
| TST-19 | `tests/e2e/assessment.test.ts:152`, `tests/e2e/assessment.test.ts:174` |
| TST-20 | No test. Procedure: run the preview suite on a machine that has no browser. |
| TST-21 | No test. Procedure: do the same with the variable set to `1`. |
| TST-22 | `tests/e2e/preview.test.ts:347`, `tests/e2e/preview.test.ts:368` |
| TST-23 | Procedure: run `bun run typecheck` and `bun run test` without the packages of `tests/screenreader`. No test |
| TST-24 | Procedure: run the workflow "Screen reader" with each reader. No test |
| TST-25 | No test. Procedure: read the files in `tests/screenreader/results` after a run. |
| TST-26 | No test |
| TST-27 | `tests/screenreader/search.spec.ts:115`, `tests/screenreader/search.spec.ts:184` |
| TST-28 | Procedure: run `bun run typecheck`. No test |
| TST-29 | Procedure: read `tsconfig.json`. No test |
| TST-30 | No test |
| TST-31 | No test |
| TST-32 | Procedure: read the status page. No test |
| TST-33 | Procedure: read the status page. No test |
| TST-34 | Procedure: read the status page. No test |
| TST-35 | Procedure: read the status page. No test |

## 6. Sources

| Requirement | Source |
| --- | --- |
| TST-1 | `package.json:14`, `docs/DEVELOPING.md:6` |
| TST-2 | `bunfig.toml:2` |
| TST-3 | `tests/home.ts:62`, `src/core/paths.ts:14` |
| TST-4 | `tests/home.ts:65` |
| TST-5 | `tests/home.ts:52` |
| TST-6 | `tests/unit/server.test.ts:11`, `tests/unit/demo.test.ts:325` |
| TST-7 | `tests/unit/server.test.ts:13`, `tests/unit/tasks-cli.test.ts:48` |
| TST-8 | `tests/unit/checkpoints.test.ts:27` |
| TST-9 | `tests/unit/preview-proxy.test.ts:19` |
| TST-10 | `tests/e2e/lifecycle.test.ts:80` |
| TST-11 | `tests/e2e/lifecycle.test.ts:28` |
| TST-12 | `tests/e2e/lifecycle.test.ts:156` |
| TST-13 | `tests/e2e/lifecycle.test.ts:182` |
| TST-14 | `tests/e2e/lifecycle.test.ts:653` |
| TST-15 | `tests/e2e/lifecycle.test.ts:369` |
| TST-16 | `tests/e2e/lifecycle.test.ts:369` |
| TST-17 | `tests/e2e/lifecycle.test.ts:1183` |
| TST-18 | `tests/e2e/assessment.test.ts:115` |
| TST-19 | `tests/e2e/assessment.test.ts:152` |
| TST-20 | `tests/e2e/preview.test.ts:157` |
| TST-21 | `tests/e2e/preview.test.ts:159` |
| TST-22 | `tests/e2e/preview.test.ts:347` |
| TST-23 | `tsconfig.json:20`, `package.json:14`, `docs/DEVELOPING.md:28` |
| TST-24 | `.github/workflows/screen-reader.yml:9`, `.github/workflows/screen-reader.yml:45` |
| TST-25 | `tests/screenreader/search.spec.ts:46` |
| TST-26 | `.github/workflows/screen-reader.yml:99` |
| TST-27 | `tests/screenreader/search.spec.ts:115` |
| TST-28 | `tsconfig.json:9`, `tsconfig.json:19`, `package.json:13` |
| TST-29 | `tsconfig.json:10` |
| TST-30 | `images/base.Containerfile:32`, `images/base.Containerfile:44` |
| TST-31 | `images/base.Containerfile:27` |
| TST-32 | `docs/STATUS.md:3` |
| TST-33 | `docs/STATUS.md:18` |
| TST-34 | `docs/STATUS.md:27` |
| TST-35 | `docs/STATUS.md:295` |

## 7. Open items

1. No continuous integration (CI) system runs these:

   - the unit suite
   - the end-to-end suite
   - the type check.

   The only workflow is `.github/workflows/screen-reader.yml`, and a person starts it by hand.
   A person must decide which tests a CI system must run.

2. The test at `tests/e2e/lifecycle.test.ts:647` does not agree with `src/guest/status.ts:184`.
   The test sends a `codex` hook in a workspace with a scripted harness.
   The supervisor ignores a hook of a different harness, so the test cannot get the message that it expects.
   This conclusion comes from the code. No person or agent ran the end-to-end suite for this specification.

3. The lifecycle tests share workspaces.
   Later tests use the workspaces `locked`, `lead` and `login-a` that earlier tests made.
   Examples are `tests/e2e/lifecycle.test.ts:173`, `:370`, `:461`, `:544`, `:1148` and `:1173`.
   One failure can thus cause other failures.

4. The unit suite reads the git configuration in the home folder of the user.
   `tests/home.ts` sets `MINDHEAD_HOME` only, not `HOME`.
   The author ran the suite with a `HOME` that contained `commit.gpgsign=true` and an invalid `gpg.program`: 90 tests failed.
   With the usual `HOME`, 1704 tests passed and the runner skipped 5.
   Some test files set `GIT_CONFIG_GLOBAL` to `/dev/null`, but most do not.
   Thus the unit suite depends on the home folder of the user.

5. The status page contradicts the product.
   `docs/STATUS.md:5` says that there is no chat view next to the terminal.
   The product has a chat view (`src/web/views/chat.tsx:103`).
   `docs/STATUS.md:6` says that there is no design mode that picks elements in a browser.
   The preview picks elements (`src/preview/pick.ts:6`).

6. `docs/STATUS.md:20` says that the end-to-end tests pass.
   Item 2 shows a test that cannot pass, and the status page gives no date for that statement.

7. The end-to-end suites make temporary home directories and do not remove them
   (`tests/e2e/lifecycle.test.ts:22`, `tests/e2e/assessment.test.ts:19`).
