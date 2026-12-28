# Network access

Domain: Isolation
Identifier: EGR

## 1. Purpose

An agent can send project data to a remote service. The gate limits the destinations that the agent can reach.

## 2. Scope

This specification covers workspace networks, the proxy and the replacement of a gate.
For the audit, see ISO-21 to ISO-40 of Containers.
For access to the nested engine, see NST-2 to NST-6 of Nested engine.
For the default network mode of a project, see table 1 of Projects.
For the display of a network fault, see Client state.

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
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| package registry | The server that gives packages of the npm type and the numbers of their versions. |
| network fault | The condition of a `running` workspace that has no functional route through its gate. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |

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
The default mode of a new project is `public`.
This mode keeps an agent away from the local network, and programs that use the proxy operate.
The mode `allowlist` also limits the servers to which an agent can send data.
Each client offers this mode when a person makes a project, with a first set of destinations.
The mode `open` gives the most access, thus only a person can select it.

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

### The replacement of a gate

A gate gets its rules at its start. A change to the allowlist thus needs a new gate.
Two gates cannot have the same address on one network, and the proxy variables of the agent contain that address.
The new gate thus starts at a temporary address, and the old gate continues its work during this time.

The new gate is ready when it passes the audit and its proxy answers.
Then the old gate gives its address to the new gate, and the controller examines the proxy again.
Open tunnels end at this moment, and a program must connect again.
If a step fails, the old gate gets its address back and applies its old rules.

A gate can also fail at a different time. The workspace then has no route.
The agent keeps its work and can continue without a network, thus the state stays `running`.
The network fault is a separate condition, so that the person sees the two facts.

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

One IPv6 address has many text forms. For example, `2001:db8::1` and `2001:0db8:0::1` are the same address.
A comparison of texts can thus miss an address. The proxy converts each address to a number of 128 bits first.
All public IPv6 addresses are in `2000::/3`. The proxy refuses all other ranges, also those that get a use later.
In `2000::/3`, some ranges have a special use:

- `2001::/23` for protocol functions and tests, which includes the Teredo transition mechanism
- `2001:db8::/32` and `3fff::/20` for documentation
- `2002::/16` for the 6to4 transition mechanism.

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
- **EGR-6** The controller must use subnet offset 3 for the main container and offset 2 for the gate in use.
- **EGR-7** Before gate startup, the controller must connect the gate to the workspace network and `mindhead-out`.
- **EGR-8** The proxy must listen on port `3128` at the gate address on the workspace network.
- **EGR-9** With a gate, the controller must set the proxy variables in the main container and the nested engine.
- **EGR-10** If there is a gate, the controller must set `NO_PROXY` and `no_proxy` to `localhost,127.0.0.1,::1`.
- **EGR-11** In `open` mode, the controller must not add proxy variables for the gate.
- **EGR-45** The controller must use the mode `open` only after a person selected it for the project or the workspace.
- **EGR-46** When a person makes a project, each client must offer the mode `allowlist` with the harness and registry destinations.

The registry destinations are these:

| Packages | Destinations |
| --- | --- |
| Node | `registry.npmjs.org` |
| Python | `pypi.org`, `files.pythonhosted.org` |
| Rust | `index.crates.io`, `static.crates.io` |
| Go | `proxy.golang.org`, `sum.golang.org` |

If `build.registry` has a value, its host name takes the place of `registry.npmjs.org` in this table.
The person can remove each destination and add others.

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
- **EGR-47** Before the IPv6 checks, the proxy must convert each IPv6 address to a number.
- **EGR-29** For each address in `::ffff:0:0/96`, the proxy must apply the IPv4 checks to the last 32 bits.
- **EGR-30** The proxy must refuse each other IPv6 address that is not in `2000::/3`.
- **EGR-31** The proxy must refuse the ranges in the IPv6 exclusion table.
- **EGR-48** The proxy must accept all other addresses in `2000::/3` at the address check.
- **EGR-32** The proxy must refuse invalid addresses from the resolver.

| IPv6 exclusion |
| --- |
| `2001::/23` |
| `2001:db8::/32` |
| `2002::/16` |
| `3fff::/20` |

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
- **EGR-49** For a gate replacement, the controller must start the new gate at subnet offset 4 with the new rules.
- **EGR-50** Until the new gate passes the audit and its proxy answers, the controller must not change the old gate.
- **EGR-51** When the new gate is ready, the controller must move the address at offset 2 to the new gate.
- **EGR-52** The controller must remove the old gate only after the proxy of the new gate answers at offset 2.
- **EGR-53** If a step of the replacement fails or needs more than 30 seconds, the controller must stop the replacement.
- **EGR-54** After it stops a replacement, the controller must put the old gate with its old rules back at offset 2.
- **EGR-57** When the old gate answers at offset 2, the controller must remove the new gate that failed.
- **EGR-55** If the result of a step is not known, the controller must read the two gates before it removes one.
- **EGR-56** After an interruption of a gate replacement, the next controller must complete the replacement or apply EGR-54.
- **EGR-43** If gate replacement fails, the controller must notify the person of the failure and the rules in effect.
- **EGR-44** If a `running` workspace has no route through its gate, the controller must keep `running` and report a network fault.

ISO-25 to ISO-34 and ISO-40 of Containers give the audit of the new gate.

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
- **EGR-45, EGR-46** Make a project without a selection of a network mode.
  Expect a mode other than `open`.
  Make a project in the window and in the CLI.
  Expect an offer of `allowlist` with the harness destinations and each registry destination.
  Select `open`.
  Expect a new workspace of this project in that mode.
- **EGR-49 to EGR-52** Request one destination each second through the gate.
  Change the allowlist of the workspace, and hold back the first proxy answer of the new gate.
  Expect the new gate at offset 4 and the old gate at offset 2 during the delay.
  Release the answer.
  Expect the new gate at offset 2, the new rules and then the removal of the old gate.
- **EGR-43, EGR-53, EGR-54, EGR-57** Make each step of the replacement fail, in separate trials.
  Repeat with a delay of more than 30 seconds.
  Repeat with a new gate that fails its audit.
  Expect one gate at offset 2 with the old rules each time.
  Expect one notice with the failure and the rules in effect.
- **EGR-55, EGR-56** Set the test engine to lose the answer of each step in turn.
  Expect a read of the two gates before a removal.
  End the controller after each step in turn and start it again.
  Expect one gate at offset 2 with one complete set of rules.
- **EGR-44** Stop the gate of a workspace in state `running`, and prevent its start.
  Expect the state `running` and a network fault in each client.
  Start the gate again.
  Expect the end of the network fault.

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
  Include an invalid result such as `999.0.0.1`.
  Expect refusal each time.
  Return `::1`, `2::1`, `fc00::1`, `fe80::1`, `ff02::1` and `64:ff9b::a00:1`.
  Expect refusal each time.
  Try each adjacent valid IPv4 address outside all exclusions.
  Expect acceptance.

  Repeat the IPv4 cases in mapped form, for example with `::ffff:10.0.0.1` and `::ffff:a00:1`.
  Expect identical decisions.
- **EGR-47, EGR-48** Return `2001:0db8::1`, `2001:DB8:0:0::1` and `2001:0:0::1`.
  Expect refusal each time.
  Return `2001:db80::1` and `2001:200::1`.
  Expect a connection attempt to each address.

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
