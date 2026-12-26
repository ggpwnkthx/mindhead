/** Starts that fail: what there is to know about one at that moment, and how many there were on a host. */

import type { Step } from "../shared/types.ts";
import type { Engine } from "../engine/engine.ts";
import { pressure } from "../engine/probe.ts";
import { LABELS } from "./progress.ts";
import { plain } from "./untrusted.ts";

/** So many lines of a container's last output, and not more than that of each and of all. */
const LINES = 40;
const LINE_LIMIT = 300;
const OUTPUT_LIMIT = 6000;
const HOUR = 60 * 60_000;
/** So many failed starts are remembered. */
const FAILURES = 200;

/** Something a start waited for went wrong, and more is known than the error says. */
export class WaitError extends Error {
  constructor(message: string, readonly more: { facts?: string[]; container?: string } = {}) {
    super(message);
  }
}

/** Something a start waits for. */
export interface Wait {
  step: Step["id"];
  /** What is the matter if it fails: "the nested container engine didn't start". Without it, the error says that itself. */
  what?: string;
  /** The container it is about. */
  container: string;
  /** It is the container itself that has to come up. One that still runs is slow then, and not dead. */
  comingUp?: boolean;
}

/** The host when a start failed. */
export interface Moment {
  host: string;
  starting: number;
}

/** "0.4 s", "60 s", "15 min". */
export function took(ms: number): string {
  if (ms < 9950) return `${Math.round(ms / 100) / 10} s`;
  return ms < 120_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`;
}

const gb = (bytes: number) => `${(bytes / 2 ** 30).toFixed(1)} GB`;

/** How the host's engine sees a container. `well` is one that runs, and did so from the start. */
export function stateOf(inspect: any): { well: boolean; text: string } {
  if (!inspect) return { well: false, text: "is missing" };
  const s = inspect.State ?? {};
  const code = Number(s.ExitCode) || 0;
  const times = Number(inspect.RestartCount) || 0;
  // Both engines start it again when it ends, so that it runs at this moment doesn't mean much.
  const again = times ? `, restarted ${times} time${times === 1 ? "" : "s"}` : "";
  if (s.OOMKilled) return { well: false, text: `was killed because it ran out of memory (OOM)${again}` };
  if (s.Restarting || s.Status === "restarting") return { well: false, text: `is restarting after it exited with code ${code}${again}` };
  if (s.Running || s.Status === "running") return times ? { well: false, text: `keeps ending: it runs right now${again}${code ? `, last exit code ${code}` : ""}` } : { well: true, text: "is running" };
  if (["exited", "stopped", "dead"].includes(s.Status) || (!s.Status && s.ExitCode !== undefined)) return { well: false, text: `exited with code ${code}${again}${s.Error ? ` (${plain(s.Error, LINE_LIMIT)})` : ""}` };
  return { well: false, text: `isn't running (${plain(s.Status, 40) || "no state given"})${again}` };
}

/** Nothing here may fail or hang because of what it asks: then there is no answer. */
async function within<T>(ms: number, job: () => Promise<T>): Promise<T | undefined> {
  let timer: Timer | undefined;
  try {
    return await Promise.race([job(), new Promise<undefined>((done) => { timer = setTimeout(() => done(undefined), ms); })]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** The end of it, without colours and what else a terminal would act on. */
export function lastLines(text: string): string {
  const lines = plain(Bun.stripANSI(text), Number.MAX_SAFE_INTEGER).split("\n").slice(-LINES).map((line) => (line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line));
  while (lines.length > 1 && lines.reduce((sum, line) => sum + line.length + 1, 0) > OUTPUT_LIMIT) lines.shift();
  return lines.join("\n").trim();
}

/** The first line says what failed. Then come the facts, and what the container said is last, because it may be long. */
export async function explain(engine: Engine, wait: Wait, err: unknown, ms: number, moment: Moment, limitMs: number): Promise<string> {
  const error = err instanceof Error ? err.message : String(err);
  const { facts = [], container = wait.container } = err instanceof WaitError ? err.more : {};
  // The commands get less time than the wait for them: one that is cut off still tells what it had by then.
  const inner = Math.max(limitMs / 2, limitMs - 1000);
  const [found, output, now = {}] = await Promise.all([
    // An answer in a box of its own: a container that is missing is an answer, too.
    within(limitMs, async () => ({ state: stateOf(await engine.inspect(container, inner)) })),
    within(limitMs, () => engine.output(container, LINES, inner)),
    within(limitMs, () => pressure(engine, inner)),
  ]);
  const state = found?.state;

  let first = wait.what && !error.startsWith(wait.what) ? `${wait.what}: ${error}` : error;
  if (wait.what && state && !state.well) first = `${wait.what}: its container ${state.text}`;
  else if (wait.what && state && wait.comingUp) first = `${wait.what}: still starting after ${took(ms)}`;

  const cpus = engine.facts?.cpus;
  const host = [
    `${moment.starting} workspace${moment.starting === 1 ? "" : "s"} starting, with this one`,
    now.load !== undefined && `load ${now.load}${cpus ? ` on ${cpus} CPUs` : ""}`,
    now.memoryFree !== undefined && `${gb(now.memoryFree)} of memory free`,
    now.volumesFree !== undefined && `${gb(now.volumesFree)} free for volumes`,
  ].filter(Boolean).join(", ");
  const said = output === undefined ? undefined : lastLines(output);
  return [
    first,
    `Step: ${LABELS[wait.step]}. Waited: ${took(ms)}.`,
    ...(first.includes(error) ? [] : [`Error: ${error}`]),
    `Container ${container} ${state ? state.text : "is in a state the host's engine didn't tell"}.`,
    ...facts,
    `At that moment on ${moment.host}: ${host}.`,
    ...(state?.text === "is missing" ? [] : [said === undefined ? "Its output couldn't be read." : said ? `Its last output:\n${said}` : "It gave no output on stdout or stderr."]),
  ].join("\n");
}

export interface FailedStart {
  at: number;
  hostId: string;
  workspaceId: string;
  workspaceName: string;
  /** Left out when it failed before its first step. */
  step?: Step["id"];
  /** The first line of the message. */
  reason: string;
}

/** The starts that failed since Mindhead was started. */
export class FailedStarts {
  private list: FailedStart[] = [];
  private timer?: Timer;

  /** `changed` is called when one gets too old to count. */
  constructor(private readonly changed: () => void) {}

  add(failed: FailedStart): void {
    this.list = [...this.list, failed].slice(-FAILURES);
    this.expire();
  }

  all(): readonly FailedStart[] {
    return this.list;
  }

  lastHour(hostId: string, now = Date.now()): number {
    return this.list.filter((f) => f.hostId === hostId && f.at > now - HOUR).length;
  }

  stop(): void {
    clearTimeout(this.timer);
  }

  private expire(): void {
    clearTimeout(this.timer);
    const next = this.list.find((f) => f.at > Date.now() - HOUR);
    if (next) this.timer = setTimeout(() => { this.changed(); this.expire(); }, next.at + HOUR - Date.now() + 100).unref();
  }
}
