import { afterAll, afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import type { ProjectConfig, RepoSummary, WorkspaceConfig } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { startForge, TOKEN } from "../forge.ts";
import { tempDir } from "../home.ts";

// Nothing of this machine's own git may help out.
Object.assign(process.env, { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" });
const { Controller } = await import("../../src/core/controller.ts");
const { createApi } = await import("../../src/server/api.ts");

const forge = startForge();
afterAll(forge.stop);

const there = forge.dir;
const inside = join(tempDir("origins-"), "agent");
forge.git("clone", "-q", "--shared", there, inside);
const git = (dir: string, ...args: string[]) => forge.git("-C", dir, ...args);
const commit = (dir: string, subject: string) => { git(dir, "commit", "-q", "--allow-empty", "-m", subject); return git(dir, "rev-parse", "HEAD"); };
// Advance the bare origin directly. Only the ancestry matters here.
function onMain(count = 1, merge?: string) {
  let head = git(there, "rev-parse", "main");
  for (let i = 0; i < count; i++) {
    head = git(there, "commit-tree", "main^{tree}", "-p", head, ...(merge ? ["-p", merge] : []), "-m", "Other");
  }
  git(there, "update-ref", "refs/heads/main", head);
}

let app: ControllerType;
let lead: WorkspaceConfig;
let project: ProjectConfig;
let n = 0;
let events = 0;

beforeEach(async () => {
  n++;
  const base = git(there, "rev-parse", "HEAD");
  git(inside, "checkout", "-q", "-B", `work-${n}`, base);
  project = { id: `prj${n}`, name: "shop", source: forge.repo, defaultBranch: "main", defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "open", allow: [] }, limits: { pids: 100 } }, publish: "ask" };
  lead = { id: `wsp${n}`, name: "lead", projectId: project.id, hostId: "local", harness: "claude", branch: `mindhead/lead-${n}`, base, role: "orchestrator", nested: false, egress: project.defaults.egress, limits: project.defaults.limits, image: "", createdAt: 1, launchedAt: 1 };
  app = new Controller();
  app.store.projects.put(project);
  add(lead);
  await app.logins.setGit({ url: forge.url, token: TOKEN });
  events = 0;
  app.changed = () => { events++; };
});
afterEach(() => {
  setSystemTime();
  app.origins.stop();
  for (const c of [app.store.prs, app.store.workspaces, app.store.projects, app.store.settings]) for (const x of c.all()) c.delete(x.id);
});

/** A workspace that runs, without a container: its repository is the clone, and its link leads there. */
function add(w: WorkspaceConfig, state = "running") {
  app.store.workspaces.put(w);
  const { workspaces } = app as any;
  workspaces.live.set(w.id, { state, agent: { state: "idle", since: 1 }, terminals: [], ports: [], link: { close() {}, call: async (method: string) => { if (method === "repo.status") return said(); throw new Error(`no ${method} here`); } } });
  workspaces.collect = async (id: string) => {
    const mirror = app.mirror(project);
    if (!existsSync(join(mirror.dir, "HEAD"))) await mirror.update();
    git(mirror.dir, "fetch", "-q", inside, `+HEAD:refs/mindhead/${id}/head`);
    return { ref: `refs/mindhead/${id}/head`, dirty: false, head: git(inside, "rev-parse", "HEAD") };
  };
}
const said = () => ({ files: [], ahead: 1, dirty: false, branch: git(inside, "branch", "--show-current"), head: git(inside, "rev-parse", "HEAD"), base: git(inside, "merge-base", "HEAD", lead.base), rev: "r1" });
const tells = (id: string, changes: Partial<RepoSummary>) => (app.workspaces as any).changed(id, { files: 0, additions: 0, deletions: 0, dirty: false, ahead: 0, ...changes });
const origin = (id = lead.id) => app.workspaces.get(id).origin;

test("behind: what the main branch got since the branch left it", async () => {
  expect(origin()).toBeUndefined();
  await app.origins.refresh(project.id);
  expect(origin()).toEqual({ behind: 0, at: expect.any(Number) });
  onMain(2);
  await app.origins.refresh(project.id);
  expect(origin()!.behind).toBe(2);
  // Nothing new is no news.
  const { at } = origin()!;
  events = 0;
  setSystemTime(at + 1000);
  await app.origins.refresh(project.id);
  expect(events).toBe(0);
  expect(origin()!.at).toBeGreaterThan(at);
  // It took one of them in, and says so.
  await tells(lead.id, { base: git(there, "rev-parse", "main~1") });
  expect(origin()!.behind).toBe(1);
  // A commit nobody here has heard of.
  await tells(lead.id, { base: "f".repeat(40) });
  expect(origin()!.behind).toBe(0);
});

test("published, and merged by ancestry, for every workspace", async () => {
  const plain = { ...lead, id: `${lead.id}x`, name: "plain", branch: `mindhead/plain-${n}`, role: undefined };
  add(plain);
  const head = commit(inside, "Work");
  await app.publish(plain.id, { pr: false });
  expect(origin(plain.id)!.published).toEqual({ branch: plain.branch, head, merged: false });
  expect(origin()!.published).toBeUndefined();
  // Further commits aren't published by being there.
  commit(inside, "More");
  await app.origins.refresh(project.id);
  expect(origin(plain.id)!.published).toEqual({ branch: plain.branch, head, merged: false });
  onMain();
  onMain(1, head);
  events = 0;
  await app.origins.refresh(project.id);
  expect(origin(plain.id)!.published!.merged).toBe(true);
  expect(events).toBeGreaterThan(0);
});

test("merged by a pull request whose commits the main branch doesn't have, and the next thing on a new branch", async () => {
  const first = commit(inside, `First ${n}`);
  await app.publish(lead.id);
  const one = app.workspaces.get(lead.id);
  expect(one.origin!.published).toEqual({ branch: `mindhead/first-${n}`, head: first, merged: false });
  expect(one.pr).toMatchObject({ state: "OPEN" });
  // Squashed there.
  const pull = forge.pulls[one.pr!.number - 1]!;
  Object.assign(pull, { state: "closed", merged: true });
  await app.origins.refresh(project.id);
  expect(app.workspaces.get(lead.id).pr).toMatchObject({ number: pull.number, state: "MERGED" });
  expect(origin()!.published!.merged).toBe(true);

  // What is pushed after that, to the same branch, isn't in that pull request.
  const second = commit(inside, `Second ${n}`);
  await app.publish(lead.id, { branch: `mindhead/first-${n}`, pr: false });
  expect(origin()!.published).toEqual({ branch: `mindhead/first-${n}`, head: second, merged: false });

  // Another branch, another pull request: the window hears of that one, not of the last one opened.
  await app.publish(lead.id, { branch: `mindhead/third-${n}` });
  const third = app.workspaces.get(lead.id).pr!;
  expect(third).toMatchObject({ state: "OPEN" });
  expect(third.number).not.toBe(pull.number);
  await app.publish(lead.id, { branch: `mindhead/first-${n}`, pr: false });
  expect(app.workspaces.get(lead.id).pr).toMatchObject({ number: pull.number, state: "MERGED" });
});

test("an origin that can't be asked is said to be so, and what was known stays", async () => {
  onMain();
  await app.origins.refresh(project.id);
  expect(origin()).toEqual({ behind: 1, at: expect.any(Number) });
  renameSync(forge.dir, `${forge.dir}.away`);
  try {
    await app.origins.refresh(project.id);
    expect(origin()).toEqual({ behind: 1, at: expect.any(Number), stale: expect.any(String) });
  } finally {
    renameSync(`${forge.dir}.away`, forge.dir);
  }
  await app.origins.refresh(project.id);
  expect(origin()!.stale).toBeUndefined();
});

test("one fetch at a time for a project, and only for projects that somebody works on", async () => {
  const mirror = app.mirror(project);
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  let calls = 0;
  mirror.update = async () => {
    calls++;
    started.resolve();
    await finish.promise;
    return {};
  };
  const update = () => app.origins.update(project);
  const first = [update(), update()];
  await started.promise;
  const queued = [update(), update()];
  await Promise.resolve();
  expect(calls).toBe(1);
  finish.resolve();
  await Promise.all([...first, ...queued]);
  expect(calls).toBe(2);

  const refreshed: string[] = [];
  app.origins.refresh = async (id) => { refreshed.push(id); };
  app.origins["tick"]();
  expect(refreshed).toEqual([project.id]);
  (app.workspaces as any).live.get(lead.id).state = "stopped";
  app.origins["tick"]();
  expect(refreshed).toEqual([project.id]);
});

test("repo.refresh answers when everything is up to date", async () => {
  const api = createApi(app);
  commit(inside, `Refresh ${n}`);
  await app.publish(lead.id);
  const { number } = app.workspaces.get(lead.id).pr!;
  Object.assign(forge.pulls[number - 1]!, { state: "closed", merged: true });
  onMain(3);
  const w = await api["repo.refresh"]({ id: lead.id });
  expect(w.changes).toMatchObject({ head: git(inside, "rev-parse", "HEAD"), base: lead.base, rev: "r1", branch: `work-${n}` });
  expect(w).toMatchObject({ pr: { number, state: "MERGED" }, origin: { behind: 3, published: { merged: true } } });
  // One that doesn't run can't be counted, but still be compared.
  (app.workspaces as any).live.get(lead.id).state = "stopped";
  onMain();
  expect((await api["repo.refresh"]({ id: lead.id })).origin!.behind).toBe(4);
  await expect(api["repo.refresh"]({ id: "nobody" })).rejects.toThrow("doesn't exist");
});

test("a workspace that is removed while its project is looked at doesn't end Mindhead", async () => {
  const other: WorkspaceConfig = { ...lead, id: `${lead.id}b`, name: "other", branch: `mindhead/other-${n}` };
  add(other);
  await app.origins.refresh(project.id);
  // The first one has an open pull request, and while that is asked about, the second one goes.
  app.store.prs.put({ id: lead.id, number: 1, url: "https://example.test/1", state: "OPEN" } as any);
  let asked = 0;
  (app as any).askPr = async () => { asked++; app.store.workspaces.delete(other.id); (app as any).workspaces.live.delete(other.id); };
  await app.origins.refresh(project.id);
  expect(asked).toBe(1);
  expect(() => app.workspaces.get(other.id)).toThrow("doesn't exist");
  // Nor one that is gone when it is said to have come up.
  expect(() => app.origins.up(other.id)).not.toThrow();
});
