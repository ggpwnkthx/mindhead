# What a person must supply or decide

The executor cannot do the things on this page. Each row names the sprint that needs it: have it ready before the preparation of that sprint.
Never write a key, a token or a password into this repository or into a card.

## Decide before the build

| What | Needed by |
| --- | --- |
| Put the rows of `spec-gaps.md` into the specifications, or change them. The last section of that file has the texts that disagree and need a decision. | At the latest the sprint of the first card in each row |
| Accept that the preparation of each sprint gives you questions, and name who answers them. The build of a card waits for its answer. | M0-S2 and each later sprint |
| Choose who does the reviews and the preparations. A stronger model or a person is best for these two. | M0-S1, M0-S2 |

## Supply

| What | Details | Needed by |
| --- | --- | --- |
| Build machine | Ubuntu 24.04 x64 with the programs of the table in `README.md`, "Setup by a person" | M0-S1 |
| Machine value in a build container | `MINDHEAD_MACHINE_VALUE`: 32 random hexadecimal digits, if `/etc/machine-id` is absent or empty. Keep the same value for the life of the container. | M2-S9 |
| Public network for image builds | The hosts of `conventions.md` section 6.7. The cards that contact them set `MINDHEAD_ALLOW_PUBLIC=1`. | M1-S3 |
| Public network for the cards of the real harness | The package registry, and one container image from a public registry | M3-S6, M3-S7, M4-S6 |
| Account of the real harness, with a cost limit | For one small task. Use an account whose limit you can lose. | M3 exit demonstration, step 7; M4-S6 (record of a real conversation) |
| Account with a cost limit for trials | The assessment measurement; 10 trials of the orchestrator guide for each scenario and model | M5-S9 (SKL-63), M5-S5 (GDE-33 to GDE-45) |
| Usage address and answer form of the plan of the first complete case | No public text gives them. M5-S6-T05 uses a stand-in and writes a question. Decide also if an undocumented interface is permitted at all. | M5-S6 |
| List of suggested skill repositories | The list stays empty without it. M5-S8-T08 writes the question. | M5-S8 |
| Second engine, SSH server, browser | Docker 27.1 or newer, `sshd`, Chromium | M3-S14, M3-S13, M4-S2 |
| Boards | At least one ESP32 and one Arduino type with a USB cable, for the local host and a remote host | M6-S2 |
| A second machine in your network | For the window and a forwarded port from a different machine | M6-S1, M6-S7 |
| Reference machine and reference host | Table 3 of `docs/specs/quality/performance.md`. Records of a different machine do not count for a release. | M6-S6 |
| Account and test repository at the git host | For the level tests of the git host | M6-S8 |
| New Ubuntu 24.04 machine | For the installation and the exit demonstration | M6-S5, M6-S9 |
| Screen readers and a person who uses one daily | Orca with Firefox, NVDA, VoiceOver | M4-S11, M6-S9 |
| Signature of a release | The plan stores no signature key: the release workflow signs with the identity of the build service (M6-S9-T05). You supply the repository at that service and the right to start the workflow. If you want a key of your own, decide it before this sprint: the card then changes. | M6-S9 |
| Dates of the license examination | Read the terms of each part that an image build downloads, and write the date into `scripts/external-parts.json` | M6-S8, M6-S9 |

## Open decisions that the reports of the plan left

| Decision | What the plan does now | Card |
| --- | --- | --- |
| How does a person permit `send --force` to an agent (AGC-27)? | The function exists, no operation calls it. | M5-S2-T12 |
| Does the window need a button that opens a sign-in room? | No. `mindhead login` opens it. | M4-S3-T12 |
| Is the reference of a task's work named by the task or by the workspace? The specifications disagree. | By the workspace | M2-S7-T08 |
| Can the first prompt be given a second time after a controller that ended at the worst moment (LFC-14, LFC-20)? | The cards obey the text as it is. | M2-S7-T13 |
| Do the limits of the engine container permit real nested containers? It is not proved on an engine. | The card stops with a question if not. Do not make a limit weaker without a decision about the isolation. | M2-S10-T11 |
| When are images for `arm64` built and tested? | The definition accepts the processor type. Nothing builds or tests it. | M1-S3 |
| Does a project have a harness of its own for its orchestrator (`orchestrator.harness`)? No specification lists the setting. | Each value is refused, and no card stores one. | M3-S3-T10 |

## Checks that only a person can do

`roadmap.md`, section "Checks by a person", has each one with its requirement and what to do. M6-S9-T13b puts them into `docs/release/checklist.md`.
In short: a real power cut, a real board, a second user account and a second machine, demo mode without a network, the texts of a fault report,
the installation from a release, a real screen reader, the tone of the orchestrator guide and its trials, the real-model test, the git host test, the terms of the makers, and the performance values.

A person also does this during the build:

- each step of a demonstration that starts with `A person:`;
- the exit demonstration of each milestone, then `plan.py milestone-done <m>`;
- the review of each sprint, and the answers in `questions.md`.
