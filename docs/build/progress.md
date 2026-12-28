# Progress

This file is the memory of the build. A new session reads it first.
Do not edit the sections Milestones, Sprints and Task log by hand.
The plan tool writes them: `python3 docs/build/tools/plan.py start|done|block|unblock|prepare-done|sprint-done|milestone-done`.
The section Handover is the only part that a session writes by hand.
`python3 docs/build/tools/plan.py next` reads this file and prints the next action.

## Handover

Replace the lines below when a session stops in the middle of a task or of a preparation. Maximum 10 lines.
Write what is done, what is left, and the command that fails now. The session that completes the work sets it back to `- (empty)`.

- (empty)

## Milestones

- [ ] M0 foundation
- [ ] M1 hosts
- [ ] M2 workspace
- [ ] M3 agent
- [ ] M4 window
- [ ] M5 orchestration
- [ ] M6 release

## Sprints

- [ ] M0-S1 Repository, toolchain and checks
- [ ] M0-S2 Store
- [ ] M0-S3 Data model
- [ ] M0-S4 Logs, error messages and controller start
- [ ] M1-S1 Engine commands and results
- [ ] M1-S2 Local host
- [ ] M1-S3 Image build
- [ ] M1-S4 Image upkeep and host removal
- [ ] M1-S5 Projects, settings and mirror
- [ ] M2-S1 Workspace containers
- [ ] M2-S2 Audit
- [ ] M2-S3 Network gate
- [ ] M2-S4 Gate HTTP rules and gate replacement
- [ ] M2-S5 Supervisor and link
- [ ] M2-S6 Link reliability and forwards
- [ ] M2-S7 Workspace start
- [ ] M2-S8 Stop, restart and reconciliation
- [ ] M2-S9 Ownership and takeover
- [ ] M2-S10 Nested engine
- [ ] M2-S11 Carried parts of the workspace
- [ ] M3-S1 Server core
- [ ] M3-S2 Command line basics
- [ ] M3-S3 Scripted harness and agent start
- [ ] M3-S4 Agent status
- [ ] M3-S5 Delivery and message queue
- [ ] M3-S6 Harness of the first complete case
- [ ] M3-S7 Logins
- [ ] M3-S8 Renewal and secrets
- [ ] M3-S9 Git flow and publication
- [ ] M3-S10 Pull requests, large files and checkpoints
- [ ] M3-S11 Snapshot
- [ ] M3-S12 Removal
- [ ] M3-S13 Remote host over SSH
- [ ] M3-S14 Second engine: rootful Docker
- [ ] M3-S15 Command line output for hosts, projects and workspaces
- [ ] M3-S16 Carried parts of agents, git and removal
- [ ] M4-S1 Server state and catalog
- [ ] M4-S2 Window shell and client state
- [ ] M4-S3 Pages and addresses
- [ ] M4-S4 Needs list and notifications
- [ ] M4-S5 Terminal
- [ ] M4-S6 Chat
- [ ] M4-S7 Review: files, changes and notes
- [ ] M4-S8 Review: checkpoints, test runs and comparison
- [ ] M4-S9 Preview
- [ ] M4-S10 Search and timeline
- [ ] M4-S11 Accessibility
- [ ] M4-S12 Pages for hosts, projects and removal, and the Environment view
- [ ] M4-S13 Carried parts of the window
- [ ] M5-S1 Agent command
- [ ] M5-S2 Goals, tasks and attempts
- [ ] M5-S3 News and interruptions
- [ ] M5-S4 Acceptance and task decisions
- [ ] M5-S5 Orchestrator guide
- [ ] M5-S6 Usage
- [ ] M5-S7 Models and moves of agents
- [ ] M5-S8 Skill library
- [ ] M5-S9 Skill assessment
- [ ] M5-S10 Templates and saved commands
- [ ] M5-S11 Schedules
- [ ] M5-S12 Window parts of orchestration and carried parts
- [ ] M6-S1 Ports
- [ ] M6-S2 Devices
- [ ] M6-S3 Demo mode
- [ ] M6-S4 Diagnostics
- [ ] M6-S5 Installation, upgrade and backup
- [ ] M6-S6 Performance
- [ ] M6-S7 Threat model verification
- [ ] M6-S8 Support levels and status page
- [ ] M6-S8b Carried parts of the release milestone
- [ ] M6-S9 Release

## Task log

One line for each event, oldest first: `<date> <task> started|done|blocked <Q-n>|open`, and `<date> <sprint> prepared`.

