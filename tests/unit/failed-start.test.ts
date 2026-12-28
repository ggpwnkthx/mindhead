/** A start that fails says what failed, how long was waited, how the container stands and what else was starting. */

import { afterEach, beforeEach, expect, test } from "bun:test";
import type { ProjectConfig, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { lastLines, stateOf, took } from "../../src/core/starts.ts";
import { Engine } from "../../src/engine/engine.ts";
import { pressure } from "../../src/engine/probe.ts";
import { LocalTransport } from "../../src/engine/transport.ts";
import { engineUp } from "../../src/guest/engine.ts";

const { Controller } = await import("../../src/core/controller.ts");

const HOUR = 60 * 60_000;
const project: ProjectConfig = { id: "p00000", name: "shop", source: "/nowhere", defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: true, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
const config: WorkspaceConfig = { id: "w11111", name: "api", projectId: project.id, hostId: "local", harness: "claude", branch: "mindhead/api", base: "0".repeat(40), nested: true, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1 };
const box = "mindhead-w11111-engine";
const RUNNING = { State: { Status: "running", Running: true, ExitCode: 0 }, RestartCount: 0 };

let app: ControllerType;
/** What stands in for the engine; a test puts its own in here. */
let own: Record<string, (...args: any[]) => unknown>;
/** The same for calls over the link, by method. */
let calls: Record<string, (p: any) => unknown>;
let waitUp: () => Promise<void>;
let clock: number;
let printed: string[];
const log = console.log;

const ws = () => app.workspaces as any;
const live = (id = config.id) => ws().live.get(id);
/** Starts it, and gives back what became its detail. */
async function fails(): Promise<string> {
  const said = await app.workspaces.start(config.id).then(() => "it started", (err) => err.message as string);
  expect(app.workspaces.get(config.id)).toMatchObject({ state: "error", detail: said });
  return said;
}
const failedStep = () => app.workspaces.get(config.id).progress!.steps.find((s) => s.state === "failed")?.id;
const host = () => app.hosts.all().find((h) => h.id === "local")!;

beforeEach(() => {
  app = new Controller();
  app.changed = () => {};
  clock = 1000;
  printed = [];
  console.log = (line: string) => void printed.push(line);
  app.workspaces.now = () => clock;
  app.workspaces.explainMs = 50;
  app.store.projects.put(project);
  app.store.workspaces.put(config);
  // Two more that are starting there, one that runs, and one that starts elsewhere.
  for (const [id, hostId, state] of [["w22222", "local", "creating"], ["w33333", "local", "creating"], ["w44444", "local", "running"], ["w55555", "far", "creating"]] as const) {
    app.store.workspaces.put({ ...config, id, name: id, hostId });
    ws().live.set(id, { state, agent: { state: "none", since: 1 }, terminals: [], ports: [] });
  }
  ws().live.set(config.id, { state: "stopped", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
  own = { networkSubnet: async () => "10.0.0.0", inspect: async () => RUNNING, output: async () => "" };
  const engine = new Proxy({} as any, { get: (_t, name: string) => {
    if (name === "then") return undefined;
    if (name === "facts") return { nesting: { ok: true }, userns: false, cpus: 8, volumes: "/volumes" };
    if (name === "transport") return { exec: async () => own.sh?.() ?? { stdout: "load=12.5\nmemory=2097152\nvolumes=10485760\n" } };
    return async (...args: any[]) => own[name]?.(...args);
  } });
  (app.hosts as any).engine = () => engine;
  app.versions.image = async () => ({ tag: "image" }) as any;
  app.logins.give = async () => {};
  app.skills.give = (async () => {}) as any;
  ws().syncRepo = async () => "repo";
  ws().audit = async () => ({ ok: true });
  waitUp = async () => {};
  calls = { "engine.wait": () => true };
  ws().connect = (w: WorkspaceConfig) => (live(w.id).link = { hello: { ready: false, started: 1 }, close() {}, waitUp: () => waitUp(), call: async (method: string, p: any) => calls[method]?.(p) });
});
afterEach(() => {
  console.log = log;
  app.workspaces.closeAll();
  for (const c of [app.store.workspaces, app.store.projects]) for (const x of c.all()) c.delete(x.id);
  app.store.close();
});

test("an engine whose container exited without a word: the code, the time and what else was starting", async () => {
  own.inspect = async (name) => (name === box ? { State: { Status: "exited", Running: false, ExitCode: 1 } } : RUNNING);
  calls["engine.wait"] = (p) => { expect(p).toEqual({ details: true }); clock += 30_000; return { up: false, open: false, error: "Unable to connect", ms: 30_000 }; };
  expect(await fails()).toBe(`the nested container engine didn't start: its container exited with code 1
Step: Start the container engine. Waited: 30 s.
Error: engine.wait answered false
Container ${box} exited with code 1.
Seen from the workspace: nothing listened on the engine's port, for 30 s. Its last try: Unable to connect
At that moment on This machine: 3 workspaces starting, with this one, load 12.5 on 8 CPUs, 2.0 GB of memory free, 10.0 GB free for volumes.
It gave no output on stdout or stderr.`);
  expect(failedStep()).toBe("engine");
  expect(printed).toEqual([`failed to start api (w11111): on This machine, at "Start the container engine", the nested container engine didn't start: its container exited with code 1`]);
  expect(app.workspaces.failed.all()).toMatchObject([{ hostId: "local", workspaceId: "w11111", workspaceName: "api", step: "engine", reason: "the nested container engine didn't start: its container exited with code 1" }]);
});

test("an engine that still runs is slow and not dead, and a call that timed out is told from a no", async () => {
  own.output = async () => "\x1b[31mlevel=info\x1b[0m starting";
  calls["engine.wait"] = () => { clock += 60_000; throw new Error("engine.wait timed out after 60s"); };
  const said = await fails();
  expect(said).toStartWith("the nested container engine didn't start: still starting after 60 s\n");
  expect(said).toContain("Error: engine.wait timed out after 60s\n");
  expect(said).toContain(`Container ${box} is running.`);
  expect(said).toEndWith("Its last output:\nlevel=info starting");
});

test("a workspace of an older image answers a plain boolean", async () => {
  calls["engine.wait"] = () => false;
  const said = await fails();
  expect(said).toContain("Error: engine.wait answered false\n");
  expect(said).toContain("The workspace doesn't say what it saw (its image is an older one).");
  // And yes is yes, in both ways.
  for (const answer of [true, { up: true, open: true, ms: 5 }]) {
    let asked = false;
    calls["engine.wait"] = () => { asked = true; return answer; };
    calls["repo.init"] = () => { expect(asked).toBe(false); };
    ws().launch = async () => {};
    await app.workspaces.start(config.id);
    expect([asked, app.workspaces.get(config.id).state]).toEqual([true, "running"]);
    app.store.workspaces.put(config);
  }
});

test("a diagnosis that throws or hangs doesn't hide the error or hold it up", async () => {
  calls["repo.init"] = () => { throw new Error("fatal: bad object"); };
  const broken = () => { throw new Error("the host is on fire"); };
  for (const how of [broken, () => new Promise(() => {})]) {
    Object.assign(own, { inspect: how, output: how, sh: how });
    const said = await Promise.race([fails(), Bun.sleep(2000).then(() => "it hangs")]);
    expect(said).toStartWith("the code couldn't be checked out: fatal: bad object\nStep: Check out the code.");
    expect(said).toContain("is in a state the host's engine didn't tell");
    expect(said).toContain("3 workspaces starting, with this one.\nIts output couldn't be read.");
    expect(said).not.toContain("on fire");
    expect(failedStep()).toBe("checkout");
  }
  // Even the part that has no reason to fail.
  ws().starting = broken;
  expect(await app.workspaces.start(config.id).catch((err) => err.message)).toContain("fatal: bad object");
});

test("a workspace that doesn't answer: how its container stands", async () => {
  waitUp = async () => { clock += 40_000; throw new Error("the workspace didn't answer within 40s"); };
  own.inspect = async () => ({ State: { Status: "exited", ExitCode: 137, OOMKilled: true } });
  expect(await fails()).toStartWith("the workspace didn't answer: its container was killed because it ran out of memory (OOM)\nStep: Create the containers. Waited: 40 s.\n");
  own.inspect = async () => undefined;
  const said = await fails();
  expect(said).toStartWith("the workspace didn't answer: its container is missing\n");
  expect(said).not.toContain("output");
  own.inspect = async () => RUNNING;
  expect(await fails()).toStartWith("the workspace didn't answer: still starting after 40 s\n");
});

test("an isolation check that fails is still said first, with the container it is about", async () => {
  let n = 0;
  ws().audit = async () => (n++ ? { ok: false, containers: [{ name: "mindhead-w11111", role: "workspace", checks: [{ ok: true }] }, { name: box, role: "engine", checks: [{ id: "caps", label: "Has no extra privileges", ok: false, found: "CAP_SYS_ADMIN" }] }] } : { ok: true });
  const said = await fails();
  expect(said).toStartWith("the isolation check failed, so no agent was started: engine: Has no extra privileges (CAP_SYS_ADMIN)\n");
  expect(said).toContain(`Container ${box} is running.`);
});

test("a setup command that doesn't end fails nothing: the log says so, and the agent starts beside it", async () => {
  app.store.projects.put({ ...project, setup: "make" });
  calls["term.open"] = (p) => {
    live().terminals = [...live().terminals, { id: p.id, kind: p.kind, running: true }];
    // It counts as starting until then, although its state is "running".
    if (p.kind === "setup") { expect(host().starting).toBe(3); setTimeout(() => { clock += app.workspaces.setupMs; }, 5); }
    return live().terminals.at(-1);
  };
  const logs = new Set<string>();
  const update = ws().update.bind(ws());
  ws().update = (id: string, patch: any) => { if (patch.progress) logs.add(patch.progress.log); update(id, patch); };
  await app.workspaces.start(config.id);
  expect([...logs].at(-1)).toEndWith("The setup command is still running after 15 min; the agent starts beside it.\n");
  expect(live().terminals.map((t: any) => [t.kind, t.running])).toEqual([["setup", true], ["agent", true]]);
  expect(app.workspaces.get(config.id).state).toBe("running");
  expect(host()).toMatchObject({ starting: 2, startsFailed: 0 });
});

test("a setup command that can't be run at all still fails the start", async () => {
  app.store.projects.put({ ...project, setup: "make" });
  calls["term.open"] = () => { throw new Error("term.open timed out after 60s"); };
  expect(await fails()).toStartWith("the setup command couldn't be run: term.open timed out after 60s\nStep: Run the setup command.");
  expect(failedStep()).toBe("setup");
});

test("a start that is called off while the host is asked isn't a failure", async () => {
  const asked = Promise.withResolvers<void>();
  app.workspaces.explainMs = 60_000;
  own.inspect = () => { asked.resolve(); return new Promise(() => {}); };
  calls["engine.wait"] = () => false;
  const up = app.workspaces.start(config.id).catch((err) => err.message);
  await asked.promise;
  await app.workspaces.stop(config.id);
  expect(await up).toBe("api's start was called off: it is to be stopped");
  expect([app.workspaces.get(config.id).state, host().startsFailed]).toEqual(["stopped", 0]);
});

test("a host says how many are starting there, and how many failed in the last hour", async () => {
  expect(host()).toMatchObject({ starting: 2, startsFailed: 0 });
  // Any failure counts, not only one that was waited for.
  app.versions.image = async () => { throw new Error("no network"); };
  expect(await fails()).toBe("no network");
  expect(host()).toMatchObject({ starting: 2, startsFailed: 1 });
  const one = { hostId: "local", workspaceId: "w1", workspaceName: "w1", step: "images", reason: "x" } as const;
  app.workspaces.failed.add({ ...one, at: Date.now() - HOUR - 1000 });
  app.workspaces.failed.add({ ...one, at: Date.now() - HOUR + 60_000 });
  app.workspaces.failed.add({ ...one, at: Date.now(), hostId: "far" });
  expect(host().startsFailed).toBe(2);
  expect(app.workspaces.failed.lastHour("local", Date.now() + 2 * HOUR)).toBe(0);
  for (let i = 0; i < 300; i++) app.workspaces.failed.add({ ...one, at: Date.now() });
  expect(app.workspaces.failed.all()).toHaveLength(200);
});

test("an orchestrator reads both numbers in mindhead status", async () => {
  const lead = app.store.workspaces.put({ ...config, id: "w00000", name: "lead", role: "orchestrator" });
  ws().live.set(lead.id, { state: "running", agent: { state: "none", since: 1 }, terminals: [], ports: [] });
  app.workspaces.failed.add({ at: Date.now(), hostId: "local", workspaceId: "w1", workspaceName: "w1", reason: "x" });
  const { agents } = await app.agents.handle(lead.id, "status", {}) as any;
  expect(agents.hosts).toMatchObject([{ name: "This machine", startingThere: 2, startsFailedLastHour: 1 }]);
});

test("the states an engine tells", () => {
  const text = (State: object, RestartCount = 0) => stateOf({ State, RestartCount }).text;
  expect(text({ Status: "restarting", Restarting: true, Running: true, ExitCode: 1 }, 4)).toBe("is restarting after it exited with code 1, restarted 4 times");
  // Between two ends it looks fine for a moment.
  expect(stateOf({ State: { Status: "running", Running: true, ExitCode: 0 }, RestartCount: 1 })).toEqual({ well: false, text: "keeps ending: it runs right now, restarted 1 time" });
  expect(text({ Status: "created", ExitCode: 0 })).toBe("isn't running (created)");
  expect(text({ Status: "exited", ExitCode: 127, Error: "exec: not found" })).toBe("exited with code 127 (exec: not found)");
  expect([400, 9960, 60_000, 900_000].map(took)).toEqual(["0.4 s", "10 s", "60 s", "15 min"]);
});

test("only the end of a long output is kept", () => {
  const lines = lastLines(Array.from({ length: 100 }, (_, i) => `line ${i}`).join("\n")).split("\n");
  expect([lines.length, lines[0], lines.at(-1)]).toEqual([40, "line 60", "line 99"]);
  expect(lastLines(Array(100).fill("x".repeat(1000)).join("\n")).length).toBeLessThan(6100);
});

test("what a host tells about itself, and what it doesn't", async () => {
  const of = (volumes?: string) => pressure(new Engine(new LocalTransport(), "docker", { volumes } as any), 5000);
  const here = await of("/");
  if (process.platform === "linux") for (const n of [here.load, here.memoryFree, here.volumesFree]) expect(n).toBeGreaterThanOrEqual(0);
  expect((await of("/not/there")).volumesFree).toBeUndefined();
  expect((await of()).volumesFree).toBeUndefined();
});

test("in the workspace: nobody listens, a wrong answer, and a right one", async () => {
  let status = 500;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("", { status }) });
  const url = `http://127.0.0.1:${server.port}/_ping`;
  try {
    expect(await engineUp(url, 20)).toMatchObject({ up: false, open: true, error: "it answered with 500" });
    status = 200;
    expect(await engineUp(url, 1000)).toMatchObject({ up: true, open: true });
  } finally {
    await server.stop(true);
  }
  const nobody = await engineUp(url, 20);
  expect(nobody).toMatchObject({ up: false, open: false });
  expect(nobody.error).toBeTruthy();
});

test("status forecasts acceleration per host for either KVM setting", async () => {
  const local = host();
  const status = async () => (await app.agents.handle(config.id, "status", {}) as any).agents.hosts[0];
  const lead = app.store.workspaces.put({ ...config, role: "orchestrator" });
  expect((await status()).virtualMachines).toBeUndefined();
  app.store.workspaces.put({ ...lead, vms: "kvm" });
  expect((await status()).virtualMachines).toContain("hasn't probed");
  app.hosts.all = () => [{ ...local, facts: { ...local.facts!, kvm: { ok: true } } }];
  expect((await status()).virtualMachines).toContain("accelerated");
  app.store.workspaces.put(lead);
  app.store.projects.put({ ...project, defaults: { ...project.defaults, vms: "kvm" } });
  app.hosts.all = () => [{ ...local, facts: { ...local.facts!, kvm: { ok: false, reason: "not visible" } } }];
  expect((await status()).virtualMachines).toContain("not visible");
});

test("VM startup only retries device refusal, check-kvm exit 3 or failed isolation", async () => {
  const created: any[] = [];
  const granted = { ok: true, gid: 108 };
  const engine = {
    facts: { kvm: granted, rootless: true }, name: "podman",
    inspect: async () => ({ ...RUNNING, Id: "main" }),
    create: async (spec: any) => { created.push(spec); },
    start: async () => {}, remove: async () => {},
    exec: async (args: string[], opts: any) => {
      if (args.includes("check-kvm")) {
        expect(opts.timeoutMs).toBeGreaterThan(30000);
        return { code: exit, stderr: "device denied\nextra details" };
      }
      return { code: 0, stderr: "", stdout: "21b6 1:3 /dev/null" };
    },
  };
  const start = () => ws().startVm(engine, { ...config, vms: "kvm" }, "image", {}, undefined, new AbortController().signal);
  let exit = 3;
  expect(await start()).toEqual({ ok: false, reason: "device denied" });
  expect(created.map(s => s.kvm)).toEqual([true, false]);
  expect(JSON.parse(created[0].labels["mindhead.kvm"])).toEqual(granted);
  expect(JSON.parse(created[1].labels["mindhead.kvm"])).toEqual({ ok: false, reason: "device denied" });
  created.length = 0;
  exit = 1;
  await expect(start()).rejects.toThrow("device denied");
  expect(created).toHaveLength(1);
  exit = 0;
  expect((await start()).reason).toContain("isolation");
  engine.create = async s => { if (s.kvm) throw new Error("podman create --pull failed (exit 125): Error: stat /dev/kvm"); };
  expect(await start()).toEqual({ ok: false, reason: "the container engine refused /dev/kvm" });
  engine.create = async () => { throw new Error("no space"); };
  await expect(start()).rejects.toThrow("no space");
});

test("adoption uses the VM label, and a stopped VM is down in both views", async () => {
  const workspace = { ...config, vms: "kvm", kvm: { ok: false, reason: "previous start" } };
  const labels = ws().mainSpec(workspace, project, {}, "image", {}, "repo", undefined, "ip").labels;
  expect(JSON.parse(labels["mindhead.config"]).workspace.kvm).toBeUndefined();
  const grant = { ok: true, gid: 108 } as const;
  app.store.workspaces.delete(config.id);
  own.list = () => [
    { name: "mindhead-w11111", running: false, labels: { ...labels, "mindhead.workspace": config.id } },
    { name: "mindhead-w11111-vm", running: false, labels: { "mindhead.role": "vm", "mindhead.workspace": config.id, "mindhead.kvm": JSON.stringify(grant) } },
  ];
  await app.workspaces.reconcile("local", app.hosts.engine("local"));
  expect(app.workspaces.config(config.id).kvm).toEqual(grant);
  delete ws().audit;
  live().state = "running";
  own.inspect = () => ({
    ...RUNNING, Config: { User: "59000:59000" },
    HostConfig: { Privileged: false, ReadonlyRootfs: true, CapDrop: ["ALL"], SecurityOpt: ["no-new-privileges", "seccomp={}"], GroupAdd: ["108"],
      Devices: [{ PathOnHost: "/dev/kvm", PathInContainer: "/dev/kvm" }], NetworkMode: "container:mindhead-w11111" },
    Mounts: [{ Type: "volume", Name: "mindhead-w11111-code", Destination: "/workspace" }],
  });
  own.exec = () => ({ code: 0, stdout: "21b6 1:3 /dev/null\n21b0 a:e8 /dev/kvm\n" });
  expect((await app.workspaces.audit(config.id, ["vm"])).ok).toBe(true);
  own.inspect = () => ({ State: { Running: false } });
  expect(await app.agents.handle(config.id, "status", {})).toMatchObject({ virtualMachines: expect.stringContaining("down") });
  const report = await app.workspaces.audit(config.id, ["vm"]);
  expect(report.containers[0]!.checks).toContainEqual(expect.objectContaining({ id: "running", ok: false }));
  expect(app.workspaces.get(config.id).vmDown).toBe(true);
  expect(await app.agents.handle(config.id, "status", {})).toMatchObject({ virtualMachines: expect.stringContaining("down") });
});

test("a VM service error names the step and container without falling back", async () => {
  app.store.workspaces.put({ ...config, vms: "kvm" });
  own.hasImage = () => true;
  own.exec = () => ({ code: 2, stderr: "service took too long" });
  const error = await fails();
  expect(failedStep()).toBe("containers");
  expect(error).toContain("VM container didn't start");
  expect(error).toContain("mindhead-w11111-vm");
  expect(error).toContain("service took too long");
});

test("an absent or unrecognised workspace label means no VM label option even on SELinux", async () => {
  delete ws().audit;
  for (const ProcessLabel of [undefined, "", "u:r:t:s0", "u:r:t:s0:c1,disable"]) {
    let options: string[] = [];
    let created = false;
    const engine = {
      facts: { selinux: true },
      inspect: async () => ({ ...RUNNING, ProcessLabel, HostConfig: { SecurityOpt: options } }),
      create: async (spec: any) => { created = true; expect(spec.level).toBeUndefined(); },
      start: async () => {},
      exec: async () => ({ code: 0, stderr: "", stdout: "21b6 1:3 /dev/null" }),
    };
    app.hosts.engine = () => engine as any;
    await ws().startVm(engine, { ...config, vms: "emulated" }, "image", {}, undefined, new AbortController().signal);
    expect(created).toBe(true);
    const label = async () => (await app.workspaces.audit(config.id, ["workspace", "vm"])).containers[1]!.checks.find(c => c.id === "label")!;
    expect((await label()).ok).toBe(true);
    options = ["label=level:s0:c1,c2"];
    expect((await label()).ok).toBe(false);
  }
});

test("an older supervisor or an empty scan triggers exec and one retry, preserving any unexpected nodes", async () => {
  delete ws().audit;
  const clean = { code: 0, stdout: "21b6 1:3 /dev/null\n" };
  for (const [name, rootless] of [["docker", false], ["podman", false], ["podman", true]] as const) {
    const required = name === "podman" && rootless;
    for (const devices of [undefined, ""]) {
      live().link = { hello: { kernel: { devices } }, close() {} };
      const check = async (attempt: (n: number) => unknown) => {
        let tries = 0;
        app.hosts.engine = () => ({ name, facts: { rootless }, inspect: async () => RUNNING, exec: async () => attempt(++tries) }) as any;
        const report = await app.workspaces.audit(config.id, ["workspace"]);
        expect(tries).toBe(2);
        return report.containers[0]!.checks.find(c => c.id === "devices")!;
      };
      expect((await check(n => n === 1 ? { code: 1, stdout: "" } : clean)).ok).toBe(true);
      for (const [reason, attempt] of [
        ["timed out", () => { throw new Error("exec timed out"); }],
        ["could not run", () => { throw new Error("unreachable"); }],
        ["no scan output", () => ({ code: 0, stdout: "" })],
        ["code 127", () => ({ code: 127, stdout: "find not found", stderr: "" })],
      ] as const) {
        const result = await check(attempt);
        expect(result.ok).toBe(!required);
        expect(result.found).toContain(reason);
      }
      expect((await check(n => n === 1 ? { code: 1, stdout: "21b6 1:3 /tmp/hidden" } : clean)).ok).toBe(false);
    }
  }
});
