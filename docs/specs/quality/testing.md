# Tests

Domain: Quality
Identifier: TST

## 1. Purpose

Mindhead runs agents that the person does not fully trust, so the project must show that its limits work.
This specification gives the tests that show this.
It also gives the statement in which the project tells what it did not test.

## 2. Scope

This specification includes:

- the unit suite and its isolation
- the end-to-end suites on a real engine
- the tests in a real browser
- the screen reader suite
- the type check and the automatic run
- the integrity check of the downloads of the image builds
- the status page.

It does not include the steps of the real-model test. Section 4.8 of Product definition gives them.
It does not include the behavior that the tests examine.
These specifications give that behavior:

- Containers and Nested engine, for the limits of a workspace
- Network access, for the destinations of a workspace
- Lifecycle and Snapshot, for removal and saved work
- Chat, for the search in a conversation
- Preview, for the preview and its script
- Skills, for the assessment and its container.

## 3. Terms

| Term | Definition |
| --- | --- |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| automatic run | A set of checks that a build service starts without a person. |
| browser test | A test that uses a real browser. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| CLI | The `mindhead` command on the machine of the person. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| demo mode | The mode that uses sample data for the product. |
| end-to-end suite | The set of tests that use the whole product on a real engine. |
| engine | Podman or Docker on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| image | The initial files for a container. |
| nested container | A container that the nested engine creates. |
| nested engine | The rootless Podman service of one workspace. |
| page frame | An HTML frame in the page that the preview shows. |
| preview | The part of the window that shows a port of a workspace. |
| preview proxy | The HTTP server in front of a forward that adds the script. |
| screen reader suite | The set of tests that operate the window with a real screen reader. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| status page | The document in which the project tells what it tested and what it did not test. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| test target | An engine for the end-to-end tests, on the machine of the tests or on a remote host. |
| transcript | The file that records what the screen reader said. |
| unit suite | The set of tests that need no engine. |
| volume | A file system that the engine manages and keeps when a container stops. |
| window | The Mindhead user interface in a browser tab. |
| workspace | The containers, the volumes and the network of one agent. |
| skill | A separate set of instructions and files for a specific operation. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| store | The database in which the controller keeps its records. |
| namespace | A Linux function that separates a set of kernel resources from other processes. |
| capability | A Linux permission for a privileged operation. |
| loopback address | The address of the local network interface in a network namespace. |
| model | The software that selects actions from instructions and observations. |
| conversation | The history that a harness keeps and can continue after a new start. |
| repository | The git repository of the workspace, in `/workspace`. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| saved work | A snapshot that is in the mirror. |
| login | A credential for an account, or a set of credential files for a project. |
| assessment container | A temporary container for the assessment of a skill. |
| model service | A provider that runs models for a harness. |
| public skill | A skill in a public repository. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| base image | The image that contains the tools that each workspace needs. |
| publication setting | The project setting that tells if an agent can publish: `ask`, `allow` or `deny`. |
| test run | One execution of a test command in a workspace, with its result. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |
| screen reader | A program that speaks the contents of the screen or sends them to a braille display. |
| digest | A value that identifies the exact contents of an image. |
| release | A version of Mindhead that the project publishes for persons. |
| real-model test | A test in which a harness does complete turns with a real model of a model service. |
| project owner | The person who makes the final decisions about the product and its releases. |

## 4. Concepts

### Unit tests and end-to-end tests

The project has two main levels of tests.

The unit suite examines parts of the product on the machine of a developer.
It does not need an engine, so it is fast and a developer can start it after each change.
It cannot show that a container limits an agent, because it makes no container.

An end-to-end test uses the whole product on a real engine.
The controller builds images, makes workspaces and operates them as it does for a person.
Such tests are slow, but only they show what the kernel and the engine refuse.

### Isolation of a test run

A developer can have a Mindhead installation with projects, accounts and keys.
A test that reads or changes that installation can cause damage.
The environment variable `MINDHEAD_HOME` moves the configuration, the state and the data of Mindhead into one directory.

Git also reads settings from the home directory.
For example, a setting that signs each commit can make tests fail on one machine only.
A temporary home directory prevents this.

The test configuration switches off the public catalog of models and the default skill repositories.
It also gives a package registry address on the local machine where no service answers.

A test of the store writes frequently, and a disk makes each durable write slow.
On Linux, the directory `/dev/shm` keeps files in memory, so the tests can use it when it has space.

### Real components and stand-ins

A test gives the most information when it uses the real thing.
Processes, git repositories and network sockets are cheap, so tests can use them directly.

Some things are slow, public or not available, and a test then uses a stand-in.
Examples are:

- a small HTTP server that behaves like a public git service, with one repository and one token
- an object in the place of the client store of the window, which holds the state that a test sets
- a page model that has elements and events, but no layout and no styles.

A stand-in shows only how the product behaves against the assumptions of its author.
A real service can behave differently.
A page model cannot show if a person can see an element.

### The scripted harness

A real harness sends requests to a model, and a model does not give the same answer each time.
It also needs an account that costs money.

The scripted harness takes the place of a harness and its model in a workspace.
It executes each line of a prompt that starts with a dollar sign and a space.
Then it prints a marker with a number, so that a test can wait for the end of the commands.

A test thus decides exactly what an agent does.
This includes hostile actions, for example a write to a system file.
It shows nothing about how a real model plans or behaves.

### What the lifecycle tests prove

The lifecycle tests examine one workspace and its work from start to removal.
The important properties are limits:

- A process in a workspace runs without Linux capabilities and cannot change the system files.
- Root in a nested container is only a number inside a user namespace. On the host it is an unprivileged user.
- A network mode of a workspace sets its destinations. The gate refuses private addresses and the metadata address of cloud hosts.
- An agent controls its repository. Git hooks and some git settings can make git start a program.
- A publication is a push of the work of an agent. A person approves it, and the approval covers only the commits of the request.
- A complete removal leaves no container, volume or network on the host.

The controller reads the repository of a workspace.
Thus a hook or a setting from an agent is dangerous if it can start a program on the controller machine.

### The assessment

A public skill is text and programs from a stranger.
A project can have an assessment of it before an agent gets it.

The assessment runs a harness with a model in temporary containers that have a gate.
These containers have no volume and no directory of the host.
The harness gets the question, the skill and the login of its model service, but nothing of the project.
The gate permits only the model service.
When the model answers or does not answer in time, the controller removes the containers and the network.

Thus a full view of these containers needs an examination from inside and from the engine.

### Browser tests

The preview puts a script into pages that a workspace serves.
Page frames, focus, keys and layout depend on the browser engine, and a page model cannot show them.

A browser test controls a headless browser through its debug protocol.
The environment variable `MINDHEAD_E2E_BROWSER` names the browser, as a program or as the address of a browser that runs.
Without it, the tests look for an installed Chrome or Chromium.
Some machines have no browser, so the tests can skip.
The variable `MINDHEAD_E2E_REQUIRE_BROWSER` prevents a silent skip.

Chromium cannot use its own sandbox for the root user and on some systems.
The tests then start it without that sandbox.

### Screen readers and transcripts

A screen reader reads the window aloud and takes keys from a person who cannot see the page.
The screen reader suite operates NVDA on Windows, VoiceOver on macOS or Orca on Linux with a test driver.
The suite runs in browser builds from the test driver, not in the browsers that a person installs.

After each step, the suite records:

- the phrases that the screen reader sent to the voice
- the row that the window shows as selected
- the element that has the keyboard focus.

The names that screen readers give to the same element differ.
Thus a failed check shows a line for a person to read, and the product can still be correct.
A screen reader also fails sometimes for a cause outside the product.
For these reasons, the automatic run repeats a failed test one time before it stops a release.
A transcript shows what went to the voice.
It does not show how it sounded or if a person understood it.
A person who listens is still the only proof of that.

### Strict type check

The source is TypeScript.
A strict type check refuses values that can be absent if the code does not handle this.
Three more compiler options find other frequent errors:

- `noUncheckedIndexedAccess`, which treats an element read by index as a value that can be absent
- `noFallthroughCasesInSwitch`, which refuses a case that continues into the next case
- `noImplicitOverride`, which refuses a method that replaces a parent method without the keyword for it.

### The build and the automatic run

The product build makes one program file for each platform, with the window and the workspace programs inside.
A platform is Linux or macOS on an x64 or arm64 processor.
The build can fail although the tests pass.
An automatic run does the checks for each change, so that the result does not depend on the memory of a person.

The suites have different costs, thus they start at different times.

Table 1: The start of each suite

| Suite | Each change | Each change to the main branch of Mindhead | Before each release |
| --- | --- | --- | --- |
| Type check, unit suite and product build | Yes | Yes | Yes |
| End-to-end suites | No | Yes | Yes, on each `supported` host platform and engine |
| Screen reader suite | No | No | Yes |

A person can start each suite at all other times.
INS-41 of Installation permits a release only from a revision for which the automatic run passed.

The real-model test is not in table 1, because it needs accounts that cost money.
The project does it by hand before each release, with accounts of the project owner.
An automatic run of the real-model test is not in the first complete case.
PRD-33, PRD-41 and PRD-47 of Product definition give the requirements.

### Downloads of the image builds

Mindhead builds its images on the host that uses them.
A build downloads software, and changed software in a download then runs inside each workspace.
The downloads are of these types:

- an operating system image, which the project pins by its digest
- operating system packages, which the package manager checks against signatures of the distribution
- Node, Bun and npm, which the project pins to exact versions and SHA-512 hashes
- harness packages from the package registry, each with an exact version and an integrity value that the controller recorded.

A tag is a name, and its owner can put different contents behind it.
A digest identifies the exact contents, so that two builds of one release start from the same files.
A pinned image gets no security updates by itself. Each release thus examines if there is a newer digest.

The controller finds new harness versions itself, thus a release cannot contain their integrity values.
The controller records the value before the first download, and the harness tests then examine that download.
Each later build on each host must get the same package.

A person can also define a harness with its own install commands, or select their own image.
The project does not control those downloads.

### The status page

Tests cannot cover all platforms, services and models.
A person who decides to use Mindhead needs to know the limits of the tests.
The status page tells what the product does not do, what the project tested, and what it did not try.
A result without a date says little, because the product and the services change.

## 5. Requirements

### The unit suite

- **TST-1** The unit suite must run without an engine.
- **TST-2** Before each test file, the test runner must set up the isolation that TST-3, TST-4 and TST-36 give.
- **TST-3** The unit suite must keep these items of Mindhead in a temporary directory:

  - the configuration
  - the state
  - the data.
- **TST-36** The unit suite and its processes must use a temporary home directory.
- **TST-37** The unit suite must not read the personal git configuration of the developer.
- **TST-4** The default configuration of the unit suite must not contain the address of a public server.
- **TST-5** If a run made a directory in `/dev/shm`, the unit suite must remove it after the tests.
- **TST-6** If a test starts the server in a separate process, the test must hide the engine of the machine.
- **TST-7** The tests of the CLI must start it in a real process.
- **TST-8** The tests of git operations, for example checkpoints, must use real git repositories.
- **TST-9** The tests of network components, for example the preview proxy, must use real network sockets.

### The end-to-end suites

- **TST-10** The end-to-end suite must run its lifecycle tests on each test target in `MINDHEAD_E2E_HOSTS`.
- **TST-11** The lifecycle tests must use a scripted harness, so that each test controls the events in a workspace.
- **TST-39** Each end-to-end test must pass alone and in any sequence with the other tests.
- **TST-40** The end-to-end suites must use a temporary directory for the configuration, state and data of Mindhead.
- **TST-41** When an end-to-end suite ends, it must remove its temporary directories.
- **TST-42** If `MINDHEAD_E2E_CONFIG` has a JSON object, the end-to-end suites must add it to their configuration.
- **TST-12** The lifecycle tests must show that a workspace process has no capabilities and cannot write to system files.
- **TST-13** The lifecycle tests must show that root in a nested container is an unprivileged user on the host.
- **TST-14** The lifecycle tests must show that a workspace connects only to addresses that its network mode permits.
- **TST-15** The lifecycle tests must show that no program from a workspace repository runs on the controller machine.
- **TST-16** The lifecycle tests must show that an agent with the publication setting `ask` publishes only after a person approves it.
- **TST-17** The lifecycle tests must show that none of these stays on the host after the removal of a workspace:

  - a container
  - a volume
  - a network.
- **TST-18** The assessment tests must show what the assessment container can read and which hosts it can reach.
- **TST-19** The assessment tests must show that no container or network of an assessment stays after it ends.

### Browser tests

- **TST-20** If the machine has no browser, the test runner must skip the browser tests and print a message.
- **TST-21** If `MINDHEAD_E2E_REQUIRE_BROWSER` is `1` and there is no browser, the browser tests must fail.
- **TST-43** If `MINDHEAD_E2E_BROWSER` has a value, the browser tests must use the browser that it names.
- **TST-38** If a behavior depends on layout, styles or page frames, its test must use a real browser.
- **TST-22** A test in a real browser must show that a page frame cannot send messages for the page.

### The screen reader suite

- **TST-23** The type check and the unit suite must not need the screen reader suite or its packages.
- **TST-24** The project must let a person start the screen reader suite on GitHub for:

  - NVDA on Windows
  - VoiceOver on macOS
  - Orca on Linux.
- **TST-44** On GitHub, the screen reader suite must use these browser engines:

  - Chromium and Firefox with NVDA
  - WebKit with VoiceOver
  - Firefox with Orca.
- **TST-45** If `MINDHEAD_URL` has no value, the screen reader suite must start a server in demo mode.
- **TST-25** After each step, the screen reader suite must write what the screen reader said to a transcript.
- **TST-26** If the screen reader suite fails on GitHub, the project must still publish the transcripts with the result.
- **TST-27** The screen reader suite must examine the search and the search of one conversation.

### The type check and the automatic run

- **TST-28** The type check of the source, the tests and the build tools must pass in strict mode.
- **TST-29** The type check must use these compiler options:

  - `noUncheckedIndexedAccess`
  - `noFallthroughCasesInSwitch`
  - `noImplicitOverride`.
- **TST-46** For each change to the project, an automatic run must do these:

  - the type check
  - the unit suite
  - the product build.
- **TST-52** For each change to the main branch of Mindhead, an automatic run must also do the end-to-end suites.
- **TST-53** Before each release, an automatic run must do the end-to-end suites on each `supported` host platform and engine.
- **TST-54** Before each release, an automatic run must do the screen reader suite with each browser engine of TST-44.
- **TST-55** If an end-to-end test fails before a release, the project must not make that release.
- **TST-56** If a screen reader test fails, the automatic run must do that test one more time.
- **TST-57** If a screen reader test fails two times, the project must not make the release.
- **TST-58** In an automatic run, the end-to-end suites must have the value `1` for `MINDHEAD_E2E_REQUIRE_BROWSER`.

PRF-35 of Performance gives the measurements of the automatic run.
ACC-50 and ACC-56 of Accessibility give the tests that a person does.

### The downloads of the image builds

- **TST-51** Each image definition of the product must examine the integrity of each download that it makes.
- **TST-30** The base image build must download an exact version of each of these:

  - Node
  - Bun
  - npm.
- **TST-31** If a Node, Bun or npm download does not match its pinned SHA-512 hash, the build must stop.
- **TST-47** If an operating system package has no correct signature, the image build must stop.
- **TST-59** The project must pin the default operating system image by its digest.
- **TST-60** If the default operating system image does not match its pinned digest, the image build must stop.
- **TST-61** Before each release, the project must examine if the default operating system image has a newer digest.
- **TST-62** The project must pin a newer digest only after the end-to-end suites pass with it.
- **TST-63** Before the first download of a harness version, the controller must record its exact version and its registry integrity value.
- **TST-48** If a harness package does not match its recorded integrity value, the image build must stop.
- **TST-64** If the package registry gives no integrity value for a harness package, the controller must not use that version.

HRN-19 of Harnesses gives the tests that a new harness version must pass before an agent uses it.

### The status page

- **TST-32** The status page must list what the product does not do.
- **TST-50** The status page must not say that the product lacks a function that the product has.
- **TST-33** The status page must state on which systems and engines the project did the end-to-end tests.
- **TST-49** The status page must give the date of each test result that it reports.
- **TST-65** The status page must give the date and the result of the newest real-model test of each harness.
- **TST-34** If a test used a stand-in for a real service or harness, the status page must tell this.
- **TST-35** The status page must list the parts and systems that the project did not try.

## 6. Verification

| Requirements | Procedure |
| --- | --- |
| TST-1 | On a machine without an engine, start the unit suite. All tests pass or skip. |
| TST-2, TST-3, TST-36 | Trace the file accesses of a unit suite run. All Mindhead files and home-directory files are in temporary directories. |
| TST-37 | Set a git configuration in the home directory that makes each commit fail. Start the unit suite. It passes. |
| TST-4 | Block all network access except the loopback address. Start the unit suite. It passes and tries no public address. |
| TST-5 | On Linux, start the unit suite and let it end. No directory of the run stays in `/dev/shm`. |
| TST-6 | Put a program that records each call in the place of the engine. Start the server tests. It records nothing. |
| TST-7, TST-8, TST-9 | Read the tests of these parts. They start real processes and git repositories, and open real sockets. |
| TST-10 | Set `MINDHEAD_E2E_HOSTS` to two test targets. The lifecycle tests run on each target. |
| TST-11 | Read the lifecycle tests. Each agent action comes from command lines that the test gives to the scripted harness. |
| TST-39 | Start each end-to-end test alone, then all tests in a different sequence. Each result is the same. |
| TST-40, TST-41 | Compare the home and temporary directories before and after a run. No file of the run stays. |
| TST-42 | Set `MINDHEAD_E2E_CONFIG` to a package registry address. The image builds of the suite use that address. |
| TST-12 | In the lifecycle tests, read the capability sets of a process and write to a system file. Sets are empty, writes fail. |
| TST-13 | In the lifecycle tests, read the user map of a nested container. User 0 maps to an unprivileged user. |
| TST-14 | In the lifecycle tests, connect to listed, unlisted and private addresses in each network mode. Only permitted connections succeed. |
| TST-15 | Let the scripted agent add hooks and git settings that create a marker file. After publication, there is no marker file. |
| TST-16 | Let an agent ask for publication. The remote repository has no branch before the approval, and has it after. |
| TST-17 | Remove all workspaces of the suite. List containers, volumes and networks. None belongs to those workspaces. |
| TST-18 | From inside an assessment, list files and variables and try other hosts. The test finds only the permitted items. |
| TST-19 | End assessments by answer, time limit and controller end. After a restart, no assessment container or network stays. |
| TST-20, TST-21 | On a machine without a browser, start the browser tests with and without the variable. They fail, or skip with a message. |
| TST-43 | Set `MINDHEAD_E2E_BROWSER` to a specific browser. That browser gets the connections of the tests. |
| TST-38 | Read the tests that examine layout, styles or page frames. Each one uses a real browser. |
| TST-22 | In a browser test, let a page frame send page messages. The preview ignores them. |
| TST-23 | Without the packages of the screen reader suite, start the type check and the unit suite. Both pass. |
| TST-24, TST-44 | Start the screen reader suite on GitHub for all screen readers. Each uses its system and its browser engines. |
| TST-45 | Start the suite without `MINDHEAD_URL`. The window that it opens shows sample data. |
| TST-25, TST-26 | Make one check of the screen reader suite fail. The published transcripts contain the speech after each step. |
| TST-27 | Read a transcript. It has steps in the search and in the search of one conversation. |
| TST-28, TST-29 | Add one error of each type that the options find, and start the type check. Each error fails the check. |
| TST-46 | Push a change with a type error, a failed test or a broken build. The automatic run shows a failure. |
| TST-52, TST-58 | Put a change with an end-to-end fault on the main branch. The automatic run fails. Remove the browser and repeat. It fails again. |
| TST-53, TST-54 | Read the record of the last release. It has a result for each `supported` platform and engine, and for each browser engine. |
| TST-55 | Make one end-to-end test fail and start the release procedure. No release appears. |
| TST-56, TST-57 | Make a screen reader test fail one time, then two times. The release continues in the first case and stops in the second. |
| TST-51 | List each download in the image definitions. Each has a hash, a signature or a registry integrity value. |
| TST-30 | Build the base image two times at different dates. The versions of Node, Bun and npm are the same. |
| TST-31, TST-47, TST-60 | Build from a server that changes one byte of a download. The build stops and makes no image. |
| TST-59 | Read the image definitions. The default operating system image has a digest. Two builds at different dates start from the same image. |
| TST-61, TST-62 | Read the record of the last release. It names the newest digest, the pinned digest and the result of the end-to-end suites. |
| TST-48, TST-63 | Approve a harness version. Change the package and the integrity value on a test package registry. Build on a second host. The build stops. |
| TST-64 | Remove the integrity value from the answer of the test package registry. No agent gets that version, and no build starts for it. |
| TST-32, TST-33, TST-34, TST-35, TST-49 | Read the status page. It has these lists and statements, and each test result has a date. |
| TST-65 | Compare the status page with the record of the last real-model test of each harness. The date and the result are the same. |
| TST-50 | Try each function that the status page calls absent. The product does not have it. |
