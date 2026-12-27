/** The public skill repositories that come with Mindhead. None of this asks GitHub: the sources are repositories in a temporary directory. */

import { afterAll, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import type { Controller } from "../../src/core/controller.ts";
import { loadConfig } from "../../src/core/config.ts";
import { paths } from "../../src/core/paths.ts";
import { type DefaultRepo, DEFAULTS, SkillRepos } from "../../src/core/skill-repos.ts";
import { Store } from "../../src/core/store.ts";
import { DemoBackend } from "../../src/demo/backend.ts";
import { demoApi } from "../../src/demo/api.ts";
import { demoState } from "../../src/demo/state.ts";
import { DEFAULT_REPOS, GUIDE, GUIDE_HEAD, notFetched, repoName } from "../../src/shared/default-repos.ts";
import type { AppState } from "../../src/shared/types.ts";
import { OFFLINE, tempDir } from "../home.ts";
import { git, skillRepo } from "../skill-repo.ts";
import { standIn } from "./fake-store.ts";

const config = (value: object) => writeFileSync(paths.configFile(), JSON.stringify({ ...JSON.parse(OFFLINE), ...value }));
beforeEach(() => config({ defaultSkillRepos: true }));
afterAll(() => writeFileSync(paths.configFile(), OFFLINE));

function skill(dir: string, path: string): void {
  mkdirSync(join(dir, path), { recursive: true });
  writeFileSync(join(dir, path, "SKILL.md"), `---\nname: ${path.split("/").at(-1)}\ndescription: Test it.\n---\n`);
}
function commit(dir: string): string {
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "more");
  return Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: dir }).stdout.toString().trim();
}
const made = skillRepo((dir) => { for (const path of ["skills/plan", ".agents/skills/plugin-work", "tests/fixture"]) skill(dir, path); commit(dir); });

const [ONE, TWO, THREE] = [DEFAULT_REPOS[0].id, DEFAULT_REPOS[1].id, DEFAULT_REPOS[2].id];
let home: string, source: string, away: string, store: Store, defaults: Record<string, DefaultRepo>;
/** Mindhead as it is after another start: the same store and folder, nothing else. */
function open(): SkillRepos {
  const app = { store, changed() {}, project: (id: string) => ({ id }) } as unknown as Controller;
  return new SkillRepos(app, (id) => ({ id, url: source }), () => join(home, "bare"), defaults);
}
const get = (id: string) => store.skillRepos.get(id)!;
const ids = (): string[] => store.skillRepos.all().map((r) => r.id);

beforeEach(() => {
  home = tempDir("default-repos-");
  source = join(home, "source");
  away = join(home, "away");
  made.copy(source);
  const pin = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: source }).stdout.toString().trim();
  store = new Store(":memory:");
  defaults = Object.fromEntries([ONE, TWO, THREE].map((id) => [id, { url: source, commit: pin }]));
  defaults[THREE]!.without = [".agents", "tests"];
});

test("a new installation has the three at once, then fetches the commits this release names", async () => {
  skill(source, "skills/newer");
  const newer = commit(source);
  const pin = defaults[ONE]!.commit;
  const repos = open();
  const fetching = repos.start();
  // Nobody waited for anything yet.
  expect(ids()).toEqual([ONE, TWO, THREE]);
  for (const r of store.skillRepos.all()) {
    expect(r).toMatchObject({ commit: pin, skills: [], projects: [], waiting: {} });
    expect(notFetched(r)).toContain("Not fetched yet");
  }
  await fetching;
  for (const r of store.skillRepos.all()) {
    expect(r.waiting).toBeUndefined();
    expect(r.commit).toBe(pin);
  }
  expect(get(ONE).skills.map((s) => s.name).sort()).toEqual(["fixture", "plan", "plugin-work"]);
  // From there on it is a repository like any other.
  expect(await repos.update(ONE)).toMatchObject({ commit: newer, added: [`${ONE}/newer`] });
});

test("what a default leaves out stays out, also after an update and when it is added by hand", async () => {
  const repos = open();
  await repos.start();
  const names = () => get(THREE).skills.map((s) => s.name);
  expect(names()).toEqual(["plan"]);
  skill(source, ".agents/skills/more-plugin-work");
  commit(source);
  await repos.update(THREE);
  expect(names()).toEqual(["plan"]);
  repos.remove(THREE);
  await repos.add(THREE);
  expect(names()).toEqual(["plan"]);
});

test("no project can use one before the person picks it", async () => {
  const repos = open();
  await repos.start();
  const id = `${ONE}/plan`;
  expect(get(ONE).skills.map((s) => s.id)).toContain(id);
  expect(store.skillRepos.all().flatMap((r) => r.projects)).toEqual([]);
  expect(repos.list("shop")).toEqual([]);
  await expect(repos.get("shop", id)).rejects.toThrow("can't use");
  repos.share(ONE, ["shop"]);
  expect((await repos.get("shop", id)).id).toBe("plan");
  expect(repos.list("other")).toEqual([]);
});

test("a failed fetch is noted at the entry only, and tried again by hand and at the next start", async () => {
  renameSync(source, away);
  const repos = open();
  await repos.start(); // Doesn't throw.
  for (const r of store.skillRepos.all()) {
    expect(r.skills).toEqual([]);
    expect(r.waiting?.problem).toBeTruthy();
    expect(notFetched(r)).toBe("It couldn't be fetched yet. Mindhead tries again the next time it starts.");
  }
  // A choice made meanwhile is kept.
  repos.share(TWO, ["shop"]);
  await expect(repos.update(ONE)).rejects.toThrow(`${ONE} couldn't be fetched yet`);
  expect(get(ONE).waiting?.problem).toBeTruthy();
  renameSync(away, source);
  const { added } = await repos.update(ONE);
  expect(added).toHaveLength(3);
  expect(get(ONE).waiting).toBeUndefined();
  expect(get(TWO).waiting?.problem).toBeTruthy();
  await open().start();
  expect(store.skillRepos.all().filter((r) => r.waiting)).toEqual([]);
  expect(get(TWO).projects).toEqual(["shop"]);
});

test("asking for one that is on its way waits for it instead of failing", async () => {
  const repos = open();
  const fetching = repos.start();
  expect((await repos.update(TWO)).added).toHaveLength(3);
  await fetching;
});

test("a removed default stays away, and only a new one is given later", async () => {
  await open().start();
  open().remove(TWO);
  await open().start();
  expect(ids()).toEqual([ONE, THREE]);
  defaults["acme/fourth"] = { url: source, commit: defaults[ONE]!.commit };
  await open().start();
  expect(ids()).toEqual([ONE, THREE, "acme/fourth"]);
  for (const id of ids()) open().remove(id);
  await open().start();
  expect(ids()).toEqual([]);
  await open().add(TWO);
  await open().start();
  expect(ids()).toEqual([TWO]);
});

test("one that is removed while it is fetched is gone, with its files", async () => {
  const repos = open();
  const fetching = repos.start();
  repos.remove(ONE);
  await fetching;
  expect(ids()).toEqual([TWO, THREE]);
  expect(readdirSync(join(home, "bare"))).toHaveLength(2);
});

test("an installation from before gets them once, and keeps what it had", async () => {
  await open().add("acme/own", ["shop"]);
  await open().add(ONE, ["shop"]);
  const own = structuredClone(get(ONE));
  await open().start();
  expect(ids()).toEqual(["acme/own", ONE, TWO, THREE]);
  expect(get(ONE)).toEqual(own);
  open().remove(ONE);
  open().remove(THREE);
  await open().start();
  expect(ids()).toEqual(["acme/own", TWO]);
});

test("the switch leaves them out, and a configuration that can't be read doesn't stop the start", async () => {
  config({ defaultSkillRepos: false });
  await open().start();
  expect(ids()).toEqual([]);
  expect(existsSync(join(home, "bare"))).toBe(false);
  writeFileSync(paths.configFile(), "{");
  await open().start();
  expect(ids()).toEqual([]);
  // What every other test starts with.
  writeFileSync(paths.configFile(), OFFLINE);
  expect(loadConfig().defaultSkillRepos).toBe(false);
});

test("each default names a whole commit on GitHub, and the plugin's own folders are left out", () => {
  expect(Object.keys(DEFAULTS)).toEqual(DEFAULT_REPOS.map((r) => r.id));
  for (const { id, name } of DEFAULT_REPOS) {
    expect(DEFAULTS[id].url).toBe(`https://github.com/${id}.git`);
    expect(DEFAULTS[id].commit).toMatch(/^[0-9a-f]{40}$/);
    expect(repoName({ id, url: DEFAULTS[id].url })).toBe(name);
    // As it is when a person adds it by its name, and when it is somebody else's.
    expect(repoName({ id, url: `https://github.com/${id}` })).toBe(name);
    expect(repoName({ id, url: `https://git.example.org/${id}` })).toBeUndefined();
  }
  expect(DEFAULTS["EveryInc/compound-engineering-plugin"].without).toEqual([".agents", "tests"]);
});

let state: AppState;
standIn({ useApp: () => state });
const { SkillRepositories } = await import("../../src/web/skill-repos.tsx");
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

test("the window shows the guide as a table, the three by name and id, and one that isn't fetched calmly", () => {
  state = demoState();
  const html = renderToStaticMarkup(<SkillRepositories />);
  expect(html.match(/<th scope="col">/g)).toHaveLength(2);
  for (const [priority, choice] of GUIDE) expect(html).toContain(`<tr><th scope="row">${priority}</th><td>${choice}</td></tr>`);
  for (const { id, name } of DEFAULT_REPOS) expect(html).toContain(`<h2 class="grow">${name} <small class="muted">${id}</small></h2>`);
  expect(text(html)).toContain("It couldn't be fetched yet. Mindhead tries again the next time it starts.");
  expect(html).toContain("Try again");
  expect(html).not.toContain(`${ONE})`);
  // One that was removed can be had again with a click, next to the suggestions from before.
  state.skillRepos = state.skillRepos.filter((r) => r.id !== ONE);
  const without = text(renderToStaticMarkup(<SkillRepositories />));
  for (const offer of ["anthropics/skills", "openai/skills", "vercel-labs/agent-skills", `Matt Pocock (${ONE})`]) expect(without).toContain(offer);
});

test("in the demo one can be fetched after all", async () => {
  const demo = new DemoBackend(demoState());
  const { added } = await demoApi(demo, 1)["skill.repo.update"]({ id: THREE });
  expect(added.length).toBeGreaterThan(0);
  expect(demo.state().skillRepos.find((r) => r.id === THREE)).not.toHaveProperty("waiting");
});

test("the command line lists the three, says which isn't fetched, and prints the guide", async () => {
  const state = demoState();
  const server = Bun.serve({ port: 0, fetch: (req) => (new URL(req.url).pathname === "/health" ? new Response("mindhead") : Response.json({ result: state })) });
  try {
    const at = tempDir("default-repos-cli-");
    mkdirSync(join(at, "state"));
    writeFileSync(join(at, "state/server.json"), JSON.stringify({ url: `http://127.0.0.1:${server.port}`, token: "t" }));
    const run = async (...args: string[]) => {
      const child = Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), "skill", "repo", ...args], { env: { ...process.env, MINDHEAD_HOME: at }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
      const [out, err] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
      expect(err).toBe("");
      return out;
    };
    const ls = await run("ls");
    for (const { id, name } of DEFAULT_REPOS) expect(ls).toContain(`${name}, ${id} at ${DEFAULTS[id].commit} · orchestrators for nobody`);
    expect(ls).toContain(`It couldn't be fetched yet. Mindhead tries again the next time it starts. To try now: mindhead skill repo update ${THREE}`);
    const guide = await run("guide");
    const rows = guide.split("\n").map((line) => line.split(/ {2,}/));
    for (const row of [GUIDE_HEAD, ...GUIDE]) expect(rows).toContainEqual([...row]);
    for (const { id, name } of DEFAULT_REPOS) expect(guide).toContain(`${name} is ${id}`);
  } finally {
    server.stop(true);
  }
});

test("the documentation has the same guide and pins", () => {
  const docs = readFileSync(join(import.meta.dir, "../../docs/SKILLS.md"), "utf8");
  for (const row of [GUIDE_HEAD, ...GUIDE]) expect(docs).toContain(`| ${row.join(" | ")} |`);
  for (const { id, name } of DEFAULT_REPOS) {
    expect(docs).toContain(`| ${name} | \`${id}\` |`);
    expect(docs).toContain(DEFAULTS[id].commit.slice(0, 10));
  }
});
