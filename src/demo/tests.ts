/**
 * Test runs to look at: every state the tests tab has. w_checkout fails in two
 * files and has a flaky test, w_search_codex is at it, w_inventory passed,
 * w_metrics printed nothing that can be read, w_dark ran out of time, w_flaky
 * is stopped. w_docs never ran, and w_sensor has no command to guess.
 */

import { testDiff } from "../guest/tests.ts";
import { emptyTotals, type TestCase, type TestCommand, type TestRun } from "../shared/tests.ts";

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

const pass = (file: string, suite: string, name: string, durationMs = 4): TestCase => ({ file, suite, name, state: "passed", durationMs });
const fail = (file: string, suite: string, name: string, line: number, message: string): TestCase => ({ file, suite, name, state: "failed", durationMs: 12, message, location: { file, line } });

const EMPTY = "error: expect(received).toBe(expected)\n\nExpected: 0\nReceived: undefined";
const PAY = 'error: expect(received).toContain(expected)\n\nExpected to contain: "Pay 14.00"\nReceived: "<button>Pay NaN</button>"';

function checkout(failing: { empty?: boolean; pay?: boolean; email?: boolean; merge?: boolean }): TestCase[] {
  const cart = "src/cart/cart.ts";
  const form = "src/checkout/form.ts";
  return [
    failing.empty ? fail(cart, "Cart", "an empty cart costs nothing", 17, EMPTY) : pass(cart, "Cart", "an empty cart costs nothing"),
    failing.merge ? fail(cart, "Cart", "adding the same product twice makes one line", 11, "error: expect(received).toHaveLength(expected)\n\nExpected length: 1\nReceived length: 2") : pass(cart, "Cart", "adding the same product twice makes one line"),
    pass(cart, "Cart", "counts every piece"),
    failing.pay ? fail(form, "checkout form", "shows what there is to pay", 8, PAY) : pass(form, "checkout form", "shows what there is to pay", 31),
    failing.email ? fail(form, "checkout form", "does not let anyone pay before the email address is one that a receipt could actually be sent to", 6, "error: Timed out after 5000 ms waiting for the button to be enabled") : pass(form, "checkout form", "does not let anyone pay before the email address is one that a receipt could actually be sent to", 640),
    pass(form, "checkout form", "asks for an address"),
    { file: form, suite: "checkout form", name: "remembers the address", state: "skipped" },
  ];
}

export const DEMO_TEST_TIME = 3200;

function demoOutput(cases: TestCase[], totals: TestRun["totals"]): string {
  return [...cases.map((c) => `${c.state === "failed" ? "✗" : c.state === "skipped" ? "»" : "✓"} ${c.suite ? `${c.suite} > ` : ""}${c.name}`), "", `${totals.passed} pass`, `${totals.failed} fail`].join("\n");
}

/** Make one failed test pass and one passing test fail, where the earlier run has those cases. */
export function demoTestResult(run: TestRun, previous?: TestRun): TestRun {
  const before = previous?.cases ?? [];
  const fixed = before.find((c) => c.state === "failed");
  const broken = before.find((c) => c.state === "passed");
  const cases = before.length ? before.map((c): TestCase => {
    if (c === fixed) return { ...c, state: "passed", location: undefined, message: undefined, output: undefined };
    if (c === broken) return { ...c, state: "failed", message: "Expected one result, received two." };
    return c;
  }) : [{ name: "starts", state: "passed" } satisfies TestCase];
  if (!broken) cases.push({ name: "returns one result", state: "failed", message: "Expected one result, received two." });
  const totals = emptyTotals();
  for (const c of cases) totals[c.state]++;
  const result: TestRun = {
    ...run, cases, totals, countsKnown: true, framework: previous?.framework,
    state: totals.failed ? "failed" : "passed", exitCode: totals.failed ? 1 : 0,
    durationMs: Date.now() - run.at, output: demoOutput(cases, totals),
  };
  result.diff = testDiff(result, previous);
  return result;
}

export function demoTests(now = Date.now()): Record<string, TestRun[]> {
  const run = (id: string, ago: number, r: Partial<TestRun> & Pick<TestRun, "state" | "command">): TestRun => {
    const cases = r.cases ?? [];
    const totals = emptyTotals();
    for (const c of cases) totals[c.state]++;
    return { id, at: now - ago, by: "person", durationMs: DEMO_TEST_TIME, totals, countsKnown: true, framework: "bun", output: "", truncated: false, diff: { newlyFailing: [], fixed: [] }, ...r, cases };
  };
  const bun = (id: string, ago: number, failing: Parameters<typeof checkout>[0], by: TestRun["by"] = "agent") => {
    const cases = checkout(failing);
    const failed = cases.filter((c) => c.state === "failed");
    return run(id, ago, {
      command: "bun run test", guessed: true, by, cases, state: failed.length ? "failed" : "passed", exitCode: failed.length ? 1 : 0,
      output: ["bun test v1.2", "", ...cases.map((c) => `${c.state === "failed" ? "✗" : c.state === "skipped" ? "»" : "✓"} ${c.suite} > ${c.name}`), "", `${cases.length - failed.length - 1} pass`, `${failed.length} fail`].join("\n"),
    });
  };
  const search = [pass("src/search/search.test.ts", "search", "ranks a name that starts with the query first"), pass("src/search/search.test.ts", "search", "finds by a tag")];
  const sync = [pass("src/inventory/sync.test.ts", "syncStock", "reports what is out of stock"), pass("src/inventory/sync.test.ts", "syncStock", "says nothing when all is there")];
  const orders = (ok: boolean): TestCase[] => [ok ? pass("orders_test.go", "atlas", "TestListOrders", 20) : fail("orders_test.go", "atlas", "TestListOrders", 6, "orders_test.go:6: got 9 orders, want 10"), pass("orders_test.go", "atlas", "TestCreateOrder")];
  const go = (id: string, ago: number, ok: boolean) => run(id, ago, { command: "go test ./...", framework: "go", cases: orders(ok), state: ok ? "passed" : "failed", exitCode: ok ? 0 : 1, output: ok ? "ok  \tatlas\t0.41s\n" : "--- FAIL: TestListOrders\nFAIL\tatlas\t0.39s\n" });

  const histories: Record<string, TestRun[]> = {
    w_checkout: [
      bun("tr_c5", 2 * MIN, { empty: true, pay: true, email: true }),
      bun("tr_c4", 14 * MIN, { merge: true }, "person"),
      bun("tr_c3", 31 * MIN, { email: true }),
      bun("tr_c2", 52 * MIN, {}),
      bun("tr_c1", HOUR, { email: true }, "person"),
    ],
    w_search_codex: [
      run("tr_s2", 25 * SEC, { command: "bun run test", state: "running", by: "person", durationMs: undefined, countsKnown: undefined }),
      run("tr_s1", 9 * MIN, { command: "bun run test", state: "passed", exitCode: 0, by: "agent", cases: search, output: "2 pass\n0 fail\n" }),
    ],
    w_inventory: [run("tr_i1", 19 * MIN, { command: "bun run test", state: "passed", exitCode: 0, by: "agent", cases: sync, output: "2 pass\n0 fail\n" })],
    w_metrics: [run("tr_m1", 6 * MIN, { command: "go test ./...", framework: undefined, state: "failed", exitCode: 2, countsKnown: false, output: "# atlas\n./main.go:14:29: undefined: promhttp\nFAIL\tatlas [build failed]\n" })],
    w_dark: [run("tr_d1", 40 * MIN, { command: "bun run test", state: "errored", durationMs: 10 * MIN, countsKnown: false, message: "Test run timed out", output: "bun test v1.2\n\nwaiting for http://localhost:5173 …\n" })],
    w_flaky: [go("tr_f4", 26 * HOUR, false), go("tr_f3", 27 * HOUR, true), go("tr_f2", 28 * HOUR, false), go("tr_f1", 29 * HOUR, true)],
  };
  // What changed since the run before, as the workspace itself works it out.
  for (const runs of Object.values(histories)) for (const [i, r] of runs.entries()) r.diff = testDiff(r, runs.slice(i + 1).find((old) => old.state === "passed" || old.state === "failed"));
  return histories;
}

/** What `tests.list` says of a project without a command of its own. */
export const DEMO_GUESSES: Record<string, TestCommand | undefined> = {
  p_shop: { command: "bun run test", guessed: true },
  p_atlas: { command: "go test ./...", guessed: true },
};
