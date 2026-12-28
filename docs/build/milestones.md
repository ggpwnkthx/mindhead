# Milestones

This page is the view of the build plan for a person. `roadmap.md` has the detail: the steps of each exit demonstration, and the requirements and deliveries of each sprint.
The tables of sprints are made by `python3 docs/build/tools/plan.py milestones`. Do not edit them by hand. `plan.py check` fails when they are old.

<!-- counts all -->
7 milestones, 71 sprints, 1385 task cards.
<!-- end -->

Each sprint after the first starts with a preparation: a session compares its cards with the source, corrects them and asks its questions (`README.md`, "Why each sprint has a preparation").
A milestone is done when each of its sprints passed its sprint check, and a person ran the exit demonstration and saw the expected result.
A sprint whose title starts with "Carried parts" or that has no requirements of its own completes earlier requirements: the window part, the command line part or the remote part that the earlier sprint could not show.

## M0 foundation

Goal: A build tree that checks itself, with the store, the data model and the logs of the controller.

Deliveries:

- `bun run check` runs the type check, the lint, the rule check, the unit suite and the product build, and exits with 0.
- The unit suite runs on temporary Mindhead directories and calls no engine.
- The store keeps each confirmed change after a `SIGKILL` of the controller, and shows a damaged record as a bad record, not as absent.
- Each record kind of the data model has a schema, and a record with a bad form is refused at the write.
- The log of the controller has no secret, and each failed operation keeps its cause.
- `bun run trace <sprint>` lists the tests of each requirement and fails when one has none.

Exit demonstration: `bun scripts/demo/m0.ts`

Expected result: Each step prints `STEP <n> OK`. The directories have the mode `0700`. The last line is `M0 DEMO PASSED` and the exit code is 0.

<!-- counts M0 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M0-S1 | Repository, toolchain and checks | 14 |
| M0-S2 | Store | 13 |
| M0-S3 | Data model | 23 |
| M0-S4 | Logs, error messages and controller start | 15 |
| | Total | 65 |
<!-- end -->

## M1 hosts

Goal: The controller operates the engine of the local host with three results, builds the images, and adds a project with its mirror.

Deliveries:

- Each engine command gives success, failure or not known, with a cause of table 1 of Engine results. A list that is not known is never an empty list.
- `bun run test:e2e` runs on a real rootless Podman and fails, not skips, without an engine.
- The examination of a host gives the engine kind, the version and the mode, and refuses an engine below the minimum.
- The image build is repeatable: a second build with the same inputs gives the same image name and builds nothing.
- A project has a mirror of its repository, and a fetch that fails changes no branch of the mirror.
- The settings of a project and the global settings are checked against one schema.

Exit demonstration: `bun scripts/demo/m1.ts` (needs rootless Podman 4.9 or newer)

Expected result: Each step prints `STEP <n> OK`. The last line is `M1 DEMO PASSED` and the exit code is 0. `podman images --filter label=mindhead.managed=1` lists the images.

<!-- counts M1 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M1-S1 | Engine commands and results | 14 |
| M1-S2 | Local host | 17 |
| M1-S3 | Image build | 18 |
| M1-S4 | Image upkeep and host removal | 14 |
| M1-S5 | Projects, settings and mirror | 24 |
| | Total | 87 |
<!-- end -->

## M2 workspace

Goal: One workspace starts on the local host with all its limits, stays alive without the controller, and has a supervisor that answers through the link.

Deliveries:

- The main container runs the agent as user 59000 with a read-only root, without capabilities, and the audit refuses a container with a weaker option.
- A workspace reaches a public destination only through its gate, and reaches no private address and no other workspace.
- A nested engine runs containers whose root is not root on the host.
- The supervisor answers `hello`, terminals and file reads over the link, and a repeated change has one effect.
- A start that the controller left in the middle continues after a restart of the controller, without a second container.
- A copied controller directory, and a controller that is not the owner, cannot control a workspace.

Exit demonstration: `bun scripts/demo/m2.ts`

Expected result: `id` prints `uid=59000`. `touch /usr/x` and the request to `169.254.169.254` fail. The permitted request succeeds. The nested root is not user 0 on the host. The last line is `M2 DEMO PASSED`, the exit code is 0, and `podman ps -a --filter label=mindhead.managed=1` is empty.

<!-- counts M2 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M2-S1 | Workspace containers | 16 |
| M2-S2 | Audit | 10 |
| M2-S3 | Network gate | 16 |
| M2-S4 | Gate HTTP rules and gate replacement | 13 |
| M2-S5 | Supervisor and link | 22 |
| M2-S6 | Link reliability and forwards | 24 |
| M2-S7 | Workspace start | 22 |
| M2-S8 | Stop, restart and reconciliation | 15 |
| M2-S9 | Ownership and takeover | 18 |
| M2-S10 | Nested engine | 16 |
| M2-S11 | Carried parts of the workspace | 12 |
| | Total | 184 |
<!-- end -->

## M3 agent

Goal: A person uses the `mindhead` command to run an agent from task prompt to published commit and safe removal, on the local host and a remote host, on the two engines.

Deliveries:

- `mindhead serve` answers each method only with the token, and each command of the catalog prints its result and its exit code in one form.
- The scripted harness starts in a workspace with the task prompt, and `mindhead status` shows `working`, `idle`, `waiting` and `unknown` from structured sources only.
- A message reaches the agent one time, also after a lost answer, and no text goes into a question of the harness without an input authorization.
- The harness of the first complete case is installed at a pinned version, and a login of the person is copied into a workspace without a secret in a log.
- A publication needs an approval of the person, and the origin gets exactly the approved commit.
- A removal saves unpublished work as a snapshot first, or needs a loss confirmation.
- The end-to-end suite passes on `podman@local`, on `docker@local` and on the SSH test target.

Exit demonstration: `sh scripts/demo/m3.sh [<test-target>]`, then the manual step that the script prints

Expected result: The origin has the commit `hi`. The snapshot report names the saved branch. No container, volume or network of the workspace stays. The script prints `M3 DEMO PASSED` and exits with 0 for each of the three test targets. The manual step ends with a commit of the real agent in the mirror.

<!-- counts M3 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M3-S1 | Server core | 16 |
| M3-S2 | Command line basics | 24 |
| M3-S3 | Scripted harness and agent start | 21 |
| M3-S4 | Agent status | 18 |
| M3-S5 | Delivery and message queue | 24 |
| M3-S6 | Harness of the first complete case | 24 |
| M3-S7 | Logins | 21 |
| M3-S8 | Renewal and secrets | 19 |
| M3-S9 | Git flow and publication | 24 |
| M3-S10 | Pull requests, large files and checkpoints | 24 |
| M3-S11 | Snapshot | 24 |
| M3-S12 | Removal | 21 |
| M3-S13 | Remote host over SSH | 17 |
| M3-S14 | Second engine: rootful Docker | 12 |
| M3-S15 | Command line output for hosts, projects and workspaces | 22 |
| M3-S16 | Carried parts of agents, git and removal | 21 |
| | Total | 332 |
<!-- end -->

## M4 window

Goal: A person does the same work in the window: sees what needs them, talks to an agent, reviews its work, uses the terminal, the preview and the search, with the keyboard alone.

Deliveries:

- The window shows the state of the server at most one revision late, and says so when the connection is lost: it never shows old data as current.
- The page Agents and the needs list show each workspace and each thing that waits for the person.
- The terminal, the chat, the review with notes and checkpoints, the tests, the preview with the pick, and the search work in a real Chromium (`bun run test:browser`).
- Text from an agent is shown as text: no markup, link or control character of it acts in the window.
- Each page passes the automatic accessibility check, and each function works with the keyboard alone.
- The pages for hosts, projects and removal and the Environment view exist (M4-S12).

Exit demonstration: `sh scripts/demo/m4.sh`, then the manual procedure `docs/build/m4-window/demo.md`

Expected result: The browser tests pass and the script prints `M4 DEMO READY` with the link. Each manual step shows what its sentence says. No step needs the mouse on the second pass.

<!-- counts M4 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M4-S1 | Server state and catalog | 24 |
| M4-S2 | Window shell and client state | 15 |
| M4-S3 | Pages and addresses | 24 |
| M4-S4 | Needs list and notifications | 16 |
| M4-S5 | Terminal | 14 |
| M4-S6 | Chat | 20 |
| M4-S7 | Review: files, changes and notes | 24 |
| M4-S8 | Review: checkpoints, test runs and comparison | 20 |
| M4-S9 | Preview | 20 |
| M4-S10 | Search and timeline | 20 |
| M4-S11 | Accessibility | 23 |
| M4-S12 | Pages for hosts, projects and removal, and the Environment view | 20 |
| M4-S13 | Carried parts of the window | 21 |
| | Total | 261 |
<!-- end -->

## M5 orchestration

Goal: An orchestrator gives tasks to agents, Mindhead supervises them, and a person sees usage, skills and schedules.

Deliveries:

- An agent in a workspace runs `mindhead` commands, and each one is checked against the role of that agent in the controller.
- A goal has tasks with states, evidence and results; a task is `accepted` only by the orchestrator or the person.
- A question of an agent reaches the person one time, and the answer reaches the agent that asked.
- The supervision restarts or reports an agent that stopped, by fixed rules and without a model.
- Usage figures, models, skills with their assessment, templates and schedules each have their commands and their one place in the window.
- A skill from outside is never active before an assessment and an approval of the person.

Exit demonstration: `sh scripts/demo/m5.sh`

Expected result: The two tasks are `accepted`, the goal branch has the two commits, the question appears one time, no assessment container stays, the schedule ran one time. The last line is `M5 DEMO PASSED` and the exit code is 0.

<!-- counts M5 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M5-S1 | Agent command | 24 |
| M5-S2 | Goals, tasks and attempts | 24 |
| M5-S3 | News and interruptions | 18 |
| M5-S4 | Acceptance and task decisions | 22 |
| M5-S5 | Orchestrator guide | 17 |
| M5-S6 | Usage | 24 |
| M5-S7 | Models and moves of agents | 22 |
| M5-S8 | Skill library | 24 |
| M5-S9 | Skill assessment | 18 |
| M5-S10 | Templates and saved commands | 19 |
| M5-S11 | Schedules | 17 |
| M5-S12 | Window parts of orchestration and carried parts | 14 |
| | Total | 243 |
<!-- end -->

## M6 release

Goal: A person installs a release on a new machine, and the project shows what it tested.

Deliveries:

- A port of a workspace is forwarded to the machine of the person, and a serial device of that machine is usable in a workspace.
- `mindhead serve --demo` shows the window with sample data on a machine without an engine.
- `mindhead doctor`, the fault report, the backup, the recovery, the upgrade and the downgrade work, and a backup from outside is read as data.
- The performance tests give the values of the Performance tables for the reference workload.
- Each threat of the threat model with an answer has a test that tries the attack, with a control case.
- The status page shows, for each supported target, the date and the result of each level test.
- A release has its program files, `SHA256SUMS`, a signature and the license files, and the release gate refuses a release without its results.

Exit demonstration: `sh scripts/demo/m6.sh` on a new Ubuntu 24.04 x64 machine, then the procedure `docs/release/checklist.md`

Expected result: Each step prints `STEP <n> OK` and the last line is `M6 DEMO PASSED`. The workspace runs through the upgrade. The status page has a dated result for each level test of the first complete case.

<!-- counts M6 -->
| Sprint | Title | Cards |
| --- | --- | --- |
| M6-S1 | Ports | 18 |
| M6-S2 | Devices | 24 |
| M6-S3 | Demo mode | 18 |
| M6-S4 | Diagnostics | 24 |
| M6-S5 | Installation, upgrade and backup | 24 |
| M6-S6 | Performance | 24 |
| M6-S7 | Threat model verification | 24 |
| M6-S8 | Support levels and status page | 24 |
| M6-S8b | Carried parts of the release milestone | 9 |
| M6-S9 | Release | 24 |
| | Total | 213 |
<!-- end -->

## After the last milestone

The section "Checks by a person" of `roadmap.md` lists what no automatic test can show. `docs/release/checklist.md` (M6-S9) has one step for each row.
The section "Deferred" of `roadmap.md` lists what is outside the first complete case. `spec-gaps.md` lists what the plan had to add to the specifications.
