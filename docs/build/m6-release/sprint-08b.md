# M6-S8b Carried parts of the release milestone

Milestone: M6 release
Sprint: M6-S8b
Depends on: M6-S8
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Show the parts of earlier requirements that the full sprints M6-S2 to M6-S7 could not take, before the release sprint.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement. (no card yet)
- D2: The Environment view shows the devices of a workspace with their live condition. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M6-S8b

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M6-S8b
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m6-s8b.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M6-S8b DEMO PASSED`.
