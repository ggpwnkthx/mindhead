/** "Send now" at an agent that waits at a prompt in its terminal: the window asks before anything is typed there (#77). */

import { useState } from "react";
import { beforeEach, expect, test } from "bun:test";
import { demoIssues } from "../../src/demo/issues.ts";
import { demoState } from "../../src/demo/state.ts";
import { AtPrompt } from "../../src/shared/prompt.ts";
import { type FakeElement, openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

/** An idle one of the demo's, brought to a prompt, with a message that waits. */
const atOne = () => {
  const state = demoState();
  Object.assign(state.workspaces.find((x) => x.id === "w_docs")!, { agent: { state: "waiting", since: 1, message: line } });
  state.queued.w_docs = { ready: false, held: `It waits in its terminal: ${line}`, items: [{ id: "q_7", workspaceId: "w_docs", pos: 0, at: 1, text: "Leave the major versions alone." }] };
  return state;
};
const line = "Allow this command? go get -u ./...";
let state = atOne();
let calls: [string, Record<string, unknown>][] = [];
let notices: string[] = [];
/** What the server does with something that isn't forced. */
let refuses: Error | undefined;
/** What became of a goal. */
let goalWent = "sent";
standIn({
  useApp: () => state, usePrefs: () => ({ picks: {} }),
  sentWords: (words: string) => (how: string) => (how === "unsure" ? "It waits in the queue" : words),
  toast: (text: string) => void notices.push(text),
  rpc: async (method: string, p: Record<string, unknown>) => { if (method === "project.issues") return demoIssues("p_shop"); calls.push([method, p]); if (refuses && !p.force) throw refuses; return method.startsWith("orchestrator.") ? { id: "w_lead", how: goalWent } : "sent"; },
  attempt: async (job: () => Promise<unknown>, done?: string | ((r: unknown) => string)) => {
    try { const value = await job(); if (done) notices.push(typeof done === "string" ? done : done(value)); return { ok: true, value }; } catch (err) { notices.push(`failed: ${(err as Error).message}`); return { ok: false }; }
  },
});
const page = openPage();
const { TypeThere } = await import("../../src/web/at-prompt.tsx");
const { Lined } = await import("../../src/web/agent/lined.tsx");
const { StartBox, StartDialog } = await import("../../src/web/start.tsx");
const { ProjectIssues } = await import("../../src/web/pages/project-issues.tsx");
const { readIssues } = await import("../../src/web/issues.ts");
const { sayTo } = await import("../../src/web/say.ts");

const w = () => state.workspaces.find((x) => x.id === "w_docs")!;
const box = () => page.all("dialog")[0];
beforeEach(() => { state = atOne(); calls = []; notices = []; refuses = new AtPrompt(line); goalWent = "sent"; });
const sendNow = async () => { await page.show(() => <><Lined w={w()} /><TypeThere /></>); await page.click(page.get('[aria-label="Send now"]')); };
const send = { workspaceId: "w_docs", id: "q_7", force: undefined };

test("it asks, with what the prompt says and the way to the terminal, which has the keyboard", async () => {
  await sendNow();
  expect(calls).toEqual([["queue.send", send]]);
  expect(box()!.textContent).toContain("It waits at a prompt in its terminal");
  expect(box()!.textContent).toContain("Type this there all the same?");
  expect(page.get("dialog blockquote").textContent).toBe(line);
  const way = page.get("dialog footer a");
  expect([way.textContent, way.getAttribute("href")]).toEqual(["Open terminal", "#/w/w_docs/terminal"]);
  // Enter pressed twice isn't a yes.
  expect(document.activeElement as unknown).toBe(way);
  // At another prompt by now: that one counts.
  w().agent = { ...w().agent, message: "Overwrite go.sum?" };
  await page.redraw();
  expect(page.get("dialog blockquote").textContent).toBe("Overwrite go.sum?");
  await page.click(page.button("Cancel"));
});

test("on a yes it is typed", async () => {
  await sendNow();
  await page.click(page.button("Type it there"));
  expect(calls.slice(1)).toEqual([["queue.send", { ...send, force: true }]]);
  expect(notices).toEqual(["Sent"]);
  expect(box()).toBeUndefined();
});

test("the yes is for the terminal that the refusal named", async () => {
  refuses = new AtPrompt(line, "agent-seen");
  await sendNow();
  await page.click(page.button("Type it there"));
  expect(calls.slice(1)).toEqual([["queue.send", { ...send, force: "agent-seen" }]]);
});

test("on a no nothing is, and nothing is said to have gone wrong", async () => {
  for (const no of [() => page.click(page.button("Cancel")), () => page.click(page.get("dialog footer a")), () => page.press("Escape")]) {
    calls = [];
    await sendNow();
    await no();
    expect(calls).toHaveLength(1);
    expect(box()).toBeUndefined();
  }
  expect(notices).toEqual([]);
});

test("the message box keeps what was written on a no, and a second question ends the first with one", async () => {
  // It was idle when the window last heard of it.
  state.queued.w_docs = { ready: true, items: [] };
  await page.show(() => <TypeThere />);
  const say = sayTo(state, w());
  const sent: boolean[] = [];
  const [one, two] = ["one", "two"].map((text) => say.send(text).then((ok) => void sent.push(ok)));
  await one;
  expect(sent).toEqual([false]);
  await page.redraw();
  await page.click(page.button("Type it there"));
  await two;
  expect(sent).toEqual([false, true]);
  expect(calls.filter(([, p]) => p.force).map(([, p]) => p.text)).toEqual(["two"]);
});

test("without a prompt it is sent at once, and any other error is only told", async () => {
  refuses = undefined;
  await sendNow();
  expect([box(), notices]).toEqual([undefined, ["Sent"]]);
  refuses = new Error("its workspace isn't running");
  await page.click(page.get('[aria-label="Send now"]'));
  expect([box(), notices.at(-1)]).toEqual([undefined, "failed: its workspace isn't running"]);
  expect(calls).toHaveLength(2);
});

test("a goal for an orchestrator asks the same, keeps what was written on a no, and goes with force on a yes", async () => {
  await page.show(() => <><StartBox project="p_shop" /><TypeThere /></>);
  await page.click(page.button("Orchestrator"));
  const goal = () => page.get('textarea[aria-label="The task"]') as FakeElement & { value: string };
  await page.type(goal(), "Build the cart");
  const p = { projectId: "p_shop", goal: "Build the cart", fillIn: true };
  await page.press("Enter");
  expect(calls).toEqual([["orchestrator.begin", { ...p, force: undefined }]]);
  // The way to the terminal is the orchestrator's own.
  expect(page.get("dialog footer a").getAttribute("href")).toBe("#/w/w_lead/terminal");
  await page.click(page.button("Cancel"));
  expect([goal().value, calls.length, notices]).toEqual(["Build the cart", 1, []]);
  await page.click(page.button("SendEnter"));
  await page.click(page.button("Type it there"));
  expect(calls.slice(1)).toEqual([["orchestrator.begin", { ...p, force: undefined }], ["orchestrator.begin", { ...p, force: true }]]);
  expect(goal().value).toBe("");
});

test("opening the orchestrator's terminal closes New agent and keeps the goal for next time", async () => {
  function Start() {
    const [open, setOpen] = useState(true);
    return <>{open ? <StartDialog project="p_shop" onClose={() => setOpen(false)} /> : <button onClick={() => setOpen(true)}>New agent</button>}<TypeThere /></>;
  }
  await page.show(() => <Start />);
  await page.click(page.button("Orchestrator"));
  const goal = () => page.get('textarea[aria-label="The task"]') as FakeElement & { value: string };
  await page.type(goal(), "Build the cart");
  await page.press("Enter");
  expect(page.get('dialog[aria-label="New agent"]')).toBeDefined();
  const terminal = page.get('dialog footer a');
  expect(terminal.getAttribute("href")).toBe("#/w/w_lead/terminal");
  await page.click(terminal);
  expect(page.all("dialog")).toEqual([]);
  await page.click(page.button("New agent"));
  expect(goal().value).toBe("Build the cart");
  expect(calls).toHaveLength(1);
});

test("so do issues that are given to it", async () => {
  await readIssues("p_shop");
  await page.show(() => <><ProjectIssues projectId="p_shop" /><TypeThere /></>);
  await page.click(page.all('[aria-label^="Give to the orchestrator: #"]')[0]!);
  expect(calls).toHaveLength(1);
  expect(box()!.textContent).toContain("It waits at a prompt in its terminal");
  await page.click(page.button("Type it there"));
  expect(calls[1]).toEqual(["orchestrator.issues", { ...calls[0]![1], force: true }]);
});

test("a goal or an issue that only waits in the queue isn't said to have gone in", async () => {
  refuses = undefined;
  await readIssues("p_shop");
  for (goalWent of ["sent", "unsure"]) {
    notices = [];
    await page.show(() => <StartBox project="p_shop" />);
    await page.click(page.button("Orchestrator"));
    await page.type(page.get('textarea[aria-label="The task"]') as FakeElement & { value: string }, "Build the cart");
    await page.press("Enter");
    expect(notices).toEqual(goalWent === "sent" ? [] : ["It waits in the queue"]);
    notices = [];
    await page.show(() => <ProjectIssues projectId="p_shop" />);
    await page.click(page.all('[aria-label^="Give to the orchestrator: #"]')[0]!);
    expect(notices).toEqual([goalWent === "sent" ? expect.stringMatching(/^Gave #\d+ to the orchestrator$/) : "It waits in the queue"]);
  }
});
