# Roadmap

This file gives the milestones and sprints of the build plan, in the sequence of work.
Each requirement of `docs/specs/` is in exactly one sprint or in the section Deferred.
`python3 docs/build/tools/plan.py check` examines this.

How to read a sprint entry:

- `Requirements` uses the short form `ISO 1-9, 40; DAT 20-29`. It means ISO-1 to ISO-9, ISO-40 and DAT-20 to DAT-29.
- `Specifications` gives the files below `docs/specs/`.
- `Depends on` names the sprint that must be complete first. Sprints run in the sequence of this file.
- A sprint has 8 to 15 numbered task cards. `docs/build/milestones.md` has the present numbers.
- A sprint with `Requirements: none` implements no new requirement: it verifies again (M3-S14), or it takes rows of the Carried tables of earlier sprints. It can have 3 to 15 cards.
- The sequence of the sprints is the sequence of this file. M6-S8b comes after M6-S8 and before M6-S9.
- Before the first card of each sprint except M0-S1, one session prepares the sprint: it compares the cards with the source and corrects them (`prompts/prepare-sprint.md`).
- `Deliveries` are statements that a test or a command shows. The sprint file must cover each of them.

## Summary

| Sprint | Title | Requirements |
| --- | --- | --- |
| M0-S1 | Repository, toolchain and checks | 18 |
| M0-S2 | Store | 31 |
| M0-S3 | Data model | 33 |
| M0-S4 | Logs, error messages and controller start | 37 |
| M1-S1 | Engine commands and results | 43 |
| M1-S2 | Local host | 47 |
| M1-S3 | Image build | 32 |
| M1-S4 | Image upkeep and host removal | 27 |
| M1-S5 | Projects, settings and mirror | 47 |
| M2-S1 | Workspace containers | 36 |
| M2-S2 | Audit | 18 |
| M2-S3 | Network gate | 36 |
| M2-S4 | Gate HTTP rules and gate replacement | 22 |
| M2-S5 | Supervisor and link | 47 |
| M2-S6 | Link reliability and forwards | 35 |
| M2-S7 | Workspace start | 47 |
| M2-S8 | Stop, restart and reconciliation | 23 |
| M2-S9 | Ownership and takeover | 26 |
| M2-S10 | Nested engine | 37 |
| M2-S11 | Carried parts of the workspace | 0 |
| M3-S1 | Server core | 30 |
| M3-S2 | Command line basics | 33 |
| M3-S3 | Scripted harness and agent start | 27 |
| M3-S4 | Agent status | 31 |
| M3-S5 | Delivery and message queue | 52 |
| M3-S6 | Harness of the first complete case | 29 |
| M3-S7 | Logins | 37 |
| M3-S8 | Renewal and secrets | 30 |
| M3-S9 | Git flow and publication | 30 |
| M3-S10 | Pull requests, large files and checkpoints | 33 |
| M3-S11 | Snapshot | 38 |
| M3-S12 | Removal | 31 |
| M3-S13 | Remote host over SSH | 35 |
| M3-S14 | Second engine: rootful Docker | 0 |
| M3-S15 | Command line output for hosts, projects and workspaces | 0 |
| M3-S16 | Carried parts of agents, git and removal | 0 |
| M4-S1 | Server state and catalog | 32 |
| M4-S2 | Window shell and client state | 49 |
| M4-S3 | Pages and addresses | 31 |
| M4-S4 | Needs list and notifications | 27 |
| M4-S5 | Terminal | 20 |
| M4-S6 | Chat | 52 |
| M4-S7 | Review: files, changes and notes | 40 |
| M4-S8 | Review: checkpoints, test runs and comparison | 29 |
| M4-S9 | Preview | 53 |
| M4-S10 | Search and timeline | 52 |
| M4-S11 | Accessibility | 50 |
| M4-S12 | Pages for hosts, projects and removal, and the Environment view | 0 |
| M4-S13 | Carried parts of the window | 0 |
| M5-S1 | Agent command | 34 |
| M5-S2 | Goals, tasks and attempts | 36 |
| M5-S3 | News and interruptions | 27 |
| M5-S4 | Acceptance and task decisions | 27 |
| M5-S5 | Orchestrator guide | 47 |
| M5-S6 | Usage | 50 |
| M5-S7 | Models and moves of agents | 30 |
| M5-S8 | Skill library | 49 |
| M5-S9 | Skill assessment | 22 |
| M5-S10 | Templates and saved commands | 28 |
| M5-S11 | Schedules | 33 |
| M5-S12 | Window parts of orchestration and carried parts | 0 |
| M6-S1 | Ports | 39 |
| M6-S2 | Devices | 49 |
| M6-S3 | Demo mode | 40 |
| M6-S4 | Diagnostics | 22 |
| M6-S5 | Installation, upgrade and backup | 46 |
| M6-S6 | Performance | 40 |
| M6-S7 | Threat model verification | 45 |
| M6-S8 | Support levels and status page | 37 |
| M6-S8b | Carried parts of the release milestone | 0 |
| M6-S9 | Release | 29 |
| Total | 71 sprints | 2243 |

The specifications have 2247 requirements. 4 are deferred.
`docs/build/milestones.md` has the number of task cards of each sprint. `python3 docs/build/tools/plan.py milestones` keeps it true.

## M0 foundation

Directory: `docs/build/m0-foundation/`

Goal: A build tree that checks itself, with the store, the data model and the logs of the controller.

Exit demonstration: `bun scripts/demo/m0.ts`

1. Runs `bun run check`.
2. Starts the controller on a temporary `MINDHEAD_HOME` and writes one host, one project and one workspace record in one transaction.
3. Ends the controller process with `SIGKILL` and starts it again.
4. Reads the three records back, adds one record with a bad identifier to the store file, starts again, and shows that record as a bad record.
5. Prints the last five log lines and the mode of each Mindhead directory.

Expected result: Each step prints `STEP <n> OK`. The directories have the mode `0700`. The last line is `M0 DEMO PASSED` and the exit code is 0.

### M0-S1 Repository, toolchain and checks

- Goal: Make the empty build tree a project that builds, checks itself on every change and has an isolated unit suite.
- Requirements: INS 7-10; TST 1-9, 28-29, 36-37, 46
- Specifications: product/installation.md, quality/testing.md
- Depends on: none
- Deliveries:
  - `bun run check` runs the type check, the lint, the rule check, the unit suite and the product build, and exits 0.
  - The type check is strict and uses the three compiler options of TST-29.
  - The unit suite runs with a temporary `MINDHEAD_HOME` and a temporary home directory, and removes them (TST-2 to TST-5, TST-36, TST-37).
  - `src/shared/outcome.ts` gives the one result type with success, failure and not known, and the rule check refuses code that hides a failure.
  - `dist/mindhead --version` prints the product version from one program file.
  - The build service runs `bun run check` for each change (TST-46).

### M0-S2 Store

- Goal: Give the controller a durable store with transactions, a schema version, bad-record handling and one writer.
- Requirements: STO 1-29, 42, 55
- Specifications: controller/store.md
- Depends on: M0-S1
- Deliveries:
  - A change is confirmed only after the disk has it, and a killed process loses no confirmed change (STO-1 to STO-5).
  - A transaction saves all its writes or none (STO-6 to STO-11).
  - A store with an older schema migrates after a store copy; a store with a newer schema is refused (STO-12 to STO-19, STO-55).
  - A bad record is set apart with kind, identifier and cause, and the good records still load (STO-20 to STO-24, STO-42).
  - A second process cannot write to the same store (STO-25 to STO-27).

### M0-S3 Data model

- Goal: Define every record kind of the data model as a checked schema with identifiers, relations and stored files.
- Requirements: DAT 1-19, 30-43
- Specifications: interfaces/data-model.md
- Depends on: M0-S2
- Deliveries:
  - Each record kind of Data model has a schema in `src/shared/records/` and a store round trip test.
  - Identifiers obey the forms of DAT-1 to DAT-7, and a record with a bad identifier is refused.
  - A record that refers to an absent record becomes a bad record, not a crash (DAT relations).
  - The controller files of DAT-34 to DAT-36 have one module each, with the mode and location that the specification gives.

### M0-S4 Logs, error messages and controller start

- Goal: Give the controller process its logs, its error message form and a start sequence that reports a failed start.
- Requirements: CMP 1-2; DGN 1-24, 39-48, 50
- Specifications: controller/components.md, quality/diagnostics.md
- Depends on: M0-S3
- Deliveries:
  - Each component writes log lines in the form and with the limits of DGN-1 to DGN-15, and no secret goes to a log.
  - Each error message has the cause and the next step in the form of DGN-16 to DGN-24.
  - `bun scripts/dev/controller.ts` starts the controller on an isolated home, opens the store and writes the log; a failed start of the controller names its cause.
  - A failed operation keeps its explanation with the cause, and the explanation has no secret (DGN-39, DGN-40). The clients open it in M3-S15 and M4-S12.
  - An error outside a request is logged and does not stop the process (DGN-41 to DGN-44).
  - `bun scripts/demo/m0.ts` passes.

## M1 hosts

Directory: `docs/build/m1-hosts/`

Goal: The controller operates the engine of the local host with three results, builds the images, and adds a project with its mirror.

Exit demonstration: `bun scripts/demo/m1.ts` (needs rootless Podman 4.9 or newer)

1. Adds the local host and prints its examination: engine kind, version, mode, state `online`.
2. Builds the images and prints their names, labels and digests. A second build reuses them.
3. Adds a project from a local git repository with two branches and prints the branches of the mirror.
4. Repeats the container list with an engine program that does not answer, and prints the result `not known` and the unchanged host record.

Expected result: Each step prints `STEP <n> OK`. The last line is `M1 DEMO PASSED` and the exit code is 0. `podman images --filter label=mindhead.managed=1` lists the images.

### M1-S1 Engine commands and results

- Goal: Run engine commands on the local machine with limits, and give each one of three results.
- Requirements: ENG 1-20, 32-36; TRN 1-2, 4, 6-7, 22-25, 50, 61; TST 10, 39-42, 52, 58
- Specifications: hosts/engine-results.md, hosts/transport.md, quality/testing.md
- Depends on: M0-S4
- Deliveries:
  - `runHostCommand` runs a program on the local host with the time and output limits of TRN-22 to TRN-25, TRN-50 and TRN-61.
  - Each engine operation returns success, failure or not known; an absent object is a success with the value absent only when the engine said so (ENG-1 to ENG-11).
  - A list of containers that could not be read is not known, never empty (ENG-12 to ENG-15).
  - `bun run test:e2e` runs the end-to-end suite on each test target of `MINDHEAD_E2E_HOSTS` with isolated directories (TST-10, TST-39 to TST-42).
  - The build service runs the end-to-end suite for each change to the main branch (TST-52, TST-58).

### M1-S2 Local host

- Goal: Add, examine and show the local host and its engine.
- Requirements: ENG 24-31, 37; HST 1-22, 41-48, 51-53, 56-57; INS 11-13
- Specifications: hosts/engine-results.md, hosts/hosts.md, product/installation.md
- Depends on: M1-S1
- Deliveries:
  - A person can add the local host through the controller function, and the store keeps it (HST addition).
  - The examination reports the engine kind, version and mode, and refuses an engine below its minimum version (HST-10 to HST-15).
  - The host has the states of HST-45 to HST-48, and a failed read never changes a state to a fact (ENG-24 to ENG-28, ENG-37).
  - The first start reports each engine program as found, absent or not known (INS-11 to INS-13).
  - The load values of the host are read and shown with their time (HST-41 to HST-44).

### M1-S3 Image build

- Goal: Build the base image and the workspace images on the host, with pinned and checked downloads.
- Requirements: IMG 1-7, 15-26, 39-45; TST 30-31, 47, 51, 59-60
- Specifications: hosts/images.md, quality/testing.md
- Depends on: M1-S2
- Deliveries:
  - The image definitions in `images/` build on the local host through standard input of the engine (TRN-6).
  - Each download in an image definition has a pinned version and an integrity check, and a wrong hash stops the build (TST-30, TST-31, TST-47, TST-51, TST-59, TST-60).
  - An image gets its name and labels from its contents, and a second build with the same inputs reuses it (IMG-20 to IMG-26).
  - A failed build gives failure or not known with the cause, and leaves no image in use (IMG-39 to IMG-43).

### M1-S4 Image upkeep and host removal

- Goal: Keep images current: custom images, newer images, removal of old images, and removal of a host.
- Requirements: HST 49-50, 58-60; IMG 8-14, 27, 32-38, 46-52
- Specifications: hosts/hosts.md, hosts/images.md
- Depends on: M1-S3
- Deliveries:
  - A project can name a custom image, and the controller checks it before use (IMG-8 to IMG-14, IMG-46, IMG-47).
  - The controller finds that an image is older than its definition and builds the newer one without a change to containers that run (IMG newer images).
  - The removal of images deletes only Mindhead images that no workspace uses (IMG-34 to IMG-38).
  - The removal of a host obeys HST-49, HST-50 and HST-58 to HST-60.

### M1-S5 Projects, settings and mirror

- Goal: Add a project with its settings and make its mirror.
- Requirements: PRJ 1-28, 51-56, 63; GIT 1-9, 51-53
- Specifications: controller/projects.md, workspaces/git-flow.md
- Depends on: M1-S4
- Deliveries:
  - A project is stored only after its mirror has all branches of the origin; a failed first copy leaves no mirror (PRJ-1 to PRJ-8).
  - Each project value and each global setting is checked against its rule before the store gets it (PRJ values, PRJ global settings).
  - No program from a repository runs on the controller machine during a mirror operation (GIT-7 to GIT-9, GIT-53).
  - `bun scripts/demo/m1.ts` passes.

## M2 workspace

Directory: `docs/build/m2-workspace/`

Goal: One workspace starts on the local host with all its limits, stays alive without the controller, and has a supervisor that answers through the link.

Exit demonstration: `bun scripts/demo/m2.ts`

1. Starts a workspace for the project of the M1 demonstration and prints its state changes up to `running`.
2. Prints the audit result and the supervisor report from `hello`.
3. Runs `id`, `touch /usr/x`, a request to a permitted destination and a request to `169.254.169.254` in a terminal of the workspace through the link.
4. Runs a nested container that prints its user identifier, and prints the user identifier of that process on the host.
5. Ends the controller process during a second workspace start, starts it again, and waits for `running`.
6. Stops and restarts the first workspace, then removes all objects of the demonstration from the engine.

Expected result: `id` prints `uid=59000`. `touch /usr/x` and the request to `169.254.169.254` fail. The permitted request succeeds. The nested root is not user 0 on the host. The last line is `M2 DEMO PASSED`, the exit code is 0, and `podman ps -a --filter label=mindhead.managed=1` is empty.

### M2-S1 Workspace containers

- Goal: Create the containers, volumes and labels of one workspace with the settings of Containers.
- Requirements: DAT 20-23, 25-29; ISO 1-24, 40, 43-44
- Specifications: interfaces/data-model.md, isolation/containers.md
- Depends on: M1-S5
- Deliveries:
  - `createWorkspaceObjects` makes the main container with the user, the read-only root, no capabilities and the seccomp profile of ISO-1 to ISO-9.
  - The volumes, mounts, temporary file systems and limits are those of ISO-10 to ISO-20.
  - The startup sequence of ISO-21 to ISO-24, ISO-43 and ISO-44 runs, and the profile identity is recorded (ISO-40).
  - Each object has the labels of DAT-20 to DAT-25, and the volumes have the contents of DAT-26 to DAT-29.

### M2-S2 Audit

- Goal: Audit a new workspace against the engine report and the kernel before an agent can use it.
- Requirements: ISO 25-39, 41-42; TST 12
- Specifications: isolation/containers.md, quality/testing.md
- Depends on: M2-S1
- Deliveries:
  - The audit reads the engine report and refuses a container whose settings differ from the request (ISO-25 to ISO-34).
  - The kernel checks of ISO-35 to ISO-39, ISO-41 and ISO-42 run inside the container.
  - An audit whose data is not known fails closed: the workspace does not start.
  - An end-to-end test shows that a workspace process has no capabilities and cannot write to system files (TST-12).

### M2-S3 Network gate

- Goal: Give a workspace its network and its gate, with destination rules and address checks.
- Requirements: EGR 1-32, 45-48
- Specifications: isolation/network-access.md
- Depends on: M2-S2
- Deliveries:
  - A workspace has its own network and a gate container, and no route that goes around the gate (EGR-1 to EGR-11, EGR-45, EGR-46).
  - Each network mode gives the destination rules of EGR-12 to EGR-21.
  - The gate refuses private addresses, the metadata address and each address of EGR-22 to EGR-32, EGR-47 and EGR-48, also after a name resolves to one.

### M2-S4 Gate HTTP rules and gate replacement

- Goal: Complete the gate: HTTP request rules, network reuse and gate replacement.
- Requirements: EGR 33-44, 49-57; TST 14
- Specifications: isolation/network-access.md, quality/testing.md
- Depends on: M2-S3
- Deliveries:
  - The gate applies the HTTP rules of EGR-33 to EGR-40.
  - A restart reuses the network, and a gate replacement keeps the rules without a time with open access (EGR-41 to EGR-44, EGR-49 to EGR-57).
  - An end-to-end test shows that a workspace connects only to addresses that its network mode permits (TST-14).

### M2-S5 Supervisor and link

- Goal: Run the supervisor in the main container and connect it to the controller through the link.
- Requirements: CMP 5-8, 10, 18-19; TRN 27-42, 56-60, 64-65; LNK 1-8, 10-14, 37-40
- Specifications: controller/components.md, hosts/transport.md, interfaces/link-messages.md
- Depends on: M2-S4
- Deliveries:
  - The supervisor program is in the product build and in the image, and starts as the main process of the workspace (CMP-5 to CMP-10).
  - The controller opens the link through an engine command with standard input and output, with the frames of TRN-37 to TRN-42 and TRN-58 to TRN-60.
  - `hello` returns the supervisor report, and the two sides agree on a protocol version or refuse (LNK-1 to LNK-14, LNK-37 to LNK-40).
  - Requests go in both directions on one link (CMP-18, CMP-19).

### M2-S6 Link reliability and forwards

- Goal: Make the link safe against repeats, loss and overload, and carry forwarded connections.
- Requirements: CMP 23-27; TRN 43-49; LNK 15-29, 32-36, 41-43
- Specifications: controller/components.md, hosts/transport.md, interfaces/link-messages.md
- Depends on: M2-S5
- Deliveries:
  - A repeated request with the same identifier has no second effect (LNK-15 to LNK-22).
  - Events have a sequence, and the receiver finds a missed event (LNK-23 to LNK-30).
  - The limits of LNK-32 to LNK-36 and LNK-41 to LNK-43 hold, and one bad frame closes only its link.
  - When the controller stops or a link closes, the terminals and their processes stay (CMP-23 to CMP-27).
  - A forwarded connection carries bytes in both directions with the close rules of TRN-43 to TRN-49.

### M2-S7 Workspace start

- Goal: Start a workspace from a project: the state machine, the repository in the workspace, and a start that continues after an interruption.
- Requirements: ENG 21, 23; GIT 17-24; LFC 1-24, 37-40, 42, 44-46, 52, 54-57
- Specifications: hosts/engine-results.md, workspaces/git-flow.md, workspaces/lifecycle.md
- Depends on: M2-S6
- Deliveries:
  - `startWorkspace` writes its intention to the store, makes the objects, runs the audit, opens the link and reaches the state `running` (LFC-10 to LFC-16, LFC-42, LFC-44).
  - The repository of the project is in `/workspace` on the workspace branch (GIT-17 to GIT-24).
  - A controller that stops during a start continues from the store after its restart (LFC-17 to LFC-24, LFC-45, LFC-46).
  - The shown state never says `stopped` because a read failed (LFC-7 to LFC-9, ENG-21, ENG-23).
  - A failed start gives the explanation of LFC-37 to LFC-40.

### M2-S8 Stop, restart and reconciliation

- Goal: Stop and restart a workspace, reconcile the store with each host, and adopt workspaces that the controller finds.
- Requirements: CMP 28-30, 32, 34-36; LFC 25-27, 29-33, 36, 41, 47-51, 53
- Specifications: controller/components.md, workspaces/lifecycle.md
- Depends on: M2-S7
- Deliveries:
  - Stop and restart keep the volumes and obey LFC-25 to LFC-27.
  - The reconciliation compares the store with the container list of a host and acts only on known results (LFC-29 to LFC-33, LFC-47 to LFC-49).
  - The controller finds workspaces by their labels and checks the label data before use (CMP-28 to CMP-36).
  - Adoption makes a local record and leaves the owner unchanged (LFC-36, LFC-41, LFC-50, LFC-51, LFC-53).

### M2-S9 Ownership and takeover

- Goal: Record the owner of each workspace on the host, and let a person do a takeover.
- Requirements: STO 30-41, 43-54, 56; DAT 24
- Specifications: controller/store.md, interfaces/data-model.md
- Depends on: M2-S8
- Deliveries:
  - The ownership record is on the host outside the data of the agent, and the supervisor refuses a command from a controller that is not the owner (STO-30 to STO-36, STO-44 to STO-47, STO-56).
  - A takeover assigns the workspace to a new owner and recovers the workspace and project data (STO-37 to STO-41, STO-43, STO-48 to STO-54).
  - A controller without its store keeps its identifier from the controller identity file, and one command does the takeover of all its workspaces.

### M2-S10 Nested engine

- Goal: Give each workspace its nested engine with the limits of Nested engine.
- Requirements: HST 23-26; NST 1-32; TST 13
- Specifications: hosts/hosts.md, isolation/nested-engine.md, quality/testing.md
- Depends on: M2-S9
- Deliveries:
  - The nested engine service runs in the workspace and the agent can run a nested container (NST-1 to NST-12).
  - The user, group, device, path and system call limits of NST-13 to NST-32 hold.
  - The host examination reports if a host can run the nested engine (HST-23 to HST-26).
  - An end-to-end test shows that root in a nested container is an unprivileged user on the host (TST-13).
  - `bun scripts/demo/m2.ts` passes.

### M2-S11 Carried parts of the workspace

- Goal: Show the parts of earlier requirements that the sprints M2-S1 to M2-S7 could not take, now that a workspace starts.
- Requirements: none
- Specifications: none
- Depends on: M2-S10
- Deliveries:
  - Each row of the Carried tables of M0-S1 to M2-S10 that names this sprint has a card here, with a test whose name starts with the requirement.
  - `bun scripts/demo/m2.ts` still passes.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

## M3 agent

Directory: `docs/build/m3-agent/`

Goal: A person uses the `mindhead` command to run an agent from task prompt to published commit and safe removal, on the local host and a remote host, on the two engines.

Exit demonstration: `sh scripts/demo/m3.sh [<test-target>]`, then the manual steps that the script prints

1. Starts `mindhead serve` on a temporary `MINDHEAD_HOME`, adds a host and a project whose origin is a local bare repository.
2. Makes a workspace with the scripted harness and the task prompt `$ echo hi > hi.txt && git add hi.txt && git commit -m hi`.
3. Prints `mindhead status` until the agent is `idle`, then sends a second message and shows the queue.
4. Makes a checkpoint, changes a file, restores the checkpoint.
5. Requests a publication, approves it, and prints the log of the origin.
6. Removes the workspace and prints the snapshot report and the objects that stay on the host.
7. Manual: sign in to the harness of the first complete case with `mindhead login`, make a workspace with it, give it a small task, and watch `working` and `idle` in `mindhead status`.

Expected result: The origin has the commit `hi`. The snapshot report names the saved branch. No container, volume or network of the workspace stays. The script prints `M3 DEMO PASSED` and exits 0 for `podman@local`, for `docker@local` and for the SSH test target. The manual step ends with a commit of the real agent in the mirror.

### M3-S1 Server core

- Goal: Start the server in the controller process with token access, calls and sign-in codes.
- Requirements: CMP 4, 11-14, 16, 37-38, 41-42; API 1-3, 5-12, 14-18, 34-36, 58
- Specifications: controller/components.md, interfaces/server-interface.md
- Depends on: M2-S11
- Deliveries:
  - The server listens on `127.0.0.1:4310` by default and refuses each call and WebSocket without the correct token; an absent or empty token gives no access (CMP-11 to CMP-14, CMP-37, API-1 to API-9).
  - A call has the form, the errors and the limits of API-10 to API-18, and each valid call goes to the controller (CMP-4).
  - Tokens and codes come from the random source and have the form and the exchange limit of API-34 to API-36 and API-58.
  - The server writes the server contact file for the local CLI.

### M3-S2 Command line basics

- Goal: Give a person the `mindhead` command for hosts, projects and workspaces.
- Requirements: CMP 21; CLI 1-12, 16-20, 41-55
- Specifications: controller/components.md, interfaces/command-line.md
- Depends on: M3-S1
- Deliveries:
  - `mindhead --help` and each command obey CLI-1 to CLI-6, and the tests start the CLI in a real process (TST-7).
  - `mindhead serve` runs the server, and a server command uses a live server or starts one after proof that none runs (CLI-7, CLI-8, CMP-21).
  - `mindhead status`, `host`, `project` and the workspace commands of CLI-9 to CLI-12 and CLI-16 to CLI-20 work against the local host.
  - Each answer has the output forms, the exit codes and the protection of CLI-41 to CLI-55.

### M3-S3 Scripted harness and agent start

- Goal: Start an agent in a workspace from a harness definition, with the scripted harness as the first harness.
- Requirements: AST 1-8, 16-23; HRN 1-7, 64-66; TST 11
- Specifications: agents/agent-status.md, agents/harnesses.md, quality/testing.md
- Depends on: M3-S2
- Deliveries:
  - The scripted harness of conventions.md is a harness definition for tests, and the lifecycle tests use it (TST-11).
  - The controller starts a harness only from a complete definition and takes no container option from it (HRN-1 to HRN-7, HRN-64 to HRN-66).
  - The supervisor starts the agent in a terminal, and the agent has a state with its data (AST-1 to AST-8).
  - Turn events from the structured source of the harness change the state (AST-16 to AST-23).

### M3-S4 Agent status

- Goal: Know what an agent does: sources in order, a source that stops, status data and its transfer to each reader.
- Requirements: AST 9-15, 24-28, 30-36, 39-50
- Specifications: agents/agent-status.md
- Depends on: M3-S3
- Deliveries:
  - The controller uses the status sources in the order of AST-9 to AST-15, and screen text is the last one.
  - A source that stops gives `unknown`, not `idle` (AST-24 to AST-28).
  - The status data goes to the controller with checks of types and ranges (AST-31 to AST-36, AST-39, AST-40).
  - Each reader gets the data of AST-41 to AST-45, and the status fixtures of AST-46 to AST-50 pass.

### M3-S5 Delivery and message queue

- Goal: Deliver text to an agent exactly one time, and keep a message queue.
- Requirements: DLV 1-49; CLI 21, 23-24
- Specifications: agents/delivery.md, interfaces/command-line.md
- Depends on: M3-S4
- Deliveries:
  - Each delivery has an identifier, and a repeat after a lost answer types nothing a second time (DLV delivery identifiers).
  - Terminal input obeys the rules of DLV-13 to DLV-22, DLV-42 and DLV-45 to DLV-48.
  - The message queue keeps its order across a restart and delivers when the agent is idle (DLV-23 to DLV-35, DLV-49).
  - Quoted text from outside is marked as data and has no control characters (DLV-36 to DLV-40).
  - `mindhead` sends a message and shows and changes the queue (CLI-21 to CLI-24).

### M3-S6 Harness of the first complete case

- Goal: Add the harness of the first complete case: its definition, the discovery and tests of its versions, and the selection of a version.
- Requirements: HRN 15-31, 51-58; CLI 39; TST 48, 63-64
- Specifications: agents/harnesses.md, interfaces/command-line.md, quality/testing.md
- Depends on: M3-S5
- Deliveries:
  - The built-in definition of the harness of the first complete case (table 5 of Product definition) is complete, with status fixtures.
  - The controller finds a new version, records its exact version and integrity value before the first download, and refuses a package that does not match (HRN-15 to HRN-24, TST-48, TST-63, TST-64).
  - A version comes into use only after its harness tests pass (HRN-51 to HRN-58).
  - The selection of a version obeys HRN-25 to HRN-31 and HRN-54, and `mindhead` shows the harnesses (CLI-39).
  - A stand-in package registry serves the harness package in the tests; no test needs a model service.

### M3-S7 Logins

- Goal: Keep the logins of the person and give each workspace a limited copy.
- Requirements: LGN 1-5, 8-28, 40, 42-46; HST 39-40, 54-55; LNK 30
- Specifications: agents/logins.md, hosts/hosts.md, interfaces/link-messages.md
- Depends on: M3-S6
- Deliveries:
  - The original credentials stay on the machine of the person with the modes of LGN-1 to LGN-5.
  - A workspace gets a credential copy without the renewal secret (LGN-8 to LGN-19, LGN-43 to LGN-46).
  - The transfer to a workspace obeys LGN-20 to LGN-28, LGN-40 and LGN-42.
  - A host has a login policy, and a new remote host has the policy off (HST-39, HST-40, HST-54, HST-55).

### M3-S8 Renewal and secrets

- Goal: Renew logins before they end, and keep project secrets.
- Requirements: LGN 29-39, 41; PRJ 31-33, 35-40, 60-62, 64-66; CLI 33-35
- Specifications: agents/logins.md, controller/projects.md, interfaces/command-line.md
- Depends on: M3-S7
- Deliveries:
  - The controller renews a login and sends the new copy to each workspace that uses it; a failed renewal tells the person one time (LGN-29 to LGN-39, LGN-41).
  - A project secret is stored apart from the records, is never in a log or an answer, and an empty secret gives no access (PRJ secrets).
  - `mindhead` manages logins and secrets (CLI-33 to CLI-35).
  - A stand-in model service account answers the renewal in the tests.

### M3-S9 Git flow and publication

- Goal: Bring commits from a workspace into the mirror and publish them after an approval.
- Requirements: CMP 3; CLI 29; TST 15-16; GIT 10-16, 25-26, 28-40, 47-49, 54
- Specifications: controller/components.md, interfaces/command-line.md, quality/testing.md, workspaces/git-flow.md
- Depends on: M3-S8
- Deliveries:
  - The controller fetches from a workspace without the run of a hook or a setting from the agent (GIT-25, GIT-26, TST-15).
  - Git credentials stay on the controller machine (GIT-10 to GIT-16).
  - With the publication setting `ask`, a push occurs only after a person approves it, and the approval covers only the commits of the request (GIT-31 to GIT-40, GIT-54, TST-16).
  - The push goes from the mirror to the origin (CMP-3), and `mindhead` shows and answers a publication request (CLI-29).

### M3-S10 Pull requests, large files and checkpoints

- Goal: Open pull requests on the git host, handle large files and submodules, and make checkpoints.
- Requirements: CLI 25-26, 28; GIT 41-46, 50, 55-65; SNP 31-37, 42-44, 67-68
- Specifications: interfaces/command-line.md, workspaces/git-flow.md, workspaces/snapshot.md
- Depends on: M3-S9
- Deliveries:
  - The controller opens and reads a pull request on the git host of the first complete case; the tests use a stand-in git host server (GIT-41 to GIT-46, GIT-55).
  - Large files and submodules obey GIT-50 and GIT-56 to GIT-65.
  - A checkpoint copies the working tree and the index, and a restore brings them back (SNP checkpoints).
  - `mindhead` lists, makes and restores checkpoints (CLI-25, CLI-26, CLI-28).

### M3-S11 Snapshot

- Goal: Save the work of a workspace in a snapshot in the mirror.
- Requirements: SNP 1-16, 25-29, 38-41, 45-47, 50-52, 61-66, 69
- Specifications: workspaces/snapshot.md
- Depends on: M3-S10
- Deliveries:
  - A snapshot contains the items of SNP-1 to SNP-6 and SNP-38, with the special items of SNP-11 to SNP-16 and SNP-45 to SNP-47.
  - The snapshot run is store-first and can run again after an interruption (SNP-39 to SNP-41, SNP-50 to SNP-52).
  - The report of a snapshot tells what it saved and what it did not save (SNP-7 to SNP-10).
  - The saved work is in the mirror at the location of SNP-25 to SNP-30, and a person can recover it (SNP-64 to SNP-66).

### M3-S12 Removal

- Goal: Remove a workspace and a project without loss of work and without objects left on the host.
- Requirements: PRJ 41-50, 57-59; TST 17; LFC 28, 43, 58-59; SNP 17-24, 30, 48-49, 53-54
- Specifications: controller/projects.md, quality/testing.md, workspaces/lifecycle.md, workspaces/snapshot.md
- Depends on: M3-S11
- Deliveries:
  - A removal runs only when the conditions of SNP-17 to SNP-24, SNP-48, SNP-49, SNP-53 and SNP-54 hold, or a person confirms the loss.
  - The removal sequence obeys LFC-28, LFC-43, LFC-58 and LFC-59.
  - After a removal, no container, volume or network of the workspace is on the host (TST-17).
  - The removal of a project obeys PRJ-41 to PRJ-50 and PRJ-57 to PRJ-59.
  - `sh scripts/demo/m3.sh` passes on the local host with the first engine.

### M3-S13 Remote host over SSH

- Goal: Add the second host kind: a remote host through SSH with shared connections.
- Requirements: HST 34-38, 61-66; TRN 3, 8-20, 51-55, 62-63; SNP 58-60
- Specifications: hosts/hosts.md, hosts/transport.md, workspaces/snapshot.md
- Depends on: M3-S12
- Deliveries:
  - The controller runs engine commands on a host with SSH settings through `ssh`, with the targets and options of TRN-8 to TRN-14 (TRN-3).
  - The SSH connections are shared in slots with the rules of TRN-15 to TRN-20, TRN-51 to TRN-55, TRN-62 and TRN-63.
  - `mindhead host login` opens the slots, and a refused login shows that command (HST-34 to HST-38).
  - A lost host is confirmed only by a person, and the work that the mirror has stays (HST-61 to HST-66, SNP-58 to SNP-60).
  - The end-to-end suite passes with the SSH test target of conventions.md in `MINDHEAD_E2E_HOSTS`.

### M3-S14 Second engine: rootful Docker

- Goal: Add the second engine: make every end-to-end test pass on rootful Docker 27.1.
- Requirements: none
- Specifications: none
- Depends on: M3-S13
- Deliveries:
  - `MINDHEAD_E2E_HOSTS=docker@local bun run test:e2e` passes.
  - The audit, the gate and the nested engine hold their limits on rootful Docker; each difference to Podman has a test that names its requirement.
  - The host examination reports Docker with its version and mode, and refuses a version below 27.1.
  - `sh scripts/demo/m3.sh` passes with each of the three test targets.
- Note: This sprint implements no new requirement. It verifies again, on the second engine, the requirements of M1-S1 to M1-S4, M2-S1 to M2-S10 and M3-S3 to M3-S12 that have an end-to-end test. Its cards have `Implements: none` and name the tests that they make pass.

### M3-S15 Command line output for hosts, projects and workspaces

- Goal: Print with the `mindhead` command what the sprints M0-S2 to M2-S10 gave to "each client": causes, warnings, times and values that are not known.
- Requirements: none
- Specifications: none
- Depends on: M3-S14
- Deliveries:
  - `mindhead status`, `mindhead ls`, `mindhead host`, `mindhead project add`, `mindhead project set`, `mindhead host rm` and `mindhead logs` print each line that a carried row for this sprint names, with the text of the function that the row names.
  - A value that is not known is printed as not known, never as zero or as an empty list.
  - Each end-to-end test of this sprint passes on the three test targets.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

### M3-S16 Carried parts of agents, git and removal

- Goal: Show the parts of earlier requirements that the full sprints M3-S5 to M3-S13 could not take.
- Requirements: none
- Specifications: none
- Depends on: M3-S15
- Deliveries:
  - Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement.
  - Each end-to-end test of this sprint passes on the three test targets.
  - `sh scripts/demo/m3.sh` still passes with each of the three test targets.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

## M4 window

Directory: `docs/build/m4-window/`

Goal: A person does the same work in the window: sees what needs them, talks to an agent, reviews its work, uses the terminal, the preview and the search, with the keyboard alone.

Exit demonstration: `sh scripts/demo/m4.sh`, then the manual procedure `docs/build/m4-window/demo.md` that the last sprint writes

1. The script runs `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser`, starts a server with one workspace of the scripted harness, and prints a sign-in link.
2. Manual: open the link in a Chromium browser. The Agents page shows the workspace.
3. Open the agent. Type `ls` in the terminal. Send a message in the chat. The chat shows the turn.
4. Open the review. The change of the agent is there. Add a note. Make and restore a checkpoint.
5. Let the agent run `python3 -m http.server 8000`. Open the preview. Pick an element.
6. Search for a word of the conversation and go to the hit.
7. Do the last four steps again with the keyboard alone.

Expected result: The browser tests pass and the script prints `M4 DEMO READY` with the link. Each manual step shows what its sentence says. No step needs the mouse on the second pass.

### M4-S1 Server state and catalog

- Goal: Give clients the full state, changes with revisions, the catalog of operations and confirmations.
- Requirements: API 19-26, 31-33, 37-57
- Specifications: interfaces/server-interface.md
- Depends on: M3-S16
- Deliveries:
  - A client gets the full state and then changes with a revision, and finds a missed change (API-22 to API-26).
  - The server refuses a client with an API version that it cannot serve (API-19 to API-21, API-46, API-57).
  - A change call returns a change result, and a repeat has no second effect (API-37 to API-39, API-47, API-48).
  - The catalog has one entry for each operation, and a dangerous operation needs a confirmation (API-40 to API-45, API-49 to API-56).
  - The capacity limits of API-31 to API-33 close only the connection that breaks them.

### M4-S2 Window shell and client state

- Goal: Serve the window, sign in, and keep the client state in step with the server.
- Requirements: CMP 17, 20, 40, 43; TST 20-21, 38, 43; CLS 1-15, 36-53, 56; NAV 1-6; API 4
- Specifications: controller/components.md, interfaces/server-interface.md, quality/testing.md, window/client-state.md, window/navigation.md
- Depends on: M4-S1
- Deliveries:
  - The product build contains the window, and the server serves it.
  - A sign-in link with a code gives the window its token, and the token is not in the local storage (NAV-1 to NAV-6).
  - The client store applies the full state and each change, and connects again after a loss (CLS-1 to CLS-15, CLS-48, CLS-49, CMP-20).
  - The window shows the states of workspaces and hosts, with `not known` shown as such (CLS-41 to CLS-47, CLS-50 to CLS-53).
  - `bun run test:browser` runs tests in a real browser and skips or fails by TST-20, TST-21, TST-38 and TST-43.

### M4-S3 Pages and addresses

- Goal: Build the pages of the window and their addresses.
- Requirements: CLS 16-18; NAV 7-9, 30-49, 57-61
- Specifications: window/client-state.md, window/navigation.md
- Depends on: M4-S2
- Deliveries:
  - The navigation, the Agents page with the board view and the task graph, and the page of an agent exist (NAV-7 to NAV-9, NAV-30 to NAV-38, CLS-16 to CLS-18).
  - Each page has an address, and a reload shows the same page (NAV-39 to NAV-43).
  - The settings pages show and change the settings, and absent data is shown as absent (NAV-44 to NAV-48, NAV-57 to NAV-61).
  - The pages work on a touch screen (NAV-49).

### M4-S4 Needs list and notifications

- Goal: Show a person what needs them: the needs list, the finished list and notifications.
- Requirements: NAV 10-29, 50-56
- Specifications: window/navigation.md
- Depends on: M4-S3
- Deliveries:
  - The needs list has one entry for each thing that needs the person, in the order of NAV-10 to NAV-22, NAV-50 and NAV-51.
  - The finished list obeys NAV-23, NAV-24 and NAV-52.
  - A notification goes out one time for one entry, also with more than one window (NAV-25 to NAV-29, NAV-53 to NAV-56).

### M4-S5 Terminal

- Goal: Show and operate a terminal of a workspace in the window.
- Requirements: API 27-30; ACC 32-36, 51-52; CLS 19-27
- Specifications: interfaces/server-interface.md, quality/accessibility.md, window/client-state.md
- Depends on: M4-S4
- Deliveries:
  - A terminal connection gives the present screen and then the new output (API-27 to API-30).
  - The window keeps a terminal across a loss of its connection and a reload (CLS-19 to CLS-27).
  - The terminal can be used with a keyboard and a screen reader (ACC-32 to ACC-36, ACC-51, ACC-52).
  - A browser test types a command and reads its output.

### M4-S6 Chat

- Goal: Show the conversation of an agent as a chat.
- Requirements: CHT 1-52
- Specifications: window/chat.md
- Depends on: M4-S5
- Deliveries:
  - The controller gets the conversation from the record of the harness and keeps it (CHT-1 to CHT-17, CHT-35 to CHT-43).
  - The chat shows text from an agent as data in the text format of CHT-44 to CHT-52.
  - The rows and the scroll position obey CHT-18 to CHT-25.
  - The window goes to a hit in a conversation (CHT-26 to CHT-34).

### M4-S7 Review: files, changes and notes

- Goal: Let a person read files and changes of a workspace, undo a change and add notes.
- Requirements: CLS 28-35, 54-55; REV 1-26, 51-52, 58-59
- Specifications: window/client-state.md, window/review.md
- Depends on: M4-S6
- Deliveries:
  - The window shows the files and the changes of a workspace (REV-1 to REV-14, REV-51, REV-52).
  - A person can undo one change, and the undo saves the old contents first (REV-15 to REV-18).
  - A note is tied to a place in a file and goes to the agent as marked data (REV-19 to REV-26, REV-58, REV-59).
  - Open files stay open across a reload (CLS-28 to CLS-35, CLS-54, CLS-55).

### M4-S8 Review: checkpoints, test runs and comparison

- Goal: Add checkpoints, test runs and the comparison of agents to the review.
- Requirements: REV 27-50, 53-57
- Specifications: window/review.md
- Depends on: M4-S7
- Deliveries:
  - The window lists checkpoints and restores one after a confirmation (REV-27 to REV-33, REV-57).
  - A test run starts in the workspace, and the window shows its result with its source (REV-34 to REV-45, REV-53 to REV-55).
  - The comparison shows the work of two agents side by side (REV-46 to REV-50, REV-56).

### M4-S9 Preview

- Goal: Show a port of a workspace in the preview, with the bridge, the element picker and the screenshot editor.
- Requirements: TST 22; PRV 1-52
- Specifications: quality/testing.md, window/preview.md
- Depends on: M4-S8
- Deliveries:
  - The preview proxy serves a port of a workspace, adds the script and passes WebSocket traffic (PRV-1 to PRV-11, PRV-37 to PRV-43).
  - The bridge accepts messages only from the page, and a page frame cannot send messages for the page (PRV-12 to PRV-18, TST-22).
  - Errors of the page are shown and can go to the agent as data (PRV-19 to PRV-28).
  - A person can pick an element and edit a screenshot, and what goes to the agent obeys PRV-29 to PRV-36 and PRV-44 to PRV-52.

### M4-S10 Search and timeline

- Goal: Search the kept text and show the timeline.
- Requirements: SRC 1-52
- Specifications: window/search.md
- Depends on: M4-S9
- Deliveries:
  - A query searches the sources of SRC-1 to SRC-8 and SRC-52 in the kept text of SRC-9 to SRC-13 and SRC-48 to SRC-51.
  - The limits hold, and a search gap is shown as a gap, not as no result (SRC-14 to SRC-21).
  - A result opens the place of its hit (SRC-22 to SRC-32).
  - The search for pages and commands works from the keyboard (SRC-33, SRC-34).
  - The Timeline view obeys SRC-35 to SRC-47.

### M4-S11 Accessibility

- Goal: Make the whole window usable with a keyboard and a screen reader, and test it.
- Requirements: ACC 1-31, 37-50, 53-57
- Specifications: quality/accessibility.md
- Depends on: M4-S10
- Deliveries:
  - Each function of the window works with the keyboard alone, with a visible focus (ACC-2 to ACC-18).
  - Each control has a name, a role and a status, and changes are announced (ACC-19 to ACC-31).
  - Text size, contrast, motion and touch targets obey ACC-37 to ACC-46 and ACC-53 to ACC-55.
  - The automatic accessibility tests of ACC-47 to ACC-50, ACC-56 and ACC-57 run in `bun run test:browser`.
  - `sh scripts/demo/m4.sh` passes.

### M4-S12 Pages for hosts, projects and removal, and the Environment view

- Goal: Show in the window what the sprints M0-S2 to M3-S13 gave to "each client" or to "the window" for hosts, images, projects, harness versions, secrets, issues and removal, and add the Environment view of an agent.
- Requirements: none
- Specifications: none
- Depends on: M4-S11
- Deliveries:
  - The window shows each fact that a carried row for this sprint names, in the page that `SETTING_PLACES` or the page list gives.
  - The Environment view of an agent exists (`registerView("environment", ...)`) and shows the network and the isolation of the workspace (NAV-36; the skills come in M5-S12, the devices in M6-S2).
  - The window opens the explanation of a workspace in `error` in one action (DGN-39).
  - Each new page and view is in the page list of the accessibility tests, and `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser` passes.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

### M4-S13 Carried parts of the window

- Goal: Show the parts of earlier requirements that the sprints M4-S1 to M4-S10 could not take: client state, needs list, review, preview and search.
- Requirements: none
- Specifications: none
- Depends on: M4-S12
- Deliveries:
  - Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement.
  - Each new page and view is in the page list of the accessibility tests, and `sh scripts/demo/m4.sh` still passes.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

## M5 orchestration

Directory: `docs/build/m5-orchestration/`

Goal: An orchestrator gives tasks to agents, Mindhead supervises them, and a person sees usage, skills and schedules.

Exit demonstration: `sh scripts/demo/m5.sh`

1. Starts an orchestrator with the scripted harness. Its prompt runs agent commands that make one goal with two tasks.
2. Each task agent makes a commit, records evidence and reports a result. One task asks a question, and the script answers it as the person.
3. The orchestrator accepts the two tasks. The script prints the task graph from `mindhead status`.
4. Adds a skill from a local repository, runs its assessment against a stand-in model service, approves it, and shows it in a new workspace.
5. Makes a schedule for a saved command, moves the test clock, and prints the schedule run.
6. Prints `mindhead usage` with the figures of the stand-in provider.

Expected result: The two tasks are `accepted`, the goal branch has the two commits, the question appears one time, no assessment container stays, the schedule ran one time. The last line is `M5 DEMO PASSED` and the exit code is 0.

### M5-S1 Agent command

- Goal: Give an agent the `mindhead` command in its workspace.
- Requirements: CMP 9, 22; AGC 1-18, 37-45, 47-51
- Specifications: controller/components.md, interfaces/agent-command.md
- Depends on: M4-S13
- Deliveries:
  - The agent command reaches the supervisor through the Unix socket, and the supervisor sends an agent request to the owner (AGC-1 to AGC-10).
  - If the owner does not connect in 15 seconds, the agent command returns an error (CMP-22).
  - An agent can ask a question and give a result, and the person sees them in the needs list (AGC-11 to AGC-18).
  - The resource commands and the commands of an independent agent obey AGC-37 to AGC-45.
  - Waits, changes and losses give the outcomes of AGC-47 to AGC-51.

### M5-S2 Goals, tasks and attempts

- Goal: Let an orchestrator set goals and give tasks to agents, with attempts and limits.
- Requirements: AGC 19-27; CLI 14-15; SUP 1-18, 40-45, 57
- Specifications: interfaces/agent-command.md, interfaces/command-line.md, orchestration/supervision.md
- Depends on: M5-S1
- Deliveries:
  - An orchestrator makes a goal and tasks, and each task gets a workspace (SUP-1 to SUP-10).
  - The attempts and limits of SUP-11 to SUP-18, SUP-40 to SUP-45 and SUP-57 hold.
  - An agent records its plan and its evidence with the agent command (AGC-19 to AGC-27).
  - `mindhead` starts an orchestration and shows the tasks (CLI-14, CLI-15).

### M5-S3 News and interruptions

- Goal: Tell the orchestrator and the person the news of each task, and handle interruptions.
- Requirements: CLI 56-62; SUP 19-33, 46-49, 58
- Specifications: interfaces/command-line.md, orchestration/supervision.md
- Depends on: M5-S2
- Deliveries:
  - The orchestrator gets each news item one time, as marked data (SUP-19 to SUP-33).
  - An interruption obeys SUP-46 to SUP-49 and SUP-58.
  - A person makes each decision of CLI-56 to CLI-62 from the command line.

### M5-S4 Acceptance and task decisions

- Goal: Accept the work of a task: commits, task decisions, acceptance and the replacement of a task workspace.
- Requirements: AGC 28-36, 52-53; SUP 34-39, 50-56; SNP 55-57
- Specifications: interfaces/agent-command.md, orchestration/supervision.md, workspaces/snapshot.md
- Depends on: M5-S3
- Deliveries:
  - An agent reports commits and task decisions with the agent command (AGC-28 to AGC-36, AGC-52, AGC-53).
  - The acceptance of a task obeys SUP-34 to SUP-39 and SUP-50 to SUP-56.
  - The replacement of a task workspace saves the work first (SNP-55 to SNP-57).

### M5-S5 Orchestrator guide

- Goal: Write the orchestrator guide and give it to each orchestrator.
- Requirements: GDE 1-47
- Specifications: orchestration/orchestrator-guide.md
- Depends on: M5-S4
- Deliveries:
  - The guide is a text file in the product build, with the length and consistency rules of GDE-1 to GDE-7 and GDE-39.
  - The guide tells the orchestrator each rule of GDE-8 to GDE-47, and a test examines the guide for each of them.
  - Each command that the guide names exists in the agent command with the same name and options.

### M5-S6 Usage

- Goal: Show the use of model services and act on their limits.
- Requirements: USG 1-49; CLI 32
- Specifications: agents/usage.md, interfaces/command-line.md
- Depends on: M5-S5
- Deliveries:
  - The controller keeps usage figures from the providers and from the harness (USG-1 to USG-21, USG-42, USG-43).
  - A refusal or a limit of a provider changes the state of the agent and tells the person one time (USG-22 to USG-29).
  - Tasks wait for a limit to end and then continue (USG-30 to USG-35, USG-44 to USG-48).
  - Preferences and amounts of money obey USG-36 to USG-41 and USG-49, and `mindhead usage` shows the figures (CLI-32).
  - A stand-in provider answers the usage questions in the tests.

### M5-S7 Models and moves of agents

- Goal: Complete the harness functions: custom definitions, the model catalog, the model of an agent and the move of idle agents.
- Requirements: HRN 8-14, 32-37, 39-50, 59-63
- Specifications: agents/harnesses.md
- Depends on: M5-S6
- Deliveries:
  - A custom definition is checked against HRN-8 to HRN-14 before use.
  - The model catalog is read as data, with the checks of HRN-39 to HRN-44 and HRN-61 to HRN-63.
  - A person sets the model of an agent (HRN-45 to HRN-50).
  - Idle agents move to a new harness version by HRN-32 to HRN-37, HRN-59 and HRN-60.

### M5-S8 Skill library

- Goal: Keep the skill library, read public repositories and deliver skills to agents.
- Requirements: SKL 1-26, 40-56, 64-66; CLI 36-38
- Specifications: agents/skills.md, interfaces/command-line.md
- Depends on: M5-S7
- Deliveries:
  - The library keeps skills with the rules of SKL-1 to SKL-6.
  - The controller reads a public repository without the run of its code (SKL-7 to SKL-17, SKL-51 to SKL-54).
  - A skill goes to an agent only after the approval of SKL-18 to SKL-26, SKL-55 and SKL-56.
  - The delivery to an agent obeys SKL-40 to SKL-46 and SKL-64 to SKL-66, and the text of a skill is data (SKL-47 to SKL-50).
  - `mindhead skill` commands work (CLI-36 to CLI-38).

### M5-S9 Skill assessment

- Goal: Assess a public skill in temporary containers.
- Requirements: SKL 27-37, 39, 57-63; CMP 39; TST 18-19
- Specifications: agents/skills.md, controller/components.md, quality/testing.md
- Depends on: M5-S8
- Deliveries:
  - An assessment runs a harness in temporary containers with a gate, without a volume and without a directory of the host (SKL-27 to SKL-37, SKL-39).
  - The assessment result obeys SKL-57 to SKL-63.
  - End-to-end tests show what the assessment container can read and reach, and that no container or network stays (TST-18, TST-19).
  - The controller removes a temporary container only if it knows that it owns it (CMP-39).

### M5-S10 Templates and saved commands

- Goal: Keep templates and saved commands, and use them.
- Requirements: TPL 1-26, 60; CLI 22
- Specifications: agents/prompts.md, interfaces/command-line.md
- Depends on: M5-S9
- Deliveries:
  - A person makes, changes and deletes templates and saved commands (TPL-1 to TPL-9).
  - The fields of TPL-10 to TPL-17 are filled as data, never as commands.
  - The use of a saved command obeys TPL-18 to TPL-26 and TPL-60.

### M5-S11 Schedules

- Goal: Run saved commands on a schedule.
- Requirements: TPL 27-59
- Specifications: agents/prompts.md
- Depends on: M5-S10
- Deliveries:
  - A person makes a schedule with the checks of TPL-27 to TPL-30 and TPL-45 to TPL-52.
  - A schedule run is store-first, runs one time for one due time and survives a restart (TPL-31 to TPL-44, TPL-53 to TPL-59).
  - `sh scripts/demo/m5.sh` passes.

### M5-S12 Window parts of orchestration and carried parts

- Goal: Complete the window for the functions of M5, and show the parts of earlier requirements that the full sprints of M5 could not take.
- Requirements: none
- Specifications: none
- Depends on: M5-S11
- Deliveries:
  - No part of `SETTINGS_PARTS` shows "This part comes in a later version.": usage, models, harnesses, skills, templates and schedules have their one place in the window (NAV-44).
  - The Environment view shows the skills of an agent, and a person gives and takes a skill there.
  - The charts of the Usage page have a text with the same values (ACC-25).
  - Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement.
  - `sh scripts/demo/m5.sh` still passes.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

## M6 release

Directory: `docs/build/m6-release/`

Goal: A person installs a release on a new machine, and the project shows what it tested.

Exit demonstration: `sh scripts/demo/m6.sh` on a new Ubuntu 24.04 x64 machine, then the procedure `docs/release/checklist.md` that the last sprint writes

1. Builds the release files, examines the checksum of the program file, and copies it to an empty directory of the command path.
2. Runs `mindhead doctor` and `mindhead serve --demo`, and requests the window of demo mode.
3. Makes a workspace, forwards a port of it, makes a backup, recovers the backup into a second `MINDHEAD_HOME`, and shows the same records.
4. Upgrades from the program file of the commit before, with a workspace that runs.
5. Runs `bun run test:e2e` on each test target, `bun run test:browser` and `bun run test:perf`.
6. Manual: do the real-model test and the git host level tests of `docs/release/checklist.md`, and write their date and result to the status page.

Expected result: Each step prints `STEP <n> OK` and the last line is `M6 DEMO PASSED`. The workspace runs through the upgrade. The status page has a dated result for each level test of the first complete case.

### M6-S1 Ports

- Goal: Bring a port of a workspace to the machine of the person.
- Requirements: CLI 30; PRT 1-18, 20-39
- Specifications: interfaces/command-line.md, workspaces/ports.md
- Depends on: M5-S12
- Deliveries:
  - The controller finds the ports of a workspace (PRT-1 to PRT-6).
  - A port opens on the machine of the person only after the permission of PRT-7 to PRT-10, at the addresses of PRT-11 to PRT-16.
  - The local port obeys PRT-17, PRT-18, PRT-20 to PRT-24 and PRT-39, and a restart keeps or ends it by PRT-25 to PRT-34.
  - The limits of PRT-35 to PRT-38 hold, and `mindhead ports` and `mindhead forward` work (CLI-30).

### M6-S2 Devices

- Goal: Give a workspace a serial device of the machine of the person.
- Requirements: CLI 31; DEV 1-48
- Specifications: interfaces/command-line.md, workspaces/devices.md
- Depends on: M6-S1
- Deliveries:
  - The controller finds serial devices on Linux and identifies each one (DEV-1 to DEV-11, DEV-43, DEV-44).
  - A workspace uses a device only after a permission, and only one user at a time (DEV-12 to DEV-18, DEV-29, DEV-30, DEV-45 to DEV-48).
  - The device appears in the workspace as DEV-19 to DEV-28 give, through a `device.open` channel of the link.
  - A device that goes away, a failure and the end of a permission obey DEV-31 to DEV-42.
  - The tests use a pseudo terminal pair as a stand-in device; `mindhead devices` and the `mindhead device` commands `share`, `end`, `add` and `forget` work (CLI-31).

### M6-S3 Demo mode

- Goal: Run the window with sample data in demo mode.
- Requirements: DMO 1-40
- Specifications: window/demo-mode.md
- Depends on: M6-S2
- Deliveries:
  - `mindhead serve --demo` starts a server with its own token and prints a sign-in link (DMO-1 to DMO-6, DMO-35 to DMO-37).
  - Demo mode reads and writes nothing of a real installation (DMO-7 to DMO-12, DMO-38).
  - Demo mode uses the same window code and the same catalog (DMO-13 to DMO-22).
  - Terminals, sample data and the preview obey DMO-23 to DMO-34, DMO-39 and DMO-40.

### M6-S4 Diagnostics

- Goal: Examine an installation on request: `doctor`, the deep examination, the fault report and `prune`.
- Requirements: HST 27-33; CLI 40, 64-65; DGN 25, 27, 30-38, 49
- Specifications: hosts/hosts.md, interfaces/command-line.md, quality/diagnostics.md
- Depends on: M6-S3
- Deliveries:
  - `mindhead doctor` gives a check result with its cause for each check, and changes no workspace (DGN-25, DGN-27, DGN-30 to DGN-32, DGN-49).
  - `mindhead doctor <host> --deep` does the steps of HST-27 to HST-33 with the container options of a workspace.
  - The fault report contains what DGN-33 to DGN-38 give and no secret.
  - `mindhead prune` and the commands of CLI-63 to CLI-65 work (CLI-40).

### M6-S5 Installation, upgrade and backup

- Goal: Install, upgrade, back up, move and uninstall Mindhead.
- Requirements: INS 1-6, 14-18, 20, 22-35, 43-57, 60-63; CLI 63
- Specifications: interfaces/command-line.md, product/installation.md
- Depends on: M6-S4
- Deliveries:
  - A person gets one program file, examines its integrity and starts it (INS-1 to INS-6).
  - An upgrade makes a store copy, migrates, and keeps workspaces that run (INS-15 to INS-23, INS-51).
  - A backup and its recovery, also on a second machine, obey INS-14, INS-24 to INS-35 and INS-52 to INS-57.
  - The uninstallation removes what INS-43 to INS-50 and INS-60 to INS-63 give, and nothing else.

### M6-S6 Performance

- Goal: Measure the capacity and the time limits, and make the product hold them.
- Requirements: PRF 1-40
- Specifications: quality/performance.md
- Depends on: M6-S5
- Deliveries:
  - `bun run test:perf` measures each limit of Performance by the method of PRF-1 to PRF-4 and PRF-34 to PRF-37.
  - The start of a workspace, the response of the controller and the store hold PRF-5 to PRF-16.
  - The state traffic, the memory and the load without work hold PRF-17 to PRF-25 and PRF-31 to PRF-33.
  - The capacity of PRF-26 to PRF-30 and PRF-38 to PRF-40 holds with the scripted harness.

### M6-S7 Threat model verification

- Goal: Show with tests that each requirement of the threat model holds.
- Requirements: PRD 7-12, 14-20, 37-38; THR 2-5, 7-8, 12-15, 18-19, 21, 23-26, 29-41
- Specifications: product/definition.md, product/threat-model.md
- Depends on: M6-S6
- Deliveries:
  - Each requirement of Threat model has an end-to-end or unit test with its identifier in the name, with a hostile action of the scripted harness where the requirement is about an agent.
  - The messages about accepted risks appear where THR-32, THR-35, THR-37 and THR-38 give them.
  - The independence and external-system requirements of PRD-7 to PRD-20, PRD-37 and PRD-38 have tests: the product works with each external system absent or slow.
  - `bun run trace THR` lists no requirement without a test.

### M6-S8 Support levels and status page

- Goal: Show support levels in each client and write the status page.
- Requirements: PRD 1-6, 21-33, 35-36, 39-47; TST 32-35, 49-50, 65
- Specifications: product/definition.md, quality/testing.md
- Depends on: M6-S7
- Deliveries:
  - Each item has one support level, and each client shows the word "experimental" adjacent to each such item (PRD-27 to PRD-33, PRD-35, PRD-41, PRD-47).
  - The platform checks of PRD-21 to PRD-26, PRD-39 and PRD-40 run at the start.
  - The license and price requirements of PRD-42 to PRD-46 hold in the build tree.
  - The status page lists what the product does not do, and each test result with its date (TST-32 to TST-35, TST-49, TST-50, TST-65).
  - A test compares the use cases of Product definition with the catalog and the command line (PRD-1 to PRD-6, PRD-36).

### M6-S8b Carried parts of the release milestone

- Goal: Show the parts of earlier requirements that the full sprints M6-S2 to M6-S7 could not take, before the release sprint.
- Requirements: none
- Specifications: none
- Depends on: M6-S8
- Deliveries:
  - Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement.
  - The Environment view shows the devices of a workspace with their live condition.
- Note: This sprint implements no new requirement. It takes the rows of the Carried tables that name it. Its cards have `Implements: none` and the carried requirement in `Secondary`.

### M6-S9 Release

- Goal: Make a release: the release workflow, the screen reader suite, the real-model test and the final checks.
- Requirements: CLI 66-67; INS 36-42, 58-59, 64-67; TST 23-27, 44-45, 53-57, 61-62
- Specifications: interfaces/command-line.md, product/installation.md, quality/testing.md
- Depends on: M6-S8b
- Deliveries:
  - The release workflow builds one program file for each platform, with the checks and the files of INS-36 to INS-42, INS-58, INS-59 and INS-64 to INS-67.
  - Before a release, the automatic run does the end-to-end suites on each supported host platform and engine and the screen reader suite, with one repeat of a failed screen reader test (TST-53 to TST-57).
  - The screen reader suite is a separate package, writes transcripts and examines the search (TST-23 to TST-27, TST-44, TST-45).
  - The release procedure examines the digest of the default operating system image (TST-61, TST-62).
  - The CLI has a command for each operation of a person (CLI-66, CLI-67).
  - `docs/release/real-model-test.md` gives the six steps of the real-model test as a procedure for a person, and the status page has a row for its date and result.
  - `docs/release/checklist.md` has one step for each row of the section "Checks by a person" of this file, with the requirement, the procedure and the place of the result. A test compares the checklist with that list.
  - The release gate refuses a release without the results of the real trials of the orchestrator guide (GDE-33, GDE-36 to GDE-38, GDE-43 to GDE-45), of the skill assessment measurement (SKL-63) and of the comparison of the status fixtures (AST-50).
  - `sh scripts/demo/m6.sh` passes.

## Parts that an early sprint makes and a later sprint extends

A milestone sometimes needs a part before the sprint that has its requirements. Exactly one sprint makes the part, in a thin form.
The later sprint changes the same files and the same names: its cards say `change`, never `create`. `docs/build/names.md` has the paths.

| Part | Thin form, made in | Extended in |
| --- | --- | --- |
| Program for containers `dist/mindhead-container`, entry `src/container/main.ts` | M2-S3-T02 (word `gate`) | M2-S4 (`gate-check`), M2-S5 (`supervisor`, `connect`), M3-S3 (agent words, first `hook`), M3-S6 (`test-provider`), M5-S1 (all agent commands), M5-S7 (`record`) |
| Archive form `src/shared/tar.ts` | M1-S1-T13 (`makeTar`) | M6-S4 (header reader, backup archive) |
| Download server and container registry stand-ins | M1-S3-T06, M1-S3-T07 | M3-S6-T02 builds the package registry stand-in on the download server |
| Git server stand-in `src/testing/git-server.ts` | M1-S5-T02 (read only) | M3-S9-T04 (authentication, push, modes), M3-S10-T01 (the git host interface, in `git-host-server.ts`) |
| Volume of the ownership record | M2-S1-T08 to M2-S1-T10 (name, mount, creation) | M2-S9-T01 (the record and its check) |
| Machine identifier | M2-S9-T02b | M6-S5 (backup, machine move) |
| Server method definitions `defineMethod`, `METHODS` | M3-S1-T03 | M4-S1 (API-40 to API-56: each row of the tables, `methodEntry`, the types of table 16) |
| Method `state` and the state objects | M3-S1-T10 (host, project, workspace, one revision) | M4-S1 (changes with revisions, all kinds, `STATE_READERS`) |
| `effect.get` and `confirmation.add` (API-45, API-55, API-56) | M3-S2-T09 | M4-S1-T13, M4-S1-T14 |
| Terminal connection `/ws/terminal` (API-27 to API-30) | M3-S2-T13, for `mindhead attach` | M4-S5-T01 |
| Agent program in the workspace: `src/agentcmd/main.ts` with the word `hook` | M3-S3-T06 | M3-S9-T10 (`publish`, narrow), M5-S1 (the agent command), M5-S4-T11 (`publish`, complete) |
| Inbox entries in the state | M3-S9-T09 (publication requests) | M4-S4-T01 (`inboxEntries`, all kinds) |
| `mindhead inbox`, `approve`, `refuse` | M3-S9-T12 | M5-S3 (`answer`, the decisions of CLI-56 to CLI-62) |
| Snapshot tree code `runSafeGit`, `buildTrees` | M3-S10-T09 (checkpoints) | M3-S11 (snapshot) |
| Text search with `mindhead search` (CLI-25) | M3-S10-T14 | M4-S10 (SRC) |
| `mindhead host lost` (CLI-56) | M3-S13-T11 | M5-S3-T11 |
| Platform check of PRD-26 | M1-S2-T05 (a test with PRD-26 in `Secondary`) | M6-S8-T03 |
| `file.write` | M4-S5-T09 (file drop) | M4-S7 (`file.list`, `file.read`) |

Parts that come late, and what the earlier sprint does without them:

| Part | Comes in | Before that |
| --- | --- | --- |
| Detection of ports (PRT-1) | M6-S1 | In M4-S9 the person types the port of the preview. |
| Reference workload | M6-S6-T02 | CLS-38 is carried from M4-S2 to M6-S6. |
| Skills of an agent | M5-S8, M5-S9 | AGC-40 to AGC-43 are carried from M5-S1. |
| Token replacement that closes connections (THR-7) | M6-S7 | M6-S4 makes `token replace` and prints the link (CLI-65). |

## Checks by a person

No automatic test can do these checks. Each one has a row in the table Not by test or Carried of its sprint.
M6-S9 puts each of them into `docs/release/checklist.md` as one step, and a person does them before a release.

| Requirement | From | What the person does |
| --- | --- | --- |
| TST-46 | M0-S1 | Push a change with a type error to the build service and see that the run `check` fails. |
| STO-5 | M0-S2 | Cut the power of a virtual machine during writes and see that no confirmed change is lost. |
| TST-52 | M1-S1 | Put a fault of an end-to-end test on the main branch of a copy of the repository and see that the run `e2e` fails. |
| TST-30 | M1-S3 | Build the images with `--no-cache` at two dates and compare the three versions. |
| TRN-54, TRN-55 | M3-S13 | With a second user account, try to list and to use the directory of the control sockets. |
| CHT-35 | M4-S6 | In the real-model test, compare the chat with the terminal of the real harness. |
| ACC-1 | M4-S11 | Examine each criterion with the result `not examined`, also on the pages of M5 and M6. |
| ACC-35, ACC-36 | M4-S5 | With a real screen reader: an announcement has at most 10 transcript lines, and the reader says that the input is not available. |
| PRV-36 | M4-S9 | Do the pick with a real screen reader and find each element in its transcript. |
| ACC-49, ACC-50, ACC-56 | M4-S11 | Do the tasks of table 2 with a screen reader (also a daily user of one) and add the nine rows of the release to `docs/accessibility/examinations.md`. |
| GDE-2, GDE-3, GDE-11 | M5-S5 | Read the orchestrator guide for length, consistency and tone. |
| GDE-33, GDE-34, GDE-36 to GDE-38, GDE-43 to GDE-45 | M5-S5 | Do 10 trials with real models for each scenario and model, record the exact model version, run `bun scripts/guide/check-evaluation.ts`, and examine the origin of each trial for a publication without a permission. |
| SKL-63 | M5-S9 | Run `bun run measure:assessment` with a paid account and add the row of each measured model to `docs/release/skill-assessment.md`. |
| PRT-12 | M6-S1 | Connect to a forwarded port from a second machine. |
| DEV-23, DEV-28 | M6-S2 | Flash a real board with `esptool --port rfc2217://localhost:2217`, on the local host and on a remote host. |
| DMO-1, DMO-27 | M6-S3 | Start demo mode on a machine without an engine and without a network, and read the sample data and the recordings. Replace the stand-in recording by one of the real harness. |
| DGN-33 | M6-S4 | Read each file of a real fault report. |
| INS-3 | M6-S5 | Install with the network blocked except the one host of the release. |
| PRF-34, PRF-35 | M6-S6 | Run the full `bun run test:perf` on the reference machine and host, and read the five values of the job `perf`. |
| PRD-17, PRD-20 | M6-S7 | Use the window from a second machine (UC-5, UC-6), and add a new machine with SSH and an engine. |
| PRD-1, PRD-33, PRD-41, PRD-47 | M6-S8 | Do the 25 use cases, the real-model test and the git host level tests with the accounts of the project owner. |
| PRD-36, PRD-45 | M6-S8 | Read the specifications of table 7 and the terms of the makers. |
| CLI-42 | M3-S2 | Compare the field names of `--json` with those of the release before. |
| INS-37, INS-41, INS-58, INS-59 | M6-S9 | Examine the release files, and run the command of the release text on a new machine. |
| TST-24, TST-26, TST-44, TST-54 | M6-S9 | See the results of the screen reader suite and of each platform in the release run. |
| Exit demonstration of M3, step 7 | M3 | Sign in to the harness of the first complete case, give it a small task, and see `working` and `idle`. |

## Deferred

These requirements are in no sprint. Each one is for an item outside the first complete case
(table 5 of `docs/specs/product/definition.md`, design rule 15).
A later plan adds them through the level tests of that table.

| Requirement | Reason |
| --- | --- |
| TRN-5 | Podman on macOS is outside the first complete case (table 5 of Product definition). |
| LGN-6 | Rule for the second harness. The first complete case has one harness (PRD-29). |
| LGN-7 | Rule for the second harness. The first complete case has one harness (PRD-29). |
| PRT-19 | Rule for macOS, which is outside the first complete case. |

## Partly deferred

These requirements are in a sprint, but one part of each is for an item outside the first complete case.
The sprint implements and tests the part for the first complete case.
It implements the other part only where the table says so, and no test of the plan covers that part.

| Requirement | Sprint | Part in the plan | Part that is deferred |
| --- | --- | --- | --- |
| IMG-4 | M1-S3 | Images for `x86_64`. The build accepts the processor type as a parameter. | The build and the tests of `arm64` images. |
| DEV-2 | M6-S2 | The search in `/dev/ttyUSB*` and `/dev/ttyACM*` on Linux. | The search in `/dev/cu.*` on macOS. |
| TST-24, TST-44 | M6-S9 | The workflow files for the three screen readers. Orca with Firefox on Linux must pass. | A pass with NVDA on Windows and VoiceOver on macOS. The status page reports their results as they are. |
| INS-36 to INS-42 | M6-S9 | Program files for Linux and macOS on x64 and arm64 come from the release workflow. Linux on x64 passes all suites. | Tests on the three other platforms. They are `experimental`. |
| HRN-1 to HRN-7 | M3-S3, M3-S6 | The scripted harness and the harness of the first complete case. | Built-in definitions of other harnesses. A person can add one as a custom definition (M5-S7). |
| GIT-41 to GIT-46 | M3-S10 | The git host of the first complete case and a git server without a git host interface. | Other git hosts. |
| LGN-8, LGN-9, LGN-11, LGN-12, LGN-44 | M3-S7 | The credential copy for the harness of the first complete case and for the scripted harness. | The paths and field names of the credentials of other harnesses. |
| TST-39, TST-52 | M1-S1 | The end-to-end run on `podman@local`. M3-S13 and M3-S14 add the SSH and Docker targets. | Targets on other platforms. |
