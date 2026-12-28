# M5-S12 Window parts of orchestration and carried parts

Milestone: M5 orchestration
Sprint: M5-S12
Depends on: M5-S11
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Complete the window for the functions of M5, and show the parts of earlier requirements that the full sprints of M5 could not take.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: No part of `SETTINGS_PARTS` shows "This part comes in a later version.": usage, models, harnesses, skills, templates and schedules have their one place in the window (NAV-44). (no card yet)
- D2: The Environment view shows the skills of an agent, and a person gives and takes a skill there. (no card yet)
- D3: The charts of the Usage page have a text with the same values (ACC-25). (no card yet)
- D4: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement. (no card yet)
- D5: `sh scripts/demo/m5.sh` still passes. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M5-S12

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S12
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s12.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M5-S12 DEMO PASSED`.
