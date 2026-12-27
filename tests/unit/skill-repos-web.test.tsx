/** Fetching a default skill repository again from the window, and what is said when that fails. */

import { beforeEach, expect, test } from "bun:test";
import { demoState } from "../../src/demo/state.ts";
import { fetchFailed } from "../../src/shared/default-repos.ts";
import type { AppState } from "../../src/shared/types.ts";
import { openPage } from "./fake-page.ts";
import { standIn } from "./fake-store.ts";

let state: AppState;
let answer: () => Promise<unknown>;
const calls: [string, unknown][] = [];
const said: string[] = [];
standIn({
  useApp: () => state,
  rpc: (method: string, params: unknown) => { calls.push([method, params]); return answer(); },
  message: (err: Error) => err.message,
  attempt: async (job: () => Promise<unknown>) => {
    try {
      return { ok: true, value: await job() };
    } catch (err) {
      said.push((err as Error).message);
      return { ok: false };
    }
  },
});
const page = openPage();
const { SkillRepositories } = await import("../../src/web/skill-repos.tsx");

beforeEach(() => { state = demoState(); calls.length = 0; said.length = 0; });
const waiting = () => state.skillRepos.find((r) => r.waiting)!;

for (const button of ["Try again", "Fetch now"]) test(`"${button}" says what went wrong, unless the entry does`, async () => {
  // With "Try again" the entry still has the problem of an earlier try, which is no answer to this one.
  if (button === "Fetch now") waiting().waiting = {};
  const { id } = waiting();
  await page.show(() => <SkillRepositories />);
  const press = async (job: () => Promise<unknown>) => { answer = job; await page.click(page.button(button)); return said.splice(0); };
  const fail = (why: string) => () => Promise.reject(new Error(why));
  for (const why of ["Mindhead's server doesn't answer", `Mindhead stopped before ${id} was fetched`]) expect(await press(fail(why))).toEqual([why]);
  expect(await press(fail(fetchFailed(id) + "Could not resolve host: github.com"))).toEqual([]);
  expect(await press(async () => ({ added: [], changed: [], gone: [] }))).toEqual([]);
  expect(calls).toEqual(Array(4).fill(["skill.repo.update", { id }]));
});
