# M3-S16 Carried parts of agents, git and removal

Milestone: M3 agent
Sprint: M3-S16
Depends on: M3-S15
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Show the parts of earlier requirements that the full sprints M3-S5 to M3-S13 could not take.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement. (no card yet)
- D2: Each end-to-end test of this sprint passes on the three test targets. (no card yet)
- D3: `sh scripts/demo/m3.sh` still passes with each of the three test targets. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M3-S16

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S16
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s16.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M3-S16 DEMO PASSED`.
