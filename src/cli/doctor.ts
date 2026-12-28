/** What a host has, and with --deep whether nested containers really work there and really are contained. */

import { randomUUID } from "node:crypto";
import type { Host } from "../shared/types.ts";
import { auditContainer } from "../engine/audit.ts";
import type { Engine } from "../engine/engine.ts";
import { LABEL } from "../engine/engine.ts";
import { ensureCore, ensureNestedEngine } from "../engine/images.ts";
import { connect } from "../engine/probe.ts";
import { NESTED_API } from "../engine/spec.ts";
import { Store } from "../core/store.ts";

const mark = (ok: boolean) => (ok ? "ok  " : "FAIL");

export async function doctor(name: string | undefined, deep: boolean): Promise<void> {
  const store = new Store();
  const hosts = store.hosts.all().filter((h) => !name || h.name === name || h.id === name);
  store.close();
  if (!hosts.length) hosts.push({ id: "local", name: "This machine" });
  let ok = true;
  for (const host of hosts) ok = (await check(host as Host, deep)) && ok;
  if (!ok) process.exitCode = 1;
}

async function check(host: Host, deep: boolean): Promise<boolean> {
  console.log(`\n${host.name}`);
  let engine: Engine;
  try {
    engine = await connect(host);
  } catch (err) {
    console.log(`  FAIL  ${err instanceof Error ? err.message : err}`);
    return false;
  }
  const f = engine.facts;
  console.log(`  ok    ${f.engine} ${f.engineVersion}, ${f.rootless ? "rootless" : "rootful"}, cgroup ${f.cgroup}, on ${f.os} (${f.arch}, ${f.cpus} CPUs, ${Math.round(f.memoryBytes / 2 ** 30)} GB)`);
  console.log(`  ${mark(f.seccomp)}  system call filter (seccomp)`);
  console.log(`  ${f.userns ? "ok  " : "note"}  ${f.userns ? "container ids are not host ids" : "container ids are host ids; workspaces run as 59000, which is nobody's, and never as root"}`);
  console.log(`  ${f.kvm?.ok ? "ok    KVM should work" : "note  KVM unavailable: " + (f.kvm?.reason ?? "not probed")} (QEMU can always emulate)`);
  console.log(`  ${f.nesting.ok ? "ok  " : "note"}  nested containers ${f.nesting.ok ? "should work" : `won't work: ${f.nesting.reason}`}`);
  if (!deep) return f.seccomp;
  if (!f.nesting.ok) return false;
  return (await tryNesting(engine)) && f.seccomp;
}

async function tryNesting(engine: Engine): Promise<boolean> {
  const id = `mindhead-doctor-${randomUUID().slice(0, 8)}`;
  const labels = { [LABEL.managed]: "1", [LABEL.role]: "doctor" };
  const say = (line: string) => process.stdout.isTTY && process.stdout.write(`\r\x1b[K        ${line.slice(0, (process.stdout.columns || 80) - 10)}`);
  let ok = true;
  const report = (good: boolean, text: string) => {
    if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
    console.log(`  ${mark(good)}  ${text}`);
    ok &&= good;
  };
  try {
    const core = await ensureCore(engine, say);
    const nested = await ensureNestedEngine(engine, say);
    await engine.createNetwork(id, { internal: false, labels });
    const tmp = [{ type: "tmpfs", at: "/tmp" }, { type: "tmpfs", at: "/var/tmp" }, { type: "tmpfs", at: "/run" }] as const;
    for (const v of ["code", "store"]) await engine.ensureVolume(`${id}-${v}`, labels);
    await engine.create({ name: id, role: "workspace", image: core, command: ["sleep", "600"], labels, env: { DOCKER_HOST: NESTED_API }, mounts: [{ type: "volume", name: `${id}-code`, at: "/workspace" }, { type: "tmpfs", at: "/home/agent" }, ...tmp], network: { join: "network", name: id }, limits: { pids: 512 } });
    await engine.start(id);
    await engine.create({ name: `${id}-engine`, role: "engine", image: nested, command: ["tini", "--", "/usr/local/bin/mindhead-engine.sh"], labels, mounts: [{ type: "volume", name: `${id}-store`, at: "/storage" }, { type: "volume", name: `${id}-code`, at: "/workspace" }, ...tmp], network: { join: "container", name: id }, limits: { pids: 2048 } });
    await engine.start(`${id}-engine`);

    for (const [role, name] of [["workspace", id], ["engine", `${id}-engine`]] as const) {
      const bad = auditContainer(role, await engine.inspect(name)).filter((c) => !c.ok);
      report(!bad.length, bad.length ? `${role}: ${bad.map((c) => `${c.label} (${c.found})`).join("; ")}` : `the ${role} container has what it should have and nothing more`);
    }

    const inside = (script: string) => engine.exec(["exec", id, "sh", "-c", script], { allowFailure: true, timeoutMs: 120_000 });
    // An image out of nothing but a static shell, so that no registry is needed.
    const image = "mkdir -p /tmp/i && cd /tmp/i && cp /opt/mindhead/lib/glibc/* . && cp /bin/dash sh && printf 'FROM scratch\\nCOPY . /\\nCMD [\"/ld.so\",\"--library-path\",\"/\",\"/sh\"]\\n' > Containerfile && docker build -q -t t . ";
    const up = await inside("for i in $(seq 80); do curl -fsS -m 2 http://127.0.0.1:2375/_ping >/dev/null 2>&1 && exit 0; sleep 0.25; done; exit 1");
    report(up.code === 0, up.code === 0 ? "the nested engine answers" : `the nested engine doesn't start: ${await engine.logs(`${id}-engine`, 5)}`);
    if (up.code !== 0) return false;
    const built = await inside(image);
    report(built.code === 0, built.code === 0 ? "it builds an image" : `it can't build: ${built.stderr.trim().split("\n").at(-1)}`);
    const run = await inside("docker run --rm -v /workspace:/w t /ld.so --library-path / /sh -c 'echo from-inside > /w/proof; while read line; do echo $line; done < /proc/self/uid_map' && cat /workspace/proof");
    report(run.code === 0 && run.stdout.includes("from-inside"), run.code === 0 ? "it runs a container that shares /workspace" : `it can't run one: ${run.stderr.trim().split("\n").at(-1)}`);
    const hostRoot = run.stdout.split("\n").some((line) => /^\s*0\s+0\s/.test(line));
    report(run.code === 0 && !hostRoot, "root in a nested container is not root in its parent");
  } catch (err) {
    report(false, err instanceof Error ? err.message : String(err));
  } finally {
    await engine.remove(`${id}-engine`).catch(() => {});
    await engine.remove(id).catch(() => {});
    for (const v of ["code", "store"]) await engine.removeVolume(`${id}-${v}`).catch(() => {});
    await engine.removeNetwork(id).catch(() => {});
  }
  return ok;
}
