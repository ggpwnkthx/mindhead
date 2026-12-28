/**
 * How each workspace's branch stands to the origin.
 *
 * All of it is read from the mirror, from what Mindhead itself pushed, and
 * from what the git host says about a pull request. A workspace only says
 * which commit its branch started from. The mirrors of projects that somebody
 * works on are brought up to date every few minutes, so that something merged
 * at the origin shows without anybody asking.
 */

import type { OriginState, ProjectConfig, Workspace, WorkspaceConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";

const EVERY_MS = 2 * 60_000;
/** Nobody waits for the ones that go by themselves, but what somebody does ask for waits for them. */
const BY_ITSELF = { timeoutMs: 2 * 60_000 };

/** What was pushed last from a workspace. */
interface Published {
  branch: string;
  head: string;
  /** The pull request there was for the branch by then, if it was merged or closed already: that says nothing about this commit. */
  settled?: number;
}

/** One at a time for each key. Whoever asks while one is under way shares the next one, which sees everything done until now. */
class OneAtATime<T> {
  private readonly last = new Map<string, Promise<unknown>>();
  private readonly waiting = new Map<string, Promise<T>>();

  do(key: string, job: () => Promise<T>): Promise<T> {
    const shared = this.waiting.get(key);
    if (shared) return shared;
    const next = (this.last.get(key) ?? Promise.resolve()).then(() => {
      this.waiting.delete(key);
      return job();
    });
    this.waiting.set(key, next);
    this.last.set(key, next.catch(() => {}));
    return next;
  }
}

export class Origins {
  private timer?: Timer;
  private readonly ending = new AbortController();
  private readonly fetches = new OneAtATime<{ stale?: string }>();
  private readonly counts = new OneAtATime<void>();
  /** `landed`: the commit pushed last, if the main branch has it. */
  private readonly counted = new Map<string, { behind: number; landed?: string }>();
  private readonly told = new Map<string, string>();
  /** Projects that are being looked at by themselves just now. */
  private readonly busy = new Set<string>();

  constructor(private readonly app: Controller) {}

  start(): void {
    this.timer = setInterval(() => this.tick(), EVERY_MS).unref();
  }

  stop(): void {
    clearInterval(this.timer);
    this.ending.abort();
  }

  // ── What is known ──────────────────────────────────────────────────────

  of(w: WorkspaceConfig): OriginState | undefined {
    const counted = this.counted.get(w.id);
    const project = this.app.store.projects.get(w.projectId);
    const asked = project && this.app.mirror(project).asked;
    if (!counted || !asked) return undefined;
    const last = this.published(w.id);
    const pr = last && this.pr(w);
    const merged = !!last && (counted.landed === last.head || (pr?.state === "MERGED" && pr.number !== last.settled));
    return { behind: counted.behind, ...(last ? { published: { branch: last.branch, head: last.head, merged } } : {}), at: asked.at, ...(asked.stale ? { stale: asked.stale } : {}) };
  }

  published(id: string): Published | undefined {
    const kept = this.app.store.settings.get(`published:${id}`)?.value;
    return kept ? (JSON.parse(kept) as Published) : undefined;
  }

  /** The pull request that belongs to what a workspace published last. */
  pr(w: WorkspaceConfig) {
    const last = w.role && this.published(w.id);
    return this.app.store.prs.get(last ? `${w.id}/${last.branch}` : w.id);
  }

  /** Something was pushed. `settled`: see Published. */
  async pushed(id: string, now: { branch: string; head: string }, settled?: number): Promise<void> {
    const last = this.published(id);
    // The same once more changes nothing about whether it was merged.
    if (last?.branch !== now.branch || last.head !== now.head) this.app.store.settings.put({ id: `published:${id}`, value: JSON.stringify({ ...now, settled }) });
    await this.count(id);
    // The mirror hears of the new branch without anybody waiting for that.
    void this.update(this.app.project(this.app.workspaces.config(id).projectId), BY_ITSELF).catch(() => {});
  }

  forget(id: string): void {
    this.counted.delete(id);
    this.told.delete(id);
  }

  // ── Keeping it so ──────────────────────────────────────────────────────

  /** Counts again from what the mirror has. Never fails: what can't be counted stays as it was. */
  count(id: string): Promise<void> {
    return this.counts.do(id, async () => {
      const w = this.app.store.workspaces.get(id);
      const project = w && this.app.store.projects.get(w.projectId);
      if (!project) return;
      const mirror = this.app.mirror(project);
      if (!mirror.asked) return;
      const main = `refs/heads/${project.defaultBranch}`;
      const last = this.published(id);
      const [behind, landed] = await Promise.all([
        // Before its supervisor has said where the branch left the origin, it is where it was made from.
        mirror.count(this.app.workspaces.changes(id)?.base ?? w.base, main),
        last ? mirror.isAncestor(last.head, main) : false,
      ]);
      if (!this.app.store.workspaces.get(id)) return;
      this.counted.set(id, { behind, landed: landed ? last!.head : undefined });
      this.tell(w);
    }).catch(() => {});
  }

  /** Only what is different is worth an event. When the origin was asked goes along with the next one. */
  private tell(w: WorkspaceConfig): void {
    const now = JSON.stringify({ ...this.of(w), at: undefined });
    if (this.told.get(w.id) === now) return;
    this.told.set(w.id, now);
    this.app.changed();
  }

  /** Brings the project's mirror up to date, and then what is known about its workspaces. Throws only if there is no mirror yet, as the mirror does. */
  async update(project: ProjectConfig, opts: { timeoutMs?: number } = {}): Promise<{ stale?: string }> {
    try {
      return await this.fetches.do(project.id, () => this.app.mirror(project).update({ ...opts, signal: this.ending.signal }));
    } finally {
      void this.countAll(project.id);
    }
  }

  private workspaces(projectId: string): WorkspaceConfig[] {
    return this.app.store.workspaces.all().filter((w) => w.projectId === projectId && !w.archivedAt);
  }

  private async countAll(projectId: string): Promise<void> {
    await Promise.all(this.workspaces(projectId).map((w) => this.count(w.id)));
  }

  private tick(): void {
    const at = new Set(this.app.workspaces.all().filter((w) => w.state === "running").map((w) => w.projectId));
    for (const id of at) void this.refresh(id);
  }

  /** A workspace came up. Its project is looked at now if that wasn't done lately. */
  up(id: string): void {
    // It may be gone again by the time this is called.
    const projectId = this.app.store.workspaces.get(id)?.projectId;
    const project = projectId === undefined ? undefined : this.app.store.projects.get(projectId);
    if (!project) return;
    const asked = this.app.mirror(project).asked;
    if (asked && Date.now() - asked.at < EVERY_MS) void this.count(id);
    else void this.refresh(project.id);
  }

  /** The mirror and the open pull requests of a project, by itself: whatever goes wrong only makes it `stale`. */
  async refresh(projectId: string): Promise<void> {
    const project = this.app.store.projects.get(projectId);
    if (!project || this.busy.has(projectId) || this.ending.signal.aborted) return;
    this.busy.add(projectId);
    try {
      await this.update(project, this.app.mirror(project).begun ? BY_ITSELF : {}).catch(() => {});
      await this.countAll(projectId);
      // Only for those that run: the others are asked about when somebody looks at them or they come up.
      for (const w of this.workspaces(projectId)) {
        if (this.ending.signal.aborted) return;
        // One that was removed while the others were asked about is no longer there to look at.
        if (!this.app.store.workspaces.get(w.id)) continue;
        if (this.app.workspaces.get(w.id).state === "running" && this.pr(w)?.state === "OPEN") await this.app.askPr(w.id).catch(() => {});
      }
    } catch (err) {
      // Nobody waits for this, so nothing that goes wrong here may get any further: it would end Mindhead.
      console.error(`Looking at the origin of ${project.name}: ${err instanceof Error ? err.message : err}`);
    } finally {
      this.busy.delete(projectId);
    }
  }

  /** Somebody wants to see how one workspace stands now. */
  async look(id: string): Promise<Workspace> {
    const { workspaces } = this.app;
    const w = workspaces.config(id);
    const project = this.app.project(w.projectId);
    const pr = this.pr(w);
    // One that isn't running can't be counted, but the origin can still be asked about it.
    const done = await Promise.allSettled([
      workspaces.get(id).state === "running" ? workspaces.countChanges(id) : undefined,
      this.update(project),
      pr && pr.state !== "MERGED" ? this.app.askPr(id) : undefined,
    ]);
    await this.count(id);
    this.app.changed();
    // Whatever could be brought up to date is, before anybody hears of what couldn't.
    for (const d of done) if (d.status === "rejected") throw d.reason;
    return workspaces.get(id);
  }
}
