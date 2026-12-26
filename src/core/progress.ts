/** The stages of making a workspace, for whoever is waiting for it. */

import type { Step, Workspace } from "../shared/types.ts";

export const LABELS: Record<Step["id"], string> = {
  images: "Get the images",
  repository: "Send the repository",
  containers: "Create the containers",
  isolation: "Check the isolation",
  checkout: "Check out the code",
  engine: "Start the container engine",
  setup: "Run the setup command",
  agent: "Start the agent",
};
const LOG_LIMIT = 12_000;

export class Progress {
  private steps: Step[];
  private text = "";

  constructor(
    nested: boolean,
    setup: boolean,
    private readonly changed: (progress: NonNullable<Workspace["progress"]>, detail: string) => void,
  ) {
    const ids = (Object.keys(LABELS) as Step["id"][]).filter((id) => (id !== "engine" || nested) && (id !== "setup" || setup));
    this.steps = ids.map((id) => ({ id, label: LABELS[id], state: "todo" }));
  }

  begin(id: Step["id"]): void {
    this.end("done");
    this.steps = this.steps.map((s) => (s.id === id ? { ...s, state: "doing", startedAt: Date.now() } : s));
    this.emit(LABELS[id]);
  }

  log(line: string): void {
    this.text = `${this.text}${line.slice(0, 500)}\n`.slice(-LOG_LIMIT);
    this.emit(line);
  }

  /** Marks the step it was at, and says which that is. */
  fail(): Step["id"] | undefined {
    const at = this.steps.find((s) => s.state === "doing")?.id;
    this.end("failed");
    this.emit("");
    return at;
  }

  /** The steps it got to, since when and for how long. The last one may still go on. */
  reached(now = Date.now()): { step: Step["id"]; at: number; ms: number }[] {
    return this.steps.flatMap(({ id, startedAt: at, ms }) => (at === undefined ? [] : [{ step: id, at, ms: ms ?? now - at }]));
  }

  private end(state: "done" | "failed"): void {
    const now = Date.now();
    this.steps = this.steps.map((s) => (s.state === "doing" ? { ...s, state, ms: now - (s.startedAt ?? now) } : s));
  }

  private emit(detail: string): void {
    this.changed({ steps: this.steps, log: this.text }, detail);
  }
}
