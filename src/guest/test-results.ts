import { withoutControls } from "../shared/plain.ts";
import { emptyTotals, TEST_CASE_LIMIT, type TestCase, type TestFramework, type TestRunSummary, type TestState } from "../shared/tests.ts";

export const PARSE_LIMIT = 1024 * 1024;
const LINE_LIMIT = 8192;

export interface TestResults {
  framework?: TestFramework;
  totals: TestRunSummary["totals"];
  cases: TestCase[];
  errored?: boolean;
  incomplete?: boolean;
  durationMs?: number;
}

export function cleanOutput(text: string): string {
  return withoutControls(text.replace(/\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "").replace(/\r\n?/g, "\n").replace(/\t/g, "  "));
}

export function testFramework(command: string): TestFramework | undefined {
  if (/\bbun\s+test(?=\s|$)/.test(command)) return "bun";
  if (/\b(?:go|cargo)\s+test\b/.test(command)) return /\bgo\s+test\b/.test(command) ? "go" : "cargo";
  const names = ["vitest", "jest", "pytest", "mocha"] as const;
  return names.find((name) => new RegExp(`(?:^|[\\s/])${name}(?=\\s|$)`).test(command));
}

export function isTestCommand(command: string): boolean {
  // Quoted text may mention a test command as an argument to another program.
  const lex = /"(?:[^"\\]|\\.)*"|'[^']*'|\\.|&&|\|\||[;|\n]|[^"'\\;&|\n]+/g;
  let part = "";
  for (const match of command.matchAll(lex)) {
    if (/^(?:&&|\|\||[;|\n])$/.test(match[0])) {
      if (testInvocation(part)) return true;
      part = "";
    } else part += match[0];
  }
  return testInvocation(part);
}

function testInvocation(part: string): boolean {
  const invocation = part.trim().replace(/^(?:[\w]+=[\w./:-]+\s+)+/, "")
    .replace(/^(?:(?:npx(?: --(?:yes|no-install))?|bunx|uv run|pnpm exec|yarn exec|npm exec --|python[\d.]* -m)\s+|\.\/node_modules\/\.bin\/)/, "");
  return /^(?:bun|go|cargo)\s+test\b|^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test(?::[\w-]+|\b)|^(?:vitest|jest|pytest|mocha)(?:\s|$)|^node\s+--test\b/.test(invocation);
}

function results(framework?: TestFramework): TestResults {
  return { framework, totals: emptyTotals(), cases: [] };
}

function add(result: TestResults, test: TestCase): void {
  result.totals[test.state]++;
  if (result.cases.length < TEST_CASE_LIMIT) result.cases.push(test);
  else if (test.state === "failed") {
    const index = result.cases.findLastIndex((c) => c.state !== "failed");
    if (index !== -1) result.cases[index] = test;
  }
}

function duration(raw: unknown, scale = 1): number | undefined {
  if (typeof raw !== "number" && (typeof raw !== "string" || !/^\d+(?:\.\d+)?$/.test(raw))) return;
  const ms = Number(raw) * scale;
  return Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : undefined;
}

function location(message: string): TestCase["location"] {
  const found = /(?:^|[\s('"])(?:file:\/\/)?([^\s():'"]+\.\w+):(\d+)(?::\d+)?(?=[\s):'"]|$)/m.exec(message);
  return found ? { file: found[1]!, line: Number(found[2]) } : undefined;
}

function failure(message: string): Pick<TestCase, "message" | "location"> {
  // A report can put its whole size into one message.
  message = message.slice(0, 2 * LINE_LIMIT);
  return { message: message.trim().slice(0, 2000), location: location(message) };
}

function xmlText(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (whole, value: string) => {
    if (value.startsWith("#")) {
      const code = value[1] === "x" ? Number.parseInt(value.slice(2), 16) : Number(value.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[value] ?? whole;
  });
}

/** JUnit reporters use a small XML vocabulary. DTDs and external entities are never read. */
export function readJUnit(source: string, framework: TestFramework = "junit"): TestResults | undefined {
  if (source.length > PARSE_LIMIT || /<!DOCTYPE|<!ENTITY/i.test(source)) return;
  const start = /<testsuites?(?=[\s>])/.exec(source)?.index;
  if (start === undefined) return;
  const out = results(framework);
  const stack: { tag: string; suite?: string; file?: string; message?: string; text: string }[] = [];
  let test: TestCase | undefined;
  // Each token starts where the last one ended (y), and a name can be read in one way
  // only. Otherwise a report of nothing but "<" would be searched over and over.
  for (const token of source.slice(start).matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:-]+)(?![\w:-])((?:"[^"]*"|'[^']*'|[^"'<>])*)>|([^<]+)/gy)) {
    const [, cdata, closing, tag, attrs, body] = token;
    const frame = stack.at(-1);
    if (!tag) {
      if (frame && test && /^(failure|error|system-out|system-err)$/.test(frame.tag)) frame.text = (frame.text + (cdata ?? xmlText(body ?? ""))).slice(0, 4000);
      continue;
    }
    if (!closing) {
      if (stack.length >= 32) return;
      const fields = new Map([...attrs!.matchAll(/(?<![\w:-])([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, key, a, b]) => [key, xmlText(a ?? b ?? "")]));
      if (tag === "testcase") {
        if (test || !stack.some((f) => f.tag === "testsuite")) return;
        const suites = stack.filter((f) => f.tag === "testsuite");
        const file = fields.get("file") || suites.findLast((f) => f.file)?.file;
        const rawLine = fields.get("line");
        const line = rawLine === undefined ? 0 : Number(rawLine) + (framework === "pytest" ? 1 : 0);
        let name = fields.get("name") || "Unnamed test";
        let suite = fields.get("classname") || suites.at(-1)?.suite;
        if (framework === "bun") suite = suites.slice(1).map((f) => f.suite).filter(Boolean).join(" > ") || undefined;
        if (framework === "pytest" && file && suite) {
          const base = file.split("/").at(-1)?.replace(/\.py$/, "");
          const parts = suite.split(".");
          if (base && parts.includes(base)) suite = parts.slice(parts.lastIndexOf(base) + 1).join(" > ") || undefined;
        }
        if (framework === "vitest") {
          const parts = name.split(" > ");
          name = parts.pop()!;
          suite = parts.join(" > ") || undefined;
        }
        test = { name, suite, file: file || (framework === "vitest" ? suites.at(-1)?.suite : undefined), state: "passed",
          durationMs: duration(fields.get("time"), 1000), location: file && line > 0 ? { file, line } : undefined };
      }
      stack.push({ tag, suite: fields.get("name"), file: fields.get("file"), message: fields.get("message"), text: "" });
      if (!attrs!.endsWith("/")) continue;
    }
    const done = stack.pop();
    if (done?.tag !== tag) return;
    if (test && tag === "testcase") {
      add(out, test);
      test = undefined;
    } else if (test && tag === "skipped" && test.state !== "failed") test.state = "skipped";
    else if (test && (tag === "failure" || tag === "error")) {
      test.state = "failed";
      if (tag === "error") out.errored = true;
      test.message = (done.message || done.text).trim().slice(0, 2000);
      test.location = location(done.text) ?? test.location;
      if (done.text.trim() && done.text.trim() !== test.message) test.output = done.text.trim().slice(0, 2000);
    } else if (test && (tag === "system-out" || tag === "system-err")) test.output = ((test.output ?? "") + done.text).slice(0, 2000);
    if (!stack.length) return out;
  }
}

/** Go interleaves packages and subtests. Accumulate events even when the console tail wraps. */
export class GoEvents {
  private readonly out = results("go");
  private readonly log = new Map<string, string>();
  private pending = "";
  private discardLine = false;
  private seen = false;

  write(chunk: string): void {
    let from = 0;
    for (;;) {
      const end = chunk.indexOf("\n", from);
      const part = chunk.slice(from, end === -1 ? undefined : end);
      if (!this.discardLine) {
        if (this.pending.length + part.length <= LINE_LIMIT * 2) this.pending += part;
        else this.discardLine = true;
      }
      if (end === -1) break;
      if (!this.discardLine) this.line(this.pending);
      this.pending = "";
      this.discardLine = false;
      from = end + 1;
    }
  }

  finish(): TestResults | undefined {
    if (!this.discardLine) this.line(this.pending);
    this.pending = "";
    return this.seen ? this.out : undefined;
  }

  private line(line: string): void {
    if (!line.startsWith("{")) return;
    let event: any;
    try { event = JSON.parse(line); } catch { return; }
    const { Action: action, Package: pkg, ImportPath: path, Test: test, Output: output, Elapsed: elapsed } = event ?? {};
    if (action === "build-fail" && typeof path === "string") {
      this.seen = this.out.errored = true;
      return;
    }
    if (typeof pkg !== "string" || !["start", "run", "output", "pass", "fail", "skip", "pause", "cont"].includes(action)) return;
    this.seen = true;
    const key = typeof test === "string" ? JSON.stringify([pkg, test]) : pkg;
    if (action === "output" && typeof output === "string" && (this.log.has(key) || this.log.size < TEST_CASE_LIMIT)) {
      this.log.set(key, ((this.log.get(key) ?? "") + output).slice(-3000));
    }
    const state = action === "pass" ? "passed" : action === "fail" ? "failed" : action === "skip" ? "skipped" : undefined;
    if (!state) return;
    const message = cleanOutput(this.log.get(key) ?? "").replace(/^\s*(?:=== RUN|--- (?:PASS|FAIL|SKIP):).*$/gm, "").trim();
    this.log.delete(key);
    if (typeof test === "string") add(this.out, { suite: pkg, name: test, state, durationMs: duration(elapsed, 1000),
      ...(state === "failed" ? failure(message) : {}), output: message || undefined });
    else if (state === "failed" && (event.FailedBuild || /panic:|fatal error:|\[.*failed\]|Error:/.test(message))) this.out.errored = true;
  }
}

export function readGoJSON(source: string): TestResults | undefined {
  const reader = new GoEvents();
  reader.write(source.slice(-PARSE_LIMIT));
  return reader.finish();
}

export function readTAP(source: string, framework: TestFramework = "tap"): TestResults | undefined {
  const text = boundedLines(source);
  if (!/^TAP version \d+\b/m.test(text) && !/^1\.\.\d+\b/m.test(text)) return;
  const out = results(framework);
  const suites: { indent: number; name: string; cases: number; failed: number }[] = [];
  let last: TestCase | undefined;
  let indent = 0;
  let count = 0;
  for (const line of text.split("\n")) {
    if (/^\s*Bail out!/i.test(line)) out.errored = true;
    const sub = /^(\s*)# Subtest:\s*(.+)/.exec(line);
    if (sub) {
      while (suites.at(-1) && suites.at(-1)!.indent >= sub[1]!.length) suites.pop();
      suites.push({ indent: sub[1]!.length, name: sub[2]!, cases: count, failed: out.totals.failed });
    }
    const test = /^( *)(not ok|ok)(?:\s+\d+)?(?:\s+-)?(?:\s+(.*))?$/.exec(line);
    if (test) {
      indent = test[1]!.length;
      let parent: (typeof suites)[number] | undefined;
      while (suites.at(-1) && suites.at(-1)!.indent >= indent) parent = suites.pop();
      last = undefined;
      const [, name, directive] = /^(.*?)(?:\s*#\s*(SKIP|TODO)\b.*)?$/i.exec(test[3] ?? "")!;
      // A suite only sums up its tests, unless it failed and none of them did: a hook of it, or what it does itself.
      const byItself = test[2] === "not ok" && !directive && parent?.failed === out.totals.failed;
      if (parent && parent.cases < count && !byItself) continue;
      last = { name: name?.trim() || `Test ${count + 1}`, suite: suites.map((s) => s.name).join(" > ") || undefined,
        state: directive ? "skipped" : test[2] === "ok" ? "passed" : "failed" };
      add(out, last);
      count++;
    } else if (last && line.search(/\S/) > indent) {
      const field = /^\s*(message|error|duration_ms|location):\s*(.*)/.exec(line);
      if (field?.[1] === "duration_ms") last.durationMs = duration(field[2]);
      else if (field?.[1] === "location") last.location = location(field[2] ?? "");
      if (last.state === "failed") {
        if (field?.[1] === "message" || field?.[1] === "error") last.message = field[2]?.replace(/^(['"])(.*)\1$/, "$2");
        else if (!last.message && !/^(?:---|\.\.\.)$/.test(line.trim()) && !field) last.message = line.trim();
        last.location ??= location(line);
        last.output = ((last.output ?? "") + line + "\n").slice(0, 2000);
      }
    }
  }
  return out;
}

function readJSJSON(source: string, framework: TestFramework): TestResults | undefined {
  if (source.length > PARSE_LIMIT) return;
  let run: any;
  try { run = JSON.parse(source); } catch { return; }
  if (!Array.isArray(run?.testResults)) return;
  const out = results(framework);
  for (const suite of run.testResults) {
    const tests = suite?.assertionResults;
    if (!Array.isArray(tests) || !tests.length) {
      if (suite?.status === "failed") out.errored = true;
      continue;
    }
    for (const t of tests) {
      if (typeof t?.title !== "string") continue;
      const state = t.status === "failed" ? "failed" : t.status === "passed" ? "passed" : "skipped";
      const message = Array.isArray(t.failureMessages) ? t.failureMessages.filter((m: unknown) => typeof m === "string").slice(0, 10).join("\n") : "";
      const suiteName = Array.isArray(t.ancestorTitles) ? t.ancestorTitles.filter((name: unknown) => typeof name === "string").slice(0, 10).join(" > ") : undefined;
      add(out, { file: suite.name, suite: suiteName || undefined, name: t.title, state, durationMs: duration(t.duration),
        ...(message ? failure(message) : {}), ...(t.location?.line && suite.name ? { location: { file: suite.name, line: t.location.line } } : {}) });
    }
  }
  if (run.numRuntimeErrorTestSuites > 0) out.errored = true;
  return out;
}

function bunText(text: string): TestResults | undefined {
  const out = results("bun");
  let file: string | undefined;
  let previous = "";
  for (const line of text.split("\n")) {
    const header = /^(.+\.[cm]?[jt]sx?):$/.exec(line);
    if (header) file = header[1];
    const test = /^\((pass|fail|skip|todo)\) (.*?)(?: \[([\d.]+)ms\])?$/.exec(line);
    if (test) {
      const state = test[1] === "pass" ? "passed" : test[1] === "fail" ? "failed" : "skipped";
      if (test[2] === "unhandled error") out.errored = true;
      else {
        const parts = test[2]!.split(" > ");
        add(out, { file, name: parts.pop()!, suite: parts.join(" > ") || undefined, state, durationMs: duration(test[3]), ...(state === "failed" ? failure(previous.slice(-2500)) : {}) });
      }
      previous = "";
    } else if (header) previous = "";
    else {
      previous += "\n" + line;
      // Not at every line: a megabyte of short ones would be copied over and over.
      if (previous.length > 20_000) previous = previous.slice(-2500);
    }
    const total = /^\s*(\d+) (pass|fail|skip|todo)\s*$/.exec(line);
    if (total) {
      const state = total[2] === "pass" ? "passed" : total[2] === "fail" ? "failed" : "skipped";
      if (total[2] === "todo") out.totals.skipped += Number(total[1]);
      else out.totals[state] = Number(total[1]);
    }
  }
  const errors = Number(/^\s*(\d+) errors?\s*$/m.exec(text)?.[1] ?? 0);
  out.errored ||= errors > 0 || /Unhandled error between tests|^error: Could not|^error: No tests found/m.test(text);
  if (errors) out.totals.failed = Math.max(0, out.totals.failed - errors);
  return out.cases.length || /^\s*\d+ (?:pass|fail)\s*$/m.test(text) || out.errored ? out : undefined;
}

function jsText(text: string, framework: "jest" | "vitest"): TestResults | undefined {
  const out = results(framework);
  const summary = /^\s*Tests:\s*(.*)$|^\s*Tests\s+(\d.*)$/m.exec(text);
  const blocks = [...text.matchAll(/^\s*FAIL\s+(\S+)\s+>\s+(.+)\n([\s\S]*?)(?=^\s*FAIL |^\s*Test Files\b|^\s*[─━]{3,}|$(?![\s\S]))/gm)];
  let file: string | undefined;
  if (framework === "jest") {
    for (const block of text.split(/(?=^(?:PASS|FAIL)\s)/m)) {
      const header = /^(?:PASS|FAIL)\s+(\S+)/.exec(block);
      if (header) file = header[1];
      const suites: { name: string; indent: number }[] = [];
      for (const line of block.split("\n")) {
        if (/^\s*● /.test(line)) break;
        const item = /^( +)(\S.*?)\s*$/.exec(line);
        if (!item) continue;
        const indent = item[1]!.length;
        while (suites.at(-1) && suites.at(-1)!.indent >= indent) suites.pop();
        const test = /^([✓✔✕✖○])\s+(?:skipped )?(.+?)(?: \((\d+) ms\))?$/.exec(item[2]!);
        if (!test) {
          suites.push({ name: item[2]!, indent });
        } else if (!["✕", "✖"].includes(test[1]!)) {
          add(out, { file, suite: suites.map((s) => s.name).join(" > ") || undefined, name: test[2]!,
            state: test[1] === "○" ? "skipped" : "passed", durationMs: duration(test[3]) });
        }
      }
      for (const match of block.matchAll(/^\s*● (.+)\n([\s\S]*?)(?=^\s*● |^Test Suites:|$(?![\s\S]))/gm)) {
        if (/Test suite failed to run/.test(match[1]!)) { out.errored = true; continue; }
        const parts = match[1]!.split(" › ");
        add(out, { file, name: parts.pop()!, suite: parts.join(" > ") || undefined, state: "failed", ...failure(match[2]!) });
      }
    }
  } else {
    for (const [, mark, path, name, ms] of text.matchAll(/^\s*(✓|↓)\s+(\S+)\s+>\s+(.+?)(?:\s+(\d+)ms)?\s*$/gm)) {
      const parts = name!.split(" > ");
      const state = mark === "↓" ? "skipped" : "passed";
      add(out, { file: path, name: parts.pop()!, suite: parts.join(" > ") || undefined, state, durationMs: duration(ms) });
    }
    for (const [, path, name, body] of blocks) {
      const parts = name!.split(" > ");
      add(out, { file: path, name: parts.pop()!, suite: parts.join(" > ") || undefined, state: "failed", ...failure(body!) });
    }
  }
  const totals = summary?.[1] ?? summary?.[2];
  if (totals) {
    out.totals.passed = Number(/(\d+) passed/.exec(totals)?.[1] ?? 0);
    out.totals.failed = Number(/(\d+) failed/.exec(totals)?.[1] ?? 0);
    out.totals.skipped = Number(/(\d+) skipped/.exec(totals)?.[1] ?? 0) + Number(/(\d+) todo/.exec(totals)?.[1] ?? 0);
  }
  out.errored ||= /Test suite failed to run|No tests found|No test files found|Unhandled Error|Startup Error|Failed Suites|^Validation Error/m.test(text);
  return summary || out.cases.length || out.errored ? out : undefined;
}

function pytestText(text: string): TestResults | undefined {
  const out = results("pytest");
  const summary = text.split("\n").findLast((line) => /(?:\d+ (?:passed|failed|skipped|deselected|xfailed|xpassed|errors?)\b|no tests ran).* in [\d.]+s/.test(line));
  const cases = new Map<string, TestCase>();
  const named = (path: string, state: TestState) => {
    const [file, ...parts] = path.split("::");
    const name = parts.pop() || file!;
    return { file, name, suite: parts.join(" > ") || undefined, state };
  };
  for (const [, path, state] of text.matchAll(/^(\S+::\S+)\s+(PASSED|SKIPPED|XFAIL|XPASS)(?=\s|$)/gm)) {
    cases.set(path!, named(path!, state === "PASSED" || state === "XPASS" ? "passed" : "skipped"));
  }
  for (const [, state, path, reason] of text.matchAll(/^(FAILED|ERROR) (\S+)(?: - (.*))?$/gm)) {
    const test = named(path!, "failed");
    const heading = test.suite ? `${test.suite.replace(/ > /g, ".")}.${test.name}` : test.name;
    const section = text.indexOf(` ${heading} `);
    const end = section === -1 ? -1 : text.indexOf("\n_", section);
    const detail = section === -1 ? "" : text.slice(section, Math.min(section + 2000, end === -1 ? text.length : end));
    cases.set(path!, { ...test, ...failure(reason ?? detail), location: location(detail) ?? location(reason ?? "") });
    if (state === "ERROR") out.errored = true;
  }
  for (const test of cases.values()) add(out, test);
  if (summary) {
    const total = (state: string) => Number(new RegExp(`(\\d+) ${state}\\b`).exec(summary)?.[1] ?? 0);
    out.totals = { passed: total("passed") + total("xpassed"), failed: total("failed"), skipped: total("skipped") + total("xfailed") };
    out.durationMs = duration(/ in ([\d.]+)s/.exec(summary)?.[1], 1000);
  }
  out.errored ||= /\b(?:no tests ran|\d+ errors?)\b/.test(summary ?? "") || /^(?:ERROR:|INTERNALERROR>)/m.test(text);
  return summary || out.cases.length || out.errored ? out : undefined;
}

function goText(text: string): TestResults | undefined {
  const out = results("go");
  const tests = [...text.matchAll(/^( *)--- (PASS|FAIL|SKIP): (.+?) \(([\d.]+)s\)\s*$/gm)];
  let from = 0;
  for (const match of tests) {
    const [, , state, name, elapsed] = match;
    const body = text.slice(Math.max(from, match.index - 3000), match.index).replace(/^\s*=== .*$/gm, "").trim();
    from = match.index + match[0].length;
    add(out, { name: name!, state: state === "PASS" ? "passed" : state === "SKIP" ? "skipped" : "failed",
      durationMs: duration(elapsed, 1000), ...(state === "FAIL" ? failure(body) : {}) });
  }
  out.errored = /\[(?:build|setup) failed\]|^(?:panic:|go:|fatal error:)/m.test(text);
  if (tests.length || /^(?:ok\s+\S+|FAIL(?:\s|$)|\?\s+\S+\s+\[no test files\])/m.test(text) || out.errored) {
    out.incomplete = !tests.length && /^ok\s+\S+/m.test(text);
    return out;
  }
}

function cargoText(text: string): TestResults | undefined {
  const out = results("cargo");
  let suite: string | undefined;
  const totals = emptyTotals();
  let summaries = 0;
  const failed = new Map<string, TestCase>();
  let current: TestCase | undefined;
  for (const line of text.split("\n")) {
    const header = /^\s*(?:Running (?:unittests )?(.+?)(?: \([^)]+\))?|Doc-tests (\S+))\s*$/.exec(line);
    if (header) suite = header[1] ?? header[2];
    const test = /^test (.*?) \.\.\. (ok|FAILED|ignored)\b/.exec(line);
    const diagnostic = /^---- (.+) stdout ----$/.exec(line);
    if (test) {
      const state = test[2] === "ok" ? "passed" : test[2] === "FAILED" ? "failed" : "skipped";
      const item = { suite, name: test[1]!, state };
      add(out, item as TestCase);
      if (state === "failed") failed.set(item.name, item as TestCase);
    }
    if (diagnostic || /^failures:$|^test result:/.test(line)) current = diagnostic ? failed.get(diagnostic[1]!) : undefined;
    else if (current) {
      current.output = ((current.output ?? "") + line + "\n").slice(0, 2500);
      Object.assign(current, failure(current.output));
    }
    const summary = /^test result: .+\. (\d+) passed; (\d+) failed; (\d+) ignored;/.exec(line);
    if (summary) {
      summaries++;
      totals.passed += Number(summary[1]);
      totals.failed += Number(summary[2]);
      totals.skipped += Number(summary[3]);
    }
  }
  if (summaries) out.totals = totals;
  out.errored = /^error(?:\[\w+\])?: (?!test failed)/m.test(text);
  return summaries || out.cases.length || out.errored ? out : undefined;
}

function mochaText(text: string): TestResults | undefined {
  const out = results("mocha");
  let section = false;
  let previous: TestCase | undefined;
  let suite: string | undefined;
  for (const line of text.split("\n")) {
    const summary = /^\s+(\d+) (passing|failing|pending)(?:\s|$)/.exec(line);
    if (summary) {
      section = true;
      const state = summary[2] === "passing" ? "passed" : summary[2] === "failing" ? "failed" : "skipped";
      out.totals[state] = Number(summary[1]);
      continue;
    }
    if (!line.trim()) continue;
    const test = /^\s+([✓✔-]) (.*?)(?: \((\d+)ms\))?$/.exec(line);
    if (!section && test) add(out, { suite, name: test[2]!, state: test[1] === "-" ? "skipped" : "passed", durationMs: duration(test[3]) });
    else if (!section && /^  \S/.test(line) && !/^\s*\d+\)/.test(line)) suite = line.trim();
    else if (section) {
      const fail = /^  \d+\) (.*)$/.exec(line);
      if (fail) {
        previous = { name: fail[1]!.replace(/:$/, ""), state: "failed" };
        if (out.cases.length < TEST_CASE_LIMIT) out.cases.push(previous);
      } else if (previous && /^\s{5}/.test(line)) {
        previous.output = ((previous.output ?? "") + line + "\n").slice(0, 2500);
        Object.assign(previous, failure(previous.output));
      } else if (previous && /^\s{3,4}\S/.test(line) && !previous.output) {
        previous.suite = previous.name;
        previous.name = line.trim().replace(/:$/, "");
      }
    }
  }
  out.errored = /^\s*(?:Exception during run:|Error: No test files found|✖ ERROR:)/m.test(text);
  return section || out.errored ? out : undefined;
}

export function parseTestOutput(output: string, command: string, report?: string): TestResults | undefined {
  const text = cleanOutput(output.slice(-PARSE_LIMIT));
  const lines = boundedLines(text);
  const format = testFramework(command);
  const framework = /^bun test v[\d.]+/m.test(lines) ? "bun"
    : /^(?:\s*RUN\s+v\d|\s*Test Files\s+\d)/m.test(lines) ? "vitest"
    : /^Test Suites:/m.test(lines) ? "jest"
    : /^=+ test session starts =+$/m.test(lines) || /short test summary info/.test(lines) ? "pytest"
    : /^test result: .+\. \d+ passed;/m.test(lines) ? "cargo"
    : /^\s*\d+ passing \(/m.test(lines) ? "mocha" : format;
  const machine = report ?? text;
  const parsed = readJUnit(machine, framework)
    ?? ((framework === "jest" || framework === "vitest") ? readJSJSON(machine, framework) : undefined)
    ?? readGoJSON(text)
    ?? readTAP(text, framework);
  const consoleResults = () => {
    switch (framework) {
      case "bun": return bunText(lines);
      case "jest": case "vitest": return jsText(lines, framework);
      case "pytest": return pytestText(lines);
      case "go": return goText(lines);
      case "cargo": return cargoText(lines);
      case "mocha": return mochaText(lines);
    }
  };
  if (parsed) {
    // Some reporters represent a collection or startup error as a failed test.
    if (/Failed Suites|Unhandled Errors|no tests ran|^INTERNALERROR>/m.test(lines)) {
      const fallback = consoleResults();
      if (fallback?.errored) return fallback;
    }
    return parsed;
  }
  return consoleResults();
}

/**
 * What the patterns here can read in one go. Many of them look for blanks,
 * and would start over at each one of a long run of blanks or empty lines, so
 * a program that prints nothing but newlines could keep the supervisor busy
 * for minutes.
 */
function boundedLines(text: string): string {
  const lines: string[] = [];
  for (const raw of text.slice(-PARSE_LIMIT).split("\n")) {
    const line = raw.slice(0, LINE_LIMIT).trimEnd().replace(/\s{100,}/g, (run) => run.slice(0, 100));
    if (line || lines.at(-1)) lines.push(line);
  }
  return lines.join("\n");
}
