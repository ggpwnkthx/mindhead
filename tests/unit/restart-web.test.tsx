/** "Restart with…": what the dialog says and sends, and an agent with a restart that is lined up (#127). */

import { beforeEach, expect, test } from "bun:test";
import { demoApi } from "../../src/demo/api.ts";
import { DemoBackend } from "../../src/demo/backend.ts";
import { demoState } from "../../src/demo/state.ts";
import { eventId } from "../../src/shared/activity.ts";
import { historyLines } from "../../src/shared/history.ts";
import type { Workspace } from "../../src/shared/types.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let demo = new DemoBackend(demoState());
let api = demoApi(demo, 1);
let calls: [string, Record<string, unknown>][] = [];
let notices: string[] = [];
let refuses: string | undefined;
standIn({
  useApp: () => demo.state(),
  rpc: async (method: string, p: Record<string, unknown>) => {
    if (method === "workspace.others") return ["dev-server"];
    calls.push([method, p]);
    if (refuses) throw new Error(refuses);
    return (api as unknown as Record<string, (p: unknown) => unknown>)[method]!(p);
  },
  attempt: async (job: () => Promise<unknown>, done?: string | ((r: unknown) => string)) => {
    try { const value = await job(); if (done) notices.push(typeof done === "string" ? done : done(value)); return { ok: true, value }; } catch (err) { notices.push(`failed: ${(err as Error).message}`); return { ok: false }; }
  },
});
const page = openPage();
const { RestartBar, RestartDialog, RestartNote } = await import("../../src/web/restart.tsx");
const { useAgentMenu } = await import("../../src/web/agent/menu.tsx");
const { EventRow } = await import("../../src/web/views/timeline/event.tsx");
const { groupTurns, toEntry, turnTitle } = await import("../../src/web/views/timeline/model.ts");
const { HistoryList } = await import("../../src/web/ui/task-history.tsx");
type Item = import("../../src/web/ui.tsx").Item;

const w = (id: string) => demo.workspace(id);
let closed = 0;
beforeEach(() => { demo = new DemoBackend(demoState()); api = demoApi(demo, 1); calls = []; notices = []; refuses = undefined; closed = 0; });
const open = (id: string) => page.show(() => <RestartDialog w={w(id)} onClose={() => closed++} />);
const text = () => page.get("dialog").textContent;
const main = () => page.get("dialog footer .btn.primary");
/** Picks from the menu behind the button with this name. */
const pick = async (name: string, label: string) => {
  await page.click(page.all("dialog button").find((b) => b.getAttribute("aria-label")?.startsWith(name) || b.textContent.startsWith(name))!);
  await page.click(page.all(".menu button").find((b) => b.querySelector("b")?.textContent === label)!);
};
const options = async (name: string) => {
  await page.click(page.all("dialog button").find((b) => b.getAttribute("aria-label")?.startsWith(name))!);
  const found = page.all(".menu button b").map((b) => b.textContent);
  await page.press("Escape");
  return found;
};

test("with the same harness all of it stays, and with another one the conversation doesn't", async () => {
  await open("w_search_claude");
  expect(text()).toContain("Its conversation, workspace and work stay.");
  expect(text()).not.toContain("handover");
  await pick("Harness", "Codex");
  expect(text()).toContain("Its workspace, branch and work stay. Its conversation doesn't carry over: Codex starts with a handover of the task, what was said since, and where the work stands.");
  // Only then is its container started over.
  expect(text()).toContain("What else runs in there ends: dev-server.");
  await pick("Harness", "Claude Code");
  expect(text()).not.toContain("dev-server");
});

test("nothing changed: the button says why it does nothing", async () => {
  await open("w_search_claude");
  expect(main().getAttribute("aria-disabled")).toBe("true");
  expect(page.get(`#${main().getAttribute("aria-describedby")}`).textContent).toBe("Nothing has changed yet. Pick another harness, another model or other skills.");
  await page.click(main());
  expect([calls, closed]).toEqual([[], 0]);
  await pick("Model", "Opus");
  expect(main().getAttribute("aria-disabled")).toBeNull();
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_claude", model: "opus" }]]);
  expect([notices, closed]).toEqual([["Restarted search-claude"], 1]);
  expect(w("w_search_claude").restarts?.at(-1)?.detail.to.model).toBe("opus");
});

test("in the middle of a turn it waits for the end, unless somebody wants it now", async () => {
  await open("w_search_codex");
  const ways = () => page.all("dialog [role=radio]").map((b) => [b.textContent, b.getAttribute("aria-checked")]);
  expect(ways()).toEqual([["After this turn", "true"], ["Now, and cut this turn short", "false"]]);
  await pick("Model", "GPT-5.5 mini");
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_codex", model: "gpt-5.5-mini" }]]);
  expect(notices).toEqual(["search-codex restarts after this turn"]);
  calls = [];
  await open("w_search_codex");
  await pick("Model", "GPT-5.5 mini");
  await page.click(page.button("Now, and cut this turn short"));
  expect(main().textContent).toBe("Restart now");
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_codex", model: "gpt-5.5-mini", force: true }]]);
});

test("at a prompt there is only now, and it says why", async () => {
  Object.assign(w("w_docs"), { agent: { state: "waiting", since: 1, message: "Allow this command?" } });
  await open("w_docs");
  expect(page.all("dialog [role=radio]").map((b) => b.textContent)).toEqual(["Now, and cut this turn short"]);
  expect(text()).toContain("It waits at a prompt in its terminal: Allow this command?");
  await pick("Harness", "Claude Code");
  await page.click(main());
  expect(calls[0]![1]).toMatchObject({ harness: "claude", force: true });
});

test("skills go as for a new agent: the library's by name, a repository's with the commit it has", async () => {
  const repo = demo.state().skillRepos.flatMap((r) => r.skills).find((s) => !s.why)!;
  Object.assign(w("w_search_claude"), { skills: ["release-notes", repo.id], givenSkills: [{ id: "release-notes", pick: "release-notes", rev: "1" }, { id: repo.name, pick: repo.id, rev: "2", source: { repository: repo.repository, commit: repo.commit, path: repo.path } }] });
  await open("w_search_claude");
  await pick("Skills", "stripe-testing");
  await page.press("Escape");
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_claude", skills: ["release-notes", { id: repo.id, commit: repo.commit }, "stripe-testing"], publicSkills: [] }]]);
});

const oldCommit = "a".repeat(40);
const olderCopy = (why?: string) => {
  const current = demo.state().skillRepos.flatMap((r) => r.skills).find((s) => !s.why)!;
  if (why) current.why = why;
  Object.assign(w("w_search_claude"), {
    skills: [current.id],
    givenSkills: [{ id: current.name, pick: current.id, rev: "old", source: { repository: current.repository, commit: oldCommit, path: current.path } }],
  });
  return { current, saved: `${current.id} at ${oldCommit.slice(0, 10)}` };
};

test("the saved commit is checked and can be dropped even when the current commit is disabled", async () => {
  const { current, saved } = olderCopy("The repository skill can't be picked.");
  await open("w_search_claude");
  await page.click(page.button("Skills (1)"));
  const old = page.button(saved);
  const next = page.button(current.id);
  expect(old.getAttribute("aria-checked")).toBe("true");
  expect(old.textContent).toContain(`The agent's saved copy. The repository has a newer copy at ${current.commit.slice(0, 10)}.`);
  expect(next.getAttribute("aria-checked")).toBe("false");
  expect(next.disabled).toBe(true);
  expect(next.textContent).toContain(current.why!);
  await page.click(old);
  expect(page.button(saved).getAttribute("aria-checked")).toBe("false");
  await page.press("Escape");
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_claude", skills: [], publicSkills: [] }]]);
});

test("adding another skill requires replacing or dropping an older copy before sending the list", async () => {
  const { current, saved } = olderCopy();
  await open("w_search_claude");
  await pick("Skills", "stripe-testing");
  await page.press("Escape");
  expect(main().getAttribute("aria-disabled")).toBe("true");
  expect(page.get(`#${main().getAttribute("aria-describedby")}`).textContent).toBe(`To change skills, pick ${current.id} at the current commit or drop the saved copy.`);
  await page.click(main());
  expect([calls, closed]).toEqual([[], 0]);

  await pick("Skills", current.id);
  expect(page.button(saved).getAttribute("aria-checked")).toBe("false");
  expect(page.button(current.id).getAttribute("aria-checked")).toBe("true");
  await page.press("Escape");
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_claude", skills: ["stripe-testing", { id: current.id, commit: current.commit }], publicSkills: [] }]]);
});

test("a model or harness change alone leaves the old repository copy out of the request", async () => {
  olderCopy();
  await open("w_search_claude");
  await pick("Model", "Opus");
  await page.click(main());
  expect(calls).toEqual([["workspace.restart", { id: "w_search_claude", model: "opus" }]]);
  expect(w("w_search_claude").givenSkills?.[0]?.source?.commit).toBe(oldCommit);

  await open("w_search_claude");
  await pick("Harness", "Codex");
  await page.click(main());
  expect(calls.at(-1)).toEqual(["workspace.restart", { id: "w_search_claude", harness: "codex", model: undefined }]);
});

test("a harness that takes no skills goes on without them, and says which", async () => {
  demo.state().harnesses.find((h) => h.id === "opencode")!.takesSkills = false;
  await open("w_checkout");
  await pick("Harness", "OpenCode");
  expect(text()).toContain("OpenCode takes no skills, so it goes on without webapp-testing");
  await page.click(main());
  expect(calls[0]![1]).toMatchObject({ harness: "opencode", skills: [], publicSkills: [] });
});

test("an orchestrator has no skills to pick and goes by its project, and its agents have the harnesses of its crew", async () => {
  await open("w_lead");
  expect(page.all("dialog .set-row b").map((b) => b.textContent)).toEqual(["Harness", "Model"]);
  expect(await options("Harness")).toEqual(["Claude Code", "Codex", "OpenCode", "Gemini CLI"]);
  await pick("Model", "Sonnet");
  await page.click(main());
  expect(calls).toEqual([["orchestrator.restart", { projectId: "p_shop", model: "sonnet" }]]);
  await open("w_checkout");
  expect(await options("Harness")).toEqual(["Claude Code", "Codex", "OpenCode"]);
});

test("one that doesn't run has the settings once it's started, and Escape closes the dialog", async () => {
  await open("w_flaky");
  expect(page.all("dialog [role=radio]")).toEqual([]);
  expect(main().textContent).toBe("Use at the next start");
  await page.press("Escape");
  expect(closed).toBe(1);
});

test("what the API says of a failure is shown as it is", async () => {
  refuses = "not signed in. It's back as it was, with its old settings and conversation.";
  await open("w_search_claude");
  await pick("Model", "Opus");
  await page.click(main());
  expect(notices).toEqual([`failed: ${refuses}`]);
});

test("a restart that is lined up shows what will change, on the page and in a row, and can be taken back", async () => {
  const both = () => page.show(() => <><RestartBar w={w("w_search_codex")} again={() => {}} /><RestartNote w={w("w_search_codex")} /></>);
  for (const name of ["Take back", "Take back the restart of search-codex"]) {
    demo.workspace("w_search_codex").restartPending = { by: "person", at: 1, harness: "claude", model: "opus" };
    await both();
    expect(page.get(".waits").textContent).toContain("Restarts after this turn");
    expect(page.get(".waits").textContent).toContain("Codex → Claude Code, GPT-5.5 → Opus");
    expect(page.get(".restart-note span").textContent).toBe("Restarts after this turn: Codex → Claude Code, GPT-5.5 → Opus");
    await page.click(page.all("button").find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!);
    expect(calls.at(-1)).toEqual(["workspace.restart.cancel", { id: "w_search_codex" }]);
    await both();
    expect(page.all("button")).toEqual([]);
  }
});

test("one that was lined up and failed says why, until somebody has read it", async () => {
  Object.assign(w("w_docs"), { restartError: "not signed in. It's back as it was, with its old settings and conversation." });
  let again = 0;
  const bar = () => page.show(() => <RestartBar w={w("w_docs")} again={() => again++} />);
  await bar();
  expect(page.get(".waits").textContent).toContain("It's back as it was");
  await page.click(page.button("Restart with…"));
  await page.click(page.button("Got it"));
  await bar();
  expect([again, page.all(".waits").length]).toEqual([1, 0]);
});

test("the menu has it once for each agent, and next to Start afresh for an orchestrator", async () => {
  let items: (of: Workspace) => Item[] = () => [];
  function Menus() { items = useAgentMenu().items; return null; }
  await page.show(() => <Menus />);
  const labels = (id: string) => items(w(id)).flatMap((i) => (typeof i === "object" && "label" in i ? [i.label] : []));
  for (const id of ["w_checkout", "w_lead"]) expect(labels(id).filter((l) => l === "Restart with…")).toHaveLength(1);
  expect(labels("w_lead")[labels("w_lead").indexOf("Start afresh") + 1]).toBe("Restart with…");
  expect(items(w("w_ota")).find((i) => typeof i === "object" && "label" in i && i.label === "Restart with…")).toMatchObject({ disabled: true });
  expect(labels("w_banner")).not.toContain("Restart with…");
});

test("the timeline has a restart as an event of its own, and the task's history has it too", async () => {
  const event = { kind: "message", by: "mindhead", at: 5, id: eventId(5, "restart"), text: "restarted by a person: claude, haiku → claude, sonnet" } as const;
  await page.show(() => <EventRow entry={toEntry(event)} openFile={() => {}} restore={() => {}} />);
  expect(page.get(".tl-event-label").textContent).toBe("Restartedby a person: claude, haiku → claude, sonnet");
  expect(turnTitle(groupTurns([event])[0]!)).toStartWith("Restarted by a person");
  const task = demo.state().tasks.find((t) => t.workspaceId === "w_checkout")!;
  expect(historyLines(task, { hostName: () => undefined, now: Date.now() }).join("\n")).toContain("restarted by a person: claude, haiku");
  await page.show(() => <HistoryList task={task} />);
  expect(page.get("ol").textContent).toContain("restarted by a person: claude, haiku");
});

test("the demo lines a restart up, takes it back, and does one at once", async () => {
  expect(demo.state().workspaces.filter((x) => x.restartPending).map((x) => x.id)).toEqual(["w_search_codex"]);
  expect((await api["workspace.restart.cancel"]({ id: "w_search_codex" })).restartPending).toBeUndefined();
  expect(await api["workspace.restart"]({ id: "w_checkout", harness: "codex" })).toMatchObject({ queued: true, workspace: { harness: "claude", restartPending: { harness: "codex" } } });
  const { queued, workspace } = await api["workspace.restart"]({ id: "w_checkout", harness: "codex", force: true });
  expect([queued, workspace.harness, workspace.model, workspace.restartPending]).toEqual([false, "codex", undefined, undefined]);
  const task = demo.state().tasks.find((t) => t.workspaceId === "w_checkout")!;
  expect([task.harness, task.history?.at(-1)?.what]).toEqual(["codex", "restarted"]);
  expect((await api["activity.list"]({ id: "w_checkout" })).events.some((e) => e.kind === "message" && e.text.includes("→ codex, default model"))).toBe(true);
  expect(() => api["workspace.restart"]({ id: "w_docs", harness: "shell" })).toThrow("can't take a handover");
  expect(await api["orchestrator.restart"]({ projectId: "p_fw", model: "opus" })).toMatchObject({ queued: false, workspace: { id: "w_fw_lead", model: "opus" } });
});
