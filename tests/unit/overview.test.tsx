import { expect, test } from "bun:test";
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

test("worth watching doesn't repeat what is in the Inbox", () => {
  reset();
  const watching = () => text(part(page(), /<section class="watching"/, "</section>"));
  // The demo's login in trouble, and its host that an agent is on, are both there.
  expect(watching()).not.toContain("build-server");
  expect(watching()).not.toContain("Sign in again");
  // With nobody on it, the Inbox says nothing about the host, so this does.
  state.workspaces = state.workspaces.filter((w) => w.hostId !== "h_build");
  expect(watching()).toContain("build-server");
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
