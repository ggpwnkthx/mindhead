import { afterEach, describe, expect, test } from "bun:test";
import type { FunctionComponent, ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { InboxItem, QueuedMessage, TakenOut, Workspace } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

// The box reads the state and calls the server through the UI's store; here those are a stand-in.
let state: { templates: never[]; commands: never[]; projects: never[]; harnesses: object[]; workspaces: Workspace[]; tasks: never[]; models: object; about: object; inbox: object[]; queued: Record<string, { items: QueuedMessage[]; ready: boolean; paused?: boolean; held?: string }> };
type Notice = { text: string; bad?: boolean; action?: { label: string; run(): void } };
const notices: Notice[] = [];
const calls: [string, object][] = [];
/** What the server does with a call. Without one here it answers with nothing. */
let answers: Record<string, (p: any) => unknown> = {};
standIn({
  useApp: () => state,
  toast: (text: string, rest: Omit<Notice, "text"> = {}) => void notices.push({ text, ...rest }),
  rpc: async (method: string, p: object) => { calls.push([method, p]); return answers[method]?.(p) ?? {}; },
  attempt: async (job: () => Promise<unknown>) => { try { return { ok: true, value: await job() }; } catch { return { ok: false }; } },
});

const { addToMessage, Composer } = await import("../../src/web/agent/composer.tsx");
const { Menu } = await import("../../src/web/ui.tsx");
const { clearDraft, draftOf, setDraft } = await import("../../src/web/drafts.ts");

const w = { id: "w1", name: "api", state: "running", agent: { state: "working", since: 1 }, terminals: [], ports: [] } as unknown as Workspace;
const item = (id: string, text: string, pos: number): QueuedMessage => ({ id, workspaceId: w.id, text, pos, at: pos });
const show = (q?: { items: QueuedMessage[]; ready: boolean; paused?: boolean; held?: string }, { of = w, inbox = [], harnesses = [] }: { of?: Workspace; inbox?: Partial<InboxItem>[]; harnesses?: object[] } = {}) => {
  state = { templates: [], commands: [], projects: [], harnesses, workspaces: [of], tasks: [], models: {}, about: { models: {} }, inbox, queued: q ? { [w.id]: q } : {} };
  return renderToStaticMarkup(<Composer w={of} />).replace(/<svg.*?<\/svg>/gs, "");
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
  // Not beside Pause, where it is pressed by mistake.
  expect(html).not.toContain(">Clear</button>");
  expect(html).toContain('aria-label="More for this queue"');
  expect(html).toContain("Waiting for it to finish this turn.");
});

test("it says why it holds, and that it is paused", () => {
  const items = [item("a", "first thing", 0)];
  expect(show({ items, ready: false, held: "It waits in its terminal: Which one?" })).toContain("Holding: It waits in its terminal: Which one?");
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

test("while a question is open its answer has the only box, unless one was writing already", () => {
  const inbox: Partial<InboxItem>[] = [{ id: "i1", workspaceId: w.id, kind: "ask", to: "user", body: "Which one?" }];
  const folded = show(undefined, { inbox });
  expect(folded).not.toContain("<textarea");
  expect(folded).toContain(">Say something else</button>");
  // What is lined up can still be seen and stopped.
  expect(show({ items: [item("a", "first thing", 0)], ready: false }, { inbox })).toContain("1 message waiting");
  setDraft("message w1", "half a sentence");
  expect(show(undefined, { inbox })).toContain("half a sentence</textarea>");
  setDraft("message w1", "");
  // For somebody else to answer, or a wish to publish: there is no other box.
  expect(show(undefined, { inbox: [{ ...inbox[0], to: "w0" }] })).toContain("<textarea");
  expect(show(undefined, { inbox: [{ ...inbox[0], kind: "publish", body: "{}" }] })).toContain("<textarea");
  // On its own screen, that is where the answer goes.
  expect(show(undefined, { of: { ...w, agent: { state: "waiting", since: 1 } } as Workspace })).not.toContain("<textarea");
});

test("beside the box is what it is said to", () => {
  const harnesses = [{ id: "opencode", name: "OpenCode" }];
  expect(show(undefined, { of: { ...w, harness: "opencode", model: "openrouter/qwen3" } as Workspace, harnesses })).toContain("OpenCode, qwen3");
});

// ── What is pressed ──────────────────────────────────────────────────────

type Props = { children?: ReactNode; [name: string]: any };
/** Every element of a drawing, with its handlers, also what is inside of the components in it. */
function drawn(root: ReactNode): ReactElement<Props>[] {
  const all: ReactElement<Props>[] = [];
  const open = (node: ReactNode): ReactNode => {
    if (Array.isArray(node)) return node.map((x, n) => <Fragmented key={n}>{open(x)}</Fragmented>);
    if (!node || typeof node !== "object" || !("props" in node)) return node;
    const el = node as ReactElement<Props>;
    all.push(el);
    if (typeof el.type === "function") return <Opened of={el.type as FunctionComponent<Props>} props={el.props} />;
    return open(el.props.children);
  };
  const Fragmented = ({ children }: { children: ReactNode }) => children;
  const Opened = ({ of, props }: { of: FunctionComponent<Props>; props: Props }) => open(of(props) as ReactNode);
  renderToStaticMarkup(<Fragmented>{open(root)}</Fragmented>);
  return all;
}
/** The server's stand-in answers at once, so by the next task a press has done all that it does. */
const settled = () => new Promise((done) => setTimeout(done, 1));
type Q = { items: QueuedMessage[]; ready: boolean; paused?: boolean; held?: string };
const composer = (q: Q, of = w) => { show(q, { of }); return drawn(<Composer w={of} />); };
const labelled = (all: ReactElement<Props>[], label: string) => all.filter((e) => typeof e.type === "string" && e.props["aria-label"] === label);
afterEach(() => { notices.length = calls.length = 0; answers = {}; });

describe("removing and undoing", () => {
  const three = [item("a", "first thing", 0), item("b", "second thing", 1), item("c", "third thing", 2)];
  const line = three.map((m) => m.id);
  const undo = async () => { notices.at(-1)!.action!.run(); await settled(); };
  const clear = async (q: Q) => { (composer(q).find((e) => e.type === Menu && e.props.items[0]?.label === "Clear")!.props.items[0].run as () => void)(); await settled(); };

  test("one message goes at once, and Undo puts it back with its text and its place", async () => {
    answers = { "queue.delete": () => ({ items: [three[1]], line }) };
    labelled(composer({ items: three, ready: false }), "Remove")[1]!.props.onClick();
    await settled();
    expect(calls).toEqual([["queue.delete", { id: "b" }]]);
    expect(notices).toMatchObject([{ text: "Removed", action: { label: "Undo" } }]);
    await undo();
    expect(calls[1]).toEqual(["queue.putBack", { workspaceId: w.id, items: [three[1]], line }]);
  });

  test("Clear takes all of them, and Undo puts all of them back in their order", async () => {
    answers = { "queue.clear": () => ({ items: three, line }) };
    await clear({ items: three, ready: false });
    expect(notices).toMatchObject([{ text: "Removed 3 messages", action: { label: "Undo" } }]);
    await undo();
    expect(calls).toEqual([["queue.clear", { workspaceId: w.id }], ["queue.putBack", { workspaceId: w.id, items: three, line }]]);
  });

  test("when one of the others was delivered meanwhile, only what was removed comes back", async () => {
    // The first one went out before Clear reached the server, which says what it really took.
    answers = { "queue.clear": (): TakenOut => ({ items: three.slice(1), line: ["b", "c"] }) };
    await clear({ items: three, ready: false });
    expect(notices[0]!.text).toBe("Removed 2 messages");
    await undo();
    expect(calls[1]).toEqual(["queue.putBack", { workspaceId: w.id, items: three.slice(1), line: ["b", "c"] }]);
  });

  test("nothing is said to be removed that went out already", async () => {
    answers = { "queue.delete": () => ({ items: [], line: [] }) };
    labelled(composer({ items: three, ready: false }), "Remove")[0]!.props.onClick();
    await settled();
    expect(notices).toEqual([{ text: "It has gone out already" }]);
  });

  test("an Undo that fails can be tried again, since the text is only there", async () => {
    answers = { "queue.delete": () => ({ items: [three[0]], line }), "queue.putBack": () => { throw new Error("Mindhead's server doesn't answer"); } };
    labelled(composer({ items: three, ready: false }), "Remove")[0]!.props.onClick();
    await settled();
    await undo();
    expect(notices[1]).toMatchObject({ bad: true, action: { label: "Try again" } });
    answers = {};
    await undo();
    expect(calls.map(([m]) => m)).toEqual(["queue.delete", "queue.putBack", "queue.putBack"]);
    expect(notices).toHaveLength(2);
  });
});
