/** What a screen reader is told of a menu that is gone through with the arrows, with a box to search in and without. */

import { expect, test } from "bun:test";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

standIn({});
const page = openPage();
const { Menu } = await import("../../src/web/ui/menu.tsx");

const items = [{ title: "Branches" }, { label: "main", checked: true, run: () => {} }, { label: "next", run: () => {} }, "line" as const, { label: "Other", run: () => {} }];
const open = async (search?: string) => {
  // The page has no popovers to lay out.
  await page.show(() => <Menu search={search} items={items} trigger={(p) => <button type="button" aria-label="Open" {...p} />} />);
  await page.click(page.button("Open"));
};
const rows = (role: string) => page.all(`.menu [role=${role}]`);
const groups = () => page.all(".menu [role=group]").map((g) => [page.get(`#${g.getAttribute("aria-labelledby")}`).textContent, g.querySelectorAll("button b").map((b) => b.textContent)]);

test("with a box to search in, the box is a combobox of a list of options", async () => {
  await open("Find a branch");
  expect(page.button("Open").getAttribute("aria-haspopup")).toBe("dialog");
  const box = page.get(".menu input");
  expect(box.getAttribute("role")).toBe("combobox");
  expect(page.get(`#${box.getAttribute("aria-controls")}`).getAttribute("role")).toBe("listbox");
  const ids = rows("option").map((r) => r.id);
  expect(new Set(ids).size).toBe(3);
  for (const [key, at] of [["", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowUp", 1]] as const) {
    if (key) await page.press(key);
    expect(box.getAttribute("aria-activedescendant")).toBe(ids[at]!);
    expect(rows("option").map((r) => r.getAttribute("aria-selected"))).toEqual(ids.map((_, i) => String(i === at)));
  }
  expect(rows("option")[0]!.getAttribute("aria-checked")).toBe("true");
  expect(groups()).toEqual([["Branches", ["main", "next"]]]);
  // A row keeps its id while others are left out.
  await page.type(box, "other");
  expect(box.getAttribute("aria-activedescendant")).toBe(ids[2]!);
  expect(page.get("[role=status]").textContent).toBe("1 hit");
  await page.type(box, "zebra");
  expect(box.getAttribute("aria-activedescendant")).toBeNull();
  expect(box.getAttribute("aria-expanded")).toBe("false");
  expect(page.get("[role=status]").textContent).toBe("Nothing found");
});

test("without one, the menu has the keyboard and names the entry that is marked", async () => {
  await open();
  const menu = page.get(".menu");
  expect(menu.getAttribute("role")).toBe("menu");
  expect(page.document.activeElement).toBe(menu);
  expect(menu.getAttribute("aria-activedescendant")).toBeNull();
  const ids = page.all(".menu button").map((r) => r.id);
  for (const [key, at] of [["ArrowDown", 0], ["ArrowDown", 1], ["ArrowDown", 2], ["ArrowDown", 0]] as const) {
    await page.press(key);
    expect(menu.getAttribute("aria-activedescendant")).toBe(ids[at]!);
  }
  expect(groups()).toEqual([["Branches", ["main", "next"]]]);
});
