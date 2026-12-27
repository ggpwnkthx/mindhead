/**
 * The checklist "Listening to the search with a screen reader" of docs/UI.md, with the keys
 * pressed through the screen reader and what it said written down after each one.
 *
 * What a row is called differs between screen readers, so a check only asks that the chosen
 * row was said and the rest of the list was not. The transcript (results/*.md) is what a
 * person reads; a failed check marks the line to read first.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { screenReaderTest as test } from "@guidepup/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

// Everything it says, with the hints ("press Enter to ..."), as a person would hear it.
test.use({ screenReaderStartOptions: { capture: true } });

const READER = process.platform === "win32" ? "NVDA" : process.platform === "darwin" ? "VoiceOver" : "Orca";
const MOD = process.platform === "darwin" ? "Meta" : "Control";
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const start = (s: string | null, words = 3) => plain(s ?? "").split(" ").slice(0, words).join(" ");

/** What the window itself holds to be chosen, and every row there is. */
const state = (page: Page) => page.evaluate(() => {
  const name = (el: Element | null) => (el?.querySelector("b")?.textContent ?? el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const field = document.activeElement;
  const id = field?.getAttribute("aria-activedescendant");
  const dialog = document.querySelector("dialog[open]");
  const said = (el: Element) => el.getAttribute("aria-label") ?? (el.matches("input, textarea") ? "" : (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80));
  return {
    address: location.hash,
    dialog: dialog?.getAttribute("aria-label") ?? null,
    focus: field && field !== document.body ? `${field.tagName.toLowerCase()}${said(field) ? ` "${said(field)}"` : ""}` : null,
    chosen: id ? name(document.getElementById(id)) : null,
    group: (id && document.getElementById(id)?.closest("[role=group]")?.querySelector("h4 span")?.textContent?.trim()) || null,
    rows: [...(dialog?.querySelectorAll("[role=option]") ?? [])].map(name),
    live: [...document.querySelectorAll("[aria-live]")].map((e) => e.textContent ?? "").join(" ").trim(),
  };
});
type State = Awaited<ReturnType<typeof state>>;
type Heard = { said: string; now: State };
type Reader = { press(key: string): Promise<void>; type(text: string): Promise<void>; spokenPhraseLog(): Promise<string[]>; navigateToWebContent(): Promise<void>; capture<T>(action: () => Promise<T>, options?: { capture?: boolean }): Promise<{ spokenPhrase: string }> };

/** A transcript of one walk, written to results/ after every step so that a walk that breaks leaves what it had. */
function listening(part: string, page: Page, screenReader: Reader, browserName: string, again: number) {
  const lines: string[] = [`# ${READER} with ${browserName}: ${part}${again ? `, time ${again + 1}` : ""} (${process.platform})`, ""];
  const write = () => {
    mkdirSync("results", { recursive: true });
    const text = lines.join("\n") + "\n";
    writeFileSync(join("results", `${READER.toLowerCase()}-${browserName}-${part.replace(/\W+/g, "-")}${again ? `-${again + 1}` : ""}.md`), text);
    return text;
  };
  const note = (text: string) => { lines.push(`> ${text}`, ""); write(); };

  /** Does one thing and writes down what was said because of it. */
  async function step(what: string, act: () => Promise<unknown>): Promise<Heard> {
    const before = (await screenReader.spokenPhraseLog()).length;
    const got = await act();
    // Until it has been quiet for a while: the count comes after the row, and not at once.
    for (let quiet = 0, last = -1, i = 0; quiet < 2 && i < 12; i++) {
      await pause(700);
      const length = (await screenReader.spokenPhraseLog()).length;
      quiet = length === last ? quiet + 1 : 0;
      last = length;
    }
    let said = (await screenReader.spokenPhraseLog()).slice(before).filter(Boolean);
    // What was listened to while something happened in the page comes back from it, and may not be in the log.
    const heard = (got as { spokenPhrase?: string } | undefined)?.spokenPhrase;
    if (!said.length && heard) said = [heard];
    const now = await state(page);
    lines.push(`## ${what}`, "", `- said: ${said.length ? said.map((s) => `"${s}"`).join(" | ") : "(nothing)"}`, `- chosen in the window: ${now.chosen ?? "(none)"}`, `- focus: ${now.focus ?? "(none)"}${now.dialog ? `, in the dialog "${now.dialog}"` : ""}`, ...(now.live ? [`- for a screen reader, the window has: ${now.live}`] : []), "");
    write();
    return { said: plain(said.join(" ")), now };
  }

  /** The chosen row was said, and not the list around it. */
  function oneRow(at: string, { said, now }: Heard) {
    const chosen = plain(now.chosen ?? "");
    expect.soft(chosen, `${at}: the window has a chosen row`).not.toBe("");
    expect.soft(said, `${at}: the chosen row is said`).toContain(start(now.chosen));
    // A row of one word ("Agents") is also a word of other rows and the name of a group.
    const others = [...new Set(now.rows.map(plain))].filter((r) => r.includes(" ") && !chosen.includes(r) && !r.includes(chosen) && ` ${said} `.includes(` ${r} `));
    expect.soft(others.length, `${at}: only the chosen row is said, but also heard: ${others.join(", ")}`).toBeLessThanOrEqual(1);
  }

  /** The search, opened from its button with the keyboard, as somebody would who can't see it. */
  async function open(): Promise<Heard> {
    const find = page.locator("button.nav-find");
    await find.focus();
    let opened = await step("Enter on the Search button", () => screenReader.press("Enter"));
    if (!opened.now.dialog) {
      note("The key didn't open the search; it was opened with a click instead.");
      opened = await step("Click on the Search button", () => find.click());
    }
    await expect(page.locator('dialog[open] input[role="combobox"]')).toBeFocused();
    return opened;
  }

  async function finish(info: TestInfo) {
    lines.push("## Everything that was said, in order", "", ...(await screenReader.spokenPhraseLog().catch(() => [])).map((s) => `1. ${s}`), "");
    const text = write();
    console.log(`\n${text}`);
    await info.attach(`transcript: ${part}`, { body: text, contentType: "text/markdown" });
  }
  return { step, oneRow, open, note, finish };
}

test.beforeEach(async ({ page, screenReader }) => {
  await page.goto("/#/", { waitUntil: "load" });
  await page.locator("button.nav-find").waitFor();
  await screenReader.navigateToWebContent();
});

test("the search says which hit is chosen", async ({ page, screenReader, browserName }, info) => {
  const { step, oneRow, open, note, finish } = listening("the search", page, screenReader, browserName, info.repeatEachIndex);
  const find = page.locator("button.nav-find");
  try {
    // 1. The chosen hit.
    const opened = await open();
    expect.soft(opened.said, "opening: the search is named").toContain("search");
    if (!opened.said.includes("search agents and commands")) note('The field\'s own name, "Search agents and commands", wasn\'t said: the dialog\'s name and the first row were.');

    // 1 and 2. Down the list, from "Go to" into the next group.
    let group = opened.now.group;
    for (let i = 1; i <= 7; i++) {
      const down = await step(`ArrowDown ${i}`, () => screenReader.press("ArrowDown"));
      oneRow(`ArrowDown ${i}`, down);
      if (down.now.group && down.now.group !== group) {
        // The group's name comes before the row, or it wasn't said as a group at all.
        const name = down.said.indexOf(plain(down.now.group)), row = down.said.lastIndexOf(start(down.now.chosen));
        const heard = name >= 0 && name < row;
        note(`Into the group "${down.now.group}": its name was ${heard ? "said before the row" : "not said"}.`);
        // VoiceOver says the group a list starts in, and not the one that is crossed into
        // while the keyboard stays in the box. NVDA and Orca say it with the same page.
        if (READER !== "VoiceOver") expect.soft(heard, `ArrowDown ${i}: the group "${down.now.group}" is said on entering it`).toBe(true);
      }
      group = down.now.group;
    }

    // 3. The count: once, when the typing is over, and not for the letters on the way.
    // Typed in the page, at the pace of somebody who types: a screen reader's driver leaves
    // a pause after every letter, and a pause is when the count is due. It listens for as
    // long as this takes, so the wait for the count is part of it.
    const typed = await step('Typing "theme", as fast as a person does', () => screenReader.capture(async () => { await page.keyboard.type("theme", { delay: 80 }); await pause(2000); }, { capture: true }));
    expect.soft(typed.now.live, "typing: the window has a count").toMatch(/\d+ hits?/);
    const counts = typed.said.match(/\b\d+ hits?\b/g) ?? [];
    expect.soft(counts, `typing: the count "${typed.now.live}" is said once, and no other`).toEqual([plain(typed.now.live)]);

    // 4. "Search conversations for ...", one up from the first hit.
    const up = await step("ArrowUp from the first hit", () => screenReader.press("ArrowUp"));
    oneRow("ArrowUp", up);
    expect.soft(up.said, "ArrowUp: the row that searches conversations is said").toContain("search conversations for");

    // The conversation search, with the word kept.
    const talk = await step('Enter on "Search conversations for ..."', () => screenReader.press("Enter"));
    await expect(page.locator('dialog[open] input[aria-label="Search conversations"]')).toBeFocused();
    await expect(page.locator('dialog[open] input[aria-label="Search conversations"]')).toHaveValue("theme");
    if (!talk.said.includes("search conversations")) note("That this is now the search of the conversations wasn't said: the first hit was, at once.");
    for (let i = 1; i <= 2; i++) oneRow(`Conversation hit ${i}`, await step(`ArrowDown ${i} in the conversation search`, () => screenReader.press("ArrowDown")));

    // 5. Where you are afterwards. NVDA takes the first Escape for itself, to leave its focus mode.
    for (let i = 1; i <= 3 && (await state(page)).dialog; i++) await step(`Escape ${i}`, () => screenReader.press("Escape"));
    expect.soft((await state(page)).dialog, "Escape closes the search").toBeNull();
    expect.soft(await find.evaluate((el) => el === document.activeElement), "Escape: the keyboard is on the Search button again").toBe(true);

    // 5. A command taken with Enter: the theme. The keyboard is where it was, and that is said.
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme ?? document.documentElement.className);
    const before = await theme();
    await open();
    await step('Typing "theme"', () => screenReader.type("theme"));
    for (let i = 1; i <= 4 && !/^(dark|light) theme$/i.test((await state(page)).chosen ?? ""); i++) oneRow(`To the theme, ArrowDown ${i}`, await step(`ArrowDown ${i}, to the theme command`, () => screenReader.press("ArrowDown")));
    expect.soft((await state(page)).chosen, "the theme command is a row of the search").toMatch(/^(dark|light) theme$/i);
    const taken = await step("Enter on the theme command", () => screenReader.press("Enter"));
    expect.soft(taken.now.dialog, "Enter on a command closes the search").toBeNull();
    expect.soft(await find.evaluate((el) => el === document.activeElement), "Enter on a command: the keyboard is on the Search button again").toBe(true);
    expect.soft(taken.said, "Enter on a command: where the keyboard is now is said").toContain("search");
    note(`The theme was "${before}" and is "${await theme()}".`);
  } finally {
    await finish(info);
  }
});

test("a hit leads into the chat, and Ctrl+F goes from hit to hit there", async ({ page, screenReader, browserName }, info) => {
  const { step, oneRow, open, note, finish } = listening("into the chat", page, screenReader, browserName, info.repeatEachIndex);
  try {
    // 5. From the conversation search to the message.
    await open();
    await step('Typing "remember the choice"', () => screenReader.type("remember the choice"));
    await step("ArrowUp, to the row that searches conversations", () => screenReader.press("ArrowUp"));
    const talk = await step('Enter on "Search conversations for ..."', () => screenReader.press("Enter"));
    await expect(page.locator('dialog[open] input[aria-label="Search conversations"]')).toHaveValue("remember the choice");
    await expect(page.locator('dialog[open] [role="option"]').first()).toBeVisible();
    oneRow("The hit", talk.now.chosen ? talk : await step("ArrowDown, to the hit", () => screenReader.press("ArrowDown")));

    const led = await step("Enter on the hit", () => screenReader.press("Enter"));
    await expect(page).toHaveURL(/#\/w\/w_dark\/chat\//);
    expect.soft(led.now.dialog, "Enter on a hit closes the search").toBeNull();
    // Orca names the region and that this is the current item, and leaves the message's words
    // to its reading keys. NVDA reads the message with the same page.
    if (!led.said.includes("remember the choice")) note("The words of the message that was led to weren't said.");
    if (READER !== "Orca") expect.soft(led.said, "the message that was led to is read").toContain("remember the choice");
    expect.soft(led.now.focus ?? "", "the keyboard is on the message that was led to").toContain("remember the choice");

    // 5. The search of this one conversation, from the agent's page and where the keyboard is there.
    await page.goto("/#/w/w_dark");
    await page.locator(".chat-scroll").waitFor();
    // In the conversation itself, where somebody reads who then wants to find something.
    await page.locator(".chat-scroll").focus();
    const from = (await state(page)).focus;
    note(`On the agent's page, the keyboard was put on: ${from}`);
    let found = await step(`${MOD}+F in the chat`, () => screenReader.press(`${MOD}+f`));
    const field = page.locator('.talk-find input[aria-label="Search conversations"]');
    if (!(await field.evaluate((el) => el === document.activeElement).catch(() => false))) {
      note("The key didn't reach the page through the screen reader; it was pressed in the page instead.");
      found = await step(`${MOD}+F, pressed in the page`, () => page.keyboard.press(`${MOD}+f`));
    }
    await expect(field).toBeFocused();
    expect.soft(found.said, "Ctrl+F: the search of the conversation is named").toContain("search conversations");

    await step('Typing "theme"', () => screenReader.type("theme"));
    for (let i = 1; i <= 3; i++) {
      const next = await step(`Enter ${i}, to the next hit`, () => screenReader.press("Enter"));
      // "2 of 3. Agent, message: ..." is what the window has for a screen reader.
      const [, nth, who, words] = /^(\d+ of \d+)\. ([^,:]+)[^:]*: (.*)$/s.exec(next.now.live) ?? [];
      expect.soft(nth, `Enter ${i}: the window has the number of the hit`).toBeTruthy();
      expect.soft(next.said, `Enter ${i}: the number of the hit is said`).toContain(plain(nth ?? "no number"));
      expect.soft(next.said, `Enter ${i}: who said it is said`).toContain(plain(who ?? "nobody"));
      expect.soft(next.said, `Enter ${i}: its words are said`).toContain(start(words ?? "no words", 4));
      await expect(field).toBeFocused();
    }

    for (let i = 1; i <= 3 && (await page.locator(".talk-find").count()); i++) await step(`Escape ${i}`, () => screenReader.press("Escape"));
    const after = await state(page);
    expect.soft(await page.locator(".talk-find").count(), "Escape closes the search of the conversation").toBe(0);
    expect.soft(after.focus, "Escape: the keyboard is where it was before Ctrl+F").toBe(from);
  } finally {
    await finish(info);
  }
});
