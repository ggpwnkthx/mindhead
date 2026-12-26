import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Controller } from "../../src/core/controller.ts";
import { createApi } from "../../src/server/api.ts";
import { cleanOutput, GoEvents, isTestCommand, PARSE_LIMIT, parseTestOutput, readGoJSON, readJUnit, readTAP } from "../../src/guest/test-results.ts";
import { guessTestCommand, hookTest, TestRuns } from "../../src/guest/tests.ts";
import { tempDir } from "../home.ts";
import { TEST_CASE_LIMIT, TEST_HISTORY, TEST_OUTPUT_LIMIT, testRunFrom, type TestRun } from "../../src/shared/tests.ts";

const fixture = (name: string) => readFileSync(new URL(`../fixtures/test-runners/${name}`, import.meta.url), "utf8");
const dirs: string[] = [];
function folder(executable = false) {
  const dir = executable ? mkdtempSync(join(tmpdir(), "test-results-")) : tempDir("test-results-");
  dirs.push(dir);
  return dir;
}
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

for (const [framework, command, failed] of [
  ["bun", "bun test", "rejects a duplicate"],
  ["jest", "npm run test", "rejects a duplicate"],
  ["vitest", "pnpm exec vitest run", "rejects a duplicate"],
  ["pytest", "python -m pytest", "test_rejects_duplicate"],
  ["go", "go test -v ./...", "TestRejectsDuplicate"],
  ["cargo", "cargo test", "rejects_duplicate"],
  ["mocha", "npx mocha", "rejects a duplicate"],
]) {
  test(`${framework} text reports totals and failures, including skips and a crash`, () => {
    const result = parseTestOutput(fixture(`${framework}.failed.txt`), command!);
    expect(result?.framework).toBe(framework as TestRun["framework"]);
    expect(result?.totals).toEqual({ passed: 1, failed: 1, skipped: 1 });
    expect(result?.errored ?? false).toBe(false);
    const failure = result?.cases.find((c) => c.state === "failed");
    expect(failure?.name).toBe(failed!);
    expect(failure?.message).toContain("Expected duplicate to be rejected");
    expect(failure?.location?.line).toBeGreaterThan(0);
    const crash = parseTestOutput(fixture(`${framework}.crash.txt`), command!);
    expect(crash?.errored).toBe(true);
    expect(crash?.totals.passed).toBe(0);
  });
}

// A run where all is well has less to go by: no failure names the runner or shows that tests ran.
for (const [what, command, output] of [
  ["Mocha", "npx mocha", "  ✔ saves\n  ✔ loads\n  - waits\n\n  2 passing (1ms)\n  1 pending\n"],
  ["Cargo with doc tests", "cargo test", "test saves ... ok\ntest loads ... ok\ntest waits ... ignored\ntest result: ok. 2 passed; 0 failed; 1 ignored; 0 measured\n\n   Doc-tests inventory\n\ntest result: ok. 0 passed; 0 failed; 0 ignored; 0 measured\n"],
  // Without the "ok" line of a package, only the tests themselves show what this is.
  ["Go", "go test -v", "--- PASS: TestSaves (0.00s)\n--- PASS: TestLoads (0.00s)\n--- SKIP: TestWaits (0.00s)\nPASS\n"],
  ["Go JSON", "go test -json ./...", ["pass Saves", "pass Loads", "skip Waits"].map((t) => { const [Action, Test] = t.split(" "); return JSON.stringify({ Action, Package: "inventory", Test }); }).join("\n")],
  // Neither names a test when it is brief, so there is only the summary.
  ["brief pytest", "pytest -q", "..s                                    [100%]\n2 passed, 1 skipped in 0.01s\n"],
  ["brief Vitest", "vitest run", " ✓ inventory.test.js (3 tests | 1 skipped) 2ms\n\n Test Files  1 passed (1)\n      Tests  2 passed | 1 skipped (3)\n"],
]) {
  test(`a passing ${what} run is counted`, () => {
    const result = parseTestOutput(output!, command!);
    expect(result?.totals).toEqual({ passed: 2, failed: 0, skipped: 1 });
    expect(result?.errored ?? false).toBe(false);
  });
}

test("a Go package that passes without naming its tests is marked as incomplete", () => {
  expect(parseTestOutput("ok  \texample.com/inventory\t0.004s\n", "go test ./...")?.incomplete).toBe(true);
});

test("reads a real pytest JUnit report, including escaped details", () => {
  const report = fixture("report.xml");
  const parsed = readJUnit(report);
  expect(parsed?.totals).toEqual({ passed: 1, failed: 1, skipped: 1 });
  expect(parsed?.cases[1]).toMatchObject({
    suite: "test_inventory", name: "test_rejects_duplicate", durationMs: 0,
    location: { file: "test_inventory.py", line: 7 },
    message: "AssertionError: Expected duplicate to be rejected\nassert False",
  });
  expect(readJUnit(report.slice(0, -20))).toBeUndefined();
  expect(readJUnit('<!DOCTYPE x [<!ENTITY y SYSTEM "file:///etc/passwd">]><testsuite><testcase name="&y;" /></testsuite>')).toBeUndefined();
  expect(readJUnit('<testsuite><testcase name="A &gt; B" file="a.ts" line="3" time="0.012"><system-out><![CDATA[<b> output]]></system-out></testcase></testsuite>')?.cases[0]).toMatchObject({
    name: "A > B", durationMs: 12, location: { file: "a.ts", line: 3 }, output: "<b> output",
  });
});

test("Jest totals come from the summary or a JSON report without console output", () => {
  // A passing Jest run can have only the summary, without any case lines.
  const summary = "Test Suites: 1 passed, 1 total\nTests: 1 skipped, 2 passed, 3 total";
  expect(parseTestOutput(summary, "npm test")?.totals).toEqual({ passed: 2, failed: 0, skipped: 1 });
  const run = parseTestOutput("", "jest", fixture("report.json"));
  expect(run?.totals).toEqual({ passed: 1, failed: 1, skipped: 1 });
  expect(run?.cases[1]?.message).toContain("Expected duplicate to be rejected");
});

test("reads real TAP output and nested TAP diagnostics", () => {
  const tap = readTAP(fixture("report.tap"));
  expect(tap?.totals).toEqual({ passed: 1, failed: 1, skipped: 1 });
  expect(tap?.cases[1]?.message).toContain("Expected duplicate to be rejected");
  const nested = readTAP(`TAP version 13
# Subtest: inventory
    not ok 1 - refuses duplicates
      ---
      duration_ms: 12
      message: 'Already there'
      location: 'inventory.ts:8:1'
      ...
    ok 2 - archive # SKIP later
    1..2
not ok 1 - inventory
1..1
`);
  expect(nested?.totals).toEqual({ passed: 0, failed: 1, skipped: 1 });
  expect(nested?.cases[0]).toMatchObject({ suite: "inventory", name: "refuses duplicates", message: "Already there", durationMs: 12 });
  expect(readTAP("TAP version 13\nBail out! missing environment")?.errored).toBe(true);
});

test("a TAP suite that fails while its tests pass is a failure of its own", () => {
  // From Node's runner: one suite whose "after" hook throws, one test that throws after its subtest.
  const tap = readTAP(fixture("node.suite-failed.tap"));
  expect(tap?.totals).toEqual({ passed: 4, failed: 2, skipped: 0 });
  expect(tap?.cases.filter((c) => c.state === "failed")).toMatchObject([
    { name: "inventory", message: "Teardown left a lock behind", durationMs: 1, location: { file: "/workspace/inventory/inventory.test.js", line: 2 } },
    { name: "parent", message: "Parent broke after its child", location: { line: 3 } },
  ]);
  // In a suite that is in another one it is said once, and a failure that is only noted as still to do isn't one.
  const nestedFailure = readTAP(`TAP version 13
# Subtest: outer
    # Subtest: inner
        ok 1 - child
        1..1
    not ok 1 - inner
    1..1
not ok 1 - outer
1..1
`);
  expect(nestedFailure?.totals).toEqual({ passed: 1, failed: 1, skipped: 0 });
  expect(nestedFailure?.cases[1]).toMatchObject({ suite: "outer", name: "inner", state: "failed" });
  expect(readTAP("TAP version 13\n# Subtest: a\n    ok 1 - b\n    1..1\nnot ok 1 - a # TODO later\n1..1")?.totals).toEqual({ passed: 1, failed: 0, skipped: 0 });
});

test("a run that ended with an error is never passed, and counts that don't show why aren't given as the whole truth", async () => {
  const { cwd, runs, finished } = tracker();
  writeFileSync(join(cwd, "all-ok"), "TAP version 13\nok 1 - saves\n1..1\n");
  const failed = finished();
  runs.start("cat all-ok; exit 1");
  expect(await failed).toMatchObject({ state: "failed", exitCode: 1, countsKnown: false, totals: { passed: 1, failed: 0 } });
  writeFileSync(join(cwd, "one-bad"), fixture("node.suite-failed.tap"));
  // The other way around the failure counts as well: "|| true" doesn't mend a test.
  const hidden = finished();
  runs.start("cat one-bad; true");
  expect(await hidden).toMatchObject({ state: "failed", exitCode: 0, countsKnown: true, totals: { failed: 2 } });
});

test("reads the Go JSON event stream", () => {
  const failed = readGoJSON(fixture("go.failed.jsonl"));
  expect(failed?.totals).toEqual({ passed: 1, failed: 1, skipped: 1 });
  expect(failed?.cases[1]).toMatchObject({
    suite: "example.com/inventory", name: "TestRejectsDuplicate", state: "failed",
    message: "inventory_test.go:6: Expected duplicate to be rejected", location: { file: "inventory_test.go", line: 6 },
  });
  expect(readGoJSON(fixture("go.crash.jsonl"))?.errored).toBe(true);
  expect(readGoJSON('{"stuff":"unrelated"}')).toBeUndefined();
});

test("guesses a command from files in the worktree and labels it as a guess", () => {
  const dir = folder();
  expect(guessTestCommand(dir)).toBeUndefined();
  writeFileSync(join(dir, "Cargo.toml"), "");
  expect(guessTestCommand(dir)).toEqual({ command: "cargo test", guessed: true });
  writeFileSync(join(dir, "go.mod"), "");
  expect(guessTestCommand(dir)?.command).toBe("go test ./...");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ packageManager: "pnpm@10.0.0", scripts: { test: "vitest run" } }));
  expect(guessTestCommand(dir)?.command).toBe("pnpm run test");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ devDependencies: { vitest: "*" }, scripts: { test: 'echo "Error: no test specified" && exit 1' } }));
  expect(guessTestCommand(dir)?.command).toBe("npx --no-install vitest run");
  const python = folder();
  writeFileSync(join(python, "pyproject.toml"), "");
  writeFileSync(join(python, "uv.lock"), "");
  expect(guessTestCommand(python)?.command).toBe("uv run pytest");
});

function tracker(timeout = 3000, cwd = folder()) {
  const file = join(cwd, "state", "tests.json");
  let resolve: (run: TestRun) => void = () => {};
  const runs = new TestRuns(cwd, file, (run) => { if (run.state !== "running") resolve(run); }, timeout);
  const finished = () => new Promise<TestRun>((done) => { resolve = done; });
  return { cwd, file, runs, finished };
}

test("runs in the worktree, keeps a bounded output tail, and falls back to the exit code", async () => {
  const { cwd, file, runs, finished } = tracker();
  writeFileSync(join(cwd, "result"), "working tree\n");
  const done = finished();
  const run = runs.start(`head -c ${PARSE_LIMIT * 2} /dev/zero | tr '\\0' x; cat result; exit 3`);
  expect(run.state).toBe("running");
  expect(() => runs.start("true")).toThrow("already running");
  const result = await done;
  expect(result).toMatchObject({ id: run.id, state: "failed", truncated: true, by: "person" });
  expect(result.output.endsWith("working tree\n")).toBe(true);
  expect(result.output.length).toBe(TEST_OUTPUT_LIMIT);
  expect(new TestRuns(cwd, file, () => {}).known()).toEqual([result]);

  const success = finished();
  runs.start("printf done");
  expect(await success).toMatchObject({ state: "passed", output: "done" });
});

test("uses the Bun JUnit report for a direct run", async () => {
  const { cwd, runs, finished } = tracker();
  writeFileSync(join(cwd, "inventory.test.ts"), 'import { test } from "bun:test"; test("inventory", () => { throw new Error("Not enough stock"); });');
  const done = finished();
  runs.start("bun test");
  const result = await done;
  expect(result).toMatchObject({ framework: "bun", state: "failed", totals: { failed: 1 } });
  expect(result.cases[0]?.message).toContain("Not enough stock");
});

test("cancels a process group and kills a child that ignores SIGTERM", async () => {
  const { cwd, runs } = tracker();
  const run = runs.start(`mkfifo wait-for-input; bash -c 'trap "" TERM; echo $$ > child; read -r line <> wait-for-input' & wait`);
  let pid = 0;
  for (let i = 0; i < 2000 && !pid; i++) {
    await Bun.sleep(1);
    try { pid = Number(readFileSync(join(cwd, "child"), "utf8")); } catch { /* Still starting. */ }
  }
  expect(pid).toBeGreaterThan(0);
  expect(await runs.cancel(run.id)).toMatchObject({ state: "cancelled" });
  // The kill is sent; the process may take a moment to be gone.
  const alive = () => { try { return !/\) Z /.test(readFileSync(`/proc/${pid}/stat`, "utf8")); } catch { return false; } };
  for (let i = 0; i < 2000 && alive(); i++) await Bun.sleep(1);
  expect(alive()).toBe(false);
});

test("times out, records the reason, and permits another run", async () => {
  const { runs, finished } = tracker(100);
  const done = finished();
  runs.start("mkfifo wait-for-input; read -r line <> wait-for-input");
  expect(await done).toMatchObject({ state: "errored", message: "Test run timed out" });
  const next = finished();
  runs.start("true");
  expect(await next).toMatchObject({ state: "passed" });
});

test("reports interrupted saved runs after a supervisor restart", () => {
  const cwd = folder();
  const file = join(cwd, "tests.json");
  writeFileSync(file, JSON.stringify([{ id: "run", state: "running", by: "person", at: Date.now(), command: "bun test" }]));
  expect(new TestRuns(cwd, file, () => {}).known()[0]).toMatchObject({ state: "errored", message: "The workspace restarted during the test run" });
});

const hook = (output: string, tool_use_id: string, command = "bun test") => ({
  hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command },
  tool_response: { stdout: output, stderr: "", durationMs: 33 }, tool_use_id,
});

test("uses completed Claude Bash hooks and deduplicates tool calls", () => {
  const { runs } = tracker();
  const failed = hook(fixture("bun.failed.txt"), "a");
  expect(isTestCommand("cd /workspace && uv run pytest -q")).toBe(true);
  expect(isTestCommand('rg "bun test"')).toBe(false);
  expect(isTestCommand('echo "status; bun test"')).toBe(false);
  expect(hookTest("codex", failed)).toBeUndefined();
  expect(hookTest("claude", { ...failed, tool_response: {} })).toBeUndefined();
  expect(hookTest("claude", { ...failed, tool_response: { stdout: "started", backgroundTaskId: "task" } })).toBeUndefined();
  runs.observe("claude", failed);
  runs.observe("claude", failed);
  expect(runs.known()).toHaveLength(1);
  expect(runs.known()[0]).toMatchObject({ state: "failed", by: "agent", durationMs: 33 });
  const crash = { ...hook("", "b"), hook_event_name: "PostToolUseFailure", tool_response: undefined, error: fixture("bun.crash.txt") };
  runs.observe("claude", crash);
  expect(runs.known().some((run) => run.state === "errored")).toBe(true);
});

test("diff tracks new failures and tests known to have passed, even with the same name in two files", () => {
  const { runs } = tracker();
  const batch = (id: string, output: string) => runs.observe("claude", hook("bun test v1.4.5\n" + output, id));
  batch("a", "original.test.ts:\n(fail) saves\nother.test.ts:\n(pass) saves\n(skip) waits");
  batch("b", "original.test.ts:\n(pass) saves\nother.test.ts:\n(fail) saves\n(skip) waits");
  const run = runs.known().find((run) => run.diff.newlyFailing.length);
  expect(run?.diff).toMatchObject({ newlyFailing: [{ file: "other.test.ts", name: "saves" }], fixed: [{ file: "original.test.ts", name: "saves" }] });
  for (let i = 0; i < TEST_HISTORY + 2; i++) batch(`more-${i}`, "other.test.ts:\n(pass) saves");
  expect(runs.known()).toHaveLength(TEST_HISTORY);
});

test("bounds untrusted names, messages and output, retaining failing cases", () => {
  const parsed = parseTestOutput("bun test v1.4.5\n" + "(pass) x\n".repeat(TEST_CASE_LIMIT + 100) + "Something broke\n(fail) final\n", "bun test");
  expect(parsed?.cases).toHaveLength(TEST_CASE_LIMIT);
  expect(parsed?.cases.at(-1)).toMatchObject({ name: "final", message: "Something broke" });
  expect(parsed?.totals.passed).toBe(TEST_CASE_LIMIT + 100);
  const message = "a".repeat(2001);
  const fake = testRunFrom({
    id: "fake", state: "failed", by: "agent", command: "x".repeat(20_000),
    output: "z".repeat(TEST_OUTPUT_LIMIT + 100) + "\x1b\u202e<script>",
    cases: Array(TEST_CASE_LIMIT).fill({ name: "x".repeat(501), state: "failed", message }),
  });
  expect(fake!.cases.length).toBeLessThan(TEST_CASE_LIMIT);
  expect(fake?.cases[0]?.name).toHaveLength(500);
  expect(fake?.cases[0]?.message).toHaveLength(2000);
  expect(fake?.output.length).toBeLessThanOrEqual(TEST_OUTPUT_LIMIT);
  expect(fake?.output.endsWith("<script>")).toBe(true);
  expect(fake?.output).not.toContain("\u202e");
  expect(fake?.truncated).toBe(true);
  expect(cleanOutput("\x1b[31mfail\x1b[0m\r\n")).toBe("fail\n");
  expect(readJUnit("x".repeat(PARSE_LIMIT + 1))).toBeUndefined();
});


test("streamed Go totals survive ignored oversized lines and chunk boundaries", () => {
  const stream = new GoEvents();
  const fixtureText = fixture("go.failed.jsonl");
  stream.write(fixtureText.slice(0, 120));
  stream.write(fixtureText.slice(120));
  stream.write("x".repeat(PARSE_LIMIT));
  stream.write("\n");
  expect(stream.finish()?.totals).toEqual({ passed: 1, failed: 1, skipped: 1 });
});

test("the API returns cached runs and the workspace badge without reaching a stopped supervisor", async () => {
  const app = new Controller();
  try {
    const limits = { pids: 100 };
    const egress = { mode: "open" as const, allow: [] };
    app.store.projects.put({ id: "p", name: "inventory", source: "/tmp/inventory", defaultBranch: "main", publish: "ask",
      defaults: { host: "local", harness: "claude", nested: false, limits, egress } });
    app.store.workspaces.put({ id: "w", name: "inventory", projectId: "p", hostId: "local", harness: "claude",
      branch: "mindhead/inventory", base: "", image: "", createdAt: Date.now(), nested: false, limits, egress });
    const cached = testRunFrom({
      id: "cached", at: Date.now(), state: "failed", by: "agent", command: "bun test", totals: { failed: 1 },
      output: "test failed\n", cases: [{ name: "rejects duplicates", state: "failed" }],
    })!;
    app.store.testRuns.put({ id: "w", runs: [cached], command: { command: "bun test", guessed: true } });
    const api = createApi(app);
    expect(app.workspaces.get("w").tests).toMatchObject({ id: "cached", totals: { failed: 1 } });
    const list = await api["tests.list"]({ id: "w" });
    expect(list).toMatchObject({
      runs: [{ id: "cached" }], command: { command: "bun test", guessed: true },
    });
    expect(list.runs[0]).not.toHaveProperty("output");
    expect(api["tests.get"]({ id: "w", run: "cached" })).toEqual(cached);
    expect(() => api["tests.get"]({ id: "w", run: "missing" })).toThrow("isn't available");
    await expect(api["tests.run"]({ id: "w" })).rejects.toThrow("Start the workspace");
    api["project.update"]({ id: "p", patch: { testCommand: "  npm run test  " } });
    expect((await api["tests.list"]({ id: "w" })).command).toEqual({ command: "npm run test", guessed: false });
    api["project.update"]({ id: "p", patch: { testCommand: "" } });
    expect((await api["tests.list"]({ id: "w" })).command).toEqual({ command: "bun test", guessed: true });
  } finally {
    app.store.close();
  }
});

test("long runs of blanks and unfinished tokens cannot stall the parsers", () => {
  // Keep the inputs large enough to expose quadratic scans.
  const check = (command: string, unit: string, prefix = "") => {
    const text = prefix + unit.repeat(Math.ceil(65536 / unit.length));
    const from = performance.now();
    parseTestOutput(text, command, prefix.startsWith("<") ? text : undefined);
    const ms = performance.now() - from;
    if (ms > 500) throw new Error(`${command}, ${JSON.stringify(prefix + unit.slice(0, 20))}: ${Math.round(ms)} ms`);
  };
  for (const command of ["bun test", "jest", "vitest run", "pytest", "go test", "cargo test", "mocha", "make"]) {
    check(command, "\n");
    check(command, " ".repeat(8000) + "x\n");
  }
  for (const unit of ["\n ", " ", "a", "a.", "\x1b[", "\x1b]", "1 ", "# "]) check("bun test", unit);
  for (const unit of ["<", "<a ", '<a "', "<!--", "<![CDATA["]) check("make", unit, "<testsuite>");
  for (const unit of ["a", "a ", " "]) check("make", unit, "<testsuite><testcase ");
  for (const unit of [" ", "# ", "not ok 1 #  "]) check("make", unit, "TAP version 13\nnot ok 1 - x\n  ");
  check("vitest run", "✓ a > ");
  check("vitest run", "FAIL a > b\n");
  check("jest", "● x\n", "Test Suites:\n");
});

test("a report that is a pipe, a link or too large is left alone", async () => {
  // The fake bun needs an executable filesystem.
  const { cwd, runs, finished } = tracker(3000, folder(true));
  for (const make of ["mkfifo report.xml", "ln -s /etc/passwd report.xml", "truncate -s 3000000 report.xml"]) {
    // "bun test" gets its report written to a path of ours, which the tests can reach.
    writeFileSync(join(cwd, "bun"), `#!/bin/bash\nfor a; do case "$a" in --reporter-outfile=*) f="\${a#*=}";; esac; done\n${make.replace("report.xml", '"$f"')}\necho 'bun test v1.4.5'; echo '(pass) saves'\n`, { mode: 0o755 });
    const done = finished();
    runs.start("bun test", false, { ...process.env, PATH: `${cwd}:${process.env.PATH}` });
    expect(await done).toMatchObject({ state: "passed", totals: { passed: 1 } });
  }
});
