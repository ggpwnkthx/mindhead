# Network access

Domain: Isolation
Identifier: EGR

## 1. Purpose

An agent can send project data to a remote service. The gate limits the destinations that the agent can reach.

## 2. Scope

This specification covers workspace networks and the proxy.
For the audit, see ISO-21 to ISO-40 of Containers.
For access to the nested engine, see NST-2 to NST-6 of Nested engine.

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
| public address | An address that passes the address checks in EGR-27 to EGR-32 of Network access. |
| HTTP | The Hypertext Transfer Protocol. |
| proxy variables | The variables `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy`. They give the gate address and port to programs. |
| tunnel | A connection through the proxy that carries data in both directions. |
| `CONNECT` | The HTTP method that requests a tunnel. |
| login | A credential for an account, or a set of credential files for a project. |
| loopback address | The address of the local network interface in a network namespace. |
| namespace | A Linux function that separates a set of kernel resources from other processes. |
| DNS | The Domain Name System, which maps host names to addresses. |
| DNS rebinding | A change in the address for a name between a security check and a connection. |
| label | A name and a value that the engine keeps on a container. |

## 4. Concepts

### Networks and routes

Each workspace has a separate bridge network.
A prefix after a slash gives the number of fixed bits at the start of an address.
A `/28` IPv4 subnet contains 16 addresses.
An offset counts from the first address, which has offset zero.

- In `open` mode, programs have a direct route to the internet.
- In `public` mode, the gate limits ports and checks addresses.
- In `allowlist` mode, the gate checks a name and port against rules before the address check.

In the last two modes, the main container has only an internal network.
The gate connects this network to the external bridge `mindhead-out` through an HTTP proxy.
A program without proxy support has no direct route to the internet.
Podman can send DNS queries outside the network unless the controller disables this function.
The Docker mode `isolated` removes the IPv4 address of the host from the bridge.

The gate sets up a route for programs that use the proxy.
The proxy variables give clients an address such as `http://10.213.0.2:3128`.
The variables `NO_PROXY` and `no_proxy` exclude loopback addresses and the name `localhost`.
The nested engine shares the network namespace of the main container.

A network label records the intended subnet.
The engine report gives the actual properties.
A network with the correct name and a different route can bypass the gate.
A change to the allowlist can also interrupt access if a replacement gate fails.

### Name and port checks

Each rule contains a name with an optional port after a colon.
A match with one rule suffices for the name and port check.

- `example.org` selects that name on ports `80` and `443`.
- `*.example.org` selects names such as `a.b.example.org` on those ports.
- `api.example.org:8443` selects only that name on port `8443`.

### Address checks

A permitted name can resolve to an address on the host network.
DNS rebinding can give the proxy a public address first and a private address on a second query.
The proxy requests all answers together.
It connects directly to the first public address from that result.
Thus a change in DNS cannot redirect the connection after the check.

The exclusion tables separate special address ranges from public destinations.

- Local and private networks, loopback and link-local services such as cloud metadata
- Shared address space for network operators
- Documentation and network performance tests
- Multicast and reserved addresses
- Protocol functions and address translation

An IPv6 address can also represent an IPv4 destination.
A mapped address carries the IPv4 address in the last 32 bits.
The transition range `2002::/16` encodes an IPv4 address after the prefix.

### HTTP and tunnels

An ordinary request gives a full address such as `http://example.org/page`.
The proxy derives the destination from this address.
It replaces the client host header and removes proxy credentials.
The header `Connection: close` asks the destination to end the connection after the response.

A client can request a tunnel with `CONNECT example.org:443`.
The proxy opens the connection before it reports success.
The client and destination can exchange encrypted data without a decryption key in the gate.

## 5. Requirements

### Workspace network

- **EGR-1** For each new workspace network, the engine must create a bridge with a `/28` subnet from `10.213.0.0/16`.
- **EGR-2** For a new workspace in `open` mode, the controller must give direct network access without a gate.
- **EGR-3** In `public` and `allowlist` modes, the controller must request an internal network for a new workspace.
- **EGR-4** For an internal Podman network, the controller must disable name resolution with `--disable-dns`.
- **EGR-5** For an internal network on Docker version `27.1` or later, the controller must set the IPv4 gateway mode to `isolated`.
- **EGR-6** The controller must use subnet offset 3 for the main container and offset 2 for a gate.
- **EGR-7** Before gate startup, the controller must connect the gate to the workspace network and `mindhead-out`.
- **EGR-8** The proxy must listen on port `3128` at the gate address on the workspace network.
- **EGR-9** With a gate, the controller must set the proxy variables in the main container and the nested engine.
- **EGR-10** If there is a gate, the controller must set `NO_PROXY` and `no_proxy` to `localhost,127.0.0.1,::1`.
- **EGR-11** In `open` mode, the controller must not add proxy variables for the gate.

### Destination rules

- **EGR-12** In `public` mode, the proxy must accept any host name for the ports in the public port table.
- **EGR-13** In `public` mode, the proxy must refuse all other ports.
- **EGR-14** In `allowlist` mode, the controller must combine the four rule sources without duplicate rules.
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

The controller gets rules from four sources.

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
- **EGR-27** The proxy must refuse the IPv4 ranges in the IPv4 exclusion table.
- **EGR-28** The proxy must accept other valid IPv4 addresses at the address check.
- **EGR-29** For a mapped address of the form `::ffff:a.b.c.d`, the proxy must apply the IPv4 checks to `a.b.c.d`.
- **EGR-30** The proxy must refuse the ranges in the IPv6 exclusion table.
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

### Network reuse and gate replacement

- **EGR-41** Before network reuse, the controller must compare the actual network properties with the expected properties in the table.
- **EGR-42** If any property differs or lacks confirmation, the controller must refuse network reuse.
- **EGR-43** If gate replacement fails, the controller must notify the person of the failure and the status of network access.
- **EGR-44** After a failed gate replacement, the controller must not report `running` without a functional route through a gate.

| Property | Expected value |
| --- | --- |
| Network driver | `bridge` |
| Subnet | A `/28` in `10.213.0.0/16` that agrees with the subnet label |
| Workspace network | The workspace and project identifiers of the request |
| Internal mode | Off for `mindhead-out` and `open`, on for other workspace networks |
| Internal Podman network | DNS off |
| Internal Docker network from version `27.1` | IPv4 gateway mode `isolated` |

## 6. Verification

### Networks

- **EGR-1 to EGR-3, EGR-6 to EGR-11** Create a workspace with a nested engine in each mode.
  Examine the networks and record the order of gate operations.
  Expect separate bridges with subnets from EGR-1 and the main container at offset 3.
  In `open` mode, expect direct access without a gate or gate proxy variables.

  In both other modes, expect an internal bridge and a gate at offset 2.
  Expect both network connections from EGR-7 before gate startup.
  Check the proxy listener on the internal address at port `3128`.

  Read the environments of the main container and nested engine.
  Expect all four proxy variables to name that HTTP listener.
  Expect both exclusions in EGR-10 to equal `localhost,127.0.0.1,::1`.
- **EGR-4, EGR-5** Record internal network creation on Podman and Docker `27.1` or later.
  Expect `--disable-dns` on Podman and IPv4 gateway mode `isolated` on Docker.
- **EGR-41, EGR-42** Request reuse of a valid network for each row of the property table.
  Expect inspection before reuse.
  Repeat with each applicable property different and then absent from the actual report.
  Keep the subnet label unchanged.
  Expect refusal each time.
- **EGR-43, EGR-44** Change the allowlist of a workspace in state `running`.
  Force replacement gate startup to fail.
  Expect a notice with the failure and access status.
  If the controller reports `running`, request a permitted destination through the gate.
  Expect success.

### Rules

Use a resolver that records calls and returns a public address.
Record each connection attempt without external traffic.

- **EGR-12, EGR-13** In `public` mode, request each port from `1` to `65535` for two different names.
  Expect connection attempts only for the ports in the public port table.
- **EGR-14** Put a distinct rule and a common rule in each source.
  Start a workspace in `allowlist` mode.
  Expect five distinct rules and no duplicates at the gate.
- **EGR-15 to EGR-21** Use only the three example rules from section 4.
  Request each destination in the table.
  Expect one resolver call for each match and `403` without a resolver call for each refusal.

| Name | Match on ports | Refusal on ports |
| --- | --- | --- |
| `EXAMPLE.ORG.` | `80`, `443` | `8443` |
| `a.b.example.org` | `80`, `443` | `8443` |
| `api.example.org` | `80`, `443`, `8443` | `8444` |
| `badexample.org` | None | `80`, `443` |

Repeat with only the exact rule `example.org`.
Expect refusal for `a.example.org:80`.
Repeat with only the wildcard rule.
Expect refusal for `example.org:80`.
Repeat with only the rule for port `8443`.
Expect refusal for `api.example.org:443` and `a.api.example.org:8443`.

### Addresses

- **EGR-22, EGR-24** For a permitted name, request a connection.
  Return `10.0.0.1` before two distinct public addresses.
  Prepare a private address for a second query.
  Expect one query for all addresses and a connection attempt to the first public address.
- **EGR-23, EGR-25, EGR-26** In `public` mode, request `127.0.0.1:80`.
  Expect no resolver call and status `403`.
  Repeat with a public numeric address.
  Expect a connection attempt without a resolver call.

  Repeat with a name that resolves only to private addresses.
  Expect `403` again.

  Check all `403` records from the rule and address procedures for the destination and reason.
- **EGR-27 to EGR-32** Request a permitted name for each trial.
  Return each boundary address of each exclusion range as the sole resolver result.
  Include `2002::/16` and an invalid result such as `999.0.0.1`.
  Expect refusal each time.
  Try each adjacent valid IPv4 address outside all exclusions.
  Expect acceptance.

  Repeat the IPv4 cases in mapped form.
  Expect identical decisions.

### HTTP

- **EGR-33 to EGR-35** Send separate requests with the targets below.
  Expect `400` for each.
  - `GET /page`
  - `GET https://example.org/page`
  - `CONNECT example.org`
- **EGR-36, EGR-37** Request a tunnel to a permitted test service with a delay before connection success.
  Expect `200` only after success.
  Send encrypted data in each direction.
  Expect identical bytes at the opposite end without keys at the proxy.
- **EGR-38 to EGR-40** Send `GET http://example.org/page` with a different `Host` and a `Proxy-Authorization` header.
  Examine the request at the destination.
  Expect `Host: example.org` and `Connection: close`.
  Expect no `Proxy-Authorization`.

## 7. Open items

1. **The IPv6 ranges that the proxy refuses.**
   Which IPv6 ranges must the proxy refuse after it converts an address to a number?
   - Option A: only the ranges in EGR-30 and EGR-31.
   - Option B: the proxy applies the IPv4 checks to all mapped forms, and accepts other addresses only in `2000::/3`.
     It also refuses these ranges:
     - `2001::/32` for the Teredo transition mechanism
     - `2001:db8::/32` for documentation
     - `2002::/16` for the 6to4 transition mechanism.
   - Recommendation: option B. It refuses `2001:0db8::1` and `2::1`.
     The comparison of numbers also shows that `2001:db80::1` is not in the documentation range.
2. **The state after a failed gate replacement.**
   EGR-44 does not permit `running` without a functional route through a gate.
   Table 3 of Lifecycle has no transition from `running` for this failure, and LFC-7 and LFC-8 give no other shown state.
   - Option A: a gate replacement is a restart, and a failure gives `error`. Each change of the allowlist then stops the agent.
   - Option B: table 3 of Lifecycle gets a transition from `running` to `error`. LFC-32 of Lifecycle then stops the main container.
   - Option C: the state stays `running`, and the clients show the network failure separately. EGR-44 then needs a change.
   - Recommendation: option C. The agent keeps its work, and EGR-43 tells the person about the failure.
