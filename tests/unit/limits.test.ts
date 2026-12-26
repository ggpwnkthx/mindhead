/** What Claude Code tells its status line, on its way out of the workspace. */

import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { harness } from "../../src/core/harnesses.ts";
import { Supervisor } from "../../src/guest/supervisor.ts";

const T0 = 1_798_255_641_000;
/** The parts that count of what 2.1.358 gave a status line for real. */
const input = (n: number, five = 2, more: object = {}) => ({
  session_id: "s1", version: "2.1.358", cost: { total_api_duration_ms: 45_135 },
  context_window: { current_usage: { input_tokens: 2, output_tokens: n, cache_creation_input_tokens: 4445, cache_read_input_tokens: 126_598 } },
  rate_limits: { five_hour: { used_percentage: five, resets_at: 1_798_269_600 }, seven_day: { used_percentage: 3, resets_at: 1_798_808_400 } },
  ...more,
});

let s: Supervisor;
let told: { event: string; data: any }[];
const status = (data: unknown) => s.request({} as never, "hook", { source: "claude-status", data });
const hello = async () => ((await s.request({} as never, "hello", {})) as any).limits;

beforeEach(() => {
  setSystemTime(T0);
  told = [];
  s = new Supervisor({ id: "w1", name: "api", seed: {} });
  (s as any).broadcast = (event: string, data: unknown) => told.push({ event, data });
});
afterEach(() => { setSystemTime(); });

test("the limits are passed on when an answer changed them, not when the screen is drawn again", async () => {
  // Before the first answer there are none.
  await status(input(0, 2, { rate_limits: undefined }));
  expect([told, await hello()]).toEqual([[], undefined]);
  await status(input(1));
  expect(told).toEqual([{ event: "limits", data: { limits: input(1).rate_limits, age: 0 } }]);
  await status(input(1));
  // Claude Code leaves a window out once it is over, without having heard anything new.
  await status(input(1, 2, { rate_limits: { seven_day: input(1).rate_limits.seven_day } }));
  // After /clear or /compact, the numbers are still those of the last answer.
  await status(input(1, 9, { context_window: { current_usage: null } }));
  // Another answer, with the same numbers.
  await status(input(2));
  expect(told).toHaveLength(1);
  await status(input(3, 4));
  expect(told.map((t) => t.data.limits.five_hour.used_percentage)).toEqual([2, 4]);
  // That they still hold is worth saying now and then.
  setSystemTime(T0 + 60_000);
  await status(input(3, 4));
  expect(told).toHaveLength(2);
  await status(input(4, 4));
  expect(told).toHaveLength(3);
});

test("a controller that comes later hears what was told, and how long ago", async () => {
  await status(input(1));
  setSystemTime(T0 + 5000);
  expect(await hello()).toEqual({ limits: input(1).rate_limits, age: 5000 });
});

test("anything else in there is let be", async () => {
  for (const data of [undefined, null, 7, "x", [], { rate_limits: 5 }, { rate_limits: null }]) await status(data);
  expect(told).toEqual([]);
});

test("the command says nothing and doesn't fail, whatever it is given", async () => {
  const { args } = harness("claude");
  const { statusLine } = JSON.parse(args[args.indexOf("--settings") + 1]!);
  expect(statusLine.type).toBe("command");
  const [bin, ...command] = statusLine.command.split(" ");
  expect(bin).toBe("/opt/mindhead/bin/mindhead");
  expect(command).toEqual(["hook", "claude-status"]);
  const run = async (stdin: string) => {
    const p = Bun.spawn([process.execPath, `${import.meta.dir}/../../src/guest/main.ts`, ...command], { stdin: new Blob([stdin]), stdout: "pipe", stderr: "pipe" });
    return [await p.exited, await new Response(p.stdout).text(), await new Response(p.stderr).text()];
  };
  for (const result of await Promise.all(["", "not json", "{}"].map(run))) expect(result).toEqual([0, "", ""]);
});
