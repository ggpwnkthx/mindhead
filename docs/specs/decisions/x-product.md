# Decisions of the task x-product

This file records the decisions for Product definition, Threat model and Installation.
Each row gives the item that the decision closes, the decision, its base and the requirements that carry it.
A number below 254 is a number of the open items. A number with `D-` is a number of the decisions.
"R" with a number is a residual risk in table 7 of Threat model.

## 1. Contradictions

| Item | Decision | Base | Requirements |
| --- | --- | --- | --- |
| 4, 98 | A forced removal and the confirmation of a lost host are loss confirmations. Only a person gives them, through a client. | Decision of the project owner | Row P-2 in table 6 of Threat model. THR-13. |
| 97 | The default network mode is `public`. Each client offers `allowlist` at project creation, and `open` needs an explicit selection. The remaining risk is accepted. | Decision of the project owner | Row T-6 in table 5 and R-3 in table 7 of Threat model. Table 1 of Projects has the value. |
| 100 | A project has one orchestrator. The person gives it one or more goals. | Decision of the project owner | Section 4.2 of Product definition. Supervision has the requirement. |
| 101 | Each operation of Installation has a command: `mindhead backup <file>`, `mindhead recover <file>`, `mindhead downgrade` and `mindhead uninstall`. | Decision of the project owner. Recommendation of item 1 of Installation for the names. | INS-23, INS-24, INS-30, INS-43, INS-57 |
| 102 | The local storage keeps view preferences and text that is not sent. The window deletes them at "Sign out". | Decision of the project owner | Table 1 of Installation. INS-62, INS-63. |
| 104 | The controller also speaks the protocol version of the release before it. The clients show a restart only for a supervisor that the controller refuses. | Decision of the project owner | INS-17. Sections 4.4 and 4.5 of Installation. TRN-30 of Transport has the rule. |

## 2. Product definition

| Item | Decision | Base | Requirements |
| --- | --- | --- | --- |
| 224 | The product is for one person on one machine, with hosts of that person. A team is not a user, and the first complete case has no functions for a team. Two controllers on one host must still not cause damage to each other. | Decision of the project owner. Recommendation of the item for two persons on one host. | PRD-1, PRD-6. Sections 4.3 and 4.6 of Product definition. |
| 225 | The platform of the first complete case is Ubuntu 24.04 LTS on x64, for the machine of the person and for a host. Each other Linux distribution is `experimental`. | Recommendation of the item. Design rule 15. The system is a usual test target of build services, and its packages have Podman 4.9. | Table 5 of Product definition. PRD-21, PRD-22, PRD-24, PRD-25. |
| 226 | The minimum versions are Podman 4.9 and Docker 27.1. Each engine has one test target. | Recommendation of the item. Design rule 11. | Table 5 of Product definition. PRD-26. |
| 227 | The minimum version of the browser is the two newest main versions of the Chromium engine at the date of the release. The window tells the person if the browser is not `supported`. | Recommendation of the item. Design rule 10. | Table 5 of Product definition. PRD-23, PRD-39. |
| 228 | Claude Code is the harness of the first complete case. Codex is the second harness. | Decision of the project owner. Recommendation of the item. | Table 5 of Product definition. PRD-29, PRD-31. |
| 229 | The git host of the first complete case is the public service of GitHub, together with a git server without a git host interface. | Recommendation of the item | Table 5 of Product definition. PRD-19, PRD-41. |
| 230 | The window on a phone is `experimental` until the browser tests include a phone. UC-21 stays in the product. | Recommendation of the item | Table 5 and section 4.8 of Product definition. PRD-39. |
| 231 | The controller has a release check. Its default value is off. With the value on, the controller reads only the newest product version, a maximum of one time in 24 hours, and installs nothing. | Recommendation of the item. Design rule 11 for the interval. Practice of command-line tools that a person installs without a package manager. | PRD-37, PRD-38. PRD-8, PRD-10. INS-42 of Installation. |
| 232 | The clients show the text of Mindhead in English only. | Recommendation of the item. Design rule 15. | PRD-40 |
| 233 | A person of the project runs the real-model test and the level tests of GitHub by hand before each release, with real accounts. An automatic run with accounts can replace the person later. | Recommendation of the item | PRD-33, PRD-35, PRD-41 |
| D-26 | Confirmed. An engine below its minimum version stays in the list of hosts and gets no workspace. | Design rule 3. A security setting is possibly absent in an older engine. | PRD-26 |
| D-37 | Confirmed by the project owner. The first complete case is Linux on x64, rootless Podman and rootful Docker, a browser with the Chromium engine and Claude Code. | Decision of the project owner | PRD-27 to PRD-35. Table 5 of Product definition. |
| D-38 | Confirmed. Mindhead needs no account and no server of its maker and sends no data about use. The release check is the only new automatic contact, and its default value is off. | Practice of tools that a person operates on machines of the person | PRD-7 to PRD-10, PRD-37 |

## 3. Threat model

Each row for a residual risk tells if the risk is accepted or if a new requirement answers it.

| Item | Decision | Base | Requirements |
| --- | --- | --- | --- |
| 234 | R-1, a fault in the kernel: accepted, with a requirement. The nested engine is off for a new project. Each client shows the risk when a person sets it to on. | Recommendation of the item. Design rule 10. | THR-32. Table 1 of Projects has the default value. |
| 235 | R-2, the credential in the workspace: accepted, with a requirement. The clients tell the person that each agent with a copy can read its credential. | Recommendation of the item. Design rule 15. | THR-33 |
| 236 | R-4, credentials on the disk: accepted, with a requirement. The files keep the mode `0600` without encryption, and the clients tell the person. This is against the recommendation. A machine without a display frequently has no secret store, and LGN-1 and LGN-2 of Logins need files. | Practice of comparable command-line tools, which keep credentials in private files. Design rule 15. | THR-34. THR-7, THR-30. LGN-1 and LGN-2 of Logins stay. |
| 237 | R-5, ports on loopback addresses: accepted for a forward and for a preview, with a requirement. The client tells the person. For the preview, this is against the recommendation. A secret value in an address does not reach the later requests of a page, and the product is for one person on one machine. | Practice of tools for remote development, which open forwards on loopback addresses without a secret value | THR-35. PRT-11 and PRT-12 of Ports and PRV-1 of Preview stay. |
| 238 | R-6, a listen address that is not a loopback address: answered by a new requirement. The server refuses such an address unless the person confirms an encrypted route. The server has no encryption of its own. | Recommendation of the item. Design rule 3. The least access that lets UC-21 work. | THR-36. THR-8 stays. |
| 239 | R-7, a login copy after a container ends without a normal stop: accepted. This is against the recommendation. A `tmpfs` mount does not protect a copy from a user with access to the engine during a run. No test shows that each harness can read its login through a link. | Assumption AS-3 of Threat model. Design rule 14. | No new requirement. LGN-17, LGN-18 and LGN-28 of Logins and THR-30 stay. |
| 240 | R-8, access to the engine of a host: accepted, with a requirement. The client tells the person at the addition of a remote host. This is against the recommendation. A limit to rootless engines disagrees with the first complete case, which has rootful Docker. | Decision of the project owner for one person with hosts of that person | THR-37 |
| 241 | R-9, a public skill that passes the assessment: answered by a new requirement. The default public-skill setting of a new project is `ask`. | Recommendation of the item. The least access that lets the use case work. | THR-41. SKL-20 of Skills. |
| 242 | The request limit is 600 agent requests in one minute for each workspace. Above it, the controller refuses the requests and tells the person one time for that event. | Recommendation of the item. Design rules 10 and 11. | THR-19, THR-39, THR-40 |
| 243 | R-10, a shared git login: accepted, with a requirement. The client tells the person at the time of the share. A token for one repository stays the work of the person at the git host. | Recommendation of the item, without its second part. Design rule 15. | THR-38. LGN-14 and LGN-16 of Logins stay. |
| D-22 | Confirmed for THR-13. An agent cannot give a reserved permission. | Design rule 4. Table 6 of Threat model. | THR-13 |

## 4. Installation

| Item | Decision | Base | Requirements |
| --- | --- | --- | --- |
| 244 | A direct upgrade is possible from each release of the same main version and of the main version before it. For an older release, the controller stops and names a release between the two. | Recommendation of the item. Semantic versioning. Design rule 2. | INS-15, INS-51, INS-40 |
| 245 | The backup file contains credentials only on request, and then with encryption by a passphrase. The passphrase has a minimum of 12 characters and comes from the terminal. An incorrect passphrase gives no credential, and the other parts still come back. | Recommendation of the item. Design rules 3 and 11. Practice of backup tools with a passphrase. | INS-27, INS-52, INS-53, INS-54 |
| 246 | The backup command for a machine move writes a machine-move mark into the store of the old machine. Only a controller on that machine obeys the mark. A person can cancel the machine move after a confirmation. | Recommendation of the item. Design rules 6 and 7. | INS-14, INS-55, INS-56, INS-57 |
| 247 | The build service signs the checksum file with a build certificate of a short life. A public signature record keeps the signature. No person keeps a secret key. | Recommendation of the item. Practice of comparable command-line tools that publish program files from a build service. | INS-36, INS-37, INS-58, INS-59 |
| 248 | The first complete case does not need a program file that a second build makes again with the same bytes. The property can become a requirement after the first complete case. | Recommendation of the item. Design rule 15. | No new requirement. INS-5 and INS-41 are the base. |
| 249 | The uninstallation keeps the data directory with the saved work unless the person selects its deletion. | Recommendation of the item. Design rule 4. | INS-45, INS-60 |
| 250 | The uninstallation removes an image only if no container of a different owner uses it, and it lists each image that stays. | Recommendation of the item. Design rule 7. | INS-46, INS-47, INS-49, INS-61 |
| 251 | The uninstallation tells the person how to delete the local storage, and the window deletes its values at "Sign out". | Recommendation of the item | INS-62, INS-63 |
| Item 1 of Installation | The commands are `mindhead backup <file>`, `mindhead recover <file>`, `mindhead downgrade` and `mindhead uninstall`. | Recommendation of the item. Item 101. | INS-23, INS-24, INS-30, INS-43 |
| Item 3 of Installation | Item 104 closes this item. | Decision of the project owner | INS-17 |

## 5. Items that stay open

| Item | Cause |
| --- | --- |
| The accounts with a cost limit for an automatic run of the real-model test, a part of item 233 | The project owner must give the accounts and the money. PRD-41 needs only the test by hand. |
| The price and the license of the product | The project owner must give them. No specification includes them. |

## 6. Requirements in other specifications that these decisions touch

| Specification | Requirement or table | Effect |
| --- | --- | --- |
| Command line | Table 1 | The commands `backup`, `recover`, `downgrade` and `uninstall` need rows. `backup` needs an option for credentials and an option for a machine move. `uninstall` needs an option that deletes the saved work. A command must cancel a machine move. `serve` needs an option that confirms an encrypted route. A setting must set the release check to on. |
| Components, Server interface | CMP-11. Open item 4 of Server interface. | THR-36 refuses a listen address that is not a loopback address without a confirmation. The server has no encryption of its own. |
| Components, Client state, Navigation | CMP-17 | INS-63 deletes the values of the local storage at "Sign out". |
| Projects, Skills | Table 1 of Projects | THR-41 gives the default public-skill setting `ask`. THR-32 needs the default `off` for the nested engine. |
| Transport | TRN-30 | INS-17 shows a restart only for a supervisor that TRN-30 refuses. |
| Store | STO-13, STO-18 | INS-51 stops the controller before a migration from a release that is too old. |
| Logins | LGN-1, LGN-2, LGN-14, LGN-16, LGN-28 | They stay. THR-33, THR-34 and THR-38 add messages in the clients. |
| Hosts | HST-39 | THR-37 adds a second message at the addition of a remote host. |
| Ports, Preview | PRT-7, PRV-1 | THR-35 adds a message when a person opens a forward. |
| Agent command | The refusals | THR-39 gives the request limit, and a refusal tells the agent to wait. |
| Data model | The records for a machine move and a backup file | INS-55 and INS-56 put the machine identifier into the machine-move mark. INS-52 adds an encrypted part to the backup file. |
| Tests | The status page | PRD-41 adds results of tests that a person starts by hand. |
| Glossary | New terms | release location, release check, main version, encrypted route, network mode, checksum file, build service, build certificate, public signature record, passphrase, machine-move mark, view preference |
