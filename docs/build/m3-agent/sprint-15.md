# M3-S15 Command line output for hosts, projects and workspaces

Milestone: M3 agent
Sprint: M3-S15
Depends on: M3-S14
Requirements: none
Specifications: none
Tasks: 0
New dependencies: none

## Goal

Print with the `mindhead` command what the sprints M0-S2 to M2-S10 gave to "each client": causes, warnings, times and values that are not known.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> - D1: `mindhead status`, `mindhead ls`, `mindhead host`, `mindhead project add`, `mindhead project set`, `mindhead host rm` and `mindhead logs` print each line that a carried row for this sprint names, with the text of the function that the row names. (no card yet)
- D2: A value that is not known is printed as not known, never as zero or as an empty list. (no card yet)
- D3: Each end-to-end test of this sprint passes on the three test targets. (no card yet) '
```

Expected: exit code 0; the number of carried rows for this sprint.

## Deliveries

M3-S15

## Tasks

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S15
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s15.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M3-S15 DEMO PASSED`.
