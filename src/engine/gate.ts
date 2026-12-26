/**
 * Makes the container that is the only way out of an internal network. What it
 * lets through is guest/egress.ts, which runs in it.
 */

import { GATE_PORT } from "../guest/egress.ts";
import type { EgressPolicy } from "../shared/types.ts";
import { type Engine, LABEL } from "./engine.ts";

const OUT_NETWORK = "mindhead-out";

/** `ip` is its address on `network`, which has to be an internal one. */
export async function createGate(engine: Engine, p: { name: string; network: string; ip: string; image: string; labels: Record<string, string>; policy: EgressPolicy }): Promise<void> {
  if (!(await engine.networkSubnet(OUT_NETWORK))) await engine.createNetwork(OUT_NETWORK, { internal: false, labels: { [LABEL.role]: "egress" } }).catch(async (err) => {
    // Somebody else's gate was first.
    if (!(await engine.networkSubnet(OUT_NETWORK))) throw err;
  });
  await engine.create({
    name: p.name,
    role: "egress",
    image: p.image,
    command: ["/opt/mindhead/lib/compat.sh", "tini", "--", "/opt/mindhead/bin/mindhead", "gate"],
    labels: { ...p.labels, [LABEL.role]: "egress" },
    env: { MINDHEAD_EGRESS: JSON.stringify(p.policy), MINDHEAD_GATE_IP: p.ip },
    mounts: [{ type: "tmpfs", at: "/tmp", sizeMb: 16 }],
    network: { join: "network", name: p.network, ip: p.ip },
    limits: { pids: 128, memoryMb: 256 },
  });
  await engine.exec(["network", "connect", OUT_NETWORK, p.name], { timeoutMs: 30_000 });
  await engine.start(p.name);
}

/** The settings that send a container's programs through it. Without a gate there are none. */
export function proxyEnv(gateIp: string | undefined): Record<string, string> {
  if (!gateIp) return {};
  const url = `http://${gateIp}:${GATE_PORT}`;
  const none = "localhost,127.0.0.1,::1";
  return { HTTP_PROXY: url, HTTPS_PROXY: url, http_proxy: url, https_proxy: url, NO_PROXY: none, no_proxy: none, NODE_USE_ENV_PROXY: "1" };
}

/** An address on a network, by the prefix that `createNetwork` gives back. */
export const addressIn = (subnet: string, n: number): string => subnet.replace(/\d+$/, (last) => String(Number(last) + n));
