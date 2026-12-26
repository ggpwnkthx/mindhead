/** Run tests next to the worktree and keep the results next to the agent's home. */
import { spawn } from "node:child_process";
import { closeSync, constants, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { StringDecoder } from "node:string_decoder";
import { createHash, randomUUID } from "node:crypto";
import { emptyTotals, testCommand, testRunFrom, testRunSummary, TEST_COMMAND_LIMIT, TEST_HISTORY, TEST_OUTPUT_LIMIT, type TestCaseRef, type TestCommand, type TestRun, type TestRunSummary } from "../shared/tests.ts";
import { cleanOutput, GoEvents, isTestCommand, PARSE_LIMIT, parseTestOutput, testFramework, type TestResults } from "./test-results.ts";

const TIMEOUT = 10 * 60_000;
const HISTORY_LIMIT = 20 * PARSE_LIMIT;
const noDiff = (): TestRun["diff"] => ({ newlyFailing: [], fixed: [] });

/** A repository can replace any of these files, even with a FIFO. */
function readBounded(file: string, max: number): string | undefined {
  let fd: number;
  try { fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW); } catch { return; }
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > max) return;
    const buffer = Buffer.alloc(stat.size + 1);
    let bytes = 0;
    while (bytes < buffer.length) {
      const n = readSync(fd, buffer, bytes, buffer.length - bytes, null);
      if (!n) break;
      bytes += n;
    }
    if (bytes <= stat.size) return buffer.toString("utf8", 0, bytes);
  } catch { /* The file may have been replaced while a test was running. */ }
  finally { closeSync(fd); }
}

export function guessTestCommand(cwd: string): TestCommand | undefined {
  const has = (...files: string[]) => files.some((file) => existsSync(join(cwd, file)));
  const guessed = (command: string): TestCommand => ({ command, guessed: true });
  let pkg: any;
  try { pkg = JSON.parse(readBounded(join(cwd, "package.json"), 128 * 1024) ?? "null"); } catch { /* It can be mid-edit. */ }
  const declared = /^(bun|pnpm|yarn|npm)@/.exec(typeof pkg?.packageManager === "string" ? pkg.packageManager : "")?.[1];
  const manager = declared ?? (has("bun.lock", "bun.lockb") ? "bun" : has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : "npm");
  for (const script of ["test", "test:unit", "test:ci"]) {
    const test = pkg?.scripts?.[script];
    if (typeof test === "string" && test.trim() && !/no test specified/i.test(test)) return guessed(`${manager} run ${script}`);
  }
  const uses = (runner: string) => Boolean(pkg?.dependencies?.[runner] || pkg?.devDependencies?.[runner]);
  const local = manager === "bun" ? "bunx" : manager === "pnpm" ? "pnpm exec" : manager === "yarn" ? "yarn exec" : "npx --no-install";
  if (uses("vitest") || has("vitest.config.ts", "vitest.config.js", "vitest.config.mts", "vitest.config.mjs")) return guessed(`${local} vitest run`);
  if (uses("jest") || has("jest.config.js", "jest.config.ts", "jest.config.cjs", "jest.config.mjs")) return guessed(`${local} jest`);
  if (uses("mocha") || has(".mocharc.js", ".mocharc.json", ".mocharc.yml", ".mocharc.cjs")) return guessed(`${local} mocha`);
  if (has("go.mod", "go.work")) return guessed("go test ./...");
  if (has("Cargo.toml")) return guessed("cargo test");
  if (has("pytest.ini", "pytest.toml", "pyproject.toml", "setup.cfg", "requirements.txt")) return guessed(has("uv.lock") ? "uv run pytest" : "python -m pytest");
  if (manager === "bun") return guessed("bun test");
}

function caseKey(test: TestCaseRef): string {
  return JSON.stringify([test.file, test.suite, test.name]);
}

function caseRef({ file, suite, name }: TestCaseRef): TestCaseRef {
  return { file, suite, name };
}

export function testDiff(run: TestRun, previous?: TestRun): TestRun["diff"] {
  if (!previous || previous.countsKnown === false || (run.state !== "passed" && run.state !== "failed") || previous.framework !== run.framework) return noDiff();
  const earlierFailures = new Map(previous.cases.filter((test) => test.state === "failed").map((test) => [caseKey(test), test]));
  const newlyFailing = new Map<string, TestCaseRef>();
  const fixed = new Map<string, TestCaseRef>();
  for (const test of run.cases) {
    const key = caseKey(test);
    if (test.state === "failed" && !earlierFailures.has(key)) newlyFailing.set(key, caseRef(test));
    if (test.state === "passed" && earlierFailures.has(key)) fixed.set(key, caseRef(test));
  }
  return { newlyFailing: [...newlyFailing.values()], fixed: [...fixed.values()] };
}

/** Only add flags when the command is a direct invocation with no shell operators. */
function machineCommand(command: string, report: string): string {
  const file = "'" + report.replace(/'/g, "'\\''") + "'";
  if (!/^[\w./ @%,:=+*-]+$/.test(command) || /--(?:reporter|junit|json|outputFile)|(?:^| )--(?: |$)/.test(command)) return command;
  if (/^go +test\b/.test(command)) return command.includes("-json") ? command : command.replace(/^go +test/, "go test -json");
  if (/^bun +test\b/.test(command)) return `${command} --reporter=junit --reporter-outfile=${file}`;
  const direct = command.replace(/^(?:bunx|npx(?: --no-install)?|pnpm exec|yarn exec|uv run|python[\d.]* -m) +|^\.\/node_modules\/\.bin\//, "");
  if (/^pytest\b/.test(direct)) return `${command} -o junit_family=xunit1 --junitxml=${file}`;
  if (/^jest\b/.test(direct)) return `${command} --json --outputFile=${file}`;
  if (/^vitest +run\b/.test(direct)) return `${command} --reporter=default --reporter=json --outputFile.json=${file}`;
  if (/^mocha\b/.test(direct)) return `${command} --reporter=tap`;
  return command;
}

/** A ring of bytes keeps the last output even when the command never stops writing. */
class OutputTail {
  private readonly bytes = Buffer.alloc(PARSE_LIMIT);
  private end = 0;
  private length = 0;
  truncated = false;

  write(chunk: Buffer): void {
    this.truncated ||= this.length + chunk.length > this.bytes.length;
    const data = chunk.subarray(-this.bytes.length);
    const first = Math.min(data.length, this.bytes.length - this.end);
    data.copy(this.bytes, this.end, 0, first);
    data.copy(this.bytes, 0, first);
    this.end = (this.end + data.length) % this.bytes.length;
    this.length = Math.min(this.length + data.length, this.bytes.length);
  }

  text(): string {
    return this.length < this.bytes.length ? this.bytes.toString("utf8", 0, this.length)
      : Buffer.concat([this.bytes.subarray(this.end), this.bytes.subarray(0, this.end)]).toString();
  }
}

interface Completed {
  output: string;
  exitCode?: number;
  stopped?: "cancelled" | "errored";
  message?: string;
  truncated?: boolean;
  report?: string;
  parsed?: TestResults;
  durationMs?: number;
}

function finish(run: TestRun, completed: Completed, cwd: string): TestRun {
  const output = cleanOutput(completed.output.slice(-PARSE_LIMIT));
  const parsed = completed.parsed ?? parseTestOutput(output, run.command, completed.report);
  const relativeFile = (file: string) => file.startsWith(cwd + "/") ? file.slice(cwd.length + 1) : file.replace(/^\.\//, "");
  const cases = (parsed?.cases ?? []).map((test) => ({
    ...test, file: test.file ? relativeFile(test.file) : undefined,
    location: test.location ? { ...test.location, file: relativeFile(test.location.file) } : undefined,
  }));
  const state = completed.stopped ?? (parsed?.errored || (completed.exitCode === undefined && !parsed) ? "errored"
    : parsed?.totals.failed || (completed.exitCode !== undefined && completed.exitCode !== 0) ? "failed" : "passed");
  // The runner has the last word on whether it failed. "0 failed" next to that would be wrong, so the counts aren't shown.
  const unexplained = state === "failed" && !parsed?.totals.failed;
  return {
    ...run, state, framework: parsed?.framework ?? run.framework, totals: parsed?.totals ?? emptyTotals(), cases,
    exitCode: completed.exitCode, countsKnown: !!parsed && !parsed.incomplete && !unexplained,
    durationMs: completed.durationMs ?? parsed?.durationMs, message: completed.message,
    output: output.slice(-TEST_OUTPUT_LIMIT), truncated: !!completed.truncated || output.length > TEST_OUTPUT_LIMIT,
  };
}

/** Claude has completed shell calls. Codex's current notify event only reports a turn. */
export function hookTest(source: string, data: any): { command: string; id?: string; completed: Completed } | undefined {
  if (source !== "claude" || data?.tool_name !== "Bash" || !["PostToolUse", "PostToolUseFailure"].includes(data.hook_event_name)) return;
  const command = data.tool_input?.command;
  if (typeof command !== "string" || command.length > TEST_COMMAND_LIMIT || !isTestCommand(command) || data.tool_input.run_in_background === true) return;
  const response = data.tool_response;
  if (response?.backgroundTaskId || response?.backgroundShellId || response?.backgroundedByUser) return;
  const failed = data.hook_event_name === "PostToolUseFailure";
  const stdout = typeof response === "string" ? response : response?.stdout;
  const stderr = response?.stderr;
  const error = failed && typeof data.error === "string" ? data.error : undefined;
  const rawCode = response?.exitCode ?? response?.exit_code ?? data.exit_code;
  const exitCode = Number.isInteger(rawCode) ? rawCode
    : error ? Number(/^Exit code (\d+)/i.exec(error)?.[1] ?? 1)
    : failed ? 1 : response ? 0 : undefined;
  const streams = [stdout, stderr, error].filter((value): value is string => typeof value === "string" && value.length > 0);
  if (typeof stdout !== "string" && typeof stderr !== "string" && !error && !Number.isInteger(rawCode)) return;
  const output = streams.map((item) => item.slice(-PARSE_LIMIT)).join("\n").slice(-PARSE_LIMIT);
  const id = typeof data.tool_use_id === "string" && data.tool_use_id.length <= 500
    ? createHash("sha256").update(String(data.session_id ?? "").slice(0, 500) + "\0" + data.tool_use_id).digest("hex") : undefined;
  return { command, id, completed: { output, exitCode, truncated: streams.reduce((n, s) => n + s.length, 0) > PARSE_LIMIT,
    stopped: response?.interrupted === true || data.is_interrupt === true ? "cancelled" : undefined,
    durationMs: typeof response?.durationMs === "number" ? response.durationMs : undefined } };
}

export class TestRuns {
  private history: TestRun[] = [];
  private active?: { id: string; cancel: () => void; done: Promise<TestRun> };

  constructor(
    private readonly cwd: string,
    private readonly file: string,
    private readonly changed: (run: TestRun) => void,
    private readonly timeoutMs = TIMEOUT,
  ) {
    try {
      const saved = JSON.parse(readBounded(file, HISTORY_LIMIT) ?? "null");
      if (Array.isArray(saved)) this.history = saved.slice(0, TEST_HISTORY).flatMap((raw) => testRunFrom(raw) ?? []);
    } catch { /* A damaged history can be replaced by the next run. */ }
    if (this.history.some((run) => run.state === "running")) {
      this.history = this.history.map((run) => run.state === "running" ? { ...run, state: "errored", message: "The workspace restarted during the test run" } : run);
      this.save();
    }
  }

  known(): TestRun[] { return this.history; }

  command(configured?: unknown): TestCommand | undefined {
    const command = configured === undefined ? undefined : testCommand(configured);
    return command ? { command, guessed: false } : guessTestCommand(this.cwd);
  }

  start(command: string, guessed = false, env = process.env, by: TestRunSummary["by"] = "person"): TestRunSummary {
    if (this.active) throw new Error("Tests are already running");
    const run = this.newRun(command, by, guessed);
    const stop = new AbortController();
    this.keep(run);
    const done = this.execute(run, env, stop.signal)
      .catch((err) => finish(run, { output: "", stopped: "errored", message: String(err).slice(0, 2000), durationMs: Date.now() - run.at }, this.cwd))
      .then((result) => {
        this.active = undefined;
        return this.keep(result);
      });
    this.active = { id: run.id, cancel: () => stop.abort(), done };
    return testRunSummary(run);
  }

  async cancel(id: string): Promise<TestRunSummary> {
    const active = this.active;
    if (active?.id !== id) throw new Error("That test run is no longer running");
    active.cancel();
    return testRunSummary(await active.done);
  }

  observe(source: string, data: unknown): void {
    const hook = hookTest(source, data);
    if (!hook || (hook.id && this.history.some((run) => run.id === hook.id))) return;
    const run = this.newRun(hook.command, "agent", false, hook.id, Date.now() - Math.min(86_400_000, Math.max(0, hook.completed.durationMs || 0)));
    this.keep(finish(run, hook.completed, this.cwd));
  }

  private newRun(command: string, by: TestRunSummary["by"], guessed: boolean, id: string = randomUUID(), at = Date.now()): TestRun {
    return { id, at, command, guessed, by, state: "running", framework: testFramework(command), totals: emptyTotals(), cases: [], output: "", truncated: false, diff: noDiff() };
  }

  private keep(run: TestRun): TestRun {
    const previous = this.history.find((old) => old.id !== run.id && old.at <= run.at && (old.state === "passed" || old.state === "failed"));
    const safe = testRunFrom(run)!;
    const bounded = { ...safe, diff: testDiff(safe, previous) };
    this.history = [bounded, ...this.history.filter((old) => old.id !== run.id)].sort((a, b) => b.at - a.at).slice(0, TEST_HISTORY);
    this.save();
    this.changed(bounded);
    return bounded;
  }

  private save(): void {
    try {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      const next = this.file + ".new";
      writeFileSync(next, JSON.stringify(this.history), { mode: 0o600 });
      renameSync(next, this.file);
    } catch { /* Keep live results if the workspace's home is full or unavailable. */ }
  }

  private async execute(run: TestRun, env: NodeJS.ProcessEnv, signal: AbortSignal): Promise<TestRun> {
    const dir = mkdtempSync(join(tmpdir(), "mindhead-tests-"));
    const report = join(dir, "report");
    try {
      const command = machineCommand(run.command, report);
      const child = spawn("/bin/bash", ["-c", command], {
        cwd: this.cwd, env: { ...env, CI: "1", NO_COLOR: "1" }, detached: true, stdio: ["ignore", "pipe", "pipe"],
      });
      const output = new OutputTail();
      const go = /^go +test .*?-json\b/.test(command) ? new GoEvents() : undefined;
      const decoder = new StringDecoder();
      child.stdout.on("data", (chunk: Buffer) => {
        output.write(chunk);
        if (go) go.write(decoder.write(chunk));
      });
      child.stderr.on("data", (chunk: Buffer) => output.write(chunk));
      const kill = (signal: NodeJS.Signals) => {
        if (child.pid) try { process.kill(-child.pid, signal); } catch { /* The group already ended. */ }
      };
      let stopped: Completed["stopped"];
      let message: string | undefined;
      let force: Timer | undefined;
      let drain: Timer | undefined;
      const closePipes = () => {
        child.stdout.destroy();
        child.stderr.destroy();
      };
      const stop = (state: Completed["stopped"], reason: string) => {
        if (stopped) return;
        stopped = state;
        message = reason;
        kill("SIGTERM");
        force = setTimeout(() => {
          kill("SIGKILL");
          closePipes();
        }, 300);
      };
      const cancel = () => stop("cancelled", "Test run cancelled");
      const timer = setTimeout(() => stop("errored", "Test run timed out"), this.timeoutMs);
      signal.addEventListener("abort", cancel, { once: true });
      // A test can leave a server holding its stdout open. End its process group too.
      child.on("exit", () => {
        kill("SIGKILL");
        drain = setTimeout(closePipes, 500);
      });
      let exitCode: number | undefined;
      try {
        exitCode = await new Promise<number | undefined>((resolve) => {
          child.once("close", (code) => resolve(code ?? undefined));
          child.once("error", (err) => { stopped = "errored"; message = err.message; resolve(undefined); });
        });
      } finally {
        clearTimeout(timer);
        clearTimeout(force);
        clearTimeout(drain);
        signal.removeEventListener("abort", cancel);
      }
      if (go) go.write(decoder.end());
      return finish(run, {
        output: output.text(), exitCode, parsed: go?.finish(), stopped: stopped ?? (exitCode === undefined ? "errored" : undefined),
        message, truncated: output.truncated, report: readBounded(report, PARSE_LIMIT), durationMs: Date.now() - run.at,
      }, this.cwd);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
