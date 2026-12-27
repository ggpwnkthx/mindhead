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
import { expect, type Page } from "@playwright/test";

// Everything it says, with the hints ("press Enter to ..."), as a person would hear it.
test.use({ screenReaderStartOptions: { capture: true } });

const READER = process.platform === "win32" ? "NVDA" : process.platform === "darwin" ? "VoiceOver" : "Orca";
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** What the window itself holds to be chosen, and every row there is. */
const state = (page: Page) => page.evaluate(() => {
  const name = (el: Element | null) => (el?.querySelector("b")?.textContent ?? el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const field = document.activeElement;
  const id = field?.getAttribute("aria-activedescendant");
  const dialog = document.querySelector("dialog[open]");
  return {
    dialog: dialog?.getAttribute("aria-label") ?? null,
    focus: field ? `${field.tagName.toLowerCase()}${field.getAttribute("aria-label") ? ` "${field.getAttribute("aria-label")}"` : ""}` : null,
    chosen: id ? name(document.getElementById(id)) : null,
    group: (id && document.getElementById(id)?.closest("[role=group]")?.querySelector("h4 span")?.textContent?.trim()) || null,
    rows: [...(dialog?.querySelectorAll("[role=option]") ?? [])].map(name),
    live: [...(dialog?.querySelectorAll("[aria-live]") ?? [])].map((e) => e.textContent ?? "").join(" ").trim(),
  };
});

test("the search says which hit is chosen", async ({ page, screenReader, browserName }, info) => {
  const lines: string[] = [`# ${READER} with ${browserName} (${process.platform})`, ""];
  const write = () => {
    mkdirSync("results", { recursive: true });
    const text = lines.join("\n") + "\n";
    writeFileSync(join("results", `${READER.toLowerCase()}-${browserName}.md`), text);
    return text;
  };

  /** Does one thing and writes down what was said because of it. */
  async function step(what: string, act: () => Promise<unknown>) {
    const before = (await screenReader.spokenPhraseLog()).length;
    await act();
    // Until it has been quiet for a while: the count comes after the row, and not at once.
    for (let quiet = 0, last = -1, i = 0; quiet < 2 && i < 12; i++) {
      await pause(700);
      const length = (await screenReader.spokenPhraseLog()).length;
      quiet = length === last ? quiet + 1 : 0;
      last = length;
    }
    const said = (await screenReader.spokenPhraseLog()).slice(before).filter(Boolean);
    const now = await state(page);
    lines.push(`## ${what}`, "", `- said: ${said.length ? said.map((s) => `"${s}"`).join(" | ") : "(nothing)"}`, `- chosen in the window: ${now.chosen ?? "(none)"}`, `- focus: ${now.focus ?? "(none)"}${now.dialog ? `, in the dialog "${now.dialog}"` : ""}`, ...(now.live ? [`- the count as the window has it: ${now.live}`] : []), "");
    write();
    return { said: plain(said.join(" ")), now };
  }
  /** The chosen row was said, and not the list around it. */
  function oneRow(at: string, { said, now }: Awaited<ReturnType<typeof step>>) {
    const chosen = plain(now.chosen ?? "");
    const first = chosen.split(" ").slice(0, 3).join(" ");
    expect.soft(chosen, `${at}: the window has a chosen row`).not.toBe("");
    expect.soft(said, `${at}: the chosen row is said`).toContain(first);
    // A row of one word ("Agents") is also a word of other rows and the name of a group.
    const others = [...new Set(now.rows.map(plain))].filter((r) => r.includes(" ") && !chosen.includes(r) && !r.includes(chosen) && ` ${said} `.includes(` ${r} `));
    expect.soft(others.length, `${at}: only the chosen row is said, but also heard: ${others.join(", ")}`).toBeLessThanOrEqual(1);
  }

  try {
    await page.goto("/#/", { waitUntil: "load" });
    const find = page.locator("button.nav-find");
    await find.waitFor();
    await screenReader.navigateToWebContent();

    // 1. The chosen hit.
    await find.focus();
    const opened = await step("Enter on the Search button", () => screenReader.press("Enter"));
    if (!opened.now.dialog) {
      lines.push("> The key didn't open the search; it was opened with a click instead.", "");
      await step("Click on the Search button", () => find.click());
    }
    await expect(page.locator('dialog[open] input[role="combobox"]')).toBeFocused();
    expect.soft(opened.said, "opening: the field is named").toContain("search");

    // 1 and 2. Down the list, from "Go to" into the next group.
    let group = opened.now.group;
    for (let i = 1; i <= 7; i++) {
      const down = await step(`ArrowDown ${i}`, () => screenReader.press("ArrowDown"));
      oneRow(`ArrowDown ${i}`, down);
      if (down.now.group && down.now.group !== group) {
        // The group's name comes before the row, or it wasn't said as a group at all.
        const name = down.said.indexOf(plain(down.now.group)), row = down.said.lastIndexOf(plain(down.now.chosen ?? "").split(" ").slice(0, 3).join(" "));
        lines.push(`> Into the group "${down.now.group}": its name was ${name >= 0 && name < row ? "said before the row" : "not said"}.`, "");
        expect.soft(name >= 0 && name < row, `ArrowDown ${i}: the group "${down.now.group}" is said on entering it`).toBe(true);
      }
      group = down.now.group;
    }

    // 3. The count.
    const typed = await step('Typing "theme"', () => screenReader.type("theme"));
    expect.soft(typed.now.live, "typing: the window has a count").toMatch(/\d+ hits?/);
    expect.soft(typed.said.split(plain(typed.now.live)).length - 1, `typing: the count "${typed.now.live}" is said once`).toBe(1);

    // 4. "Search conversations for ...", one up from the first hit.
    const up = await step("ArrowUp from the first hit", () => screenReader.press("ArrowUp"));
    oneRow("ArrowUp", up);
    expect.soft(up.said, "ArrowUp: the row that searches conversations is said").toContain("search conversations for");

    // The conversation search, with the word kept.
    const talk = await step('Enter on "Search conversations for ..."', () => screenReader.press("Enter"));
    await expect(page.locator('dialog[open] input[aria-label="Search conversations"]')).toBeFocused();
    await expect(page.locator('dialog[open] input[aria-label="Search conversations"]')).toHaveValue("theme");
    expect.soft(talk.said, "conversation search: the field is named").toContain("search conversations");
    for (let i = 1; i <= 2; i++) oneRow(`Conversation hit ${i}`, await step(`ArrowDown ${i} in the conversation search`, () => screenReader.press("ArrowDown")));

    // 5. Where you are afterwards.
    for (let i = 1; i <= 3 && (await state(page)).dialog; i++) await step(`Escape ${i}`, () => screenReader.press("Escape"));
    const after = await state(page);
    expect.soft(after.dialog, "Escape closes the search").toBeNull();
    expect.soft(await find.evaluate((el) => el === document.activeElement), "Escape: the keyboard is on the Search button again").toBe(true);
  } finally {
    lines.push("## Everything that was said, in order", "", ...(await screenReader.spokenPhraseLog().catch(() => [])).map((s) => `1. ${s}`), "");
    const text = write();
    console.log(`\n${text}`);
    await info.attach("transcript", { body: text, contentType: "text/markdown" });
  }
});
