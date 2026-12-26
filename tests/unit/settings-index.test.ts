import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findSettings, PAGES, PROJECT_SETTINGS, SETTINGS, settingsAt } from "../../src/web/settings-index.ts";

const projects = [{ id: "p_shop", name: "storefront" }, { id: "p_atlas", name: "atlas-api" }];

test("addresses from before still lead somewhere", () => {
  for (const section of ["general", "hosts", "harnesses", "logins", "skills", "snippets", "schedules", "shortcuts"]) expect(settingsAt(`#/settings/${section}`)).toEqual({ section, spot: undefined });
  expect(settingsAt("#/settings/keys")).toEqual({ section: "logins", spot: "variables" });
  expect(settingsAt("#/settings/projects/new")).toEqual({ section: "projects", item: "new", spot: undefined });
  expect(settingsAt("#/settings/projects/p_shop")).toEqual({ section: "projects", item: "p_shop", spot: undefined });
  expect(settingsAt("#/settings/projects/p_shop/network")).toEqual({ section: "projects", item: "p_shop", spot: "network" });
  for (const hash of ["#/settings", "#/settings/", "#/settings/nope/x", "#/settings/constructor"]) expect(settingsAt(hash)).toEqual({ section: "general", spot: undefined });
});

test("a setting is found by its name first, and by what else it is known as", () => {
  expect(findSettings("theme", projects)[0]).toEqual({ label: "Theme", where: "General", href: "#/settings/general/theme" });
  expect(findSettings("firewall", projects).map((f) => f.where)).toContain("storefront");
  expect(findSettings("network atlas", projects)[0]).toEqual({ label: "Network", where: "atlas-api", href: "#/settings/projects/p_atlas/network" });
  // The project one is looking at comes first.
  expect(findSettings("network", projects, "p_atlas")[0]!.where).toBe("atlas-api");
  expect(findSettings("api key", projects).map((f) => f.label)).toContain("Keys and variables");
  expect(findSettings("  ", projects)).toEqual([]);
  expect(findSettings("zzz", projects)).toEqual([]);
});

test("every setting has one home: a page that is there, and a place on it that is there", () => {
  const src = ["settings", "pages/project-settings", "agent-settings", "logins", "snippets"].map((f) => readFileSync(join(import.meta.dir, `../../src/web/${f}.tsx`), "utf8")).join("\n");
  const pages = new Set<string>(PAGES.flatMap((g) => g.pages.map((p) => p.to)));
  for (const s of [...SETTINGS, ...PROJECT_SETTINGS]) {
    const [page, spot] = s.to.split("/");
    if (page !== "p" && page !== "projects") expect(pages.has(page!)).toBe(true);
    if (spot && spot !== "new") expect([s.to, new RegExp(`spot="${spot}"|home\\("${spot}"\\)|id="set-${spot}"|, "${spot}"\\)`).test(src)]).toEqual([s.to, true]);
  }
  const homes = PROJECT_SETTINGS.map((s) => s.label);
  expect(new Set(homes).size).toBe(homes.length);
});
