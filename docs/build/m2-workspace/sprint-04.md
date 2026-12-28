# M2-S4 Gate HTTP rules and gate replacement

Milestone: M2 workspace
Sprint: M2-S4
Depends on: M2-S3
Requirements: EGR 33-44, 49-57; TST 14
Specifications: docs/specs/isolation/network-access.md, docs/specs/quality/testing.md
Tasks: 12
New dependencies: none

## Goal

The proxy of the gate handles each HTTP request form. A workspace that starts again uses its network again only after a comparison.
A change of the allowlist gives the workspace a new gate, and no step of the replacement opens the network or loses the old rules.
A workspace without a route stays `running` and has a network fault.

## Prerequisites

```sh
bun run check
bun test tests/e2e/network-modes.test.ts
bun scripts/dev/demo-m2-s3.ts
```

Expected: exit code 0; `0 fail`; the last line `M2-S3 DEMO PASSED`.

## Deliveries

- D1: The gate applies the HTTP rules of EGR-33 to EGR-40 (M2-S4-T01, M2-S4-T02, M2-S4-T03).
- D2: A restart reuses the network only if each property agrees (M2-S4-T04).
- D3: A gate replacement keeps complete rules at each moment, also after a failure, a lost answer and an interruption (M2-S4-T05 to M2-S4-T09).
- D4: A workspace without a route keeps its state and gets a network fault (M2-S4-T10).
- D5: An end-to-end test shows that a workspace connects only to addresses that its network mode permits (M2-S4-T11).

## Tasks

### M2-S4-T01 Refuse request forms that name no destination

- Size: small
- Depends on: none
- Implements: EGR-33, EGR-34, EGR-35
- Read: docs/specs/isolation/network-access.md section 4 "HTTP and tunnels"
- Files: create `src/supervisor/gate/request-head.ts`; create `src/supervisor/gate/request-head.test.ts`; change `src/supervisor/gate/proxy.ts`

**Goal.** The proxy answers `400` for each request that does not name a full HTTP destination.

**Steps**
1. Create `request-head.ts` with `parseRequestHead(head: string): Outcome<{ method: string; destination: { host: string; port: number }; path: string; headers: [string, string][]; tunnel: boolean }, "bad_request">`. The function is pure.
2. For `CONNECT`, the target must be `<host>:<port>` or `[<IPv6>]:<port>`. An absent port gives the failure (EGR-35). The port must be a decimal number from 1 to 65535.
3. For each other method, the target must start with `http://` (without letter case). A relative target (EGR-33), `*`, `https://` and each other protocol (EGR-34) give the failure. The port is 80 without a value.
4. Refuse a target with a user name (`user@host`), a header line without a colon, a control character in a header, and a line that ends without `\r\n`.
5. In `proxy.ts`, call this function for each request head and answer `HTTP/1.1 400 Bad Request` with `Connection: close` for the failure, before `decideDestination` and before each lookup.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-33 EGR-34 EGR-35: the three targets of the specification get 400` | `src/supervisor/gate/request-head.test.ts` | `GET /page`, `GET https://example.org/page` and `CONNECT example.org`, through a real socket to the proxy: `400`, and no call of `resolve` or `connect`. |
| `EGR-34: other forms are refused` | same | `GET ftp://a/`, `OPTIONS *`, `GET http://u:p@a/`, `CONNECT a:0`, `CONNECT a:70000` and `CONNECT a:x` give `bad_request`. |
| `EGR-33: a full address gives its destination` | same | `GET http://Example.org/page?x=1` gives the host, the port 80 and the path `/page?x=1`. `http://[2001:200::1]:8080/` gives the address and 8080. |

**Acceptance**

```sh
bun test src/supervisor/gate/request-head.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `proxy.ts` has no second parser of a target.

**Common mistakes.** The class `URL` changes a host and accepts forms such as `http:/a`. Use it only after the check of the start text, and compare its host with the text of the request.

### M2-S4-T02 Forward plain HTTP requests

- Size: medium
- Depends on: M2-S4-T01
- Implements: EGR-38, EGR-39, EGR-40
- Read: docs/specs/isolation/network-access.md section 4 "HTTP and tunnels"
- Files: create `src/supervisor/gate/forward-request.ts`; create `src/supervisor/gate/forward-request.test.ts`; change `src/supervisor/gate/proxy.ts`; change `tests/e2e/network-modes.test.ts`

**Goal.** A permitted HTTP request goes to the checked address with safe headers.

**Steps**
1. Create `forward-request.ts` with `forwardHead(request): string`. It writes `<method> <path> HTTP/1.1`, `Host` from the target (with the port if it is not 80), the other headers, and `Connection: close`.
2. Remove each `Host`, `Proxy-Authorization`, `Proxy-Connection`, `Connection`, `Keep-Alive`, `TE` and `Upgrade` header of the client, without letter case. Also remove each header that the `Connection` header of the client names.
3. In `proxy.ts`, for a method other than `CONNECT`, use the same decision, lookup and address check as for `CONNECT`. Then send the new head and copy the body and the response in both directions.
4. Forward only one request for each client connection. Close the client connection when the destination closes. Bytes of a second request on the same connection must not go to the first destination: copy the body by `Content-Length` or by chunks, and ignore the rest.
5. A request with `Content-Length` and `Transfer-Encoding` together, or with two different lengths, gets `400`.
6. Remove the answer `501` of M2-S3.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-38 EGR-39 EGR-40: the destination gets the safe headers` | `src/supervisor/gate/forward-request.test.ts` | A real server records `GET http://example.org/page` with `Host: evil.test`, `Proxy-Authorization` and `Connection: keep-alive`: it gets `Host: example.org`, `Connection: close` and no `Proxy-Authorization`. |
| `EGR-38: a second request on one connection does not reach the first destination` | same | Two requests to two hosts in one write: the server gets only the first. |
| `EGR-38: a request with two body lengths is refused` | same | `400`, and no connection to the destination. |
| `EGR-38 EGR-40: an HTTP request goes through the gate` | `tests/e2e/network-modes.test.ts` | `curl http://<test destination>/` in the mode `public` gives the page. The log of the destination has the `Host` value and `Connection: close`. |

**Acceptance**

```sh
bun test src/supervisor/gate/forward-request.test.ts
bun test tests/e2e/network-modes.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The path of a plain request uses the same address check as a tunnel: one function, two callers.

### M2-S4-T03 Open a tunnel only after the connection

- Size: small
- Depends on: M2-S4-T02
- Implements: EGR-36, EGR-37
- Read: docs/specs/isolation/network-access.md section 4 "HTTP and tunnels"
- Files: create `src/supervisor/gate/tunnel.ts`; create `src/supervisor/gate/tunnel.test.ts`; change `src/supervisor/gate/proxy.ts`

**Goal.** A tunnel tells the truth about its connection and carries each byte unchanged.

**Steps**
1. Create `tunnel.ts` with `openTunnel(client: Socket, destination: Socket, first: Uint8Array): void`. `first` has the bytes that the client sent after its request head. Move the code that copies from `proxy.ts` to this file.
2. Send `HTTP/1.1 200 Connection Established` and an empty line only after `connect` gave `success`. Before that, send nothing.
3. Copy the bytes in each direction without a change. Stop the read of one socket when the other socket has more than 1 MiB that waits (`TUNNEL_BUFFER_BYTES = 1048576`), and continue after it drains.
4. When one side ends its direction, end the write side of the other socket and keep the other direction open. When one side breaks, destroy the other.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-36: 200 comes only after the destination accepted` | `src/supervisor/gate/tunnel.test.ts` | `connect` waits: the client has no byte. After success: `200`. After a failure: `502` and no `200`. |
| `EGR-37: encrypted data passes unchanged` | same | A TLS client and a TLS server with a certificate of the test talk through the proxy. 5 MiB in each direction arrive with the same hash. The proxy has no key. |
| `EGR-37: one closed direction keeps the other open` | same | The client ends its side. The server then sends 1000 bytes. The client gets them all. |

**Acceptance**

```sh
bun test src/supervisor/gate/tunnel.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code of the gate reads the contents of a tunnel.

### M2-S4-T04 Compare a network before its reuse

- Size: medium
- Depends on: none
- Implements: EGR-41, EGR-42
- Read: docs/specs/isolation/network-access.md section 5 "Network reuse and gate replacement", the property table
- Files: create `src/controller/network-access/network-reuse.ts`; create `src/controller/network-access/network-reuse.test.ts`; change `src/controller/containers/workspace-objects.ts`; create `tests/e2e/network-reuse.test.ts`

**Goal.** A network with the correct name and a wrong property is not used again.

**Steps**
1. Export `checkNetwork(facts: EngineFacts, report: unknown, expected: { labels: Record<string, string>; internal: boolean }): Outcome<{ subnet: string }, "property_differs">`. The message has the property, the expected and the found value.
2. Podman names: `driver`, `subnets[].subnet`, `internal`, `dns_enabled`, `labels`. Docker names: `Driver`, `IPAM.Config[].Subnet`, `Internal`, `Options`, `Labels`. Read them with one `zod` schema for each engine.
3. Check: the driver is `bridge`; there is exactly one subnet, it is a `/28` in `10.213.0.0/16` and equals the label `mindhead.subnet`; the workspace and project labels agree; the internal mode agrees; on Podman `dns_enabled` is `false` for an internal network; on Docker from 27.1 the option `com.docker.network.bridge.gateway_mode_ipv4` is `isolated`.
4. An absent property is a difference (EGR-42). A read that gives `unknown` stays `unknown` and does not lead to a reuse.
5. In `createWorkspaceObjects`, call it if the network is there, in the place of the failure `network_exists`. For `property_differs`, stop with this failure and name the network. Do not delete or repair the network.
6. Also call it for `mindhead-out` in `ensureOutNetwork` of `gate-container.ts`, with `internal: false` and without a workspace label.
7. Show the failure first: let the end-to-end test make a network with the correct name and labels but without `--internal`, before step 5 is done with the comparison. The workspace starts with a direct route, thus the test fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-41: a network with all properties is used again` | `src/controller/network-access/network-reuse.test.ts` | Good reports for Podman and Docker, for a workspace network, for a network of the mode `open` and for `mindhead-out`: `success`, after a read. |
| `EGR-42: each different or absent property refuses the reuse` | same | For each row of the property table, one trial with a different value and one without the value, with an unchanged subnet label: `property_differs` with the name of the property. An unknown read: `unknown`. |
| `EGR-41 EGR-42: a prepared network with a direct route is refused` | `tests/e2e/network-reuse.test.ts` | The network has the correct name and labels but is not internal: no container starts. After `removeWorkspaceContainers`, a correct network is used again and keeps its identifier. |

**Acceptance**

```sh
bun test src/controller/network-access/network-reuse.test.ts
bun test tests/e2e/network-reuse.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The function changes nothing on the engine.

### M2-S4-T05 Examine the proxy from inside the gate

- Size: medium
- Depends on: M2-S4-T03
- Implements: EGR-52
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: create `src/supervisor/gate/gate-check.ts`; create `src/supervisor/gate/gate-check.test.ts`; change `src/supervisor/main.ts`; create `src/controller/network-access/probe-gate.ts`; create `src/controller/network-access/probe-gate.test.ts`

**Goal.** The controller can learn if the proxy of a gate answers at one exact address.

**Steps**
1. Create `gate-check.ts` with the command `mindhead gate-check <address>` of the container program. It connects to `<address>:3128`, sends `GET / HTTP/1.1` and expects `400`. It prints `answers` and exits with 0, or prints the cause and exits with 1. Its limit is 2 seconds. Add the command to `src/supervisor/main.ts`.
2. The check runs in the gate and not in the main container, because an agent can change what a program in the main container sees.
3. Export `probeGate(engine: HostEngine, gateName: string, address: string): Promise<Outcome<true, "no_answer">>`. It runs `engine.read(["exec", gateName, "/opt/mindhead/bin/mindhead", "gate-check", address])`.
4. Before the `exec`, read the engine report of the gate. The gate must run and must have the address on the workspace network. If not, give `failure("no_answer", ...)`. An unknown read stays `unknown`.
5. Export `readGateState(engine, name): Promise<Outcome<Found<{ running: boolean; address: string | undefined }>>>`. The address is the one on the workspace network.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-52: the check sees a proxy, no proxy and a silent server` | `src/supervisor/gate/gate-check.test.ts` | A real proxy gives 0. A closed port gives 1. A server that accepts and is silent gives 1 after the limit of the test clock. |
| `EGR-52: the address must belong to the gate` | `src/controller/network-access/probe-gate.test.ts` | The engine report has a different address: `no_answer` without an `exec`. An unknown report: `unknown`. |
| `EGR-52: a lost answer of the check is not known` | same | `exec` gives `unknown`: the result is `unknown` and not `no_answer`. |

**Acceptance**

```sh
bun test src/supervisor/gate/gate-check.test.ts src/controller/network-access/probe-gate.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead gate-check` contacts only the address of its argument.

### M2-S4-T06 Make a new gate ready adjacent to the old one

- Size: medium
- Depends on: M2-S4-T05
- Implements: EGR-49, EGR-50
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: create `src/controller/network-access/gate-replacement.ts`; create `src/controller/network-access/gate-replacement.test.ts`; create `tests/e2e/gate-replacement.test.ts`; change `src/controller/containers/audit.ts`; change `src/controller/containers/audit.test.ts`

**Goal.** A new gate with the new rules runs at offset 4, and the old gate does its work without a change.

**Steps**
1. Export `prepareNewGate(deps: ReplacementDeps, input: { workspaceId; projectId; network: string; subnet: string; image: string; rules: GateRules }): Promise<Outcome<true, ReplacementReason>>`. `type ReplacementDeps = { engine: HostEngine; audit: Audit; clock: Clock; ids: IdSource }`.
2. The name of the new gate is `workspaceNames(id).newGate`. If a container with this name is there, it is a rest of an earlier try: check its labels and remove it first.
3. Call `createGate(engine, { ..., name, offset: 4, rules })` of `gate-container.ts`.
4. Call `audit([{ name, role: "egress" }])`. `createAudit` refuses a list without the role `workspace`, thus add the parameter `requireWorkspace: boolean` to `createAudit` and give `false` only here.
5. Call `probeGate(engine, name, addressAt(subnet, 4))` each 500 ms until it gives `success`.
6. This function sends no command that names the old gate. Each result other than `success` goes to the caller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-49 EGR-50: the old gate stays until the new gate is ready` | `src/controller/network-access/gate-replacement.test.ts` | The proxy of the new gate does not answer at first. Recorded calls: no command names the old gate. After the answer: `success`. |
| `EGR-50: a new gate that fails its audit does not become ready` | same | The audit gives `audit_failed`: the result is a failure, and no command named the old gate. |
| `EGR-49: the two gates run at offset 4 and offset 2` | `tests/e2e/gate-replacement.test.ts` | During the preparation, one request each second goes through the old gate and succeeds with the old rules. The engine report has the two addresses. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-replacement.test.ts
bun test tests/e2e/gate-replacement.test.ts
bun test src/controller/containers/audit.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; `0 fail`; exit code 0.

**Done when**
- [ ] The offset 4 comes from the constant `NEW_GATE_OFFSET`.

### M2-S4-T07 Move the address to the new gate

- Size: medium
- Depends on: M2-S4-T06
- Implements: EGR-51, EGR-52
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: change `src/controller/network-access/gate-replacement.ts`; change `src/controller/network-access/gate-replacement.test.ts`; change `tests/e2e/gate-replacement.test.ts`

**Goal.** The new gate takes offset 2, answers there, and only then the old gate goes away.

**Steps**
1. Export `switchGates(deps, input): Promise<Outcome<true, ReplacementReason>>`. Use the exact sequence of the next steps. An engine cannot give one address to two containers.
2. `network disconnect <network> <old gate>`, then `network disconnect <network> <new gate>`, then `network connect --ip <offset 2> <network> <new gate>`. The proxy of the new gate follows its address by itself (`gate-main.ts` reads the interfaces each 200 ms).
3. Call `probeGate(engine, newGate, offset 2)` each 500 ms until `success`.
4. Remove the old gate with `stop --time 2` and `rm`. Then run `rename <new gate> <gate>`, so that the name agrees with table 12 of Data model.
5. Between the first `disconnect` and the last `connect`, the workspace has no route. It never has a different route. Do not connect the main container to a different network.
6. Show the failure first: remove the old gate before the probe. The unit test of the sequence must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-51 EGR-52: the old gate goes only after the answer at offset 2` | `src/controller/network-access/gate-replacement.test.ts` | The recorded sequence is that of steps 2 to 4. While the probe gives `no_answer`, there is no `rm`. |
| `EGR-51 EGR-52: the new rules apply at the same address` | `tests/e2e/gate-replacement.test.ts` | Mode `allowlist` with `listed.test`. Change the rule to `unlisted.test`. After the replacement: one gate with the name of table 12 at offset 2, `unlisted.test` succeeds, `listed.test` gets `403`. The variables of the main container did not change. |
| `EGR-51: there is no time with open access` | same | During the replacement, a loop in the main container tries `169.254.169.254` through the gate and a direct connection to the test destination. No try succeeds. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-replacement.test.ts
bun test tests/e2e/gate-replacement.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The main container has the same container identifier before and after.

**Common mistakes.** After `rename`, the caller must use the new name. Read the gate again with `readGateState` and do not keep the old name in a variable.

### M2-S4-T08 Put the old gate back after a failure

- Size: medium
- Depends on: M2-S4-T07
- Implements: EGR-43, EGR-53, EGR-54, EGR-57
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: change `src/controller/network-access/gate-replacement.ts`; change `src/controller/network-access/gate-replacement.test.ts`; change `tests/e2e/gate-replacement.test.ts`

**Goal.** Each failed replacement ends with the old gate and its old rules at offset 2, and the person learns this one time.

**Steps**
1. Export `replaceGate(deps: ReplacementDeps & { notify: (n: GateNotice) => Promise<Outcome<true>> }, input): Promise<Outcome<true, ReplacementReason>>`. It calls `prepareNewGate` and then `switchGates`.
2. `REPLACEMENT_LIMIT_MS = 30_000 // EGR-53`, for the full replacement. At the limit, start no new step, and go to the rollback.
3. Export `rollBack(deps, input): Promise<Outcome<true, "no_gate">>`: read the two gates; take the new gate off the workspace network if it is there; connect the old gate with `--ip <offset 2>` if it does not have this address; start it if it does not run; call `probeGate(old gate, offset 2)`.
4. Only after this `success`, remove the new gate (EGR-57). If the old gate does not answer, keep the two containers, and return `failure("no_gate", ...)`. M2-S4-T10 then reports the network fault.
5. The old gate has its old rules in its environment. Do not write rules into a gate that runs.
6. Call `notify` one time with `{ workspaceId, cause: string, rulesInEffect: GateRules }`. The rules in effect are those of the gate that answers at offset 2.
7. Show the failure first: let `rollBack` do nothing. The table test of the failed steps must fail for the steps after the first `disconnect`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-53 EGR-54 EGR-57: a failure of each step gives the old gate back` | `src/controller/network-access/gate-replacement.test.ts` | For each engine command of the sequence in turn: `failure`. In the end, the test engine has one gate at offset 2 with the old rules. |
| `EGR-53: more than 30 seconds stop the replacement` | same | The new proxy never answers. The test clock goes to 30 seconds: rollback, one gate, old rules. |
| `EGR-43: the person gets one notice` | same | Each trial gives exactly one notice with the cause and the old rules. A successful replacement gives none. |
| `EGR-54 EGR-57: a new gate that fails its audit goes away` | `tests/e2e/gate-replacement.test.ts` | The test makes the new gate with a changed profile. After the replacement: one gate at offset 2, the old rule permits, the new rule does not. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-replacement.test.ts
bun test tests/e2e/gate-replacement.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The rollback removes the new gate only after an answer of the old gate.

### M2-S4-T09 Continue a replacement after a lost answer

- Size: medium
- Depends on: M2-S4-T08
- Implements: EGR-55, EGR-56
- Read: docs/build/conventions.md section 5.4; docs/specs/isolation/network-access.md section 5 "Network reuse and gate replacement"
- Files: change `src/controller/network-access/gate-replacement.ts`; change `src/controller/network-access/gate-replacement.test.ts`; change `tests/e2e/gate-replacement.test.ts`

**Goal.** A lost answer or a controller that ends leaves one gate with one complete set of rules.

**Steps**
1. Run the replacement through `runOperation` of `src/controller/store/`, with the intention `{ workspaceId, network, subnet, image, newRules, oldRules }` before the first command.
2. If a step gives `unknown`, call `readGateState` for the two gates before the next command. If the read shows the effect of the step, continue. If it shows no effect, go to the rollback. If the read is also `unknown`, repeat it each 2 seconds up to the limit of 30 seconds. Remove no gate during this time.
3. Export `resumeReplacement(deps, intention): Promise<Outcome<true, ReplacementReason>>`. It reads the two gates and decides with step 4 to step 6. It uses no memory of the earlier process.
4. The new gate has offset 2 and `probeGate` gives `success`: complete the replacement (remove the old gate, rename).
5. Only the container with the name `gate` is there and it answers at offset 2: the replacement was complete or did not start. Compare its environment `MINDHEAD_GATE_RULES` with the two rule sets, and record the result.
6. Each other condition: `rollBack`.
7. Call `resumeReplacement` for each open intention at the start of the controller, for hosts that are `online`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-55: no gate goes away before a read of the two gates` | `src/controller/network-access/gate-replacement.test.ts` | For each step in turn, the answer is lost, one time with and one time without the effect. Before each `rm`, there is a read of the two gates after the lost answer. |
| `EGR-56: an interruption after each step ends with one gate` | same | Stop the function after each command in turn, make a new instance with only the store, and call `resumeReplacement`. The end is one gate at offset 2, with the full old or the full new rules. |
| `EGR-55: a host that does not answer loses no gate` | same | All reads give `unknown`: the result is `unknown`, no `rm` was sent, and the intention stays open. |
| `EGR-56: a controller process that ends is continued by the next one` | `tests/e2e/gate-replacement.test.ts` | A child process does the replacement and gets `SIGKILL` after the first `network disconnect`. A second process calls `resumeReplacement`. One gate answers at offset 2, and the main container gets a permitted page. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-replacement.test.ts
bun test tests/e2e/gate-replacement.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `5 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The decision in `resumeReplacement` depends only on the store and the engine.

### M2-S4-T10 Report a network fault of a running workspace

- Size: medium
- Depends on: M2-S4-T09
- Implements: EGR-44
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate", last two paragraphs; docs/specs/workspaces/lifecycle.md LFC-54
- Files: create `src/controller/network-access/network-fault.ts`; create `src/controller/network-access/network-fault.test.ts`; create `tests/e2e/network-fault.test.ts`

**Goal.** The controller sees that the gate of a running workspace has no route, and keeps the state `running`.

**Steps**
1. Export `checkRoute(engine: HostEngine, input: { gate: string; address: string }): Promise<Outcome<{ fault: false } | { fault: true; cause: string }>>`. It uses `readGateState` and `probeGate` of `probe-gate.ts`.
2. An absent gate, a gate that does not run, a different address and `no_answer` are a fault with a cause for a person. An unknown read is `unknown`: it is not a fault and not the end of a fault.
3. Export `updateNetworkFault(store, workspaceId, result)`. For a fault, it writes the network fault with the cause and the time to the workspace record of M0-S3. For `{ fault: false }`, it deletes the fault. For `unknown`, it changes nothing. It never changes the stored state.
4. Export `repairGate(deps, input)`: if the gate is there and does not run, start it. If it is absent, make it with `createGate` and the stored rules. The caller tries this one time at each host check and then writes the result.
5. A workspace in the mode `open` has no gate and no check.
6. Show the failure first: let the end-to-end test stop the gate before `checkRoute` reads the engine. A function that returns `{ fault: false }` must fail the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-44: a fault does not change the stored state` | `src/controller/network-access/network-fault.test.ts` | For each of the four causes: the state stays `running`, and the fault with its cause is in the record. After a good check, the fault is absent. |
| `EGR-44: an unknown read keeps the earlier value` | same | With a stored fault and without one: `unknown` changes neither of them. |
| `EGR-44: a stopped gate gives a fault and its start ends it` | `tests/e2e/network-fault.test.ts` | Stop the gate with the engine: the fault is there and the main container runs. Start the gate: the fault goes away and a request succeeds. |

**Acceptance**

```sh
bun test src/controller/network-access/network-fault.test.ts
bun test tests/e2e/network-fault.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `network-fault.ts` has no write of the stored state.

**Out of scope.** The display in the clients (table Carried). The regular host check that calls the function (M2-S7).

### M2-S4-T11 Show the limits of each network mode

- Size: medium
- Depends on: M2-S4-T10
- Implements: TST-14
- Read: docs/specs/quality/testing.md section 4 "What the lifecycle tests prove"
- Files: create `tests/e2e/network-limits.test.ts`; change `src/testing/test-destination.ts`

**Goal.** One table test proves for each mode which connections succeed, and proves that it can see a missing control.

**Steps**
1. Extend `test-destination.ts`: `startPrivateDestination(target)` makes a container with an HTTP server on a bridge network in `10.214.0.0/16`. The alias is `private.test`. `attach(gate)` connects a gate to it, so that the name resolves.
2. Write the table: for `open`, the test destination and the private destination succeed directly. For `public`, the test destination on 80, 443 and 8443 succeeds through the gate; port 25, `private.test`, the private address, `169.254.169.254` and a direct connection fail.
3. For `allowlist` with the rule `listed.test`: `listed.test` on 80 and 443 succeeds; `listed.test:8443`, `unlisted.test`, the numeric test address, `private.test` with the additional rule `private.test`, and a direct connection fail.
4. Each row does one HTTP request with `curl` as the user 59000 and gives `permitted` or `refused`. A refused row must have `403` or `Network is unreachable`. A time limit is a failed test, not `refused`.
5. Add two rows without the control. Make a workspace network without `--internal`: the direct connection succeeds. Start a gate program whose address check accepts all: use the environment of a second gate with the mode `public` and connect directly from this gate container with `curl` to the private address. It succeeds, thus only the check of the proxy refuses it.
6. Show the failure first: change `isPublicIpv4` in `src/supervisor/gate/addresses.ts` to return `true`, build the helper image, and run the file. The rows for private addresses must fail. Put the function back and build again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-14: a workspace connects only to the addresses that its mode permits` | `tests/e2e/network-limits.test.ts` | All rows of steps 2 and 3. |
| `TST-14: the test sees a missing control` | same | The two rows of step 5 connect. |

**Acceptance**

```sh
bun test tests/e2e/network-limits.test.ts
bun run check
```

Expected: `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] Each row has an expected result in the table; no row is skipped.
- [ ] `git diff` shows no change in `addresses.ts`.

**Common mistakes.** The name `private.test` must resolve in the gate. If it does not, the answer is `502`, and the row must fail.

### M2-S4-T12 Add the demonstration of the sprint

- Size: small
- Depends on: M2-S4-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s4.ts`

**Goal.** One script shows a gate replacement, a failed replacement and a network fault.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME` and the local host. Remove all objects at the end, also after a failure.
2. Step 1: start a workspace in the mode `allowlist` with `listed.test`. Print the answers for `listed.test` and `unlisted.test`.
3. Step 2: replace the rule by `unlisted.test`. Print each engine command of the replacement and the two answers after it.
4. Step 3: replace the gate with an image name that does not exist. Print the notice with the cause and the rules in effect, and one answer.
5. Step 4: stop the gate with the engine. Print the stored state and the network fault. Repair the gate and print the state again.
6. Step 5: stop and start the workspace containers. Print that the network has the same identifier.
7. Print `STEP <n> OK: <text>` after each step and `M2-S4 DEMO PASSED` as the last line. Exit with 1 at the first step with a different result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s4.ts
bun run check
```

Expected: five lines `STEP <n> OK` and the last line `M2-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script contacts no server outside this machine.
- [ ] No container with the suffix `-gate-new` stays after the script.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| EGR-42 | The comparison of the option `isolated` on a real Docker engine. | M3-S14 |
| EGR-43 | The command line shows the notice with the failure and the rules in effect. | M3-S15 |
| EGR-43 | The window shows the notice with the failure and the rules in effect. | M4-S13 |
| EGR-44 | The command line shows `running` and the network fault. | M3-S15 |
| EGR-44 | The window shows `running` and the network fault. | M4-S12 |
| TST-14 | The lifecycle tests on a Docker engine. | M3-S14 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S4
```

Expected: Each of the three commands exits with 0. The trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s4.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. In step 2, the two answers change places. In step 3, the old rule stays in effect. In step 4, the state is `running` each time. The last line is `M2-S4 DEMO PASSED`.
