/** Prompt templates where they are used: the menu in both boxes, the blanks in a box, and sending one to an agent. What is filled in and how is in snippets.test.ts. */

import { beforeEach, describe, expect, test } from "bun:test";
import { useRef, useState } from "react";
import { demoApi } from "../../src/demo/api.ts";
import { DemoBackend } from "../../src/demo/backend.ts";
import { demoState } from "../../src/demo/state.ts";
import type { PromptTemplate } from "../../src/shared/types.ts";
import type { Order } from "../../src/web/orders.ts";
import { type FakeElement, openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let calls: { method: string; p: unknown }[] = [];
let toasts: string[] = [];
/** What the last notice offers to do. */
let offered: { label: string; run(): void } | undefined;
let works = true;
standIn({
  useApp: () => state, usePrefs: () => ({ picks: {} }), toast: (text: string, opts?: { action?: typeof offered }) => { toasts.push(text); offered = opts?.action; },
  rpc: async (method: string, p: unknown) => {
    calls.push({ method, p });
    // The queue is the demo's, so that one sees what waits, and where.
    if (method === "queue.add") return demoApi(new DemoBackend(state), 1)["queue.add"](p as { workspaceId: string; text: string });
    return { id: "w_new" };
  },
  attempt: async (job: () => Promise<unknown>, done?: string | ((r: unknown) => string)) => {
    if (!works) return { ok: false };
    const value = await job();
    if (done) toasts.push(typeof done === "string" ? done : done("sent"));
    return { ok: true, value };
  },
  sentWords: (words: string) => () => words,
});
const page = openPage();
const { SendTemplate, Snippets, TemplatePick, useBlanks } = await import("../../src/web/snippets.tsx");
const { Composer } = await import("../../src/web/agent/composer.tsx");
const { LinedAway } = await import("../../src/web/agent/lined.tsx");
const { StartBox } = await import("../../src/web/start.tsx");
const { Palette } = await import("../../src/web/palette.tsx");
const { clearDraft, draftOf } = await import("../../src/web/drafts.ts");
const { useOrders } = await import("../../src/web/orders.ts");

const template = (id: string, body: string, over: Partial<PromptTemplate> = {}): PromptTemplate => ({ id, name: id, body, projects: "all", at: 1, ...over });
const agent = (id = "w_search_claude") => state.workspaces.find((w) => w.id === id)!;
const none = () => {};

beforeEach(() => {
  state = demoState();
  state.templates = [
    template("port", "On {{branch}} of {{project}}, from {{base}}: move {{what}} to {{where}}."),
    template("review", "Review {{branch}}.\nWorst first.", { projects: ["p_shop"] }),
    template("atlas-only", "Go vet", { projects: ["p_atlas"] }),
  ];
  calls = [];
  toasts = [];
  offered = undefined;
  works = true;
  for (const { id } of state.workspaces) clearDraft(`message ${id}`, draftOf(`message ${id}`));
});

type Area = FakeElement & { value: string; selectionStart: number; selectionEnd: number; setSelectionRange(start: number, end: number): void };
const area = (label: string) => page.get(`textarea[aria-label="${label}"]`) as Area;
const menu = () => page.all(".menu .menu-items :is(h4, button, hr)").map((e) => (e.localName === "hr" ? "—" : (e.querySelector("b") ?? e).textContent));
const blanks = async (box: Area, n: number, shiftKey = false) => { const seen = []; for (let i = 0; i < n; i++) { await page.press("Tab", { shiftKey }); seen.push([page.selected(box), box.selectionStart]); } return seen; };

// ── The menu ─────────────────────────────────────────────────────────────

test("the menu has the templates of the project, each with its first line, and gives the one that is picked", async () => {
  const picked: string[] = [];
  await page.show(() => <TemplatePick projectId="p_shop" onPick={(t) => picked.push(t.id)} />);
  expect(menu()).toEqual([]);
  await page.click(page.button("Templates"));
  expect(menu()).toEqual(["Start from one", "port", "review"]);
  expect(page.button("review").querySelector("small")!.textContent).toBe("Review {{branch}}.");
  await page.click(page.button("review"));
  expect(picked).toEqual(["review"]);
  expect(menu()).toEqual([]);
});

test("with the keys the menu opens on nothing, goes down to a template, and gives the keyboard back", async () => {
  const picked: string[] = [];
  await page.show(() => <TemplatePick projectId="p_shop" onPick={(t) => picked.push(t.id)} />);
  await page.click(page.button("Templates"));
  await page.press("ArrowDown");
  await page.press("ArrowDown");
  await page.press("Enter");
  expect(picked).toEqual(["review"]);
  expect(page.document.activeElement).toBe(page.button("Templates"));
  await page.click(page.button("Templates"));
  await page.press("Escape");
  expect(menu()).toEqual([]);
  expect(picked).toEqual(["review"]);
});

test("without a template there is no button, unless what was written can be kept as one", async () => {
  state.templates = [];
  await page.show(() => <TemplatePick projectId="p_shop" onPick={none} />);
  expect(page.buttons("Templates")).toEqual([]);
  let kept = 0;
  let canSave = false;
  await page.show(() => <TemplatePick projectId="p_shop" onPick={none} onSave={() => kept++} canSave={canSave} />);
  await page.click(page.button("Templates"));
  expect(menu()).toEqual(["No templates yet", "—", "Save what I wrote as a template"]);
  await page.click(page.button("Save what I wrote as a template"));
  expect(kept).toBe(0);
  canSave = true;
  await page.redraw();
  await page.click(page.button("Save what I wrote as a template"));
  expect(kept).toBe(1);
});

test("in a narrow box the button is only its icon, and still has a name", async () => {
  await page.show(() => <TemplatePick projectId="p_shop" compact onPick={none} />);
  expect(page.button("Templates").textContent).toBe("");
  await page.show(() => <TemplatePick projectId="p_shop" onPick={none} />);
  expect(page.button("Templates").textContent).toBe("Templates");
});

// ── The blanks ───────────────────────────────────────────────────────────

function Box({ text, putIn }: { text: string; putIn: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(text);
  useBlanks(ref, putIn);
  return <><textarea ref={ref} aria-label="Box" value={value} onChange={(e) => setValue(e.target.value)} /><button type="button">Next</button></>;
}

test("the first blank is selected when a template goes in, and not before", async () => {
  let putIn = 0;
  await page.show(() => <Box text="a {{x}} b {{y}}" putIn={putIn} />);
  expect(page.document.activeElement).toBe(page.document.body);
  putIn = 1;
  await page.redraw();
  expect(page.document.activeElement).toBe(area("Box"));
  expect(page.selected(area("Box"))).toBe("{{x}}");
});

test("Tab goes to the next blank and Shift with it to the one before, around the ends", async () => {
  await page.show(() => <Box text="a {{x}} b {{y}} c {{x}}" putIn={1} />);
  const box = area("Box");
  expect(await blanks(box, 3)).toEqual([["{{y}}", 10], ["{{x}}", 18], ["{{x}}", 2]]);
  expect(await blanks(box, 2, true)).toEqual([["{{x}}", 18], ["{{y}}", 10]]);
  expect(await page.press("Tab")).toBe(false);
});

test("without a blank left, and with another key held, Tab is the browser's", async () => {
  await page.show(() => <Box text="a {{x}}" putIn={1} />);
  expect(await page.press("Tab", { ctrlKey: true })).toBe(true);
  await page.type(area("Box"), "a value");
  expect(await page.press("Tab")).toBe(true);
});

// ── In the message box of an agent ───────────────────────────────────────

const pick = async (name: string) => { await page.click(page.button("Templates")); await page.click(page.button(name)); };

test("in an agent's box, what is known of it is filled in and the first blank is selected", async () => {
  await page.show(() => <Composer w={agent()} />);
  await page.click(page.button("Templates"));
  expect(menu()).toEqual(["Start from one", "port", "review", "—", "Save what I wrote as a template"]);
  await page.click(page.button("port"));
  const box = area("Message the agent");
  expect(box.value).toBe(`On mindhead/search-claude of storefront, from ${agent().base}: move {{what}} to {{where}}.`);
  expect(page.document.activeElement).toBe(box);
  expect(page.selected(box)).toBe("{{what}}");
  expect((await blanks(box, 1))[0]![0]).toBe("{{where}}");
});

test("a message with a blank in it doesn't go out, and one without does", async () => {
  await page.show(() => <Composer w={agent()} />);
  await pick("port");
  await page.press("Enter");
  expect(calls).toEqual([]);
  await page.type(area("Message the agent"), "Move a to b.");
  await page.click(page.button("Send"));
  expect(calls).toEqual([{ method: "queue.send", p: { workspaceId: "w_search_claude", text: "Move a to b." } }]);
  expect(area("Message the agent").value).toBe("");
});

// ── In the box for a new agent ───────────────────────────────────────────

test("in the box for a new agent, the project and its main branch are known, and its own branch and name will be when it starts", async () => {
  await page.show(() => <StartBox project="p_shop" />);
  await page.click(page.button("Templates"));
  expect(menu()).toEqual(["Start from one", "port", "review", "—", "Save what I wrote as a template"]);
  expect(page.button("Save what I wrote as a template").disabled).toBe(true);
  await page.click(page.button("port"));
  const box = area("The task");
  expect(box.value).toBe("On {{branch}} of storefront, from main: move {{what}} to {{where}}.");
  // Tab only goes to what somebody has to fill in.
  expect(page.selected(box)).toBe("{{what}}");
  expect((await blanks(box, 2)).map(([text]) => text)).toEqual(["{{where}}", "{{what}}"]);
  expect(page.get(".start-later").textContent).toBe("{{branch}} is filled in when it starts");
  await page.type(box, "{{workspace}} on {{branch}}");
  expect(page.get(".start-later").textContent).toBe("{{workspace}} and {{branch}} are filled in when it starts");
  await page.type(box, "Nothing");
  expect(page.all(".start-later")).toEqual([]);
});

test("no agent starts with a blank in its task", async () => {
  await page.show(() => <StartBox project="p_shop" />);
  await pick("port");
  await page.press("Enter");
  expect(calls).toEqual([]);
  await page.type(area("The task"), "Move a to b.");
  await page.press("Enter");
  expect(calls).toMatchObject([{ method: "workspace.create", p: { projectId: "p_shop", prompt: "Move a to b." } }]);
});

test("\"fix-issue\" starts without a branch being typed, which is the controller's to fill in", async () => {
  state.templates = demoState().templates;
  await page.show(() => <StartBox project="p_shop" />);
  await pick("fix-issue");
  await page.type(area("The task"), area("The task").value.replace("{{what}}", "the cart"));
  await page.press("Enter");
  expect(calls).toMatchObject([{ method: "workspace.create", p: { prompt: "Fix the cart on {{branch}}. Write a test that fails first.", fillIn: true } }]);
  // An orchestrator that is there gets it as a message.
  await page.show(() => <StartBox project="p_shop" />);
  await page.click(page.button("Orchestrator"));
  await page.type(area("The task"), "Merge {{branch}}");
  expect(page.get(".start-later").textContent).toBe("{{branch}} is filled in when it is sent");
  await page.press("Enter");
  expect(calls.at(-1)).toEqual({ method: "orchestrator.begin", p: { projectId: "p_shop", goal: "Merge {{branch}}", fillIn: true, force: undefined } });
});

for (const [where, label, box] of [["the box for a new agent", "The task", () => <StartBox project="p_shop" />], ["the message box", "Message the agent", () => <Composer w={agent()} />]] as const) test(`what was written in ${where} can be kept as a template, under a name`, async () => {
  await page.show(box);
  await page.type(area(label), "Look at {{what}}");
  await page.click(page.button("Templates"));
  await page.click(page.button("Save what I wrote as a template"));
  expect(page.get("dialog").getAttribute("aria-label")).toBe("Save as template");
  expect(page.button("Save").disabled).toBe(true);
  await page.type(page.get("dialog input"), "look");
  await page.click(page.button("Save"));
  expect(calls).toEqual([{ method: "template.put", p: { name: "look", body: "Look at {{what}}", projects: "all" } }]);
  expect(page.all("dialog")).toEqual([]);
  expect(area(label).value).toBe("Look at {{what}}");
});

// ── Added to what is there ───────────────────────────────────────────────

describe("picking a template keeps what was written, in both boxes", () => {
  const Notice = () => <button type="button" onClick={() => offered!.run()}>Undo</button>;
  const BOXES = [
    ["the message box", "Message the agent", () => <><Composer w={agent()} /><Notice /></>],
    ["the box for a new agent", "The task", () => <><StartBox project="p_shop" /><Notice /></>],
  ] as const;
  beforeEach(() => { state.templates = [template("move", "In {{project}}: move {{what}} to {{where}}."), template("plain", "Go on.")]; });

  for (const [where, label, box] of BOXES) {
    test(`${where}: into an empty one it goes as it is, and Undo empties it`, async () => {
      await page.show(box);
      await pick("move");
      expect(area(label).value).toBe("In storefront: move {{what}} to {{where}}.");
      expect(page.selected(area(label))).toBe("{{what}}");
      expect([toasts, offered?.label]).toEqual([["Put in move"], "Undo"]);
      await page.click(page.button("Undo"));
      expect(area(label).value).toBe("");
    });

    test(`${where}: it goes below a text, its own first blank is selected, and Undo gives back the text`, async () => {
      const text = "Two things about {{this}}.\nFirst:  \n";
      await page.show(box);
      await page.type(area(label), text);
      await pick("move");
      expect(area(label).value).toBe("Two things about {{this}}.\nFirst:\n\nIn storefront: move {{what}} to {{where}}.");
      expect(page.document.activeElement).toBe(area(label));
      expect(page.selected(area(label))).toBe("{{what}}");
      // Also once a blank was filled in.
      await page.type(area(label), area(label).value.replace("{{what}}", "a"));
      await page.click(page.button("Undo"));
      expect(area(label).value).toBe(text);
    });
  }

  test("once it was sent, Undo leaves what is written next alone", async () => {
    await page.show(BOXES[0][2]);
    await pick("plain");
    await page.click(page.button("Send"));
    await page.type(area("Message the agent"), "And then");
    await page.click(page.button("Undo"));
    expect(area("Message the agent").value).toBe("And then");
    expect(toasts.at(-1)).toBe("It has gone out already");
  });
});

// ── "Send template …" ────────────────────────────────────────────────────

const send = async (w: string, body: string) => {
  let closed = 0;
  await page.show(() => <SendTemplate w={agent(w)} template={template("port", body)} onClose={() => closed++} />);
  return { closed: () => closed, box: page.get("dialog textarea") as Area };
};

test("the dialog says to whom, has the template filled in, and has its first blank selected", async () => {
  const { box } = await send("w_search_claude", "On {{branch}}: move {{what}} to {{where}}");
  expect(page.get("dialog h2").textContent).toBe("Send to search-claude");
  expect(page.get("dialog .field > span").textContent).toBe("port");
  expect(box.value).toBe("On mindhead/search-claude: move {{what}} to {{where}}");
  expect(page.document.activeElement).toBe(box);
  expect(page.selected(box)).toBe("{{what}}");
  expect((await blanks(box, 1))[0]![0]).toBe("{{where}}");
});

test("the dialog doesn't send a blank, and closes once the text went out", async () => {
  const { box, closed } = await send("w_search_claude", "Move {{what}}");
  await page.click(page.button("SendCtrl+Shift+Enter"));
  expect(calls).toEqual([]);
  expect(page.get("dialog [role=alert]").textContent).toBe("Fill in {{what}} first");
  expect(closed()).toBe(0);
  await page.type(box, "Move it");
  works = false;
  await page.press("Enter", { ctrlKey: true, shiftKey: true });
  // It didn't go out, so the text stays.
  expect(closed()).toBe(0);
  works = true;
  // Enter alone is a new line.
  expect(await page.press("Enter")).toBe(true);
  expect(calls).toEqual([]);
  await page.press("Enter", { ctrlKey: true, shiftKey: true });
  expect(calls).toEqual([{ method: "queue.send", p: { workspaceId: "w_search_claude", text: "Move it" } }]);
  expect(closed()).toBe(1);
});

test("the dialog closes without sending, by its button and with Escape", async () => {
  const { box, closed } = await send("w_search_claude", "Move it");
  await page.type(box, "");
  expect(page.button("SendCtrl+Shift+Enter").disabled).toBe(true);
  await page.click(page.button("Cancel"));
  expect(closed()).toBe(1);
  await page.press("Escape");
  expect(closed()).toBe(2);
  expect(calls).toEqual([]);
});

// ── From the search ──────────────────────────────────────────────────────

test("for an idle agent the search sends a template without blanks, and has the agent's page ask for the others", async () => {
  const orders: Order[] = [];
  const Page = () => { useOrders("w_search_claude", (o) => { orders.push(o); return true; }); return null; };
  await page.show(() => <><Palette here={agent()} projectId="p_shop" onClose={none} onNew={none} /><Page /></>);
  const input = page.get("input");
  await page.type(input, "send template");
  expect(page.all("#palette-list b").map((b) => b.textContent).filter((t) => t.startsWith("Send"))).toEqual(["Send template port to this agent", "Send template review to this agent"]);
  expect(page.button("Send template review to this agent").querySelector("small")!.textContent).toBe("Review mindhead/search-claude.");
  await page.click(page.button("Send template review to this agent"));
  await page.pass(0);
  expect(calls).toEqual([{ method: "queue.send", p: { workspaceId: "w_search_claude", text: "Review mindhead/search-claude.\nWorst first." } }]);
  expect(orders).toEqual([]);
  await page.click(page.button("Send template port to this agent"));
  await page.pass(0);
  expect(calls).toHaveLength(1);
  expect(orders).toEqual([{ do: "template", template: "port" }]);
});

describe("an agent at work gets a template after its turn, behind what waits", () => {
  const line = () => state.queued.w_checkout!.items.map((m) => m.text);
  const before = ["Validate the email before you enable Pay.", "Then add a test for an empty cart."];

  test("from the search, whose entry says so", async () => {
    await page.show(() => <Palette here={agent("w_checkout")} projectId="p_shop" onClose={none} onNew={none} />);
    await page.type(page.get("input"), "template review");
    expect(page.buttons("Send template review to this agent")).toEqual([]);
    await page.click(page.button("Queue template review for this agent"));
    await page.pass(0);
    expect(calls.map((c) => c.method)).toEqual(["queue.add"]);
    expect(line()).toEqual([...before, "Review mindhead/checkout-ui.\nWorst first."]);
    expect(toasts).toEqual(["Queued for checkout-ui"]);
  });

  test("from the dialog, whose button follows what the agent does", async () => {
    const { box, closed } = await send("w_checkout", "Move {{what}}");
    expect(page.get("dialog h2").textContent).toBe("Queue for checkout-ui");
    await page.type(box, "Move it");
    state.queued.w_checkout!.ready = true;
    await page.redraw();
    expect(page.buttons("SendCtrl+Shift+Enter")).toHaveLength(1);
    state.queued.w_checkout!.ready = false;
    await page.redraw();
    await page.click(page.button("QueueCtrl+Shift+Enter"));
    expect(calls.map((c) => c.method)).toEqual(["queue.add"]);
    expect(line()).toEqual([...before, "Move it"]);
    expect(closed()).toBe(1);
  });
});

describe("with a blank left, both boxes say which, and select it", () => {
  for (const [where, label, go, box] of [["the message box", "Message the agent", "Send", () => <Composer w={agent()} />], ["the box for a new agent", "The task", "StartEnter", () => <StartBox project="p_shop" />]] as const) test(where, async () => {
    await page.show(box);
    await pick("port");
    const el = area(label);
    await page.type(el, "Move {{what}} to {{where}}.");
    el.setSelectionRange(0, 0);
    const said = () => page.all("[role=alert]").map((e) => e.textContent);
    expect([page.button(go).disabled, said()]).toEqual([false, []]);
    await page.click(page.button(go));
    expect(calls).toEqual([]);
    expect(said()).toEqual(["Fill in {{what}} first"]);
    expect([page.document.activeElement, page.selected(el)]).toEqual([el, "{{what}}"]);
    // It is about that blank, and gone with it.
    await page.type(el, "Move a to {{where}}.");
    expect(said()).toEqual([]);
    await page.press("Enter");
    expect([said(), page.selected(el), calls]).toEqual([["Fill in {{where}} first"], "{{where}}", []]);
    expect(toasts).toEqual(["Put in port"]);
  });
});

test("the box of an agent that is stopped says which blank is left once it is pressed, and nothing while one types", async () => {
  await page.show(() => <LinedAway w={agent("w_flaky")} />);
  const el = area("Message the agent");
  const said = () => page.all("[role=alert]").map((e) => e.textContent);
  const queue = () => page.all("button").find((b) => b.getAttribute("type") === "submit")!;
  for (const text of ["Run {{what}}", "Run {{what}} on {{where}}"]) await page.type(el, text);
  expect([toasts, said(), queue().disabled]).toEqual([[], [], false]);
  const go = [() => page.click(queue()), () => page.press("Enter")];
  for (const press of go) {
    el.setSelectionRange(0, 0);
    await press();
    expect([said(), page.document.activeElement, page.selected(el)]).toEqual([["Fill in {{what}} first"], el, "{{what}}"]);
  }
  expect([calls, toasts]).toEqual([[], []]);
  await page.type(el, "Run it on main");
  expect(said()).toEqual([]);
  await page.click(queue());
  expect(calls).toEqual([{ method: "queue.add", p: { workspaceId: "w_flaky", text: "Run it on main" } }]);
  expect(el.value).toBe("");
});

describe("a template that is being written in the settings", () => {
  const name = () => page.get('input[placeholder="Review my changes"]');
  const texts = () => page.all("textarea").map((e) => (e as Area).value);
  const elsewhere = async () => { await page.show(() => null); await page.show(() => <Snippets />); };

  test("is still there after another page, until it is saved", async () => {
    await page.show(() => <Snippets />);
    await page.click(page.button("Add a template"));
    await page.type(name(), "Look");
    await page.type(page.get("textarea"), "Look at {{what}}");
    await elsewhere();
    expect([(name() as Area).value, texts()]).toEqual(["Look", ["Look at {{what}}"]]);
    works = false;
    await page.click(page.button("Save template"));
    await elsewhere();
    expect(texts()).toEqual(["Look at {{what}}"]);
    works = true;
    await page.click(page.button("Save template"));
    expect(calls.at(-1)).toEqual({ method: "template.put", p: { id: undefined, name: "Look", body: "Look at {{what}}", projects: "all" } });
    await elsewhere();
    expect(texts()).toEqual([]);
  });

  test("so is a change to one, until it is cancelled, and each has its own", async () => {
    await page.show(() => <Snippets />);
    await page.click(page.button("Edit review"));
    await page.type(page.get("textarea"), "Review it twice");
    await page.click(page.button("Add a template"));
    await elsewhere();
    expect(texts()).toEqual(["", "Review it twice"]);
    await page.click(page.buttons("Cancel")[1]!);
    await page.click(page.button("Cancel"));
    await elsewhere();
    expect(texts()).toEqual([]);
    await page.click(page.button("Edit review"));
    expect(texts()).toEqual(["Review {{branch}}.\nWorst first."]);
    await page.click(page.button("Cancel"));
    expect(calls).toEqual([]);
  });
});
