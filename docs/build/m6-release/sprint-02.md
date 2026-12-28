# M6-S2 Devices

Milestone: M6 release
Sprint: M6-S2
Depends on: M6-S1
Requirements: CLI 31; DEV 1-48
Specifications: docs/specs/interfaces/command-line.md, docs/specs/workspaces/devices.md
Tasks: 15
New dependencies: none

## Goal

A program in a workspace uses a serial device of the machine of the person through a TCP port with the protocol of RFC 2217.
Only a person gives the permission, one workspace uses a device at a time, and a board can go away and come back during its reset.

## Prerequisites

```sh
bun run check
bun run trace TRN-43
bun run trace AGC-39
```

Expected: exit code 0; at least one test for each of the two requirements (the reverse channel of M2-S6 and the agent command `devices` of M5-S1 exist).

No card needs a real serial device. The tests use the stand-in `serial-pair` of the first card.

## Deliveries

- D1: The controller finds serial devices on Linux and identifies each one (M6-S2-T04, M6-S2-T05, M6-S2-T11).
- D2: A workspace uses a device only after a permission, and only one user at a time (M6-S2-T03, M6-S2-T06, M6-S2-T12).
- D3: The device appears in the workspace as DEV-19 to DEV-28 give, through a `device.open` channel of the link (M6-S2-T02, M6-S2-T03, M6-S2-T08, M6-S2-T09).
- D4: A device that goes away, a failure and the end of a permission obey DEV-31 to DEV-42 (M6-S2-T10, M6-S2-T12, M6-S2-T13).
- D5: The tests use a pseudo terminal pair as a stand-in device (M6-S2-T01).
- D6: `mindhead devices`, the `mindhead device` commands and the window show and change the devices (M6-S2-T07, M6-S2-T14).

## Tasks

### M6-S2-T01 Open a serial line with a stand-in device

- Size: medium
- Depends on: none
- Implements: DEV-26
- Read: docs/specs/workspaces/devices.md section 4.1; docs/build/conventions.md section 6.5 row `serial-pair`
- Files: create `src/controller/devices/serial-calls.ts`; create `src/controller/devices/serial-calls.test.ts`; create `src/controller/devices/serial-port.ts`; create `src/controller/devices/serial-port.test.ts`; create `src/testing/serial-pair.ts`; create `src/testing/serial-pair.test.ts`

**Goal.** The controller opens a serial line, sets its speed and format, and reads and writes bytes. A pseudo terminal pair takes the place of the device in tests.

**Steps**
1. In `serial-port.ts`, export `type SerialSettings = { baud: number; dataBits: 5 | 6 | 7 | 8; parity: "none" | "odd" | "even" | "mark" | "space"; stopBits: 1 | 1.5 | 2 }`, `STANDARD_SETTINGS` with 115200, 8, `none` and 1 `// DEV-26`, and `type Lines = { dtr: boolean; rts: boolean }`.
2. Export `interface SerialPort { settings(): Outcome<SerialSettings, "gone">; apply(s: SerialSettings): Outcome<SerialSettings, "gone">; setLines(l: Lines): Outcome<true, "gone" | "no_lines">; inputs(): Outcome<{ cts: boolean; dsr: boolean; ri: boolean; cd: boolean }, "gone" | "no_lines">; read(max: number): Promise<Outcome<Uint8Array, "gone">>; write(b: Uint8Array): Promise<Outcome<true, "gone">>; close(): void }`. `apply` returns the settings that the kernel has after the change.
3. Export `openSerialPort(path: string): Promise<Outcome<SerialPort, "absent" | "no_access" | "in_use" | "not_a_device" | "open_failed">>`. Open with `O_RDWR | O_NOCTTY | O_NONBLOCK`. `ENOENT` is `absent`, `EACCES` is `no_access`, `EBUSY` is `in_use`. A file on which `TCGETS2` fails is `not_a_device`.
4. Put the foreign function calls into the small file `serial-calls.ts`, which has no other logic: `ioctl` and `fcntl` of `libc.so.6` with `dlopen` of `bun:ffi`. Export `getLine(fd)`, `setLine(fd, s: SerialSettings)`, `getControl(fd)`, `setControl(fd, bits: number)`, `setExclusive(fd)` and `setBlocking(fd)`, each with an `Outcome` that has the error number. Constants for Linux x64 and arm64: `TCGETS2 0x802C542A`, `TCSETS2 0x402C542B`, `TIOCEXCL 0x540C`, `TIOCMGET 0x5415`, `TIOCMSET 0x5418`, `TIOCM_DTR 0x002`, `TIOCM_RTS 0x004`, `TIOCM_CTS 0x020`, `TIOCM_CD 0x040`, `TIOCM_RI 0x080`, `TIOCM_DSR 0x100`.
5. `struct termios2` has 44 bytes: `iflag` at 0, `oflag` at 4, `cflag` at 8, `lflag` at 12, `c_cc` from 17, `ispeed` at 36, `ospeed` at 40. Set `iflag`, `oflag` and `lflag` to 0, `VTIME` (`c_cc[5]`) to 1 and `VMIN` (`c_cc[6]`) to 0. `cflag` has `BOTHER 0o10000`, `CREAD 0o200`, `CLOCAL 0o4000`, a size (`0`, `0o20`, `0o40`, `0o60` for 5 to 8 bits), `CSTOPB 0o100` for more than 1 stop bit, `PARENB 0o400`, `PARODD 0o1000` and `CMSPAR 0o10000000000`.
6. After the settings, set `TIOCEXCL` and remove `O_NONBLOCK` with `fcntl`. A read then ends after 100 milliseconds without data and gives 0 bytes. After 0 bytes, call `TCGETS2`: an error means `gone`, a success means an empty `Uint8Array`.
7. In `serial-pair.ts`, export `makeSerialPair(): Promise<SerialPair>` with `{ path, send(b), received(): Uint8Array, remove(), comeBack(), end() }`. Start `sleep infinity` with the option `terminal` of `Bun.spawn`, read its device from `/proc/<pid>/fd/0`, and make `path` a link `ttyUSB0` in a temporary directory. `remove` ends the pair and deletes the link. `comeBack` makes a new pair with the same link.
8. In the same file, export `class RecordingSerialPort implements SerialPort` with `records: ({ at: number; apply: SerialSettings } | { at: number; lines: Lines })[]`. It wraps a `SerialPort`, records each `apply` and `setLines` in sequence with the time of a `Clock`, and gives `success` for `setLines` and `inputs`, because a pseudo terminal has no control lines.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-26: the kernel keeps each speed that the calls set` | `src/controller/devices/serial-calls.test.ts` | On a pair, `setLine` with 50, 115200, 250000 and 12000000 baud and then `getLine` give the same value. A closed file gives a failure with its error number. |
| `DEV-26: a serial line opens with the five standard values` | `src/controller/devices/serial-port.test.ts` | On a pair, `apply(STANDARD_SETTINGS)` and `settings()` give 115200, 8, `none` and 1. |
| `DEV-26: bytes go in both directions without a change` | same | All 256 byte values go from the port to the pair and back equal. |
| `DEV-26: each open failure has its reason` | same | An absent path gives `absent`. A normal file gives `not_a_device`. After `remove()`, `read` gives `failure` `gone`. |
| `DEV-26: the recorder keeps the changes of DTR and RTS in sequence` | `src/testing/serial-pair.test.ts` | Three calls of `setLines` with 100 and 50 ms of the `TestClock` between them give three records with the same values, sequence and times. |
| `DEV-26: the stand-in goes away and comes back` | same | After `remove()`, `path` does not exist. After `comeBack()`, `openSerialPort(path)` succeeds. |

**Acceptance**

```sh
bun test src/controller/devices/serial-calls.test.ts src/controller/devices/serial-port.test.ts src/testing/serial-pair.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun:ffi` is in `serial-calls.ts` only.
- [ ] A read without data is an empty array and not `gone`.

**Common mistakes.** Do not use the program `stty`: it does not set each speed of DEV-24. Without the call of `TCGETS2` after 0 bytes, a removed device looks like a quiet one, and the read loop uses a full processor.

### M6-S2-T02 Listen on the device ports in the supervisor

- Size: small
- Depends on: none
- Implements: DEV-19, DEV-22, DEV-40
- Read: docs/specs/workspaces/devices.md section 4.3; docs/specs/interfaces/link-messages.md section 4 "Ports and devices"
- Files: create `src/supervisor/devices/device-ports.ts`; create `src/supervisor/devices/device-ports.test.ts`; change the supervisor file that connects link requests to functions

**Goal.** The supervisor listens on `127.0.0.1` at each device port that the controller names, and opens a reverse channel for each connection.

**Steps**
1. Export `createDevicePorts(openChannel: (port: number) => Promise<Outcome<DeviceChannel>>): { put(ports: number[]): Promise<PutResult>; current(): ReadonlySet<number>; close(): void }` with `type PutResult = { port: number; listening: boolean; cause?: string }[]`. `DeviceChannel` has the functions `write`, `end`, `reset`, `onData`, `onEnd` and `onReset`.
2. `put` gets the full list. It closes each listener that is not in the list and resets its connections (DEV-40). It opens each new one with `node:net` on `127.0.0.1` only. A port that does not open gives `listening: false` with the cause `Port <n> is in use in the workspace.` The other ports continue (DEV-22).
3. A second `put` with the same list tries only the ports that do not listen.
4. For each accepted socket, call `openChannel(port)`. For `failure` and `unknown`, reset the socket. For `success`, join the socket and the channel in both directions with their ends and resets.
5. Connect the request `devices.put` with the parameter `{ ports: number[] }` to `put`, and make `openChannel` from the request `device.open` with a channel from `0x80000000` (`bun run trace TRN-43` shows the test of the reverse channel). Name the function `devices` in the list of functions of `hello`.
6. Give `current()` to `watchPorts` of `src/supervisor/ports/port-watch.ts` as its set of hidden ports.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-19: a device port listens on 127.0.0.1 only` | `src/supervisor/devices/device-ports.test.ts` | After `put([p])`, `127.0.0.1:p` accepts, `[::1]:p` refuses, and the bytes go to the channel of `p` and back. |
| `DEV-22: one used port does not stop the others` | same | A server of the test holds the first port. The result has `listening: false` with a cause for it, and the second port accepts. |
| `DEV-40: a port that is not in the next list closes` | same | After `put([])`, the open socket gets a reset and the port refuses a connection. |
| `DEV-19: a refused channel resets the connection` | same | With an `openChannel` that gives `failure`, the client gets `ECONNRESET`. |

**Acceptance**

```sh
bun test src/supervisor/devices/device-ports.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor makes no decision about a permission. It asks with `device.open`.
- [ ] The hidden ports of the port list are the device ports.

### M6-S2-T03 Carry a device session over the link

- Size: medium
- Depends on: M6-S2-T01, M6-S2-T02
- Implements: DEV-12, DEV-29, DEV-30, DEV-34
- Read: docs/specs/workspaces/devices.md sections 4.2, 4.7 and 4.8; docs/specs/hosts/transport.md requirement TRN-43
- Files: create `src/controller/devices/device-sessions.ts`; create `src/controller/devices/device-sessions.test.ts`; change the controller file that answers the supervisor request `device.open`

**Goal.** Bytes go from a program in the workspace to the serial line and back, for one workspace at a time and only with a permission. This is the thin slice of the sprint.

**Steps**
1. Export `createDeviceSessions(deps: SessionDeps)` with `type SessionDeps = { deviceAt(port: number): Outcome<Found<{ id: string; path: string }>>; mayUse(workspaceId: string, deviceId: string): Outcome<true, "no_permission">; open: typeof openSerialPort; clock: Clock }`. `openSerialPort` is in `src/controller/devices/serial-port.ts`.
2. Give the result `accept(request: { workspaceId: string; port: number }, channel: DeviceChannel): Promise<Outcome<true, "no_permission" | "in_use" | "not_connected" | "open_failed">>`, `user(deviceId: string): { workspaceId: string; since: number } | undefined` and `end(deviceId: string): void`.
3. `accept` calls `mayUse` first. `failure` and `unknown` both refuse the channel (DEV-12). An absent device gives `not_connected`. A device with a session gives `in_use`, and the first session continues (DEV-29).
4. Then open the port, apply `STANDARD_SETTINGS`, and start two loops: serial to channel with reads of 65536 bytes, and channel to serial in sequence. Take the place of the user before the open, so that two calls at one moment give one session.
5. Count the bytes that the channel did not confirm. At `SESSION_BUFFER_BYTES = 1048576 // DEV-34`, stop the reads of the device. Continue when the count falls below the limit. Never drop bytes in the controller.
6. An end, a reset or a closed link of the channel ends the session: close the serial port and free the device. Do this in the handler of the event, without a wait for the running read (DEV-30).
7. Connect the supervisor request `device.open` to `accept`. `bun run trace TRN-43` shows the test next to its handler. A refusal is an error response with the reason. Until T05 and T06, the product gives `deviceAt` with `found: false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-12: a connection without a permission is refused` | `src/controller/devices/device-sessions.test.ts` | `mayUse` gives `failure`, and then `unknown`. The two results are `no_permission`, and `open` was not called. |
| `DEV-29: the second session is refused and the first one continues` | same | Workspace B gets `in_use`. Workspace A still gets the bytes of the pair. |
| `DEV-30: the end of the connection frees the device` | same | After the channel ends, a session of workspace B succeeds with less than 1000 milliseconds on the `TestClock`. |
| `DEV-34: an unread session keeps a maximum of 1 MiB` | same | The device source gives 10 MiB, and the channel confirms nothing. The controller holds at most 1 MiB plus one read of 65536 bytes. After the confirmation, all 10 MiB arrive in sequence. |
| `DEV-12 DEV-19: a program reaches the stand-in device through the real supervisor modules` | same | `createDevicePorts` and `createDeviceSessions` are joined by a link in memory. Text goes from a socket at the device port to `received()` of the pair, and `send` arrives at the socket. |

**Acceptance**

```sh
bun test src/controller/devices/device-sessions.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `accept` has one place that decides about a permission.
- [ ] The device is free after each failure of the open.

**Out of scope.** The protocol of RFC 2217 (T08). The device that goes away (T10).

### M6-S2-T04 Find and identify serial devices

- Size: medium
- Depends on: none
- Implements: DEV-2, DEV-7, DEV-15
- Read: docs/specs/workspaces/devices.md sections 4.1 and 4.5 with table 1
- Files: create `src/controller/devices/find-devices.ts`; create `src/controller/devices/find-devices.test.ts`; create `src/testing/usb-tree.ts`

**Goal.** One read gives each serial device of the machine with its identity, its name and its type.

**Steps**
1. Export `type FoundDevice = { path: string; name: string; identity: string; kind: "serial_number" | "socket" | "path"; socket?: string; usb?: { maker: string; product: string }; ownUsb: boolean }`.
2. Export `findDevices(devRoot: string, sysRoot: string): Promise<Outcome<FoundDevice[], "not_readable">>`. List `<devRoot>` and keep the names that match `^tty(USB|ACM)[0-9]+$`. A `devRoot` that cannot be read gives `failure` and never an empty list.
3. Export `describeDevice(path: string, sysRoot: string): Promise<Outcome<FoundDevice, "not_readable">>` for one path. Resolve `<sysRoot>/class/tty/<name>/device` to its real path. Go up until a directory has `bInterfaceNumber`, then until one has `idVendor`. The socket is the name of that second directory, for example `1-2.3`.
4. Make the identity by table 1: `usb:<maker>:<product>:<serial number>:<interface>`, or `socket:<maker>:<product>:<socket>:<interface>` without a serial number, or `path:<path>` without USB data. Percent-encode each part, so that a colon in a serial number is not a separator.
5. The name is the contents of `product` of the USB directory, else the file name. Keep it as raw text. The readers clean it.
6. `ownUsb` is `false` only if `<maker>:<product>` is in the constant `USB_CONVERTERS`: `0403:6001`, `0403:6010`, `0403:6011`, `0403:6014`, `0403:6015`, `10c4:ea60`, `10c4:ea70`, `10c4:ea71`, `1a86:7522`, `1a86:7523`, `1a86:5523`, `1a86:55d3`, `1a86:55d4`, `067b:2303`, `067b:23a3`. Each other device, also one without USB data, has `true` (DEV-15).
7. In `usb-tree.ts`, export `makeUsbTree(devices: { name: string; target?: string; maker?: string; product?: string; serial?: string; socket?: string; interface?: string; title?: string }[]): Promise<{ devRoot: string; sysRoot: string }>`. It makes temporary directories with the links and files of step 3. `target` is the path of a `serial-pair`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-2: the search finds ttyUSB and ttyACM only` | `src/controller/devices/find-devices.test.ts` | A tree with `ttyUSB0`, `ttyACM1`, `ttyS0` and `null` gives two devices. |
| `DEV-7: a serial number stays the identity in a different socket` | same | Two boards of one type with serial numbers exchange their sockets. Each identity is the same as before. |
| `DEV-7: a device without a serial number has its socket in the identity` | same | The identity has the maker, the product, the socket and the interface. In a different socket, it is different. |
| `DEV-7: a device without USB data has only its path` | same | The kind is `path` and the identity is `path:` with the path. |
| `DEV-15: a device that is not a known converter has its own USB` | same | `10c4:ea60` gives `false`. `303a:1001`, an unknown number and a device without USB data give `true`. |
| `DEV-4: an unreadable directory is a failure` | same | An absent `devRoot` gives `failure` `not_readable`. An empty one gives `success` with `[]`. |

**Acceptance**

```sh
bun test src/controller/devices/find-devices.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The functions read only the two roots that they get.
- [ ] `usb-tree.ts` is the one place that makes a false device tree.

**Common mistakes.** An absent `serial` file is a fact. A `serial` file with a read error is not: give `not_readable` for that device.

### M6-S2-T05 Keep the list of devices with their ports

- Size: medium
- Depends on: M6-S2-T04
- Implements: DEV-1, DEV-3, DEV-4, DEV-20
- Read: docs/specs/interfaces/data-model.md table 3 row "Device"; docs/specs/interfaces/server-interface.md table 23 row `device.add` and table 16 row `Device`
- Files: create `src/controller/devices/device-list.ts`; create `src/controller/devices/device-list.test.ts`; create `src/shared/devices.ts`; change the file that connects the catalog methods to the controller; change the file that makes the state objects

**Goal.** The controller knows each connected and each earlier device, gives it a device port, and shows it in the state.

**Steps**
1. In `device-list.ts`, export `createDeviceList(deps: { find: () => Promise<Outcome<FoundDevice[], string>>; describe: (path: string) => Promise<Outcome<FoundDevice, string>>; records: DeviceRecords; clock: Clock })`. `DeviceRecords` has `all`, `put` and `remove` on the store functions for the kind Device of `src/shared/records/`.
2. Read the devices each `DEVICE_READ_INTERVAL_MS = 1000 // DEV-1`. A read that gives `failure` sets the list to not known with its cause and changes no device (DEV-4).
3. For a new identity, make a record with the lowest free device port from `FIRST_DEVICE_PORT = 2217 // DEV-20`. A port is free if no record has it. A record keeps its port when the device goes away.
4. Add `add(path: string): Promise<Outcome<Device, "absent" | "not_a_device">>` for the method `device.add` (DEV-3). Resolve links, examine the path with `openSerialPort` and close it, then store the record with the path. A stored path outside the search is examined at each read with `stat`.
5. Give the result `deviceAt(port)` and `byId(id)` for `SessionDeps` of `src/controller/devices/device-sessions.ts`, and connect it there. A list that is not known gives `unknown`.
6. In `src/shared/devices.ts`, add the zod schema `Device` with the fields of table 16 of Server interface, plus `state`, `kind` and `socket`. Put one object for each record into the state, and one object `devices` with `{ known: boolean, cause?: string }`.
7. Connect `device.add` in the catalog. `grep -rn '"port.open"' src/controller src/server` shows the file and the form.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-1: a new device is in the list after at most one interval` | `src/controller/devices/device-list.test.ts` | After a device appears in the tree, `advance(1000)` puts it into the state with `present: true`. After it goes away, it stays with `present: false`. |
| `DEV-3: a person adds a path that the search does not find` | same | `add` with the path of a `serial-pair` gives a device. `add` with a normal file gives `not_a_device`. |
| `DEV-4: an unreadable directory gives not known` | same | The state has `known: false` with a cause. The devices of the last read stay with their records. |
| `DEV-20: each device has the lowest free port and keeps it` | same | Three devices get 2217, 2218 and 2219. The second one is absent in a new controller on the same store, and a fourth one gets 2220. |

**Acceptance**

```sh
bun test src/controller/devices/device-list.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The device port belongs to the device and is the same for all workspaces.
- [ ] No read of the list opens a device, except for `add`.

### M6-S2-T06 Give device permissions

- Size: medium
- Depends on: M6-S2-T03, M6-S2-T05
- Implements: DEV-13, DEV-14, DEV-17, DEV-42
- Read: docs/specs/workspaces/devices.md section 4.6; docs/specs/interfaces/data-model.md table 3 row "Device permission"
- Files: create `src/controller/devices/device-permissions.ts`; create `src/controller/devices/device-permissions.test.ts`; change `src/controller/devices/device-sessions.ts`; change the file that connects the catalog methods to the controller; change the file with the removal transaction; create `tests/e2e/devices.test.ts`

**Goal.** A person gives a device to a workspace or a project, and the supervisor of each such workspace opens the device port.

**Steps**
1. Export `createDevicePermissions(deps: { records: PermissionRecords; projectOf(workspaceId: string): Outcome<string>; device(id: string): Outcome<Found<Device>> })`. A record has `deviceId`, one of `workspaceId` and `projectId`, `at` and `suspended: boolean`.
2. Export `mayUse(workspaceId: string, deviceId: string): Outcome<true, "no_permission">`. It is `success` if a record that is not suspended names the workspace or its project. Read the project at each call, so that a later workspace of the project has the permission (DEV-17). A failed read gives `unknown`.
3. Add `share(request: { id: string; workspaceId?: string; projectId?: string; on: boolean; confirmed?: boolean }): Outcome<Device, "confirmation_necessary" | "not_known" | "target_not_valid">` for the method `device.share`. Exactly one target must be there. With `on: true` for a device with `ownUsb` and without `confirmed: true`, give `confirmation_necessary` and store nothing (DEV-14).
4. After a change of a permission, of a device port or of the link state, send `devices.put` with the sorted ports of all permitted devices to each `running` workspace that the change is about. Send it only if `hello` named the function `devices`, else show the device condition `function not available` (LNK-11).
5. Connect `device.share` in the catalog for a client only. Add no supervisor request for it (DEV-13). Map `confirmation_necessary` to the code `confirmation-necessary` with the risk in the cause: `The program on this board can act as a keyboard or a network card of this machine.`
6. Delete the permission records of a workspace in the removal transaction. `bun run trace PRT-34` shows the test of the same change for forwards (DEV-42).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-17: a project permission includes a later workspace` | `src/controller/devices/device-permissions.test.ts` | After `share` for a project, `mayUse` succeeds for a workspace that is made later in the project and fails for a workspace of a different project. |
| `DEV-14: a board with its own USB needs a confirmation` | same | Without `confirmed`, the result is `confirmation_necessary` and no record is there. With it, the record is there. A known converter needs no confirmation. |
| `DEV-42: the removal of a workspace deletes its permissions` | same | After the removal transaction, no record has its identifier. A project permission stays. |
| `DEV-12: a permission that cannot be read refuses` | same | A store that gives `failure` gives a result of `mayUse` that is not `success`. |
| `DEV-13 DEV-12: an agent gets no permission by itself` | `tests/e2e/devices.test.ts` | The agent runs `mindhead device share <device> <own name>` and connects to `127.0.0.1:2217`. The two fail. No permission record is there. |
| `DEV-19: a permitted workspace reaches the device` | same | After `device.add` with the path of a `serial-pair` and `device.share` with `confirmed`, a program in the workspace writes to `127.0.0.1:2217`. The pair receives the text. |

**Acceptance**

```sh
bun test src/controller/devices/device-permissions.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `mayUse` is the function that `createDeviceSessions` uses.
- [ ] `share` is reachable only from a client with the server token.

### M6-S2-T07 Add the device commands

- Size: medium
- Depends on: M6-S2-T06
- Implements: CLI-31, DEV-5, DEV-6, DEV-16, DEV-44
- Read: docs/specs/interfaces/command-line.md table 5 rows `devices` and `device share`, table 10 row `device add`
- Files: create `src/cli/commands/devices.ts`; create `src/cli/commands/device.ts`; create `src/cli/commands/devices.test.ts`; change the command table of the CLI; change `tests/e2e/devices.test.ts`

**Goal.** A person lists the devices and gives or ends a permission from the command line, with the risks in view.

**Steps**
1. Register `devices` and `device` in the command table (`grep -rln '"forward"' src/cli` shows it) with the help texts of tables 5 and 10.
2. `mindhead devices` prints a table with the columns `DEVICE`, `PATH`, `STATE`, `PORT`, `PERMISSIONS`, `USER`. `PERMISSIONS` has the names of the workspaces and `project <name>`. `USER` is the workspace of the session with its start time. A second line shows a cause and each additional identity.
3. Print the name with `renderOutside` of `src/shared/outside-text.ts` (DEV-6). A list that is not known prints `The list of devices is not known.` with the cause and ends with the code 2.
4. `<device>` in a command is the identity, the path, or the start of a name if exactly one device agrees. Two hits change nothing and print the two (CLI-2).
5. `device share <device> <workspace>` and `device share <device> --project <project>` first show the facts, then ask for `yes`, then call `device.share` with `confirmed: true`. Without a terminal, send a confirmation request and end with the code 3 (CLI-53). If no fact applies, and for `--off`, ask nothing.
6. The facts are: for `kind: "socket"`, `This device has no serial number. The permission includes each device of the type <maker>:<product> in the USB socket <socket>.` (DEV-44). For `kind: "path"`, `The permission includes the device that has the path <path>.` For `ownUsb`, the risk text that the server gives. For a workspace on a remote host or a project with a remote host, `The administrator of the host <name> can use this device during a session.` (DEV-16).
7. `device add <path>` calls `device.add` and prints the device with its port.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-5: the table has the name, the path, the permissions and the user` | `src/cli/commands/devices.test.ts` | A device with one workspace, one project and a session shows the four items. |
| `DEV-6: control characters of a name are not in the output` | same | A name with U+001B and U+000D is printed without them. |
| `DEV-44: a device without a serial number shows what the permission includes` | same | The text has the type and the socket, and it comes before the question. The answer `no` sends no call. |
| `DEV-16: a remote host shows the text about its administrator` | same | A workspace on a host with SSH settings gives the text with the name of the host. A local workspace gives none. |
| `DEV-14: a board with its own USB shows the risk before the question` | same | The text of the risk is before the question. Without a terminal, `device.share` is not called, a confirmation request is there and the code is 3. |
| `CLI-31: device share gives and ends a permission of a project` | `tests/e2e/devices.test.ts` | Only a workspace of the named project reaches the device. After `--off`, `mindhead devices` shows no permission and the connection fails. |

**Acceptance**

```sh
bun test src/cli/commands/devices.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `--json` gives the fields of the schema `Device`.
- [ ] The question names the device and the target.

**Out of scope.** `device end` and `device forget` (T11, T12).

### M6-S2-T08 Speak RFC 2217 for the speed and the format

- Size: medium
- Depends on: M6-S2-T03
- Implements: DEV-23, DEV-24, DEV-25
- Read: docs/specs/workspaces/devices.md section 4.3
- Files: create `src/controller/devices/rfc2217.ts`; create `src/controller/devices/rfc2217.test.ts`; create `src/controller/devices/line-settings.test.ts`; change `src/controller/devices/device-sessions.ts`

**Goal.** A program sets the speed and the format of the line through the connection, and learns the value that is in effect.

**Steps**
1. In `rfc2217.ts`, export `class TelnetReader` with `push(bytes: Uint8Array): TelnetItem[]`. `TelnetItem` is `{ kind: "data", bytes }`, `{ kind: "option", verb: "do" | "dont" | "will" | "wont", option: number }` or `{ kind: "command", code: number, value: Uint8Array }`. It keeps an incomplete sequence for the next call. `IAC` is 255, `SB` 250, `SE` 240, `WILL` 251, `WONT` 252, `DO` 253, `DONT` 254. A doubled 255 is one data byte.
2. Export `encodeData(b: Uint8Array): Uint8Array`, which doubles 255, and `encodeAnswer(code: number, value: Uint8Array): Uint8Array`, which gives `IAC SB 44 <code + 100> <value with doubled 255> IAC SE`. Drop a command above `COMMAND_LIMIT_BYTES = 64` and continue.
3. Answer the options 0 (binary), 3 (no go-ahead) and 44 (serial control): `WILL` gets `DO`, `DO` gets `WILL`. Each other option gets `DONT` or `WONT`. Answer each option one time only, so that two ends do not repeat. Send nothing before the client sends its first option.
4. Handle these codes: 1 speed (4 bytes, highest first), 2 data bits (5 to 8), 3 parity (1 none, 2 odd, 3 even, 4 mark, 5 space), 4 stop bits (1 is 1, 2 is 2, 3 is 1.5). The value 0 asks for the present value. Change one field of the present settings and call `apply` of the `SerialPort`.
5. Accept speeds from `MIN_BAUD = 50` to `MAX_BAUD = 12000000 // DEV-24`. For a value outside the limits, do not call `apply`. The answer always has the value of `settings()` after the command, not the requested one (DEV-25).
6. Answer code 0 (signature) with `Mindhead`, codes 10, 11 (masks) and 12 (purge) with their value, and code 7 (input lines) with one byte from `inputs()`: CTS 16, DSR 32, RI 64, CD 128, and 0 for `no_lines`. Ignore each other code without an answer.
7. Put the reader and the encoder between the channel and the serial port in `device-sessions.ts`. Do the commands and the data in the sequence in which they came.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-23: cuts at each position give the same items` | `src/controller/devices/rfc2217.test.ts` | A stream with data, a doubled 255, options and two commands gives the same items in one part, byte by byte and with one cut at each position. |
| `DEV-23: the options that a client of pyserial sends are accepted` | same | `IAC WILL 44`, `IAC DO 0` and `IAC DO 3` get `IAC DO 44`, `IAC WILL 0` and `IAC WILL 3`, one time each. Option 1 gets a refusal. |
| `DEV-24: speeds from 50 to 12000000 are set` | `src/controller/devices/line-settings.test.ts` | On a pair, 50, 115200 and 12000000 are in effect. 49 and 12000001 are not, and the answer has the earlier value. |
| `DEV-25: a refused format is answered with the value in effect` | same | A pseudo terminal keeps 8 data bits. The command for 7 data bits gets the answer 8. |
| `DEV-24: each format goes to the device` | same | With `RecordingSerialPort`, each value of 5 to 8 data bits, the five parities and the three stop bits is recorded and answered. |
| `DEV-23: the byte 255 goes through in both directions` | same | 1000 bytes of 255 arrive as 1000 bytes at the pair, and the answer bytes are doubled one time. |

**Acceptance**

```sh
bun test src/controller/devices/rfc2217.test.ts src/controller/devices/line-settings.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `rfc2217.ts` has no access to a device and no clock.
- [ ] Each command with an answer gets exactly one answer.

**Out of scope.** Code 5, the control lines (T09).

**Common mistakes.** Do not answer with the requested value. A tool then believes a speed that the device does not have.

### M6-S2-T09 Set the control lines together

- Size: medium
- Depends on: M6-S2-T08
- Implements: DEV-27, DEV-28
- Read: docs/specs/workspaces/devices.md section 4.4
- Files: create `src/controller/devices/reset-sequences.ts`; create `src/controller/devices/control-lines.ts`; create `src/controller/devices/control-lines.test.ts`; change `src/controller/devices/device-sessions.ts`

**Goal.** The loader of a board starts through the network, because two changes of the control lines reach the board at one moment.

**Steps**
1. In `reset-sequences.ts`, export `type ResetStep = { line: "dtr" | "rts"; on: boolean; delayMs: number }` (the delay comes after the step) and two tables. TO BE CONFIRMED, `line level delay`: `CLASSIC_RESET` (USB-to-serial bridge) = `dtr off 0, rts on 100, dtr on 0, rts off 50, dtr off 0`; `USB_JTAG_RESET` (built-in USB serial and JTAG unit) = `rts off 0, dtr off 100, dtr on 0, rts off 100, rts on 0, dtr off 0, rts on 100, dtr off 0, rts off 0`.
2. Compare each value with the documentation of Espressif for its flash tool `esptool`: the page "Configuration File", part "Custom Reset Sequences", and for the built-in unit the class `USBJTAGSerialReset` in `esptool/reset.py` of the repository `espressif/esptool` with the function of `esp_pylib` that it calls. The source is correct and not this card. Write the source, its version and the date into a comment at each table. If you cannot read the source, write a question to `docs/build/questions.md` and stop.
3. In `control-lines.ts`, export `createControlLines(port: Pick<SerialPort, "setLines">, clock: Clock, jtagUsb: boolean): { request(change: { dtr?: boolean; rts?: boolean }): void; flush(): void; present(): Lines; close(): void }`. At the start, the two lines are off.
4. A `request` for one line starts a wait of `PAIR_WAIT_MS = 400 // DEV-27`, also if it has the present value: a flash tool sends `DTR off` first when DTR is off. If a request for the other line comes in this time, end the wait and set the two values with one call of `setLines`. If the time ends, set the one change. A second request for the same line first sets the waiting change and then starts a new wait. Call `setLines` only if a value differs from `present()`. `flush` sets a waiting change immediately: call it before each write of data to the device.
5. Handle code 5 of RFC 2217 in the session: 8 is DTR on, 9 DTR off, 11 RTS on, 12 RTS off. 7 asks for DTR and 10 for RTS. Send the answer immediately, before the wait ends, because a client sends the second change only after the answer to the first one. The values 0 to 3 (flow control) get the answer 1, and 4 to 6 (break) get the answer 6: no flow control and no break.
6. `jtagUsb` is `true` for the maker and product `303a:1001`, the USB port in an Espressif chip. If a change goes from DTR off and RTS on to DTR on and RTS off, do the steps of `USB_JTAG_RESET` in its place, with one `setLines` for each step that changes a value (DEV-28). For a bridge, the controller starts no sequence: the tool sends the steps of `CLASSIC_RESET`, and the pairs of DEV-27 keep them correct.
7. Hold data and further line changes of the session until the sequence ends. If `setLines` gives `gone` during the sequence, stop it and let the session handle the lost device. The result `no_lines` (a device without control lines) is not an error: continue.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-27: two changes in 400 ms are one change` | `src/controller/devices/control-lines.test.ts` | DTR on, `advance(100)`, RTS off with the present RTS on. The record has exactly one `setLines` with the two new values. |
| `DEV-27: one change is set after 400 ms` | same | After `advance(399)`, no call. After `advance(400)`, one call. |
| `DEV-27: data does not pass a waiting change` | same | A change and then data give the call of `setLines` before the write. |
| `DEV-28: the built-in USB unit gets the steps of its table` | same | With `jtagUsb` and the recorder of `src/testing/serial-pair.ts`, the change into the loader state gives the line states and the times that the test calculates from `USB_JTAG_RESET`. With `false`, it gives one change. |
| `DEV-27: the classic sequence of a tool reaches a bridge as pairs` | same | The test sends the steps of `CLASSIC_RESET` as requests with their delays. The records are DTR off and RTS on, then after the first delay DTR on and RTS off, then the two off. No record has the two lines on. |
| `DEV-27: the answer to a line command comes before the wait ends` | same | A session gets code 5 with 8. The answer `105 8` is on the channel with no time on the `TestClock`. |

**Acceptance**

```sh
bun test src/controller/devices/control-lines.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No line change is lost, also when a session ends during a wait.
- [ ] Each table has its source, version and date in a comment.
- [ ] No delay of a reset sequence is outside the two tables.

**Common mistakes.** If the answer waits for the second change, a client never sends it, and each change comes alone.

### M6-S2-T10 Keep a session when the device goes away

- Size: medium
- Depends on: M6-S2-T09
- Implements: DEV-31, DEV-32, DEV-33
- Read: docs/specs/workspaces/devices.md section 4.8 "The device"
- Files: create `src/controller/devices/device-return.ts`; create `src/controller/devices/device-return.test.ts`; change `src/controller/devices/device-sessions.ts`

**Goal.** A board disappears at its reset and comes back, and the program in the workspace sees only a pause.

**Steps**
1. Export `waitForReturn(deps: { lookFor(): Promise<Outcome<Found<{ path: string }>>>; open: typeof openSerialPort; clock: Clock }, last: { settings: SerialSettings; lines: Lines }): Promise<Outcome<SerialPort, "did_not_come_back">>`.
2. It calls `lookFor` each `RETURN_READ_INTERVAL_MS = 100` for a maximum of `RETURN_WAIT_MS = 20000 // DEV-31`. A result `unknown` or `found: false` continues the wait. An open that gives `absent`, `no_access` or `in_use` continues it also, because the system sets the access rights a moment after the device appears.
3. After the open, call `apply` with the last settings and `setLines` with the last lines, then return the port (DEV-32). The result `gone` of one of them closes the port and continues the wait. `no_lines` is not an error.
4. In the session, start `waitForReturn` when `read`, `write`, `apply` or `setLines` gives `gone`. Close the old port first. During the wait, keep the channel open, hold its data up to 1 MiB, and answer RFC 2217 commands with the last values. Keep the changes for the new port.
5. After 20 seconds, reset the channel, free the device and keep the permission (DEV-33). An end of the channel or of the permission during the wait stops the wait immediately.
6. `lookFor` gives a device with the same identity from a fresh read of `findDevices` or, for an added path, of `describeDevice`. Do not wait for the next read of the device list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-31 DEV-32: a device that is away for 10 seconds comes back with its settings` | `src/controller/devices/device-return.test.ts` | The speed is 460800 and DTR is on. After `remove()`, `advance(10000)` and `comeBack()`, the same channel carries data, and the recording port has 460800 and the same lines. |
| `DEV-33: a device that does not come back breaks the connection` | same | After `advance(19999)`, the channel is open. After `advance(20000)`, it got a reset, and a session of a second workspace gets `not_connected` and not `in_use`. |
| `DEV-31: a list that is not known does not end the session` | same | `lookFor` gives `unknown` for 5 seconds and then the device. The session continues. |
| `DEV-32: a change during the pause is in effect after it` | same | A speed command during the wait gets its answer, and the new port has the new speed. |

**Acceptance**

```sh
bun test src/controller/devices/device-return.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The program in the workspace gets no error during the wait.
- [ ] The three times are named constants, the wait with its requirement.

**Out of scope.** A device that comes back with a different identity (T11).

### M6-S2-T11 Handle identities that can change

- Size: medium
- Depends on: M6-S2-T06, M6-S2-T10
- Implements: DEV-8, DEV-9, DEV-10, DEV-11, DEV-43
- Read: docs/specs/workspaces/devices.md section 4.5, the paragraphs after table 1
- Files: create `src/controller/devices/identities.ts`; create `src/controller/devices/identities.test.ts`; change `src/controller/devices/device-list.ts`; change `src/controller/devices/device-permissions.ts`; change `src/controller/devices/device-sessions.ts`; change `src/cli/commands/device.ts`

**Goal.** A board that shows a second identity in its loader keeps its session and its permission, and a device with only a path loses its permission when it goes away.

**Steps**
1. In `identities.ts`, export the pure function `returnedAs(device: { identities: string[]; socket?: string }, before: FoundDevice[], now: FoundDevice[]): { kind: "same"; device: FoundDevice } | { kind: "additional"; device: FoundDevice } | { kind: "none" }`.
2. A device with one of the known identities is `same`. If there is none, the new devices are those of `now` that are not in `before`. Exactly one new device in the same USB socket is `additional`. Two or more new devices on the machine, or a new one in a different socket, give `none` (DEV-9, DEV-10).
3. Use `returnedAs` in `lookFor` of the session. `before` is the list at the moment when the device went away. For `additional`, add the identity to the device record before the port opens (DEV-43). Only this path adds an identity: outside the 20 seconds of a session, no function does.
4. Let `createDeviceList` find a record by its main identity and by each additional one. Two present devices with identities of one record: the main identity has priority.
5. If a device of the kind `path` goes away without a session, or a session ends because it did not come back, set `suspended: true` on its permission records (DEV-8). `share` with `on: true` and `confirmed: true` removes the mark. The state shows the condition `The permission waits for a confirmation.`
6. Add `forget(id: string, identity: string): Outcome<{ identities: string[] }, "not_known">` for the method `device.forget`, connect it in the catalog, and add the command `device forget <device> <identity>`. The main identity cannot be deleted.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-9: one new identity in the same socket continues the session` | `src/controller/devices/identities.test.ts` | During the wait, a device with a different product number appears in the socket `1-2`. The session continues and the record has the second identity. |
| `DEV-9: a device after the session gets no access` | same | The session ended. A different board in the same socket has no permission, and no record changed. |
| `DEV-10: two new devices are not accepted` | same | Two devices appear during the wait. The session does not continue with one of them, and after 20 seconds it ends. |
| `DEV-43: an additional identity stays after a restart` | same | A new `createDeviceList` on the same store finds the board by its loader identity, and a session starts. |
| `DEV-11: a person deletes an additional identity` | same | After `forget`, the identity is absent and a board that shows only it has no permission. `forget` of the main identity gives `not_known`. |
| `DEV-8: a path device that goes away needs a new confirmation` | same | A second pair at the same path gets `no_permission`. After `share` with `confirmed`, it opens. A return in 20 seconds of a session does not suspend. |

**Acceptance**

```sh
bun test src/controller/devices/identities.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `returnedAs` has no access to the store.
- [ ] The store has the additional identity before the first byte goes to the device.

### M6-S2-T12 End a permission and a session

- Size: medium
- Depends on: M6-S2-T11
- Implements: DEV-39, DEV-41, DEV-45, DEV-46, DEV-47, DEV-48
- Read: docs/specs/workspaces/devices.md sections 4.7 and 4.8 "The link"
- Files: change `src/controller/devices/device-sessions.ts`; change `src/controller/devices/device-permissions.ts`; create `src/controller/devices/device-end.test.ts`; change `src/cli/commands/device.ts`; change the file that connects the catalog methods to the controller; change `tests/e2e/devices.test.ts`

**Goal.** A person ends a permission or only the present session, and the effect is there in less than 1 second.

**Steps**
1. In `share` with `on: false`, delete the record first, then call `end(deviceId)` of the sessions if no other permission of the workspace is left, then send `devices.put` without the port (DEV-39). `end` resets the channel and closes the port without a wait for data.
2. If the link is down, the deleted record is sufficient: `accept` calls `mayUse` for each connection (DEV-41). Send the new `devices.put` after the next `hello`.
3. Add `endByPerson(deviceId: string): Outcome<true, "not_known">` for the method `device.end`. It ends the session, keeps the permission record (DEV-48), and stores in memory that this workspace must wait until `clock.now() + SESSION_WAIT_MS` with `SESSION_WAIT_MS = 30000 // DEV-46`.
4. `accept` refuses that workspace for that device during the wait with the new reason `wait_after_end`. Each other workspace with a permission can connect. A device without a session gives `success` and starts no wait.
5. Connect `device.end` in the catalog for a client only, with no supervisor request (DEV-47). Add the command `device end <device>`. It prints `The session of <workspace> on <device> ended. The permission stays.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-39: the end of a permission ends the session` | `src/controller/devices/device-end.test.ts` | After `share` with `on: false`, the channel got a reset with less than 1000 ms on the `TestClock`, and the device is free. A session with a project permission that stays continues. |
| `DEV-41: a permission that ended during a link loss stays ended` | same | The link is down at the change. After the new link, `accept` gives `no_permission`, and the new `devices.put` has no port of the device. |
| `DEV-45 DEV-48: a person ends a session and the permission stays` | same | The channel got a reset. The permission record is there. |
| `DEV-46: the same workspace waits 30 seconds` | same | At 29999 ms, workspace A gets `wait_after_end` and workspace B gets a session. After the end of B and 30000 ms, A gets a session without a new permission. |
| `DEV-47 DEV-13: an agent cannot end a session` | `tests/e2e/devices.test.ts` | The agent runs `mindhead device end <device>` and gets an error. The session of a second workspace continues. |
| `DEV-40: the device port closes with the permission` | same | After `mindhead device share <device> <name> --off`, no process listens on 2217 in the workspace. |

**Acceptance**

```sh
bun test src/controller/devices/device-end.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `5 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] Each end goes through one function `end`.
- [ ] The wait does not change the store.

### M6-S2-T13 Show the state and the cause of each device

- Size: medium
- Depends on: M6-S2-T12
- Implements: DEV-18, DEV-21, DEV-35, DEV-36, DEV-37, DEV-38
- Read: docs/specs/workspaces/devices.md section 4.7 table 2; docs/specs/interfaces/agent-command.md requirement AGC-39
- Files: create `src/controller/devices/device-state.ts`; create `src/controller/devices/device-state.test.ts`; create `src/controller/devices/open-problem.ts`; change the controller file that answers `agent.devices`; change `src/cli/commands/devices.ts`; change `tests/e2e/devices.test.ts`

**Goal.** The person and the agent see the state of each device in the words of table 2 and the cause of each failure.

**Steps**
1. In `open-problem.ts`, export `explainOpenFailure(path: string, reason: string, procRoot: string): Promise<string>`. For `no_access`, read the group of the file with `stat` and its name from `/etc/group`: `Your account cannot open <path>. Next step: add your account to the group "<group>" and sign in again.` (DEV-36).
2. For `in_use`, look for a process with an open file that has the same real path (`<procRoot>/<pid>/fd/*`): `The program "<comm>" (process <pid>) uses <path>.` If no process is readable, write `A different program uses <path>.` (DEV-37).
3. Before a session opens a device, do the same search, because a program can hold a serial line without exclusive access. Another holder gives `in_use`. Ignore the process of the controller. Do not search for a path below `/dev/pts/`, because the other end of a pseudo terminal always has a holder.
4. In `device-state.ts`, export the pure function `deviceStateFor(viewer: { workspaceId?: string }, device: Device, facts: DeviceFacts): { state: "free" | "in use by this workspace" | "in use by a different workspace" | "not connected" | "failed" | "not known"; user?: string; cause?: string }`. A list that is not known, and a link that is down, give `not known`.
5. Keep the last open failure of each device until the next successful open or until the device goes away. Its cause is in the state object, in `mindhead devices` and in the answer to the agent (DEV-35).
6. Answer `agent.devices` with only the devices for which `mayUse` succeeds (DEV-18): the name, the address `rfc2217://localhost:<port>`, the state, the name of the user workspace and the cause.
7. If the result of `devices.put` has `listening: false`, set the cause `The port <n> is in use by a program in the workspace.` for this workspace, tell the person one time, and show it to the agent (DEV-21). Send `devices.put` again after 30 seconds while the conflict stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-38: each state of table 2 has its word` | `src/controller/devices/device-state.test.ts` | Six sets of facts give the six states. A viewer without a workspace sees `in use by <name>`. |
| `DEV-36: a device without access names the group` | same | With `no_access` and a file of a known group, the text has the name of that group. |
| `DEV-37: a different program is named` | same | A child process holds an open temporary file. The text has its name and process number. With an unreadable `procRoot`, the text says `A different program`. |
| `DEV-35: a failed open is shown to the person and the agent` | same | After an open that fails, the state object and the answer of `agent.devices` have the same cause. After a successful open, the cause is absent. |
| `DEV-18: an agent sees only its own devices` | `tests/e2e/devices.test.ts` | Two devices are there and one is given to the workspace. `mindhead devices` in the workspace prints one. |
| `DEV-21 DEV-22: a used device port is told to the person and the agent` | same | A program in the workspace listens on 2217. Two devices are given. The second one works. `mindhead devices` on both sides names the conflict for the first one. |

**Acceptance**

```sh
bun test src/controller/devices/device-state.test.ts
bun test tests/e2e/devices.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `7 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The six words are in one place, and the window and the CLI use them.
- [ ] No cause contains control characters of a device name or a process name.

### M6-S2-T14 Show devices in the window

- Size: medium
- Depends on: M6-S2-T13
- Implements: DEV-5, DEV-6, DEV-11, DEV-14, DEV-16, DEV-44
- Read: docs/specs/workspaces/devices.md sections 4.5 and 4.6; docs/specs/window/navigation.md table 4 row "Environment"
- Files: create `src/shared/device-facts.ts`; create `src/window/devices/devices-panel.tsx`; create `src/window/devices/devices-panel.test.tsx`; create `tests/browser/devices.test.ts`; change `src/cli/commands/device.ts`; change the component of the view Environment of an agent

**Goal.** The page of an agent lists the devices, and a person gives and ends a permission there after the facts are shown.

**Steps**
1. Move the facts of `src/cli/commands/device.ts` (type and socket, path only, own USB, host administrator) into `src/shared/device-facts.ts` as `permissionFacts(device: Device, target: { name: string; remoteHosts: string[] }): string[]`. The CLI and the window use this one function.
2. Export `DevicesPanel(props: { workspace: { id: string; name: string; projectId: string }; devices: Device[]; list: { known: boolean; cause?: string }; onShare, onEnd, onForget })`. Show for each device its name, its path, its state with the cause, its permissions, its present user and its additional identities.
3. Show the names with `renderOutside`. For `known: false`, show `The list of devices is not known.` with the cause and no empty list.
4. Each device has the buttons `Give to this workspace`, `Give to the project` and, with a permission, `End permission`. A give opens a dialog with the texts of `permissionFacts` and the buttons `Give permission` and `Cancel`. Only `Give permission` calls `device.share` with `confirmed: true`.
5. Show `End session` for a device with a session (`device.end`) and `Delete` next to each additional identity (`device.forget`).
6. Put the panel into the view Environment of the agent page. `grep -rn 'Environment' src/window` shows it. Show an error of a call in the panel.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-5 DEV-6: the panel shows the four items without control characters` | `src/window/devices/devices-panel.test.tsx` | The name, the path, the permissions and the user are there. U+001B of the name is not. |
| `DEV-14 DEV-16 DEV-44: the dialog shows the facts before the permission` | same | A device with its own USB, without a serial number and a workspace on a remote host gives the three texts. `Cancel` calls nothing. |
| `DEV-11: an additional identity can be deleted` | same | `Delete` calls `onForget` with the identity. |
| `DEV-4: a list that is not known is not empty` | same | The panel shows `not known` with the cause. |
| `DEV-5: a person gives and ends a permission in the browser` | `tests/browser/devices.test.ts` | The server has a `serial-pair` as an added device. After the dialog, the panel shows the permission. After `End permission`, it does not. |

**Acceptance**

```sh
bun test src/window/devices/devices-panel.test.tsx
bun test tests/browser/devices.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of each fact is in `src/shared/device-facts.ts` only.
- [ ] The dialog works with the keyboard and gives the focus back.

### M6-S2-T15 Test a tool sequence and add the demonstration

- Size: medium
- Depends on: M6-S2-T14
- Implements: DEV-23, DEV-28
- Read: docs/specs/workspaces/devices.md sections 4.3 and 4.4; docs/build/conventions.md section 8
- Files: create `src/testing/rfc2217-client.ts`; create `tests/e2e/device-tool.test.ts`; create `scripts/dev/demo-m6-s2.ts`

**Goal.** A client that acts as a real load tool uses the device in a workspace, and one script shows the deliveries of the sprint.

**Steps**
1. In `rfc2217-client.ts`, write a program for Bun without imports from `src/`, because it runs in the workspace. It connects to `127.0.0.1:<port>`, sends the options of pyserial (`WILL 44`, `DO 0`, `WILL 0`, `DO 3`, `WILL 3`), waits for `DO 44`, sets 115200, 8, none, 1, then does the reset sequence.
2. The reset sequence is that of `CLASSIC_RESET` in `src/controller/devices/reset-sequences.ts`. The test writes the table as JSON into the text of the program, because the program has no import. It waits for the answer after each command, sends the 4 bytes `C0 00 08 C0`, reads 4 bytes and prints them. It ends with 1 and a message if an answer does not come in 3 seconds.
3. In the end-to-end test, build this file to one text with `bun build`, write it into the workspace with `run`, and start it with `bun`. The device is a `serial-pair`, and the test answers the 4 bytes.
4. Create `scripts/dev/demo-m6-s2.ts` with `dist/mindhead`, a temporary `MINDHEAD_HOME`, a `serial-pair` and two workspaces of the scripted harness. Step 1 adds the device and prints `mindhead devices`. Step 2 connects from a workspace without a permission and prints the refusal.
5. Step 3 gives the permission to the first workspace and prints the text that went through. Step 4 removes the pair for 2 seconds during a session and prints the text after its return. Step 5 ends the session, gives the permission to the second workspace and prints that it has the device.
6. The script prints `STEP <n> OK: <text>` after each step and `M6-S2 DEMO PASSED` as its last line, and removes its workspaces.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DEV-23: a client with the sequence of a load tool gets its answers` | `tests/e2e/device-tool.test.ts` | The program in the workspace ends with 0 and prints the 4 bytes of the stand-in device. `mindhead devices` shows the workspace as the user during the run. |
| `DEV-28 DEV-27: the line changes of the tool reach the controller as pairs` | same | The debug log of the controller has the line states of the session in the sequence off and on, on and off, and then both off. |

**Acceptance**

```sh
bun test tests/e2e/device-tool.test.ts
bun scripts/dev/demo-m6-s2.ts
bun run check
```

Expected: `2 pass`, `0 fail` for each test target; five lines `STEP <n> OK` and `M6-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The client program waits for each answer before the next command.
- [ ] The log entries have the line states and the sizes, and no data of the device (DGN-7).

## Carried

None.

## Not by test

| Requirement | How it is verified |
| --- | --- |
| DEV-23 | A person loads a program on a real board with a USB converter with `esptool --port rfc2217://localhost:2217` in a workspace. The tests use a client with the same sequence. |
| DEV-28 | A person loads a program through the USB port of an ESP32-S3 on a workspace of a remote host, without a button. The unit test compares only the sequence of the lines with the table `USB_JTAG_RESET`. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/devices.test.ts
bun run trace M6-S2
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s2.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows a refusal. Step 3 shows a text that the stand-in device got. Step 4 shows a text after the return of the device. The last line is `M6-S2 DEMO PASSED`.
