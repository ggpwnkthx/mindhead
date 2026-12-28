/** SSH keys for agents: where they are kept, who may use them, and that real programs can, without ever seeing one. */

import { afterEach, expect, test } from "bun:test";
import { createPublicKey, verify } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { connect, createServer, type AddressInfo, type Server } from "node:net";
import { join } from "node:path";
import { sshKey } from "../../src/cli/ssh-keys.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { paths } from "../../src/core/paths.ts";
import { hostKeys, SshKeyFile } from "../../src/core/ssh-keys.ts";
import { allowed, startGate } from "../../src/guest/egress.ts";
import { SshAgent } from "../../src/guest/ssh-agent.ts";
import { withPart } from "../../src/guest/ssh-files.ts";
import { fingerprint, SshReader, sshString } from "../../src/shared/ssh-wire.ts";
import { tempDir } from "../home.ts";

const { Controller } = await import("../../src/core/controller.ts");

const HOST_KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl";
const HOST_PRINT = "SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU";

let app: ControllerType | undefined;
const open: { close(): unknown }[] = [];
const homes: string[] = [];
afterEach(() => {
  for (const s of open.splice(0)) s.close();
  for (const h of homes.splice(0)) rmSync(h, { recursive: true, force: true });
  if (!app) return;
  for (const c of [app.store.workspaces, app.store.projects, app.store.sshKeyUses, app.store.settings]) for (const x of c.all()) c.delete(x.id);
  app.store.hosts.put({ id: "local", name: "This machine" });
  app.store.close();
  app = undefined;
  rmSync(paths.sshKeysFile(), { force: true });
});

/** Two projects with a workspace each, whose supervisors' part is the real one, in a home of its own. */
function desk(mode: "open" | "public" | "allowlist" = "open") {
  app = new Controller();
  const a = app;
  const agents = new Map<string, { agent: SshAgent; home: string }>();
  for (const n of [1, 2]) {
    const egress = { mode, allow: ["mine.test"] };
    a.store.projects.put({ id: `p${n}`, name: `shop${n}`, source: "/x", defaultBranch: "main", publish: "ask", defaults: { host: "local", harness: "shell", nested: false, egress, limits: {} } } as any);
    a.store.workspaces.put({ id: `w${n}`, projectId: `p${n}`, name: `agent${n}`, hostId: "local", harness: "shell", nested: false, egress, limits: { pids: 1 }, image: "", createdAt: 1, branch: `mindhead/w${n}`, base: "0".repeat(40) } as any);
    const home = tempDir("mindhead-ssh-");
    homes.push(home);
    const agent = new SshAgent(home, { socket: join(home, "agent.sock"), proxied: mode !== "open" });
    open.push(agent.listen());
    agents.set(`w${n}`, { agent, home });
  }
  const regated: string[] = [];
  Object.assign(a.workspaces as any, {
    link: (id: string) => ({ hello: { sshKeys: true }, call: async (method: string, p: any) => { expect(method).toBe("ssh.put"); agents.get(id)!.agent.put(p.by, p.keys, async (what) => a.sshKeys.sign(id, what)); } }),
    get: (id: string) => ({ ...a.workspaces.config(id), state: "running", agent: { state: "idle", since: 1 }, terminals: [], ports: [] }),
    all: () => ["w1", "w2"].map((id) => a.workspaces.get(id)),
    regate: async (id: string) => void regated.push(id),
  });
  return { app: a, regated, home: (id: string) => agents.get(id)!.home, socket: (id: string) => agents.get(id)!.agent.socket };
}

/**
 * With the workspaces' own gates, on an engine that only writes down what is
 * asked of it. `broken` has what fails: the gate's container, or telling the
 * supervisor.
 */
function gated(mode: "public" | "allowlist" = "allowlist") {
  const d = desk(mode);
  const { app } = d;
  const broken = { gate: false, tell: false, state: "running", hello: { sshKeys: true } as object };
  const gates: string[][] = [];
  const engine = new Proxy({} as any, { get: (_t, name) => (name === "then" ? undefined : async (p: any) => {
    if (name === "networkSubnet") return "10.0.0.0";
    if (name === "logs") return "";
    if (name === "create") {
      if (broken.gate) throw new Error("no space left on device.");
      gates.push(JSON.parse(p.env.MINDHEAD_EGRESS).allow.filter((r: string) => r.startsWith("shop.test")));
    }
    return { code: 0, stdout: "" };
  }) });
  (app.hosts as any).engine = () => engine;
  const w = app.workspaces as any;
  const { link } = w;
  delete w.regate;
  for (const id of ["w1", "w2"]) w.live.set(id, { state: "running", agent: { state: "idle", since: 1 }, terminals: [], ports: [] });
  Object.assign(w, {
    link: (id: string) => {
      const { hello, call } = link(id);
      return { hello: { ...hello, ...broken.hello }, call: async (...p: unknown[]) => { if (broken.tell) throw new Error("the disk is full"); return call(...p); } };
    },
    get: (id: string) => ({ ...app.workspaces.config(id), ...w.live.get(id), state: broken.state }),
  });
  const kept = (what: string) => app.store.settings.get(`${what}:w1`)?.value;
  return { ...d, broken, gates, live: (id: string) => w.live.get(id), kept };
}

/** Everything in there, read here: a pattern on a command line would show the secret to the whole machine. */
function filesIn(dir: string): { path: string; bytes: Buffer }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return filesIn(path);
    // The agent's socket has nothing in it.
    return e.isSocket() ? [] : [{ path, bytes: readFileSync(path) }];
  });
}

/** Files with the private half of a key in them: as it is kept, as bytes, only its secret part, or in OpenSSH's own form. */
function leaksIn(dir: string, name: string): string[] {
  const kept = JSON.parse(readFileSync(paths.sshKeysFile(), "utf8"))[name].private as string;
  const der = Buffer.from(kept, "base64");
  const seed = der.subarray(-32);
  const forms = [Buffer.from(kept), der, seed, Buffer.from(seed.toString("base64").replace(/=+$/, "")), Buffer.from(seed.toString("hex")), Buffer.from("PRIVATE")];
  const files = filesIn(dir);
  expect(files.length).toBeGreaterThan(0);
  return files.filter((f) => forms.some((form) => f.bytes.includes(form))).map((f) => f.path);
}

const policy = (id: string) => (app!.workspaces as any).policy(app!.workspaces.config(id)) as { mode: "public" | "allowlist"; allow: string[] };

/** One message to an agent's socket, and its answer without the length. */
function ask(socket: string, ...message: (number | Buffer)[]): Promise<Buffer> {
  return new Promise((done, fail) => {
    const s = connect(socket, () => s.write(sshString(Buffer.concat(message.map((m) => (typeof m === "number" ? Buffer.from([m]) : m))))));
    let got = Buffer.alloc(0);
    s.on("data", (d) => {
      got = Buffer.concat([got, d as Buffer]);
      if (got.length >= 4 && got.length >= 4 + got.readUInt32BE(0)) { s.destroy(); done(got.subarray(4)); }
    });
    s.on("error", fail);
  });
}

async function run(argv: string[], env: Record<string, string> = {}, input = ""): Promise<{ code: number; out: string; err: string }> {
  const proc = Bun.spawn(argv, { env: { ...process.env, ...env }, stdin: Buffer.from(input), stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { code: await proc.exited, out, err };
}

const listening = (s: Server) => new Promise<number>((r) => { open.push(s); if (s.listening) r((s.address() as AddressInfo).port); else s.once("listening", () => r((s.address() as AddressInfo).port)); });

test("a key is made, kept for you only, and never shown", async () => {
  const { app } = desk();
  const made = app.sshKeys.add({ name: "deploy", note: "puts the shop\nonline\x1b[31m" });
  expect(made).toMatchObject({ name: "deploy", note: "puts the shop online[31m", hosts: [], projects: [] });
  expect(made.publicKey).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI\S+ mindhead:deploy$/);
  for (const bad of ["Deploy", "", "-x", "a b", "../x", "a".repeat(41), "__proto__"]) expect(() => app.sshKeys.add({ name: bad }), bad).toThrow("can't be a key's name");
  expect(() => app.sshKeys.add({ name: "deploy" })).toThrow("already");

  const file = paths.sshKeysFile();
  expect(statSync(file).mode & 0o777).toBe(0o600);
  const secret = JSON.parse(readFileSync(file, "utf8")).deploy.private as string;
  expect(secret.length).toBeGreaterThan(40);
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  for (const seen of [app.state(), app.sshKeys.all(), app.sshKeys.of(app.workspaces.config("w1")), await app.agents.handle("w1", "status", {})]) {
    expect(JSON.stringify(seen)).toContain("deploy");
    expect(JSON.stringify(seen)).not.toContain(secret);
    expect(JSON.stringify(seen)).not.toContain("private");
  }
  // Another start finds it again, and a file somebody opened up is closed at the next change.
  chmodSync(file, 0o644);
  const again = new SshKeyFile(file);
  expect(again.get("deploy").private).toBe(secret);
  again.make("other");
  expect(statSync(file).mode & 0o777).toBe(0o600);
});

test("who has it: a project's agents, until it is taken back or gone", async () => {
  const { app, regated, home } = desk();
  app.sshKeys.add({ name: "deploy", note: "the shop" });
  await app.sshKeys.putHost({ name: "deploy", host: "Example.com", port: 2222, user: "deploy", hostKeys: [HOST_KEY] });
  const status = async (id: string) => (await app.agents.handle(id, "status", {}) as any).sshKeys;
  expect(await status("w1")).toBeUndefined();
  expect(existsSync(join(home("w1"), ".ssh"))).toBe(false);

  expect((await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true })).without).toEqual([]);
  const held = [{ name: "deploy", for: "the shop", hosts: ["deploy@example.com:2222"] }];
  expect(await status("w1")).toEqual(held);
  expect(await app.agents.handle("w1", "ssh-keys", {})).toEqual(held);
  expect(await status("w2")).toBeUndefined();
  expect(regated).toEqual(["w1"]);
  // The orchestrator hears of it like its agents.
  app.store.workspaces.put({ ...app.workspaces.config("w1"), role: "orchestrator" });
  expect(await status("w1")).toEqual(held);
  expect(readFileSync(join(home("w1"), ".ssh/mindhead/deploy.pub"), "utf8")).toBe(`${app.sshKeys.all()[0]!.publicKey}\n`);
  expect(existsSync(join(home("w2"), ".ssh"))).toBe(false);

  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
  expect(await status("w1")).toBeUndefined();
  for (const file of ["mindhead/deploy.pub", "config", "known_hosts"]) expect(existsSync(join(home("w1"), ".ssh", file)), file).toBe(false);

  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  await app.sshKeys.share({ name: "deploy", projectId: "p2", on: true });
  app.sshKeys.forgetProject("p2");
  expect(app.sshKeys.all()[0]!.projects).toEqual(["p1"]);
  await app.sshKeys.delete("deploy");
  expect(app.sshKeys.all()).toEqual([]);
  expect(existsSync(join(home("w1"), ".ssh/config"))).toBe(false);
  await expect(app.sshKeys.share({ name: "deploy", projectId: "p1", on: true })).rejects.toThrow("no SSH key");
});

test("a host that logins are kept off gets no keys, and an older supervisor is named", async () => {
  const { app } = desk();
  app.sshKeys.add({ name: "deploy" });
  app.store.hosts.put({ id: "local", name: "This machine", logins: false });
  expect((await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true })).without).toEqual([{ workspace: "agent1", why: "logins are kept off its host" }]);
  expect(app.sshKeys.of(app.workspaces.config("w1"))).toEqual([]);
  expect(() => app.sshKeys.sign("w1", { key: app.sshKeys.all()[0]!.publicKey.split(" ")[1], data: "" })).toThrow("no such key");
  app.store.hosts.put({ id: "local", name: "This machine" });
  (app.workspaces as any).link = () => ({ hello: {}, call: async () => { throw new Error("not asked"); } });
  expect((await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true })).without[0]!.why).toContain("older Mindhead");
});

test("what a person says about a host is checked before it becomes ssh's configuration", async () => {
  const { app } = desk();
  app.sshKeys.add({ name: "k" });
  const put = (p: object) => app.sshKeys.putHost({ name: "k", host: "example.com", hostKeys: [HOST_KEY], ...p });
  for (const host of ["", "*", "a b", "-oProxyCommand=x", "a\nHost *", "a,b", "!a", "a:1", "a/b"]) await expect(put({ host }), host).rejects.toThrow("isn't a host name");
  for (const user of ["a b", "-l", "a\nb", "%r"]) await expect(put({ user }), user).rejects.toThrow("isn't a user name");
  for (const port of [0, 65536, 1.5]) await expect(put({ port }), String(port)).rejects.toThrow("isn't a port");
  await expect(put({ hostKeys: [] })).rejects.toThrow("needs the host's public key");
  for (const line of ["ssh-ed25519 nonsense", "ssh-rsa AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl", `@cert-authority * ${HOST_KEY}`, "hello"]) expect(() => hostKeys([line]), line).toThrow("isn't a host's public key");

  const looked = await app.sshKeys.lookAtHost({ host: "Example.com.", hostKeys: [`# a comment\n[example.com]:22 ${HOST_KEY}\n${HOST_KEY} github`] });
  expect(looked).toEqual({ host: "example.com", port: 22, hostKeys: [{ type: "ssh-ed25519", key: HOST_KEY.split(" ")[1]!, fingerprint: HOST_PRINT }] });
  expect(app.sshKeys.all()[0]!.hosts).toEqual([]);

  await put({ user: "a" });
  await put({ user: "b" });
  await put({ host: "[2606:4700:0:0::1]", port: 2222 });
  expect(app.sshKeys.all()[0]!.hosts.map((h) => [h.host, h.port, h.user])).toEqual([["example.com", 22, "b"], ["2606:4700::1", 2222, undefined]]);
  await expect(app.sshKeys.deleteHost({ name: "k", host: "example.com", port: 23 })).rejects.toThrow("isn't for example.com:23");
  await app.sshKeys.deleteHost({ name: "k", host: "example.com" });
  expect(app.sshKeys.all()[0]!.hosts).toHaveLength(1);
});

test("the agent lists what there is, has it signed, and refuses all else", async () => {
  const { app, socket } = desk();
  const FAILURE = Buffer.from([5]);
  expect(await ask(socket("w1"), 11)).toEqual(Buffer.from([12, 0, 0, 0, 0]));
  const made = app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });

  const blob = Buffer.from(made.publicKey.split(" ")[1]!, "base64");
  const list = await ask(socket("w1"), 11);
  expect(list.subarray(0, 5)).toEqual(Buffer.from([12, 0, 0, 0, 1]));
  const said = new SshReader(list.subarray(5));
  expect(said.string()).toEqual(blob);
  expect(said.string().toString()).toBe("mindhead:deploy");

  const data = Buffer.from("to be signed");
  const request = [13, sshString(blob), sshString(data), Buffer.alloc(4)];
  const answer = await ask(socket("w1"), ...request);
  expect(answer[0]).toBe(14);
  const signature = new SshReader(new SshReader(answer.subarray(1)).string());
  expect(signature.string().toString()).toBe("ssh-ed25519");
  const inKey = new SshReader(blob);
  inKey.string();
  expect(verify(null, data, createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: inKey.string().toString("base64url") }, format: "jwk" }), signature.string())).toBe(true);
  expect(app.sshKeys.log()).toMatchObject([{ key: "deploy", workspaceId: "w1", workspace: "agent1" }]);
  expect(app.sshKeys.all()[0]!.lastUse!.workspace).toBe("agent1");

  // Add, remove, remove all, lock, unlock, add with limits, smartcards, extensions, an answer, nonsense, one that ends too early.
  for (const kind of [17, 18, 19, 22, 23, 25, 20, 21, 26, 27, 12, 0, 255]) expect(await ask(socket("w1"), kind, sshString(blob)), String(kind)).toEqual(FAILURE);
  expect(await ask(socket("w1"), 13, Buffer.from([0, 0, 1, 0, 1]))).toEqual(FAILURE);
  // Another project's agent knows the public half, but that is all.
  expect(await ask(socket("w2"), ...request)).toEqual(FAILURE);
  expect(() => app.sshKeys.sign("w2", { key: blob.toString("base64"), data: "" })).toThrow("no such key");
  expect(() => app.sshKeys.sign("w1", { key: blob.toString("base64"), data: "A".repeat(200_000) })).toThrow("too much");

  // Taken back, and a workspace that didn't hear of it: the controller says no all the same.
  const { link } = app.workspaces;
  (app.workspaces as any).link = () => { throw new Error("it can't be reached"); };
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
  expect((await ask(socket("w1"), 11))[4]).toBe(1);
  expect(await ask(socket("w1"), ...request)).toEqual(FAILURE);
  expect(app.sshKeys.log("deploy")).toHaveLength(1);
  // Back in reach, it hears of it.
  (app.workspaces as any).link = link;
  await app.sshKeys.catchUp("w1");
  expect((await ask(socket("w1"), 11))[4]).toBe(0);
});

test("only the last uses are kept", async () => {
  const { app } = desk();
  const key = app.sshKeys.add({ name: "deploy" }).publicKey.split(" ")[1];
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  for (let i = 0; i < 105; i++) app.sshKeys.sign("w1", { key, data: "" });
  expect(app.sshKeys.log("deploy")).toHaveLength(100);
});

test("OpenSSH's own programs agree", async () => {
  const { app, socket, home } = desk();
  const made = app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  const pub = join(home("w1"), ".ssh/mindhead/deploy.pub");
  const env = { SSH_AUTH_SOCK: socket("w1") };
  expect((await run(["ssh-keygen", "-l", "-f", pub])).out).toBe(`256 ${made.fingerprint} mindhead:deploy (ED25519)\n`);
  expect((await run(["ssh-add", "-L"], env)).out).toBe(`${made.publicKey}\n`);
  expect((await run(["ssh-add", "-D"], env)).code).not.toBe(0);

  const text = join(home("w1"), "text"), signers = join(home("w1"), "signers");
  writeFileSync(text, "hello\n");
  writeFileSync(signers, `me ${made.publicKey}\n`);
  expect(await run(["ssh-keygen", "-Y", "sign", "-f", pub, "-n", "file", text], env)).toMatchObject({ code: 0 });
  const check = ["ssh-keygen", "-Y", "verify", "-f", signers, "-I", "me", "-n", "file", "-s", `${text}.sig`];
  expect(await run(check, {}, "hello\n")).toMatchObject({ code: 0 });
  expect((await run(check, {}, "hullo\n")).code).not.toBe(0);
  // Nothing of the private half came into the workspace, and it would be found.
  expect(leaksIn(home("w1"), "deploy")).toEqual([]);
  const planted = join(home("w1"), ".ssh/planted");
  writeFileSync(planted, Buffer.concat([Buffer.from("x"), Buffer.from(JSON.parse(readFileSync(paths.sshKeysFile(), "utf8")).deploy.private, "base64")]));
  expect(leaksIn(home("w1"), "deploy")).toEqual([planted]);
  rmSync(planted);
  rmSync(`${text}.sig`);
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
  writeFileSync(pub, `${made.publicKey}\n`);
  expect((await run(["ssh-keygen", "-Y", "sign", "-f", pub, "-n", "file", text], env)).code).not.toBe(0);
});

test("the parts in config and known_hosts are ours, the rest is the agent's", async () => {
  const { app, home } = desk("public");
  const dir = join(home("w1"), ".ssh");
  const own = { config: "# mine\nCompression yes\nHost other\n  User me\n", known_hosts: "other.test ssh-ed25519 AAAA" };
  mkdirSync(dir, { mode: 0o700 });
  for (const [file, text] of Object.entries(own)) writeFileSync(join(dir, file), text);
  // A key of the agent's own under the same name.
  writeFileSync(join(dir, "deploy.pub"), "ssh-ed25519 AAAA me@here\n");
  const read = (file: string) => readFileSync(join(dir, file), "utf8");

  for (const name of ["deploy", "docs"]) {
    app.sshKeys.add({ name });
    await app.sshKeys.share({ name, projectId: "p1", on: true });
  }
  // Without a host there is nothing to say about one.
  expect(read("config")).toBe(own.config);
  await app.sshKeys.putHost({ name: "deploy", host: "git.test", user: "git", hostKeys: [HOST_KEY] });
  await app.sshKeys.putHost({ name: "docs", host: "git.test", user: "git", hostKeys: [HOST_KEY] });
  await app.sshKeys.putHost({ name: "deploy", host: "shop.test", port: 2222, hostKeys: [HOST_KEY] });
  expect(read("config")).toEndWith(own.config);
  expect(read("known_hosts")).toEndWith(own.known_hosts);
  expect(read("known_hosts")).toContain(`\ngit.test ${HOST_KEY}\n[shop.test]:2222 ${HOST_KEY}\n`);
  expect(read("deploy.pub")).toBe("ssh-ed25519 AAAA me@here\n");
  expect(statSync(join(dir, "mindhead/docs.pub")).mode & 0o777).toBe(0o600);

  // What ssh makes of it.
  const asked = async (...to: string[]) => {
    const { out, err } = await run(["ssh", "-T", "-G", "-F", join(dir, "config"), ...to]);
    expect(err).toBe("");
    const all = out.split("\n");
    return (key: string) => all.filter((l) => l.startsWith(`${key} `)).map((l) => l.slice(key.length + 1));
  };
  const git = await asked("git.test");
  expect([git("user"), git("port"), git("identitiesonly"), git("stricthostkeychecking")]).toEqual([["git"], ["22"], ["yes"], ["true"]]);
  expect(git("identityfile")).toEqual([join(dir, "mindhead/deploy.pub"), join(dir, "mindhead/docs.pub")]);
  expect(git("proxycommand")).toEqual(["/opt/mindhead/bin/mindhead ssh-proxy %h %p"]);
  // The agent's own line at the top of its file is for every host still.
  expect(git("compression")).toEqual(["yes"]);
  // Two keys for one host: a name for each, so that a git host gets the one for that repository.
  const docs = await asked("git.test-docs");
  expect([docs("hostname"), docs("identityfile")]).toEqual([["git.test"], [join(dir, "mindhead/docs.pub")]]);
  const shop = await asked("shop.test");
  expect([shop("port"), shop("identityfile")]).toEqual([["2222"], [join(dir, "mindhead/deploy.pub")]]);
  const other = await asked("other");
  expect([other("user"), other("identitiesonly"), other("compression")]).toEqual([["me"], ["no"], ["yes"]]);

  for (const name of ["deploy", "docs"]) await app.sshKeys.share({ name, projectId: "p1", on: false });
  for (const [file, text] of Object.entries(own)) expect(read(file)).toBe(text);
  expect(existsSync(join(dir, "mindhead/docs.pub"))).toBe(false);
  expect(read("deploy.pub")).toBe("ssh-ed25519 AAAA me@here\n");
});

test("our part is found again wherever it went", () => {
  const once = withPart("a\nb", ["x"]);
  expect(withPart(`before\n${once}`, ["y"])).toBe(`${withPart("", ["y"])}before\na\nb`);
  expect(withPart(once, [])).toBe("a\nb");
  // An agent that took the end of it away keeps everything that follows.
  const cut = once.replace(/# <<< mindhead\n/, "");
  expect(withPart(cut, ["y"])).toEndWith("x\na\nb");
});

test("the network follows the keys: that host on that port, and nothing else", async () => {
  const { app } = desk("allowlist");
  const before = policy("w1").allow;
  app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.putHost({ name: "deploy", host: "shop.test", port: 2222, hostKeys: [HOST_KEY] });
  expect(policy("w1").allow).toEqual(before);
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  expect(policy("w1").allow.filter((r) => !before.includes(r))).toEqual(["shop.test:2222"]);
  expect(policy("w2").allow).toEqual(before);
  for (const [host, port, ok] of [["shop.test", 2222, true], ["shop.test", 22, false], ["shop.test", 443, false], ["x.shop.test", 2222, false], ["mine.test", 443, true], ["mine.test", 22, false]] as const) expect(allowed(policy("w1"), host, port), `${host}:${port}`).toBe(ok);
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
  expect(policy("w1").allow).toEqual(before);
});

test("on the public internet, only a port that is closed otherwise has to be opened", async () => {
  const { app } = desk("public");
  app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  await app.sshKeys.putHost({ name: "deploy", host: "git.test", hostKeys: [HOST_KEY] });
  expect(policy("w1")).toEqual({ mode: "public", allow: [] });
  await app.sshKeys.putHost({ name: "deploy", host: "shop.test", port: 222, hostKeys: [HOST_KEY] });
  await app.sshKeys.putHost({ name: "deploy", host: "2606:4700::1", port: 222, hostKeys: [HOST_KEY] });
  expect(policy("w1")).toEqual({ mode: "public", allow: ["shop.test:222", "2606:4700::1:222"] });
  for (const [host, port, ok] of [["shop.test", 222, true], ["shop.test", 25, false], ["2606:4700::1", 222, true], ["else.test", 222, false], ["else.test", 22, true]] as const) expect(allowed(policy("w1"), host, port), `${host}:${port}`).toBe(ok);
});

test("a gate is only made again for a key when what the keys need has changed", async () => {
  const { app, regated } = desk("allowlist");
  app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.catchUp("w1");
  expect(regated).toEqual([]);
  await app.sshKeys.putHost({ name: "deploy", host: "shop.test", hostKeys: [HOST_KEY] });
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  regated.length = 0;
  await app.sshKeys.catchUp("w1");
  expect(regated).toEqual(["w1"]);
  app.store.settings.put({ id: "gate-ssh:w1", value: JSON.stringify(app.sshKeys.rules(app.workspaces.config("w1"))) });
  await app.sshKeys.catchUp("w1");
  expect(regated).toEqual(["w1"]);
});

test("a save that fails changes nothing, in memory or on disk, and says so", () => {
  const dir = tempDir("mindhead-ssh-");
  homes.push(dir);
  const file = join(dir, "keys.json"), temp = `${file}.new`;
  const keys = new SshKeyFile(file);
  keys.put({ ...keys.make("deploy"), projects: ["p1"] });
  const before = structuredClone(keys.get("deploy"));
  const refused = () => {
    expect(() => keys.put({ ...keys.get("deploy"), projects: [] })).toThrow();
    expect(() => keys.delete("deploy")).toThrow();
    expect(() => keys.make("other")).toThrow();
    expect(keys.all()).toEqual([before]);
  };
  // It can't be written.
  mkdirSync(temp);
  refused();
  rmdirSync(temp);
  expect(new SshKeyFile(file).all()).toEqual([before]);
  // It is written, and can't take the place of the old one.
  renameSync(file, `${file}.aside`);
  mkdirSync(file);
  refused();
  expect(existsSync(temp)).toBe(false);
  rmdirSync(file);
  renameSync(`${file}.aside`, file);
  expect(new SshKeyFile(file).all()).toEqual([before]);
  // It works again.
  keys.delete("deploy");
  expect([keys.all(), new SshKeyFile(file).all()]).toEqual([[], []]);
});

const SHOP = { name: "deploy", host: "shop.test", port: 2222, hostKeys: [HOST_KEY] };
const LATER = "It catches up when its link is back, or when you stop it and start it again";

test("a workspace that refuses a key is named, and gets it at the next catch-up", async () => {
  const { app, broken, home } = gated();
  const why = () => app.sshKeys.why(app.workspaces.config("w1"), "running", { sshKeys: true });
  app.sshKeys.add({ name: "deploy" });
  broken.tell = true;
  const { without, failed } = await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  expect([without, failed]).toEqual([[], [{ workspace: "agent1", why: `it couldn't be told: the disk is full. ${LATER}` }]]);
  expect(why()).toBe(failed[0]!.why);
  expect(existsSync(join(home("w1"), ".ssh/mindhead/deploy.pub"))).toBe(false);
  expect((await app.sshKeys.putHost(SHOP)).failed).toEqual(failed);

  broken.tell = false;
  await app.sshKeys.catchUp("w1");
  expect(why()).toBeUndefined();
  expect(readFileSync(join(home("w1"), ".ssh/config"), "utf8")).toContain("shop.test");
});

test("a gate that couldn't be made is named, isn't kept as applied, and is made at the next catch-up", async () => {
  const { app, broken, gates, kept } = gated();
  app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  broken.gate = true;
  const failed = [{ workspace: "agent1", why: `its network couldn't be changed: no space left on device. ${LATER}` }];
  expect((await app.sshKeys.putHost(SHOP)).failed).toEqual(failed);
  expect([kept("gate"), kept("gate-ssh")]).toEqual(["", ""]);
  // The next change doesn't take it for done, and neither does a catch-up that fails again.
  expect((await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true })).failed).toEqual(failed);
  await app.sshKeys.catchUp("w1");
  expect([kept("gate"), kept("gate-ssh")]).toEqual(["", ""]);
  // Taken back meanwhile: it needs no more than one from before there were keys, but it has no gate.
  gates.length = 0;
  expect((await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false })).failed).toEqual(failed);
  broken.gate = false;
  await app.sshKeys.catchUp("w1");
  expect([gates, kept("gate-ssh")]).toEqual([[[]], "[]"]);
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  expect([gates, kept("gate-ssh")]).toEqual([[[], ["shop.test:2222"]], '["shop.test:2222"]']);
  expect(app.sshKeys.why(app.workspaces.config("w1"), "running", { sshKeys: true })).toBeUndefined();
  // Now it is applied, and nothing is made twice.
  await app.sshKeys.catchUp("w1");
  await app.workspaces.regate("w1");
  expect(gates).toHaveLength(2);
});

test("changes while a gate is being made end with the right one, and none is made for a workspace that was stopped", async () => {
  const { app, gates, kept, live } = gated();
  app.sshKeys.add({ name: "deploy" });
  await app.sshKeys.putHost(SHOP);
  const on = app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  const off = app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
  await Promise.all([on, off]);
  expect(app.workspaces.gateBehind(app.workspaces.config("w1"))).toBe(false);
  expect([gates.at(-1), kept("gate-ssh")]).toEqual([[], "[]"]);

  gates.length = 0;
  let stop = () => {};
  live("w1").job = new Promise<void>((done) => { stop = done; });
  const late = app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  live("w1").state = "stopped";
  stop();
  await late;
  expect(gates).toEqual([]);
});

test("a key that is taken back is refused to a workspace that can't be reached", async () => {
  const { app, broken, gates, kept, home } = gated();
  const key = app.sshKeys.add({ name: "deploy" }).publicKey.split(" ")[1];
  await app.sshKeys.putHost(SHOP);
  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  expect(app.sshKeys.sign("w1", { key, data: "" }).signature).toBeTruthy();
  broken.state = "unreachable";
  const { without, failed } = await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
  expect([without, failed]).toEqual([[], [{ workspace: "agent1", why: expect.stringContaining("can't be reached") }]]);
  expect(() => app.sshKeys.sign("w1", { key, data: "" })).toThrow("no such key");
  // It still has the news to hear.
  expect([existsSync(join(home("w1"), ".ssh/mindhead/deploy.pub")), kept("gate-ssh")]).toEqual([true, '["shop.test:2222"]']);
  broken.state = "running";
  await app.sshKeys.catchUp("w1");
  expect([existsSync(join(home("w1"), ".ssh/mindhead/deploy.pub")), kept("gate-ssh"), gates.at(-1)]).toEqual([false, "[]", []]);

  await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  broken.tell = broken.gate = true;
  expect((await app.sshKeys.delete("deploy")).failed).toEqual([{ workspace: "agent1", why: `it couldn't be told: the disk is full, and its network couldn't be changed: no space left on device. ${LATER}` }]);
  expect(() => app.sshKeys.sign("w1", { key, data: "" })).toThrow("no such key");
});

test("the window hears why a workspace can't use its project's keys", () => {
  const { app } = desk();
  const w = app.workspaces.config("w1");
  const why = (state: "running" | "unreachable" | "stopped", hello?: { sshKeys: boolean }) => app.sshKeys.why(w, state, hello);
  app.sshKeys.add({ name: "deploy" });
  expect(why("running", { sshKeys: false })).toBeUndefined();
  void app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
  expect(why("running", { sshKeys: true })).toBeUndefined();
  expect(why("running", { sshKeys: false })).toContain("older Mindhead");
  expect(why("unreachable", { sshKeys: true })).toContain("can't be reached");
  expect(why("stopped")).toBeUndefined();
  // As the state has it.
  const own = app.workspaces as any;
  own.live.set("w1", { state: "running", agent: { state: "idle", since: 1 }, terminals: [], ports: [], link: { hello: { sshKeys: false } } });
  expect(own.view(w).sshKeysWhy).toContain("older Mindhead");
  app.store.hosts.put({ id: "local", name: "This machine", logins: false });
  expect(why("stopped")).toContain("logins are kept off");
});

test("an orchestrator hears on which hosts nobody gets the keys", async () => {
  const { app } = desk();
  const off = async () => (await app.agents.handle("w1", "status", {}) as any).noSshKeysOn;
  app.store.workspaces.put({ ...app.workspaces.config("w1"), role: "orchestrator" });
  app.store.hosts.put({ id: "box", name: "build-box", ssh: { target: "box" }, logins: false } as any);
  try {
    app.store.projects.put({ ...app.project("p1"), orchestrator: { hosts: ["local", "box"] } } as any);
    expect(await off()).toBeUndefined();
    app.sshKeys.add({ name: "deploy" });
    await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
    expect(await off()).toEqual(["build-box"]);
    // Its own host counts too.
    app.store.projects.put({ ...app.project("p1"), orchestrator: { hosts: ["box"] } } as any);
    expect(await off()).toEqual(["build-box"]);
    app.store.projects.put({ ...app.project("p1"), orchestrator: { hosts: ["local"] } } as any);
    expect(await off()).toBeUndefined();
    // Everywhere the same: then its own say it all.
    app.store.projects.put({ ...app.project("p1"), orchestrator: { hosts: ["local", "box"] } } as any);
    app.store.hosts.put({ id: "local", name: "This machine", logins: false });
    expect(await off()).toBeUndefined();
  } finally { app.store.hosts.delete("box"); }
});

test("the command says whom a change didn't get to, instead of that all is well", async () => {
  const { app, broken } = gated();
  app.sshKeys.add({ name: "deploy" });
  const calls: Record<string, (p: any) => unknown> = { "sshKey.share": (p) => app.sshKeys.share(p), "sshKey.host.look": (p) => app.sshKeys.lookAtHost(p), "sshKey.host.put": (p) => app.sshKeys.putHost(p), "sshKey.host.delete": (p) => app.sshKeys.deleteHost(p), "sshKey.delete": (p) => app.sshKeys.delete(p.name) };
  const said = async (args: string[], flags = {}) => {
    const lines: string[] = [];
    const { log } = console;
    console.log = (text: string) => void lines.push(text);
    try { await sshKey(args, flags, { call: async (method: string, p: any) => calls[method]!(p), state: async () => app.state(), project: async () => app.project("p1"), table: () => {} } as any); } finally { console.log = log; }
    return lines.join("\n");
  };
  expect(await said(["share", "deploy"], { project: "p1" })).toStartWith("Every agent of shop1 can use deploy now");
  broken.hello = { sshKeys: false };
  const old = await said(["share", "deploy"], { project: "p1" });
  expect(old).toContain("Not agent1: it was started by an older Mindhead");
  broken.hello = {};
  broken.tell = true;
  const failed = await said(["share", "deploy"], { project: "p1" });
  expect(failed).toContain("Not agent1: it couldn't be told: the disk is full");
  for (const text of [old, failed]) {
    expect(text).toContain("not every agent can use it yet");
    expect(text).not.toContain("Every agent");
  }
  expect(await said(["host", "deploy", "shop.test"], { yes: true, "host-key": [HOST_KEY] })).toContain("Not agent1: it couldn't be told");
  expect(await said(["host", "rm", "deploy", "shop.test"])).toContain("Not agent1: it couldn't be told");
  for (const [args, flags] of [[["share", "deploy"], { project: "p1", off: true }], [["rm", "deploy"], {}]] as const) {
    if (args[0] === "rm") await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
    const text = await said([...args], flags);
    expect(text).toContain("Not agent1: it couldn't be told");
    expect(text).toContain("Mindhead refuses to sign with it for them");
  }
});

const PROXY = [process.execPath, join(import.meta.dir, "../../src/guest/main.ts"), "ssh-proxy"];

/** As ssh does it: its input stays open until the other side is done. One that ends early makes the gate end the connection, answer or not. */
async function throughProxy(port: number, host: string, env: Record<string, string>) {
  const proc = Bun.spawn([...PROXY, host, String(port)], { env: { ...process.env, ...env }, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  proc.stdin.write("ping");
  proc.stdin.flush();
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { code: await proc.exited, out, err };
}

test("ssh gets through the gate, and hears why it doesn't", async () => {
  const up = await listening(createServer((s) => { s.write("SSH-2.0-hello\r\n"); s.on("data", (d) => s.end(`got ${d}`)); }).listen(0, "127.0.0.1"));
  const gate = await listening(startGate({ policy: { mode: "allowlist", allow: [`shop.test:${up}`, "inside.test:22"] }, bind: "127.0.0.1", port: 0, log: () => {}, resolve: async (h) => [h === "inside.test" ? "10.0.0.8" : "127.0.0.1"], acceptAddress: (a) => a === "127.0.0.1" }));
  const env = { HTTPS_PROXY: `http://127.0.0.1:${gate}` };
  expect(await throughProxy(up, "shop.test", env)).toEqual({ code: 0, out: "SSH-2.0-hello\r\ngot ping", err: "" });
  expect(await run([...PROXY, "else.test", "22"], env)).toMatchObject({ code: 1, out: "", err: "mindhead ssh-proxy: Mindhead: this workspace may not reach else.test:22\n" });
  expect((await run([...PROXY, "inside.test", "22"], env)).err).toContain("not a public address");
  expect((await run([...PROXY], env)).code).toBe(1);
  // Where the network is open there is no gate to ask.
  expect((await throughProxy(up, "127.0.0.1", { HTTPS_PROXY: "", https_proxy: "" })).out).toEndWith("got ping");
});

/**
 * A real server. "docker" starts one in a container; otherwise it is the
 * program that MINDHEAD_TEST_SSHD names, or the one of this machine.
 */
const SSHD = process.env.MINDHEAD_TEST_SSHD || ["/usr/sbin/sshd", "/usr/bin/sshd"].find(existsSync);

async function sshd(dir: string, key: string): Promise<{ port: number; user: string; stop(): Promise<unknown> }> {
  const line = `restrict,pty,command="echo in as $USER: $SSH_ORIGINAL_COMMAND" ${key}`;
  if (SSHD === "docker") {
    const script = `apk add -q openssh-server && ssh-keygen -q -t ed25519 -N "" -f /etc/ssh/ssh_host_ed25519_key && adduser -D deploy && sed -i "s/^deploy:!/deploy:*/" /etc/shadow && echo "$LINE" > /etc/ssh/keys && exec /usr/sbin/sshd -D -e -o AuthorizedKeysFile=/etc/ssh/keys -o PasswordAuthentication=no`;
    const { out, code, err } = await run(["docker", "run", "-d", "--rm", "-p", "127.0.0.1::22", "-e", `LINE=${line}`, "docker.io/library/alpine:3.22", "sh", "-c", script]);
    if (code) throw new Error(err);
    const id = out.trim();
    return { port: Number((await run(["docker", "port", id, "22"])).out.trim().split(":").at(-1)), user: "deploy", stop: () => run(["docker", "rm", "-f", "-t", "0", id]) };
  }
  writeFileSync(join(dir, "keys"), `${line}\n`, { mode: 0o600 });
  await run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", join(dir, "host")]);
  const free = createServer().listen(0, "127.0.0.1");
  const port = await listening(free);
  await new Promise((done) => free.close(done));
  const proc = Bun.spawn([SSHD!, "-D", "-e", "-f", "/dev/null", "-p", String(port), "-h", join(dir, "host"), "-o", "ListenAddress=127.0.0.1", "-o", `AuthorizedKeysFile=${join(dir, "keys")}`, "-o", "StrictModes=no", "-o", "PidFile=none", "-o", "PasswordAuthentication=no"], { stdout: "ignore", stderr: "ignore" });
  return { port, user: process.env.USER || (await run(["id", "-un"])).out.trim(), stop: async () => proc.kill() };
}

test.skipIf(!SSHD)("a real ssh logs in with a key that only the controller has, and no longer once it is taken back", async () => {
  // Through the gate, as with an allowlist.
  const { app, home } = desk("allowlist");
  const made = app.sshKeys.add({ name: "deploy" });
  const server = await sshd(home("w2"), made.publicKey);
  try {
    let looked: Awaited<ReturnType<typeof app.sshKeys.lookAtHost>> | undefined;
    for (const end = Date.now() + 40_000; !looked; await Bun.sleep(200)) looked = await app.sshKeys.lookAtHost({ host: "127.0.0.1", port: server.port }).catch((err) => { if (Date.now() > end) throw err; return undefined; });
    expect(looked.hostKeys.map((k) => k.type)).toContain("ssh-ed25519");
    await app.sshKeys.putHost({ name: "deploy", host: "127.0.0.1", port: server.port, user: server.user, hostKeys: looked.hostKeys.map((k) => `${k.type} ${k.key}`) });
    await app.sshKeys.share({ name: "deploy", projectId: "p1", on: true });
    const gate = await listening(startGate({ policy: policy("w1"), bind: "127.0.0.1", port: 0, log: () => {}, acceptAddress: () => true }));

    const dir = join(home("w1"), ".ssh");
    // Nothing but what the managed files say, in this home and with this program in the place of the workspace's.
    const ssh = (...more: string[]) => run(["ssh", "-F", join(dir, "config"), "-o", `UserKnownHostsFile=${join(dir, "known_hosts")}`, "-o", "BatchMode=yes", "-o", `ProxyCommand=${PROXY.join(" ")} %h %p`, ...more, "127.0.0.1", "hello"], { HTTPS_PROXY: `http://127.0.0.1:${gate}`, SSH_AUTH_SOCK: "" });
    expect(await ssh("-o", "IdentitiesOnly=yes")).toMatchObject({ code: 0, out: `in as ${server.user}: hello\n` });
    expect(app.sshKeys.log("deploy")).toMatchObject([{ workspace: "agent1" }]);
    // Nothing of the private half came into the workspace.
    expect(leaksIn(home("w1"), "deploy")).toEqual([]);

    // The files stay as they were, so that it is the signature that is missing and not the configuration.
    const files = ["config", "known_hosts", "mindhead/deploy.pub"].map((f) => [join(dir, f), readFileSync(join(dir, f), "utf8")] as const);
    await app.sshKeys.share({ name: "deploy", projectId: "p1", on: false });
    for (const [path, text] of files) writeFileSync(path, text);
    const refused = await ssh();
    expect(refused.code).toBe(255);
    expect(refused.err).toContain("Permission denied (publickey");
    expect(app.sshKeys.log("deploy")).toHaveLength(1);
  } finally { await server.stop(); }
}, 90_000);

test("fingerprints are as OpenSSH shows them", () => {
  expect(fingerprint(Buffer.from(HOST_KEY.split(" ")[1]!, "base64"))).toBe(HOST_PRINT);
});
