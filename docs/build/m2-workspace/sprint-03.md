# M2-S3 Network gate

Milestone: M2 workspace
Sprint: M2-S3
Depends on: M2-S2
Requirements: EGR 1-32, 45-48
Specifications: docs/specs/isolation/network-access.md
Tasks: 12
New dependencies: none

## Goal

A workspace has its own network. In the modes `public` and `allowlist`, the only way out is the gate.
The gate runs a proxy that examines the name, the port and each address, and refuses all other destinations.
The proxy accepts only `CONNECT` in this sprint. M2-S4 adds the other HTTP requests and the replacement of a gate.

## Prerequisites

```sh
bun run check
bun test tests/e2e/isolation.test.ts
podman network ls --format '{{.Name}}'
ls images/*.Containerfile
```

Expected: exit code 0; `0 fail`; a list without a name that starts with `mindhead-`; the image definitions of M1-S3, with one for the helper image.

## Deliveries

- D1: A workspace has its own network and a gate container, and no route goes around the gate (M2-S3-T01, M2-S3-T03, M2-S3-T10).
- D2: Each network mode gives its destination rules, and `open` needs the selection of a person (M2-S3-T04, M2-S3-T05, M2-S3-T09, M2-S3-T11).
- D3: The gate refuses private addresses, the metadata address and each other excluded address, also after a name resolves to one (M2-S3-T06, M2-S3-T07, M2-S3-T08).
- D4: `bun scripts/dev/demo-m2-s3.ts` shows a permitted and a refused destination in each mode (M2-S3-T12).

## Tasks

### M2-S3-T01 Make the network of a workspace

- Size: medium
- Depends on: none
- Implements: EGR-1, EGR-3, EGR-4, EGR-5
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/controller/network-access/workspace-network.ts`; create `src/controller/network-access/workspace-network.test.ts`; change `src/controller/data-model/object-labels.ts`; create `src/testing/test-destination.ts`; create `tests/e2e/network.test.ts`

**Goal.** A container on the internal network of a workspace has no direct route out, shown with a destination that is reachable without the option.

**Steps**
1. In `workspace-network.ts`, export `randomSubnet(ids: IdSource): string`. It takes 12 random bits and gives a `/28` in `10.213.0.0/16`, for example `10.213.7.16/28`. Export `addressAt(subnet: string, offset: number): string`: `addressAt("10.213.7.16/28", 3)` is `10.213.7.19`.
2. Export `networkCreateArgs(facts: EngineFacts, input: { name: string; subnet: string; internal: boolean; labels: Record<string, string> }): string[]`: `network create --driver bridge --subnet <subnet>`. With `internal`: `--internal`, on Podman also `--disable-dns`, on Docker from version 27.1 also `--opt com.docker.network.bridge.gateway_mode_ipv4=isolated`. Compare the version as numbers. A version that is not readable gives a `failure`, not a network without the option.
3. Export `createWorkspaceNetwork(engine: HostEngine, ids: IdSource, input): Promise<Outcome<{ name: string; subnet: string }, "no_free_subnet" | "refused">>`. First read all networks with `network ls` and `network inspect`, and select a random subnet that overlaps none. An unknown list gives `unknown`. After 8 random tries, take the first free one.
4. In `object-labels.ts`, export `networkLabels(...)` with the labels of the workspace and `mindhead.subnet` = the subnet with its prefix length.
5. In `test-destination.ts`, export `startTestDestination(target)`. It makes a bridge network with a random subnet in `11.213.0.0/16` and a container of the helper image with an HTTP and a TCP echo server on the ports 80, 443, 8443 and 25. The aliases are `listed.test` and `unlisted.test`. It returns `{ address, attach(containerName), log(), cleanup() }`.
6. This range passes the address checks of a public address, but the bridge is on this machine. Before a test starts, the helper must see the answer of its container. If it does not, it throws, so that no packet of a test goes to the internet.
7. Show the failure first: run the end-to-end test without `--internal`. The connection to the test destination succeeds, thus the test fails. Then add the option.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-1: a workspace network is a /28 bridge in 10.213.0.0/16` | `src/controller/network-access/workspace-network.test.ts` | 1000 subnets are in the range and aligned to 16 addresses. A subnet in use is not selected. An unknown list makes no network. |
| `EGR-4 EGR-5: each engine gets its options for an internal network` | same | Podman: `--internal --disable-dns`. Docker 27.1, 27.10 and 28.0: `isolated`. Docker 27.0: without it. An empty version: `failure`. A network that is not internal has none of the options. |
| `EGR-1 EGR-3: an internal network has no direct route out` | `tests/e2e/network.test.ts` | A container on the internal network cannot connect to the test destination or to `169.254.169.254` (`Network is unreachable`). On a network without `--internal`, the connection to the test destination succeeds. `network inspect` has the subnet and the label. |
| `EGR-4: the internal network has no name server` | same | `getent hosts listed.test` fails, and `network inspect` has `dns_enabled` false. |

**Acceptance**

```sh
bun test src/controller/network-access/workspace-network.test.ts
bun test tests/e2e/network.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `test-destination.ts` throws if its container does not answer.
- [ ] No test uses an address outside the test network, the workspace network and `169.254.169.254`.

**Common mistakes.** Do not use a documentation range such as `192.0.2.0/24` for the test destination. The gate refuses it (EGR-27).

### M2-S3-T02 Put a gate program into the helper image

- Size: medium
- Depends on: M2-S3-T01
- Implements: none
- Read: docs/specs/hosts/images.md section 4.1 table 1 and section 4.2; docs/build/conventions.md section 3
- Files: create `src/supervisor/main.ts`; create `src/supervisor/gate/gate-main.ts`; create `src/supervisor/gate/gate-main.test.ts`; change `scripts/build.ts`; change the definition of the helper image in `images/` and its list of build inputs of M1-S3

**Goal.** The helper image has a Mindhead program that starts a proxy, and that proxy refuses each request.

**Steps**
1. Create `src/supervisor/main.ts`, the entry of the program for containers. The first argument selects the command. This card adds `gate`. An unknown command writes `mindhead: unknown command` to standard error and exits with 2.
2. Create `gate-main.ts` with `runGate(env: Record<string, string | undefined>, deps: { clock: Clock }): Promise<number>`. It reads `MINDHEAD_GATE_SUBNET` and `MINDHEAD_GATE_RULES`. An absent or damaged value gives exit code 1 and an error text. There is no default rule set.
3. The proxy listens on port `GATE_PORT = 3128 // EGR-8`, only at the address of the container that is in `MINDHEAD_GATE_SUBNET`. Read the addresses with `os.networkInterfaces()` each 200 ms through the `Clock`. When the address changes, close the listener and listen at the new one. Without such an address, listen nowhere.
4. For now, answer each request with `HTTP/1.1 403 Forbidden`, `Connection: close` and an empty body. This is the safe start: M2-S3-T08 adds what is permitted.
5. Change `scripts/build.ts` so that it also makes the program file `dist/mindhead-container` from `src/supervisor/main.ts` with `bun build --compile`, for the processor type that the image needs.
6. Put this file at `/opt/mindhead/bin/mindhead` in the helper image. It is a build input, thus a changed program gives a new image name (IMG-20).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the gate refuses a start without rules` | `src/supervisor/gate/gate-main.test.ts` | An absent, an empty and a damaged `MINDHEAD_GATE_RULES`: exit code 1 and no listener. |
| `the gate listens only at its address in the subnet` | same | With `127.0.0.0/8` as the subnet and an injected list of interfaces, the listener has only that address. After a change of the list and `advance(200)`, it has the new address. |
| `the first gate refuses each request` | same | `CONNECT example.org:443` and `GET http://example.org/` get `403`. |

**Acceptance**

```sh
bun test src/supervisor/gate/gate-main.test.ts
podman run --rm --entrypoint /opt/mindhead/bin/mindhead $(podman images --filter label=mindhead.image=helper -q | head -1) nothing; echo "exit $?"
bun run check
```

Expected: `3 pass`, `0 fail`; after the build of the images: `mindhead: unknown command` and `exit 2`; exit code 0.

**Done when**
- [ ] `dist/mindhead-container` exists after `bun run build`.
- [ ] `src/supervisor/` imports only from `src/shared/`.

**Out of scope.** The commands `supervisor` and `connect` (M2-S5).

### M2-S3-T03 Start the gate between the two networks

- Size: medium
- Depends on: M2-S3-T02
- Implements: EGR-6, EGR-7, EGR-8
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/controller/network-access/gate-container.ts`; create `src/controller/network-access/gate-container.test.ts`; create `src/shared/gate-rules.ts`; change `src/controller/containers/container-spec.ts`; change `tests/e2e/network.test.ts`

**Goal.** The gate has offset 2 on the workspace network and a second connection to `mindhead-out` before it starts.

**Steps**
1. In `container-spec.ts`, extend `network` with `{ kind: "network"; name: string; address: string }` and render `--network <name> --ip <address>`. The address must be an IPv4 address. Add `env: Record<string, string>` and render `--env <k>=<v>`.
2. In `gate-container.ts`, export `const GATE_OFFSET = 2`, `const MAIN_OFFSET = 3 // EGR-6` and `const NEW_GATE_OFFSET = 4 // EGR-49`.
3. Export `ensureOutNetwork(engine, ids): Promise<Outcome<true>>`. It makes `mindhead-out` with `networkCreateArgs`, not internal, with the labels `mindhead.managed`, `mindhead.role=egress` and `mindhead.subnet`, if it is absent. If two controllers make it at the same time, read it again after the failure: found is a success.
4. Export `createGate(engine: HostEngine, input: { name: string; network: string; subnet: string; offset: number; image: string; rules: GateRules; labels }): Promise<Outcome<true, GateReason>>`. Sequence: `createContainer` with the role `egress`; `network connect mindhead-out <name>`; `startContainer`. If a step does not succeed, return its result and do not start the gate.
5. The command is `tini -- /opt/mindhead/bin/mindhead gate`. The environment has `MINDHEAD_GATE_SUBNET` and `MINDHEAD_GATE_RULES` (JSON). The limits are 128 processes and 256 MiB. There is one `tmpfs` at `/tmp` and no volume. `type GateRules = { mode: "public" } | { mode: "allowlist"; allow: string[] }` is in `src/shared/gate-rules.ts`.
6. Show the failure first: let the gate container start before `network connect`. The unit test of the sequence must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-7: the gate has its two networks before it starts` | `src/controller/network-access/gate-container.test.ts` | Recorded calls: `create`, `network connect`, `start`. If `network connect` gives `failure` or `unknown`, there is no `start`. |
| `EGR-6: the gate and the main container have their offsets` | same | For `10.213.7.16/28`: gate `10.213.7.18`, main container `10.213.7.19`, new gate `10.213.7.20`. |
| `EGR-6 EGR-7 EGR-8: a container reaches the proxy and nothing else` | `tests/e2e/network.test.ts` | From offset 3: a TCP connection to offset 2 on port 3128 succeeds and `CONNECT` gets `403`. The port 3128 at the address of the gate on `mindhead-out` refuses the connection. The engine report of the gate has the two networks. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-container.test.ts
bun test tests/e2e/network.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `createGate` has no path that starts a gate with only one network.
- [ ] The gate passes `auditReport("egress", report)` of `src/controller/containers/audit-report.ts`: the test calls it.

**Common mistakes.** `src/shared/gate-rules.ts` is a new file of this card. The supervisor cannot import from `src/controller/`.

### M2-S3-T04 Match names and ports against the allowlist

- Size: small
- Depends on: M2-S3-T03
- Implements: EGR-15, EGR-16, EGR-17, EGR-18, EGR-19, EGR-20
- Read: docs/specs/isolation/network-access.md section 4 "Name and port checks"
- Files: change `src/shared/gate-rules.ts`; create `src/shared/gate-rules.test.ts`

**Goal.** A pure function decides if one rule permits a name and a port.

**Steps**
1. Export `parseRule(text: string): Outcome<{ name: string; wildcard: boolean; port: number | undefined }, "bad_rule">`. Refuse an empty name, `*` alone, a `*` at a different place, a port outside 1 to 65535, a white space and a second colon.
2. Export `normalizeName(name: string): string`: small letters and without one final dot. `example.org..` keeps one dot and thus matches nothing.
3. Export `matchesRule(rule, name: string, port: number): boolean`. Without a wildcard, the full name must be equal. With `*.example.org`, the name must end with `.example.org` and have at least one character before it.
4. Without a port in the rule, only 80 and 443 match. With a port, only that port matches.
5. Export `permitsAllowlist(allow: string[], name, port): boolean`. If one rule does not parse, that rule permits nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-15 EGR-16 EGR-17 EGR-18 EGR-19 EGR-20: the table of the specification` | `src/shared/gate-rules.test.ts` | The three example rules and each row of the table of section 6 "Rules", with each port. |
| `EGR-17 EGR-18: one rule alone` | same | Only `example.org`: `a.example.org:80` is refused. Only `*.example.org`: `example.org:80` is refused, `badexample.org:80` is refused. |
| `EGR-20: a rule with a port permits only that port` | same | Only `api.example.org:8443`: ports 443 and 8444, and `a.api.example.org:8443`, are refused. |
| `EGR-15: a damaged rule permits nothing` | same | `*`, `*.`, `a b`, `x:0`, `x:70000` and an empty list permit no name. |

**Acceptance**

```sh
bun test src/shared/gate-rules.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The matching has no regular expression from the text of a rule.

### M2-S3-T05 Permit the public ports

- Size: small
- Depends on: M2-S3-T04
- Implements: EGR-12, EGR-13
- Read: docs/specs/isolation/network-access.md section 5 "Destination rules", the public port table
- Files: change `src/shared/gate-rules.ts`; change `src/shared/gate-rules.test.ts`

**Goal.** One function gives the decision of the name and port check for each mode.

**Steps**
1. Export `isPublicPort(port: number): boolean`: 22, 80, 443 and 1024 to 65535.
2. Export `decideDestination(rules: GateRules, name: string, port: number): { permitted: true } | { permitted: false; reason: "port" | "no_rule" }`. The mode `public` uses `isPublicPort`. The mode `allowlist` uses `permitsAllowlist`.
3. Use `switch (rules.mode)` with `default: return assertNever(rules)`. There is no mode `open`: a workspace in that mode has no gate.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-12 EGR-13: each port from 1 to 65535 for two names` | `src/shared/gate-rules.test.ts` | In the mode `public`, only the ports of the table are permitted, for `example.org` and for `a.test`. |
| `EGR-13: a port that is not a number in the range is refused` | same | 0, 65536, -1, 1.5 and `NaN` are refused in both modes. |

**Acceptance**

```sh
bun test src/shared/gate-rules.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `GateRules` has exactly two modes.

### M2-S3-T06 Check IPv4 addresses

- Size: small
- Depends on: M2-S3-T05
- Implements: EGR-27, EGR-28, EGR-32
- Read: docs/specs/isolation/network-access.md section 4 "Address checks", and the IPv4 exclusion table
- Files: create `src/supervisor/gate/addresses.ts`; create `src/supervisor/gate/addresses.test.ts`

**Goal.** A pure function decides if the proxy can connect to an IPv4 address.

**Steps**
1. Export `parseIpv4(text: string): number | undefined`. It accepts only four decimal parts from 0 to 255 without a leading zero. `010.0.0.1`, `10.1`, `0x7f.0.0.1` and `999.0.0.1` give `undefined`.
2. Export the constant `IPV4_EXCLUSION` with the 13 ranges of the table and the comment `// EGR-27`.
3. Export `isPublicIpv4(address: number): boolean`: false for each address in an excluded range. Compare unsigned numbers (`>>> 0`).
4. Export `checkAddress(text: string): { ok: true } | { ok: false; reason: "private" | "invalid" }`. A text that is not an address gives `invalid`. IPv6 gives `invalid` until M2-S3-T07.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-27: the first and the last address of each range are refused` | `src/supervisor/gate/addresses.test.ts` | For each of the 13 ranges, the two boundaries are refused, also `169.254.169.254`. |
| `EGR-28: the addresses adjacent to a range are accepted` | same | For each boundary, the next address outside all ranges is accepted, for example `9.255.255.255`, `11.0.0.0`, `172.15.255.255` and `172.32.0.0`. |
| `EGR-32: an invalid address is refused` | same | `999.0.0.1`, an empty text, `10.1`, `0x7f.0.0.1` and `010.0.0.1` give `invalid`. |

**Acceptance**

```sh
bun test src/supervisor/gate/addresses.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The code has no library for address ranges and no text comparison of an address.

**Common mistakes.** JavaScript bit operations give negative numbers. Without `>>> 0`, `224.0.0.0/3` does not match.

### M2-S3-T07 Check IPv6 addresses

- Size: medium
- Depends on: M2-S3-T06
- Implements: EGR-29, EGR-30, EGR-31, EGR-47, EGR-48
- Read: docs/specs/isolation/network-access.md section 4 "Address checks"
- Files: change `src/supervisor/gate/addresses.ts`; change `src/supervisor/gate/addresses.test.ts`

**Goal.** Each text form of an IPv6 address becomes one number, and the check uses only this number.

**Steps**
1. Export `parseIpv6(text: string): bigint | undefined`. It accepts 1 to 4 hexadecimal digits for each group, one `::`, and an IPv4 address in the last 32 bits. It refuses a second `::`, nine groups, an empty group and a zone such as `%eth0`.
2. In `checkAddress`, for an IPv6 number: if the upper 96 bits are those of `::ffff:0:0/96`, apply `isPublicIpv4` to the last 32 bits.
3. Else refuse each number that is not in `2000::/3`. Then refuse the ranges of the constant `IPV6_EXCLUSION` (`2001::/23`, `2001:db8::/32`, `2002::/16`, `3fff::/20`) with the comment `// EGR-31`.
4. Accept the other numbers. Return the reason `private` for each refused range and `invalid` for a text that does not parse.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-47: equal addresses in different forms have one number` | `src/supervisor/gate/addresses.test.ts` | `2001:db8::1`, `2001:0DB8:0:0::1` and `2001:0db8:0000:0000:0000:0000:0000:0001` give the same number and are refused. |
| `EGR-29: mapped addresses get the IPv4 decision` | same | All cases of the IPv4 tests in the forms `::ffff:10.0.0.1` and `::ffff:a00:1` give the same decision. |
| `EGR-30: ranges outside 2000::/3 are refused` | same | `::`, `::1`, `2::1`, `fc00::1`, `fe80::1`, `ff02::1`, `64:ff9b::a00:1` and `4000::1`. |
| `EGR-31 EGR-48: the boundaries of each excluded range` | same | The two boundaries of the four ranges are refused. `2001:200::1`, `2001:db80::1`, `2001:db9::1`, `2003::1` and `3fff:1000::1` are accepted. |

**Acceptance**

```sh
bun test src/supervisor/gate/addresses.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `checkAddress` compares no text after the parse.

### M2-S3-T08 Resolve one time and connect to a checked address

- Size: medium
- Depends on: M2-S3-T07
- Implements: EGR-21, EGR-22, EGR-23, EGR-24, EGR-25, EGR-26
- Read: docs/specs/isolation/network-access.md section 4 "Address checks" and "HTTP and tunnels"
- Files: create `src/supervisor/gate/proxy.ts`; create `src/supervisor/gate/proxy.test.ts`; change `src/supervisor/gate/gate-main.ts`

**Goal.** The proxy connects only to an address that it checked, and a change in DNS cannot redirect it.

**Steps**
1. Export `startProxy(deps: { rules: GateRules; resolve: (name: string) => Promise<Outcome<string[]>>; connect: (address: string, port: number) => Promise<Outcome<Socket>>; log: (line: GateLogLine) => void; clock: Clock }): ProxyServer`. The tests give their own `resolve` and `connect`.
2. Read a request head up to `HEAD_LIMIT_BYTES = 65536` and for a maximum of `HEAD_LIMIT_MS = 30_000`; above a limit, answer `400` and close. For `CONNECT <host>:<port>`, call `decideDestination(rules, name, port)` of `src/shared/gate-rules.ts` first. A refusal gives `403` without a call of `resolve`.
3. If the host is a numeric address, also in square brackets, call `checkAddress` of `addresses.ts` without a call of `resolve`. Else call `resolve` one time. The real function is `dns.promises.lookup(name, { all: true })`.
4. Take the first address of the answer for which `checkAddress` is ok, and call `connect` with this address and not with the name. Do not call `resolve` again. If no address passes, answer `403`.
5. If `resolve` or `connect` fails or gives no answer in `CONNECT_LIMIT_MS = 10_000`, answer `502`. After a connection, answer `200` and copy the bytes in both directions.
6. For each `403`, call `log` with `{ time, destination: "<host>:<port>", reason: "port" | "no_rule" | "private" | "invalid" }`. The program writes each entry as one JSON line to standard output. Remove control characters from the host first. All other methods get `501` until M2-S4.
7. Show the failure first: let `connect` get the name in the place of the address. The test of EGR-24 must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-21: a refused destination causes no name resolution` | `src/supervisor/gate/proxy.test.ts` | Each refusal of the table of "Rules": `403` and no call of `resolve`. Each match: one call. |
| `EGR-22 EGR-24: one lookup, and the connection goes to the first public address` | same | `resolve` gives `10.0.0.1`, `11.0.0.1`, `11.0.0.2`, and a private address for a second call. There is one call, and `connect` gets `11.0.0.1`. |
| `EGR-23: a numeric destination needs no lookup` | same | `127.0.0.1:80` and `[::1]:443`: `403`. `11.0.0.1:80`: `connect`. No call of `resolve`. |
| `EGR-25: a name with only private addresses is refused` | same | `10.0.0.1` and `fd00::1`: `403`. An empty answer: `403`. A failed lookup: `502` and no `connect`. |
| `EGR-26: each refusal is in the log` | same | Each `403` of this file has one entry with the destination and the reason. A host with U+001B has no control character in the log. |

**Acceptance**

```sh
bun test src/supervisor/gate/proxy.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `connect` has the type `string` for an address that came from `checkAddress`, and no name goes to it.
- [ ] A failed lookup is not `403` and not a permitted connection.

**Out of scope.** `GET` and other methods, and the rules of the tunnel (M2-S4).

### M2-S3-T09 Collect the rules of a workspace from four sources

- Size: small
- Depends on: M2-S3-T05
- Implements: EGR-14
- Read: docs/specs/isolation/network-access.md section 5 "Destination rules", the list of four sources
- Files: create `src/controller/network-access/rule-sources.ts`; create `src/controller/network-access/rule-sources.test.ts`

**Goal.** The gate of a workspace in the mode `allowlist` gets one list from the four sources.

**Steps**
1. Export `type RuleSources = { workspace: string[]; harness: string[]; logins: string[]; configuration: string[] }`.
2. Export `gateRules(mode: "public" | "allowlist", sources: RuleSources): Outcome<GateRules, "bad_rule">`. For `public`, give `{ mode: "public" }`.
3. For `allowlist`, normalize each rule with `normalizeName` of `src/shared/gate-rules.ts`, keep the port, and remove duplicates. Keep the sequence of the sources.
4. If `parseRule` refuses one rule, return `failure("bad_rule", <the rule and its source>)`. The start then stops, and the person sees the rule. Do not drop the rule silently.
5. The value `allow` of the global settings (PRJ, M1-S5) is the source `configuration`. The sources `harness` and `logins` are empty lists until M3-S6 and M3-S7: the caller gives them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-14: four sources give one list without duplicates` | `src/controller/network-access/rule-sources.test.ts` | One distinct rule and one common rule in each source, the common one also with capital letters and a final dot: five rules. |
| `EGR-14: a damaged rule stops the start` | same | `*foo` in each source in turn gives `bad_rule` with the name of the source. |

**Acceptance**

```sh
bun test src/controller/network-access/rule-sources.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `example.org` and `example.org:443` stay two rules: they do not permit the same ports.

### M2-S3-T10 Join the network to the workspace start

- Size: medium
- Depends on: M2-S3-T08, M2-S3-T09
- Implements: EGR-2, EGR-9, EGR-10, EGR-11
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/controller/network-access/proxy-variables.ts`; create `src/controller/network-access/proxy-variables.test.ts`; change `src/controller/containers/workspace-objects.ts`; change `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/network-modes.test.ts`

**Goal.** `createWorkspaceObjects` makes the network and the gate of the selected mode, and programs find the proxy.

**Steps**
1. Export `proxyVariables(gateAddress: string | undefined): Record<string, string>`. With an address, it gives `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy`, `https_proxy` = `http://<address>:3128`, and `NO_PROXY`, `no_proxy` = `localhost,127.0.0.1,::1`. Without an address, it gives `{}`.
2. Add `network: { mode: "open" } | { mode: "public" | "allowlist"; rules: GateRules }` to `WorkspaceObjectsInput`. The mode has no default: an absent mode is a compile error.
3. In `createWorkspaceObjects`, before the main container: make the network with `createWorkspaceNetwork` (internal for `public` and `allowlist`). For these two modes, call `ensureOutNetwork` and `createGate` at offset 2. Return the audit targets `{ name, role }` of the main container and the gate.
4. The main container joins the network at offset 3 with the variables. In the mode `open`, there is no gate and no variable. The network `none` of M2-S1 goes away from `main-container.ts`.
5. If the network is there and the workspace does not run, return `failure("network_exists", ...)`. M2-S4 adds the comparison and the reuse. Let `makeTestWorkspace` remove the network in `cleanup`. Its default mode is `public`.
6. Show the failure first: give the main container of the mode `public` a network that is not internal. The end-to-end test of the route must fail, because the direct connection succeeds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-9 EGR-10 EGR-11: the variables name the gate or are absent` | `src/controller/network-access/proxy-variables.test.ts` | Six exact values for an address. An empty object without an address. |
| `EGR-9 EGR-10: programs of the workspace use the gate` | `tests/e2e/network-modes.test.ts` | In the mode `public`, `env` of the main container has the six values. `curl https://...` to the test destination on port 443 arrives there through the gate. The same `curl` with `--noproxy '*'` fails. |
| `EGR-2 EGR-11: the mode open has a direct route and no gate` | same | There is no gate container and no proxy variable. A direct connection to the test destination succeeds. |
| `EGR-9: the gate refuses the metadata address and the local network` | same | In the mode `public`, `CONNECT` to `169.254.169.254:80`, to the address of the host bridge and to a second workspace on the port 8080 gets `403`. The log of the gate has the three entries. |

**Acceptance**

```sh
bun test src/controller/network-access/proxy-variables.test.ts
bun test tests/e2e/network-modes.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `runStartup` audits the main container and the gate: the stored audit has the two names.
- [ ] No code sets `open` as a default value.

**Out of scope.** The variables in the engine container (M2-S10).

### M2-S3-T11 Accept the mode open only from a person

- Size: small
- Depends on: M2-S3-T10
- Implements: EGR-45, EGR-46
- Read: docs/specs/controller/projects.md PRJ-51, PRJ-52 and table 3; docs/specs/isolation/network-access.md section 5 "Workspace network"
- Files: create `src/controller/network-access/network-mode.ts`; create `src/controller/network-access/network-mode.test.ts`

**Goal.** No project and no agent gets open network access without the selection of a person, and each client gets the same offer.

**Steps**
1. Export `selectNetworkMode(input: { workspace?: ModeChoice; project?: ModeChoice }): Outcome<NetworkMode, "open_not_selected">` with `type ModeChoice = { mode: NetworkMode; selectedBy: "person" | "agent" | "default" }`. The value of the workspace comes before that of the project. Without a value, the mode is `public`.
2. `open` with `selectedBy` other than `person` gives `failure("open_not_selected", ...)`. It does not become `public` silently.
3. Export `offerAllowlist(input: { harnessDomains: string[]; registry: string | undefined }): { mode: "allowlist"; destinations: string[] }`. The registry destinations are the names of table 3 of Projects. If `build.registry` has a value, its host name takes the place of `registry.npmjs.org`, with its port if it is not 80 or 443.
4. Take the names of table 3 from the constant of M1-S5 (the default of `allow`). Do not write a second list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-45: open needs the selection of a person` | `src/controller/network-access/network-mode.test.ts` | No choice gives `public`. `open` from `agent` and from `default` gives the failure. `open` from `person` for the project gives `open` for a new workspace. |
| `EGR-46: the offer has the harness and the registry destinations` | same | The list has each name of table 3 and the names of the harness, without duplicates. With `https://npm.shop.example:8443/x`, it has `npm.shop.example:8443` and not `registry.npmjs.org`. |

**Acceptance**

```sh
bun test src/controller/network-access/network-mode.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is one list of the registry destinations in the build tree.

**Out of scope.** The question in the command line and in the window (table Carried).

### M2-S3-T12 Add the demonstration of the sprint

- Size: small
- Depends on: M2-S3-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s3.ts`

**Goal.** One script shows what a workspace can and cannot reach in each mode.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME`, the local host and `startTestDestination(target)` of `src/testing/test-destination.ts`. Remove all objects at the end, also after a failure.
2. Step 1: start a workspace in the mode `public`. Print its subnet, the address of the gate and the audit result of the two containers.
3. Step 2: print the results of `curl` to the test destination on the ports 443 and 25, and to `169.254.169.254`.
4. Step 3: print the result of `curl --noproxy '*'` to the test destination.
5. Step 4: start a workspace in the mode `allowlist` with the rule `listed.test`. Connect the gate to the test network with `attach`. Print the results for `listed.test` and `unlisted.test`.
6. Step 5: start a workspace in the mode `open`. Print a direct connection. Then print the refusal of `open` without a person.
7. Step 6: print the lines of the gate log for the refusals. Print `STEP <n> OK: <text>` after each step and `M2-S3 DEMO PASSED` as the last line. Exit with 1 at the first step with a different result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s3.ts
podman network ls --filter label=mindhead.workspace -q | wc -l
bun run check
```

Expected: six lines `STEP <n> OK` and the last line `M2-S3 DEMO PASSED`; `0`; exit code 0.

**Done when**
- [ ] The script contacts no server outside this machine.
- [ ] No network with the label `mindhead.workspace` stays after the script.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| EGR-5 | The network of a real Docker engine has the mode `isolated`. The unit test shows the option. | M3-S14 |
| EGR-9 | The proxy variables in the engine container. | M2-S10 |
| EGR-10 | The exclusions in the engine container. | M2-S10 |
| EGR-14 | The domains of a real harness and the hosts of a real login in the list. | M3-S7 |
| EGR-46 | The command line offers the mode `allowlist` when a person makes a project. | M3-S15 |
| EGR-46 | The window offers the mode `allowlist` when a person makes a project. | M4-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S3
```

Expected: Each of the three commands exits with 0. The trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s3.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. In step 2, only the port 443 succeeds. Step 3 fails to connect. In step 4, only `listed.test` succeeds. The last line is `M2-S3 DEMO PASSED`.
