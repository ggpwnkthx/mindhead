import { withoutControls } from "./plain.ts";

export const TEST_HISTORY = 20;
export const TEST_COMMAND_LIMIT = 4096;
export const TEST_OUTPUT_LIMIT = 32 * 1024;
export const TEST_CASE_LIMIT = 500;
const CASE_TEXT_LIMIT = 64 * 1024;

export const TEST_FRAMEWORKS = ["bun", "jest", "vitest", "pytest", "go", "cargo", "mocha", "tap", "junit"] as const;
export type TestFramework = typeof TEST_FRAMEWORKS[number];
export type TestState = "passed" | "failed" | "skipped";
export type TestRunState = "running" | "passed" | "failed" | "errored" | "cancelled";

export interface TestCaseRef {
  suite?: string;
  file?: string;
  name: string;
}

export interface TestCase extends TestCaseRef {
  state: TestState;
  durationMs?: number;
  message?: string;
  location?: { file: string; line: number };
  output?: string;
}

export interface TestRunSummary {
  id: string;
  at: number;
  durationMs?: number;
  command: string;
  guessed?: boolean;
  by: "person" | "agent" | "mindhead";
  state: TestRunState;
  totals: Record<TestState, number>;
  /** False when the command gave no usable counts. */
  countsKnown?: boolean;
  exitCode?: number;
  framework?: TestFramework;
  message?: string;
}

export interface TestRun extends TestRunSummary {
  cases: TestCase[];
  output: string;
  truncated: boolean;
  diff: { newlyFailing: TestCaseRef[]; fixed: TestCaseRef[] };
}

export interface TestCommand {
  command: string;
  guessed: boolean;
}

export interface TestList {
  runs: TestRunSummary[];
  command?: TestCommand;
}

export const emptyTotals = (): TestRunSummary["totals"] => ({ passed: 0, failed: 0, skipped: 0 });
export const testRunSummary = ({ cases, output, truncated, diff, ...summary }: TestRun): TestRunSummary => summary;

export function testCommand(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.length > TEST_COMMAND_LIMIT || raw.includes("\0")) throw new Error("Enter a test command of at most 4096 characters");
  return raw.trim() || undefined;
}

const text = (raw: unknown, max: number) => typeof raw === "string" ? withoutControls(raw.slice(0, max)).trim() : "";
const count = (raw: unknown, max = 1e9) => typeof raw === "number" && Number.isFinite(raw) ? Math.min(max, Math.max(0, Math.round(raw))) : 0;
const array = (raw: unknown, max: number): any[] => Array.isArray(raw) ? raw.slice(0, max) : [];

export function testSummaryFrom(raw: any): TestRunSummary | undefined {
  if (typeof raw?.id !== "string" || !/^[\w-]{1,64}$/.test(raw.id)) return;
  const { state, by, totals } = raw;
  if (!["running", "passed", "failed", "errored", "cancelled"].includes(state) || !["person", "agent", "mindhead"].includes(by)) return;
  return {
    id: raw.id, state, by, command: text(raw.command, TEST_COMMAND_LIMIT),
    at: Math.min(count(raw.at, 8.64e15), Date.now()),
    durationMs: raw.durationMs === undefined ? undefined : count(raw.durationMs),
    guessed: raw.guessed === true || undefined,
    countsKnown: typeof raw.countsKnown === "boolean" ? raw.countsKnown : undefined,
    exitCode: raw.exitCode === undefined ? undefined : count(raw.exitCode, 255),
    totals: { passed: count(totals?.passed), failed: count(totals?.failed), skipped: count(totals?.skipped) },
    framework: TEST_FRAMEWORKS.includes(raw.framework) ? raw.framework : undefined,
    message: text(raw.message, 2000) || undefined,
  };
}

/** Applied in the workspace and again where its data crosses into the controller. */
export function testRunFrom(raw: any): TestRun | undefined {
  const summary = testSummaryFrom(raw);
  if (!summary) return;
  let remaining = CASE_TEXT_LIMIT;
  const keep = (raw: unknown, max: number) => {
    const value = text(raw, Math.min(remaining, max));
    remaining -= value.length;
    return value;
  };
  const ref = (c: any): TestCaseRef | undefined => {
    const name = keep(c?.name, 500);
    if (name) return { name, suite: keep(c?.suite, 500) || undefined, file: keep(c?.file, 1000) || undefined };
  };
  const cases = array(raw.cases, TEST_CASE_LIMIT).flatMap((c): TestCase[] => {
    if (!["passed", "failed", "skipped"].includes(c?.state)) return [];
    const named = ref(c);
    if (!named) return [];
    const file = keep(c.location?.file, 1000);
    const line = count(c.location?.line);
    return [{
      ...named, state: c.state, durationMs: c.durationMs === undefined ? undefined : count(c.durationMs),
      message: keep(c.message, 2000) || undefined, output: keep(c.output, 2000) || undefined,
      location: file && line ? { file, line } : undefined,
    }];
  });
  const refs = (raw: unknown) => array(raw, TEST_CASE_LIMIT).flatMap((c) => ref(c) ?? []);
  // Diff names already come from bounded cases, but get their own budget when read back.
  remaining = CASE_TEXT_LIMIT;
  const diff = { newlyFailing: refs(raw.diff?.newlyFailing), fixed: refs(raw.diff?.fixed) };
  const output = typeof raw.output === "string" ? raw.output : "";
  return { ...summary, cases, diff, output: withoutControls(output.slice(-TEST_OUTPUT_LIMIT)), truncated: raw.truncated === true || output.length > TEST_OUTPUT_LIMIT };
}
