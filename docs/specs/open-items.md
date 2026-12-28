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

## 3. Closed numbers

A decision closed each of these items. The column "Decision" gives the number in the file [decisions](decisions.md).

| Item | Decision | Item | Decision | Item | Decision | Item | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | D-1 | 65 | D-100 | 129 | D-137 | 193 | D-228 |
| 2 | D-87 | 66 | D-101 | 130 | D-20 | 194 | D-229 |
| 3 | D-4 | 67 | D-102 | 131 | D-138 | 195 | D-230 |
| 4 | D-82 | 68 | D-83 | 132 | D-144 | 196 | D-231 |
| 5 | D-83 | 69 | D-103 | 133 | D-145 | 197 | D-232 |
| 6 | D-302 | 70 | D-104 | 134 | D-146 | 198 | D-233 |
| 7 | D-2 | 71 | D-105 | 135 | D-147 | 199 | D-235 |
| 8 | D-84 | 72 | D-172 | 136 | D-66, D-28 | 200 | D-236 |
| 9 | D-16 | 73 | D-173 | 137 | D-148 | 201 | D-203 |
| 10 | D-18 | 74 | D-174 | 138 | D-149 | 202 | D-237 |
| 11 | D-58 | 75 | D-175 | 139 | D-150 | 203 | D-238 |
| 12 | D-303 | 76 | D-40 | 140 | D-140 | 204 | D-244 |
| 13 | D-17 | 77 | D-176 | 141 | D-141 | 205 | D-245 |
| 14 | D-59, D-60 | 78 | D-177 | 142 | D-142 | 206 | D-246 |
| 15 | D-67 | 79 | D-178 | 143 | D-151 | 207 | D-247 |
| 16 | D-68 | 80 | D-179 | 144 | D-152 | 208 | D-248 |
| 17 | D-69 | 81 | D-180 | 145 | D-153 | 209 | D-249 |
| 18 | D-304 | 82 | D-181 | 146 | D-154 | 210 | D-250, D-251, D-252 |
| 19 | D-305 | 83 | D-239 | 147 | D-155 | 211 | D-253, D-254 |
| 20 | D-306 | 84 | D-207 | 148 | D-156 | 212 | D-255 |
| 21 | D-307 | 85 | D-208 | 149 | D-157 | 213 | D-256, D-257 |
| 22 | D-308 | 86 | D-209 | 150 | D-158 | 214 | D-258 |
| 23 | D-309 | 87 | D-210 | 151 | D-159 | 215 | D-259 |
| 24 | D-13 | 88 | D-211 | 152 | D-160 | 216 | D-260 |
| 25 | D-11 | 89 | D-212 | 153 | D-161 | 217 | D-261 |
| 26 | D-310 | 90 | D-213 | 154 | D-162 | 218 | D-262 |
| 27 | D-143 | 91 | D-204 | 155 | D-163 | 219 | D-263 |
| 28 | D-15 | 92 | D-243 | 156 | D-164 | 220 | D-264 |
| 29 | D-14 | 93 | D-46 | 157 | D-165 | 221 | D-265 |
| 30 | D-240, D-241 | 94 | D-106 | 158 | D-166 | 222 | D-183 |
| 31 | D-311 | 95 | D-17 | 159 | D-167 | 223 | D-266 |
| 32 | D-311 | 96 | D-85 | 160 | D-168 | 224 | D-268 |
| 33 | D-312 | 97 | D-123 | 161 | D-169 | 225 | D-269 |
| 34 | D-313 | 98 | D-63 | 162 | D-170 | 226 | D-270 |
| 35 | D-314 | 99 | D-64 | 163 | D-171 | 227 | D-271 |
| 36 | D-315 | 100 | D-40 | 164 | D-184 | 228 | D-272 |
| 37 | D-316 | 101 | D-182 | 165 | D-185 | 229 | D-273 |
| 38 | D-217 | 102 | D-124 | 166 | D-186 | 230 | D-274 |
| 39 | D-317 | 103 | D-86 | 167 | D-187 | 231 | D-275 |
| 40 | D-318 | 104 | D-65 | 168 | D-188 | 232 | D-267 |
| 41 | D-70 | 105 | D-74 | 169 | D-189 | 233 | D-276 |
| 42 | D-71 | 106 | D-75 | 170 | D-190 | 234 | D-277 |
| 43 | D-72 | 107 | D-76 | 171 | D-192 | 235 | D-278 |
| 44 | D-73 | 108 | D-77 | 172 | D-193 | 236 | D-279 |
| 45 | D-204 | 109 | D-78 | 173 | D-194 | 237 | D-206 |
| 46 | D-88 | 110 | D-79 | 174 | D-195 | 238 | D-280 |
| 47 | D-89 | 111 | D-80 | 175 | D-196 | 239 | D-281 |
| 48 | D-90 | 112 | D-81 | 176 | D-197 | 240 | D-282 |
| 49 | D-91 | 113 | D-109 | 177 | D-198 | 241 | D-283 |
| 50 | D-92 | 114 | D-110 | 178 | D-199 | 242 | D-284 |
| 51 | D-39 | 115 | D-112 | 179 | D-200 | 243 | D-285 |
| 52 | D-93 | 116 | D-113 | 180 | D-201 | 244 | D-286 |
| 53 | D-94 | 117 | D-114 | 181 | D-202 | 245 | D-287 |
| 54 | D-125 | 118 | D-116 | 182 | D-219 | 246 | D-288 |
| 55 | D-126 | 119 | D-50 | 183 | D-220 | 247 | D-289 |
| 56 | D-127 | 120 | D-117 | 184 | D-221 | 248 | D-290 |
| 57 | D-128 | 121 | D-118 | 185 | D-222 | 249 | D-291 |
| 58 | D-129 | 122 | D-119 | 186 | D-52 | 250 | D-292 |
| 59 | D-130 | 123 | D-120 | 187 | D-223 | 251 | D-293 |
| 60 | D-131 | 124 | D-121 | 188 | D-224 | 252 | D-115 |
| 61 | D-132 | 125 | D-122 | 189 | D-225 | 253 | D-191 |
| 62 | D-133 | 126 | D-134 | 190 | D-205 |  |  |
| 63 | D-97 | 127 | D-135 | 191 | D-226 |  |  |
| 64 | D-99 | 128 | D-136 | 192 | D-227 |  |  |
