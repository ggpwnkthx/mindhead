/**
 * A repository of skills for tests that need one to be there, made once and copied for
 * each test, which changes its own copy. Making one and fetching it takes git a dozen
 * processes, too much to do before every test.
 */

import { cpSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Controller } from "../src/core/controller.ts";
import type { SkillRepo } from "../src/shared/types.ts";
import { tempDir } from "./home.ts";

export function git(cwd: string, ...args: string[]): void {
  const r = Bun.spawnSync(["git", "-c", "user.name=T", "-c", "user.email=t@example.org", "-c", "core.fsync=none", ...args], { cwd });
  if (r.exitCode) throw new Error(r.stderr.toString());
}

/** `fill` writes into the repository and commits. */
export function skillRepo(fill: (source: string) => void) {
  let made: string | undefined;
  const fetched = new Map<string, { repo: SkillRepo; dir: string; name: string }>();
  return {
    /** A repository of the test's own, at `to`. */
    copy(to: string): void {
      if (!made) {
        const dir = tempDir("skill-source-");
        git(dir, "init", "-q");
        fill(dir);
        made = dir;
      }
      cpSync(made, to, { recursive: true });
    },
    /**
     * Leaves the store and `bare` as `app.skillRepos.add` does, for a source that is as
     * `copy` left it. The first time that is what runs, and what it did is copied after that.
     */
    async add(app: Controller, id: string, source: string, bare: string, projects: string[]): Promise<void> {
      const kept = fetched.get(id);
      if (kept) {
        cpSync(kept.dir, join(bare, kept.name), { recursive: true });
        app.store.skillRepos.put({ ...kept.repo, url: source, projects });
        return;
      }
      const before = new Set(existsSync(bare) ? readdirSync(bare) : []);
      const repo = await app.skillRepos.add(id, projects);
      const name = readdirSync(bare).find((n) => !before.has(n))!;
      const dir = join(tempDir("skill-bare-"), name);
      cpSync(join(bare, name), dir, { recursive: true });
      fetched.set(id, { repo: structuredClone(repo), dir, name });
    },
  };
}
