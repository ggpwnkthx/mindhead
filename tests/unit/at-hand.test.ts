import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import type { AppState, Workspace } from "../../src/shared/types.ts";
import { AT_HAND, atHand, morePinned } from "../../src/web/organize.ts";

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

test("nine pins don't push out who needs somebody, and those without a place are counted", () => {
  const app = demoState();
  const email = app.workspaces.find((w) => w.id === "w_email")!;
  // Nine that need nobody, pinned one after the other from the end of the list.
  const quiet = app.workspaces.filter((w) => !w.archivedAt && w !== email).slice(-9).toReversed();
  quiet.forEach((w, i) => Object.assign(w, { pinnedAt: i + 1, state: "running", agent: { state: "working", since: 1 } }));
  const only = { ...app, inbox: [], workspaces: app.workspaces.filter((w) => w === email || quiet.includes(w)) };
  const shown = atHand(only, {});
  expect(shown).toHaveLength(AT_HAND);
  expect(ids(shown)).toContain("w_email");
  // The others are those that were pinned first.
  expect(ids(shown)).toEqual(inServerOrder(only, ["w_email", ...ids(quiet.slice(0, 7))]));
  expect(morePinned(only, shown)).toBe(2);
  // Whoever is open has a place all the same.
  expect(at(only, quiet[8]!.id)).toEqual(inServerOrder(only, ["w_email", quiet[8]!.id, ...ids(quiet.slice(0, 6))]));
  // One that is put away is no longer among them.
  quiet[8]!.archivedAt = 5;
  expect(morePinned(only, atHand(only, {}))).toBe(1);
});
