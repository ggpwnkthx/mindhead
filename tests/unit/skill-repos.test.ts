import { afterAll, expect, test } from "bun:test";
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AgentApi } from "../../src/core/agents.ts";
import type { Controller } from "../../src/core/controller.ts";
import { Link } from "../../src/core/link.ts";
import type { Engine } from "../../src/engine/engine.ts";
import { SkillRepos } from "../../src/core/skill-repos.ts";
import { Skills } from "../../src/core/skills.ts";
import { Store } from "../../src/core/store.ts";
import { tempDir } from "../home.ts";

const home = tempDir("skills-");
const store = new Store(":memory:");
const app = { store, changed() {}, project: (id: string) => ({ id }), workspaces: { all: () => [] } } as unknown as Controller;
Object.assign(app, { skills: new Skills(app) });
const source = join(home, "source");
const id = "shop/tools";
const repos = new SkillRepos(app, () => ({ id, url: source }), () => join(home, "bare"));
afterAll(() => { store.close(); rmSync(home, { recursive: true, force: true }); });

function git(...args: string[]) {
  const result = Bun.spawnSync(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org", ...args], { cwd: source });
  if (result.exitCode) throw new Error(result.stderr.toString());
}
function skill(path: string, name: string, text = "First") {
  const dir = join(source, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), `---\nname: ${name}\ndescription: Test it\nlicense: MIT\n---\n${text}`);
  return dir;
}

test("pins raw git objects and reports each refused folder without losing its neighbours", async () => {
  mkdirSync(source);
  git("init");
  const dir = skill("skills/.curated/one", "notes");
  writeFileSync(join(dir, "bin"), Buffer.from([0, 255, 10]), { mode: 0o755 });
  skill("a", "same");
  skill("b", "same");
  skill("old", "old");
  symlinkSync("SKILL.md", join(skill("link", "link"), "alias"));
  writeFileSync(join(skill("big", "big"), "file"), Buffer.alloc(1048577));
  writeFileSync(join(skill("bad", "bad"), "SKILL.md"), "no");
  git("add", ".");
  git("commit", "-m", "first");
  const { commit } = await repos.add(id, ["p"]);
  const list = repos.list("p");
  expect(list.map((s) => s.id)).toContain(id + "/same@a");
  expect(list.map((s) => s.id)).toContain(id + "/same@b");
  for (const [path, why] of Object.entries({ bad: "frontmatter", big: "1 MB", link: "link" })) {
    const item = list.find((s) => s.path === path)!;
    expect(item.why).toContain(why);
    expect(await repos.inspect(item.id, commit)).toBeTruthy();
    await expect(repos.copy({ id: item.id, commit })).rejects.toThrow(why);
  }
  const key = id + "/notes";
  const item = list.find((s) => s.id === key)!;
  expect(item).toMatchObject({ description: "Test it", license: "MIT", exec: ["bin"], commit });
  expect(repos.list("q")).toEqual([]);
  await expect(repos.get("q", key)).rejects.toThrow("can't use");
  skill("skills/.curated/one", "notes", "Second");
  skill("new", "new");
  git("rm", "-r", "old");
  git("add", ".");
  git("commit", "-m", "second");
  const first = await repos.get("p", key);
  const given = await repos.pick(key, commit);
  expect(given).toEqual({ ...first, pick: key, source: { repository: id, commit, path: item.path } });
  expect(first.files.bin).toBe("AP8K");
  expect(first.rev).toBe(item.rev);
  const copied = await repos.copy({ id: key, commit });
  expect(copied.source).toEqual({ repository: id, commit, path: item.path });
  expect(store.skills.get("notes")?.rev).toBe(item.rev);
  expect(await repos.update(id)).toMatchObject({ added: [id + "/new"], changed: [key], gone: [id + "/old"] });
  expect((await repos.get("p", key)).rev).not.toBe(item.rev);
  await expect(repos.copy({ id: key, commit })).rejects.toThrow("current commit");
  await expect(repos.pick(key, commit)).rejects.toThrow("current commit");
  const lost: string[] = [];
  repos.onRemoved((repo, p) => lost.push(p ?? repo));
  repos.share(id, ["q"]);
  repos.forgetProject("q");
  expect(repos.list("q")).toEqual([]);
  repos.remove(id);
  expect(lost).toEqual(["p", "q", id]);
  expect(app.skills.get("notes").content).toEqual(first.files);
});

test("neither guest commands nor agent requests on a workspace link manage skill repositories", async () => {
  // Each is a process of its own, so they are started together.
  await Promise.all([["repo", "ls"], ["repo", "add", id], ["repo", "update", id], ["repo", "rm", id], ["add", id + "/notes"], ["give", "notes", "w"], ["take", "notes", "child"]].map(async (args) => {
    const result = Bun.spawn([process.execPath, "-e", 'import {runCli} from "./src/guest/cli.ts"; await runCli("skill", ' + JSON.stringify(args) + ')'], { env: { ...process.env, MINDHEAD_ROLE: "orchestrator" }, stderr: "pipe" });
    const [exitCode, stderr] = await Promise.all([result.exited, new Response(result.stderr).text()]);
    expect(exitCode).not.toBe(0);
    expect(stderr).toContain("use mindhead skill ls, mindhead skill find");
  }));
  const workspace = `
    import { Peer, PROTOCOL_VERSION } from "${new URL("../../src/shared/protocol.ts", import.meta.url).pathname}";
    const peer = new Peer((d) => process.stdout.write(d), {
      onRequest(method, p) {
        if (method === "hello") return { protocol: PROTOCOL_VERSION };
        return peer.call(p.method, { id: p.id ?? "shop/tools", skill: "notes", skills: ["notes"] });
      },
    });
    process.stdin.on("data", (d) => peer.feed(d));`;
  const engine = { execArgv: () => [process.execPath, "-e", workspace] } as unknown as Engine;
  for (const role of [undefined, "orchestrator"]) {
    const agent = new AgentApi({ workspaces: { config: () => ({ id: "w", role }) } } as unknown as Controller);
    const request = (method: string, params: unknown) => agent.handle("w", method, params);
    const link = new Link(engine, "w", { up() {}, down() {}, request } as any);
    try {
      await link.waitUp();
      for (const action of ["add", "update", "share", "delete", "get", "copy", "list"]) {
        const method = "skill.repo." + action;
        await expect(link.call("try", { method })).rejects.toThrow("unknown request");
        await expect(link.call("try", { method: "agent." + method })).rejects.toThrow("unknown command");
      }
      for (const method of ["skill.give", "skill.take", "workspace.create"]) for (const id of ["w", "child"]) {
        await expect(link.call("try", { method, id })).rejects.toThrow("unknown request");
        await expect(link.call("try", { method: "agent." + method, id })).rejects.toThrow("unknown command");
      }
    } finally { link.close(); }
  }
});
