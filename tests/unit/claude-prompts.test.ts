/** What Claude Code asks on its screen, from its hooks and from what it shows. The payloads and screens are those of 2.1.358, cut down. */

import { describe, expect, test } from "bun:test";
import { CLAUDE_SETTINGS } from "../../src/core/harnesses.ts";
import { agentStatus } from "../../src/core/untrusted.ts";
import { AgentStatus, claudeScreen } from "../../src/guest/status.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { atWork } from "../../src/shared/expect.ts";
import { atPrompt } from "../../src/shared/prompt.ts";
import type { Workspace } from "../../src/shared/types.ts";
import { needsOf, needText } from "../../src/web/attention.ts";
import { workspaceStatus } from "../../src/web/status.ts";

const RULE = "─".repeat(60);
const box = (text = "", footer = "  ⏸ manual mode on · esc to interrupt") => `❯ do the thing\n● Running it\n${RULE}\n❯ ${text}\n${RULE}\n${footer}`;
const ASK = `${RULE}\n Bash command\n Run it\n╌╌╌╌╌╌╌╌╌╌╌╌\n touch made.txt\n╌╌╌╌╌╌╌╌╌╌╌╌\n Do you want to proceed?\n ❯ 1. Yes\n   2. No\n`;
const PROMPT = `❯ do the thing\n● Running it\n${ASK} tab to amend · esc to cancel`;
/** Somebody has a text in the box that isn't sent. */
const DRAFT = `● Running it\n${ASK}  Send or clear your message to answer · ctrl+s to stash\n${RULE}\n❯ please wait\n${RULE}\n  ⏸ manual mode on`;
const TRUST = `${RULE}\n Trust this folder?\n │ /workspace\n Files here can run code without asking.\n ❯ No, exit\n   Yes, I trust this folder\n enter to confirm · esc to cancel`;
const MCP = `${RULE}\n  New MCP server found in this project: x\n    Use this MCP server\n  ❯ Continue without using this MCP server\n  enter to confirm · esc to reject`;
const QUESTION = `${RULE}\n  Ask · Pick\n  Which one?\n  ❯ 1. A\n    2. B\n  ↑/↓ to navigate · enter to select · esc to cancel`;
const HISTORY = `● Bash(touch made.txt)\n${RULE}\n  dialog waiting · Showing detailed transcript · ctrl+o to toggle · ? for shortcuts`;

const TOUCH = { tool_name: "Bash", tool_input: { command: "touch made.txt", description: "Run it" } };
const EDIT = { tool_name: "Edit", tool_input: { file_path: "/workspace/file.txt", old_string: "one", new_string: "two", replace_all: false } };
const PICK = { tool_name: "AskUserQuestion", tool_input: { questions: [{ question: "Which one?" }] } };

function claude() {
  const s = new AgentStatus(() => {}, "claude");
  s.launched("claude");
  const hook = (hook_event_name: string, data: object = {}) => { s.hook("claude", { hook_event_name, ...data }); return s.state; };
  /** Looks as often as it takes to believe it. */
  const looks = (screen: string, n = 5) => { for (let i = 0; i < n; i++) s.screen(screen); return s.state; };
  return { s, hook, looks };
}
/** One that is at work on what it was told. */
function working() {
  const c = claude();
  expect(c.hook("UserPromptSubmit")).toBe("working");
  return c;
}

test("Claude Code calls in for a prompt as it shows, for every tool that is done, and for nothing an older one stops at", () => {
  const matchers = Object.fromEntries(Object.entries(CLAUDE_SETTINGS.hooks).map(([event, [h]]) => [event, (h as { matcher?: string }).matcher]));
  expect(matchers).toEqual({ UserPromptSubmit: undefined, PreToolUse: "AskUserQuestion|ExitPlanMode", PermissionRequest: undefined, PostToolUse: undefined, PostToolUseFailure: undefined, Notification: undefined, Stop: undefined, StopFailure: undefined, SessionEnd: undefined });
});

test("a box to write in is told from what takes its place", () => {
  for (const screen of [box(), box("half a sen"), box("one\n  two"), box("", "  ? for shortcuts"), `${box("/mo")}\n  /model   Pick a model`]) expect(claudeScreen(screen)).toEqual({ box: true });
  expect(claudeScreen(PROMPT)).toEqual({ box: false, dialog: "Bash command" });
  expect(claudeScreen(TRUST)).toEqual({ box: false, dialog: "Trust this folder?" });
  expect(claudeScreen(MCP)).toEqual({ box: false, dialog: "New MCP server found in this project: x" });
  expect(claudeScreen(QUESTION).box).toBe(false);
  for (const screen of [DRAFT, HISTORY, "", "Fetching Claude Code", RULE]) expect(claudeScreen(screen)).toEqual({ box: false });
});

describe("a permission prompt", () => {
  test("is waiting as soon as it is asked, with what it is about, and its late notification changes nothing", () => {
    for (const [tool, says] of [[TOUCH, "Wants to run: touch made.txt"], [EDIT, "Wants to use Edit: /workspace/file.txt"], [{ tool_name: "mcp__x__y", tool_input: {} }, "Wants to use mcp__x__y"], [{}, "Claude needs your permission"]] as const) {
      const { s, hook } = working();
      hook("PermissionRequest", tool);
      hook("Notification", { notification_type: "permission_prompt", message: "Claude needs your permission" });
      expect(s).toMatchObject({ state: "waiting", message: says, failed: false });
      expect(atPrompt(s)).toBe(true);
    }
  });

  test("is over when its tool is done, whether that went well or not", () => {
    for (const tool of [TOUCH, EDIT]) for (const done of ["PostToolUse", "PostToolUseFailure"]) {
      const { hook } = working();
      hook("PermissionRequest", tool);
      expect(hook(done, tool)).toBe("working");
    }
  });

  test("isn't over because another tool is done, or because a text was pasted at it", () => {
    const { hook } = working();
    hook("PermissionRequest", TOUCH);
    expect(hook("PostToolUse", EDIT)).toBe("waiting");
    expect(hook("PostToolUse", { ...TOUCH, agent_id: "a1" })).toBe("waiting");
    expect(hook("UserPromptSubmit", { prompt: "please wait" })).toBe("waiting");
    hook("PermissionRequest", { ...EDIT, agent_id: "a1" });
    expect(hook("PostToolUse", TOUCH)).toBe("waiting");
    expect(hook("PostToolUse", { ...EDIT, agent_id: "a1" })).toBe("working");
  });

  test("that is allowed is over while the command still runs, and one that is turned down as well: its box is back", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    expect(looks(PROMPT)).toBe("waiting");
    expect(looks(box(), 4)).toBe("waiting");
    expect(looks(box(), 1)).toBe("working");
    // Nothing more comes after a "no", and it goes quiet.
    (s as any).lastBusy = Date.now() - 60_000;
    (s as any).idleCheck();
    expect(s.state).toBe("idle");
    // A menu that somebody opens then is their own.
    expect(looks(PROMPT)).toBe("idle");
  });

  test("isn't over when the box only shows for a moment, next to it, or before it is drawn", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    // The hook was faster than the screen.
    expect(looks(box(), 20)).toBe("waiting");
    looks(PROMPT, 1);
    for (let i = 0; i < 3; i++) { looks(box("please wait"), 4); expect(looks(PROMPT, 1)).toBe("waiting"); }
    expect(looks(DRAFT, 20)).toBe("waiting");
    expect(looks(HISTORY, 20)).toBe("waiting");
    // And if it was taken for over, it counts again once it shows again.
    expect(looks(box())).toBe("working");
    expect(looks(PROMPT, 1)).toBe("waiting");
    expect(s.message).toBe("Wants to run: touch made.txt");
    expect(hook("PostToolUse", TOUCH)).toBe("working");
  });

  test("that never shows doesn't hold for ever", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    (s as any).askedAt -= 3000;
    expect(looks(box())).toBe("working");
  });

  test("that only a notification tells of is over by the screen", () => {
    const { hook, looks } = working();
    expect(hook("Notification", { notification_type: "permission_prompt", message: "Network access" })).toBe("waiting");
    looks(PROMPT);
    expect(looks(box())).toBe("working");
  });

  test("of a helper in the background outlasts the turn, and what helpers do else doesn't begin one", () => {
    const { s, hook } = working();
    hook("PermissionRequest", { ...TOUCH, agent_id: "a1" });
    for (const over of ["Stop", "StopFailure"]) expect([hook(over), s.failed]).toEqual(["waiting", false]);
    expect(hook("PostToolUse", { ...TOUCH, agent_id: "a1" })).toBe("working");
    expect(hook("Stop")).toBe("idle");
    expect(hook("PostToolUse", { ...EDIT, agent_id: "a1" })).toBe("idle");
    expect(hook("PermissionRequest", { ...EDIT, agent_id: "a1" })).toBe("waiting");
  });

  test("of the main conversation ends with its turn", () => {
    const { hook } = working();
    hook("PermissionRequest", TOUCH);
    expect(hook("Stop", { last_assistant_message: "Done" })).toBe("idle");
    expect(hook("UserPromptSubmit")).toBe("working");
  });
});

test("a question keeps its words when its permission is asked as well, and is over with its answer", () => {
  const { s, hook } = working();
  hook("PreToolUse", PICK);
  hook("PermissionRequest", PICK);
  expect(s).toMatchObject({ state: "waiting", message: "Which one?" });
  expect(hook("PostToolUse", { ...PICK, tool_input: { ...PICK.tool_input, answers: { "Which one?": "A" } } })).toBe("working");
});

test("a failed turn needs somebody, but there is no prompt that a text could answer", () => {
  const { s, hook, looks } = working();
  hook("StopFailure", { error: "rate_limit", last_assistant_message: "API Error: 429" });
  expect(s).toMatchObject({ state: "waiting", failed: true, message: "It hit a rate limit" });
  expect(looks(box(), 20)).toBe("waiting");
  const agent = agentStatus({ state: s.state, message: s.message, since: s.since, failed: s.failed });
  expect(atPrompt(agent)).toBe(false);
  expect(agentStatus({ state: "idle", failed: true }).failed).toBeUndefined();
  expect(atWork(agent)).toStartWith("Its last turn failed");
  // As before: it is in the Inbox, and needs you.
  const w = { id: "w", projectId: "p", state: "running", terminals: [], agent } as unknown as Workspace;
  const app = { inbox: [], projects: [], tasks: [], workspaces: [w] } as unknown as Parameters<typeof needsOf>[0];
  expect(needsOf(app, w).map((n) => [n.kind, needText(n, w)])).toEqual([["terminal", "It hit a rate limit"]]);
  expect(workspaceStatus(w, 0)).toBe("waiting");
  hook("UserPromptSubmit");
  expect(s).toMatchObject({ state: "working", failed: false });
  hook("StopFailure", { error: "unknown", last_assistant_message: "API Error: 400 no" });
  expect(s.message).toBe("API Error: 400 no");
  // A prompt after it is one.
  hook("PermissionRequest", TOUCH);
  expect(atPrompt(s)).toBe(true);
});

describe("before the conversation", () => {
  test("a dialog is waiting until the box is there or it goes to work", () => {
    const { s, hook, looks } = claude();
    expect(looks("Fetching Claude Code")).toBe("starting");
    looks(TRUST, 1);
    expect(s).toMatchObject({ state: "waiting", message: "Trust this folder?" });
    expect(looks("", 9)).toBe("waiting");
    looks(MCP, 1);
    expect(s.message).toBe("New MCP server found in this project: x");
    expect(looks(box(), 1)).toBe("starting");
    // From here on, what somebody opens is their own.
    expect(looks(TRUST)).toBe("starting");
    const other = claude();
    other.looks(TRUST, 1);
    expect(other.hook("UserPromptSubmit")).toBe("working");
    expect(hook("UserPromptSubmit")).toBe("working");
  });

  test("another harness's screen is not looked at", () => {
    const s = new AgentStatus(() => {});
    s.launched("generic");
    s.screen(TRUST);
    expect(s.state).toBe("starting");
  });

  test("the supervisor looks by itself, and types nothing there", async () => {
    const s = new Supervisor({ id: "w1", name: "api", seed: {} }) as any;
    s.checkpoint = async () => {};
    const call = (method: string, p: object): Promise<any> => s.request({} as never, method, p);
    const until = async (state: string) => { for (const end = Date.now() + 4000; s.status.state !== state; await Bun.sleep(20)) if (Date.now() > end) throw new Error(`never ${state}`); };
    const script = 'stty raw -echo; printf "%s" "$1" | sed "s/$/\\r/"; head -c 1 >/dev/null; printf "\\033[2J\\033[H%s" "$2" | sed "s/$/\\r/"; cat';
    await call("term.open", { id: "agent-1", kind: "agent", title: "x", cwd: "/", argv: ["bash", "-c", script, "claude", TRUST, box()], status: "claude" });
    try {
      await until("waiting");
      expect(await call("term.type", { id: "agent-1", text: "hi", notAtPrompt: true })).toEqual({ atPrompt: { line: "Trust this folder?" } });
      expect(await call("agent.tell", { text: "hi" })).toEqual({ taken: false });
      s.terminals.get("agent-1").write("\r");
      await until("starting");
    } finally { await call("term.close", { id: "agent-1" }); }
  });
});
