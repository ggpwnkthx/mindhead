# Open items

This file lists the items that only the project owner can decide.
Each item needs the project owner, because it needs money, an account or a right that only the project owner has.
A number in this file does not change, and nobody can use it again. The next free number is 256.

The file [decisions](decisions.md) lists the decisions that closed the other items.

## 1. Items for the project owner

| Number | Requirements | Item | Options | Recommendation |
| --- | --- | --- | --- | --- |
| 254 | PRD-33, PRD-35 and PRD-41 of Product definition | An automatic run of the real-model test needs accounts with a cost limit. The project owner must give the accounts and the money. D-276 settles the test by hand, thus no requirement waits for this item. | A: a person continues to do the test by hand. B: the project owner gives an account with a cost limit for each supported harness and git host. | B after the first complete case |
| 255 | None | The price and the license of the product are not known. | A: the project owner selects a license that permits use and changes by all persons. B: the project owner selects a license with a price. | None. The selection is a business decision. |

## 2. Subjects that no specification includes

| Subject | Specifications that refer to the subject |
| --- | --- |
| The tables of the database | Data model |
| Packages for the package managers of operating systems | Installation |
| The price and the license of the product. Item 255 has the question. | Product definition |

These subjects are outside the first complete case. A decision or a scope section excludes them:

- the search in the files of a repository
- the tests of a task in a new workspace before an acceptance.

These subjects are outside the product:

- UDP ports
- devices that are not serial devices, debug probes, and devices at a remote host
- the speed and the security of a model service
- the security of a git host and of the operating system of the person.

## 3. Limits that have no value

Design rule 11 gives each limit a number, a unit and the behavior at the limit.
The first two limits have a name but no value. The other subjects have no limit at all.
The writer of each specification can decide these values. They do not need the project owner.

| Specification | Requirement | Limit without a value | Recommendation |
| --- | --- | --- | --- |
| Engine results | ENG-2 | The time limit of each type of engine command | 60 seconds for a read, 120 seconds for a change |
| Transport | TRN-22 | The idle limit of a command | 3 minutes, the same as GIT-28 of Git flow |
| Delivery | DLV-23 | The number and the length of the messages in one message queue | 100 messages of 100000 characters |
| Review | REV-20 | The number and the length of the notes of one workspace | 500 notes of 10000 characters |
| Projects | PRJ-31 | The number and the length of the secrets of one project | 100 secrets of 64 KiB |
| Data model | DAT-19 | The size of the history of one task | 10000 events |

The memory limit and the processor limit of a workspace have the default value "No limit". This is a selected value.

## 4. Closed numbers

### Numbers that a decision closed

The column "Decision" gives the number in the file [decisions](decisions.md).

| Item | Decision | Item | Decision | Item | Decision | Item | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | D-1 | 78 | D-177 | 137 | D-148 | 196 | D-231 |
| 2 | D-87 | 79 | D-178 | 138 | D-149 | 197 | D-232 |
| 3 | D-4 | 80 | D-179 | 139 | D-150 | 198 | D-233 |
| 4 | D-82 | 81 | D-180 | 140 | D-140 | 199 | D-235 |
| 5 | D-83 | 82 | D-181 | 141 | D-141 | 200 | D-236 |
| 7 | D-2 | 83 | D-239 | 142 | D-142 | 201 | D-203 |
| 8 | D-84 | 84 | D-207 | 143 | D-151 | 202 | D-237 |
| 9 | D-16 | 85 | D-208 | 144 | D-152 | 203 | D-238 |
| 10 | D-18 | 86 | D-209 | 145 | D-153 | 204 | D-244 |
| 11 | D-58 | 87 | D-210 | 146 | D-154 | 205 | D-245 |
| 13 | D-17 | 88 | D-211 | 147 | D-155 | 206 | D-246 |
| 14 | D-59, D-60 | 89 | D-212 | 148 | D-156 | 207 | D-247 |
| 15 | D-67 | 90 | D-213 | 149 | D-157 | 208 | D-248 |
| 16 | D-68 | 91 | D-204 | 150 | D-158 | 209 | D-249 |
| 17 | D-69 | 92 | D-243 | 151 | D-159 | 210 | D-250, D-251, D-252 |
| 24 | D-13 | 93 | D-46 | 152 | D-160 | 211 | D-253, D-254 |
| 25 | D-11 | 94 | D-106 | 153 | D-161 | 212 | D-255 |
| 27 | D-143 | 95 | D-17 | 154 | D-162 | 213 | D-256, D-257 |
| 28 | D-15 | 96 | D-85 | 155 | D-163 | 214 | D-258 |
| 29 | D-14 | 97 | D-123 | 156 | D-164 | 215 | D-259 |
| 30 | D-240, D-241 | 98 | D-63 | 157 | D-165 | 216 | D-260 |
| 38 | D-217 | 99 | D-64 | 158 | D-166 | 217 | D-261 |
| 41 | D-70 | 100 | D-40 | 159 | D-167 | 218 | D-262 |
| 42 | D-71 | 101 | D-182 | 160 | D-168 | 219 | D-263 |
| 43 | D-72 | 102 | D-124 | 161 | D-169 | 220 | D-264 |
| 44 | D-73 | 103 | D-86 | 162 | D-170 | 221 | D-265 |
| 45 | D-204 | 104 | D-65 | 163 | D-171 | 222 | D-183 |
| 46 | D-88 | 105 | D-74 | 164 | D-184 | 223 | D-266 |
| 47 | D-89 | 106 | D-75 | 165 | D-185 | 224 | D-268 |
| 48 | D-90 | 107 | D-76 | 166 | D-186 | 225 | D-269 |
| 49 | D-91 | 108 | D-77 | 167 | D-187 | 226 | D-270 |
| 50 | D-92 | 109 | D-78 | 168 | D-188 | 227 | D-271 |
| 51 | D-39 | 110 | D-79 | 169 | D-189 | 228 | D-272 |
| 52 | D-93 | 111 | D-80 | 170 | D-190 | 229 | D-273 |
| 53 | D-94 | 112 | D-81 | 171 | D-192 | 230 | D-274 |
| 54 | D-125 | 113 | D-109 | 172 | D-193 | 231 | D-275 |
| 55 | D-126 | 114 | D-110 | 173 | D-194 | 232 | D-267 |
| 56 | D-127 | 115 | D-112 | 174 | D-195 | 233 | D-276 |
| 57 | D-128 | 116 | D-113 | 175 | D-196 | 234 | D-277 |
| 58 | D-129 | 117 | D-114 | 176 | D-197 | 235 | D-278 |
| 59 | D-130 | 118 | D-116 | 177 | D-198 | 236 | D-279 |
| 60 | D-131 | 119 | D-50 | 178 | D-199 | 237 | D-206 |
| 61 | D-132 | 120 | D-117 | 179 | D-200 | 238 | D-280 |
| 62 | D-133 | 121 | D-118 | 180 | D-201 | 239 | D-281 |
| 63 | D-97 | 122 | D-119 | 181 | D-202 | 240 | D-282 |
| 64 | D-99 | 123 | D-120 | 182 | D-219 | 241 | D-283 |
| 65 | D-100 | 124 | D-121 | 183 | D-220 | 242 | D-284 |
| 66 | D-101 | 125 | D-122 | 184 | D-221 | 243 | D-285 |
| 67 | D-102 | 126 | D-134 | 185 | D-222 | 244 | D-286 |
| 68 | D-83 | 127 | D-135 | 186 | D-52 | 245 | D-287 |
| 69 | D-103 | 128 | D-136 | 187 | D-223 | 246 | D-288 |
| 70 | D-104 | 129 | D-137 | 188 | D-224 | 247 | D-289 |
| 71 | D-105 | 130 | D-20 | 189 | D-225 | 248 | D-290 |
| 72 | D-172 | 131 | D-138 | 190 | D-205 | 249 | D-291 |
| 73 | D-173 | 132 | D-144 | 191 | D-226 | 250 | D-292 |
| 74 | D-174 | 133 | D-145 | 192 | D-227 | 251 | D-293 |
| 75 | D-175 | 134 | D-146 | 193 | D-228 | 252 | D-115 |
| 76 | D-40 | 135 | D-147 | 194 | D-229 | 253 | D-191 |
| 77 | D-176 | 136 | D-66, D-28 | 195 | D-230 |  |  |

### Numbers that a requirement closed

A requirement or a rule closed each of these items before the decisions had numbers. No decision has a row for them.

| Item | Subject | Requirement or rule |
| --- | --- | --- |
| 6 | Two groups of specifications | There is only one group. |
| 12 | The network properties before network reuse | EGR-41 and EGR-42 of Network access |
| 18 | The directory of the control sockets | TRN-54 and TRN-55 of Transport |
| 19 | The message to a terminal client when a link closes | TRN-57 of Transport |
| 20 | The limit of 1 MiB | TRN-46 of Transport |
| 21 | The rooms of a different controller | CMP-39 of Components |
| 22 | An error in one request | CMP-38 of Components |
| 23 | An empty server token | CMP-37 of Components |
| 26 | Old output that looks like previous text | DLV-42 of Delivery |
| 31, 32 | End-to-end tests that depend on each other | TST-39 of Tests |
| 33 | The git configuration of the developer | TST-37 of Tests |
| 34 | Incorrect statements on the status page | TST-50 of Tests |
| 35 | Test results without a date | TST-49 of Tests |
| 36 | Temporary directories that stay | TST-41 of Tests |
| 37 | The scroll behavior in a browser | TST-38 of Tests |
| 39 | A pick with the arrow keys and a screen reader | PRV-36 of Preview |
| 40 | The verification of PRV-12 | Section 6 of Preview |
