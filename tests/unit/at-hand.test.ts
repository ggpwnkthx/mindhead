import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, Workspace } from "../../src/shared/types.ts";
import { AT_HAND, atHand } from "../../src/web/organize.ts";

const ids = (list: Workspace[]) => list.map((w) => w.id);
const at = (app: AppState, here?: string) => ids(atHand(app, {}, here));
/** Those of the list, in the order the server has them. */
const inServerOrder = (app: AppState, list: string[]) => ids(app.workspaces).filter((id) => list.includes(id));

test("never more than eight, however many are pinned or at work", () => {
  const app = demoState();
  expect(at(app).length).toBeLessThanOrEqual(AT_HAND);
  for (const w of app.workspaces) w.pinnedAt = 1;
  expect(at(app)).toHaveLength(AT_HAND);
  const last = app.workspaces.at(-1)!;
  // The one that is open is among them, whatever else there is.
  expect(at(app, last.id)).toContain(last.id);
  expect(at(app, last.id)).toHaveLength(AT_HAND);
});

test("the server's order, and a row doesn't move when a state changes", () => {
  const app = demoState();
  const before = at(app);
  expect(before).toEqual(inServerOrder(app, before));
  // One that was at work now waits for an answer, which puts it first in line for a place but not higher up.
  const working = app.workspaces.filter((w) => before.includes(w.id) && w.agent.state === "working").at(-1)!;
  working.agent = { state: "waiting", since: Date.now() };
  const after = at(app);
  expect(after).toContain(working.id);
  expect(after).toEqual(inServerOrder(app, after));
  expect(before.filter((id) => after.includes(id))).toEqual(after.filter((id) => before.includes(id)));
});

test("an archived one only while it is open", () => {
  const app = demoState();
  const w = app.workspaces[0]!;
  w.pinnedAt = 1;
  w.archivedAt = 2;
  expect(at(app)).not.toContain(w.id);
  expect(at(app, w.id)).toContain(w.id);
});

test("who needs somebody has a place before who is only at work", () => {
  const app = demoState();
  const needy = at({ ...app, workspaces: app.workspaces.filter((w) => w.id === "w_dark" || w.id === "w_email") });
  expect(needy).toEqual(inServerOrder(app, ["w_dark", "w_email"]));
  for (const id of needy) expect(at(app)).toContain(id);
});
