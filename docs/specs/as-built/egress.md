# Network access from a workspace

Group: As-built
Identifier: EGR

## 1. Purpose

An agent can send project data to a remote service. The gate limits the destinations that the agent can reach.

## 2. Scope

This specification includes the workspace networks and the proxy.
For the audit of the containers, refer to `as-built/isolation.md`.
For the connection to the nested engine, refer to `as-built/nested-engine.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| proxy | The service in the gate that examines requests and connects to destinations. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| destination | A host name or an address, together with a port. |
| allowlist | A set of rules for destination names and ports. |
| wildcard | The characters `*.` at the start of a rule, which select subdomains. |
| bridge network | A network that connects containers on one host. |
| subnet | An address range on a network. |
| internal network | A network without a direct route to the internet. |
| IPv4 and IPv6 | Versions 4 and 6 of the Internet Protocol. |
| mapped address | An IPv6 address that represents an IPv4 address. |
| resolver | The service that gets addresses for a host name from the Domain Name System or from local records. |
| public address | An address that passes the address checks of `as-built/egress.md`. |
| HTTP | The Hypertext Transfer Protocol. |
| proxy variables | The variables `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy`. They give the gate address and port to programs. |
| tunnel | A connection through the proxy that carries data in both directions. |
| `CONNECT` | The HTTP method that requests a tunnel. |

## 4. Requirements

### Workspace network

- **EGR-1** For each new workspace network, the engine must create a bridge with a `/28` subnet from `10.213.0.0/16`.
- **EGR-2** For a new workspace in `open` mode, the controller must give direct network access without a gate.
- **EGR-3** In `public` and `allowlist` modes, the controller must request an internal network for a new workspace.
- **EGR-4** For an internal Podman network, the controller must disable name resolution with `--disable-dns`.
- **EGR-5** For an internal network on Docker version `27.1` or later, the controller must set the IPv4 gateway mode to `isolated`.
- **EGR-6** The controller must use subnet offset 3 for the main container and offset 2 for the gate, if there is one.
- **EGR-7** Before gate startup, the controller must connect the gate to the workspace network and `mindhead-out`.
- **EGR-8** The proxy must listen on port `3128` at the gate address on the workspace network.
- **EGR-9** If there is a gate, the controller must set the proxy variables for the main container and the nested engine.
- **EGR-10** If there is a gate, the controller must set `NO_PROXY` and `no_proxy` to `localhost,127.0.0.1,::1`.
- **EGR-11** In `open` mode, the controller must not add proxy variables for the gate.

### Destination rules

- **EGR-12** In `public` mode, the proxy must accept any host name for the ports in the public port table.
- **EGR-13** In `public` mode, the proxy must refuse all other ports.
- **EGR-14** In `allowlist` mode, the controller must combine the four rule sources below without duplicate rules.
- **EGR-15** In `allowlist` mode, the proxy must refuse destinations that match no rule.
- **EGR-16** The proxy must ignore letter case and one final dot in the requested host name.
- **EGR-17** For a rule without a wildcard, the proxy must match the complete name.
- **EGR-18** For a wildcard rule, the proxy must match subdomains at any depth except the base domain itself.
- **EGR-19** For a rule without a port, the proxy must accept only ports `80` and `443`.
- **EGR-20** For a rule with a port, the proxy must accept only that port.
- **EGR-21** If the rules do not permit the destination, the proxy must return `403` without name resolution.

| Public port |
| --- |
| `22` |
| `80` |
| `443` |
| `1024` to `65535` |

The controller uses these rule sources.

- The workspace allowlist
- The domains of the harness
- The hosts for workspace logins
- The allowlist in the Mindhead configuration

### Address checks

- **EGR-22** For a permitted name, the proxy must request all addresses in one resolver call.
- **EGR-23** For a numeric destination, the proxy must do the address checks without a resolver call.
- **EGR-24** The proxy must use the first public address for the connection without a second name lookup.
- **EGR-25** If no address in the result passes the checks, the proxy must return `403`.
- **EGR-26** For each refusal with status `403`, the proxy must log the destination and the reason.
- **EGR-27** The proxy must refuse the IPv4 ranges in the IPv4 table below.
- **EGR-28** The proxy must accept other valid IPv4 addresses at the address check.
- **EGR-29** For a mapped address of the form `::ffff:a.b.c.d`, the proxy must apply the IPv4 checks to `a.b.c.d`.
- **EGR-30** The proxy must refuse the IPv6 ranges in the table below.
- **EGR-31** The proxy must refuse the IPv6 transition range `2002::/16`.
- **EGR-32** The proxy must refuse invalid addresses from the resolver.

| IPv6 exclusion |
| --- |
| `::/128` |
| `::1/128` |
| `fc00::/7` |
| `fe80::/10` |
| `ff00::/8` |
| `64:ff9b::/96` |

| IPv4 exclusion |
| --- |
| `0.0.0.0/8` |
| `10.0.0.0/8` |
| `100.64.0.0/10` |
| `127.0.0.0/8` |
| `169.254.0.0/16` |
| `172.16.0.0/12` |
| `192.0.0.0/24` |
| `192.0.2.0/24` |
| `192.168.0.0/16` |
| `198.18.0.0/15` |
| `198.51.100.0/24` |
| `203.0.113.0/24` |
| `224.0.0.0/3` |

### HTTP requests

- **EGR-33** For requests other than `CONNECT`, the proxy must refuse relative targets with status `400`.
- **EGR-34** For requests other than `CONNECT`, the proxy must refuse protocols other than HTTP with status `400`.
- **EGR-35** For a `CONNECT` target without a port, the proxy must return `400`.
- **EGR-36** For a tunnel, the proxy must send status `200` only after the destination accepts the connection.
- **EGR-37** The proxy must transfer tunnel data in both directions without decryption.
- **EGR-38** For an HTTP request outside a tunnel, the proxy must set `Host` from the target address.
- **EGR-39** For an HTTP request outside a tunnel, the proxy must remove the `Proxy-Authorization` header.
- **EGR-40** For an HTTP request outside a tunnel, the proxy must send `Connection: close`.

## 5. Verification

| Requirement | Test |
| --- | --- |
| EGR-1 | No test |
| EGR-2 | No test |
| EGR-3 | `tests/e2e/lifecycle.test.ts:662`, `tests/e2e/lifecycle.test.ts:678` |
| EGR-4 | `tests/e2e/lifecycle.test.ts:662` |
| EGR-5 | No test |
| EGR-6 | No test |
| EGR-7 | No test |
| EGR-8 | No test |
| EGR-9 | `tests/e2e/lifecycle.test.ts:662` |
| EGR-10 | No test |
| EGR-11 | No test |
| EGR-12 | No test |
| EGR-13 | No test |
| EGR-14 | `tests/e2e/lifecycle.test.ts:662`, `tests/e2e/lifecycle.test.ts:671` |
| EGR-15 | `tests/unit/egress.test.ts:18` |
| EGR-16 | `tests/unit/egress.test.ts:13` |
| EGR-17 | `tests/unit/egress.test.ts:13` |
| EGR-18 | `tests/unit/egress.test.ts:14` |
| EGR-19 | `tests/unit/egress.test.ts:13`, `tests/unit/egress.test.ts:14` |
| EGR-20 | `tests/unit/egress.test.ts:15` |
| EGR-21 | `tests/unit/egress.test.ts:56`, `tests/unit/egress.test.ts:58` |
| EGR-22 | No test |
| EGR-23 | `tests/e2e/lifecycle.test.ts:678` |
| EGR-24 | No test |
| EGR-25 | `tests/unit/egress.test.ts:59` |
| EGR-26 | `tests/unit/egress.test.ts:60` |
| EGR-27 | `tests/unit/egress.test.ts:7` |
| EGR-28 | `tests/unit/egress.test.ts:6` |
| EGR-29 | `tests/unit/egress.test.ts:7` |
| EGR-30 | `tests/unit/egress.test.ts:7` |
| EGR-31 | `tests/unit/egress.test.ts:7` |
| EGR-32 | `tests/unit/egress.test.ts:7` |
| EGR-33 | `tests/unit/egress.test.ts:61` |
| EGR-34 | No test |
| EGR-35 | No test |
| EGR-36 | `tests/unit/egress.test.ts:45` |
| EGR-37 | `tests/unit/egress.test.ts:45`, `tests/unit/egress.test.ts:46` |
| EGR-38 | `tests/unit/egress.test.ts:51` |
| EGR-39 | `tests/unit/egress.test.ts:53` |
| EGR-40 | No test |

## 6. Sources

| Requirement | Source |
| --- | --- |
| EGR-1 | `src/engine/engine.ts:30`, `src/engine/engine.ts:147`, `src/engine/engine.ts:149` |
| EGR-2 | `src/core/workspaces.ts:428`, `src/core/workspaces.ts:429`, `src/core/workspaces.ts:440` |
| EGR-3 | `src/core/workspaces.ts:428`, `src/core/workspaces.ts:429`, `src/engine/engine.ts:151` |
| EGR-4 | `src/engine/engine.ts:154` |
| EGR-5 | `src/engine/engine.ts:156`, `src/engine/engine.ts:157` |
| EGR-6 | `src/core/workspaces.ts:445`, `src/core/workspaces.ts:430`, `src/core/workspaces.ts:431`, `src/engine/gate.ts:42` |
| EGR-7 | `src/engine/gate.ts:26`, `src/engine/gate.ts:29`, `src/engine/gate.ts:30` |
| EGR-8 | `src/engine/gate.ts:24`, `src/guest/main.ts:39`, `src/guest/egress.ts:20`, `src/guest/egress.ts:149` |
| EGR-9 | `src/core/workspaces.ts:552`, `src/core/workspaces.ts:582`, `src/engine/gate.ts:36`, `src/engine/gate.ts:38` |
| EGR-10 | `src/engine/gate.ts:37`, `src/engine/gate.ts:38` |
| EGR-11 | `src/engine/gate.ts:35`, `src/core/workspaces.ts:445`, `src/core/workspaces.ts:467` |
| EGR-12 | `src/guest/egress.ts:28` |
| EGR-13 | `src/guest/egress.ts:28` |
| EGR-14 | `src/core/workspaces.ts:569`, `src/core/workspaces.ts:920` |
| EGR-15 | `src/guest/egress.ts:29`, `src/guest/egress.ts:31`, `src/guest/egress.ts:32` |
| EGR-16 | `src/guest/egress.ts:27`, `src/guest/egress.ts:30` |
| EGR-17 | `src/guest/egress.ts:32` |
| EGR-18 | `src/guest/egress.ts:32` |
| EGR-19 | `src/guest/egress.ts:31` |
| EGR-20 | `src/guest/egress.ts:31` |
| EGR-21 | `src/guest/egress.ts:110`, `src/guest/egress.ts:112`, `src/guest/egress.ts:116` |
| EGR-22 | `src/guest/egress.ts:72`, `src/guest/egress.ts:116` |
| EGR-23 | `src/guest/egress.ts:116`, `src/guest/egress.ts:117` |
| EGR-24 | `src/guest/egress.ts:117`, `src/guest/egress.ts:123` |
| EGR-25 | `src/guest/egress.ts:118`, `src/guest/egress.ts:120` |
| EGR-26 | `src/guest/egress.ts:111`, `src/guest/egress.ts:119` |
| EGR-27 | `src/guest/egress.ts:40`, `src/guest/egress.ts:41`, `src/guest/egress.ts:42`, `src/guest/egress.ts:43`, `src/guest/egress.ts:44`, `src/guest/egress.ts:45`, `src/guest/egress.ts:46` |
| EGR-28 | `src/guest/egress.ts:47` |
| EGR-29 | `src/guest/egress.ts:52`, `src/guest/egress.ts:53` |
| EGR-30 | `src/guest/egress.ts:55` |
| EGR-31 | `src/guest/egress.ts:55` |
| EGR-32 | `src/guest/egress.ts:57` |
| EGR-33 | `src/guest/egress.ts:100`, `src/guest/egress.ts:102`, `src/guest/egress.ts:104` |
| EGR-34 | `src/guest/egress.ts:104` |
| EGR-35 | `src/guest/egress.ts:107`, `src/guest/egress.ts:108` |
| EGR-36 | `src/guest/egress.ts:126`, `src/guest/egress.ts:130` |
| EGR-37 | `src/guest/egress.ts:136`, `src/guest/egress.ts:137`, `src/guest/egress.ts:138` |
| EGR-38 | `src/guest/egress.ts:133`, `src/guest/egress.ts:134` |
| EGR-39 | `src/guest/egress.ts:133` |
| EGR-40 | `src/guest/egress.ts:134` |

## 7. Open items

- The controller reads only the subnet label to identify a network that it can use again. Which network properties must the controller examine before it uses the network again? See `src/engine/engine.ts:169-173`.
- The controller removes the gate before it creates the replacement for a new allowlist. How can the controller keep access if the replacement fails? See `src/core/workspaces.ts:949-966`.
- The proxy compares IPv6 text prefixes. It does not find `2001:0db8::1`, and it accepts `2::1` outside `2000::/3`. It also refuses `2001:db80::1`. Which address ranges must the proxy exclude after normalization? See `src/guest/egress.ts:55`.
