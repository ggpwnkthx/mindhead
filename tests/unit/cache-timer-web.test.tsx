/** The timers on screen. The prompt cache countdown: in a row, beside the message box, the word before a large one goes cold, the wait for a person, and the switches for the timers. How the time is worked out is in timers.test.ts. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, jest, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { Workspace } from "../../src/shared/types.ts";
import { NOON, openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let prefs = { turnTimer: true, cacheTimer: true, theme: "dark", terminalSize: 13, picks: {} };
let went: string[] = [];
standIn({ useApp: () => state, usePrefs: () => prefs, setPrefs: (patch: object) => { prefs = { ...prefs, ...patch }; }, go: (to: string) => went.push(to) });
const page = openPage();
const { CacheAlerts, CacheLeft, CacheTimer, TurnFact, TurnTimer } = await import("../../src/web/timers.tsx");
const { AgentsTable } = await import("../../src/web/pages/agents.tsx");
const { SettingsView } = await import("../../src/web/settings.tsx");

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const some = state.workspaces.find((w) => w.id === "w_search_claude")!;
/** One whose last request went out at noon, and whose cache stays for five minutes after it. */
const idle = (over: Partial<Workspace["agent"]> = {}, id = "w1"): Workspace =>
  ({ ...some, id, name: id, agent: { state: "idle", since: NOON, cache: { at: NOON, ttlMs: 5 * MINUTE, tokens: 128_000 }, ...over } });
let w = idle();

beforeEach(() => {
  state = demoState();
  prefs = { ...prefs, turnTimer: true, cacheTimer: true };
  went = [];
  w = idle();
});
/** What the timer says and how it is coloured, or nothing where there is none. */
const shown = () => { const [el] = page.all(".cache"); return el && [el.textContent, el.className.replace("cache ", "")]; };

test("beside the message box it counts down by the second, is amber before it goes cold, says cold, and goes", async () => {
  await page.show(() => <CacheLeft w={w} />);
  expect(shown()).toEqual(["Cache 5:00 · 128k", "warm"]);
  await page.pass(SECOND);
  expect(shown()).toEqual(["Cache 4:59 · 128k", "warm"]);
  await page.pass(3 * MINUTE + 58 * SECOND);
  expect(shown()).toEqual(["Cache 1:01 · 128k", "warm"]);
  await page.pass(SECOND);
  expect(shown()).toEqual(["Cache 1:00 · 128k", "soon"]);
  expect(page.get(".cache").getAttribute("data-tip")).toContain("goes cold in 1:00");
  await page.pass(MINUTE);
  expect(shown()).toEqual(["Cache cold · 128k", "cold"]);
  expect(page.get(".cache").getAttribute("data-tip")).toContain("went cold");
  await page.pass(19 * SECOND);
  expect(shown()).toBeDefined();
  await page.pass(SECOND);
  expect(shown()).toBeUndefined();
});

test("a row of the list only has it once there is something to hurry for", async () => {
  await page.show(() => <CacheTimer w={w} />);
  expect(shown()).toBeUndefined();
  await page.pass(4 * MINUTE);
  expect(shown()).toEqual(["1:00 · 128k", "soon"]);
  // A narrow row leaves out how much it holds.
  expect(page.get(".cache .size").textContent).toBe(" · 128k");
  await page.pass(MINUTE);
  expect(shown()).toEqual(["cold · 128k", "cold"]);
  await page.pass(20 * SECOND);
  expect(shown()).toBeUndefined();
});

test("the table of all agents has it, under its heading and so without the word, which would cut off the size", async () => {
  state.workspaces = [w];
  await page.show(() => <AgentsTable agents={[w]} empty="" />);
  expect(shown()).toBeUndefined();
  await page.pass(4 * MINUTE + 10 * SECOND);
  expect(shown()).toEqual(["0:50 · 128k", "soon"]);
});

test("the demo has one about to go cold and one that is cold, for the table to show", async () => {
  state = demoState({ now: NOON });
  const agents = ["w_inventory", "w_sensor"].map((id) => state.workspaces.find((x) => x.id === id)!);
  await page.show(() => <AgentsTable agents={agents} empty="" />);
  expect(page.all(".cache").map((el) => el.textContent).sort()).toEqual(["0:50 · 96k", "cold · 131k"]);
});

test("while it waits for a person the turn's timer counts the wait, and the turn again after the answer", async () => {
  const turn = { at: NOON - 11 * MINUTE };
  w = idle({ state: "waiting", asks: "person", since: NOON, turn });
  await page.show(() => <TurnFact w={w} />);
  expect(page.text()).toBe("Waiting 0s");
  await page.pass(3 * MINUTE);
  expect(page.text()).toBe("Waiting 3m 00s");
  expect(page.get(".timer").getAttribute("data-tip")).toContain("This turn has taken 14m 00s so far.");
  w = idle({ state: "working", since: NOON + 3 * MINUTE, turn });
  await page.redraw();
  expect(page.text()).toBe("Working 14m 00s");
  // One that asked and stopped has no turn going on, and its wait still counts.
  w = idle({ state: "waiting", asks: "person", since: NOON + 3 * MINUTE, turn: { at: NOON - 11 * MINUTE, ms: 11 * MINUTE } });
  await page.close();
  await page.show(() => <TurnFact w={w} />);
  await page.pass(MINUTE);
  expect(page.text()).toBe("Waiting 1m 00s");
});

test("the stylesheet has a colour for soon and for cold, and amber is for soon", () => {
  const css = readFileSync(join(import.meta.dir, "../../src/web/timers.css"), "utf8");
  expect(css).toMatch(/\.cache\.soon \{[^}]*color: var\(--amber\)/);
  expect(css).toMatch(/\.cache\.cold \{[^}]*color: var\(--faint\)/);
});

test("there is none while the agent works, and it counts from its new request after that", async () => {
  await page.show(() => <CacheLeft w={w} />);
  w = idle({ state: "working" });
  await page.redraw();
  expect(shown()).toBeUndefined();
  await page.pass(2 * MINUTE);
  w = idle({ state: "waiting", cache: { at: NOON + 2 * MINUTE, ttlMs: 5 * MINUTE } });
  await page.redraw();
  // Without a size there is none to tell.
  expect(shown()).toEqual(["Cache 5:00", "warm"]);
});

test("there is none for one that is stopped, that has said nothing about its cache, or when it is switched off", async () => {
  await page.show(() => <CacheLeft w={w} />);
  for (const without of [{ ...idle(), state: "stopped" as const }, idle({ cache: undefined }), idle({ cache: { at: NOON, tokens: 9 } })]) {
    w = without;
    await page.redraw();
    expect(shown()).toBeUndefined();
  }
  w = idle();
  await page.redraw();
  expect(shown()).toBeDefined();
  prefs = { ...prefs, cacheTimer: false };
  await page.redraw();
  expect(shown()).toBeUndefined();
});

test("a window that was in the background catches up when it is looked at, and nothing goes on once no timer is there", async () => {
  await page.show(() => <CacheLeft w={w} />);
  // The browser didn't let the timer run.
  jest.setSystemTime(NOON + 2 * MINUTE);
  expect(shown()![0]).toBe("Cache 5:00 · 128k");
  await page.tell("visibilitychange");
  expect(shown()![0]).toBe("Cache 3:00 · 128k");
  expect(page.document.hearing("visibilitychange")).toBe(1);
  await page.close();
  expect(page.document.hearing("visibilitychange")).toBe(0);
  expect(jest.getTimerCount()).toBe(0);
});

// ── The word before a large one goes cold ────────────────────────────────

let notes: { title: string; body: string; closed: boolean; onclick?(): void }[] = [];
class Note {
  static permission = "granted";
  closed = false;
  readonly body: string;
  constructor(readonly title: string, { body }: { body: string }) { this.body = body; notes.push(this); }
  close() { this.closed = true; }
}
/** Agents that wait for a person, while the window is in the background. Each test has its own: which were told of is kept for as long as the window is open. */
async function away(...agents: Workspace[]): Promise<void> {
  page.give("Notification", Note);
  Note.permission = "granted";
  notes = [];
  state.workspaces = agents;
  page.document.hidden = true;
  await page.show(() => <CacheAlerts />);
}
const waiting = (id: string, cache: Partial<NonNullable<Workspace["agent"]["cache"]>> = {}) => idle({ state: "waiting", cache: { at: NOON, ttlMs: 5 * MINUTE, tokens: 128_000, ...cache } }, id);

test("one that waits with a large cache is told of once, shortly before it goes cold", async () => {
  await away(waiting("once"));
  await page.pass(4 * MINUTE - SECOND);
  expect(notes).toEqual([]);
  await page.pass(SECOND);
  expect(notes.map((n) => n.title)).toEqual(["once: its prompt cache goes cold in 1:00"]);
  expect(notes[0]!.body).toContain("about 128k tokens again");
  await page.pass(2 * MINUTE);
  expect(notes).toHaveLength(1);
  // Another request, another countdown.
  state.workspaces = [waiting("once", { at: NOON + 6 * MINUTE })];
  await page.redraw();
  await page.pass(4 * MINUTE);
  expect(notes).toHaveLength(2);
});

test("pressing it leads to the agent", async () => {
  let front = 0;
  page.give("focus", () => { front++; });
  await away(waiting("pressed"));
  await page.pass(4 * MINUTE);
  notes[0]!.onclick!();
  expect([went, front, notes[0]!.closed]).toEqual([["/w/pressed"], 1, true]);
});

test("nothing is told of a small one, of one that waits for nobody, or of one at work", async () => {
  await away(waiting("small", { tokens: 99_999 }), idle({}, "idle"), idle({ state: "working" }, "working"), { ...waiting("stopped"), state: "stopped" }, waiting("large"));
  await page.pass(5 * MINUTE);
  expect(notes.map((n) => n.title.split(":")[0])).toEqual(["large"]);
});

test("nothing is told while the window is looked at, without the permission, or when it is switched off", async () => {
  await away(waiting("in-front"));
  page.document.hidden = false;
  await page.pass(5 * MINUTE);
  expect(notes).toEqual([]);
  await away(waiting("not-allowed", { at: NOON + 5 * MINUTE }));
  Note.permission = "denied";
  await page.pass(5 * MINUTE);
  expect(notes).toEqual([]);
  prefs = { ...prefs, cacheTimer: false };
  await away(waiting("off", { at: NOON + 10 * MINUTE }));
  await page.pass(5 * MINUTE);
  expect(notes).toEqual([]);
});

// ── The switches ─────────────────────────────────────────────────────────

test("each timer has a switch in the settings, which is what the timers go by", async () => {
  await page.show(() => <><SettingsView section="general" /><CacheLeft w={w} /><TurnTimer w={idle({ turn: { at: NOON, ms: 65 * SECOND } })} /></>);
  const cache = () => page.button("Prompt cache countdown");
  const turn = () => page.button("Turn timer");
  expect([cache(), turn()].map((b) => [b.getAttribute("role"), b.getAttribute("aria-checked")])).toEqual([["switch", "true"], ["switch", "true"]]);
  expect(page.text()).toContain("Worked 1m 05s");
  await page.click(cache());
  await page.redraw();
  expect(prefs).toMatchObject({ cacheTimer: false, turnTimer: true });
  expect(cache().getAttribute("aria-checked")).toBe("false");
  expect(shown()).toBeUndefined();
  await page.click(turn());
  await page.redraw();
  expect(prefs).toMatchObject({ cacheTimer: false, turnTimer: false });
  expect(page.text()).not.toContain("Worked 1m 05s");
  await page.click(cache());
  await page.redraw();
  expect(shown()).toBeDefined();
  // The search of the settings leads to them by these.
  expect(page.all("#set-cache, #set-turn-timer")).toHaveLength(2);
});
