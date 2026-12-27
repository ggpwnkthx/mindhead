import { demoWish } from "../../src/demo/public-skills.ts";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, Task } from "../../src/shared/types.ts";
import type { Wait } from "../../src/shared/waiting.ts";

/** The demo with translations kept from starting by one thing after the other, and what is then said about it. */
export const CAUSES: { on: Wait["on"]; label: string; tone: string; why: RegExp; set(app: AppState, t: Task): void }[] = [
  { on: "tasks", label: "Waiting", tone: "held", why: /^Waits for payments, legacy-cleanup \(dropped\), and gone \(missing\)$/, set: (_, t) => { t.after = ["api-contract", "payments", "legacy-cleanup", "gone"]; } },
  { on: "paused", label: "Waiting", tone: "held", why: /^Paused$/, set: (app) => { app.projects.find((p) => p.id === "p_shop")!.orchestrator = { paused: "person" }; } },
  { on: "assessment", label: "Waiting", tone: "held", why: new RegExp(`^Waits for the assessment of ${demoWish.id}$`), set: (app, t) => { app.projects.find((p) => p.id === "p_shop")!.orchestrator = { assessSkills: true }; app.assessments = []; t.publicSkills = [demoWish]; } },
  { on: "approval", label: "Waiting", tone: "needs", why: new RegExp(`^Waits for you to approve ${demoWish.id}$`), set: (_, t) => { t.publicSkills = [demoWish]; } },
  { on: "archived", label: "Blocked", tone: "held", why: /^Waits for you to bring back the orchestrator$/, set: (app, t) => { t.publicSkills = [demoWish]; app.workspaces.find(w => w.id === "w_lead")!.archivedAt = 1; } },
  { on: "host", label: "Blocked", tone: "held", why: /^Waits for build-server$/, set: (_, t) => { t.hostId = "h_build"; } },
  { on: "host", label: "Blocked", tone: "held", why: /^Waits for a host that supports nesting$/, set: (app) => { app.workspaces.find(w => w.id === "w_lead")!.nested = true; for (const h of app.hosts) if (h.facts) h.facts.nesting = { ok: false }; } },
  { on: "service", label: "Blocked", tone: "held", why: /^Waits for OpenAI's limit until .*\d\d:\d\d$/, set: (_, t) => { t.held = { provider: "OpenAI", until: Date.now() + 60_000 }; } },
  { on: "removal", label: "Waiting", tone: "held", why: /^Waits for its last workspace to be removed$/, set: (_, t) => { t.leaving = ["w_flaky"]; } },
  { on: "room", label: "Next", tone: "next", why: /^Waits for room$/, set: () => {} },
];

export function kept({ set }: Pick<(typeof CAUSES)[number], "set">): { app: AppState; task: Task } {
  const app = demoState();
  const task = app.tasks.find((t) => t.name === "translations")!;
  task.held = undefined;
  set(app, task);
  return { app, task };
}
