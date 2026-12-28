import { describe, expect, test } from "bun:test";
import { act, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, Task, Workspace } from "../../src/shared/types.ts";
import { statusIn } from "../../src/web/attention.ts";
import type { Status } from "../../src/web/status.ts";
import { wordsOn } from "../../src/web/removal.ts";
import { type Card, cardsOf, COLUMNS, columnOf, movesOf, workOf } from "../../src/web/views/board-model.ts";
import { whyWaiting } from "../../src/shared/waiting.ts";
import { standIn } from "./fake-store.ts";
import { withView } from "./view-dom.ts";
import { CAUSES, kept } from "./waits.ts";

const STATUSES: Status[] = ["building", "working", "waiting", "held", "done", "ready", "stopped", "failed", "lost"];
const STATES: Task["state"][] = ["waiting", "running", "review", "failed", "done", "dropped"];

const app = demoState();
const shop = new Set(["p_shop"]);
const statusFor = (state: AppState) => (w: Workspace) => statusIn(state, w, undefined);
const cards = cardsOf(app, shop, statusFor(app));
const named = (name: string, list: Card[] = cards) => list.find((c) => (c.task?.name ?? c.w!.name) === name)!;

test("an agent without a task is in the column for its status", () => {
  expect(Object.fromEntries(STATUSES.map((status) => [status, columnOf({ status })]))).toEqual({ building: "working", working: "working", waiting: "needs", held: "working", done: "check", ready: "idle", stopped: "idle", failed: "needs", lost: "idle" });
});

test("a task without an agent is in the column for its state", () => {
  expect(Object.fromEntries(STATES.map((task) => [task, columnOf({ task })]))).toEqual({ waiting: "planned", running: "working", review: "check", failed: "needs", done: "done", dropped: "done" });
});

test("what waits for the person always shows, and what is archived is done, whatever its task and status", () => {
  for (const status of STATUSES) for (const task of [undefined, ...STATES]) {
    expect(columnOf({ task, status: "waiting" })).toBe("needs");
    expect(columnOf({ task, status, archived: true })).toBe("done");
  }
});

test("finished work stays to be checked until it has gone somewhere", () => {
  expect(columnOf({ status: "ready", work: "unpublished" })).toBe("check");
  expect(columnOf({ status: "ready", reported: true })).toBe("check");
  for (const status of ["ready", "done", "stopped"] as const) for (const work of ["published", "merged"] as const) expect(columnOf({ status, work })).toBe("done");
  expect(columnOf({ status: "working", work: "merged" })).toBe("working");
});

test("what became of a branch", () => {
  const changes = { files: 2, additions: 1, deletions: 0, ahead: 1, dirty: false, head: "a" };
  const origin = { behind: 0, at: 0, published: { branch: "b", head: "a", merged: false } };
  expect(workOf({})).toBe("none");
  expect(workOf({ changes })).toBe("unpublished");
  expect(workOf({ changes, origin })).toBe("published");
  expect(workOf({ changes: { ...changes, head: "c" }, origin })).toBe("unpublished");
  expect(workOf({ changes: { ...changes, dirty: true }, origin })).toBe("unpublished");
  expect(workOf({ changes, origin: { ...origin, published: { ...origin.published, merged: true } } })).toBe("merged");
  expect(workOf({ changes, pr: { number: 1, url: "", state: "MERGED" } })).toBe("merged");
});

test("a task and its workspace are one card, and each is on the board once", () => {
  const inShop = app.workspaces.filter((w) => w.projectId === "p_shop");
  expect(cards.flatMap((c) => (c.w ? [c.w.id] : [])).sort()).toEqual(inShop.map((w) => w.id).sort());
  expect(cards.flatMap((c) => (c.task ? [c.task.id] : [])).sort()).toEqual(app.tasks.map((t) => t.id).sort());
  expect(named("checkout-ui")).toMatchObject({ key: "t_checkout-ui", w: { id: "w_checkout" } });
  expect(named("sale-banner")).toMatchObject({ column: "done", folded: "archived" });
  expect(named("legacy-cleanup")).toMatchObject({ column: "done", folded: "dropped" });
});

test("the demo's work is where one expects it", () => {
  const expected: Record<string, string> = { "e2e-tests": "planned", "checkout-ui": "working", payments: "working", "inventory-sync": "check", "email-receipts": "needs", "dark-mode": "needs", "search-claude": "check", "cart-service": "done" };
  expect(Object.fromEntries(Object.keys(expected).map((n): [string, string] => [n, named(n).column]))).toEqual(expected);
  const atlas = cardsOf(app, new Set(["p_atlas"]), statusFor(app));
  expect(named("order-pagination", atlas)).toMatchObject({ column: "needs", needs: [{ kind: "publish", item: { id: "i_publish" } }] });
  expect(named("flaky-test", atlas).column).toBe("idle");
  // One that a question can't reach right now is shown as that, as in the list.
  const away = structuredClone(app);
  away.workspaces.find((w) => w.id === "w_dark")!.state = "unreachable";
  expect(named("dark-mode", cardsOf(away, shop, statusFor(away)))).toMatchObject({ column: "idle", needs: [] });
});

test("cards keep their order when their state changes", () => {
  const busy = structuredClone(app);
  for (const w of busy.workspaces) w.agent.since = Math.random() * Date.now();
  busy.workspaces.reverse();
  const order = (list: Card[]) => list.map((c) => c.key);
  expect(order(cardsOf(busy, shop, statusFor(app)))).toEqual(order(cards));
});

test("a card can only be dragged where that means something", () => {
  expect(movesOf(named("e2e-tests"))).toEqual({ drop: "drop" });
  expect(movesOf(named("cart-service"))).toEqual({});
  // Stopping a task's agent leaves it idle. Done is for finished work, so it doesn't take the card.
  expect(movesOf(named("checkout-ui"))).toEqual({ drop: "drop", idle: "stop" });
  expect(movesOf(named("search-codex"))).toEqual({ done: "archive", idle: "stop" });
  // It asked something: stopped, it would still be waiting for the answer.
  expect(movesOf(named("dark-mode"))).toEqual({ done: "archive" });
  expect(movesOf(named("sale-banner"))).toEqual({ idle: "bringBack" });
  expect(movesOf(named("flaky-test", cardsOf(app, new Set(["p_atlas"]), statusFor(app))))).toEqual({ done: "archive", working: "start" });
  // Nothing can ever be dragged into being planned, asked about or checked.
  for (const c of cardsOf(app, new Set(app.projects.map((p) => p.id)), statusFor(app))) for (const column of ["planned", "needs", "check"] as const) expect(movesOf(c)[column]).toBeUndefined();
});

test("a planned task says what it waits for", () => {
  const why = (name: string, state: AppState = app) => whyWaiting(state.tasks.find((t) => t.name === name)!, state);
  expect(why("e2e-tests")).toBe("Waits for checkout-ui and payments");
  expect(why("load-test")).toBe("Waits for e2e-tests");
  expect(why("admin-orders")).toBe("Waits for build-server");
  expect(why("translations")).toStartWith("Waits for OpenAI's limit until ");
  const paused = structuredClone(app);
  paused.projects[0]!.orchestrator = { paused: "person" };
  expect(why("translations", paused)).toBe("Paused");
  // Without a wish it goes to any of the project's hosts that is online.
  const free = structuredClone(app);
  Object.assign(free.tasks.find((t) => t.name === "translations")!, { held: undefined });
  expect(why("translations", free)).toBe("Waits for room");
  free.projects[0]!.orchestrator = { hosts: ["h_build"] };
  expect(why("translations", free)).toBe("Waits for build-server");
  free.projects[0]!.orchestrator = { hosts: ["h_build", "h_gone"] };
  expect(why("translations", free)).toBe("Waits for its hosts");
});

// ── The view ─────────────────────────────────────────────────────────────

let state = app;
let narrow = false;
const calls: string[] = [];
let went = "";
standIn({ useStored: <T,>(_key: string, fallback: T) => useState(fallback), go: (to: string) => { went = to; }, useApp: () => state, useNarrow: () => narrow, rpc: async (method: string, p: { id?: string; workspaceId?: string; text?: string }) => { calls.push([method, p.id ?? p.workspaceId, p.text].filter(Boolean).join(" ")); return {}; } });
const { Board, menuOf } = await import("../../src/web/views/board.tsx");
const { ArchiveQuestion } = await import("../../src/web/organize.tsx");

const show = (projectId = "p_shop", next: AppState = app) => {
  state = next;
  return renderToStaticMarkup(<Board projectId={projectId} />).replace(/<svg.*?<\/svg>/gs, "");
};
const columnsOf = (html: string) => [...html.matchAll(/data-column="(\w+)"/g)].map((m) => m[1]);
const cardOf = (html: string, name: string) => html.split('<li class="board-card').find((part) => part.includes(`data-card="${name}"`))!;

test("the board has its columns, with a card for every piece of work", () => {
  const html = show();
  expect(columnsOf(html)).toEqual(COLUMNS.filter(c => c !== "idle"));
  for (const c of cards.filter((c) => !c.folded)) expect(html).toContain(`data-card="${c.task?.name ?? (c.w!.role ? "Orchestrator" : c.w!.name)}"`);
  // Folded away until asked for.
  expect(html).toContain("Dropped and archived, 2");
  expect(html).not.toContain('data-card="legacy-cleanup"');
  expect(html).not.toContain('href="#/p/p_shop/graph"');
});

test("a planned card opens its task text above the rest of its details", async () => {
  state = structuredClone(app);
  const task = state.tasks.find((t) => t.name === "e2e-tests")!;
  task.history = [{ at: task.at, what: "planned", by: "orchestrator", detail: { harness: task.harness, after: task.after } }];
  await withView(<Board projectId="p_shop" />, async (host) => {
    const card = host.querySelector(`[data-card="${task.name}"]`)!;
    const title = card.querySelector<HTMLButtonElement>(".board-title button[aria-expanded]")!;
    expect(card.querySelectorAll("summary")).toHaveLength(0);
    expect(title.getAttribute("aria-expanded")).toBe("false");
    expect(card.textContent).not.toContain(task.brief);
    await act(() => { title.click(); });
    expect(title.getAttribute("aria-expanded")).toBe("true");
    expect(card.querySelector("pre")?.textContent).toBe(task.brief);
    const details = card.querySelector(".board-more")!.textContent;
    const order = [task.brief, "Claude Code", "History"].map((words) => details.indexOf(words));
    expect(order[0]).toBeGreaterThanOrEqual(0);
    expect(order[1]).toBeGreaterThan(order[0]!);
    expect(order[2]).toBeGreaterThan(order[1]!);
    await act(() => { title.click(); });
    expect(title.getAttribute("aria-expanded")).toBe("false");
    expect(card.querySelectorAll(".board-more")).toHaveLength(0);
  });
});

test("a card says what it is, and links to the Inbox without a form", () => {
  const html = show();
  const dark = cardOf(html, "dark-mode");
  expect(dark).toContain('href="#/w/w_dark"');
  expect(dark).toContain("Should the theme follow the system setting until someone picks one?");
  expect(dark).toContain('href="#/inbox/i_dark"');
  expect(html).not.toContain("<form");
  expect(dark).toContain("Claude Code");
  expect(dark).toContain("this machine");
  expect(cardOf(html, "payments")).toContain("Asked the orchestrator");
  expect(cardOf(html, "e2e-tests")).toContain("Waits for checkout-ui and payments");
  expect(cardOf(html, "inventory-sync")).toContain("The orchestrator checks it");
  const publish = cardOf(show("p_atlas"), "order-pagination");
  expect(publish).toContain('href="#/inbox/i_publish"');
  expect(publish).not.toContain("Decline");
});

test("without tasks there is no column for planned ones, and an empty project says how to start", () => {
  expect(columnsOf(show("p_atlas"))).toEqual(["working", "needs", "check", "idle", "done"]);
  expect(show("p_atlas")).not.toContain("graph");
  expect(show("p_fw", { ...app, workspaces: [] })).toContain("Nothing on the board yet");
  expect(show("p_gone")).toContain("That project is gone");
});

test("on a phone it is one column at a time, what needs you first", () => {
  narrow = true;
  const html = show();
  narrow = false;
  expect(columnsOf(html)).toEqual(["needs"]);
  expect(html).toContain('role="tablist"');
  expect(html).not.toContain('draggable="true"');
});

test("what an agent wrote is text, and only so much of it", () => {
  const nasty = structuredClone(app);
  nasty.inbox.find((i) => i.id === "i_dark")!.body = `<img src=x>${"a".repeat(5000)}`;
  const html = show("p_shop", nasty);
  expect(html).not.toContain("<img");
  expect(html).not.toContain("a".repeat(1001));
});

test("the menu has what can be dragged, and what else there is for the state", () => {
  state = app;
  const labels = (name: string) => menuOf(app, named(name), () => {}, () => {}).flatMap((i) => (i !== "line" && "run" in i ? [i.label] : []));
  expect(labels("e2e-tests")).toEqual(["Drop the task"]);
  expect(labels("dark-mode")).toEqual(expect.arrayContaining(["Open", "Answer", "Review and publish", "Stop", "Archive"]));
  // One that doesn't run can't publish, but its changes are there to read.
  expect(menuOf(app, { ...named("dark-mode"), w: { ...named("dark-mode").w!, state: "stopped" } }, () => {}, () => {})).toContainEqual(expect.objectContaining({ label: "Review changes" }));
  expect(labels("email-receipts")).toEqual(expect.arrayContaining(["Start", "Drop the task"]));
  expect(labels("sale-banner")).toEqual(["Bring back", "Remove"]);
});

test("publishing from the board leads to the agent's changes, and asks nothing in place", () => {
  state = app;
  const asked: unknown[] = [];
  for (const i of menuOf(app, named("dark-mode"), (d) => asked.push(d), () => {})) if (i !== "line" && "run" in i && /publish/i.test(i.label)) i.run();
  expect(went).toBe("/w/w_dark/changes");
  expect(asked).toEqual([]);
});

test("stopping an agent in the middle of a turn is asked about first", () => {
  state = app;
  const stop = (name: string, agent: Workspace["agent"]["state"]) => {
    const c = named(name);
    const asked: unknown[] = [];
    const items = menuOf(app, { ...c, w: { ...c.w!, state: "running", agent: { ...c.w!.agent, state: agent } } }, (d) => asked.push(d), () => {});
    for (const i of items) if (i !== "line" && "run" in i && i.label === "Stop") i.run();
    return asked;
  };
  calls.length = 0;
  for (const agent of ["starting", "working", "waiting"] as const) expect(stop("checkout-ui", agent)).toEqual([{ kind: "stop", id: "w_checkout" }]);
  expect(calls).toEqual([]);
  // Between turns there is nothing to lose.
  for (const agent of ["idle", "exited"] as const) expect(stop("checkout-ui", agent)).toEqual([]);
  expect(calls).toEqual(["workspace.stop w_checkout", "workspace.stop w_checkout"]);
});

test("a task that Mindhead adopted is marked on the board and in the Tasks tab, with why as the tip", async () => {
  const says = "Mindhead found an agent of yours without a task, invoices (working, made 3h ago), and lists it as the task invoices.";
  const mark = `<span class="badge" data-tip="${says}">Adopted</span>`;
  const html = show();
  expect(cardOf(html, "invoices")).toContain(mark);
  expect(html.split(">Adopted<")).toHaveLength(2);
  const { TasksPanel } = await import("../../src/web/orchestrator.tsx");
  const tab = renderToStaticMarkup(<TasksPanel w={app.workspaces.find((w) => w.id === "w_lead")!} reloadRepo={() => {}} />);
  expect(tab.split('<li class="task ').find((row) => row.includes("<b>invoices</b>"))).toContain(mark);
  expect(tab.split(">Adopted<")).toHaveLength(2);
  // Its workspace is gone, and with it the state.
  expect(wordsOn(app.tasks.find((t) => t.name === "invoices")!, { ...app, workspaces: [] }).adopted).toContain("invoices (made 3h ago)");
});

for (const name of ["e2e-tests", "checkout-ui"]) test(`the ${name} card shows a short origin and gives the reason in its details`, async () => {
  state = structuredClone(app);
  const task = state.tasks.find((t) => t.name === name)!;
  task.because = ["cart-service", "inventory-sync"];
  task.why = "totals were rounded twice";

  await withView(<Board projectId="p_shop" />, async (host) => {
    const card = host.querySelector(`[data-card="${name}"]`)!;
    expect(card.querySelector(".board-origin")?.textContent).toBe("Came from cart-service and 1 more");
    expect(card.querySelector(".board-origin")?.textContent).not.toContain(task.why!);
    expect(host.querySelector('[data-card="payments"] .board-origin')).toBeNull();
    if (name === "e2e-tests") expect(card.querySelector(".board-line")?.textContent).toBe("Waits for checkout-ui and payments");

    const toggle = card.querySelector<HTMLElement>(task.workspaceId ? "summary" : ".board-title button")!;
    await act(() => { toggle.click(); });
    expect(card.querySelector(".board-more")?.textContent).toContain("Came from cart-service and inventory-sync: totals were rounded twice");
  });
});

test("the Tasks tab gives the origin and reason alongside the tasks it waits for", async () => {
  const { TasksPanel } = await import("../../src/web/orchestrator.tsx");
  state = structuredClone(app);
  const task = state.tasks.find((t) => t.name === "e2e-tests")!;
  task.because = ["cart-service"];
  task.why = "the <img> tag\x1b was missing";

  await withView(<TasksPanel w={state.workspaces.find((w) => w.id === "w_lead")!} reloadRepo={() => {}} />, async (host) => {
    const toggle = [...host.querySelectorAll(".task-row button")].find((b) => b.querySelector("b")?.textContent === task.name) as HTMLButtonElement;
    await act(() => { toggle.click(); });
    const details = toggle.closest(".task")!.querySelector(".task-more")!;
    expect(details.textContent).toContain("after checkout-ui, payments");
    expect(details.textContent).toContain("Came from cart-service: the <img> tag was missing");
    expect(details.querySelector("img")).toBeNull();
  });
});

test("a dropped task says who removed its workspace, and where its work is", () => {
  const task = app.tasks.find((t) => t.name === "legacy-cleanup")!;
  const { note, removal } = wordsOn(task, app);
  expect(note).toBe("cart-service replaced all of it already.");
  expect(removal).toMatch(/^The orchestrator removed its workspace when the task was dropped \(.+\)\. Its work, uncommitted files included, is kept as refs\/mindhead\/w_legacy\/snapshot in the project's mirror\.$/);
  // Dropped because its workspace went, the note is the start of the same sentence.
  expect(wordsOn({ ...task, note: "The orchestrator removed its workspace when the task was dropped" }, app).note).toBeUndefined();
  expect(wordsOn(app.tasks.find((t) => t.name === "payments")!, app)).toEqual({ note: undefined, removal: undefined });
});

test("a task's details have its history, folded until asked for", async () => {
  const { HistoryList } = await import("../../src/web/ui/task-history.tsx");
  const { TasksPanel } = await import("../../src/web/orchestrator.tsx");
  const email = app.tasks.find((t) => t.name === "email-receipts")!;
  const card = cardOf(show(), "email-receipts");
  expect(card).toMatch(new RegExp(`aria-expanded="false">History</button><span class="muted">${email.history!.length}</span>`));
  expect(card).not.toContain("start failed");
  // An agent without a task has none, nor has a task of which nothing was written down.
  expect(cardOf(show(), "dark-mode")).not.toContain("History");
  expect(show("p_shop", { ...app, tasks: app.tasks.map((t) => ({ ...t, history: undefined })) })).not.toContain("History");
  // Opened: the lines of the command line, in order.
  const list = renderToStaticMarkup(<HistoryList task={email} />);
  const lines = [...list.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]!);
  expect(lines).toHaveLength(email.history!.length);
  expect(lines[0]).toMatch(/^8h ago \(.+\)  planned by the orchestrator: opencode, after cart-service$/);
  for (const [i, words] of ["planned", "started by mindhead: workspace email-receipts (w_email_1) on this machine", "failed to come up", "start failed", "started again by mindhead", "removed by mindhead", "started by mindhead: workspace email-receipts (w_email) on this machine", "failed to come up", "start failed"].entries()) expect(lines[i]).toContain(words);
  // What an agent wrote is text.
  expect(renderToStaticMarkup(<HistoryList task={{ ...email, history: [{ at: 1, what: "asked", by: "agent", detail: { text: "<img src=x>" } }] }} />)).toContain("&lt;img src=x&gt;");
  expect(renderToStaticMarkup(<TasksPanel w={app.workspaces.find((w) => w.id === "w_lead")!} reloadRepo={() => {}} />)).toContain("<b>email-receipts</b>");
});

describe("a planned task on the board", () => {
  const says = (html: string, name: string) => {
    const card = cardOf(html, name);
    return { tone: /data-tone="(\w+)"/.exec(card)![1]!, line: /class="board-line">(.*?)<\/p>/.exec(card)![1]!.replaceAll("&#x27;", "'"), badges: /class="board-badges">(.*?)<\/div>/s.exec(card)![1]!.replace(/<[^>]*>/g, "") };
  };

  for (const cause of CAUSES) test(`has the badge and the reason for ${cause.on}`, () => {
    const { line, badges, tone } = says(show("p_shop", kept(cause).app), "translations");
    expect(line).toMatch(cause.why);
    expect({ badges, tone }).toEqual({ badges: cause.label, tone: cause.tone });
  });

  test("the demo's say who they wait for", () => {
    const html = show();
    expect(["load-test", "admin-orders", "a11y-check", "translations"].map((name) => says(html, name).badges)).toEqual(["Waiting", "Blocked", "Waiting", "Blocked"]);
  });
});

describe("a planned task that waits for an approval", () => {
  const link = '<a class="btn board-acts" href="#/inbox/i_skill">Approve …</a>';

  test("leads to its entry, and stays in Planned with the amber edge", () => {
    const html = show();
    expect(cardOf(html, "a11y-check")).toContain(link);
    expect(cardOf(html, "a11y-check")).toContain('data-tone="needs"');
    expect(named("a11y-check").column).toBe("planned");
    // The request is on the orchestrator's card already, so it is counted once.
    expect(html).toContain("<h2>Needs you<span>3</span></h2>");
    expect(html).toContain("<h2>Planned<span>6</span></h2>");
    for (const name of ["e2e-tests", "admin-orders", "translations"]) expect(cardOf(html, name)).not.toContain("board-acts");
  });

  test("has the way there in its menu", () => {
    state = app;
    went = "";
    const items = menuOf(app, named("a11y-check"), () => {}, () => {}).flatMap((i) => (i !== "line" && "run" in i ? [i] : []));
    expect(items.map((i) => i.label)).toEqual(["Approve …", "Drop the task"]);
    items[0]!.run();
    expect(went).toBe("/inbox/i_skill");
  });

  test("is named on the card of the orchestrator that asks", () => {
    const lead = cardOf(show(), "Orchestrator");
    expect(lead).toContain("For the task a11y-check");
    expect(lead).toContain(link);
  });

  test("has no button when it waits for another task first, or once it was approved", () => {
    const later = structuredClone(app);
    later.tasks.find((t) => t.name === "a11y-check")!.after = ["payments"];
    expect(cardOf(show("p_shop", later), "a11y-check")).not.toContain("board-acts");
    const approved = structuredClone(app);
    approved.inbox.find((i) => i.id === "i_skill")!.answeredAt = 1;
    expect(cardOf(show("p_shop", approved), "a11y-check")).toContain("Waits for room");
    expect(cardOf(show("p_shop", approved), "a11y-check")).not.toContain("board-acts");
  });
});

describe("dragging a card on the board", () => {
  for (const outcome of ["accepted", "refused", "cancelled with Escape"] as const) {
    test(outcome, async () => {
      state = app;
      narrow = false;
      calls.length = 0;
      await withView(<Board projectId="p_atlas" />, async (host, win) => {
        const card = host.querySelector<HTMLElement>('[data-card="flaky-test"]')!;
        const accepts = outcome !== "refused";
        const column = host.querySelector(accepts ? '[data-column="working"]' : '[data-column="check"]')!;
        const dataTransfer = new win.DataTransfer();
        const drag = async (target: Element, type: string) => {
          const event = new win.DragEvent(type, { bubbles: true, cancelable: true });
          Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
          await act(() => { target.dispatchEvent(event); });
          return event;
        };

        expect(card.getAttribute("draggable")).toBe("true");
        await drag(card, "dragstart");
        expect(dataTransfer.getData("text/plain")).toBe("flaky-test");
        expect(card.classList.contains("dragged")).toBe(true);
        expect(column.classList.contains(accepts ? "takes" : "refuses")).toBe(true);
        expect((await drag(column, "dragover")).defaultPrevented).toBe(accepts);
        expect(column.classList.contains("over")).toBe(accepts);

        if (outcome === "cancelled with Escape") {
          // The browser ends a native drag on Escape by sending dragend without a drop.
          await act(() => { card.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
          await drag(card, "dragend");
        } else {
          await drag(column, "drop");
        }
        expect(calls).toEqual(outcome === "accepted" ? ["workspace.start w_flaky"] : []);
        expect(host.querySelector("dialog[open]")).toBeNull();
        expect(host.querySelectorAll(".dragged, .board-column.takes, .board-column.refuses, .board-column.over")).toHaveLength(0);
      });
    });
  }
});

describe("an open task on the board", () => {
  const open = (c: Card) => !!c.task && !["done", "dropped"].includes(c.task.state);
  const leadless = { ...app, workspaces: app.workspaces.filter((w) => w.id !== "w_lead") };
  const labels = (state: AppState, c: Card) => menuOf(state, c, () => {}, () => {}).flatMap((i) => (i !== "line" && "run" in i ? [i.label] : []));

  test("is dropped on a place of its own, and is never dropped or archived by Done", () => {
    const all = cardsOf(app, new Set(app.projects.map((p) => p.id)), statusFor(app));
    for (const c of all.filter(open)) {
      expect(movesOf(c).drop).toBe("drop");
      expect(movesOf(c).done).toBe(c.task!.name === "inventory-sync" ? "accept" : undefined);
    }
    for (const c of all.filter((c) => !open(c))) expect(movesOf(c).drop).toBeUndefined();
    expect(show()).not.toContain("data-drop");
  });

  test("can be accepted once it is to be checked, if there is an orchestrator to merge it", () => {
    expect(movesOf(named("inventory-sync")).done).toBe("accept");
    state = app;
    expect(labels(app, named("inventory-sync"))).toEqual(expect.arrayContaining(["Accept", "Drop the task"]));
    expect(labels(app, named("checkout-ui"))).not.toContain("Accept");
    const alone = named("inventory-sync", cardsOf(leadless, shop, statusFor(leadless)));
    expect(alone.column).toBe("check");
    expect(movesOf(alone)).toEqual({ drop: "drop" });
    expect(labels(leadless, alone)).not.toContain("Accept");
    // Checked work of an agent without a task has nobody to merge it: Done archives it, as before.
    expect(movesOf(named("search-claude")).done).toBe("archive");
    expect(labels(app, named("search-claude"))).not.toContain("Accept");
  });

  test("a paused merge instruction already in the queue prevents another acceptance", () => {
    const queued = structuredClone(app);
    queued.queued.w_lead = { ready: false, paused: true, items: [{ id: "q", workspaceId: "w_lead", at: Date.now(), pos: 0, text: "The person accepts inventory-sync: merge it." }] };
    const card = named("inventory-sync", cardsOf(queued, shop, statusFor(queued)));
    expect(movesOf(card).done).toBeUndefined();
  });

  for (const ready of [false, true]) test(`tells the orchestrator from the menu, ${ready ? "at once when it is idle" : "in its queue while it is busy"}`, async () => {
    state = structuredClone(app);
    state.queued.w_lead = { items: [], ready };
    calls.length = 0;
    await withView(<Board projectId="p_shop" />, async (host, win) => {
      // The menu lies in the top layer, which happy-dom doesn't have.
      win.HTMLElement.prototype.showPopover = () => {};
      for (const [key, value] of Object.entries({ Element: win.Element, innerWidth: 1280, innerHeight: 800 })) Object.defineProperty(globalThis, key, { configurable: true, value });
      const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
      const button = (words: string) => [...win.document.querySelectorAll("button")].find((b) => b.textContent === words)!;
      await click(host.querySelector('[data-card="inventory-sync"] [aria-label="More for inventory-sync"]')!);
      await click(button("Accept"));
      expect(calls).toEqual([]);
      expect(win.document.querySelector("dialog")!.textContent).toContain("The orchestrator is told to merge it");
      await click([...win.document.querySelectorAll("dialog button")].find((b) => b.textContent === "Accept")!);
      await click(host.querySelector('[data-card="inventory-sync"] [aria-label="More for inventory-sync"]')!);
      expect(!!button("Accept")).toBe(false);
      expect(host.querySelector('[data-card="inventory-sync"]')?.textContent).toContain("Acceptance pending");
      expect(calls).toEqual([`${ready ? "queue.send" : "queue.add"} w_lead The person accepts inventory-sync: merge it.`]);
      expect(win.document.querySelector("dialog")).toBeNull();
    }).finally(() => { for (const key of ["Element", "innerWidth", "innerHeight"]) Reflect.deleteProperty(globalThis, key); });
  });

  for (const to of ["done", "drop"] as const) test(`asks before it is ${to === "done" ? "accepted by a drag to Done" : "dropped by a drag to its place"}`, async () => {
    state = app;
    calls.length = 0;
    await withView(<Board projectId="p_shop" />, async (host, win) => {
      const card = host.querySelector<HTMLElement>('[data-card="inventory-sync"]')!;
      const dataTransfer = new win.DataTransfer();
      const drag = async (target: Element, type: string) => {
        const event = new win.DragEvent(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
        await act(() => { target.dispatchEvent(event); });
        return event;
      };
      await drag(card, "dragstart");
      const done = host.querySelector('[data-column="done"]')!;
      expect(done.textContent).toContain("Drop here to accept it: the orchestrator merges it");
      expect(done.textContent).not.toContain("drop the task");
      const target = to === "done" ? done : host.querySelector("[data-drop]")!;
      expect(target.textContent).toContain(to === "done" ? "accept" : "Drop the task");
      expect((await drag(target, "dragover")).defaultPrevented).toBe(true);
      expect(target.classList.contains("over")).toBe(true);
      await drag(target, "drop");
      expect(host.querySelector("[data-drop]")).toBeNull();
      expect(calls).toEqual([]);
      expect(win.document.querySelector("dialog")!.textContent).toContain(to === "done" ? "Accept inventory-sync?" : "Drop the task inventory-sync?");
    });
  });

  test("that isn't checked yet is refused by Done", async () => {
    state = app;
    await withView(<Board projectId="p_shop" />, async (host, win) => {
      const event = (type: string) => { const e = new win.DragEvent(type, { bubbles: true, cancelable: true }); Object.defineProperty(e, "dataTransfer", { value: new win.DataTransfer() }); return e; };
      await act(() => { host.querySelector('[data-card="checkout-ui"]')!.dispatchEvent(event("dragstart")); });
      const done = host.querySelector('[data-column="done"]')!;
      expect(done.classList.contains("refuses")).toBe(true);
      const over = event("dragover");
      await act(() => { done.dispatchEvent(over); });
      expect(over.defaultPrevented).toBe(false);
      expect(host.querySelector("[data-drop]")).not.toBeNull();
    });
  });
});

describe("archiving from the board", () => {
  const CUT = "It is in the middle of a turn, which is cut short.";
  type Win = Window & typeof globalThis;
  const questions = (win: Win) => [...win.document.querySelectorAll("dialog")];
  const press = async (win: Win, words: string, within = "") => { await act(async () => { [...win.document.querySelectorAll<HTMLElement>(`${within} button`)].find((b) => b.textContent === words)!.click(); }); };
  const dragToDone = async (host: HTMLElement, win: Win, name: string) => {
    const fire = async (target: Element, type: string) => {
      const e = new win.DragEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, "dataTransfer", { value: new win.DataTransfer() });
      await act(() => { target.dispatchEvent(e); });
    };
    await fire(host.querySelector(`[data-card="${name}"]`)!, "dragstart");
    await fire(host.querySelector('[data-column="done"]')!, "drop");
  };

  for (const [name, id, cut] of [["search-codex", "w_search_codex", true], ["search-claude", "w_search_claude", false]] as const) test(`by a drag to Done asks once, and ${cut ? "says that a turn is cut short" : "says nothing of a turn where none is"}`, async () => {
    state = app;
    calls.length = 0;
    await withView(<><Board projectId="p_shop" /><ArchiveQuestion /></>, async (host, win) => {
      await dragToDone(host, win, name);
      expect(questions(win)).toHaveLength(1);
      expect(questions(win)[0]!.textContent).toContain(`Archive ${name}?`);
      expect(questions(win)[0]!.textContent!.includes(CUT)).toBe(cut);
      expect(calls).toEqual([]);
      await press(win, "Archive", "dialog");
      expect(calls).toEqual([`workspace.archive ${id}`]);
      expect(questions(win)).toEqual([]);
    });
  });

  test("by the menu asks once, with the same words", async () => {
    state = app;
    calls.length = 0;
    await withView(<><Board projectId="p_shop" /><ArchiveQuestion /></>, async (host, win) => {
      win.HTMLElement.prototype.showPopover = () => {};
      for (const [key, value] of Object.entries({ Element: win.Element, innerWidth: 1280, innerHeight: 800 })) Object.defineProperty(globalThis, key, { configurable: true, value });
      await act(async () => { host.querySelector<HTMLElement>('[aria-label="More for search-codex"]')!.click(); });
      await act(async () => { [...win.document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((b) => b.textContent!.startsWith("Archive"))!.click(); });
      expect(questions(win)).toHaveLength(1);
      expect(questions(win)[0]!.textContent).toContain(CUT);
      expect(calls).toEqual([]);
      await press(win, "Archive", "dialog");
      expect(calls).toEqual(["workspace.archive w_search_codex"]);
      expect(questions(win)).toEqual([]);
    }).finally(() => { for (const key of ["Element", "innerWidth", "innerHeight"]) Reflect.deleteProperty(globalThis, key); });
  });
});

test("the card of a pinned agent has the mark, in words for a screen reader too", () => {
  state = app;
  const html = renderToStaticMarkup(<Board projectId="p_shop" />);
  expect(html.match(/aria-label="Pinned"/g)).toHaveLength(1);
  expect(html).toMatch(/dark-mode<\/a><svg[^>]*aria-label="Pinned"/);
});
