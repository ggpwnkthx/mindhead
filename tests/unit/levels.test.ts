import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, ProjectConfig } from "../../src/shared/types.ts";
import { chosen, differing, hostsIn, modelFor, origin, startOf, toDefaults } from "../../src/web/levels.ts";

import { usageLook } from "../../src/web/status.ts";

const app = demoState();
app.hosts.push({ ...app.hosts[0]!, id: "h_small", name: "small", facts: { ...app.hosts[0]!.facts!, nesting: { ok: false, reason: "no user namespaces" } } });
const shop: ProjectConfig = app.projects.find((p) => p.id === "p_shop")!;
const withModel = (model?: string): ProjectConfig => ({ ...shop, defaults: { ...shop.defaults, model } });
/** Somebody without a login for the harness's own service: Mindhead names another one's model for everything. */
const elsewhere = { ...app, models: { p_shop: { ...app.models.p_shop, claude: { ...app.models.p_shop!.claude!, usual: "minimax/MiniMax-M4" } } } } as AppState;

test("a model: the agent's goes before the project's, and that before what holds everywhere", () => {
  expect(modelFor(elsewhere, withModel(), "claude")).toEqual({ value: "minimax/MiniMax-M4", from: "app" });
  expect(modelFor(elsewhere, withModel("opus"), "claude")).toEqual({ value: "opus", from: "project" });
  expect(modelFor(elsewhere, withModel("opus"), "claude", "haiku")).toEqual({ value: "haiku", from: "agent", under: "opus" });
  // The project's model is for its own harness.
  expect(modelFor(app, withModel("opus"), "codex")).toEqual({ value: "", from: "app" });
  // An empty one leaves it to the harness, although the project has one.
  expect(modelFor(app, withModel("opus"), "claude", "")).toEqual({ value: "", from: "agent", under: "opus" });
});

test("what isn't said for an agent comes from the project", () => {
  const s = startOf(app, shop);
  expect([s.harnesses, s.hostId, s.mode, s.allow, s.nested].map((h) => h.from)).toEqual(Array(5).fill("project"));
  expect([s.harnesses.value, s.hostId.value, s.mode.value, s.nested.value]).toEqual([["claude"], "local", "allowlist", true]);
  const own = startOf(app, shop, { harnesses: ["codex", "gone"], mode: "open", nested: false });
  expect(own.harnesses).toEqual({ value: ["codex"], from: "agent", under: ["claude"] });
  expect(own.mode).toEqual({ value: "open", from: "agent", under: "allowlist" });
  expect(own.nested).toEqual({ value: false, from: "agent", under: true });
  expect(own.allow.from).toBe("project");
  expect(Object.keys(own.models)).toEqual(["codex"]);
});

test("a host that is offline is replaced, and one without containers has none whatever is said", () => {
  const away = { ...shop, defaults: { ...shop.defaults, host: "h_build" } };
  expect(startOf(app, away).hostId).toEqual({ value: "local", from: "app" });
  expect(startOf(app, shop, { hostId: "h_build" }).hostId).toEqual({ value: "local", from: "project" });
  expect(startOf({ ...app, hosts: [] }, shop).hostId.value).toBeUndefined();
  const small = startOf(app, shop, { hostId: "h_small", nested: true });
  expect([small.nested.value, small.cant]).toEqual([false, "no user namespaces"]);
});

test("virtual machines default to off and follow the project until chosen for the agent", () => {
  expect(startOf(app, shop).vms).toEqual({ value: "off", from: "project" });
  expect(differing(app, shop, { vms: "off" })).toEqual({});
  const project = { ...shop, defaults: { ...shop.defaults, vms: "emulated" as const } };
  expect(startOf(app, project).vms).toEqual({ value: "emulated", from: "project" });
  for (const vms of ["off", "emulated", "kvm"] as const) {
    expect(toDefaults(project.defaults, { vms })).toEqual({ vms });
    expect(startOf(app, project, { vms }).vms).toEqual({ value: vms, from: "agent", under: "emulated" });
  }
  expect(differing(app, project, { vms: "emulated" })).toEqual({});
  expect(differing(app, project, { vms: "off" })).toEqual({ vms: "off" });
  expect(chosen(app, project, { vms: "kvm" }, { vms: undefined })).toEqual({});
});

test("a host without KVM explains the fallback without changing the requested mode", () => {
  const project = { ...shop, defaults: { ...shop.defaults, vms: "kvm" as const } };
  expect(startOf(app, project).kvmUnavailable).toBeUndefined();
  const own = { hostId: "h_test" };
  const fallback = startOf(app, project, own);
  expect(fallback.kvmUnavailable).toBe("/dev/kvm is missing");
  expect(fallback.vms).toEqual({ value: "kvm", from: "project" });
  expect(startOf(app, project, { ...own, hostId: "local" }).kvmUnavailable).toBeUndefined();
});

test("the same as the project's is no choice of its own, so it goes on following", () => {
  const same = { hostId: "local", harnesses: ["claude"], models: { claude: "opus", codex: "" }, mode: "allowlist" as const, allow: [...shop.defaults.egress.allow], nested: true };
  expect(differing(app, withModel("opus"), same)).toEqual({});
  // Then the project changes, and what was stored as the same doesn't hold it back.
  const later = { ...shop, defaults: { ...shop.defaults, harness: "codex" } };
  expect(startOf(app, later, differing(app, shop, same)).harnesses).toEqual({ value: ["codex"], from: "project" });
  expect(differing(app, withModel("opus"), { harnesses: ["claude", "codex"], models: { claude: "" } })).toEqual({ harnesses: ["claude", "codex"], models: { claude: "" } });
});

test("choices add up, and an undefined one goes back to the project", () => {
  let own = chosen(app, shop, {}, { harnesses: ["claude", "codex"] });
  own = chosen(app, shop, own, { models: { claude: "opus" } });
  own = chosen(app, shop, own, { models: { codex: "gpt-5.5" } });
  expect(own).toEqual({ harnesses: ["claude", "codex"], models: { claude: "opus", codex: "gpt-5.5" } });
  expect(chosen(app, shop, own, { harnesses: undefined })).toEqual({ models: { claude: "opus", codex: "gpt-5.5" } });
  expect(chosen(app, shop, own, { harnesses: undefined, models: undefined })).toEqual({});
});

test("the same rows write a project's defaults", () => {
  const d = shop.defaults;
  expect(toDefaults(d, { harnesses: ["codex"] })).toEqual({ harness: "codex" });
  expect(toDefaults(d, { models: { claude: "" } })).toEqual({ model: "" });
  expect(toDefaults(d, { mode: "open" })).toEqual({ egress: { mode: "open", allow: d.egress.allow } });
  expect(toDefaults(d, { allow: [] })).toEqual({ egress: { mode: "allowlist", allow: [] } });
  expect(toDefaults(d, { hostId: "h_build", nested: false })).toEqual({ host: "h_build", nested: false });
});

test("it says where a value comes from", () => {
  const say = { project: "storefront", app: "The harness picks", under: "Opus" };
  expect(origin({ from: "app" }, "agent", say)).toBe("The harness picks");
  expect(origin({ from: "project" }, "agent", say)).toBe("From storefront");
  expect(origin({ from: "project" }, "project", say)).toBe("");
  expect(origin({ from: "agent" }, "agent", say)).toBe("Only this agent. storefront has Opus");
  expect(origin({ from: "agent" }, "agent", { ...say, last: true })).toBe("As last time. storefront has Opus");
});

test("allowed hosts, however they are written", () => {
  expect(hostsIn(" api.example.com, *.example.org\n\ndb.example.com:5432 ")).toEqual(["api.example.com", "*.example.org", "db.example.com:5432"]);
});

test("a balance has its own words and a plan with no figures is unknown", () => {
  const balance = app.usage.find((u) => u.provider === "openrouter")!;
  expect(usageLook(balance)).toEqual({ tone: "ready", label: "Balance only" });
  expect(usageLook({ ...balance, windows: [] })).toEqual({ tone: "unknown", label: "Nothing known" });
});
