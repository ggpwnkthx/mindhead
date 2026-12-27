import { expect, setSystemTime, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import type { AppState } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

let state: AppState = demoState();
let narrow = false;
let picks: Record<string, unknown> = {};
standIn({ useApp: () => state, useNarrow: () => narrow, usePrefs: () => ({ picks }), useRoute: () => ({ page: "overview" }), progress: () => "", bytes: String, since: () => "" });

const { Overview } = await import("../../src/web/pages/overview.tsx");
const { StartBox } = await import("../../src/web/start.tsx");
const { HostsAndUsage } = await import("../../src/web/pages/hosts.tsx");
const { Nav } = await import("../../src/web/shell/nav.tsx");
const { inboxOf } = await import("../../src/web/inbox.ts");

const text = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const page = () => renderToStaticMarkup(<Overview />);
const part = (html: string, from: RegExp, to: string) => { const at = html.search(from); expect(at).toBeGreaterThanOrEqual(0); return html.slice(at, html.indexOf(to, at)); };
const reset = () => { state = demoState(); narrow = false; picks = {}; };

test("four counts, each a way into its list; what needs somebody is as long as the Inbox", () => {
  reset();
  const tiles = part(page(), /<nav class="tiles"/, "</nav>");
  expect([...tiles.matchAll(/href="(#[^"]*)"/g)].map((m) => m[1])).toEqual(["#/inbox", "#/agents/working", "#/agents/finished", "#/agents/idle"]);
  const waiting = inboxOf(state, {}).needs.length;
  expect(text(tiles)).toContain(`${waiting} need you`);
  // The navigation says the same number.
  expect(renderToStaticMarkup(<Nav />)).toContain(`aria-label="Inbox, ${waiting} for you"`);
});

test("each project has a card with its plan, its agents and what holds it up", () => {
  reset();
  const html = page();
  const shop = part(html, /<article/, "</article>");
  expect(shop).toContain('role="img" aria-label="3 of 14 tasks done, 3 at work, 1 to check, 1 failed, 6 next"');
  // Every part of the bar has its sign, and none is told by its colour alone.
  expect([...part(shop, /class="plan-bar"/, "</span>").matchAll(/<i data-tone="(\w+)"[^>]*><svg/g)].map((m) => m[1])).toEqual(["done", "working", "held", "failed", "next"]);
  expect(shop).toContain('href="#/p/p_shop/board"');
  expect(shop).toContain('href="#/p/p_shop/graph"');
  expect(shop).toContain('href="#/w/w_checkout"');
  expect(text(shop)).toContain("4 signals");
  expect(text(shop)).toContain("2 tasks wait for checkout-ui and payments");
  expect(text(shop)).toContain("1 task waits for you to approve example/agent-skills/accessibility");
  expect(text(shop)).toContain("and 3 more agents");
  // What waits for a person is only pointed at.
  expect(shop).toContain('href="#/inbox/i_dark"');
  expect(html).not.toContain("<table");
});

test("a project where nothing goes on is one line, and without anybody at work it says so", () => {
  reset();
  state.workspaces = state.workspaces.filter((w) => w.id === "w_docs");
  state.tasks = [];
  const html = page();
  expect(html).not.toContain("<article");
  expect(text(html)).toContain("Nobody is at work right now.");
  expect(html).toMatch(/<a class="list-row" href="#\/p\/p_atlas"/);
  state.workspaces = [];
  expect(text(page())).toContain("Give an agent its first task.");
});

test("room: a meter for each plan whose limit is known, what is left in words for the rest, and every host with its agents and its state", () => {
  // The demo's limit resets two hours from now. Keep it on the same day.
  setSystemTime(new Date(2026, 0, 12, 12));
  let room: string;
  try {
    reset();
    room = part(page(), /<section class="overview-room"/, "</section>");
  } finally { setSystemTime(); }
  expect([...room.matchAll(/<b title="([^"]*)"/g)].map((m) => m[1])).toEqual(["OpenAI", "Anthropic", "OpenRouter", "this machine", "build-server"]);
  // Each plan is one cell in the list; a plan's cell is found by its name.
  const cell = (name: string) => room.split("<li>").find((s) => s.includes(`<b title="${name}"`))!;
  expect(cell("Anthropic")).toContain('role="meter" aria-label="5-hour limit" aria-valuetext="62%"');
  expect(cell("OpenAI")).toContain('role="meter" aria-label="5-hour limit" aria-valuetext="100%"');
  // OpenRouter reports what is left, not a limit: its words, and no meter.
  expect(cell("OpenRouter")).not.toContain('role="meter"');
  expect(text(cell("OpenRouter"))).toContain("$12.50 left");
  expect(text(room)).toMatch(/OpenAI Limited until \d\d:\d\d/);
  expect(text(room)).toContain("build-server Offline 1 agent");
  // Only what runs short stands out.
  expect(room.match(/class="room-cell" href="[^"]*" data-tone="failed"/g)).toHaveLength(2);
});

test("the box for a new task starts folded: shut, labelled, one row, no footer, no autofocus", () => {
  reset();
  const html = page();
  expect(html).toContain('class="start-box shut"');
  const area = html.match(/<textarea[^>]*>/)![0];
  expect(area).toContain('aria-label="The task"');
  expect(area).toContain('rows="1"');
  expect(html).not.toContain("start-foot");
  expect(html).not.toContain("autofocus");
});

test("without a project it is the four steps of setting up", () => {
  reset();
  state.projects = [];
  state.workspaces = [];
  const html = page();
  expect(text(html)).toContain("Set up Mindhead");
  expect(html.match(/<li>/g)).toHaveLength(4);
  expect(html).not.toContain("start-box");
});

const ways = () => {
  const html = renderToStaticMarkup(<StartBox project="p_shop" />);
  return { html, all: [...html.matchAll(/<button type="button" role="radio" aria-checked="(\w+)" tabindex="(-?\d)">(.*?)<\/button>/g)].map(([, on, tab, label]) => ({ label, on: on === "true", tab: Number(tab) })) };
};

test("the three ways to start are in sight, without opening anything", () => {
  reset();
  const { html, all } = ways();
  expect(all.map((w) => w.label)).toEqual(["One agent", "Several to compare", "Orchestrator"]);
  // One stop for Tab, and the arrows from there.
  expect(all.map((w) => [w.on, w.tab])).toEqual([[true, 0], [false, -1], [false, -1]]);
  expect(html).toContain('aria-expanded="false"');
  expect(html).not.toContain("Who does it");
});

test("several harnesses make it several, with whom to compare in sight, and an orchestrator is remembered", () => {
  reset();
  picks = { p_shop: { harnesses: ["claude", "codex"] } };
  const several = ways();
  expect(several.all.find((w) => w.on)!.label).toBe("Several to compare");
  expect(several.html).toContain('aria-label="Harnesses: Claude Code, Codex"');
  expect(text(several.html)).toContain("Start 2 agents");
  picks = { p_shop: { mode: "orchestrator" } };
  expect(ways().all.find((w) => w.on)!.label).toBe("Orchestrator");
});

test("a host says how many starts failed there, unless none did", () => {
  reset();
  const hosts = () => text(renderToStaticMarkup(<HostsAndUsage tab="hosts" />));
  expect(hosts().match(/\d+ starts? failed here in the last hour/g)).toEqual(["3 starts failed here in the last hour"]);
  state = { ...state, hosts: state.hosts.map((h) => ({ ...h, startsFailed: h.id === "local" ? 1 : 0 })) };
  expect(hosts()).toContain("1 start failed here in the last hour");
  state = { ...state, hosts: state.hosts.map((h) => ({ ...h, startsFailed: 0 })) };
  expect(hosts()).not.toContain("in the last hour");
});
