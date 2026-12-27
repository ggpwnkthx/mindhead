/** The public skill repositories that come with Mindhead. None of this asks GitHub: the sources are repositories in a temporary directory. */

import { afterAll, beforeEach, expect, spyOn, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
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
import { DEFAULT_REPOS, fetchFailed, GUIDE, GUIDE_HEAD, notFetched, repoName } from "../../src/shared/default-repos.ts";
import type { AppState } from "../../src/shared/types.ts";
import { OFFLINE, tempDir } from "../home.ts";
import { git, skillRepo } from "../skill-repo.ts";
import { standIn } from "./fake-store.ts";

const config = (value: object) => writeFileSync(paths.configFile(), JSON.stringify({ ...JSON.parse(OFFLINE), ...value }));
beforeEach(() => config({ defaultSkillRepos: true }));
/** Git takes `to` for `from`, the longest match first. Whatever has no such stand-in ends at a folder that isn't there, so nothing here can reach the network. */
function reroute(routes: Record<string, string> = {}): void {
  // Nor does a proxy of the person who runs this get between git and the server in `stalled`.
  const all = [["http.proxy", ""], ...Object.entries({ "https://": "/nonexistent/", ...routes }).map(([from, to]) => [`url.${to}.insteadOf`, from])];
  process.env.GIT_CONFIG_COUNT = String(all.length);
  all.forEach(([key, value], i) => Object.assign(process.env, { [`GIT_CONFIG_KEY_${i}`]: key, [`GIT_CONFIG_VALUE_${i}`]: value }));
}
beforeEach(() => reroute());
afterAll(() => {
  writeFileSync(paths.configFile(), OFFLINE);
  for (const name of Object.keys(process.env)) if (/^GIT_CONFIG_(COUNT|KEY_|VALUE_)/.test(name)) delete process.env[name];
});

function skill(dir: string, path: string): void {
  mkdirSync(join(dir, path), { recursive: true });
  writeFileSync(join(dir, path, "SKILL.md"), `---\nname: ${path.split("/").at(-1)}\ndescription: Test it.\n---\n`);
}
function commit(dir: string): string {
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "more");
  return Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: dir }).stdout.toString().trim();
}
/** The commit that adds one more skill. */
const commitOf = (path: string): string => { skill(source, path); return commit(source); };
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
  // The window goes by how this starts to tell that the entry says it, too.
  const failed = await repos.update(ONE).catch((err: Error) => err.message);
  expect(get(ONE).waiting?.problem).toBeTruthy();
  expect(failed).toBe(fetchFailed(ONE) + get(ONE).waiting!.problem);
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

const folder = (id: string) => join(home, "bare", new Bun.CryptoHasher("sha256").update(id).digest("hex") + ".git");
/** A server on this machine that takes the request for the first default and never answers. */
async function stalled(job: (repos: SkillRepos, fetching: Promise<void>) => Promise<void>): Promise<void> {
  const asked = Promise.withResolvers<void>();
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 0, fetch: () => { asked.resolve(); return new Promise<Response>(() => {}); } });
  try {
    defaults[ONE]!.url = `http://127.0.0.1:${server.port}/one`;
    const repos = open();
    const fetching = repos.start();
    await asked.promise;
    await job(repos, fetching);
  } finally {
    server.stop(true);
  }
}

test("one that is removed while its fetch hangs leaves nothing behind when Mindhead stops then", async () => {
  await stalled(async (repos, fetching) => {
    repos.remove(ONE);
    repos.stop();
    // The process may end here: the fetch had no chance to clear its folder away.
    expect(existsSync(folder(ONE))).toBe(true);
    // Not one of ours.
    mkdirSync(join(home, "bare/other"));
    const next = open().start();
    expect(existsSync(folder(ONE))).toBe(false);
    await Promise.all([fetching, next]);
    expect(ids()).toEqual([TWO, THREE]);
    expect(existsSync(folder(ONE))).toBe(false);
    expect(existsSync(folder(TWO))).toBe(true);
    expect(existsSync(join(home, "bare/other"))).toBe(true);
    expect(JSON.parse(store.settings.get("defaultSkillRepos")!.value)).toContain(ONE);
  });
});

test("folders without a repository go at the start, also when the defaults are switched off", async () => {
  await open().add("acme/own");
  mkdirSync(folder("acme/lost"));
  config({ defaultSkillRepos: false });
  await open().start();
  expect(existsSync(folder("acme/lost"))).toBe(false);
  expect(existsSync(folder("acme/own"))).toBe(true);
});

test("what comes after the download gives up too, once Mindhead stops or the repository is removed", async () => {
  for (const end of ["stop", "remove"] as const) {
    store = new Store(":memory:");
    const repos = open();
    const spawn = Bun.spawn;
    let ended = false;
    const spy = spyOn(Bun, "spawn").mockImplementation(((argv: string[], opts: object) => {
      if (argv.includes("ls-tree") && !ended) {
        ended = true;
        if (end === "stop") repos.stop();
        else for (const id of ids()) repos.remove(id);
      }
      return spawn(argv, opts);
    }) as typeof Bun.spawn);
    try {
      await repos.start();
    } finally {
      spy.mockRestore();
    }
    expect(ended).toBe(true);
    // Nothing is noted at the entry, so the error isn't the one that says so.
    if (end === "stop") await expect(repos.update(ONE)).rejects.toThrow(`Mindhead stopped before ${ONE} was fetched`);
    if (end === "stop") for (const r of store.skillRepos.all()) expect(r).toMatchObject({ skills: [], waiting: {} });
    else {
      expect(ids()).toEqual([]);
      expect(readdirSync(join(home, "bare"))).toEqual([]);
    }
  }
});

test("one that is removed while its fetch hangs can be added again at once", async () => {
  await stalled(async (repos, fetching) => {
    // Somebody waits for it, and hears what became of it.
    const waiting = repos.update(ONE).catch((err: Error) => err.message);
    repos.remove(ONE);
    const again = await repos.add(ONE, ["shop"]);
    expect(again.skills.map((s) => s.name)).toContain("plan");
    expect(await waiting).toContain(`${ONE} was removed`);
    await fetching;
    expect(get(ONE)).toEqual(again);
    expect((await repos.pick(`${ONE}/plan`)).id).toBe("plan");
  });
});

test("what is left out goes by the repository, however its address is typed, and not by its name alone", async () => {
  defaults = { [ONE]: { ...DEFAULTS[ONE], without: [".agents", "tests"] } };
  const [owner, name] = ONE.split("/") as [string, string];
  const names = async (input: string, id: string = ONE) => {
    reroute({ [input.startsWith("https://") ? input.replace(/\/$/, "") : `https://github.com/${ONE}`]: source });
    const repos = new SkillRepos({ store, changed() {}, project: (id: string) => ({ id }) } as unknown as Controller, undefined, () => join(home, "bare"), defaults);
    const { skills } = await repos.add(input);
    for (const s of skills) expect((await repos.pick(s.id)).rev).toBe(s.rev);
    repos.remove(id);
    return skills.map((s) => s.name).sort();
  };
  const shouted = `${owner.toUpperCase()}/${name}`;
  for (const same of [ONE, `${ONE}/`, `https://github.com/${ONE}`, `https://GitHub.com/${ONE}`, `https://github.com/${ONE}/`, `https://GITHUB.com:443/${ONE}.git`]) expect(await names(same)).toEqual(["plan"]);
  expect(await names(`https://github.com/${shouted}`, shouted)).toEqual(["plan"]);
  for (const other of [`https://git.example.org/${ONE}`, `https://github.com.example.org/${ONE}.git`]) expect(await names(other)).toEqual(["fixture", "plan", "plugin-work"]);
});

test("a skill around a folder that is left out has none of its files", async () => {
  writeFileSync(join(source, "SKILL.md"), "---\nname: whole\ndescription: Test it.\n---\n");
  // It would rule the skill out, were it one of its files.
  symlinkSync("SKILL.md", join(source, "tests/fixture/alias"));
  commit(source);
  const repos = open();
  await repos.add(THREE, ["shop"]);
  const id = `${THREE}/whole`;
  const listed = get(THREE).skills.find((s) => s.id === id)!;
  expect(listed.why).toBeUndefined();
  expect(listed.files.map((f) => f.path)).toContain("skills/plan/SKILL.md");
  expect(listed.files.filter((f) => /^(\.agents|tests)\//.test(f.path))).toEqual([]);
  for (const given of [await repos.pick(id), await repos.get("shop", id)]) {
    expect(Object.keys(given.files).sort()).toEqual(listed.files.map((f) => f.path).sort());
    expect(given.rev).toBe(listed.rev);
  }
  expect(await repos.inspect(id, listed.commit)).toContain("name: whole");
  // So a change there is none of the skill.
  writeFileSync(join(source, "tests/fixture/more"), "more");
  commit(source);
  expect(await repos.update(THREE)).toMatchObject({ added: [], changed: [], gone: [] });
  expect((await repos.pick(id)).rev).toBe(listed.rev);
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

test("one that is there under another spelling is not given a second time", async () => {
  const url = `https://github.com/${TWO}.git`;
  const shouted = "Obra/Superpowers";
  defaults = { [TWO]: { ...defaults[TWO]!, url } };
  reroute({ [`https://github.com/${shouted}`]: source, [url]: source });
  const repos = new SkillRepos({ store, changed() {}, project: (id: string) => ({ id }) } as unknown as Controller, undefined, () => join(home, "bare"), defaults);
  await repos.add(shouted, ["shop"]);
  const own = structuredClone(get(shouted));
  defaults[TWO]!.commit = commitOf("skills/newer");
  await repos.start();
  expect(store.skillRepos.all()).toEqual([own]);
  // It counts as given: once removed, it stays away.
  repos.remove(shouted);
  await repos.start();
  expect(ids()).toEqual([]);
});

test("an index from before anything was left out can be read until the update", async () => {
  const { without } = defaults[THREE]!;
  delete defaults[THREE]!.without;
  await open().add(THREE, ["shop"]);
  // As it was stored then.
  expect(get(THREE)).not.toHaveProperty("without");
  defaults[THREE]!.without = without;
  const repos = open();
  await repos.start();
  const id = `${THREE}/plugin-work`;
  const { commit: pin, rev } = get(THREE).skills.find((s) => s.id === id)!;
  expect((await repos.pick(id, pin)).rev).toBe(rev);
  expect((await repos.get("shop", id)).rev).toBe(rev);
  expect(await repos.inspect(id, pin)).toContain("name: plugin-work");
  expect((await repos.update(THREE)).gone.sort()).toEqual([`${THREE}/fixture`, id]);
  expect(get(THREE)).toMatchObject({ commit: pin, without, projects: ["shop"] });
  await expect(repos.pick(id, pin)).rejects.toThrow("current commit");
  expect((await repos.pick(`${THREE}/plan`)).id).toBe("plan");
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
    // Should the CLI not take the server below for Mindhead, it starts one of its own. That one must not fetch anything either.
    mkdirSync(join(at, "config"));
    writeFileSync(join(at, "config/config.json"), OFFLINE);
    mkdirSync(join(at, "state"));
    writeFileSync(join(at, "state/server.json"), JSON.stringify({ url: `http://127.0.0.1:${server.port}`, token: "t" }));
    const run = async (...args: string[]) => {
      const child = Bun.spawn([process.execPath, join(import.meta.dir, "../../src/cli/main.ts"), "skill", "repo", ...args], { env: { ...process.env, MINDHEAD_HOME: at, no_proxy: "127.0.0.1", NO_PROXY: "127.0.0.1" }, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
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
