import { describe, expect, spyOn, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createDemo } from "../../src/demo/index.ts";
import { serve } from "../../src/server/server.ts";
import { browserTest, startBrowser } from "./browser.ts";
import { demoState } from "../../src/demo/state.ts";
import type { AppState } from "../../src/shared/types.ts";
import { type AgentTab, parseRoute, type Reading, type Route } from "../../src/web/route.ts";
import { standIn } from "./fake-store.ts";

const app: AppState = demoState();
let state = app;
let route: Route = { page: "overview" };
let prefs: { beside?: boolean; reading?: Reading } = {};
let width = 1440;
standIn({ useApp: () => state, useRoute: () => route, usePrefs: () => ({ besideWidth: 520, cacheTimer: true, turnTimer: true, ...prefs }), useAtLeast: (px: number) => width >= px, useNarrow: () => width <= 760, since: () => "Working for 5m", progress: () => "" });

const { AgentPage } = await import("../../src/web/agent/page.tsx");
const { readingOf } = await import("../../src/web/agent/conversation.tsx");
const { whenBack } = await import("../../src/web/agent/away.tsx");
const { useAgentMenu } = await import("../../src/web/agent/menu.tsx");

type Shown = { at?: AgentTab | Reading; wide?: number; prefer?: typeof prefs; of?: AppState };
function page(id: string, { at, wide = 1440, prefer = {}, of = app }: Shown = {}): string {
  [state, width, prefs] = [of, wide, prefer];
  route = parseRoute(`#/w/${id}${at ? `/${at}` : ""}`);
  return renderToStaticMarkup(<AgentPage w={state.workspaces.find((w) => w.id === id)!} route={route as Extract<Route, { page: "workspace" }>} />).replace(/<svg.*?<\/svg>/gs, "");
}
/** The labels of the buttons that have words, in order. */
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>([^<]+)/g)].map((m) => m[1]!);
const times = (html: string, what: string) => html.split(what).length - 1;

test("its tabs are always the same ones, in the same place, and each is an address", () => {
  const tabs = (html: string) => [...html.match(/<nav class="tab-row"[^>]*>.*?<\/nav>/s)![0].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const all = ["", "/changes", "/tests", "/preview", "/files", "/shell", "/environment"];
  for (const id of ["w_dark", "w_flaky", "w_email", "w_ota", "w_banner"]) expect(tabs(page(id))).toEqual(all.map((t) => `#/w/${id}${t}`));
  // Only an orchestrator has tasks, and they come second.
  expect(tabs(page("w_lead"))[1]).toBe("#/w/w_lead/tasks");
});

test("while a question is open there is one box, and it is the one for the answer", () => {
  const html = page("w_dark");
  expect(times(html, 'aria-label="Your answer"')).toBe(1);
  expect(html).not.toContain('aria-label="Message the agent"');
  expect(html).toContain(">Say something else</button>");
  // Also with the conversation beside another tab.
  expect(times(page("w_dark", { at: "changes" }), 'aria-label="Your answer"')).toBe(1);
  expect(times(page("w_checkout"), 'aria-label="Message the agent"')).toBe(1);
});

test("a task row shows a signal with its evidence once the threshold is reached", () => {
  const now = Date.UTC(2026, 0, 1);
  const of = demoState({ now });
  const checkout = of.workspaces.find((w) => w.id === "w_checkout")!;
  checkout.vitals = { at: now, got: now, output: now - 290_000 };
  const clock = spyOn(Date, "now").mockReturnValue(now);
  const row = () => page("w_lead", { at: "tasks", of }).split('<li class="task ').find((part) => part.includes("<b>checkout-ui</b>"))!.split("</li>")[0]!;
  try {
    expect(row()).not.toContain("signal");
    clock.mockReturnValue(now + 10_000);
    expect(row()).toContain('data-tip="no output for 5m 00s"');
    expect(row()).toContain(">1 signal</span>");
  } finally {
    clock.mockRestore();
  }
});

test("the agent's evidence is visible on a phone as text", () => {
  const now = Date.UTC(2026, 0, 1);
  const of = demoState({ now });
  const checkout = of.workspaces.find((w) => w.id === "w_checkout")!;
  checkout.vitals!.command!.text = "sleep 590; cat <log>";
  const clock = spyOn(Date, "now").mockReturnValue(now);
  try {
    const html = page("w_checkout", { wide: 390, of });
    expect(html).toContain('aria-label="Task signals"');
    expect(html).toContain("sleep 590; cat &lt;log&gt;</li>");
    expect(page("w_payments", { wide: 390, of })).not.toContain('aria-label="Task signals"');
  } finally {
    clock.mockRestore();
  }
});

test("one that doesn't run has one button for that, in the header, and says why it doesn't", () => {
  const flaky = page("w_flaky");
  expect(buttons(flaky).filter((b) => b === "Start")).toHaveLength(1);
  expect(flaky.indexOf(">Start<")).toBeLessThan(flaky.indexOf("</header>"));
  expect(flaky).toContain("Its files and its branch are safe.");
  const email = page("w_email");
  expect(buttons(email).filter((b) => b === "Try again")).toHaveLength(1);
  for (const text of ["no space left on device", "Create the containers", "Creating mindhead-w_email"]) expect(email).toContain(text);
  expect(page("w_ota")).toContain("build-server can&#x27;t be reached: No route to host");
  expect(buttons(page("w_banner")).filter((b) => b === "Bring back")).toHaveLength(1);
  expect(page("w_ratelimit")).toContain("Send the repository");
});

test("what can't be seen without its workspace says when it can", () => {
  expect(page("w_flaky", { at: "files" })).toContain("Start it to see this.");
  expect(page("w_ota", { at: "files" })).toContain("once its host answers again");
  expect(whenBack({ state: "stopped", archivedAt: 1 })).toContain("Bring it back");
  // The results of the tests are kept.
  expect(page("w_flaky", { at: "tests" })).not.toContain("Start it to see this.");
});

test("the conversation stays beside another tab where there is much room, unless somebody switched it", () => {
  const beside = (o: Shown) => page("w_checkout", { at: "changes", ...o }).includes('aria-label="Resize the conversation"');
  expect([1440, 1439, 1100].map((wide) => beside({ wide }))).toEqual([true, false, false]);
  expect(beside({ wide: 1100, prefer: { beside: true } })).toBe(true);
  expect(beside({ wide: 1099, prefer: { beside: true } })).toBe(false);
  expect(beside({ wide: 1920, prefer: { beside: false } })).toBe(false);
  // The conversation itself has the page alone.
  expect(beside({ at: "conversation" })).toBe(false);
  // The switch is where there is room, on every tab.
  expect(page("w_checkout")).toContain('aria-pressed="true"');
  expect(page("w_checkout", { wide: 1000 })).not.toContain(">Beside<");
});

test("an address says how the conversation is read; without one it is the harness's screen, what was picked, or what suits it", () => {
  const read = (harness: string, o: Partial<Parameters<typeof readingOf>[1]> = {}) => readingOf({ harness }, { onScreen: false, ...o });
  expect(["claude", "codex", "pi", "copilot", "opencode", "gemini", "shell"].map((h) => read(h))).toEqual(["chat", "chat", "chat", "chat", "terminal", "terminal", "terminal"]);
  expect(read("claude", { picked: "timeline" })).toBe("timeline");
  expect(read("claude", { picked: "chat", onScreen: true })).toBe("terminal");
  expect(read("claude", { asked: "chat", onScreen: true })).toBe("chat");
  const chosen = (at?: Reading) => page("w_checkout", { at }).match(/aria-checked="true"[^>]*>([^<]+)/)![1];
  expect([chosen(), chosen("chat"), chosen("terminal"), chosen("timeline")]).toEqual(["Chat", "Chat", "Terminal", "Timeline"]);
  // Nobody writes into a timeline.
  expect(page("w_checkout", { at: "timeline" })).not.toContain('aria-label="Message the agent"');
});

test("its pull request is in the header, whatever comes next for the work", () => {
  expect(page("w_metrics")).toContain("#18</button>");
  expect(page("w_checkout")).not.toMatch(/#\d+<\/button>/);
});

test("what an agent wrote is text", () => {
  const evil = "<img src=x onerror=alert(1)>";
  const of: AppState = { ...app, workspaces: app.workspaces.map((w) => (w.id === "w_email" ? { ...w, prompt: evil, detail: evil, progress: { ...w.progress!, log: evil } } : w)) };
  const html = page("w_email", { of });
  expect(html).not.toContain("<img");
  // Shown, each in its place: the task, why it failed, and the log. The header's tooltip alone wouldn't do.
  const text = "&lt;img src=x onerror=alert(1)&gt;";
  for (const shown of [`<blockquote>${text}</blockquote>`, `<p>${text}</p>`, `<pre>${text}</pre>`]) expect(html).toContain(shown);
});

test("the menu has no views, and what goes out goes out from Changes", () => {
  state = app;
  let labels: string[] = [];
  const Probe = () => { labels = useAgentMenu().items(app.workspaces.find((w) => w.id === "w_metrics")!).flatMap((i) => (i !== "line" && "label" in i ? [i.label] : [])); return null; };
  renderToStaticMarkup(<Probe />);
  expect(labels).toEqual(expect.arrayContaining(["Rename", "Stop", "Archive", "Remove", "Open on GitLab"]));
  for (const no of ["Publish", "Push new commits", "Chat", "Timeline", "Tests", "Changes"]) expect(labels).not.toContain(no);
});

test("the agent page shows a pending question once above the chat", () => {
  const question = app.inbox.find((item) => item.id === "i_dark")!.body;
  const html = page("w_dark", { at: "chat", wide: 390 });
  const aboveChat = html.split('<div class="chat"')[0]!;
  expect(times(aboveChat, question)).toBe(1);
  expect(aboveChat).toContain("<li>Waiting for an answer</li>");
  expect(aboveChat.indexOf(question)).toBeLessThan(aboveChat.indexOf('aria-label="Your answer"'));
});

browserTest("Ctrl+F opens conversation search from the answer, composer, Timeline and page body", async () => {
  const browser = await startBrowser();
  try {
    const server = await serve({ port: 0, demo: createDemo() });
    try {
      const page = await browser.open(`${server.info.url}/#/w/w_dark/chat`);
      const answer = `document.querySelector('[aria-label="Your answer"]')`;
      const composer = `document.querySelector('[aria-label="Message the agent"]')`;
      const search = `document.querySelector('dialog[open] [aria-label="Search conversations"]')`;
      const press = async (key: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
        for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode, modifiers });
      };
      const find = () => press("f", "KeyF", 70, 2);
      const escape = () => press("Escape", "Escape", 27);
      const findAndType = async () => {
        await find();
        await page.until(`${search} && document.activeElement === ${search}`);
        await page.send("Input.insertText", { text: "choice" });
        expect(await page.run(`${search}.value`)).toBe("choice");
        await escape();
        await page.until(`!${search}`);
      };
      await page.until(`${answer} && document.activeElement === ${answer}`);
      await findAndType();
      expect(await page.run(`${answer}.value`)).toBe("");

      await page.run('[...document.querySelectorAll(".say button")].find(el => el.textContent === "Say something else").click()');
      await page.until(`${composer} && document.activeElement === ${composer}`);
      await page.send("Input.insertText", { text: "a draft" });
      await findAndType();
      expect(await page.run(`${composer}.value`)).toBe("a draft");

      await page.run('location.hash = "#/w/w_dark/timeline"');
      await page.until('!!document.querySelector(".timeline")');
      await page.run(`${answer}.focus()`);
      await findAndType();
      expect(await page.run(`${answer}.value`)).toBe("");

      await page.run("document.activeElement.blur()");
      expect(await page.run("document.activeElement === document.body")).toBe(true);
      await findAndType();

      const files = '[...document.querySelectorAll(".timeline button")].find(el => el.textContent === "Files touched")';
      await page.until(`!!${files}`);
      await page.run(`${files}.click()`);
      await page.until(`!!document.querySelector('dialog[open][aria-label="Files touched"]')`);
      await find();
      expect(await page.run("document.querySelectorAll('dialog[open]').length")).toBe(1);

      await escape();
      await page.run('location.hash = "#/w/w_dark/terminal"');
      await page.until('!!document.querySelector(".xterm")');
      await find();
      expect(await page.run(`!!${search}`)).toBe(false);
      await page.close();
    } finally {
      server.stop();
    }
  } finally {
    browser.stop();
  }
}, 30_000);

describe("what is lined up for one that doesn't run", () => {
  const queue = (html: string) => html.slice(html.indexOf('class="queue"'));

  test("is on its page, with the reason, and can be changed but not sent", () => {
    for (const [id, text, why] of [["w_flaky", "Run it a hundred times before you call it fixed.", "Waits until the agent is started."], ["w_banner", "Take the banner down again on 2 January.", "Waits until it is brought back."]] as const) {
      const html = queue(page(id));
      expect(html).toContain(text);
      expect(html).toContain(why);
      for (const label of ["Move up", "Move down", "Remove"]) expect(html).toContain(`aria-label="${label}"`);
      expect(html).not.toContain("Send now");
      // As `mindhead queue add` does, the box lines up what is written.
      expect(html).toContain('aria-label="Message the agent"');
      expect(buttons(html)).toContain("Queue");
    }
    expect(buttons(queue(page("w_flaky")))).toContain("Pause");
    // Archiving paused it, so there is nothing to resume, unless the person had paused it too.
    expect(buttons(queue(page("w_banner")))).toContain("Pause");
    const theirs: AppState = { ...app, queued: { w_banner: { ...app.queued.w_banner!, pausedBy: undefined } } };
    expect(queue(page("w_banner", { of: theirs }))).toContain("Waits until it is brought back and you resume the queue.");
    expect(buttons(queue(page("w_banner", { of: theirs })))).toContain("Resume");
  });

  test("is shown for one that couldn't be started, which has no box", () => {
    const of: AppState = { ...app, queued: { ...app.queued, w_email: { ready: false, items: [{ id: "q", workspaceId: "w_email", pos: 0, at: 1, text: "And in German." }] } } };
    expect(queue(page("w_email", { of }))).toContain("And in German.");
    expect(page("w_email", { of })).toContain("Waits until the agent is started.");
    expect(page("w_email", { of })).not.toContain('aria-label="Message the agent"');
    expect(page("w_email")).not.toContain('class="queue"');
  });

  test("Start says how many messages go to it", () => {
    const start = (html: string) => html.match(/<button[^>]*>Start</)![0];
    expect(start(page("w_flaky"))).toContain('data-tip="2 queued messages will go to the agent once it runs"');
    const paused: AppState = { ...app, queued: { w_flaky: { ...app.queued.w_flaky!, paused: true } } };
    expect(start(page("w_flaky", { of: paused }))).toContain("Its queue is paused, so 2 messages will wait until you resume it");
    expect(start(page("w_flaky", { of: { ...app, queued: {} } }))).not.toContain("data-tip");
  });
});

browserTest("a long question can be read in full on a phone", async () => {
  const browser = await startBrowser();
  try {
    const demo = createDemo();
    demo.app.state().inbox.find(i => i.id === "i_dark")!.body = "Should we keep this option? ".repeat(40);
    const server = await serve({ port: 0, demo });
    try {
      const page = await browser.open(`${server.info.url}/#/w/w_dark/chat`);
      await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      const question = 'document.querySelector(".answer-question")';
      const toggle = 'document.querySelector(".answer-question-toggle")';
      await page.until(`${question} && ${question}.scrollHeight > ${question}.clientHeight`);
      await page.until(`${toggle}?.textContent === "Show all"`);
      await page.run(`${toggle}.click()`);
      await page.until(`${question}.scrollHeight <= ${question}.clientHeight`);
      expect(await page.run(`${toggle}.textContent`)).toBe("Show less");
      await page.close();
    } finally { server.stop(); }
  } finally { browser.stop(); }
}, 30_000);

browserTest("Ctrl+F opens conversation search from the tabs, the header and the navigation, where the keyboard is when the page opens", async () => {
  const browser = await startBrowser();
  try {
    const server = await serve({ port: 0, demo: createDemo() });
    try {
      const search = `document.querySelector('dialog[open] [aria-label="Search conversations"]')`;
      // An agent at work that asks nothing: Timeline has no box to type in, so the keyboard starts on the tabs.
      const page = await browser.open(`${server.info.url}/#/w/w_metrics/timeline`);
      await page.until('!!document.querySelector(".timeline") && !!document.activeElement?.closest(".agent-tabs")');
      const find = async () => {
        for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "f", code: "KeyF", windowsVirtualKeyCode: 70, modifiers: 2 });
        await page.until(`${search} && document.activeElement === ${search}`);
        for (const type of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await page.until(`!${search}`);
      };
      await find();
      for (const from of ['main header button', 'button.nav-find', '.agent-tabs [aria-current]']) {
        await page.run(`document.querySelector('${from}').focus()`);
        expect(await page.run(`document.activeElement === document.querySelector('${from}')`)).toBe(true);
        await find();
      }
      await page.run('location.hash = "#/w/w_metrics/chat"');
      await page.until('!!document.querySelector(".chat")');
      await page.run(`document.querySelector('.agent-tabs [aria-current]').focus()`);
      await find();
      await page.close();
    } finally { server.stop(); }
  } finally { browser.stop(); }
}, 30_000);

browserTest("Ctrl+F belongs to the visible chat, including read-only chats, and leaves adjacent tabs alone", async () => {
  const browser = await startBrowser();
  try {
    const server = await serve({ port: 0, demo: createDemo() });
    try {
      const page = await browser.open(`${server.info.url}/#/w/w_checkout/tests`);
      await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 800, deviceScaleFactor: 1, mobile: false });
      const find = async (selector: string) => {
        const target = `document.querySelector('${selector}')`;
        await page.until(`!!${target} && !!document.querySelector(".chat")`);
        return page.run(`(() => {
          const field = ${target};
          field.tabIndex = 0;
          field.focus();
          return !field.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyF", ctrlKey: true, bubbles: true, cancelable: true }));
        })()`);
      };
      const taken = [await find('[aria-label="Filter tests"]')];
      for (const id of ["w_flaky", "w_banner"]) {
        await page.run(`location.hash = "#/w/${id}/chat"`);
        taken.push(await find(`.chat[data-workspace="${id}"]`));
        if (taken.at(-1)) {
          await page.until('!!document.querySelector(\'dialog[open] [aria-label="Search conversations"]\')');
          await page.key("Escape");
        }
      }
      expect(taken).toEqual([false, true, true]);
      await page.close();
    } finally { server.stop(); }
  } finally { browser.stop(); }
}, 30_000);

test("one that waits on its own screen is read there, and one whose turn failed as it usually is", () => {
  const read = (failed?: boolean) => {
    const of: AppState = { ...app, workspaces: app.workspaces.map((w) => (w.id === "w_checkout" ? { ...w, agent: { state: "waiting", since: 1, failed } } : w)) };
    return page("w_checkout", { of }).match(/aria-checked="true"[^>]*>([^<]+)/)![1];
  };
  expect([read(), read(true)]).toEqual(["Terminal", "Chat"]);
});
