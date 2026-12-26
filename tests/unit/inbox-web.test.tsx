import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { nextInQueue } from "../../src/web/attention.ts";
import { setDraft } from "../../src/web/drafts.ts";
import { type Entry, inboxOf } from "../../src/web/inbox.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
let narrow = false;
standIn({ useApp: () => state, useNarrow: () => narrow });

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup: render } = (await import(server)) as typeof import("react-dom/server");
const { InboxPage } = await import("../../src/web/pages/inbox.tsx");
const { AskBar } = await import("../../src/web/agent/ask-bar.tsx");
const { EntryView } = await import("../../src/web/needs.tsx");

const w = (id: string) => state.workspaces.find((w) => w.id === id)!;
const queue = () => inboxOf(state, {}).needs;

test("the phone has a list and an addressed entry, and the desktop has both", () => {
  state = demoState();
  narrow = true;
  const listing = render(<InboxPage />);
  expect(listing).toContain("order-pagination");
  expect(listing).toContain("build-server");
  expect(listing).not.toContain("Your answer");
  const detail = render(<InboxPage item="i_dark" />);
  expect(detail).toContain('aria-label="Inbox"');
  expect(detail).toContain("1 of 6");
  expect(detail).toContain("Your answer");
  expect(detail).not.toContain('aria-label="Inbox entries"');
  narrow = false;
  const desktop = render(<InboxPage />);
  expect(desktop).toContain('aria-label="Inbox entries"');
  expect(desktop).toContain("Your answer");
  expect(desktop).toContain('aria-current="true"');
});

test("the Inbox and the agent share an answer draft, including a settled question", () => {
  state = demoState();
  const question = queue().find((e) => e.key === "i_dark")!;
  const draft = "System until someone chooses <one>.";
  setDraft("answer i_dark", draft);
  try {
    const inbox = render(<InboxPage item="i_dark" />);
    const agent = render(<AskBar w={w("w_dark")} />);
    const settled = render(<EntryView entry={question} whose settled />);
    for (const html of [inbox, agent, settled]) {
      expect(html).toContain("System until someone chooses &lt;one&gt;.");
      expect(html.match(/aria-label="Your answer"/g)).toHaveLength(1);
    }
    expect(settled).toContain("This question is dealt with");
    expect(settled).toContain('disabled=""');
  } finally {
    setDraft("answer i_dark", "");
  }
});

test("publish has two explicit decisions and leads to the requested branch", () => {
  state = demoState();
  const request = queue().find((e) => e.key === "i_publish")!;
  const inbox = render(<EntryView entry={request} whose />);
  const changes = render(<EntryView entry={request} whose={false} />);
  for (const html of [inbox, changes]) {
    expect(html).toContain("mindhead/order-pagination");
    expect(html).toContain("Decline");
    expect(html).toContain("Publish</button>");
  }
  expect(inbox).toContain("Read the changes");
  expect(inbox).toContain("Reading changed files");
  expect(changes).not.toContain("Read the changes");
  const bar = render(<AskBar w={w("w_pagination")} />);
  expect(bar).toContain('href="#/w/w_pagination/changes"');
  expect(bar).not.toContain("Publish</button>");
});

test("finished entries have their own actions and do not need you", () => {
  state = demoState();
  w("w_search_claude").tests = { id: "run", at: 1, command: "bun test", by: "agent", state: "passed", totals: { passed: 3, failed: 0, skipped: 0 } };
  const entry = inboxOf(state, {}).finished.find((e) => e.kind === "report")!;
  const html = render(<EntryView entry={entry} whose />);
  expect(html).toContain("Read the changes");
  expect(html).toContain("Got it");
  expect(html).toContain("passed");
  expect(html).not.toContain('data-tone="needs"');
});

test("resolution in the store advances from the previous order, including sign-ins, renewals and hosts", () => {
  state = demoState();
  const before = queue();
  const resolve = (key: string, update: () => void, next: string) => {
    const old = queue();
    const entry = old.find((e) => e.key === key) as Entry;
    update();
    expect(queue().map((e) => e.key)).not.toContain(key);
    expect(nextInQueue(old, queue(), key)?.key).toBe(next);
    expect(render(<EntryView entry={entry} whose settled />)).toContain("This entry is dealt with");
  };
  resolve("w_auth:signIn", () => { w("w_auth").agent.signedOut = false; }, "w_email:failed");
  resolve("login:openai", () => { state.logins.find((l) => l.id === "openai")!.problem = undefined; }, "host:h_build");
  resolve("host:h_build", () => { state.hosts.find((h) => h.id === "h_build")!.state = "online"; }, "i_dark");
  expect(nextInQueue(before, queue(), "w_auth:signIn")?.key).toBe("w_email:failed");
  expect(nextInQueue(before, [], "i_dark")).toBeUndefined();
});
