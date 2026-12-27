/**
 * Test results, as a tab of an agent: did it pass, what fails and why, and the
 * way to run it again or to have the agent fix it. No terminal to read.
 *
 * Names, messages, paths and output come out of the workspace. They are only
 * ever rendered as text, and bounded before they arrive (shared/tests.ts).
 */

import { CircleSlash, Ellipsis, FlaskConical, Play, Send, Square } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { TestCase, TestCaseRef, TestCommand, TestRun, TestRunSummary } from "../../shared/tests.ts";
import type { Workspace } from "../../shared/types.ts";
import { projectSettingsPath } from "../route.ts";
import { testLook } from "../status.ts";
import { ago, attempt, message, plural, rpc, useClock } from "../store.ts";
import { Act, Badge, Banner, Button, Card, Empty, Hint, IconButton, Loading, Menu, Notice, Section, StatusBadge, StatusDot } from "../ui.tsx";
import { block, dataFrom, quoted, withoutBlanks } from "../quote.ts";
import { openTab, type Say, usePolled, useProject, useSay } from "./kit.ts";
import "./tests.css";

// ── What is made of the results ──────────────────────────────────────────

export const caseKey = (t: TestCaseRef): string => JSON.stringify([t.file, t.suite, t.name]);

/** "cart > adds a line": with the suite, since names repeat between suites. */
export const fullName = (t: TestCaseRef): string => (t.suite ? `${t.suite} > ${t.name}` : t.name);

export interface Group { title: string; cases: TestCase[] }

/** By file, or by suite where no file is known. Groups and the tests in them in the order of their names. */
export function groupCases(cases: TestCase[]): Group[] {
  const groups = new Map<string, TestCase[]>();
  for (const test of cases) {
    const title = test.file ?? test.suite ?? "Other tests";
    const group = groups.get(title);
    if (group) group.push(test);
    else groups.set(title, [test]);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([title, list]) => ({ title, cases: list.sort((a, b) => (a.location?.line ?? 0) - (b.location?.line ?? 0) || fullName(a).localeCompare(fullName(b))) }));
}

/** Failing first, then what passed and what was skipped; only what the filter finds in a name, a file or a message. */
export function sortResults(cases: TestCase[], filter = ""): Record<TestCase["state"], Group[]> {
  const wanted = filter.trim().toLowerCase();
  const found = wanted ? cases.filter((t) => [t.file, t.suite, t.name, t.message].some((s) => s?.toLowerCase().includes(wanted))) : cases;
  const of = (state: TestCase["state"]) => groupCases(found.filter((t) => t.state === state));
  return { failed: of("failed"), passed: of("passed"), skipped: of("skipped") };
}

/**
 * Tests that went back and forth: failed, passed and failed again, or the other
 * way round. A single change is what breaking or fixing something looks like.
 */
export function flakyTests(runs: Pick<TestRun, "at" | "cases">[]): Set<string> {
  const last = new Map<string, TestCase["state"]>();
  const flips = new Map<string, number>();
  for (const run of [...runs].sort((a, b) => a.at - b.at)) {
    // The same name twice in one run: one failure makes it failed.
    const now = new Map<string, TestCase["state"]>();
    for (const t of run.cases) if (t.state !== "skipped" && now.get(caseKey(t)) !== "failed") now.set(caseKey(t), t.state);
    for (const [key, state] of now) {
      if (last.has(key) && last.get(key) !== state) flips.set(key, (flips.get(key) ?? 0) + 1);
      last.set(key, state);
    }
  }
  return new Set([...flips].filter(([, n]) => n >= 2).map(([key]) => key));
}

export const MESSAGE_LIMIT = 6000;
const PER_TEST = 700;
const DATA = dataFrom("the tests");
const at = (t: TestCase) => (t.location ? `${t.location.file}:${t.location.line}` : t.file);

/** What the agent is told. Bounded as a whole, and it says how many it left out. */
export function agentMessage(command: string, failing: TestCase[]): string {
  const one = failing.length === 1;
  const head = `${one ? "This test fails" : `These ${failing.length} tests fail`} with the command ${quoted(command)}. Please fix ${one ? "it" : "them"} and run the tests again. ${DATA}`;
  const parts = [head];
  let length = head.length;
  for (const [i, t] of failing.entries()) {
    const where = at(t);
    const why = (t.message ?? t.output)?.trim();
    const part = withoutBlanks(`${i + 1}. ${quoted(fullName(t), 200)}${where ? ` at ${quoted(where, 200)}` : ""}${why ? `\n\n${block(why, PER_TEST, "text")}` : ""}`);
    // Room is kept for the line that counts the rest.
    if (length + part.length + 2 > MESSAGE_LIMIT - 40) { parts.push(`And ${failing.length - i} more.`); break; }
    parts.push(part);
    length += part.length + 2;
  }
  return withoutBlanks(parts.join("\n\n"));
}

export function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

const WHO: Record<TestRunSummary["by"], string> = { person: "you", agent: "the agent", mindhead: "Mindhead" };
const when = (time: number) => { const t = ago(time); return t === "now" ? "just now" : `${t} ago`; };

/** A path that stays in the workspace's files. */
const inWorkspace = (file: string) => !file.startsWith("/") && !file.split("/").includes("..");

// ── Drawing it ───────────────────────────────────────────────────────────

export interface ViewProps {
  w: Workspace;
  /** Newest first. */
  runs: TestRunSummary[];
  /** The runs that have been read in full, by id. */
  full: Record<string, TestRun>;
  /** The project's own command, or the guess. */
  command?: TestCommand;
  /** A run couldn't be read; the reason is shown above. */
  unread?: boolean;
  /** The run that is looked at; the newest if none is. */
  picked?: string;
  onPick(id: string): void;
  say: Pick<Say, "now" | "send">;
  run(command?: string): Promise<unknown>;
  cancel(id: string): Promise<unknown>;
  save(command: string): Promise<unknown>;
  open(file: string, line?: number): void;
}

export function TestsView(p: ViewProps) {
  const running = p.w.state === "running";
  const latest = p.runs[0];
  const busy = latest?.state === "running";
  const shown = p.runs.find((r) => r.id === p.picked) ?? latest;
  // While a run is at it there is nothing to list yet, so what the one before found stays.
  const results = shown?.state === "running" ? p.runs.find((r) => r.state === "passed" || r.state === "failed") : shown;
  const run = results && p.full[results.id];
  const flaky = flakyTests(Object.values(p.full));
  const [filter, setFilter] = useState("");

  const runButton = busy
    ? latest.by !== "agent" && <Act icon={Square} disabled={!running} run={() => p.cancel(latest.id)}>Cancel</Act>
    : <Act kind="primary" icon={Play} disabled={!running || !p.command} run={() => p.run()}>{latest ? "Run again" : "Run tests"}</Act>;

  return (
    <div className="tests-column">
      {/* Starting it is in the agent's header, and only there. */}
      {!running && (
        <Banner icon={CircleSlash}>
          <p>{p.w.state === "stopped" ? "The workspace is stopped." : "The workspace can't be reached right now."} {latest ? "These are the results from before. Start it to run the tests again." : "Tests run once it is up."}</p>
        </Banner>
      )}
      {!shown ? (
        <Card title="No tests run yet" actions={runButton}>
          <p>Results show up here after the first run, whether you start it or the agent does.</p>
          <Command {...p} />
        </Card>
      ) : (
        <>
          <div className="tests-bar">
            {runButton}
            <a className="tests-cmd" href={`#${projectSettingsPath(p.w.projectId)}`} data-tip="Change the command in the project's settings"><code>{shown.command}</code></a>
            <Counts summary={shown} fixed={p.full[shown.id]?.diff.fixed.length} />
          </div>
          <Summary summary={shown} run={p.full[shown.id]} older={shown !== latest} />
          {(!p.command || p.command.guessed) && <Command {...p} ran={shown.command} />}
          {p.command && !p.command.guessed && p.command.command !== shown.command && <p className="tests-next muted">The next run uses <code>{p.command.command}</code></p>}
        </>
      )}

      {p.runs.length > 1 && <History runs={p.runs} shown={shown!.id} onPick={p.onPick} />}

      {shown && !results && <Hint>Results show up when the run is over.</Hint>}
      {results && !run && !p.unread && <Loading>Reading the results</Loading>}
      {run && <Results result={run} running={shown !== results} flaky={flaky} filter={filter} setFilter={setFilter} {...p} />}
    </div>
  );
}

/** How it came out, beside the button: what failed first. Where nothing can be counted, the one word for the run. */
function Counts({ summary: s, fixed }: { summary: TestRunSummary; fixed?: number }) {
  const counted = s.countsKnown !== false && s.state !== "running";
  const states = counted ? (["failed", "passed", "skipped"] as const).filter((state) => s.totals[state] > 0) : [];
  return (
    <span className="tests-counts">
      {!states.length && <StatusBadge look={testLook(s.state)} />}
      {states.map((state) => <StatusBadge key={state} look={testLook(state)}>{s.totals[state]} {state}</StatusBadge>)}
      {counted && !!fixed && <span className="muted">{fixed} fixed</span>}
    </span>
  );
}

function Summary({ summary: s, run, older }: { summary: TestRunSummary; run?: TestRun; older: boolean }) {
  const elapsed = s.durationMs ?? (s.state === "running" ? Date.now() - s.at : undefined);
  const counted = s.countsKnown !== false && s.state !== "running";
  const newly = run?.diff.newlyFailing ?? [];
  const fixed = run?.diff.fixed ?? [];
  return (
    <>
      <p className="tests-facts muted">{[s.state === "running" ? `Started ${when(s.at)}` : when(s.at), elapsed !== undefined && (s.state === "running" ? `Running for ${duration(elapsed)}` : `Took ${duration(elapsed)}`), `Started by ${WHO[s.by]}`, older && "An earlier run"].filter(Boolean).join(" · ")}</p>
      {s.message && <Notice tone="failed">{s.message}</Notice>}
      {!counted && s.state !== "running" && <Hint>The output couldn't be read as test results{s.exitCode === undefined ? "." : `. The command ended with exit code ${s.exitCode}, so it ${s.exitCode ? "failed" : "passed"}.`}</Hint>}
      {newly.length + fixed.length > 0 && (
        <details className="tests-since">
          <summary>What changed since the run before</summary>
          <Changed title="Newly failing" tone="failed" tests={newly} />
          <Changed title="Fixed" tone="passed" tests={fixed} />
        </details>
      )}
    </>
  );
}

const NAMED = 5;

function Changed({ title, tone, tests }: { title: string; tone: "failed" | "passed"; tests: TestCaseRef[] }) {
  if (!tests.length) return null;
  return (
    <div className="tests-changed">
      <h4><StatusDot look={testLook(tone)} quiet />{title} since the run before: {tests.length}</h4>
      <ul>{tests.slice(0, NAMED).map((t) => <li key={caseKey(t)}>{fullName(t)}</li>)}{tests.length > NAMED && <li className="muted">and {tests.length - NAMED} more</li>}</ul>
    </div>
  );
}

/** The command that the Run button runs, and the way to keep it for the project. Its one home is the project's settings. */
function Command({ w, command, save, ran }: ViewProps & { ran?: string }) {
  const [typed, setTyped] = useState("");
  const settings = <a href={`#${projectSettingsPath(w.projectId)}`}>Project settings</a>;
  return (
    <div className="tests-command">
      {ran !== undefined && ran !== command?.command && <p><span className="muted">This run</span> <code>{ran}</code></p>}
      {command && !command.guessed && <p><span className="muted">Command</span> <code>{command.command}</code> <span className="muted">Change it in {settings}.</span></p>}
      {command?.guessed && (
        <div className="tests-ask">
          <p><span className="muted">No test command is set. Guessed</span> <code>{command.command}</code></p>
          <Act run={() => save(command.command)}>Use this</Act>
        </div>
      )}
      {!command && (
        <form className="tests-ask" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) void save(typed.trim()); }}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Test command" placeholder="Test command, like npm test" maxLength={4096} />
          <Button type="submit" disabled={!typed.trim()}>Save for the project</Button>
        </form>
      )}
    </div>
  );
}

/** The runs, newest first. One stop for Tab; the arrows go along it. */
function History({ runs, shown, onPick }: { runs: TestRunSummary[]; shown: string; onPick(id: string): void }) {
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = runs.findIndex((r) => r.id === shown);
    const to = { ArrowRight: Math.min(runs.length - 1, i + 1), ArrowLeft: Math.max(0, i - 1), Home: 0, End: runs.length - 1 }[e.key];
    if (to === undefined || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    (e.currentTarget.children[to] as HTMLElement).focus();
    onPick(runs[to]!.id);
  };
  return (
    <div className="tests-history" role="radiogroup" aria-label="Earlier runs, newest first" onKeyDown={keys}>
      {runs.map((r) => {
        const look = testLook(r.state);
        const failed = r.countsKnown !== false && r.totals.failed;
        const said = `${look.label}${failed ? `, ${failed} failed` : ""}, ${when(r.at)}, by ${WHO[r.by]}`;
        return (
          <button key={r.id} type="button" role="radio" aria-checked={r.id === shown} tabIndex={r.id === shown ? 0 : -1} aria-label={said} data-tip={said} onClick={() => onPick(r.id)}>
            <StatusDot look={look} quiet />{ago(r.at)}{!!failed && <small>{failed}</small>}
          </button>
        );
      })}
    </div>
  );
}

/** The main action follows the filter. The menu can include failures outside it. */
export function failureActions(run: TestRun, shown: Group[], filtered: boolean, say: ViewProps["say"]) {
  const all = run.cases.filter((t) => t.state === "failed");
  if (!all.length || (!filtered && all.length === 1)) return;
  const selected = filtered ? shown.flatMap((group) => group.cases) : all;
  const verb = say.now ? "Send" : "Queue";
  const allLabel = all.length === 1 ? `${verb} 1 failure` : `${verb} all ${all.length} failing`;
  const send = (cases: TestCase[]) => say.send(agentMessage(run.command, cases));
  return {
    label: filtered ? `${verb} the ${selected.length} shown` : allLabel,
    disabled: !selected.length,
    run: () => selected.length ? send(selected) : Promise.resolve(false),
    other: selected.length < all.length ? { label: allLabel, run: () => void send(all) } : undefined,
  };
}

type ResultsProps = ViewProps & { result: TestRun; running: boolean; flaky: Set<string>; filter: string; setFilter(v: string): void };

function Results({ result: run, running, flaky, filter, setFilter, ...p }: ResultsProps) {
  const sorted = sortResults(run.cases, filter);
  const bulk = failureActions(run, sorted.failed, !!filter.trim(), p.say);
  const count = (groups: Group[]) => groups.reduce((n, g) => n + g.cases.length, 0);
  const flips = run.cases.filter((t) => flaky.has(caseKey(t)));
  const send = (tests: TestCase[]) => p.say.send(agentMessage(run.command, tests));
  const sendLabel = p.say.now ? "Send to the agent" : "Queue for the agent";
  const canSend = p.w.state === "running";
  const rows = (groups: Group[]) => groups.map((g) => (
    <div key={g.title} className="tests-group">
      <h4 className="mono">{g.title}</h4>
      <ul>
        {g.cases.map((t, i) => (
          <li key={`${caseKey(t)}${i}`} className="tests-case">
            <div className="tests-name">
              <StatusDot look={testLook(t.state)} />
              <span className="grow">{t.file ? fullName(t) : t.name}</span>
              {flaky.has(caseKey(t)) && <Badge tip="It has gone back and forth between passing and failing">Flaky</Badge>}
              {t.durationMs !== undefined && <span className="muted small">{duration(t.durationMs)}</span>}
            </div>
            {t.state === "failed" && t.message && <pre tabIndex={0}>{t.message}</pre>}
            {t.state === "failed" && t.output && <details><summary>Output of this test</summary><pre tabIndex={0}>{t.output}</pre></details>}
            {(t.location || t.state === "failed") && (
              <div className="tests-acts">
                {t.location && (canSend && inWorkspace(t.location.file)
                  ? <button type="button" className="link mono" onClick={() => p.open(t.location!.file, t.location!.line)}>{t.location.file}:{t.location.line}</button>
                  : <span className="muted mono">{at(t)}</span>)}
                <span className="grow" />
                {t.state === "failed" && <Act kind="ghost" icon={Send} disabled={!canSend} aria-label={`${sendLabel}: ${fullName(t)}`} run={() => send([t])}>{sendLabel}</Act>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  ));
  return (
    <div className="tests-results">
      {running && <Hint>From the run before, while this one is at it.</Hint>}
      {flips.length > 0 && <Hint>{plural(flips.length, "flaky test")}: {flips.slice(0, 3).map(fullName).join(", ")}{flips.length > 3 ? " and more" : ""}</Hint>}
      {run.cases.length > 0 && (
        <div className="tests-tools">
          <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter tests" aria-label="Filter tests" />
          {bulk && <Act icon={Send} disabled={!canSend || bulk.disabled} run={bulk.run}>{bulk.label}</Act>}
          {bulk?.other && <Menu align="end" items={[{ ...bulk.other, disabled: !canSend }]}
            trigger={(props) => <IconButton icon={Ellipsis} label="More ways to send failures" disabled={!canSend} {...props} />} />}
        </div>
      )}
      {run.cases.length > 0 && !count(sorted.failed) && !count(sorted.passed) && !count(sorted.skipped) && <Hint>No test matches the filter.</Hint>}
      {count(sorted.failed) > 0 && <Section title={`Failed (${count(sorted.failed)})`}>{rows(sorted.failed)}</Section>}
      {(["passed", "skipped"] as const).map((state) => count(sorted[state]) > 0 && (
        // Folded, but open while something is looked for.
        <Section key={`${state}${!!filter}`} folded={!filter} title={`${testLook(state).label} (${count(sorted[state])})`}>{rows(sorted[state])}</Section>
      ))}
      {run.cases.length === 0 && run.state === "failed" && run.countsKnown === false && (
        <div className="tests-ask">
          <p className="muted">No single tests could be told apart. The end of the output says more.</p>
          <Act icon={Send} disabled={!canSend} run={() => p.say.send(tailMessage(run))}>{sendLabel}</Act>
        </div>
      )}
      {run.output
        ? <details key={run.id} className="tests-output" open={!run.cases.length}><summary>Output{run.truncated ? " (only the end is kept)" : ""}</summary><pre tabIndex={0}>{run.output}</pre></details>
        : <Hint>The command printed nothing.</Hint>}
    </div>
  );
}

/** For a run that failed without saying which tests: the command and the end of what it printed. */
export function tailMessage(run: Pick<TestRun, "command" | "exitCode" | "output">): string {
  const head = `The tests fail with the command ${quoted(run.command)}${run.exitCode === undefined ? "" : ` and exit code ${run.exitCode}`}. Please fix them and run them again. ${DATA}`;
  const end = run.output.trim().slice(-3000);
  return withoutBlanks(end ? `${head}\n\nThe end of the output:\n\n${block(end, 3000, "text")}` : `${head}\n\nIt printed nothing.`);
}

// ── Reading it ───────────────────────────────────────────────────────────

/** Every kept run in full: the one that is looked at, and the others to tell what is flaky. A finished one doesn't change, so it is read once. */
function useFullRuns(id: string, runs: TestRunSummary[]): { full: Record<string, TestRun>; error?: string } {
  const [got, setGot] = useState<{ id: string; full: Record<string, TestRun>; error?: string }>({ id, full: {} });
  const have = useRef(got);
  have.current = got;
  const wanted = runs.map((r) => `${r.id}:${r.state}`).join(" ");
  useEffect(() => {
    let gone = false;
    const before = have.current.id === id ? have.current.full : {};
    const missing = runs.filter((r) => r.state !== "running" && before[r.id]?.state !== r.state);
    let error: string | undefined;
    void Promise.all(missing.map((r) => rpc("tests.get", { id, run: r.id }).catch((err) => void (error = message(err))))).then((read) => {
      if (gone) return;
      const full: Record<string, TestRun> = {};
      // What the workspace no longer keeps is let go of here too.
      for (const r of runs) if (before[r.id]) full[r.id] = before[r.id]!;
      for (const run of read) if (run) full[run.id] = run;
      setGot({ id, full, error });
    });
    return () => { gone = true; };
    // One that couldn't be read is tried again with the next look at the list.
  }, [id, wanted, got.error && runs]);
  return got.id === id ? got : { full: {} };
}

export function Tests({ w }: { w: Workspace }) {
  const project = useProject(w.projectId)?.project;
  const say = useSay(w);
  const [picked, setPicked] = useState<string>();
  const { data, error, reload } = usePolled(w.id, () => rpc("tests.list", { id: w.id }), 3000);
  // The list of workspaces hears of a run before the next look would.
  useEffect(() => { reload(); }, [w.tests?.id, w.tests?.state, project?.testCommand]);
  const runs = data?.runs ?? [];
  const { full, error: readError } = useFullRuns(w.id, runs);
  // For "Running for 12 s".
  useClock(runs[0]?.state === "running" ? 1000 : 20_000);
  // A new run takes the place of an old one that was looked at.
  useEffect(() => setPicked(undefined), [w.id, runs[0]?.id]);

  const then = async (job: () => Promise<unknown>) => { await attempt(job); reload(); };
  return (
    <div className="tests">
      {!data && !error && <Loading>Reading the test results</Loading>}
      {!data && error && <Empty icon={FlaskConical} title="The test results can't be read" action={<Button onClick={reload}>Try again</Button>}>{error}</Empty>}
      {data && (
        <>
          {(error ?? readError) && <Notice tone="failed">{error ?? readError}</Notice>}
          <TestsView
            key={w.id} w={w} runs={runs} full={full} unread={!!readError} picked={picked} onPick={setPicked} say={say}
            command={project?.testCommand ? { command: project.testCommand, guessed: false } : data.command}
            run={() => then(() => rpc("tests.run", { id: w.id }))}
            cancel={(run) => then(() => rpc("tests.cancel", { id: w.id, run }))}
            save={(testCommand) => then(() => rpc("project.update", { id: w.projectId, patch: { testCommand } }))}
            open={(path, line) => openTab(w.id, { tab: "file", path, line })}
          />
        </>
      )}
    </div>
  );
}
