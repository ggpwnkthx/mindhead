# Decisions of x-quality

This file records the decisions for these specifications:

- Tests, Accessibility, Performance and Diagnostics
- Containers, Nested engine and Network access.

The column "Closes" gives the number of an open item, or the number of a decision in the form D-n.
The words "Recommendation" and "Design rule" in the column "Basis" refer to the open item and to the rules for all specifications.

## 1. Contradictions

The project owner decided these items. This table gives the parts that are in the seven specifications.

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 95, D-17 | The controller makes the new gate ready before it removes the old gate. If the new gate fails, the old gate and its rules stay, and the person learns this. | Decision of the project owner. Load balancers and service managers use the same sequence for a replacement. | EGR-43, EGR-49 to EGR-54, EGR-57 |
| 95, D-17 | If a workspace has no route, its state stays `running`, and the controller reports a separate network fault. The second part of D-17 is thus reversed. | Decision of the project owner | EGR-44 |
| 97 | A client offers `allowlist` with the harness and registry destinations when a person makes a project. The mode `open` needs a selection by a person. | Decision of the project owner | EGR-45, EGR-46 |
| 99 | The controller refuses a start on a host without seccomp, or on a host that gives no answer about it. ISO-39 has no condition. | Decision of the project owner. Design rule 3 for the absent answer. | ISO-39, ISO-43, ISO-44 |
| 101 | The commands are `mindhead logs`, `mindhead doctor <workspace>` and `mindhead report-fault`. The catalog of Command line gives their options. | Decision of the project owner, and the recommendation of Diagnostics for the names | DGN-13, DGN-31, DGN-34 |

## 2. Isolation

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 11 | Each audit uses a new supervisor report. If no report comes in 10 seconds, the startup audit fails. | Recommendation. Design rules 3 and 11. | ISO-36, ISO-41, ISO-42 |
| 14 | The proxy converts each IPv6 address to a number and accepts only `2000::/3`. It applies the IPv4 checks to all mapped forms. | Recommendation | EGR-29, EGR-30, EGR-31, EGR-47, EGR-48 |
| 14 | The excluded ranges are `2001::/23`, `2001:db8::/32`, `2002::/16` and `3fff::/20`. | The recommendation had only `2001::/32`. The public registry of special addresses also has the other ranges, and usual servers do not use them. | EGR-31 |
| Not numbered | During a replacement, the new gate has a temporary address at offset 4. Then it gets the address at offset 2. | Two gates cannot have one address, and the proxy variables of the agent do not change. | EGR-6, EGR-49, EGR-51 |
| Not numbered | The new gate must pass the audit. A lost answer or an interruption leaves one gate with complete rules. | Design rules 1, 3, 5 and 6 | EGR-50, EGR-55, EGR-56 |
| D-16 | Confirmed. Each container needs the exact seccomp profile of its role. | Design rule 3. Container engines also use one known profile by default. | ISO-40 |

Nested engine had no open item, and no decision changes it.

## 3. Tests

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 30 | The end-to-end suites start for each change to the main branch of Mindhead and before each release. | Instruction for this task, and the usual practice of continuous integration. The recommendation had only the release. | TST-52, TST-53, TST-55 |
| 30 | The screen reader suite starts before each release. | Instruction for this task, and the usual practice of continuous integration | TST-54 |
| Not numbered | An automatic run of the end-to-end suites fails if there is no browser. | Design rule 1. A test that did not run is not a success. | TST-58 |
| 92 | The project pins the default operating system image by its digest. Each release examines if there is a newer digest. | Instruction for this task, and design rule 14. The recommendation was the tag. The examination in each release gives the security updates. | TST-59 to TST-62 |
| D-46 | Changed in part. The controller pins the exact version and the integrity value of a harness before its first download. The value comes from the package registry. | Instruction for this task, and the practice of lock files in package managers. The project itself still pins no hash. | TST-48, TST-63, TST-64 |
| D-20 | Confirmed for the tests. The value `allow` stays, and TST-16 examines the default value `ask`. | Recommendation of item 130 of Projects | TST-16 |

## 4. Accessibility

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 204 | The target is WCAG 2.2, level AA. | Recommendation | ACC-1 |
| 205 | The text copy of the terminal is always there, and only a screen reader finds it. The usual time limits apply with it. | Recommendation | ACC-51, ACC-52 |
| 206 | No text is smaller than 12 CSS pixels. The window has a text size setting from 100 % to 200 %, in steps of 10 %. | Recommendation. Web browsers have similar steps for the zoom. | ACC-53 to ACC-55 |
| 207 | The window makes all announcements of table 1. The person can switch off two of them. | Recommendation | ACC-27, ACC-31 |
| 208 | A member of the project does the tasks before each release. A daily user of a screen reader does them one time in each year. | Recommendation | ACC-50, ACC-56, ACC-57 |
| 209 | A screen reader test that fails two times stops the release. | Recommendation | TST-56, TST-57 |

## 5. Performance

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 83 | The reference workload has 60 workspaces, 240 tasks and 2 windows, with the other rows of table 1. | Recommendation | PRF-1 |
| 210 | The reference machine has 4 processors and 8 gibibytes of memory. | Recommendation | PRF-3, PRF-34 |
| 210 | The reference host has 8 processors and 32 gibibytes of memory. | The recommendation of 8 gibibytes is too small. The containers of 20 workspaces can use 7.5 gibibytes under L-11 and L-13, without the agents. | PRF-3, PRF-34 |
| 210 | The automatic run of each change measures five limits on the build service and fails above two times a limit. | Recommendation. Machines of a build service have variable speed, thus continuous integration needs a larger limit. | PRF-35, PRF-36 |
| 211 | Table 2 has the recommended value for each limit, L-1 to L-17. | Instruction for this task. The measured facts of Performance disagreed with none of the values. | Table 2, and the requirements that it names |
| 211 | L-6 is 80 milliseconds for a remote host. | The local limit of 30 milliseconds plus the network delay of 50 milliseconds. The item had no remote value. | PRF-14 |
| 212 | A time limit applies to 95 of each 100 operations. The block limit applies to each step. | Recommendation | PRF-10, PRF-37 |
| 213 | Each host has a workspace maximum from 1 to 100, with 20 as the default value. | Recommendation. Design rule 11 for the range. | PRF-28 to PRF-30, PRF-39 |
| 213 | The controller gives a warning before a start if a host has less than 2048 MiB of free memory. | Recommendation. The value is two times the smallest memory limit that item 131 recommends. | PRF-38 |
| 214 | One controller has no limit for its total number of workspaces. | Recommendation | PRF-40 |
| 215 | The write block limit and the block limit stay different. The block limit is 50 milliseconds. | Recommendation. Store gives the value for a write. | PRF-10 |

## 6. Diagnostics

| Closes | Decision | Basis | Requirements |
| --- | --- | --- | --- |
| 216 | All log files together have a maximum of 50 MiB, and a log entry stays for 14 days. One file has a maximum of 5 MiB. | Recommendation. Design rule 11 for the size of one file. | DGN-8, DGN-9, DGN-45 |
| 217 | The supervisor keeps 1 MiB of log entries in memory. The controller reads them before a stop and waits a maximum of 5 seconds. | Recommendation. Design rules 11 and 12 for the wait. | DGN-11, DGN-46 to DGN-48 |
| 218 | A workspace examination has a time limit of 30 seconds. | Recommendation | DGN-30 |
| 219 | No log contains the text of a person, at each level. The rule also applies to the supervisor. | Recommendation | DGN-7, DGN-50 |
| 220 | A fault report has placeholders, unless the person requests the real names. | Recommendation | DGN-35 |
| 221 | The controller keeps the explanations of the 200 newest failed starts. | Recommendation | DGN-40 |
| 222 | Server interface has the list of error codes. Diagnostics has only the form of an error. | Recommendation | DGN-19 |
| 223 | A clock difference of 60 seconds or more gives a warning and not `fail`. | Recommendation | DGN-49, table 3 of Diagnostics |
| D-25 | Confirmed. The other checks of `mindhead doctor` do not change the exit code. | A workspace can operate without the other functions. | DGN-25. HST-32 and HST-33 of Hosts. |
