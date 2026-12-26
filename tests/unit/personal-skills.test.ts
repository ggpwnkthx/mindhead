import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Controller } from "../../src/core/controller.ts";
import { Skills } from "../../src/core/skills.ts";
import { Store } from "../../src/core/store.ts";
import { FIXED_SKILLS, skillWhen } from "../../src/shared/skills.ts";
import type { WorkspaceConfig } from "../../src/shared/types.ts";

const files = (name: string, body = "first") => ({ "SKILL.md": btoa(`---\nname: ${name}\ndescription: Take notes\n---\n${body}\n`) });
const work = { id: "work", name: "work", projectId: "shop", harness: "claude" } as WorkspaceConfig;
let home: string;
let store: Store;
let skills: Skills;
let running: boolean;
let plans: { id: string; rev: string }[][];
let skips: string[];
let publicCopy: { id: string; rev: string; files: Record<string, string>; exec: string[]; pick: string; source: { repository: string; commit: string; path: string } };

function controller() {
  store = new Store(join(home, "state.db"));
  const config = (id: string) => store.workspaces.get(id)!;
  const app = {
    store,
    changed() {},
    logins: { store: { by: "controller" } },
    skillRepos: { pick: async () => publicCopy },
    workspaces: {
      config, all: () => [],
      get: (id: string) => ({ ...config(id), state: running ? "running" : "stopped", terminals: running ? [{ kind: "agent", running: true }] : [] }),
      link: () => ({ call: async (method: string, p: { skills: { id: string; rev: string }[] }) => {
        expect(method).toBe("skill.plan");
        plans.push(p.skills);
        return { need: [], skipped: [...skips] };
      } }),
    },
  } as unknown as Controller;
  skills = new Skills(app);
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "personal-skills-"));
  running = true;
  plans = [];
  skips = [];
  controller();
  store.workspaces.put(work);
  skills.put({ files: files("shared") });
  skills.put({ files: files("local"), projects: [] });
  publicCopy = { id: "remote", pick: "people/tools/remote", rev: "first-rev", files: files("remote"), exec: [], source: { repository: "people/tools", commit: "first-commit", path: "skills/remote" } };
});

afterEach(() => { store.close(); rmSync(home, { recursive: true, force: true }); });

test("a person's choices use one plan with shared skills and stay pinned through updates and a controller restart", async () => {
  const copies = await skills.atStart(["local", { id: publicCopy.pick, commit: "first-commit" }], "claude");
  store.workspaces.put({ ...work, skills: copies.map((s) => s.pick), skillCopies: copies });
  await skills.give(work.id);
  expect(plans.map((p) => p.map((s) => s.id))).toEqual([["shared", "local", "remote"]]);
  expect(store.workspaces.get(work.id)!.skillCopies![1]).toEqual(publicCopy);
  const first = publicCopy;
  publicCopy = { ...first, files: files("remote", "new"), rev: "second-rev", source: { ...first.source, commit: "second-commit" } };
  skills.remove("local");
  store.close();
  controller();
  const saved = store.workspaces.get(work.id)!;
  expect(skills.skillsFor(saved).find((s) => s.id === "remote")).toEqual(first);
  expect(skills.skillsFor(saved).some((s) => s.id === "local")).toBe(true);

  running = false;
  await skills.takeAsPerson(work.id, first.pick);
  expect(plans).toHaveLength(1);
  await skills.give(work.id);
  expect(plans[1]!.map((s) => s.id)).toEqual(["shared", "local"]);
});

test("a person can give to an independent child, with delivery timing and skipped folders reported", async () => {
  store.workspaces.put({ ...work, id: "child", parentId: work.id });
  skips = ["remote"];
  const result = await skills.giveAsPerson("child", publicCopy.pick);
  expect(result.why).toContain("workspace's own remote");
  expect(result.when).toBe(skillWhen("live", true));
  expect(skills.undelivered("child")).toEqual({ [publicCopy.pick]: result.why! });
  expect(store.workspaces.get(work.id)!.skills).toBeUndefined();
  expect(plans[0]!.map((s) => s.id)).toEqual(["shared", "remote"]);
  await skills.takeAsPerson("child", publicCopy.pick);
  expect(plans[1]!.map((s) => s.id)).toEqual(["shared"]);
});

test("task agents refuse both changes even if their own list is empty", async () => {
  store.workspaces.put({ ...work, id: "lead", role: "orchestrator" });
  store.workspaces.put({ ...work, id: "task", parentId: "lead" });
  store.workspaces.put({ ...work, id: "descendant", parentId: "task" });
  for (const id of ["task", "descendant"]) {
    await expect(skills.giveAsPerson(id, "local")).rejects.toThrow(FIXED_SKILLS);
    await expect(skills.takeAsPerson(id, "local")).rejects.toThrow(FIXED_SKILLS);
  }
  expect(plans).toEqual([]);
});

test("a personal copy wins its folder, and taking it back restores a shared skill", async () => {
  skills.put({ files: files("remote") });
  await skills.giveAsPerson(work.id, publicCopy.pick);
  expect(plans[0]!.filter((s) => s.id === "remote")).toEqual([{ id: "remote", rev: publicCopy.rev }]);
  await expect(skills.giveAsPerson(work.id, "remote")).rejects.toThrow("take it away first");
  await skills.takeAsPerson(work.id, publicCopy.pick);
  expect(plans[1]!.filter((s) => s.id === "remote")).toEqual([{ id: "remote", rev: store.skills.get("remote")!.rev }]);
  await expect(skills.atStart(["shared"], "shell")).rejects.toThrow("no skills folder");
});

test("reload commands and restart advice are distinct from live discovery", () => {
  expect(skillWhen("live", true)).toContain("running session");
  expect(skillWhen({ command: "/skills reload" }, true)).toContain("/skills reload");
  expect(skillWhen("restart", true)).toContain("started again");
  expect(skillWhen("live", false)).toContain("agent starts");
});
