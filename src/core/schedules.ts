/** Prompts that run by themselves, each time in a new workspace. */

import type { Schedule } from "../shared/types.ts";
import type { Controller } from "./controller.ts";

export class Schedules {
  private timer?: Timer;

  constructor(private readonly app: Controller) {}

  start(): void {
    this.timer = setInterval(() => void this.tick(), 15_000);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  all(): Schedule[] {
    return this.app.store.schedules.all();
  }

  put(schedule: Schedule): Schedule {
    const next = nextRun(schedule.cron, Date.now());
    if (!next) throw new Error(`"${schedule.cron}" is not a cron expression that ever comes around`);
    if (!schedule.prompt.trim()) throw new Error("a schedule needs a prompt");
    // The project's model, if it's the project's harness, is looked up on each run.
    const { host } = this.app.project(schedule.projectId).defaults;
    const model = schedule.model ? this.app.logins.wanted({ ...schedule, hostId: host }) : schedule.model;
    const stored = this.app.store.schedules.put({ ...schedule, model, nextRunAt: schedule.enabled ? next : undefined });
    this.app.changed();
    return stored;
  }

  delete(id: string): void {
    this.app.store.schedules.delete(id);
    this.app.changed();
  }

  async run(id: string): Promise<void> {
    const s = this.app.store.schedules.get(id);
    if (!s) throw new Error("that schedule doesn't exist");
    this.app.store.schedules.put({ ...s, lastRunAt: Date.now() });
    await this.app.workspaces.create({ projectId: s.projectId, harness: s.harness, model: s.model, prompt: s.prompt, name: s.name });
  }

  private async tick(): Promise<void> {
    const now = Date.now();
    for (const s of this.all()) {
      if (!s.enabled || !s.nextRunAt || s.nextRunAt > now) continue;
      // Runs that were missed while Mindhead was off come to one run, not many.
      this.app.store.schedules.put({ ...s, nextRunAt: nextRun(s.cron, now) });
      await this.run(s.id).catch((err) => console.error(`schedule ${s.name}: ${err instanceof Error ? err.message : err}`));
    }
  }
}

/** Cron fields mean the controller's local time, which is how Bun reads them. */
export function nextRun(cron: string, after: number): number | undefined {
  try {
    return Bun.cron.parse(cron, new Date(after))?.getTime();
  } catch {
    return undefined;
  }
}
