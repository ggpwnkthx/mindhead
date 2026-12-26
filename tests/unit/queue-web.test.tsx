import { expect, test } from "bun:test";
import type { QueuedMessage, Workspace } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

// The box reads the state and calls the server through the UI's store; here those are a stand-in.
let state: { templates: never[]; commands: never[]; projects: never[]; queued: Record<string, { items: QueuedMessage[]; ready: boolean; paused?: boolean; held?: string }> };
standIn({ useApp: () => state });

// The copy of React that the page's own files use, so that hooks work outside a browser.
const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup } = (await import(server)) as typeof import("react-dom/server");
const { addToMessage, Composer } = await import("../../src/web/agent/composer.tsx");
const { clearDraft, draftOf, setDraft } = await import("../../src/web/drafts.ts");

const w = { id: "w1", name: "api", state: "running", agent: { state: "working", since: 1 }, terminals: [], ports: [] } as unknown as Workspace;
const item = (id: string, text: string, pos: number): QueuedMessage => ({ id, workspaceId: w.id, text, pos, at: pos });
const show = (q?: { items: QueuedMessage[]; ready: boolean; paused?: boolean; held?: string }) => {
  state = { templates: [], commands: [], projects: [], queued: q ? { [w.id]: q } : {} };
  return renderToStaticMarkup(<Composer w={w} />).replace(/<svg.*?<\/svg>/gs, "");
};

test("the button says what will happen: send now when it is idle, queue when it is at work", () => {
  expect(show({ items: [], ready: true })).toContain(">Send</button>");
  expect(show({ items: [], ready: true })).toContain('placeholder="Message the agent"');
  expect(show({ items: [], ready: false })).toContain(">Queue</button>");
  expect(show({ items: [], ready: false })).toContain('placeholder="Message the agent when it has finished this turn"');
  // Nothing is lined up, so there is no list and no reason to show.
  expect(show({ items: [], ready: false })).not.toContain("queue-list");
});

test("with nothing lined up, the box says why a message would wait", () => {
  // Not in a turn at all: it is signed out, or it asked something, or its terminal waits.
  expect(show({ items: [], ready: false, held: "It asked you something." })).toContain('placeholder="Message the agent. It asked you something."');
  expect(show({ items: [], ready: false, held: "Its harness isn't signed in." })).toContain("Message the agent. Its harness isn&#x27;t signed in.");
});

test("the queue is a short list, with what each message can do", () => {
  const html = show({ items: [item("a", "first thing", 0), item("b", "second thing", 1)], ready: false });
  expect(html).toContain("2 messages waiting");
  expect(html).toContain('aria-label="Message 1 of 2"');
  expect(html).toContain('aria-label="Message 2 of 2"');
  expect([...html.matchAll(/draggable="true"/g)]).toHaveLength(2);
  expect(html.match(/aria-label="Move up"[^>]*disabled/g)).toHaveLength(1);
  expect(html.match(/aria-label="Move down"[^>]*disabled/g)).toHaveLength(1);
  for (const label of ["Move up", "Move down", "Send now", "Remove"]) expect(html).toContain(`aria-label="${label}"`);
  expect(html).toContain(">Pause</button>");
  expect(html).toContain(">Clear</button>");
  expect(html).toContain("Waiting for it to finish this turn.");
});

test("it says why it holds, and that it is paused", () => {
  const items = [item("a", "first thing", 0)];
  expect(show({ items, ready: false, held: "It waits in its terminal: Which one?" })).toContain("Holding: It waits in its terminal: Which one?");
  expect(show({ items, ready: false, held: "Its workspace is stopped." })).toContain("Holding: Its workspace is stopped.");
  const paused = show({ items, ready: false, paused: true });
  expect(paused).toContain("Paused. Nothing goes out until you resume.");
  expect(paused).toContain('placeholder="Message the agent. The queue is paused."');
  expect(paused).toContain(">Resume</button>");
  // Paused comes first: that is the person's own doing.
  expect(show({ items, ready: false, paused: true, held: "Its workspace is stopped." })).toContain("Paused. Nothing goes out until you resume.");
});

test("what is written stays outside of the box, one for each agent, and can be added to", () => {
  expect(addToMessage(w.id, "> quoted")).toBe(false);
  expect(show()).toContain("&gt; quoted</textarea>");
  addToMessage(w.id, "and more");
  expect(show()).toContain("&gt; quoted\n\nand more</textarea>");
  addToMessage("w2", "for another");
  expect(show()).not.toContain("for another");
  for (const id of ["w1", "w2"]) setDraft(`message ${id}`, "");
  expect(show()).toContain("></textarea>");
});

test("what was added while a message was on its way stays", () => {
  setDraft("x", "sent\n\nadded since");
  clearDraft("x", "sent");
  expect(draftOf("x")).toBe("added since");
  clearDraft("x", "added since");
  expect(draftOf("x")).toBe("");
});
