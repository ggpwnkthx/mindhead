# M4-S13 Carried parts of the window

Milestone: M4 window
Sprint: M4-S13
Depends on: M4-S12
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Show the parts of earlier requirements that the sprints M4-S1 to M4-S10 could not take: client state, needs list, review, preview and search.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement. (no card yet)
- D2: Each new page and view is in the page list of the accessibility tests, and `sh scripts/demo/m4.sh` still passes. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M4-S13

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M4-S13
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s13.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M4-S13 DEMO PASSED`.
