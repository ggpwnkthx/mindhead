# M2-S11 Carried parts of the workspace

Milestone: M2 workspace
Sprint: M2-S11
Depends on: M2-S10
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Show the parts of earlier requirements that the sprints M2-S1 to M2-S7 could not take, now that a workspace starts.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: Each row of the Carried tables of M0-S1 to M2-S10 that names this sprint has a card here, with a test whose name starts with the requirement. (no card yet)
- D2: `bun scripts/demo/m2.ts` still passes. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M2-S11

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S11
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s11.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M2-S11 DEMO PASSED`.
