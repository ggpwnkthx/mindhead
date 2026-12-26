import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { finishedLead } from "../../src/web/attention.ts";
import { standIn } from "./fake-store.ts";

let state = demoState();
standIn({ useApp: () => state });

const server = "../../node_modules/react-dom/server.js";
const { renderToStaticMarkup: render } = (await import(server)) as typeof import("react-dom/server");
const { projectRemoval, RemoveProjectDialog, ResetLeadButton, ResetLeadDialog } = await import("../../src/web/dialogs.tsx");
const { EntryView } = await import("../../src/web/needs.tsx");

const shop = () => state.projects.find((p) => p.id === "p_shop")!;
const lead = (id = "w_lead") => state.workspaces.find((w) => w.id === id)!;
const close = () => {};

test("removing a project counts only its own workspaces, including archived ones", () => {
  state = demoState();
  expect(projectRemoval("p_shop", state.workspaces)).toEqual({ agents: 8, archived: 1, orchestrator: true, hasWorkspaces: true });
  expect(projectRemoval("p_shop", state.workspaces.filter((w) => w.archivedAt)).hasWorkspaces).toBe(true);
  expect(projectRemoval("p_shop", [lead()]).hasWorkspaces).toBe(true);
  const withAgents = render(<RemoveProjectDialog project={shop()} onClose={close} />);
  expect(withAgents).toContain("8 agents, 1 archived workspace, an orchestrator.");
  expect(withAgents).toContain("Type the project name to confirm");
  expect(withAgents).toMatch(/class="btn danger project-confirm" disabled=""[^>]*>Remove/);

  state.workspaces = [];
  const withoutAgents = render(<RemoveProjectDialog project={shop()} onClose={close} />);
  expect(withoutAgents).toContain("0 agents, 0 archived workspaces, no orchestrator.");
  expect(withoutAgents).not.toContain("Type the project name");
  expect(withoutAgents).toMatch(/class="btn danger project-confirm" aria-busy="false">Remove/);
});

test("start afresh shows the shared busy reason and names the saved ref in its confirmation", () => {
  state = demoState();
  const busy = render(<ResetLeadButton w={lead()} />);
  expect(busy).toContain('aria-disabled="true"');
  expect(busy).toContain("8 tasks are still open");

  const idle = lead("w_fw_lead");
  expect(render(<ResetLeadButton w={idle} />)).not.toContain("aria-disabled");
  expect(render(<ResetLeadDialog w={idle} onClose={close} />)).toContain("refs/mindhead/w_fw_lead/snapshot");
});

test("a finished entry offers start afresh only for a clean orchestrator with no unfinished work", () => {
  state = demoState();
  const w = lead("w_fw_lead");
  const entry = () => render(<EntryView entry={{ key: `done:${w.id}`, kind: "done", w, at: w.agent.since }} whose />);
  expect(entry()).toContain("Start afresh");

  const changes = w.changes!;
  w.changes = { ...changes, ahead: 1 };
  expect(entry()).not.toContain("Start afresh");
  w.changes = { ...changes, dirty: true };
  expect(finishedLead(state, w)).toBe(false);
  w.changes = undefined;
  expect(finishedLead(state, w)).toBe(false);
  w.changes = changes;
  state.tasks.push({ ...state.tasks[0]!, projectId: w.projectId, state: "failed" });
  expect(finishedLead(state, w)).toBe(false);
  state.tasks.at(-1)!.state = "done";
  expect(finishedLead(state, w)).toBe(true);
  state.inbox.push({ id: "question", workspaceId: w.id, kind: "ask", to: "user", body: "Ready?", at: 1 });
  expect(finishedLead(state, w)).toBe(false);
});
