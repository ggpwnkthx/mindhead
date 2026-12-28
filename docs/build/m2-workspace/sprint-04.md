# M2-S4 Gate HTTP rules and gate replacement

Milestone: M2 workspace
Sprint: M2-S4
Depends on: M2-S3
Requirements: EGR 33-44, 49-57; TST 14
Specifications: docs/specs/isolation/network-access.md, docs/specs/quality/testing.md
Tasks: 13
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
- D3: A gate replacement keeps complete rules at each moment, also after a failure, a lost answer and an interruption (M2-S4-T05 to M2-S4-T09b).
- D4: A workspace without a route keeps its state and gets a network fault (M2-S4-T10).
- D5: An end-to-end test shows that a workspace connects only to addresses that its network mode permits (M2-S4-T11).

## Tasks

### M2-S4-T01 Refuse request forms that name no destination

- Size: small
- Depends on: none
- Implements: EGR-33, EGR-34, EGR-35
- Read: docs/specs/isolation/network-access.md section 4 "HTTP and tunnels"
- Files: create `src/supervisor/gate/request-head.ts`; create `src/supervisor/gate/request-head.test.ts`; change `src/supervisor/gate/proxy.ts`; change `src/supervisor/gate/proxy.test.ts`
- Gives:
  - `RequestHead` in `src/supervisor/gate/request-head.ts`: `type RequestHead = { method: string; destination: { host: string; port: number }; path: string; headers: [string, string][]; tunnel: boolean }`
  - `parseRequestHead` in `src/supervisor/gate/request-head.ts`: `parseRequestHead(head: string): Outcome<RequestHead, "bad_request">`
- Uses:
  - `startProxy` in `src/supervisor/gate/proxy.ts`: `startProxy(deps: { rules: GateRules; resolve: (name: string) => Promise<Outcome<string[]>>; connect: (address: string, port: number) => Promise<Outcome<Socket>>; log: (line: GateLogLine) => void; clock: Clock }): ProxyServer` (M2-S3-T08)
  - `decideDestination` in `src/shared/gate-rules.ts`: `decideDestination(rules: GateRules, name: string, port: number): { permitted: true } | { permitted: false; reason: "port" | "no_rule" }` (M2-S3-T05)

**Goal.** The proxy answers `400` for each request that does not name a full HTTP destination.

**Steps**

1. Create `request-head.ts` with the pure function `parseRequestHead`. `path` is the path with the query, and `/` if the target has none. For `CONNECT`, `tunnel` is `true` and `path` is empty.
2. For `CONNECT`, the target must be `<host>:<port>` or `[<IPv6>]:<port>`. An absent port gives `bad_request` (EGR-35). The port must be a decimal number from 1 to 65535.
3. For each other method, the target must start with `http://` in capital or small letters. A relative target (EGR-33), `*`, `https://` and each other protocol (EGR-34) give `bad_request`. The port is 80 without a value.
4. Refuse a target with a user name (`user@host`), a header line without a colon, a control character in a header, and a line that ends without `\r\n`.
5. In `proxy.ts`, call `parseRequestHead` for each request head, before `decideDestination` and before each lookup. For `bad_request`, answer `HTTP/1.1 400 Bad Request` with `Connection: close` and an empty body.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-33 EGR-34 EGR-35: the three targets of the specification get 400` | `src/supervisor/gate/proxy.test.ts` | Through a real socket to `startProxy` with the mode `public`: `GET /page HTTP/1.1`, `GET https://example.org/page HTTP/1.1` and `CONNECT example.org HTTP/1.1` get a first line `HTTP/1.1 400 Bad Request`. `resolve` and `connect` have no call. |
| `EGR-34: other forms are refused` | `src/supervisor/gate/request-head.test.ts` | `GET ftp://a/`, `OPTIONS *`, `GET http://u:p@a/`, `CONNECT a:0`, `CONNECT a:70000`, `CONNECT a:x`, a header line `abc`, and a head with `\n` line ends give `bad_request`. |
| `EGR-33: a full address gives its destination` | same | `GET http://example.org/page?x=1` gives `{ host: "example.org", port: 80 }` and the path `/page?x=1`. `http://[2001:200::1]:8080/` gives the host `2001:200::1` and the port 8080. `CONNECT example.org:443` gives `tunnel: true` and the port 443. |

**Acceptance**

```sh
bun test src/supervisor/gate/proxy.test.ts
bun test src/supervisor/gate/request-head.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `proxy.ts` has no second parser of a target.

**Common mistakes.** The class `URL` changes a host and accepts forms such as `http:/a`. Use it only after the check of the start text, and compare its host with the text of the request.

### M2-S4-T02 Forward plain HTTP requests

- Size: medium
- Depends on: M2-S4-T01
- Implements: EGR-38, EGR-39, EGR-40
- Read: docs/specs/isolation/network-access.md section 4 "HTTP and tunnels"
- Files: create `src/supervisor/gate/forward-request.ts`; create `src/supervisor/gate/forward-request.test.ts`; change `src/supervisor/gate/proxy.ts`; change `src/supervisor/gate/request-head.ts`; change `tests/e2e/network-modes.test.ts`
- Gives:
  - `forwardHead` in `src/supervisor/gate/forward-request.ts`: `forwardHead(request: RequestHead): string`
- Uses:
  - `RequestHead` in `src/supervisor/gate/request-head.ts`: `type RequestHead = { method: string; destination: { host: string; port: number }; path: string; headers: [string, string][]; tunnel: boolean }` (M2-S4-T01)
  - `parseRequestHead` in `src/supervisor/gate/request-head.ts`: `parseRequestHead(head: string): Outcome<RequestHead, "bad_request">` (M2-S4-T01)
  - `startProxy` in `src/supervisor/gate/proxy.ts`: `startProxy(deps: { rules: GateRules; resolve: (name: string) => Promise<Outcome<string[]>>; connect: (address: string, port: number) => Promise<Outcome<Socket>>; log: (line: GateLogLine) => void; clock: Clock }): ProxyServer` (M2-S3-T08)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** A permitted HTTP request goes to the checked address with safe headers.

**Steps**

1. Create `forward-request.ts` with `forwardHead`. It writes `<method> <path> HTTP/1.1`, `Host` from the target (with the port if it is not 80), the other headers, and `Connection: close`.
2. Leave out the headers `Host`, `Proxy-Authorization`, `Proxy-Connection`, `Connection`, `Keep-Alive`, `TE` and `Upgrade` of the client, in capital or small letters. Also leave out each header that the `Connection` header of the client names.
3. In `proxy.ts`, for a method other than `CONNECT`, use the same decision, lookup and address check as for `CONNECT`. Then send the new head, and copy the body and the response. Remove the answer `501`.
4. Forward one request for each client connection. Copy the body by `Content-Length` or by chunks and ignore each later byte, so that a second request does not go to the first destination. Close the client connection when the destination closes.
5. In `parseRequestHead`, a request with `Content-Length` and `Transfer-Encoding` together, with two different lengths, or with a length that is not a decimal number gives `bad_request`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-38 EGR-39 EGR-40: the destination gets the safe headers` | `src/supervisor/gate/forward-request.test.ts` | A real server on `127.0.0.1` behind `connect` records `GET http://example.org/page` with `Host: evil.test`, `Proxy-Authorization: Basic eA==`, `Connection: keep-alive, X-A` and `X-A: 1`: it gets `Host: example.org` and `Connection: close` one time each, and no `Proxy-Authorization` and `X-A`. |
| `EGR-38: a second request on one connection does not reach the first destination` | same | `POST http://a.test/` with `Content-Length: 2` and the body `ok`, and then `GET http://b.test/` in the same write: the server gets one request with the body `ok`, and `connect` has one call. |
| `EGR-38: a request with two body lengths is refused` | same | `Content-Length: 2` with `Transfer-Encoding: chunked`, and `Content-Length: 2` with `Content-Length: 3`: `400`, and `connect` has no call. |
| `EGR-38 EGR-40: an HTTP request goes through the gate` | `tests/e2e/network-modes.test.ts` | In the mode `public` with an attached gate, `curl --silent http://listed.test/` in the main container prints `destination 80`, then `Host: listed.test` and `Connection: close` in the request head that the destination sends back. |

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
- Gives: none
- Uses:
  - `startProxy` in `src/supervisor/gate/proxy.ts`: `startProxy(deps: { rules: GateRules; resolve: (name: string) => Promise<Outcome<string[]>>; connect: (address: string, port: number) => Promise<Outcome<Socket>>; log: (line: GateLogLine) => void; clock: Clock }): ProxyServer` (M2-S3-T08)
  - `makeTestAuthority` in `src/testing/certificates.ts`: `makeTestAuthority(): Promise<TestAuthority>` (M1-S3-T06)
  - `makeTestCertificate` in `src/testing/certificates.ts`: `makeTestCertificate(authority: TestAuthority, host?: "127.0.0.1" | "localhost"): Promise<TestCertificate>` (M1-S3-T06)

**Goal.** A tunnel tells the truth about its connection and carries each byte unchanged.

**Steps**

1. Create `tunnel.ts` with `openTunnel(client: Socket, destination: Socket, first: Uint8Array): void`. `Socket` is the type of `node:net`. `first` has the bytes that the client sent after its request head. Move the code that copies from `proxy.ts` to this file.
2. In `proxy.ts`, send `HTTP/1.1 200 Connection Established` and an empty line only after `connect` gave `success`. Before that, send nothing.
3. In `openTunnel`, copy the bytes in each direction without a change. Stop the read of one socket when the other socket has more than `TUNNEL_BUFFER_BYTES = 1048576` that wait (addition to the specification), and continue after it drains.
4. When one side ends its direction, end the write side of the other socket and keep the other direction open. When one side breaks, destroy the other.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-36: 200 comes only after the destination accepted` | `src/supervisor/gate/tunnel.test.ts` | `connect` gives a promise that the test keeps open: the client has 0 bytes. After `success`, its first line is `HTTP/1.1 200 Connection Established`. In a second case, after `failure("refused", "x")`, it is `HTTP/1.1 502 Bad Gateway`. |
| `EGR-37: encrypted data passes unchanged` | same | A `node:tls` client and a TLS server with the certificate of `makeTestCertificate(authority, "localhost")` talk through the proxy. 5 MiB of random bytes in each direction arrive with the same SHA-256. The client has the option `ca` with `authorityPem`. |
| `EGR-37: one closed direction keeps the other open` | same | The client ends its side. After the server sees the end, it sends 1000 bytes and closes. The client gets 1000 bytes and then the end. |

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
- Files: create `src/controller/network-access/network-reuse.ts`; create `src/controller/network-access/network-reuse.test.ts`; change `src/controller/network-access/workspace-access.ts`; change `src/controller/network-access/gate-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/network-reuse.test.ts`
- Gives:
  - `checkNetwork` in `src/controller/network-access/network-reuse.ts`: `checkNetwork(facts: HostEngineFacts, report: unknown, expected: { name: string; labels: Record<string, string>; internal: boolean }): Outcome<{ subnet: string }, "property_differs">`
  - `GateReason` in `src/controller/network-access/gate-container.ts`: `type GateReason = CreateReason | NetworkReason | "property_differs"`
- Uses:
  - `HostEngineFacts` in `src/controller/containers/host-engine.ts`: `type HostEngineFacts = { engine: "podman" | "docker"; version: string; architecture: "x86_64" | "arm64"; seccomp: "yes" | "no" | "not_known"; appArmor: "yes" | "no" | "not_known" }` (M2-S1-T01)
  - `ensureWorkspaceAccess` in `src/controller/network-access/workspace-access.ts`: `ensureWorkspaceAccess(engine: HostEngine, ids: IdSource, input: { workspaceId: string; projectId: string; helperImage: string; network: WorkspaceNetworkInput }): Promise<Outcome<WorkspaceAccess, GateReason>>` (M2-S3-T10)
  - `ensureOutNetwork` in `src/controller/network-access/gate-container.ts`: `ensureOutNetwork(engine: HostEngine, ids: IdSource): Promise<Outcome<true, NetworkReason>>` (M2-S3-T03)
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>` (M2-S3-T01b)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; targets: AuditTarget[]; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }` (M2-S3-T10b)

**Goal.** A network with the correct name and a wrong property is not used again.

**Steps**

1. In `network-reuse.ts`, export `checkNetwork`. Read `driver`, `subnets[].subnet`, `internal`, `dns_enabled`, `labels` (Podman) or `Driver`, `IPAM.Config[].Subnet`, `Internal`, `Options`, `Labels` (Docker), with one `zod` schema for each engine.
2. Check these properties, with the names in brackets: the driver is `bridge` (`driver`); there is one subnet, it is a `/28` in `10.213.0.0/16` and equals the label `mindhead.subnet` (`subnet`); each label of `expected.labels` agrees (`label <key>`); the internal mode agrees (`internal`).
3. For an internal network, also check: on Podman, `dns_enabled` is `false` (`dns`); on Docker from version 27.1, the option `com.docker.network.bridge.gateway_mode_ipv4` is `isolated` (`gateway mode`).
4. A different or absent property gives `failure("property_differs", "<network>: the property <property> is <found or 'absent'> and not <expected>")` for the first one in this sequence.
5. In `ensureWorkspaceAccess`, call `checkNetwork` if the network is there, in the place of `network rm`. After `success`, use its subnet again. For `property_differs`, stop with this failure. Do not delete or repair the network. An `unknown` read ends the function with `unknown`.
6. In `ensureOutNetwork` of `gate-container.ts`, call it for `mindhead-out` with `internal: false`, and with the labels `mindhead.managed` and `mindhead.role`.
7. In `workspace-target.ts`, let `replace()` keep the network. Only `cleanup()` removes it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-41: a network with all properties is used again` | `src/controller/network-access/network-reuse.test.ts` | Written reports for Podman 5.7.0 and Docker 28.0.0, for an internal network, a network of the mode `open` and `mindhead-out`: `success` with the subnet `10.213.7.16/28`. With `makeObjectModel`, a second `ensureWorkspaceAccess` sends no `network create`, and its `subnet` is the same. |
| `EGR-42: each different or absent property refuses the reuse` | same | For the six properties in turn, one report with a different value and one without the field: `property_differs` with the text of step 4, for example `mindhead-aaaaaaaaaa: the property dns is absent and not false`. The subnet `10.213.7.32/28` with the label `10.213.7.16/28` gives `subnet`. `fault("inspect network", unknown("timeout", "x"))` gives `unknown`. |
| `EGR-41 EGR-42: a prepared network with a direct route is refused` | `tests/e2e/network-reuse.test.ts` | The test makes `mindhead-<id>` with the correct labels and without `--internal`. `makeTestWorkspace` with this `id` throws a message with `the property internal is false and not true`, and there is no container `mindhead-<id>`. For a correct workspace, `id` of the network is the same before and after `replace()`. |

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
- Implements: none
- Secondary: EGR-52
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: create `src/supervisor/gate/gate-check.ts`; create `src/supervisor/gate/gate-check.test.ts`; change `src/supervisor/main.ts`; change `src/container/main.ts`; create `src/controller/network-access/probe-gate.ts`; create `src/controller/network-access/probe-gate.test.ts`
- Gives:
  - `GateState` in `src/controller/network-access/probe-gate.ts`: `type GateState = { running: boolean; address: string | undefined; rules: string | undefined; labels: Record<string, string> }`
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>`
  - `probeGate` in `src/controller/network-access/probe-gate.ts`: `probeGate(engine: HostEngine, gate: string, network: string, address: string): Promise<Outcome<true, "no_answer">>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `SUPERVISOR_WORDS` in `src/container/main.ts`: `const SUPERVISOR_WORDS: readonly string[]` (M2-S3-T02)
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M2-S3-T02)
  - `startProxy` in `src/supervisor/gate/proxy.ts`: `startProxy(deps: { rules: GateRules; resolve: (name: string) => Promise<Outcome<string[]>>; connect: (address: string, port: number) => Promise<Outcome<Socket>>; log: (line: GateLogLine) => void; clock: Clock }): ProxyServer` (M2-S3-T08)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)

**Goal.** The controller can learn if the proxy of a gate answers at one exact address.

**Steps**

1. Create `gate-check.ts` with `runGateCheck(address: string, deps: { clock: Clock; print: (line: string) => void }): Promise<number>`. It connects to `<address>:3128`, sends `GET / HTTP/1.1` with an empty line, and expects a first line `HTTP/1.1 400`. It prints `answers` and returns 0, or prints the cause and returns 1.
2. Set `GATE_CHECK_LIMIT_MS = 2000` for the whole check (addition to the specification). At the limit, print `no answer in 2 seconds` and return 1.
3. Add the word `gate-check` to `SUPERVISOR_WORDS` in `src/container/main.ts`, and to `runSupervisorProgram` in `src/supervisor/main.ts`: `gate-check <address>`.
4. In `probe-gate.ts`, export `readGateState`. `address` is `NetworkSettings.Networks[<network>].IPAddress`; an empty text and an absent network give `undefined`. `rules` is the value of `MINDHEAD_GATE_RULES` in `Config.Env`.
5. Export `probeGate`. It first calls `readGateState`. If the gate is absent, does not run or has a different address on the network, give `failure("no_answer", <which one>)`. `unknown` stays `unknown`.
6. Then `probeGate` calls `engine.run(["exec", gate, "/opt/mindhead/bin/mindhead", "gate-check", address])`. Exit code 0 is a `success`, 1 gives `failure("no_answer", <output>)`, and each other code gives `unknown("no_answer", <stderr>)`. The check runs in the gate, because an agent can change what a program in the main container sees.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-52: the check sees a proxy, no proxy and a silent server` | `src/supervisor/gate/gate-check.test.ts` | `startProxy` that listens at `127.0.0.2:3128` gives 0 and `answers`. A closed port at `127.0.0.3` gives 1. A server at `127.0.0.4:3128` that accepts and is silent gives 1 and `no answer in 2 seconds` after `advance(2000)`. |
| `EGR-52: the address must belong to the gate` | `src/controller/network-access/probe-gate.test.ts` | A report with the address `10.213.7.20` for the question `10.213.7.18`, a report with `State.Running` `false`, and an absent gate give `no_answer`, and `calls` has no `run`. `inspect` with `unknown` gives `unknown`. |
| `EGR-52: a lost answer of the check is not known` | same | `run` with `unknown`, and with the exit code 125, gives `unknown`. The exit code 1 gives `no_answer`, and 0 gives `success`. |

**Acceptance**

```sh
bun test src/supervisor/gate/gate-check.test.ts
bun test src/controller/network-access/probe-gate.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead gate-check` contacts only the address of its argument.

### M2-S4-T06 Make a new gate ready adjacent to the old one

- Size: medium
- Depends on: M2-S4-T05
- Implements: EGR-49, EGR-50
- Secondary: ISO-36
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: create `src/controller/network-access/gate-replacement.ts`; create `src/controller/network-access/gate-replacement.test.ts`; create `tests/e2e/gate-replacement.test.ts`; change `src/controller/containers/audit.ts`; change `src/controller/containers/audit.test.ts`; change `src/testing/object-model.ts`
- Gives:
  - `ReplacementReason` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementReason = GateReason | "audit_failed" | "no_answer" | "time_limit" | "no_gate"`
  - `ReplacementDeps` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementDeps = { engine: HostEngine; audit: Audit; clock: Clock }`
  - `ReplacementInput` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementInput = { workspaceId: string; projectId: string; network: string; subnet: string; image: string; newRules: GateRules; oldRules: GateRules }`
  - `prepareNewGate` in `src/controller/network-access/gate-replacement.ts`: `prepareNewGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>`
  - `AuditDeps` in `src/controller/containers/audit.ts`: `type AuditDeps = { engine: HostEngine; kernelReport: KernelReportSource; clock: Clock; record: (result: AuditResult) => Promise<Outcome<true, string>>; requireWorkspace?: false }`
- Uses:
  - `createGate` in `src/controller/network-access/gate-container.ts`: `createGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S3-T03)
  - `NEW_GATE_OFFSET` in `src/controller/network-access/gate-container.ts`: `const NEW_GATE_OFFSET = 4` (M2-S3-T03)
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string` (M2-S3-T01b)
  - `probeGate` in `src/controller/network-access/probe-gate.ts`: `probeGate(engine: HostEngine, gate: string, network: string, address: string): Promise<Outcome<true, "no_answer">>` (M2-S4-T05)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `Audit` in `src/controller/containers/startup-sequence.ts`: `type Audit = (targets: AuditTarget[]) => Promise<Outcome<true, "audit_failed">>` (M2-S1-T14)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>` (M2-S4-T05)

**Goal.** A new gate with the new rules runs at offset 4, and the old gate does its work without a change.

**Steps**

1. In `audit.ts`, add `requireWorkspace` to the dependencies of `createAudit`. With `false`, a list without the role `workspace` can pass; an empty list still fails. Only the audit of a new gate has this value, and its `record` writes nothing to the store: the stored result stays that of the start.
2. In `object-model.ts`, handle `network connect --ip`, `network disconnect`, `rename` and `run exec <gate> ... gate-check <address>` (exit code 0 if the gate runs and has the address, else 1). `inspect` of a container also has `NetworkSettings.Networks` and `Config.Env`.
3. In `gate-replacement.ts`, export `prepareNewGate`. If a container with the name `newGate` of `workspaceNames` is there, it is a rest of an earlier try: with the label of this workspace, remove it with `stop --time 2` and `rm`. With a different label, give `name_in_use`.
4. Call `createGate` with the name `newGate`, `NEW_GATE_OFFSET`, `newRules`, the image and `workspaceLabels` with the role `egress`.
5. Call `deps.audit([{ name: newGate, role: "egress" }])`.
6. Call `probeGate` for the new gate at offset 4 each 500 ms of `deps.clock` until it gives `success`. `no_answer` leads to the next try; `unknown` ends the function. The caller sets the time limit (M2-S4-T08).
7. `prepareNewGate` sends no command that names the old gate. Each result other than `success` goes to the caller.
8. In the end-to-end test, the `audit` of the dependencies first calls `attach` of the test destination for the target and then the real audit, so that the new gate has a route to `listed.test`. Its `kernelReport` gives `failure("refused", "not used")`, because a gate has no kernel report.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-49 EGR-50: the old gate stays until the new gate is ready` | `src/controller/network-access/gate-replacement.test.ts` | The test gives the exit code 1 for the first two `gate-check` calls, and then the answer of the model. After `advance(1000)`: `success`. The new gate has offset 4 and `MINDHEAD_GATE_RULES` of the new rules. No entry of `calls` has the name of the old gate as an argument. |
| `EGR-50: a new gate that fails its audit does not become ready` | same | `audit` gives `audit_failed`: the result is `failure` `audit_failed`, no `gate-check` was sent, and no entry of `calls` has the name of the old gate. |
| `ISO-36: an audit without a main container needs its option` | `src/controller/containers/audit.test.ts` | One good target with the role `egress`: `audit_failed` without `requireWorkspace`, `success` with `requireWorkspace: false`. An empty list gives `audit_failed` in the two cases. |
| `EGR-49: the two gates run at offset 4 and offset 2` | `tests/e2e/gate-replacement.test.ts` | The mode `allowlist` with `listed.test`, new rules `unlisted.test`. During `prepareNewGate`, a request each second to `http://listed.test/` prints `destination 80` each time. After it, `readGateState` gives the offsets 2 and 4, and `http://unlisted.test/` still gets `403`. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-replacement.test.ts
bun test src/controller/containers/audit.test.ts
bun test tests/e2e/gate-replacement.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The offset 4 comes from the constant `NEW_GATE_OFFSET`.

### M2-S4-T07 Move the address to the new gate

- Size: medium
- Depends on: M2-S4-T06
- Implements: EGR-51, EGR-52
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate"
- Files: change `src/controller/network-access/gate-replacement.ts`; change `src/controller/network-access/gate-replacement.test.ts`; change `tests/e2e/gate-replacement.test.ts`
- Gives:
  - `switchGates` in `src/controller/network-access/gate-replacement.ts`: `switchGates(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>`
- Uses:
  - `ReplacementDeps` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementDeps = { engine: HostEngine; audit: Audit; clock: Clock }` (M2-S4-T06)
  - `ReplacementInput` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementInput = { workspaceId: string; projectId: string; network: string; subnet: string; image: string; newRules: GateRules; oldRules: GateRules }` (M2-S4-T06)
  - `ReplacementReason` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementReason = GateReason | "audit_failed" | "no_answer" | "time_limit" | "no_gate"` (M2-S4-T06)
  - `prepareNewGate` in `src/controller/network-access/gate-replacement.ts`: `prepareNewGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T06)
  - `probeGate` in `src/controller/network-access/probe-gate.ts`: `probeGate(engine: HostEngine, gate: string, network: string, address: string): Promise<Outcome<true, "no_answer">>` (M2-S4-T05)
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>` (M2-S4-T05)
  - `GATE_OFFSET` in `src/controller/network-access/gate-container.ts`: `const GATE_OFFSET = 2` (M2-S3-T03)
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string` (M2-S3-T01b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `runGate` in `src/supervisor/gate/gate-main.ts`: `runGate(env: Record<string, string | undefined>, deps: GateDeps): Promise<number>` (M2-S3-T02)

**Goal.** The new gate takes offset 2, answers there, and only then the old gate goes away.

**Steps**

1. In `gate-replacement.ts`, export `switchGates`. It sends the commands of the next steps in this exact sequence, because an engine cannot give one address to two containers. Each result other than `success` goes to the caller.
2. Send `network disconnect <network> <gate>`, then `network disconnect <network> <newGate>`, then `network connect --ip <address at GATE_OFFSET> <network> <newGate>`. The proxy of the new gate follows its address by itself: `runGate` reads the addresses each 200 ms.
3. Call `probeGate` for the new gate at offset 2 each 500 ms of `deps.clock` until it gives `success`.
4. Then remove the old gate with `stop --time 2 <gate>` and `rm <gate>`. Then send `rename <newGate> <gate>`, so that the name agrees with table 12 of Data model.
5. Between the first `disconnect` and the `connect`, the workspace has no route. Do not connect the main container to a different network.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-51 EGR-52: the old gate goes only after the answer at offset 2` | `src/controller/network-access/gate-replacement.test.ts` | After `prepareNewGate`, the `change` calls of `switchGates` are the six commands of steps 2 and 4 in this sequence. While `gate-check` has the exit code 1, `calls` has no `rm`. In the end, the model has one gate with the name `gate`, offset 2 and the new rules. |
| `EGR-51 EGR-52: the new rules apply at the same address` | `tests/e2e/gate-replacement.test.ts` | From `listed.test` to `unlisted.test`, in the main container: `http://unlisted.test/` prints `destination 80`, and `http://listed.test/` gets `403`. `readGateState` of the name `gate` has offset 2, `newGate` is absent, and `printenv` of the main container is the same as before. |
| `EGR-51: there is no time with open access` | same | During `prepareNewGate` and `switchGates`, a loop in the main container each 200 ms runs `curl --noproxy '*' --connect-timeout 1` to the address of the destination, and a request to `169.254.169.254` through the gate. No direct request has the exit code 0, and no request through the gate prints a status other than `403` or `000`. |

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
- Gives:
  - `GateNotice` in `src/controller/network-access/gate-replacement.ts`: `type GateNotice = { workspaceId: string; cause: string; rulesInEffect: GateRules | undefined }`
  - `ReplacementDeps` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementDeps = { engine: HostEngine; audit: Audit; clock: Clock; notify: (notice: GateNotice) => Promise<Outcome<true, string>> }`
  - `replaceGate` in `src/controller/network-access/gate-replacement.ts`: `replaceGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>`
  - `rollBack` in `src/controller/network-access/gate-replacement.ts`: `rollBack(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, "no_gate">>`
- Uses:
  - `prepareNewGate` in `src/controller/network-access/gate-replacement.ts`: `prepareNewGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T06)
  - `switchGates` in `src/controller/network-access/gate-replacement.ts`: `switchGates(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T07)
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>` (M2-S4-T05)
  - `probeGate` in `src/controller/network-access/probe-gate.ts`: `probeGate(engine: HostEngine, gate: string, network: string, address: string): Promise<Outcome<true, "no_answer">>` (M2-S4-T05)
  - `ReplacementInput` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementInput = { workspaceId: string; projectId: string; network: string; subnet: string; image: string; newRules: GateRules; oldRules: GateRules }` (M2-S4-T06)
  - `ReplacementReason` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementReason = GateReason | "audit_failed" | "no_answer" | "time_limit" | "no_gate"` (M2-S4-T06)
  - `GATE_OFFSET` in `src/controller/network-access/gate-container.ts`: `const GATE_OFFSET = 2` (M2-S3-T03)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)

**Goal.** Each failed replacement ends with the old gate and its old rules at offset 2, and the person learns this one time.

**Steps**

1. In `gate-replacement.ts`, export `replaceGate`. It calls `prepareNewGate` and then `switchGates`. For each result other than `success`, it calls `rollBack` and returns the first result. One exception: if `rename` failed and the old gate is absent, the new gate works. Then do not call `rollBack`, send `rename` one time more, and return its result.
2. Set `REPLACEMENT_LIMIT_MS = 30_000 // EGR-53` for the two calls together, with `deps.clock.after`. At the limit, start no new command, do not wait for the command that runs, give the result `failure("time_limit", "the replacement needs more than 30 seconds")`, and call `rollBack`.
3. Export `rollBack`. Read the two gates with `readGateState`. If the new gate has offset 2, take it off the network with `network disconnect`. If the old gate does not have offset 2, connect it with `network connect --ip`. If it does not run, start it. An `unknown` read gives `unknown`.
4. Then call `probeGate` for the old gate at offset 2 each 500 ms, for at most 10 seconds (addition to the specification). Only after `success`, remove the new gate with `stop --time 2` and `rm` (EGR-57).
5. If the old gate does not answer, keep the two containers and give `failure("no_gate", ...)`. M2-S4-T10 then reports the network fault.
6. The old gate has its old rules in its environment. Do not write rules into a gate that runs.
7. After `rollBack`, call `deps.notify` one time. `cause` is the message of the first result. `rulesInEffect` is `oldRules` if `rollBack` gave `success`, else `undefined`. A successful replacement calls it never.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-53 EGR-54 EGR-57: a failure of each step gives the old gate back` | `src/controller/network-access/gate-replacement.test.ts` | For each command of `prepareNewGate` and `switchGates` up to the probe at offset 2, in turn: a fault `failure("refused", "x")`. The model then has one gate with the name `gate`, offset 2, `running` and the old rules, and no `newGate`. `replaceGate` gives `refused`. |
| `EGR-53: more than 30 seconds stop the replacement` | same | `gate-check` of the new gate has the exit code 1 always. At `advance(29999)` the result is open. After 1 ms more: `failure` `time_limit`, one gate at offset 2 with the old rules. |
| `EGR-43: the person gets one notice` | same | Each trial of the first test calls `notify` one time with `cause` `x` and `rulesInEffect` equal to `oldRules`. A successful `replaceGate` does not call it, also after one failed `rename`. If the old gate does not answer, `rulesInEffect` is `undefined` and `newGate` is still there. |
| `EGR-54 EGR-57: a new gate that fails its audit goes away` | `tests/e2e/gate-replacement.test.ts` | `audit` gives `failure("audit_failed", "x")` on the real engine. After `replaceGate`: `readGateState` of `newGate` is absent, `http://listed.test/` prints `destination 80`, and `http://unlisted.test/` gets `403`. |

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
- Implements: EGR-55
- Read: docs/specs/isolation/network-access.md section 5 "Network reuse and gate replacement"
- Files: change `src/controller/network-access/gate-replacement.ts`; change `src/controller/network-access/gate-replacement.test.ts`; change `src/testing/object-model.ts`
- Gives:
  - `ObjectModel` in `src/testing/object-model.ts`: `type ObjectModel = { objects: ModelObject[]; answer(call: RecordedCall): Outcome<unknown, string>; fault(match: string, result: Outcome<never, string>, times?: number, effect?: boolean): void }`
- Uses:
  - `prepareNewGate` in `src/controller/network-access/gate-replacement.ts`: `prepareNewGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T06)
  - `switchGates` in `src/controller/network-access/gate-replacement.ts`: `switchGates(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T07)
  - `rollBack` in `src/controller/network-access/gate-replacement.ts`: `rollBack(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, "no_gate">>` (M2-S4-T08)
  - `replaceGate` in `src/controller/network-access/gate-replacement.ts`: `replaceGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T08)
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>` (M2-S4-T05)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)

**Goal.** After a lost answer, the controller reads the two gates before it removes one.

**Steps**

1. In `object-model.ts`, add `effect` to `fault`. With `true`, the command changes the objects and then gives `result`: a lost answer after the effect. The default is `false`.
2. In `gate-replacement.ts`, send each command of `switchGates` and `rollBack` through one function `step(command, isDone)`. `isDone` looks at the values of `readGateState` for the two gates and says if the effect is there.
3. After `unknown` for a command, `step` reads the two gates. If the effect is there, it gives `success`. If it is not there, it gives `failure("refused", "the engine did not do <command>")`, and `replaceGate` goes to `rollBack`.
4. If this read is also `unknown`, `step` repeats it each 2 seconds of `deps.clock` up to the limit of `replaceGate`. It sends no command during this time.
5. Before each `rm` of a gate, read the two gates with `readGateState`. The gate that stays must run and have offset 2. If not, send no `rm`.
6. If the reads give `unknown` up to the limit, `replaceGate` gives `unknown` and calls `rollBack` only up to its first read. The two gates stay.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-55: no gate goes away before a read of the two gates` | `src/controller/network-access/gate-replacement.test.ts` | For each command of `replaceGate` in turn, one fault `unknown("timeout", "x")` with `effect` `true` and one with `false`. In `calls`, two `inspect` calls (one for each gate) are between the lost answer and the next `rm`. The end is one gate at offset 2 with the full old or the full new rules. |
| `EGR-55: a host that does not answer loses no gate` | same | From the first `network disconnect` on, each call gives `unknown`. After `advance(60000)`, the result is `unknown`, and `calls` has no `rm` of the two gates. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-replacement.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each `rm` of a gate comes after a read that shows the other gate at offset 2.
- [ ] No command is sent two times after a lost answer without a read between them.

### M2-S4-T09b Continue a replacement after an interruption

- Size: medium
- Depends on: M2-S4-T09
- Implements: EGR-56
- Read: docs/build/conventions.md section 5.4; docs/specs/isolation/network-access.md section 5 "Network reuse and gate replacement"
- Files: create `src/shared/records/gate-replacement.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/network-access/resume-replacement.ts`; create `src/controller/network-access/resume-replacement.test.ts`; create `src/testing/replacement-child.ts`; change `tests/e2e/gate-replacement.test.ts`
- Gives:
  - `gateReplacement` in `src/shared/records/gate-replacement.ts`: `const gateReplacement: RecordKind<{ workspaceId: string; operationId: string; projectId: string; network: string; subnet: string; image: string; newRules: GateRules; oldRules: GateRules; startedAt: number }>`
  - `startReplacement` in `src/controller/network-access/resume-replacement.ts`: `startReplacement(store: Store, deps: ReplacementDeps, operationId: string, input: ReplacementInput): Promise<Outcome<true, string>>`
  - `resumeReplacement` in `src/controller/network-access/resume-replacement.ts`: `resumeReplacement(store: Store, deps: ReplacementDeps, workspaceId: string): Promise<Outcome<true, string>>`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `replaceGate` in `src/controller/network-access/gate-replacement.ts`: `replaceGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T08)
  - `rollBack` in `src/controller/network-access/gate-replacement.ts`: `rollBack(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, "no_gate">>` (M2-S4-T08)
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>` (M2-S4-T05)
  - `probeGate` in `src/controller/network-access/probe-gate.ts`: `probeGate(engine: HostEngine, gate: string, network: string, address: string): Promise<Outcome<true, "no_answer">>` (M2-S4-T05)
  - `ReplacementDeps` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementDeps = { engine: HostEngine; audit: Audit; clock: Clock; notify: (notice: GateNotice) => Promise<Outcome<true, string>> }` (M2-S4-T08)
  - `ReplacementInput` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementInput = { workspaceId: string; projectId: string; network: string; subnet: string; image: string; newRules: GateRules; oldRules: GateRules }` (M2-S4-T06)

**Goal.** A controller that ends during a replacement leaves a record, and the next one ends with one gate and one complete set of rules.

**Steps**

1. In `src/shared/records/gate-replacement.ts`, make the kind with `defineKind({ name: "gateReplacement", schema, key: (value) => [value.workspaceId] })` (addition to the specification). The schema is a `z.strictObject` with the fields of `Gives`. Add the kind to `ALL_RECORD_KINDS`.
2. In `resume-replacement.ts`, export `startReplacement`. It calls `runOperation(store, deps.clock, …)` with the method `gate.replace`, the object `workspaceId` and the SHA-256 of the JSON text of the input. The action writes the record with `store.put(gateReplacement, …)` first, then calls `replaceGate`, and deletes the record after a `success` or a `failure`. After `unknown`, the record stays.
3. Export `resumeReplacement`. Without a record of this workspace, give `success(true)`. Else read the two gates with `readGateState`. It uses no memory of the earlier process. An `unknown` read gives `unknown` and keeps the record.
4. If `newGate` has offset 2 and `probeGate` gives `success`, complete the replacement: remove the old gate if it is there, and rename the new one.
5. If only the name `gate` is there and answers at offset 2, compare its `rules` with `newRules` and `oldRules` of the record. Equal to one of them is a `success`. In each other condition, call `rollBack` with the fields of the record as the input.
6. After a `success`, delete the record. After a `rollBack`, call `deps.notify` with the cause `the controller ended during the replacement`.
7. M2-S8-T06b calls `resumeReplacement` for each record when a host comes `online`. In `src/testing/replacement-child.ts`, write a program that opens the store and the engine of its arguments, calls `startReplacement`, and prints each engine command before it sends it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-56: an interruption after each step ends with one gate` | `src/controller/network-access/resume-replacement.test.ts` | For each command of `replaceGate` in turn, the engine throws after this command, and the record is still in the store. A new store from the same directory and `resumeReplacement` give `success`: one gate `gate` at offset 2 with exactly `newRules` or `oldRules`, no `newGate`, and no record. |
| `EGR-56: a repeat of the operation has no second effect` | same | Two calls of `startReplacement` with one `operationId` give equal results, and `calls` has one `create`. `resumeReplacement` without a record sends no command. |
| `EGR-56: a controller process that ends is continued by the next one` | `tests/e2e/gate-replacement.test.ts` | The test starts `src/testing/replacement-child.ts` and sends `SIGKILL` after the line with the second `network disconnect`. `resumeReplacement` in the test process gives `success`. `readGateState` of `gate` has offset 2, `newGate` is absent, and one of `http://listed.test/` and `http://unlisted.test/` prints `destination 80`. |

**Acceptance**

```sh
bun test src/controller/network-access/resume-replacement.test.ts
bun test tests/e2e/gate-replacement.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `resumeReplacement` reads only the store and the engine.
- [ ] The record `gateReplacement` is on disk before the first engine command.

### M2-S4-T10 Report a network fault of a running workspace

- Size: medium
- Depends on: M2-S4-T09b
- Implements: EGR-44
- Read: docs/specs/isolation/network-access.md section 4 "The replacement of a gate", last two paragraphs; docs/specs/workspaces/lifecycle.md LFC-54
- Files: create `src/controller/network-access/network-fault.ts`; create `src/controller/network-access/network-fault.test.ts`; create `tests/e2e/network-fault.test.ts`
- Gives:
  - `RouteState` in `src/controller/network-access/network-fault.ts`: `type RouteState = { fault: false } | { fault: true; cause: string }`
  - `checkRoute` in `src/controller/network-access/network-fault.ts`: `checkRoute(engine: HostEngine, input: { gate: string; network: string; address: string }): Promise<Outcome<RouteState, never>>`
  - `updateNetworkFault` in `src/controller/network-access/network-fault.ts`: `updateNetworkFault(store: Store, workspaceId: string, route: Outcome<RouteState, never>): Promise<Outcome<true, string>>`
  - `repairGate` in `src/controller/network-access/network-fault.ts`: `repairGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>`
- Uses:
  - `readGateState` in `src/controller/network-access/probe-gate.ts`: `readGateState(engine: HostEngine, gate: string, network: string): Promise<Outcome<Found<GateState>, string>>` (M2-S4-T05)
  - `probeGate` in `src/controller/network-access/probe-gate.ts`: `probeGate(engine: HostEngine, gate: string, network: string, address: string): Promise<Outcome<true, "no_answer">>` (M2-S4-T05)
  - `createGate` in `src/controller/network-access/gate-container.ts`: `createGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S3-T03)
  - `GateInput` in `src/controller/network-access/gate-container.ts`: `type GateInput = { name: string; network: string; subnet: string; offset: number; image: string; rules: GateRules; labels: Record<string, string> }` (M2-S3-T03)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The controller sees that the gate of a running workspace has no route, and keeps the state `running`.

**Steps**

1. In `network-fault.ts`, export `checkRoute`. It uses `readGateState` and `probeGate`. The causes are `the gate is absent`, `the gate does not run`, `the gate does not have its address` and `the proxy of the gate does not answer`. An `unknown` read or probe gives `unknown`: it is not a fault and not the end of a fault.
2. Export `updateNetworkFault`. In one `transact`, it reads the record of `workspaceKind` and puts it again. For a fault, `networkFault` is `{ cause, at }`, with the `at` of an earlier fault with the same cause, else `systemClock.now()`. For `{ fault: false }` it removes the field. For `unknown` it changes nothing.
3. `updateNetworkFault` never changes `state` of the record. A record that is absent gives `failure("absent", ...)`.
4. Export `repairGate`. If the gate is there and does not run, call `startContainer`. If it is absent, call `createGate` with the input, which has the rules of the workspace. If it runs, change nothing. An `unknown` read ends the function with `unknown`.
5. The caller (M2-S7) tries `repairGate` one time at each host check and then calls `checkRoute` and `updateNetworkFault`. A workspace in the mode `open` has no gate and no check.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-44: a fault does not change the stored state` | `src/controller/network-access/network-fault.test.ts` | With a real store and a workspace record with `state` `running`: for each of the four causes, `checkRoute` with `makeRecordingEngine` gives the exact text, and after `updateNetworkFault` the record has `networkFault.cause` with this text, a number as `networkFault.at` and `state` `running`. After `{ fault: false }`, `networkFault` is absent. |
| `EGR-44: an unknown read keeps the earlier value` | same | `inspect` with `unknown` gives `unknown`. `updateNetworkFault` with it changes neither a record with a fault nor one without. |
| `EGR-44: a stopped gate gives a fault and its start ends it` | `tests/e2e/network-fault.test.ts` | After `stop` of the gate: `checkRoute` gives `the gate does not run`, and `State.Running` of the main container is `true`. After `repairGate`: `checkRoute` gives `{ fault: false }` in at most 10 seconds, and `CONNECT 169.254.169.254:80` through the gate gets `403`. |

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
- Gives:
  - `startPrivateDestination` in `src/testing/test-destination.ts`: `startPrivateDestination(target: E2eTarget): Promise<TestDestination>`
- Uses:
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `TestDestination` in `src/testing/test-destination.ts`: `type TestDestination = { address: string; network: string; attach(container: string): Promise<void>; log(): Promise<string[]>; cleanup(): Promise<void> }` (M2-S3-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string; id?: string; projectId?: string; displayName?: string; network?: WorkspaceNetworkInput }` (M2-S3-T10b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** One table test proves for each mode which connections succeed, and proves that it can see a missing control.

**Steps**

1. In `test-destination.ts`, export `startPrivateDestination`. It is the same container as that of `startTestDestination`, with the name `mindhead-private-<runId>`, on a bridge network with a random `/28` in `10.214.0.0/16` and the alias `private.test`.
2. In the test file, write one function `request(workspace, url, direct)`. It runs `curl --silent --show-error --output /dev/null --write-out '%{http_code}' --connect-timeout 5` as user 59000, with `--noproxy '*'` for a direct request and with `--proxytunnel` for the ports 443, 8443 and 25.
3. `request` gives `permitted` for `200`, and `refused` for a proxy answer `403` or, for a direct request, the exit code 7. Each other result, also a time limit, throws with the output.
4. The rows for `open`: a direct request to the test destination and to the private destination is `permitted`. The rows for `public`: `listed.test` on 80, 443 and 8443 is `permitted`; `listed.test:25`, `private.test:80`, the private address, `169.254.169.254` and a direct request to the test destination are `refused`.
5. The rows for `allowlist` with the rules `listed.test` and `private.test`: `listed.test` on 80 and 443 is `permitted`; `listed.test:8443`, `unlisted.test:80`, the numeric address of the test destination, `private.test:80` and a direct request are `refused`.
6. Attach each gate to the two destinations with `attach` before the first row, so that the names resolve in the gate.
7. Add two rows without the control. A direct request from a container on a network without `--internal` is `permitted`. A direct `curl` in the gate container to the private address prints `200`: thus only the check of the proxy refuses it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-14: a workspace connects only to the addresses that its mode permits` | `tests/e2e/network-limits.test.ts` | The 2 rows for `open`, the 8 rows for `public` and the 7 rows for `allowlist` give the results of steps 4 and 5. The test compares the number of rows with 17. |
| `TST-14: the test sees a missing control` | same | The two rows of step 7 give `permitted` and `200`. |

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

- Size: medium
- Depends on: M2-S4-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s4.ts`
- Gives: none
- Uses:
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `replaceGate` in `src/controller/network-access/gate-replacement.ts`: `replaceGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T08)
  - `ReplacementDeps` in `src/controller/network-access/gate-replacement.ts`: `type ReplacementDeps = { engine: HostEngine; audit: Audit; clock: Clock; notify: (notice: GateNotice) => Promise<Outcome<true, string>> }` (M2-S4-T08)
  - `checkRoute` in `src/controller/network-access/network-fault.ts`: `checkRoute(engine: HostEngine, input: { gate: string; network: string; address: string }): Promise<Outcome<RouteState, never>>` (M2-S4-T10)
  - `repairGate` in `src/controller/network-access/network-fault.ts`: `repairGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S4-T10)
  - `updateNetworkFault` in `src/controller/network-access/network-fault.ts`: `updateNetworkFault(store: Store, workspaceId: string, route: Outcome<RouteState, never>): Promise<Outcome<true, string>>` (M2-S4-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)

**Goal.** One script shows a gate replacement, a failed replacement and a network fault.

**Steps**

1. Create the script. It makes an `E2eTarget` value in the same way as the script "scripts/dev/demo-m2-s1.ts", a store with `openStore({ stateDirectory: <its home>, kinds: ALL_RECORD_KINDS, clock: systemClock })`, and one `startTestDestination`. Remove all objects in a `finally` part.
2. Step 1: start a workspace with the mode `allowlist` and `listed.test`. Print the answers for `listed.test` (`destination 80`) and `unlisted.test` (`403`).
3. Step 2: call `replaceGate` with the rule `unlisted.test`. Its `audit` attaches the new gate to the destination. Print each engine command and the two answers, which are now `403` and `destination 80`.
4. Step 3: call `replaceGate` with the image name `localhost/mindhead/absent:0`. Print the notice, which must have the rules `unlisted.test` in effect, and one answer `destination 80`.
5. Step 4: write a workspace record with `state` `running` with `store.put(workspaceKind, …)`. Stop the gate with the engine, call `checkRoute` and `updateNetworkFault`, and print `state` and `networkFault.cause`. Call `repairGate`, and print `state` and that there is no fault.
6. Step 5: call `replace()` of the workspace. Print the identifier of the network before and after it. They must be equal.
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

Expected: five lines `STEP 1 OK` to `STEP 5 OK`, the last line `M2-S4 DEMO PASSED`; exit code 0.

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
