import { afterAll, afterEach, expect, test } from "bun:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Controller } from "../../src/core/controller.ts";
import { harness } from "../../src/core/harnesses.ts";
import type { Link } from "../../src/core/link.ts";
import { LoginStore } from "../../src/core/logins.ts";
import { Skills as Central, checkSkillPath } from "../../src/core/skills.ts";
import { Store } from "../../src/core/store.ts";
import { Workspaces } from "../../src/core/workspaces.ts";
import { Skills } from "../../src/guest/skills.ts";
import { Peer } from "../../src/shared/protocol.ts";
import { type GivenSkill, missingLine } from "../../src/shared/skills.ts";
import type { TerminalInfo, WorkspaceConfig } from "../../src/shared/types.ts";

const b64 = (s: string) => Buffer.from(s).toString("base64");
const files = { "SKILL.md": b64("---\nname: notes\ndescription: >\n  Take notes\n  on a task.\n---\n# Notes\nname: leave this alone\n") };
const skill = { id: "notes", files, rev: "one", exec: [] };
const dir = ".agents/skills";
const home = mkdtempSync(join(tmpdir(), "mindhead-test-"));
const store = new Store(":memory:");
type Sent = { to: string; method: string; by: string; skills?: { id: string; rev: string }[]; skill?: GivenSkill };
const sent: Sent[] = [];
/** What the supervisor in a workspace answers; it wants nothing until a test says otherwise. */
let answer: (method: string, p: any) => unknown = () => ({ need: [], skipped: [] });
const central = new Central({
  store, changed() {}, logins: { store: { by: "here" } },
  project(id: string) { if (!["a", "b"].includes(id)) throw new Error("no such project"); return { id }; },
  workspaces: {
    all: () => [{ id: "a", state: "running" }, { id: "b", state: "stopped" }],
    config: (id: string) => ({ id, projectId: id, harness: "codex" }),
    link: (to: string) => ({ call: (method: string, p: Omit<Sent, "to" | "method">) => (sent.push({ to, method, ...p }), answer(method, p)) }),
  },
} as unknown as Controller);
/** A supervisor, as a guest Skills instance. */
const toGuest = (guest: Skills) => (method: string, p: any) => (method === "skill.plan" ? guest.plan(p.by, p.skills) : guest.put(p.by, p.skill));
/** What the controller does with a guest: plan, then one put for each skill the guest asks for. */
function send(guest: Skills, by: string, skills: GivenSkill[]) {
  const { need, skipped } = guest.plan(by, skills);
  for (const s of skills) if (need.includes(s.id)) skipped.push(...guest.put(by, s).skipped);
  return { need, skipped: skipped.sort() };
}
afterAll(() => { store.close(); rmSync(home, { recursive: true, force: true }); });
afterEach(async () => {
  await Promise.allSettled(central["giving"].values());
  store.skills.deleteWhere(() => true);
  store.workspaces.deleteWhere(() => true);
  central.forgetWorkspace("a");
  central.forgetWorkspace("b");
  sent.length = 0;
  answer = () => ({ need: [], skipped: [] });
  for (const entry of readdirSync(home)) rmSync(join(home, entry), { recursive: true });
});

test("a skill has its own name and only files under that name", () => {
  for (const name of ["", "mindhead", "-bad", "a_b", "A", "../a", "a/b", "x".repeat(65)]) expect(() => central.put({ name, files })).toThrow();
  for (const path of ["", "/etc/passwd", "./file", "a//b", "a/", "x/../a", "..", "a\\b", "x\0y", 1]) expect(() => checkSkillPath(path)).toThrow();
  expect(checkSkillPath("references/a b.md")).toBe("references/a b.md");
  expect(() => central.put({ files: { ...files, "../file": "" } })).toThrow("path");
  expect(() => central.put({ files: { "notes/SKILL.md": files["SKILL.md"] } })).toThrow("SKILL.md");
  for (const text of ["# Hello", "---\nname: notes\n---\n", "---\ndescription: ' '\n---\n"]) expect(() => central.put({ files: { "SKILL.md": b64(text) } })).toThrow("description");
});

test("only the name in frontmatter changes, and only the editor gets the contents", () => {
  const info = central.put({ files, name: "new-notes" });
  expect(info.description).toBe("Take notes on a task.");
  expect(info.projects).toBe("all");
  const text = Buffer.from(files["SKILL.md"], "base64").toString().replace("name: notes", "name: new-notes");
  expect(central.get(info.id)).toEqual({ ...info, content: { "SKILL.md": b64(text) }, exec: [] });
  expect(info.files).toEqual([{ path: "SKILL.md", size: Buffer.byteLength(text) }]);
  expect(central.all()).toEqual([info]);
  expect(info).not.toHaveProperty("content");
});

test("limits count files and their decoded bytes", () => {
  const many = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [String(i), ""]));
  expect(() => central.put({ files: { ...files, ...many } })).toThrow("200");
  const mb = "x".repeat(1024 * 1024), full = b64(mb);
  expect(() => central.put({ files: { ...files, a: b64(mb + "x") } })).toThrow("1 MB");
  expect(() => central.put({ files: { ...files, a: full, b: full, c: full, d: full } })).toThrow("4 MB");
});

test("each change goes to running workspaces, and a replacement keeps the project list", async () => {
  // Each change is delivered in the background. The plan names every skill the workspace should
  // have; what it asks for is sent after that.
  const delivered = () => central["giving"].get("a");
  const planned = () => sent.at(-1)!.skills!.map((s) => s.id).sort();
  expect(() => central.put({ files, projects: ["c"] })).toThrow("project");
  central.put({ files, projects: ["b"] });
  await delivered();
  expect(sent.at(-1)).toEqual({ to: "a", method: "skill.plan", by: "here", skills: [] });
  central.put({ files, name: "always" });
  central.put({ files, name: "never", projects: [] });
  await delivered();
  expect(planned()).toEqual(["always"]);
  expect(sent.every((r) => r.to === "a")).toBe(true);
  await central.give("b");
  expect(sent.at(-1)).toMatchObject({ to: "b", method: "skill.plan" });
  expect(planned()).toEqual(["always", "notes"]);
  const rev = sent.at(-1)!.skills!.find((s) => s.id === "notes")!.rev;
  expect(central.put({ files: { ...files, run: b64("go") }, exec: ["run"] }).projects).toEqual(["b"]);
  central.update("notes", { projects: ["a"] });
  await delivered();
  expect(planned()).toEqual(["always", "notes"]);
  expect(sent.at(-1)!.skills!.find((s) => s.id === "notes")!.rev).not.toBe(rev);
  expect(central.get("notes").exec).toEqual(["run"]);
  central.forgetProject("a");
  expect(central.get("notes").projects).toEqual([]);
  await delivered();
  expect(planned()).toEqual(["always"]);
  central.remove("always");
  await delivered();
  expect(planned()).toEqual([]);
  expect(central.all().map((s) => s.id)).toEqual(["never", "notes"]);
});

test("more skills than fit in one frame reach the workspace, one request each", async () => {
  const guest = new Skills(home, dir);
  const big = b64("x".repeat(600));
  for (const name of ["one", "two"]) central.put({ name, files: { ...files, "a.bin": big }, projects: ["b"] });
  await central["giving"].get("a");
  let here!: Peer;
  const there = new Peer((data) => here.feed(data), { onRequest: toGuest(guest) });
  here = new Peer((data) => {
    // Enforce a smaller budget on the wire so a combined request would fail.
    if (data.length > 1200) throw new Error("test frame limit");
    there.feed(data);
  }, {});
  answer = (method, p) => here.call(method, p);
  await central.give("b");
  expect(sent.filter((r) => r.to === "b" && r.method === "skill.put").map((r) => r.skill!.id)).toEqual(["one", "two"]);
  for (const id of ["one", "two"]) expect(readFileSync(join(home, dir, id, "a.bin"), "base64")).toBe(big);
});

test("one delivery to a workspace is finished before the next one looks at the library", async () => {
  const guest = new Skills(home, dir), path = join(home, dir, "notes");
  const started = Promise.withResolvers<void>();
  const slow = Promise.withResolvers<void>();
  answer = async (method, p) => {
    if (method === "skill.plan") return guest.plan(p.by, p.skills);
    started.resolve();
    await slow.promise;
    return guest.put(p.by, p.skill);
  };
  central.put({ files }); // The first delivery: a plan, then a put that waits.
  await started.promise;
  central.remove("notes"); // The second one is queued behind it, and must not plan before the first put is done.
  slow.resolve();
  await central.give("a"); // A third, behind the second: it returns when all three are.
  expect(sent.map((r) => r.method)).toEqual(["skill.plan", "skill.put", "skill.plan", "skill.plan"]);
  expect(existsSync(path)).toBe(false);
});

test("what a workspace didn't take is kept on the skill, and goes when it takes it", async () => {
  const guest = new Skills(home, dir), path = join(home, dir, "notes");
  const fails = (why: string) => () => { throw new Error(why); };
  const closed = "the workspace link is closed";
  store.workspaces.put({ id: "a" } as WorkspaceConfig);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "SKILL.md"), "the workspace's own");
  answer = toGuest(guest);
  central.put({ files, projects: ["a"] });
  await central.give("a");
  const own = "move the workspace's own notes out of the skills folder";
  expect(central.get("notes").missing).toEqual([{ workspaceId: "a", why: own }]);
  expect(central.all()[0]).toMatchObject({ id: "notes", missing: [{ workspaceId: "a", why: own }] });
  expect(missingLine("feature-x", own)).toBe(`feature-x hasn't got it: ${own}`);

  // A delivery that fails says so for everything the workspace should have.
  answer = fails(closed);
  await expect(central.give("a")).rejects.toThrow(closed);
  expect(central.get("notes").missing).toEqual([{ workspaceId: "a", why: closed }]);
  answer = fails("unknown request skill.plan");
  await expect(central.give("a")).rejects.toThrow();
  expect(central.get("notes").missing).toEqual([{ workspaceId: "a", why: "stop and start the workspace to update Mindhead" }]);

  // It takes it, and nothing is said any more.
  answer = toGuest(guest);
  rmSync(path, { recursive: true });
  await central.give("a");
  expect(existsSync(join(path, "SKILL.md"))).toBe(true);
  expect(central.get("notes").missing).toBeUndefined();
  expect(central.all()[0]).not.toHaveProperty("missing");

  // Neither is a workspace that is gone.
  answer = fails(closed);
  await expect(central.give("a")).rejects.toThrow();
  expect(central.get("notes").missing).toHaveLength(1);
  store.workspaces.delete("a");
  await expect(central.give("a")).rejects.toThrow();
  expect(central.get("notes").missing).toBeUndefined();

  // Removing the skill takes what was said about it along, and so does forgetting the workspace.
  store.workspaces.put({ id: "b" } as WorkspaceConfig);
  central.put({ files, projects: ["b"] });
  await expect(central.give("b")).rejects.toThrow();
  expect(central.get("notes").missing).toEqual([{ workspaceId: "b", why: closed }]);
  central.remove("notes");
  central.put({ files, projects: ["b"] });
  expect(central.get("notes").missing).toBeUndefined();
  await expect(central.give("b")).rejects.toThrow();
  expect(central.get("notes").missing).toHaveLength(1);
  central.forgetWorkspace("b");
  expect(central.get("notes").missing).toBeUndefined();
});

test("a workspace starts although its skills can't be delivered, and gets them again when it is started", async () => {
  const calls: string[] = [];
  let settled = "x/first";
  const config = { id: "a", name: "feature-x", projectId: "a", hostId: "local", harness: "codex", branch: "main", base: "0".repeat(40), nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 }, image: "", createdAt: 1 } satisfies WorkspaceConfig;
  store.workspaces.put(config);
  const app = {
    store, changed() {}, nextChange: () => new Promise(() => {}),
    logins: { give: async () => void calls.push("logins"), env: () => ({}), settled: () => settled },
    skills: { give: async () => { calls.push("skills"); throw new Error("use a directory, not a file or link, for /home/agent/.agents/skills"); } },
  } as unknown as Controller;
  const workspaces = new Workspaces(app);
  workspaces["live"].get("a")!.link = { hello: { started: 5 }, call: async (method: string) => (calls.push(method), { id: "agent-1" } as TerminalInfo) } as unknown as Link;
  expect(await workspaces.launch("a")).toEqual({ id: "agent-1" } as TerminalInfo);
  expect(calls).toEqual(["logins", "skills", "term.open"]);
  expect(store.workspaces.get("a")!.settled).toBe("x/first");
  // Its conversation keeps what it began with.
  settled = "x/second";
  // A harness that can't resume its session is given its skills all the same; its logins were never touched here.
  calls.length = 0;
  await workspaces["resume"]("a", { ...harness("codex"), resume: [] });
  expect(calls).toEqual(["skills"]);
  expect(store.workspaces.get("a")!.bootedAt).toBe(5);
  await workspaces["resume"]("a", harness("codex"));
  expect(calls).toEqual(["skills", "logins", "skills", "term.open"]);
  expect(store.workspaces.get("a")!.settled).toBe("x/first");
});

test("skills outlast a restart even without a login, and only their sender takes them back", () => {
  const file = join(home, "logins.json"), by = new LoginStore(file).by;
  expect(new LoginStore(file).by).toBe(by);
  const path = join(home, dir, "notes"), run = join(path, "bin/run"), md = join(path, "SKILL.md");
  const first = { ...skill, files: { ...files, "bin/run": b64("go") }, exec: ["bin/run"] };
  const guest = new Skills(home, dir);
  expect(send(guest, by, [first]).need).toEqual(["notes"]);
  expect(readFileSync(run, "utf8")).toBe("go");
  expect(statSync(run).mode & 0o777).toBe(0o755);
  expect(statSync(md).mode & 0o777).toBe(0o644);
  // A restart: the record says what is there, so nothing is sent again and what was edited stays.
  writeFileSync(md, "edited");
  const again = new Skills(home, dir);
  expect(send(again, by, [first]).need).toEqual([]);
  expect(readFileSync(md, "utf8")).toBe("edited");
  // A new revision replaces the folder, and what the old one had is gone.
  send(again, by, [{ ...skill, rev: "two" }]);
  expect(existsSync(run)).toBe(false);
  expect(readFileSync(md).toString("base64")).toBe(files["SKILL.md"]);
  send(again, "elsewhere", []);
  expect(existsSync(md)).toBe(true);
  send(again, by, []);
  expect(existsSync(path)).toBe(false);
});

test("two senders each take back only their own", () => {
  const guest = new Skills(home, dir), root = join(home, dir);
  const has = (id: string) => existsSync(join(root, id, "SKILL.md"));
  send(guest, "one", [skill, { ...skill, id: "two" }]);
  send(guest, "other", [{ ...skill, id: "three" }, skill]);
  send(guest, "one", [skill]);
  expect([has("notes"), has("two"), has("three")]).toEqual([true, false, true]);
  send(guest, "other", [skill]);
  expect([has("notes"), has("three")]).toEqual([true, false]);
  // Both sent notes, and the one that still sends it keeps it.
  send(guest, "one", []);
  expect(has("notes")).toBe(true);
  send(guest, "other", []);
  expect(has("notes")).toBe(false);
});

test("a workspace's own folders, links and mindhead stay as they are", () => {
  const guest = new Skills(home, dir);
  for (const id of ["notes", "mindhead"]) mkdirSync(join(home, dir, id), { recursive: true });
  symlinkSync(home, join(home, dir, "link"));
  expect(send(guest, "here", [skill, { ...skill, id: "link" }, { ...skill, id: "mindhead" }]).skipped).toEqual(["link", "notes"]);
  send(guest, "here", []);
  for (const id of ["notes", "link", "mindhead"]) {
    expect(existsSync(join(home, dir, id))).toBe(true);
    expect(existsSync(join(home, dir, id, "SKILL.md"))).toBe(false);
  }
});

test("a missing folder is restored, but a new one of the same name belongs to the workspace", () => {
  const guest = new Skills(home, dir), path = join(home, dir, skill.id);
  send(guest, "here", [skill]);
  rmSync(path, { recursive: true });
  expect(send(guest, "here", [skill]).need).toEqual(["notes"]);
  expect(existsSync(join(path, "SKILL.md"))).toBe(true);
  renameSync(path, join(home, "old"));
  mkdirSync(path);
  expect(send(guest, "here", [{ ...skill, rev: "two" }]).skipped).toEqual(["notes"]);
  send(guest, "here", []);
  expect(existsSync(path)).toBe(true);
});

test("the workspace checks paths before replacing anything", () => {
  const guest = new Skills(home, dir);
  send(guest, "here", [skill]);
  expect(() => guest.put("here", { ...skill, id: "../out" })).toThrow();
  expect(() => guest.put("here", { ...skill, rev: "two", files: { "../out": b64("no") } })).toThrow();
  expect(existsSync(join(home, dir, "notes/SKILL.md"))).toBe(true);
  expect(existsSync(join(home, dir, "out"))).toBe(false);
});

test("a link or a file where the skills folder should be is refused, and nothing is written through it", () => {
  const guest = new Skills(home, dir), root = join(home, dir), elsewhere = join(home, "elsewhere");
  const refused = "use a directory, not a file or link";
  expect(() => new Skills(home).plan("here", [])).toThrow("set a skills folder");
  mkdirSync(join(home, ".agents"));
  mkdirSync(elsewhere);
  symlinkSync(elsewhere, root);
  expect(() => guest.plan("here", [skill])).toThrow(refused);
  expect(() => guest.put("here", skill)).toThrow(refused);
  expect(readdirSync(elsewhere)).toEqual([]);
  rmSync(root);
  writeFileSync(root, "a file of the workspace");
  expect(() => guest.plan("here", [])).toThrow(refused);
  expect(readFileSync(root, "utf8")).toBe("a file of the workspace");
  // The same goes for a folder above it.
  rmSync(join(home, ".agents"), { recursive: true });
  symlinkSync(elsewhere, join(home, ".agents"));
  expect(() => guest.plan("here", [])).toThrow(refused);
  expect(readdirSync(elsewhere)).toEqual([]);
});

test("a link or a file in the place of one skill's folder is skipped, not followed and not deleted", () => {
  const guest = new Skills(home, dir), root = join(home, dir), elsewhere = join(home, "elsewhere");
  mkdirSync(root, { recursive: true });
  mkdirSync(elsewhere);
  symlinkSync(elsewhere, join(root, "linked"));
  writeFileSync(join(root, "file"), "the workspace's own file");
  const skills = [{ ...skill, id: "linked" }, { ...skill, id: "file" }];
  expect(guest.plan("here", skills)).toEqual({ need: [], skipped: ["linked", "file"] });
  for (const s of skills) expect(guest.put("here", s).skipped).toEqual([s.id]);
  expect(readdirSync(elsewhere)).toEqual([]);
  guest.plan("here", []);
  expect(lstatSync(join(root, "linked")).isSymbolicLink()).toBe(true);
  expect(readFileSync(join(root, "file"), "utf8")).toBe("the workspace's own file");
  expect(readdirSync(root).sort()).toEqual(["file", "linked"]);
});

test("after a lost record a folder is adopted only if it is exactly what was sent", () => {
  const root = join(home, dir), md = (path: string) => writeFileSync(join(path, "SKILL.md"), Buffer.from(files["SKILL.md"], "base64"));
  const first = { ...skill, files: { ...files, "bin/run": b64("go"), "references/a.md": b64("see") }, exec: ["bin/run"] };
  const copy = (id: string, change: (path: string) => void = () => {}) => {
    const path = join(root, id);
    for (const sub of ["bin", "references"]) mkdirSync(join(path, sub), { recursive: true });
    md(path);
    writeFileSync(join(path, "bin/run"), "go");
    writeFileSync(join(path, "references/a.md"), "see");
    change(path);
    return { ...first, id };
  };
  send(new Skills(home, dir), "here", [first]);
  rmSync(join(home, ".mindhead/skills.json"));
  const guest = new Skills(home, dir);
  expect(guest.plan("here", [first])).toEqual({ need: ["notes"], skipped: [] });
  expect(guest.put("here", first)).toEqual({ skipped: [] });
  // It is ours from then on: a new revision replaces it, and taking it back removes it.
  send(guest, "here", [{ ...skill, rev: "two" }]);
  expect(existsSync(join(root, "notes/references"))).toBe(false);
  send(guest, "here", []);
  expect(existsSync(join(root, "notes"))).toBe(false);

  // Anything else is the workspace's own, and stays that way.
  const others = [
    copy("edited", (p) => writeFileSync(join(p, "SKILL.md"), "edited")),
    copy("extra", (p) => writeFileSync(join(p, "extra"), "")),
    copy("missing", (p) => rmSync(join(p, "references/a.md"))),
    copy("empty-dir", (p) => mkdirSync(join(p, "references/empty"))),
    copy("not-exec", (p) => chmodSync(join(p, "bin/run"), 0o644)),
    copy("exec", (p) => chmodSync(join(p, "SKILL.md"), 0o755)),
    copy("linked", (p) => { rmSync(join(p, "references/a.md")); symlinkSync(join(home, "outside"), join(p, "references/a.md")); }),
  ];
  const ids = others.map((s) => s.id).sort(), lost = new Skills(home, dir);
  expect(lost.plan("here", others).need.sort()).toEqual(ids);
  for (const s of others) expect(lost.put("here", s)).toEqual({ skipped: [s.id] });
  // A later revision doesn't make them ours either.
  const next = others.map((s) => ({ ...s, rev: "two" }));
  expect(lost.plan("here", next).need.sort()).toEqual(ids);
  for (const s of next) expect(lost.put("here", s)).toEqual({ skipped: [s.id] });
  lost.plan("here", []);
  expect(readdirSync(root).sort()).toEqual(ids);
  expect(readFileSync(join(root, "edited/SKILL.md"), "utf8")).toBe("edited");
});

test("a record the workspace wrote itself doesn't keep the guest from starting", () => {
  const guest = new Skills(home, dir), record = join(home, ".mindhead/skills.json");
  mkdirSync(join(home, ".mindhead"), { recursive: true });
  const kept = { rev: "one", by: "here", folder: "1:2" };
  for (const text of [`{"../out":${JSON.stringify(kept)}}`, `{"notes":null,"two":{"rev":1}}`, `[${JSON.stringify(kept)}]`, `{"notes":${JSON.stringify(kept)}}`]) {
    writeFileSync(record, text);
    const started = new Skills(home, dir);
    rmSync(join(home, dir), { recursive: true, force: true });
    expect(started.plan("here", [skill]).need).toEqual(["notes"]);
  }
  for (const text of ["{", "null", `"notes"`]) {
    writeFileSync(record, text);
    expect(new Skills(home, dir).plan("here", []).need).toEqual([]);
  }
  expect(guest.plan("here", [skill]).need).toEqual(["notes"]);
});

test("find-skills stays in the library but no agent gets that copy", async () => {
  const id = "find-skills";
  store.skills.put({ ...skill, id, at: 1, description: "Old", projects: "all" });
  expect(central.get(id).description).toBe("Old");
  expect(central.library()).toEqual([]);
  expect(central.skillsFor({ projectId: "a", skills: [id], skillCopies: [{ ...skill, id, pick: id }] })).toEqual([]);
  expect(() => central.wanted([id], "codex")).toThrow("Rename");
  await expect(central.atStart([id], "codex")).rejects.toThrow("reserved");
  expect(() => central.put({ name: id, files })).toThrow("reserved");
  const guest = new Skills(home, dir);
  expect(guest.plan("here", [{ id, rev: "old" }]).need).toEqual([]);
  expect(() => guest.put("here", { ...skill, id })).toThrow("reserved");
  const { guides } = await import("../../src/guest/supervisor.ts");
  expect(Object.keys(guides())).toEqual(["mindhead"]);
  expect(guides("orchestrator")[id]).toBe("/opt/mindhead/find-skills.md");
});

test("on upgrade the guest takes back only the recorded find-skills folder", () => {
  const path = join(home, dir, "find-skills");
  const record = join(home, ".mindhead/skills.json");
  mkdirSync(dirname(record), { recursive: true });
  mkdirSync(path, { recursive: true });
  const st = statSync(path);
  writeFileSync(record, JSON.stringify({ "find-skills": { rev: "old", by: "here", folder: `${st.ino}:${st.birthtimeMs}` } }));
  new Skills(home, dir);
  expect(existsSync(path)).toBe(false);
  mkdirSync(path);
  writeFileSync(join(path, "mine"), "");
  new Skills(home, dir);
  expect(existsSync(join(path, "mine"))).toBe(true);
});
