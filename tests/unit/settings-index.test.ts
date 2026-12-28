import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseRoute } from "../../src/web/route.ts";
import { findSettings, PAGES, PROJECT_SETTINGS, SETTINGS, settingPath, settingsAt } from "../../src/web/settings-index.ts";

const projects = [{ id: "p_shop", name: "storefront" }, { id: "p_atlas", name: "atlas-api" }];

test("addresses from before still lead somewhere", () => {
  for (const section of ["general", "hosts", "harnesses", "logins", "skills", "snippets", "schedules"]) expect(settingsAt(`#/settings/${section}`)).toEqual({ section, spot: undefined });
  expect(settingsAt("#/settings/shortcuts")).toEqual({ section: "general", spot: "shortcuts" });
  expect(settingsAt("#/settings/keys")).toEqual({ section: "logins", spot: "variables" });
  expect(settingsAt("#/settings/projects/new")).toEqual({ section: "projects", item: "new", spot: undefined });
  expect(settingsAt("#/settings/projects/p_shop")).toEqual({ section: "projects", item: "p_shop", spot: undefined });
  expect(settingsAt("#/settings/projects/p_shop/network")).toEqual({ section: "projects", item: "p_shop", spot: "network" });
  for (const hash of ["#/settings", "#/settings/nope/x", "#/settings/constructor"]) expect(settingsAt(hash)).toEqual({ section: "general", spot: undefined });
});

test("the pages of the settings, in order, with the hosts after what runs on them", () => {
  expect(PAGES.flatMap((g) => g.pages.map((p) => p.label))).toEqual(["General", "Logins and keys", "SSH keys", "Harnesses", "Hosts", "Skills", "Templates", "Schedules"]);
});

test("hosts and usage are found where they are", () => {
  expect(findSettings("hosts", [])).toContainEqual({ label: "Hosts", where: "Hosts", href: "#/settings/hosts" });
  expect(findSettings("trust host", [])).toEqual([{ label: "Logins may be used here", where: "Hosts", href: "#/settings/hosts" }]);
  expect(findSettings("usage", [])).toEqual([{ label: "Usage", where: "Usage", href: "#/usage" }]);
  for (const word of ["bias", "prefer", "spare", "use more"]) expect(findSettings(word, [])).toContainEqual({ label: "Usage", where: "Usage", href: "#/usage" });
});

test("a setting is found by its name first, and by what else it is known as", () => {
  expect(findSettings("theme", projects)[0]).toEqual({ label: "Theme", where: "General", href: "#/settings/general/theme" });
  expect(findSettings("firewall", projects).map((f) => f.where)).toContain("storefront");
  expect(findSettings("virtual machines qemu kvm vm", projects)).toContainEqual({ label: "Virtual machines", where: "storefront", href: "#/p/p_shop/settings/vms" });
  expect(findSettings("network atlas", projects)[0]).toEqual({ label: "Network", where: "atlas-api", href: "#/p/p_atlas/settings/network" });
  // The project one is looking at comes first.
  expect(findSettings("network", projects, "p_atlas")[0]!.where).toBe("atlas-api");
  expect(findSettings("api key", projects).map((f) => f.label)).toContain("Keys and variables");
  expect(findSettings("  ", projects)).toEqual([]);
  expect(findSettings("zzz", projects)).toEqual([]);
});

test("search links lead to the same settings as the old addresses", () => {
  for (const { label, to } of SETTINGS) {
    const href = `#/${to === "usage" ? to : `settings/${to}`}`;
    expect(findSettings(label, projects)).toContainEqual(expect.objectContaining({ label, href }));
    if (to !== "usage") expect(parseRoute(href)).toEqual(parseRoute(`#/settings/${to === "general/shortcuts" ? "shortcuts" : to}`));
  }
  for (const { label, to } of PROJECT_SETTINGS) {
    const spot = to.slice(2);
    const href = `#/p/p_shop/settings/${spot}`;
    expect(findSettings(label, projects)).toContainEqual({ label, href, where: "storefront" });
    expect(parseRoute(href)).toEqual(parseRoute(`#/settings/projects/p_shop/${spot}`));
  }
  expect(parseRoute(settingPath("a/b #", "x/y"))).toEqual({ page: "project", id: "a/b #", tab: "settings", rest: ["x/y"] });
});

test("every setting has one home: a page that is there, and a place on it that is there", () => {
  const src = ["settings", "pages/project-settings", "agent-settings", "logins", "snippets", "ssh-keys"].map((f) => readFileSync(join(import.meta.dir, `../../src/web/${f}.tsx`), "utf8")).join("\n");
  const pages = new Set<string>(PAGES.flatMap((g) => g.pages.map((p) => p.to)));
  for (const s of [...SETTINGS, ...PROJECT_SETTINGS]) {
    const [page, spot] = s.to.split("/");
    if (!["p", "projects", "usage"].includes(page!)) expect(pages.has(page!)).toBe(true);
    if (spot && spot !== "new") expect([s.to, new RegExp(`spot="${spot}"|home\\("${spot}"\\)|id="set-${spot}"|, "${spot}"\\)`).test(src)]).toEqual([s.to, true]);
  }
  const homes = PROJECT_SETTINGS.map((s) => s.label);
  expect(new Set(homes).size).toBe(homes.length);
});
