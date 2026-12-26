import { expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { after, type Entry, inboxOf } from "../../src/web/inbox.ts";

const app = demoState();
const { needs, finished } = inboxOf(app, {});
const names = (entries: Entry[]) => entries.map((e) => (e.kind === "login" ? e.login.name : e.kind === "host" ? e.host.name : e.w.name));

test("the demo has six things that need a person: what can be answered first, what went wrong after it", () => {
  expect(needs.map((e) => (e.kind === "need" ? `${e.need.kind} ${e.w.id}` : e.kind))).toEqual(["question w_dark", "publish w_pagination", "signIn w_auth", "failed w_email", "login", "host"]);
  expect(names(needs)).toEqual(["dark-mode", "order-pagination", "token-auth", "email-receipts", "OpenAI", "build-server"]);
  const host = needs.at(-1)!;
  expect(host.kind === "host" && host.agents).toBe(1);
});

test("each has a key that stays the same, and none has another's", () => {
  const keys = [...needs, ...finished].map((e) => e.key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(needs[0]!.key).toBe("i_dark");
  expect([...inboxOf(structuredClone(app), {}).needs].map((e) => e.key)).toEqual(needs.map((e) => e.key));
});

test("what has finished is a list of its own, the newest first, and each agent is in it once", () => {
  expect(finished.length).toBeGreaterThan(0);
  expect(finished.every((e) => e.kind === "report" || e.kind === "done")).toBe(true);
  const at = finished.map((e) => ("at" in e ? e.at : 0));
  expect(at).toEqual(at.toSorted((a, b) => b - a));
  expect(new Set(names(finished)).size).toBe(finished.length);
  // Seen, it is no news any more. A report stays until somebody has dealt with it.
  const seen = Object.fromEntries(app.workspaces.map((w) => [w.id, Date.now() + 1000]));
  expect(inboxOf(app, seen).finished.every((e) => e.kind === "report")).toBe(true);
  expect(inboxOf(app, seen).needs).toHaveLength(6);
});

test("one that is put away is in neither list, and a host that nobody is on doesn't matter", () => {
  const next = structuredClone(app);
  next.workspaces.find((w) => w.id === "w_dark")!.archivedAt = 1;
  next.workspaces = next.workspaces.filter((w) => w.hostId !== "h_build");
  expect(names(inboxOf(next, {}).needs)).toEqual(["order-pagination", "token-auth", "email-receipts", "OpenAI"]);
});

test("the next one, and after the last the first again", () => {
  for (const [i, e] of needs.entries()) expect(after(needs, e.key)).toBe(needs[(i + 1) % needs.length]);
  expect(after(needs, needs.at(-1)!.key)).toBe(needs[0]);
  // Gone, or none yet: the first.
  expect(after(needs, "gone")).toBe(needs[0]);
  expect(after(needs, undefined)).toBe(needs[0]);
  expect(after([], "gone")).toBeUndefined();
  expect(after(needs.slice(0, 1), needs[0]!.key)).toBe(needs[0]);
});
