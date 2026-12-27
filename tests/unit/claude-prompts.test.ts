/** What Claude Code asks on its screen, from its hooks and from what it shows. The payloads and screens are those of 2.1.358, cut down: the installed one was run against a scripted model for them. */

import { describe, expect, test } from "bun:test";
import { CLAUDE_SETTINGS } from "../../src/core/harnesses.ts";
import { agentStatus } from "../../src/core/untrusted.ts";
import { AgentStatus, claudeScreen } from "../../src/guest/status.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";
import { Terminal } from "../../src/guest/terminals.ts";
import { atWork } from "../../src/shared/expect.ts";
import { atPrompt, promptLine } from "../../src/shared/prompt.ts";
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
/** The same on a terminal with no room. 2.1.358 cuts the line short there; one that wraps it is told as well. */
const draft = (...warning: string[]) => `● Running it\n${ASK}${warning.map((w) => `  ${w}\n`).join("")}${RULE}\n❯ please wait\n${RULE}\n  ⏸ manual mode on`;
const CUT = [draft("Send or clear your message to answer · ct…"), draft("Send or clear your message …"), draft("Send or clear you…")];
const WRAPPED = [draft("Send or clear your message to answer ·", "ctrl+s to stash"), draft("Send or clear your", "message to answer · ctrl+s to stash")];
/** Twenty columns: the line with the keys takes two rows. */
const NARROW = `${RULE}\n Bash command\n Run it\n Do you want to\n proceed?\n ❯ 1. Yes\n   2. No\n tab to amend · esc\n to cancel`;
const AUTO = `${RULE}\n  Make auto mode your default permission mode?\n  ❯ Yes, set auto mode as my default permission mode\n    No, keep manual mode\n  enter to confirm · esc to decline`;
/** A draft of several lines, as 2.1.358 draws it: only its first line has the mark, so a line across in it looks like the box's own. */
const LINES = "❯ typed\n  ──────────────────────────────\n  > quote\n  ❯ 1. Yes\n  ──────────────────────────────\n  last";
const drafted = (warning: string, lines = LINES, top = RULE) => `● Running it\n  ⎿  $ touch made.txt\n${ASK}  ${warning}\n                  ◐ medium · /effort\n${top}\n${lines}\n${RULE}\n  ⏸ manual mode on`;
/** One that has more lines than the box shows: the line above it says so. */
const MORE = "─── ↑ 31 more ───────────────────────────────────────────────";
const LONG = "  ──────────────────────────────\n  > quote 32\n  line 33\n  ──────────────────────────────\n  > quote 39\n  line 40\n  last";
const HISTORY = `● Bash(touch made.txt)\n${RULE}\n  dialog waiting · Showing detailed transcript · ctrl+o to toggle · ? for shortcuts`;

const TOUCH = { tool_name: "Bash", tool_input: { command: "touch made.txt", description: "Run it" } };
const EDIT = { tool_name: "Edit", tool_input: { file_path: "/workspace/file.txt", old_string: "one", new_string: "two", replace_all: false } };
const NETWORK = { notification_type: "permission_prompt", message: "Claude needs your permission to use the network" };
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

/** What it was asked, as long ago as a prompt takes to show. */
const aged = (s: AgentStatus) => { for (const a of (s as any).asked) a.at -= 3000; };
/** No time passes in here: what only the clock ends is made old. */
const quiet = (s: AgentStatus) => { (s as any).lastBusy = Date.now() - 60_000; (s as any).idleCheck(); return s.state; };

test("a box to write in is told from what takes its place", () => {
  for (const screen of [box(), box("half a sen"), box("one\n  two"), box("", "  ? for shortcuts"), `${box("/mo")}\n  /model   Pick a model`]) expect(claudeScreen(screen)).toEqual({ box: true, asks: false });
  expect(claudeScreen(PROMPT)).toEqual({ box: false, asks: true, dialog: "Bash command" });
  expect(claudeScreen(TRUST)).toEqual({ box: false, asks: true, dialog: "Trust this folder?" });
  expect(claudeScreen(MCP)).toEqual({ box: false, asks: true, dialog: "New MCP server found in this project: x" });
  expect(claudeScreen(AUTO)).toEqual({ box: false, asks: true, dialog: "Make auto mode your default permission mode?" });
  expect(claudeScreen(QUESTION)).toMatchObject({ box: false, asks: true });
  // A menu that somebody opened themselves, below what was said.
  expect(claudeScreen(`❯ do the thing\n● Done\n${"▔".repeat(60)}\n  Select model\n  ❯ 1. Default\n    2. Opus\n  ↑/↓ to navigate · enter to save · esc to cancel`)).toEqual({ box: false, asks: true, dialog: "Select model" });
  expect(claudeScreen(DRAFT)).toEqual({ box: false, asks: true, dialog: "Bash command" });
  // Somebody looks at what was said, and the dialog is behind that.
  expect(claudeScreen(HISTORY)).toEqual({ box: false, asks: true });
  for (const screen of ["", "Fetching Claude Code", RULE]) expect(claudeScreen(screen)).toEqual({ box: false, asks: false });
});

test("a prompt above a text that isn't sent is one also where its warning is cut short or takes two rows", () => {
  for (const screen of [...CUT, ...WRAPPED]) expect(claudeScreen(screen)).toEqual({ box: false, asks: true, dialog: "Bash command" });
  // What the agent said last can begin like it. That is no warning.
  expect(claudeScreen(`● Send or\n${RULE}\n❯ \n${RULE}\n  ? for shortcuts`)).toEqual({ box: true, asks: false });
});

test("a prompt above a draft with lines across in it is one, and so is one above a draft that is longer than its box", () => {
  // What the second review made up: the draft goes on below the box.
  expect(claudeScreen(`${ASK} Send or clear your message to answer\n${RULE}\n❯ pasted\n${RULE}\n  > quote\n${RULE}`)).toEqual({ box: false, asks: true, dialog: "Bash command" });
  // What 2.1.358 shows, at 100, 30 and 20 columns.
  for (const warning of ["Send or clear your message to answer · ctrl+s to stash", "Send or clear your message …", "Send or clear you…"]) expect(claudeScreen(drafted(warning))).toEqual({ box: false, asks: true, dialog: "Bash command" });
  expect(claudeScreen(drafted("Send or clear your message to answer · ctrl+s to stash", LONG, MORE))).toEqual({ box: false, asks: true, dialog: "Bash command" });
  // The same drafts with no prompt above them are the box.
  for (const [lines, top] of [[LINES, RULE], [LONG, MORE]] as const) expect(claudeScreen(`● Running it\n✻ Channeling…\n${top}\n${lines}\n${RULE}\n  ⏸ manual mode on`)).toEqual({ box: true, asks: false });
});

test("a box below the last line of a dialog is not taken for a box", () => {
  expect(claudeScreen(`${ASK} tab to amend · esc to cancel\n${RULE}\n❯ please wait\n${RULE}\n  ⏸ manual mode on`)).toEqual({ box: false, asks: false });
  // What was said further up doesn't count.
  expect(claudeScreen(`● Press esc to cancel it\n● Done\n✻ Brewed for 6s\n${RULE}\n❯ \n${RULE}\n  ? for shortcuts`)).toEqual({ box: true, asks: false });
});

test("a warning that shows above a box is a prompt, however its rows fall and whatever stands between it and the box", () => {
  const EFFORT = "                  ◐ medium · /effort";
  const BELOW = `${RULE}\n❯ please wait\n${RULE}\n  ⏸ manual mode on`;
  const tails = [
    // Whole in its first row, the rest on the next, and the line that says how hard it thinks.
    ["Send or clear your message to answer ·", "ctrl+s to stash", EFFORT],
    ["Send or clear your message to answer", "· ctrl+s to stash", EFFORT],
    ["Send or clear your", "message to answer · ctrl+s to stash", EFFORT],
    ["Send or clear your", "message to answer", "· ctrl+s to stash", EFFORT],
    ["Send or clear your message …", EFFORT],
  ];
  for (const tail of tails) for (const indent of ["", "  "]) expect([tail, claudeScreen(`● Running it\n${ASK}${tail.map((l) => `${indent}${l}\n`).join("")}${BELOW}`)]).toEqual([tail, { box: false, asks: true, dialog: "Bash command" }]);
  // Five looks at it end no prompt that is known.
  const { hook, looks } = working();
  hook("PermissionRequest", TOUCH);
  looks(PROMPT, 1);
  expect(looks(`${ASK}Send or clear your message to answer ·\nctrl+s to stash\n◐ medium · /effort\n${BELOW}`, 20)).toBe("waiting");
  // A dialog whose top is off the screen has no line across above it.
  expect(claudeScreen(`   2. No\n  Send or clear your message to answer ·\n  ctrl+s to stash\n${EFFORT}\n${BELOW}`)).toEqual({ box: false, asks: true });
});

test("a warning that the terminal broke anywhere over two rows is one, whole or cut short", async () => {
  const BELOW = `${RULE}\n❯ please wait\n${RULE}\n  ⏸ manual mode on`;
  for (const warning of ["Send or clear your message to answer", "Send or clear your message …", "Send or clear you…"]) for (let at = 1; at < warning.length; at++) {
    const rows = [warning.slice(0, at), warning.slice(at)];
    expect([rows, claudeScreen(`● Running it\n${ASK}  ${rows.join("\n")}\n${BELOW}`)]).toEqual([rows, { box: false, asks: true, dialog: "Bash command" }]);
  }
  // The line with the keys is broken in the same way.
  expect(claudeScreen(`${RULE}\n Bash command\n tab to amend · esc to can\ncel`)).toEqual({ box: false, asks: true, dialog: "Bash command" });
  // As a real terminal of 22 columns does it. Looks at that end no prompt.
  const rule = "─".repeat(22);
  const t = new Terminal(1, { id: "agent-1", kind: "agent", title: "x", cwd: "/", cols: 22, argv: ["bash", "-c", 'printf "%s" "$1"; sleep 15', "x", `${rule}\n Bash command\n  Send or clear your message to answer\n${rule}\n❯ draft\n${rule}\n  footer`] }, { activity() {}, exit() {}, attention() {} });
  try {
    let shown = "";
    for (const end = Date.now() + 4000; !shown.includes("footer"); await Bun.sleep(5)) { if (Date.now() > end) throw new Error("it never showed"); shown = await t.visible(); }
    expect(shown).toContain("  Send or clear your m\nessage to answer\n");
    const { hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    looks(PROMPT, 1);
    expect(looks(shown, 20)).toBe("waiting");
  } finally { t.close(); await t.gone; }
});

test("a text in the box that has the warning's words and a line across in it is a text", () => {
  const quoted = (...lines: string[]) => `● Done\n${RULE}\n❯ quote\n${lines.map((l) => `  ${l}\n`).join("")}${RULE}\n  ⏸ manual mode on`;
  const INNER = "─".repeat(40);
  for (const screen of [
    quoted("Send or clear your message to answer", INNER, "> quote"),
    quoted("Send or clear your message to answer · ctrl+s to stash", INNER, "❯ 1. Yes"),
    quoted("Send or clear your", "message to answer", INNER, "> quote"),
    quoted("Send or clear you…", INNER),
    quoted("tab to amend · esc to cancel", INNER, "> quote"),
    // As its last line, right above the box's own.
    quoted("Send or clear your message to answer"),
    quoted(INNER, "> quote", "Send or clear your message to answer"),
    `● Done\n${MORE}\n  line 32\n  Send or clear your message to answer\n  ${INNER}\n  > quote\n${RULE}\n  ⏸ manual mode on`,
  ]) expect([screen, claudeScreen(screen)]).toEqual([screen, { box: true, asks: false }]);
  // And the state doesn't hang on it: a prompt that was answered is over.
  const { hook, looks } = working();
  hook("PermissionRequest", TOUCH);
  looks(PROMPT, 1);
  expect(looks(quoted("Send or clear your message to answer", INNER, "> quote"))).toBe("working");
  // With a prompt above it, it is one all the same.
  expect(claudeScreen(`${ASK}  Send or clear your message to answer · ctrl+s to stash\n${RULE}\n❯ quote\n  Send or clear your message to answer\n  ${INNER}\n  > quote\n${RULE}\n  ⏸ manual mode on`)).toEqual({ box: false, asks: true, dialog: "Bash command" });
  // Where nothing tells the two apart, it is a prompt: what begins at the left edge is no line of a text.
  expect(claudeScreen(`${RULE}\n❯ 1. Yes\n2. No\nSend or clear your message to answer\n${RULE}\n❯ quote\n${RULE}`)).toMatchObject({ box: false, asks: true });
});

test("a dialog is one also where the line with its keys takes two rows", () => {
  expect(claudeScreen(NARROW)).toEqual({ box: false, asks: true, dialog: "Bash command" });
});

test("a numbered text in the box is a text: a list to choose from is known by the line with its keys", () => {
  for (const screen of [box("1. todo"), box("1. todo\n  2. more"), box("2. Yes")]) expect(claudeScreen(screen)).toEqual({ box: true, asks: false });
  expect(claudeScreen(`${RULE}\n❯ 1. Yes\n  2. No\n${RULE}\n enter to confirm · esc to cancel`)).toMatchObject({ box: false, asks: true });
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
      expect(hook(done, { ...tool, tool_use_id: "toolu_1" })).toBe("working");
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

  test("asked twice for the same command is two prompts: the first one's end leaves the second", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    hook("PermissionRequest", TOUCH);
    expect(hook("PostToolUse", { ...TOUCH, tool_use_id: "toolu_1" })).toBe("waiting");
    expect(atPrompt(s)).toBe(true);
    expect(looks(PROMPT)).toBe("waiting");
    expect(hook("PostToolUse", { ...TOUCH, tool_use_id: "toolu_2" })).toBe("waiting");
    expect(looks(box())).toBe("working");
    // Which of the two a tool that is done belongs to isn't known, so neither end ends one: the box does.
    const blind = working();
    for (const event of ["PermissionRequest", "PermissionRequest", "PostToolUse", "PostToolUse"]) expect(blind.hook(event, TOUCH)).toBe("waiting");
    blind.looks(PROMPT, 1);
    expect(blind.looks(box())).toBe("working");
  });

  test("isn't over because a call like it is done that asked nothing, where the ids tell them apart", () => {
    const { s, hook } = working();
    const call = (event: string, tool_use_id?: string) => hook(event, { ...TOUCH, tool_use_id });
    call("PreToolUse", "old");
    call("PreToolUse", "new");
    call("PermissionRequest", "new");
    expect(call("PostToolUse", "old")).toBe("waiting");
    expect(atPrompt(s)).toBe(true);
    expect(call("PostToolUse", "new")).toBe("working");
  });

  test("asked twice isn't over because one was turned down and a third call like them is done", () => {
    const { s, hook, looks } = working();
    const call = (event: string, tool_use_id?: string) => hook(event, { ...TOUCH, tool_use_id });
    for (const event of ["PermissionRequest", "PermissionRequest"]) call(event);
    call("PostToolUseFailure", "denied");
    expect(call("PostToolUse", "allowed")).toBe("waiting");
    expect(atPrompt(s)).toBe(true);
    // A screen that isn't known ends nothing either.
    looks(PROMPT, 1);
    expect(looks("unknown", 8)).toBe("waiting");
    expect(looks(box())).toBe("working");
  });

  test("holds while another one is only told by a notification, until the box is back", () => {
    for (const other of [NETWORK, { notification_type: "permission_prompt", message: "Claude needs your permission to use Bash" }]) {
      const { s, hook, looks } = working();
      hook("PermissionRequest", TOUCH);
      looks(PROMPT, 1);
      hook("Notification", other);
      expect(s.message).toBe("Wants to run: touch made.txt");
      expect(hook("PostToolUse", TOUCH)).toBe("waiting");
      expect(atPrompt(s)).toBe(true);
      expect(s.message).toBe(other.message);
      expect(hook("Stop")).toBe("waiting");
      looks(PROMPT, 1);
      expect(looks(box(), 4)).toBe("waiting");
      expect(looks(box(), 1)).toBe("idle");
    }
    // With no dialog on the screen yet, too.
    const { s, hook } = working();
    hook("PermissionRequest", TOUCH);
    hook("Notification", NETWORK);
    expect(hook("PostToolUse", TOUCH)).toBe("waiting");
    expect(atPrompt(s)).toBe(true);
  });

  test("that a notification tells of while an older one is known has its own looks and its own time to show", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    looks(PROMPT, 1);
    hook("Stop");
    // The older one's box is nearly back for long enough.
    expect(looks(box(), 4)).toBe("waiting");
    hook("Notification", NETWORK);
    expect(looks(box(), 1)).toBe("waiting");
    // The older one is over by then, the new one hasn't shown yet.
    expect(looks(box(), 20)).toBe("waiting");
    expect(s.message).toBe(NETWORK.message);
    expect(atPrompt(s)).toBe(true);
    // Once it shows, it takes its own five looks at the box.
    looks(PROMPT, 1);
    expect(looks(box(), 4)).toBe("waiting");
    expect(looks(box(), 1)).toBe("idle");
    // One that never shows is over when it would have.
    const blind = working();
    blind.hook("PermissionRequest", TOUCH);
    blind.looks(PROMPT, 1);
    blind.looks(box(), 4);
    blind.hook("Notification", NETWORK);
    aged(blind.s);
    expect(blind.looks(box(), 4)).toBe("waiting");
    expect(blind.looks(box(), 1)).toBe("working");
  });

  test("says what one that still waits is about, not what the last one asked was", () => {
    const run = (command: string) => ({ tool_name: "Bash", tool_input: { command } });
    const { s, hook, looks } = working();
    hook("PermissionRequest", run("delete files"));
    hook("PermissionRequest", run("list files"));
    expect(s.message).toBe("One of 2, nothing says which: Wants to run: delete files | Wants to run: list files");
    expect(hook("PostToolUse", run("list files"))).toBe("waiting");
    expect(s.message).toBe("Wants to run: delete files");
    looks(`${RULE}\n Bash command\n delete files\n esc to cancel`, 1);
    expect(s.message).toBe("Wants to run: delete files");
    // The other way round: the first is done, the second waits.
    const other = working();
    other.hook("PermissionRequest", run("delete files"));
    other.hook("PermissionRequest", run("list files"));
    other.hook("PostToolUse", run("delete files"));
    expect(other.s).toMatchObject({ state: "waiting", message: "Wants to run: list files" });
    // One that was taken for over and shows again is what its own hook said.
    other.looks(PROMPT, 1);
    other.looks(box());
    other.hook("PermissionRequest", run("delete files"));
    other.hook("PostToolUse", run("delete files"));
    expect(other.s.state).toBe("working");
    expect(other.looks(PROMPT, 1)).toBe("waiting");
    expect(other.s.message).toBe("Wants to run: list files");
    // A question keeps its words while a permission that was asked after it is done.
    const asked = working();
    asked.hook("PreToolUse", { ...PICK, tool_use_id: "toolu_1" });
    asked.hook("PermissionRequest", { ...TOUCH, agent_id: "a1" });
    expect(asked.s.message).toBe("One of 2, nothing says which: Which one? | Wants to run: touch made.txt");
    asked.hook("PostToolUse", { ...TOUCH, agent_id: "a1" });
    expect(asked.s).toMatchObject({ state: "waiting", message: "Which one?" });
  });

  test("that could be one of several says so, and names none of them as the one that shows", () => {
    const run = (command: string) => ({ tool_name: "Bash", tool_input: { command } });
    const { s, hook, looks } = working();
    // Both are taken for over, and their tools aren't done.
    for (const command of ["old", "new"]) {
      hook("PermissionRequest", run(command));
      looks(PROMPT, 1);
      expect(s.message).toBe(`Wants to run: ${command}`);
      expect(looks(box())).toBe("working");
    }
    expect(looks(PROMPT, 1)).toBe("waiting");
    expect(s.message).toBe("One of 2, nothing says which: Wants to run: old | Wants to run: new");
    // Once one is done, it is the other.
    hook("PostToolUse", run("old"));
    expect(s.message).toBe("Wants to run: new");
    // The same words twice are one thing to say.
    hook("PermissionRequest", run("new"));
    expect(s.message).toBe("Wants to run: new");
    // Who is asked whether to force sees the beginning of the line only: both have to be in it.
    const long = working();
    for (const command of ["rm -rf ", "ls -la "]) long.hook("PermissionRequest", run(command + "x".repeat(300)));
    expect(promptLine(long.s)).toMatch(/^One of 2, nothing says which: Wants to run: rm -rf x+… \| Wants to run: ls -la x+…$/);
  });

  test("on the screen holds, though nothing is known of it: its hook was taken for another's, or there was none", () => {
    for (const before of [[], ["Stop"], ["StopFailure"]]) {
      const { s, hook, looks } = working();
      hook("PermissionRequest", TOUCH);
      hook("PostToolUse", TOUCH);
      for (const event of before) hook(event);
      expect(looks(PROMPT, 1)).toBe("waiting");
      expect(s).toMatchObject({ message: "Bash command", failed: false });
      expect(atPrompt(s)).toBe(true);
    }
  });

  test("that is allowed is over while the command still runs, and one that is turned down as well: its box is back", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    expect(looks(PROMPT)).toBe("waiting");
    expect(looks(box(), 4)).toBe("waiting");
    expect(looks(box(), 1)).toBe("working");
    // Nothing more comes after a "no", and it goes quiet.
    expect(quiet(s)).toBe("idle");
    // A menu that somebody opens then counts as well: what is typed would go into it.
    expect(looks(PROMPT, 1)).toBe("waiting");
    expect(s.message).toBe("Bash command");
    expect(looks(box())).toBe("idle");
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
    // Its tool is done, but what was on the screen at the last look may be the next one.
    expect(hook("PostToolUse", TOUCH)).toBe("waiting");
    expect(looks(box())).toBe("working");
  });

  test("with a text in the box below it holds, also where the warning has no room, and where the text has lines across in it", () => {
    for (const screen of [DRAFT, ...CUT, ...WRAPPED, drafted("Send or clear your message …"), drafted("Send or clear your message to answer · ctrl+s to stash", LONG, MORE)]) {
      const { hook, looks } = working();
      hook("PermissionRequest", TOUCH);
      looks(PROMPT);
      expect(looks(screen, 20)).toBe("waiting");
    }
  });

  test("that was turned down is over though a numbered text stands in the box", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    looks(PROMPT);
    expect(looks(box("1. todo"))).toBe("working");
    expect(atPrompt(s)).toBe(false);
  });

  test("that never shows doesn't hold for ever", () => {
    const { s, hook, looks } = working();
    hook("PermissionRequest", TOUCH);
    aged(s);
    expect(looks(box())).toBe("working");
  });

  test("that only a notification tells of is over by the screen", () => {
    const { hook, looks } = working();
    expect(hook("Notification", NETWORK)).toBe("waiting");
    looks(PROMPT);
    expect(looks(box())).toBe("working");
  });

  test("that only a notification tells of counts when the turn is over, too; what tells of no prompt doesn't", () => {
    const { s, hook, looks } = working();
    expect(hook("Stop", { last_assistant_message: "Done" })).toBe("idle");
    for (const notification_type of ["idle_prompt", "auth_success", "agent_completed", "elicitation_response"]) expect(hook("Notification", { notification_type, message: "x" })).toBe("idle");
    expect(hook("Notification", NETWORK)).toBe("waiting");
    expect(s).toMatchObject({ message: NETWORK.message, failed: false });
    expect(atPrompt(s)).toBe(true);
    expect(looks(PROMPT, 20)).toBe("waiting");
    expect(looks(box())).toBe("idle");
    expect(s.message).toBe("Done");
    // And after a turn that failed.
    hook("StopFailure", { error: "rate_limit" });
    hook("Notification", NETWORK);
    expect(atPrompt(s)).toBe(true);
  });

  test("outlasts the end of its turn, good or bad, until the box is back", () => {
    for (const [over, data, then] of [["Stop", { last_assistant_message: "Done" }, { state: "idle", message: "Done", failed: false }], ["StopFailure", { error: "rate_limit" }, { state: "waiting", message: "It hit a rate limit", failed: true }]] as const) {
      const { s, hook, looks } = working();
      hook("PermissionRequest", TOUCH);
      looks(PROMPT);
      expect(hook(over, data)).toBe("waiting");
      expect(s).toMatchObject({ message: "Wants to run: touch made.txt", failed: false });
      expect(atPrompt(s)).toBe(true);
      // Nor does it end by itself.
      expect(quiet(s)).toBe("waiting");
      expect(looks(PROMPT, 20)).toBe("waiting");
      expect(atPrompt(s)).toBe(true);
      looks(box());
      expect(s).toMatchObject(then);
      expect(atPrompt(s)).toBe(false);
      // Without a screen to go by, it holds until it would have shown.
      const blind = working();
      blind.hook("PermissionRequest", TOUCH);
      expect(blind.hook(over, data)).toBe("waiting");
      expect(atPrompt(blind.s)).toBe(true);
      aged(blind.s);
      blind.looks(box());
      expect(blind.s).toMatchObject(then);
    }
  });

  test("of a helper in the background outlasts the turn, and what helpers do else doesn't begin one", () => {
    const { s, hook } = working();
    hook("PermissionRequest", { ...TOUCH, agent_id: "a1" });
    expect([hook("Stop"), s.failed]).toEqual(["waiting", false]);
    expect(hook("PostToolUse", { ...TOUCH, agent_id: "a1" })).toBe("idle");
    expect(hook("PostToolUse", { ...EDIT, agent_id: "a1" })).toBe("idle");
    expect(hook("PermissionRequest", { ...EDIT, agent_id: "a1" })).toBe("waiting");
    expect(hook("PostToolUse", { ...EDIT, agent_id: "a1" })).toBe("idle");
    // While the turn runs, a helper is part of it.
    expect(hook("UserPromptSubmit")).toBe("working");
    hook("PermissionRequest", { ...EDIT, agent_id: "a1" });
    expect(hook("PostToolUse", { ...EDIT, agent_id: "a1" })).toBe("working");
  });
});

test("a question keeps its words when its permission is asked as well, and is over with its answer", () => {
  const { s, hook } = working();
  hook("PreToolUse", { ...PICK, tool_use_id: "toolu_1" });
  hook("PermissionRequest", PICK);
  expect(s).toMatchObject({ state: "waiting", message: "Which one?" });
  expect(hook("PostToolUse", { ...PICK, tool_use_id: "toolu_1", tool_input: { ...PICK.tool_input, answers: { "Which one?": "A" } } })).toBe("working");
});

test("two questions are two, each known by the id of its call, and each has one permission", () => {
  const { hook } = working();
  for (const tool_use_id of ["toolu_1", "toolu_2"]) { hook("PreToolUse", { ...PICK, tool_use_id }); hook("PermissionRequest", PICK); }
  expect(hook("PostToolUse", { ...PICK, tool_use_id: "toolu_2" })).toBe("waiting");
  expect(hook("PostToolUse", { ...PICK, tool_use_id: "toolu_2" })).toBe("waiting");
  expect(hook("PostToolUse", { ...PICK, tool_use_id: "toolu_1" })).toBe("working");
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

test("a turn that failed stays failed when a helper gets done, and through a prompt of one", () => {
  const { s, hook, looks } = working();
  hook("StopFailure", { error: "rate_limit", last_assistant_message: "API Error: 429" });
  const failedTurn = { state: "waiting", failed: true, message: "It hit a rate limit" };
  for (const done of ["PostToolUse", "PostToolUseFailure"]) { hook(done, { ...EDIT, agent_id: "a1" }); expect(s).toMatchObject(failedTurn); }
  expect(quiet(s)).toBe("waiting");
  expect(s).toMatchObject(failedTurn);
  hook("PermissionRequest", { ...TOUCH, agent_id: "a1" });
  expect(atPrompt(s)).toBe(true);
  hook("PostToolUse", { ...TOUCH, agent_id: "a1" });
  expect(s).toMatchObject(failedTurn);
  looks(PROMPT, 1);
  expect(atPrompt(s)).toBe(true);
  looks(box());
  expect(s).toMatchObject(failedTurn);
  // A new turn is what ends it.
  hook("UserPromptSubmit");
  expect(s).toMatchObject({ state: "working", failed: false });
});

test("a turn that failed stays failed when a tool of it gets done late, or it stops late: only a new turn ends that", () => {
  const failedTurn = { state: "waiting", failed: true, message: "It hit a rate limit" };
  for (const [late, data] of [["PostToolUse", TOUCH], ["PostToolUseFailure", TOUCH], ["Stop", { last_assistant_message: "Done" }]] as const) {
    const { s, hook, looks } = working();
    hook("StopFailure", { error: "rate_limit" });
    hook(late, data);
    expect(s).toMatchObject(failedTurn);
    expect(quiet(s)).toBe("waiting");
    expect(s).toMatchObject(failedTurn);
    // A prompt after it is one, and when it is over the turn has still failed.
    hook("PermissionRequest", TOUCH);
    expect(atPrompt(s)).toBe(true);
    looks(PROMPT, 1);
    hook("PostToolUse", TOUCH);
    looks(box());
    expect(s).toMatchObject(failedTurn);
    hook("UserPromptSubmit");
    expect(s).toMatchObject({ state: "working", failed: false });
  }
});

test("what another harness's hook says is not about this one", () => {
  const { s, looks } = working();
  looks(PROMPT, 1);
  s.hook("codex", { type: "agent-turn-complete", "last-assistant-message": "Finished." });
  expect(s.state).toBe("waiting");
  expect(atPrompt(s)).toBe(true);
  // Nor Claude Code's about a harness that is only watched.
  const other = new AgentStatus(() => {});
  other.launched("generic");
  other.hook("claude", { hook_event_name: "PermissionRequest", ...TOUCH });
  other.hook("claude", { hook_event_name: "Stop" });
  expect(other.state).toBe("starting");
});

test("a harness that has ended stays ended, whatever its hooks say late", () => {
  for (const [event, data] of [["Stop", { last_assistant_message: "Done" }], ["StopFailure", { error: "rate_limit" }], ["PermissionRequest", TOUCH], ["PreToolUse", PICK], ["Notification", NETWORK], ["UserPromptSubmit", {}], ["PostToolUse", TOUCH]] as const) {
    const { s, hook, looks } = working();
    s.exited(0);
    expect(hook(event, data)).toBe("exited");
    expect(s).toMatchObject({ message: undefined, failed: false });
    expect(atPrompt(s)).toBe(false);
    expect(looks(PROMPT)).toBe("exited");
    // The next launch begins with nothing of it.
    s.launched("claude");
    expect(looks(box(), 20)).toBe("starting");
    expect(hook("UserPromptSubmit")).toBe("working");
  }
  // Codex's as well.
  const codex = new AgentStatus(() => {}, "codex");
  codex.launched("codex");
  codex.exited(1);
  codex.hook("codex", { type: "agent-turn-complete", "last-assistant-message": "Finished." });
  expect(codex).toMatchObject({ state: "exited", message: "The harness ended with exit code 1" });
});

test("a turn after one that failed has its own time, and the failed one's ends where it failed", async () => {
  const { s, hook, looks } = working();
  const first = s.turn!.at;
  await Bun.sleep(15);
  hook("StopFailure", { error: "rate_limit" });
  const failed = s.turn!;
  expect([failed.at, failed.ms! >= 10]).toEqual([first, true]);
  // The wait for somebody is no part of either.
  await Bun.sleep(15);
  expect(s.turn).toEqual(failed);
  hook("UserPromptSubmit");
  expect(s.turn!.ms).toBeUndefined();
  expect(s.turn!.at).toBeGreaterThanOrEqual(first + 25);
  // The same where a prompt hides how the turn ended.
  const second = s.turn!.at;
  hook("PermissionRequest", TOUCH);
  looks(PROMPT, 1);
  await Bun.sleep(15);
  expect(hook("StopFailure", { error: "rate_limit" })).toBe("waiting");
  expect(s.turn!.ms).toBeGreaterThanOrEqual(10);
  await Bun.sleep(15);
  expect(hook("UserPromptSubmit")).toBe("waiting");
  expect([s.turn!.at >= second + 25, s.turn!.ms]).toEqual([true, undefined]);
  const third = s.turn!.at;
  expect(looks(box())).toBe("working");
  expect(s.turn).toEqual({ at: third });
  hook("Stop");
  expect(s.turn!.at).toBe(third);
});

test("a turn that ends or begins behind a prompt is told of, though nothing else changes", () => {
  const told: unknown[] = [];
  const s = new AgentStatus((x) => told.push([x.state, x.turn && x.turn.ms !== undefined]), "claude");
  s.launched("claude");
  const hook = (hook_event_name: string, data: object = {}) => s.hook("claude", { hook_event_name, ...data });
  hook("UserPromptSubmit");
  hook("PermissionRequest", TOUCH);
  s.screen(PROMPT);
  told.length = 0;
  hook("StopFailure", { error: "rate_limit" });
  expect(told).toEqual([["waiting", true]]);
  hook("UserPromptSubmit");
  expect(told).toEqual([["waiting", true], ["waiting", false]]);
  hook("Stop");
  expect(told.slice(2)).toEqual([["waiting", true]]);
  // Nothing new, nothing told.
  s.screen(PROMPT);
  hook("PostToolUse", EDIT);
  hook("PostToolUse", EDIT);
  expect(told.slice(3)).toEqual([["waiting", false]]);
});

describe("before the conversation", () => {
  test("a dialog is waiting until the box has been there for a while", () => {
    const { s, hook, looks } = claude();
    expect(looks("Fetching Claude Code")).toBe("starting");
    looks(TRUST, 1);
    expect(s).toMatchObject({ state: "waiting", message: "Trust this folder?" });
    expect(looks("", 9)).toBe("waiting");
    looks(MCP, 1);
    expect(s.message).toBe("New MCP server found in this project: x");
    expect(looks(box(), 4)).toBe("waiting");
    expect(looks(box(), 1)).toBe("starting");
    expect(quiet(s)).toBe("idle");
    // One that comes late counts as well.
    expect(looks(AUTO, 1)).toBe("waiting");
    expect(looks(box())).toBe("idle");
    // Going to work doesn't say that it is gone.
    const other = claude();
    other.looks(TRUST, 1);
    expect(other.hook("UserPromptSubmit")).toBe("waiting");
    expect(other.looks(box())).toBe("working");
    expect(hook("UserPromptSubmit")).toBe("working");
  });

  test("the box for one look between two dialogs doesn't end the watch", () => {
    const { s, looks } = claude();
    looks(TRUST, 1);
    expect(looks(box(), 1)).toBe("waiting");
    expect(looks(MCP)).toBe("waiting");
    expect(s.message).toBe("New MCP server found in this project: x");
    expect(atPrompt(s)).toBe(true);
    // Not even when it had gone idle in between.
    const slow = claude();
    slow.looks(box(), 1);
    expect(quiet(slow.s)).toBe("idle");
    expect(slow.looks(MCP, 1)).toBe("waiting");
  });

  test("a late word of the harness that ran before doesn't end it either", () => {
    const { s, hook, looks } = claude();
    hook("SessionEnd", { reason: "other" });
    expect(looks(TRUST, 1)).toBe("waiting");
    expect(s.message).toBe("Trust this folder?");
    expect(atPrompt(s)).toBe(true);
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
