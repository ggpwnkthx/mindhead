import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { demoState } from "../../src/demo/state.ts";
import type { AppState } from "../../src/shared/types.ts";
import { standIn } from "./fake-store.ts";

let state: AppState = demoState();
standIn({ useApp: () => state });

const { AgentRows, CrewRows, startWords } = await import("../../src/web/agent-settings.tsx");
const { startOf } = await import("../../src/web/levels.ts");

const shop = () => state.projects.find((p) => p.id === "p_shop")!;
const text = (html: string) => html.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const labels = (html: string) => [...html.matchAll(/class="set-row"><div><b>(.*?)<\/b>/g)].map((m) => m[1]!);
const rows = (at: "project" | "agent", own = {}, last = {}) => renderToStaticMarkup(<AgentRows project={shop()} at={at} start={startOf(state, shop(), own)} last={last} compare={at === "agent"} onChange={() => {}} />);

test("the project's settings and the box for a new agent have the same rows in the same order", () => {
  state = demoState();
  expect(labels(rows("project"))).toEqual(["Harness", "Model", "Host", "Network", "Allowed hosts", "Containers", "Virtual machines"]);
  expect(labels(rows("agent"))).toEqual(labels(rows("project")));
});

test("app < project < agent: each row says which one it has its value from", () => {
  state = demoState();
  // Nobody said anything about the model, so the harness decides, on both levels.
  expect(text(rows("project"))).toContain("Nobody picked one, so the harness does");
  expect(text(rows("agent"))).toContain("Nobody picked one, so the harness does");
  shop().defaults.model = "opus";
  expect(text(rows("project"))).not.toContain("Nobody picked one");
  const inherited = rows("agent");
  expect(inherited).toContain('href="#/p/p_shop/settings/model"');
  expect(text(inherited)).toContain("Model From storefront");
  expect(text(inherited)).not.toContain("Only this agent");
  const own = text(rows("agent", { models: { claude: "haiku" } }));
  expect(own).toContain("Model Only this agent. storefront has Opus Use the project's");
  expect(own).toContain("Host From storefront");
  // A project's own page has no level above that a row could go back to.
  expect(rows("project")).not.toContain("Use the project");
  expect(text(rows("agent", { harnesses: ["codex"] }, { harnesses: ["codex"] }))).toContain("As last time. storefront has Claude Code");
});

test("the line in the box marks what isn't the project's", () => {
  state = demoState();
  const own = (o = {}) => startWords(state, shop(), startOf(state, shop(), o)).filter((w) => w.own).map((w) => w.text);
  expect(own()).toEqual([]);
  expect(own({ harnesses: ["claude", "codex"], mode: "open", nested: false })).toEqual(["Claude Code +1", "open network", "no containers"]);
});

test("virtual machine settings show each mode and link to the project's choice", () => {
  state = demoState();
  const projectRow = () => text(rows("project"));
  expect(projectRow()).toContain("Virtual machines Run QEMU in this workspace. Off");
  shop().defaults.vms = "emulated";
  expect(projectRow()).toContain("Virtual machines Run QEMU in this workspace. Emulated");
  expect(rows("agent")).toContain('href="#/p/p_shop/settings/vms"');
  expect(text(rows("agent"))).toContain("Virtual machines Run QEMU in this workspace. From storefront Emulated");
  const own = text(rows("agent", { vms: "kvm" }));
  expect(own).toContain("KVM exposes the host kernel’s virtualization interface to this agent.");
  expect(own).toContain("Only this agent. storefront has emulated virtual machines Use the project's With KVM");
});

test("a KVM choice explains the fallback on a host without the device", () => {
  state = demoState();
  const own = { vms: "kvm", hostId: "h_test" } as const;
  const shown = text(rows("agent", own));
  expect(shown).toContain("Not on this host: /dev/kvm is missing. The agent’s machines will be emulated.");
  expect(shown).toContain("With KVM");
  expect(startWords(state, shop(), startOf(state, shop(), own)).at(-1)).toEqual({ text: "emulated virtual machines", own: true });
  shop().defaults.vms = "kvm";
  shop().defaults.host = "h_test";
  expect(text(rows("project"))).toContain("Not on this host: /dev/kvm is missing.");
  expect(text(rows("agent", { vms: "emulated" }))).not.toContain("Not on this host");
});

test("an orchestrator's choices say when they are the same as for new agents", () => {
  state = demoState();
  const crew = () => text(renderToStaticMarkup(<CrewRows project={shop()} />));
  expect(crew()).toContain("Its agents may use It picks one for each task. Use the same as for new agents");
  shop().orchestrator = undefined;
  expect(crew()).toContain("Its agents may use The same as for new agents.");
  expect(crew()).not.toContain("Use the same as for new agents");
});

test("the starts before a pause show as they are, also a number that isn't on offer", () => {
  state = demoState();
  const shown = (startLimit?: number) => { shop().orchestrator = { ...shop().orchestrator, startLimit }; return text(renderToStaticMarkup(<CrewRows project={shop()} />)); };
  for (const [limit, words] of [[undefined, "30 starts"], [0, "No limit"], [100, "100 starts"], [45, "45 starts"], [1, "1 start"]] as const) expect(shown(limit)).toContain(`Starts before a pause Then Mindhead waits until you let it go on ${words} `);
});

test("the model of an orchestrator's agents is the one they start with, not one they aren't allowed", () => {
  state = demoState();
  const shown = (crew: object, choices: object) => {
    shop().orchestrator = { ...shop().orchestrator, harnesses: ["opencode"], models: {}, ...crew };
    state.models = { ...state.models, p_shop: { ...state.models.p_shop, opencode: { list: [{ id: "x/settled", name: "Settled", of: "X" }, { id: "x/allowed", name: "Allowed", of: "X" }], usual: "x/settled", ...choices } } };
    return /aria-label="Their models: ([^"]*)"/.exec(renderToStaticMarkup(<CrewRows project={shop()} />))![1];
  };
  expect(shown({}, { crew: { model: "x/settled", without: "x/settled" } })).toBe("Settled");
  expect(shown({ allowedModels: { opencode: ["x/allowed"] } }, { crew: { model: "x/allowed", without: "x/allowed" } })).toBe("Allowed");
  expect(shown({ models: { opencode: "x/settled" }, allowedModels: { opencode: ["x/allowed"] } }, { crew: { model: "x/allowed", without: "x/allowed" } })).toBe("Allowed");
  expect(shown({}, { usual: undefined, crew: {} })).toBe("Default model");
});
