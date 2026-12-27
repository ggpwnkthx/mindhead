/** The window around the pages: its keys, its rows and its box to start agents, without a browser. */

import { afterEach, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import type { ReactElement, ReactNode } from "react";
import { demoState } from "../../src/demo/state.ts";
import { inboxOf } from "../../src/web/inbox.ts";
import type { Route } from "../../src/web/route.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let narrow = false;
let route: Route = { page: "overview" };
let picks: Record<string, unknown> = {};
let saved: { picks?: Record<string, { harnesses?: string[] }> } = {};
const calls: { method: string; harness?: string }[] = [];
standIn({
  useApp: () => state, useNarrow: () => narrow, useRoute: () => route, usePrefs: () => ({ picks }), setPrefs: (patch: typeof saved) => { saved = patch; },
  rpc: async (method: string, p: { harness?: string }) => { calls.push({ method, harness: p.harness }); return { id: `w_${calls.length}` }; },
});

const { StartBox } = await import("../../src/web/start.tsx");
const { Nav, PhoneBar } = await import("../../src/web/shell/nav.tsx");
const { AskBar } = await import("../../src/web/agent/ask-bar.tsx");
const { onwardFrom } = await import("../../src/web/pages/inbox.tsx");
const { alongRow, Button, Menu, Segmented, shortcut, Tabs } = await import("../../src/web/ui.tsx");

type Props = { children?: ReactNode; [name: string]: unknown };
/** Every element that a component gives, without what is inside of the components in it. */
function elements(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as ReactElement<Props>;
  return [el, ...elements(el.props.children)];
}
/** What a component gives on its first drawing, with its handlers. */
function drawn(component: () => ReactNode): ReactElement<Props>[] {
  let all: ReactElement<Props>[] = [];
  const Probe = () => { const node = component(); all = elements(node); return node; };
  render(<Probe />);
  return all;
}

const page = globalThis.document;
afterEach(() => { globalThis.document = page; state = demoState(); picks = {}; narrow = false; route = { page: "overview" }; calls.length = 0; });

/** The server's stand-in answers at once, so by the next task a press has done all that it does. */
const settled = () => new Promise((done) => setImmediate(done));

/** One key press as React hands it on: to the field, and then to the box around it. */
async function pressInTask(key: { ctrlKey?: boolean }) {
  const all = drawn(() => StartBox({ project: "p_shop" }));
  let defaultPrevented = false;
  const at = { closest: () => null };
  const event = { key: "Enter", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...key, nativeEvent: {}, target: at, currentTarget: at, get defaultPrevented() { return defaultPrevented; }, preventDefault: () => { defaultPrevented = true; } };
  const field = all.find((e) => e.type === "textarea")!;
  const box = all.find((e) => e.props.className === "start-box")!;
  for (const el of [field, box]) (el.props.onKeyDown as (e: unknown) => void)(event);
  await settled();
}

test("one key press starts one agent for each harness", async () => {
  // An issue or a template isn't needed: the box takes a task that is empty, too.
  await pressInTask({ ctrlKey: true });
  expect(calls).toEqual([{ method: "workspace.create", harness: "claude" }]);
  calls.length = 0;
  picks = { p_shop: { harnesses: ["claude", "codex"] } };
  await pressInTask({ ctrlKey: true });
  expect(calls.map((c) => c.harness)).toEqual(["claude", "codex"]);
});

test("a second press while the first is under way does nothing", async () => {
  const start = drawn(() => StartBox({ project: "p_shop" })).find((e) => e.type === Button && e.props.kind === "primary")!;
  for (let i = 0; i < 2; i++) (start.props.onClick as () => void)();
  await settled();
  expect(calls).toHaveLength(1);
});

test("no more are started than Compare can show, also of a choice from before", async () => {
  picks = { p_shop: { harnesses: ["claude", "codex", "opencode", "gemini", "shell"] } };
  const html = render(<StartBox project="p_shop" />);
  expect(html).toContain("Start 4 agents");
  expect(html).toContain("Compare shows four at most, so without Shell only");
  const items = drawn(() => StartBox({ project: "p_shop" })).find((e) => e.type === Menu && e.props.sticky)!.props.items as { title?: string; label?: string; disabled?: boolean }[];
  expect(items[0]!.title).toContain("Two to four");
  expect(items.filter((i) => i.disabled).map((i) => i.label)).toEqual(["Shell only"]);
  await pressInTask({ ctrlKey: true });
  expect(calls.map((c) => c.harness)).toEqual(["claude", "codex", "opencode", "gemini"]);
  expect(saved.picks!.p_shop!.harnesses).toHaveLength(4);
});

test("a shortcut of the page does nothing under a dialog or a menu, and the browser doesn't get it either", () => {
  let over: string | null = null;
  globalThis.document = { querySelector: (what: string) => (over && what.includes(over) ? {} : null) } as unknown as Document;
  let ran = 0;
  const press = (o?: { over: boolean }) => { const e = { prevented: false, mindhead: false, preventDefault() { this.prevented = true; } }; shortcut(e, () => ran++, o); return e; };
  expect(press()).toMatchObject({ prevented: true, mindhead: true });
  expect(ran).toBe(1);
  for (over of ["dialog[open]", ".menu"]) expect(press()).toMatchObject({ prevented: true, mindhead: true });
  expect(ran).toBe(1);
  press({ over: true });
  expect(ran).toBe(2);
});

test("arrows go along tabs that are links, and along choices", () => {
  const items = [{ value: "a", label: "A", href: "#/a" }, { value: "b", label: "B", href: "#/b" }];
  expect(Tabs({ label: "Tabs", value: "a", items }).props.onKeyDown).toBe(alongRow);
  expect(Segmented({ label: "Choices", value: "a", options: items, onChange: () => {} }).props.onKeyDown).toBe(alongRow);

  let at = 0;
  const row = [0, 1, 2].map((i) => ({ focus: () => { at = i; } }));
  const press = (key: string, held = {}) => { alongRow({ key, ...held, target: row[at], currentTarget: { children: row }, preventDefault() {} } as unknown as Parameters<typeof alongRow>[0]); return at; };
  expect(["ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "Home", "End", "x"].map((k) => press(k))).toEqual([1, 2, 0, 2, 0, 2, 2]);
  // Along a row of links Up and Down scroll the page.
  expect(["ArrowUp", "ArrowDown"].map((k) => press(k))).toEqual([2, 2]);
  // With another key it is somebody else's.
  expect(press("ArrowLeft", { ctrlKey: true, shiftKey: true })).toBe(2);
});

test("a button that is busy keeps the keyboard, and can't be pressed", () => {
  const html = render(<Button busy disabled>Check host</Button>);
  expect(html).toContain('aria-disabled="true"');
  expect(html).not.toContain('disabled=""');
  expect(render(<Button disabled>Check host</Button>)).toContain('disabled=""');
  let pressed = 0;
  const click = (busy: boolean) => (Button({ busy, onClick: () => pressed++ }).props.onClick as (e: unknown) => void)({ preventDefault() {} });
  click(true);
  expect(pressed).toBe(0);
  click(false);
  expect(pressed).toBe(1);
});

test("the six sections, with Usage right after the Inbox and the hosts in Settings", () => {
  const order = ["#/", "#/inbox", "#/usage", "#/agents", "#/projects", "#/settings/general"];
  const list = () => /<ul>.*?<\/ul>/s.exec(render(<Nav />))![0];
  expect([...list().matchAll(/href="([^"]*)"/g)].map((m) => m[1]!)).toEqual(order);
  const here = () => /href="([^"]*)"[^>]*aria-current/.exec(list())?.[1];
  route = { page: "usage" };
  expect(here()).toBe("#/usage");
  route = { page: "settings", section: "hosts" };
  expect(here()).toBe("#/settings/general");
  expect(render(<Nav />)).not.toContain("Hosts");

  // On a phone the first four are in the bar, and the others under More.
  narrow = true;
  const bar = drawn(() => Nav()).find((e) => e.type === PhoneBar)!;
  const items = bar.props.items as { label: string; href: string }[];
  expect(items.map((t) => t.href)).toEqual(order);
  expect(items.map((t) => t.label)).toEqual(["Overview", "Inbox", "Usage", "Agents", "Projects", "Settings"]);
});

test("the search is under More of every bar on a phone", () => {
  for (const n of [2, 5]) {
    const items = Array.from({ length: n }, (_, i) => ({ value: `t${i}`, label: `Tab ${i}`, href: `#/t${i}` }));
    const more = drawn(() => PhoneBar({ label: "Bar", here: "t0", items })).find((e) => e.type === Menu)!;
    expect((more.props.items as { label?: string }[]).at(-1)!.label).toBe("Search");
  }
});

test("the next entry is the one after what is shown, whatever the address says", () => {
  const { needs, finished } = inboxOf(state, {});
  const [first, second, third] = needs;
  expect(onwardFrom(needs, first!.key)).toBe(second);
  expect(onwardFrom(needs, needs.at(-1)!.key)).toBe(first);
  // One that was dealt with has left its place to the one after it.
  expect(onwardFrom(needs.filter((e) => e !== second), second!.key, needs)).toBe(third);
  // What has finished isn't in this queue, so it starts over.
  expect(onwardFrom(needs, finished[0]!.key)).toBe(first);
  expect(onwardFrom([], first!.key, needs)).toBeUndefined();
});

test("a report is one line while the conversation below has all of it", () => {
  const w = state.workspaces.find((w) => w.id === "w_search_claude")!;
  state.inbox.find((i) => i.id === "i_report")!.body = "Product search is done.\nCompare it with the other two.";
  const brief = render(<AskBar w={w} talking />);
  expect(brief).toContain("Product search is done.");
  expect(brief).toContain("Got it</button>");
  for (const no of ["Compare it with", "Read the changes", "Read tests"]) expect(brief).not.toContain(no);
  const whole = render(<AskBar w={w} />);
  for (const text of ["Compare it with", "Read the changes", "Got it</button>"]) expect(whole).toContain(text);
});
