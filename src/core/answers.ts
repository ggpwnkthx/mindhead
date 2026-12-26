/**
 * Has a harness answer one question and end, in a container of its own.
 *
 * The question may hold a stranger's text that is written to take over whoever
 * reads it. So there is nothing in here to take: no code of the project, no
 * skills, no logins but the one for the model, and all of it in memory. There
 * is one way out, through a gate that knows the model's service and nothing
 * else. See SECURITY.md, "Public skills".
 */

import { auditContainer } from "../engine/audit.ts";
import { type Engine, LABEL } from "../engine/engine.ts";
import { addressIn, createGate, proxyEnv } from "../engine/gate.ts";
import { ensureCore } from "../engine/images.ts";
import type { Controller } from "./controller.ts";
import { answerArgv } from "./harnesses.ts";
import { Link } from "./link.ts";
import { quiet } from "./logins.ts";
import { fitted } from "./models.ts";

/** Whose logins it works with, and on which host. */
export interface Asked { id: string; projectId: string; hostId: string; harness: string; model?: string }

export interface AnswerRoom {
  /** What the harness printed. Rejects when it failed, with the last it said about that. */
  ask(question: string): Promise<string>;
  close(): Promise<void>;
}

/** More than any answer that counts, and no more is read. */
const MOST = 256 * 1024;
const names = (id: string) => ({ main: `mindhead-assess-${id}`, gate: `mindhead-assess-${id}-gate`, network: `mindhead-assess-${id}` });

export async function clearAnswerRoom(engine: Engine, id: string): Promise<void> {
  const n = names(id);
  await engine.remove(n.main).catch(() => {});
  await engine.remove(n.gate).catch(() => {});
  await engine.removeNetwork(n.network).catch(() => {});
}

export async function openAnswerRoom(app: Controller, p: Asked): Promise<AnswerRoom> {
  const engine = app.hosts.engine(p.hostId);
  const { h, model } = fitted(p);
  const argv = answerArgv(h, model);
  const { env, logins, hosts } = app.logins.forAnswer(p);
  if (!hosts.length) throw new Error(`${h.name} doesn't say where its models are`);
  // Not the project's image: that one may have the project's things in it.
  const { tag: image } = await app.versions.image(engine, p.hostId, h, {});
  const core = await ensureCore(engine);
  const n = names(p.id);
  const labels = { [LABEL.managed]: "1", [LABEL.assessment]: p.id };
  let link: Link | undefined;
  const close = async () => { link?.close(); await clearAnswerRoom(engine, p.id); };
  try {
    const subnet = await engine.createNetwork(n.network, { internal: true, labels });
    const gateIp = addressIn(subnet, 2);
    await createGate(engine, { name: n.gate, network: n.network, ip: gateIp, image: core, labels, policy: { mode: "allowlist", allow: hosts } });
    await engine.create({
      name: n.main, role: "room", image, hostname: "assessor",
      labels: { ...labels, [LABEL.role]: "room" },
      command: ["/opt/mindhead/lib/init.sh"],
      env: { MINDHEAD_SPEC: JSON.stringify({ id: p.id, name: "assessor", seed: h.seed ?? {} }), ...proxyEnv(gateIp) },
      mounts: ["/home/agent", "/workspace", "/tmp", "/var/tmp", "/run"].map((path) => ({ type: "tmpfs", at: path, sizeMb: path === "/home/agent" ? 1024 : 256 })),
      network: { join: "network", name: n.network, ip: addressIn(subnet, 3) },
      limits: { pids: 512, memoryMb: 3072 },
    });
    await engine.start(n.main);
    const failed = [...auditContainer("workspace", await engine.inspect(n.main)), ...auditContainer("egress", await engine.inspect(n.gate))].filter((c) => !c.ok);
    if (failed.length) throw new Error(`the isolation check failed: ${failed.map((c) => c.label).join("; ")}`);
    link = new Link(engine, n.main, quiet);
    await link.waitUp();
    await link.call("login.put", { by: app.logins.store.by, logins });
  } catch (err) {
    await close();
    throw err;
  }
  const inside = link;
  const read = async (path: string) => Buffer.from((await inside.call<{ data: string }>("fs.read", { path })).data, "base64").toString("utf8");
  return {
    close,
    async ask(question) {
      // As text in one plain file: under its own names, a file of the skill could be one that the harness takes for instructions.
      await inside.call("fs.write", { path: "question.txt", data: Buffer.from(question).toString("base64") });
      const script = `${h.before ? `{ ${h.before}\n} </dev/null >/dev/null 2>&1\n` : ""}set -o pipefail\n"$@" <question.txt 2> >(tail -c 4000 >problem.txt) | head -c ${MOST} >answer.txt`;
      await inside.call("term.open", { id: "answer", kind: "shell", title: "Answer", argv: ["bash", "-c", script, h.id, ...argv], env: { ...h.env, ...h.answer!.env, ...env } });
      for (;;) {
        await Bun.sleep(500);
        // A link that breaks comes back by itself; how long that may take is up to whoever waits.
        const now = await inside.call<{ running: boolean; exitCode?: number }>("term.state", { id: "answer" }).catch(() => undefined);
        if (!now || now.running) continue;
        const said = await read("answer.txt");
        if (now.exitCode === 0) return said;
        const why = [await read("problem.txt").catch(() => ""), said].map((s) => s.trim()).find(Boolean);
        throw new Error(`${h.name} ended with exit code ${now.exitCode ?? "unknown"}${why ? `: ${why.slice(-600)}` : ""}`);
      }
    },
  };
}
