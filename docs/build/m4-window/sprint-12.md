# M4-S12 Pages for hosts, projects and removal, and the Environment view

Milestone: M4 window
Sprint: M4-S12
Depends on: M4-S11
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Show in the window what the sprints M0-S2 to M3-S13 gave to "each client" or to "the window" for hosts, images, projects, harness versions, secrets, issues and removal, and add the Environment view of an agent.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: The window shows each fact that a carried row for this sprint names, in the page that `SETTING_PLACES` or the page list gives. (no card yet)
- D2: The Environment view of an agent exists (`registerView("environment", ...)`) and shows the network and the isolation of the workspace (NAV-36; the skills come in M5-S12, the devices in M6-S2). (no card yet)
- D3: The window opens the explanation of a workspace in `error` in one action (DGN-39). (no card yet)
- D4: Each new page and view is in the page list of the accessibility tests, and `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser` passes. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M4-S12

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M4-S12
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s12.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M4-S12 DEMO PASSED`.
