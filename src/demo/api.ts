/**
 * The demo's answers to every method of the API. The type is made from the
 * real one, so a method that is added there has to get its answer here, in
 * the shape the window expects.
 *
 * Reads answer from the fixture. Writes change the state in memory where that
 * is cheap, and otherwise only say that they went well. Nothing reaches a
 * machine, a service or a file.
 */

import { router } from "./catalog.ts";
import type { ApiMethod, ApiParams, ApiResult } from "../server/api.ts";
import { crewOf, type Crew, type GitKind, type RestartEvent, type RoomInfo, type Workspace } from "../shared/types.ts";
import { FIXED_SKILLS, skillWhen, type SkillPick } from "../shared/skills.ts";
import { fillAtStart, type FillIn } from "../shared/snippets.ts";
import type { DemoBackend } from "./backend.ts";
import { DemoConversations } from "./conversations.ts";
import * as hunks from "../guest/hunks.ts";
import * as repo from "./repo.ts";
import { DEMO_GUESSES, DEMO_TEST_TIME, demoTestResult, demoTests } from "./tests.ts";
import { TEST_HISTORY, emptyTotals, testRunSummary, type TestRun } from "../shared/tests.ts";
import { USAGE_ASK_GAP, type UsageRefresh } from "../shared/usage.ts";
import { withEvent } from "../shared/history.ts";
import { inTurn, whyNotArchived } from "../shared/organizing.ts";
import { leadBusy } from "../shared/lead.ts";
import { atPrompt, AtPrompt, type Force, promptLine } from "../shared/prompt.ts";
import { demoIssues } from "./issues.ts";
import { demoFetched, demoPublicSkill, demoSkillText } from "./public-skills.ts";
import { search } from "./search.ts";
import { demoSshApi } from "./ssh-keys.ts";
import { sessionFor } from "./terminals.ts";
import { auditOf, demoRoles, sha, summaryOf, terminal } from "./state.ts";

export type DemoApi = { [M in ApiMethod]: (params: ApiParams<M>) => ApiResult<M> | Promise<ApiResult<M>> };

const base64 = (text: string) => Buffer.from(text).toString("base64");

/** `dataPort` answers with JSON, for a port that is no web page. */
export function demoApi(demo: DemoBackend, previewPort: number, dataPort = previewPort): DemoApi {
  const change = demo.change.bind(demo);
  const conversations = new DemoConversations(demo);
  let ids = 0;
  const testRuns = demoTests();
  const newId = (kind: string) => `${kind}_demo${++ids}`;
  const project = (id: string) => {
    const found = demo.state().projects.find((p) => p.id === id);
    if (!found) throw new Error("there is no such project");
    return found;
  };
  const host = (id: string) => {
    const found = demo.state().hosts.find((h) => h.id === id);
    if (!found) throw new Error("there is no such host");
    return found;
  };
  const edit = (id: string, patch: Partial<Workspace>) => change(() => Object.assign(demo.workspace(id), patch));
  const start = (id: string) => { const q = demo.state().queued[id]; if (q) Object.assign(q, { held: undefined, ready: !q.paused }); return edit(id, { state: "running", detail: undefined, progress: undefined, archivedAt: undefined, terminals: [terminal(id, "agent")], agent: { state: "idle", since: Date.now() } }); };
  const stop = (id: string) => { const q = demo.state().queued[id]; if (q) q.ready = false; return edit(id, { state: "stopped", terminals: [], ports: [], agent: { state: "none", since: Date.now() } }); };
  const answer = (id: string, text: string) => change((s) => {
    const item = s.inbox.find((i) => i.id === id);
    if (!item || item.answeredAt !== undefined) throw new Error("that request was dealt with already");
    Object.assign(item, { answer: text, answeredAt: Date.now() });
    const w = s.workspaces.find((x) => x.id === item.workspaceId);
    if (w && item.kind === "ask") w.agent = { state: "working", since: Date.now(), turn: { at: Date.now() } };
  });
  const queue = (workspaceId: string) => (demo.state().queued[workspaceId] ??= { items: [], ready: false });
  const queued = (id: string, own?: string) => {
    for (const [workspaceId, q] of Object.entries(demo.state().queued)) {
      const item = q.items.find((m) => m.id === id);
      if (!item) continue;
      if (own !== undefined && own !== workspaceId) throw new Error("that message is in another agent's queue");
      return { q, item };
    }
    throw new Error("that message has gone out already");
  };
  /** The windows that have a message open, and what was put back already, by its id: as in core/queue.ts. */
  const editors = new Map<string, Set<string>>();
  const back = new Set<string>();
  const repoSkill = (id: string, commit?: string) => {
    const skill = demo.state().skillRepos.flatMap((r) => r.skills).find((k) => k.id === id && (commit === undefined || k.commit === commit));
    if (!skill) throw new Error("Choose a skill at the current commit");
    return skill;
  };
  const pickSkill = (pick: SkillPick) => {
    const id = typeof pick === "string" ? pick : pick.id;
    const s = demo.state();
    if (id.includes("/")) {
      const skill = repoSkill(id, typeof pick === "string" ? undefined : pick.commit);
      if (skill.why) throw new Error(skill.why);
      const { name, rev, repository, commit, path } = skill;
      return { id: name, pick: id, rev, source: { repository, commit, path } };
    }
    const skill = s.skills.find((k) => k.id === id);
    if (!skill) throw new Error(`there is no skill "${id}"`);
    return { id, pick: id, rev: "demo", source: skill.source };
  };
  const fixedSkills = (w: Workspace) => w.skillsFixed || demo.state().tasks.some((t) => t.workspaceId === w.id);
  const skillHarness = (id: string) => demo.state().harnesses.find((h) => h.id === id);
  const create = (p: ApiParams<"workspace.create"> & Pick<Workspace, "role" | "issue">) => change((s) => {
    const config = project(p.projectId);
    const id = newId("w");
    const name = p.name || `task-${ids}`;
    const harness = p.harness ?? config.defaults.harness;
    if (p.skills?.length && !skillHarness(harness)?.takesSkills) throw new Error("Pick a harness that takes skills");
    const givenSkills = p.skills?.map(pickSkill);
    const hostId = p.hostId ?? config.defaults.host;
    const vms = p.vms ?? config.defaults.vms ?? "off";
    const w: Workspace = {
      id, name, projectId: config.id, hostId, harness, model: p.model, role: p.role, prompt: p.prompt && p.fillIn ? fillAtStart(p.prompt, { name, branch: `mindhead/${name}` }, p.fillIn) : p.prompt, asked: p.fillIn ? p.prompt : undefined, issue: p.issue,
      branch: `mindhead/${name}`, base: sha("main"), nested: config.defaults.nested, egress: config.defaults.egress, limits: config.defaults.limits, image: "", createdAt: Date.now(),
      vms, kvm: vms === "kvm" ? s.hosts.find((h) => h.id === hostId)?.facts?.kvm : undefined,
      state: "creating", detail: "Get the images", terminals: [], ports: [], agent: { state: "none", since: Date.now() },
      skills: givenSkills?.map((g) => g.pick), givenSkills,
      progress: { steps: [{ id: "images", label: "Get the images", state: "doing", startedAt: Date.now() }, { id: "containers", label: "Create the containers", state: "todo" }, { id: "agent", label: "Start the agent", state: "todo" }], log: "The demo makes no containers, so this stays as it is.\n" },
    };
    s.workspaces.push(w);
    return w;
  });
  const put = <T extends { id: string }>(list: T[], item: T) => {
    const at = list.findIndex((x) => x.id === item.id);
    if (at < 0) list.push(item);
    else list[at] = item;
    return item;
  };
  const drop = <T extends { id: string }>(list: T[], id: string) => void list.splice(0, list.length, ...list.filter((x) => x.id !== id));
  /** Workspaces, with all that hangs on them. Gives back where their work would be saved. */
  const takeAway = (gone: Workspace[], force = false) => change((s) => {
    const ids = new Set(gone.map((w) => w.id));
    const stays = (x: { workspaceId: string }) => !ids.has(x.workspaceId);
    s.workspaces = s.workspaces.filter((w) => !ids.has(w.id));
    s.inbox = s.inbox.filter((i) => stays(i) && !ids.has(i.to));
    s.notes = s.notes.filter(stays);
    s.forwards = s.forwards.filter(stays);
    s.previews = s.previews.filter(stays);
    for (const id of ids) { delete s.queued[id]; delete s.untold[id]; }
    for (const d of s.devices) {
      d.workspaces = d.workspaces.filter((id) => !ids.has(id));
      if (d.user && !stays(d.user)) d.user = undefined;
    }
    // One that never got as far as having code has nothing to save.
    return force ? [] : gone.filter((w) => w.changes).map((w) => `refs/mindhead/${w.id}/snapshot`);
  });
  const leadOf = (projectId: string) => demo.state().workspaces.find((w) => w.projectId === projectId && w.role);
  const told = (p: { projectId: string; goal?: string; force?: Force }) => {
    const lead = leadOf(p.projectId);
    if (lead?.state === "running" && p.goal?.trim()) say(lead.id, p.goal, p.force);
    return lead;
  };
  const begin = (p: { projectId: string; goal?: string; hostId?: string; fillIn?: FillIn; force?: Force }) => told(p) ?? create({ projectId: p.projectId, name: `${project(p.projectId).name}-lead`, prompt: p.goal, fillIn: p.fillIn, role: "orchestrator", hostId: p.hostId });
  /** As the controller does: at a prompt in its terminal nothing is typed without a word more. */
  const mayType = (id: string, force?: Force) => {
    const { agent } = demo.workspace(id);
    if (!force && atPrompt(agent)) throw new AtPrompt(promptLine(agent));
  };
  const say = (id: string, text: string, force?: Force) => {
    mayType(id, force);
    conversations.say(id, text);
    edit(id, { agent: { state: "working", since: Date.now(), turn: { at: Date.now() } } });
    return "sent" as const;
  };
  const room = (p: { provider?: string; way?: number; hostId?: string }): RoomInfo => ({ id: newId("room"), provider: p.provider, name: p.provider ?? "A service", way: p.way ?? 0, hostId: p.hostId ?? "local", state: "making", detail: "The demo has no rooms to sign in in" });
  const restart = ({ id, force, ...wish }: ApiParams<"workspace.restart">): Awaited<ApiResult<"workspace.restart">> => {
    const w = demo.workspace(id);
    if (!["running", "stopped", "error"].includes(w.state)) throw new Error(`${w.name} isn't ready to restart. Try again in a moment`);
    const running = w.state === "running";
    const harness = wish.harness ?? w.harness;
    const other = harness !== w.harness;
    if (other && harness === "shell") throw new Error("A shell can't take a handover. Pick an agent");
    if (!skillHarness(harness)?.takesSkills && ((wish.skills ?? w.skills)?.length || (wish.publicSkills ?? w.publicSkills)?.length)) throw new Error(`${skillHarness(harness)?.name ?? harness} has no skills folder`);
    const given = wish.skills?.map(pickSkill);
    if (running && !force && atPrompt(w.agent)) throw new Error(`${w.name} waits at a prompt in its terminal. Answer it first or restart with --force`);
    const cut = running && inTurn(w.agent);
    // No turn ends by itself in the demo, so it stays lined up until somebody takes it back or restarts it now.
    if (cut && !force) return { workspace: edit(id, { restartPending: { ...wish, skills: given?.map((g) => g.pick), by: "person", at: Date.now() }, restartError: undefined }), queued: true };
    const now = Date.now();
    const settings = (x: Workspace) => ({ harness: x.harness, model: x.model, skills: x.skills, publicSkills: x.publicSkills });
    const from = settings(w);
    return change((s) => {
      Object.assign(w, {
        harness, model: other || wish.model !== undefined ? wish.model || undefined : w.model,
        ...(given ? { skills: given.map((g) => g.pick), givenSkills: given } : {}), publicSkills: wish.publicSkills ?? w.publicSkills,
        restartPending: undefined, restartError: undefined, ...(other ? { version: skillHarness(harness)?.version, previousHarnesses: [...new Set([...(w.previousHarnesses ?? []), w.harness])] } : {}),
      });
      const event: RestartEvent = { at: now, what: "restarted", by: "person", detail: { from, to: settings(w) } };
      const task = s.tasks.find((t) => t.workspaceId === id);
      if (task) Object.assign(task, settings(w), running ? { history: withEvent(task.history, event) } : {});
      if (running) {
        w.restarts = [...(w.restarts ?? []), event];
        w.terminals = [terminal(id, "agent"), ...w.terminals.filter((t) => t.kind !== "agent" && !other)];
        w.agent = cut || other ? { state: "working", since: now, turn: { at: now } } : { state: "idle", since: now };
      }
      return { workspace: w, queued: false };
    });
  };
  const none = () => {};
  /** What listens there. The atlas project is an API, so its ports aren't pages. */
  const behind = (p: { id: string }) => (demo.workspace(p.id).projectId === "p_atlas" ? dataPort : previewPort);

  return {
    "state": () => demo.state(),
    "tests.list": (p) => {
      const { projectId } = demo.workspace(p.id);
      const own = project(projectId).testCommand;
      return { runs: (testRuns[p.id] ?? []).map(testRunSummary), command: own ? { command: own, guessed: false } : DEMO_GUESSES[projectId] };
    },
    // A short wait lets somebody see the earlier results and cancel the run.
    "tests.run": (p) => {
      const w = demo.workspace(p.id);
      const command = p.command ?? project(w.projectId).testCommand ?? DEMO_GUESSES[w.projectId]?.command;
      if (w.state !== "running") throw new Error("Start the workspace to run tests");
      if (!command) throw new Error("No test command is set, and none could be guessed");
      const runs = (testRuns[p.id] ??= []);
      if (runs[0]?.state === "running") throw new Error("Tests are already running");
      const previous = runs.find((r) => r.state === "passed" || r.state === "failed");
      const run: TestRun = { id: newId("tr"), at: Date.now(), command, by: "person", state: "running", totals: emptyTotals(), cases: [], output: "", truncated: false, diff: { newlyFailing: [], fixed: [] } };
      runs.unshift(run);
      if (runs.length > TEST_HISTORY) runs.pop();
      edit(p.id, { tests: testRunSummary(run) });
      setTimeout(() => {
        if (run.state !== "running" || !demo.state().workspaces.some((w) => w.id === p.id)) return;
        Object.assign(run, demoTestResult(run, previous));
        edit(p.id, { tests: testRunSummary(run) });
      }, DEMO_TEST_TIME).unref();
      return testRunSummary(run);
    },
    "tests.cancel": (p) => {
      const run = testRuns[p.id]?.find((r) => r.id === p.run && r.state === "running");
      if (!run) throw new Error("That test run is no longer running");
      Object.assign(run, { state: "cancelled", durationMs: Date.now() - run.at, message: "Test run cancelled" });
      edit(p.id, { tests: testRunSummary(run) });
      return testRunSummary(run);
    },
    "tests.get": (p) => {
      const run = testRuns[p.id]?.find((r) => r.id === p.run);
      if (!run) throw new Error("That test run isn't available");
      return run;
    },
    // There is no proxy: the demo's page brings the script itself, see preview.ts.
    "preview.open": (p) => change((s) => {
      const origin = `http://localhost:${behind(p)}`;
      if (!s.previews.some((x) => x.workspaceId === p.id && x.port === p.port)) s.previews.push({ workspaceId: p.id, port: p.port, url: `${origin}/`, origin });
      if (!s.forwards.some((x) => x.workspaceId === p.id && x.port === p.port)) s.forwards.push({ workspaceId: p.id, port: p.port, localPort: behind(p) });
      return { url: `${origin}/`, origin };
    }),
    "preview.close": (p) => change((s) => void (s.previews = s.previews.filter((x) => x.workspaceId !== p.id || x.port !== p.port))),

    "activity.list": (p) => conversations.list(p),

    "host.add": (p) => change((s) => put(s.hosts, { id: newId("h"), name: p.name || p.target, ssh: { target: p.target, port: p.port, identityFile: p.identityFile }, engine: p.engine, state: "offline", error: "The demo connects to no machine.", starting: 0, startsFailed: 0 })),
    "host.update": (p) => change(() => Object.assign(host(p.id), p)),
    "host.remove": (p) => change((s) => drop(s.hosts, p.id)),
    "host.probe": none,
    "host.prune": () => [],

    "project.add": (p) => change((s) => {
      const name = p.name || p.source.replace(/\/+$/, "").split("/").at(-1)!.replace(/\.git$/, "") || "project";
      return put(s.projects, { ...s.projects[0]!, id: newId("p"), name, source: p.source, orchestrator: undefined });
    }),
    "project.update": (p) => change(() => Object.assign(project(p.id), p.patch, { id: p.id, defaults: { ...project(p.id).defaults, ...p.patch.defaults } })),
    "project.remove": (p) => {
      const { name } = project(p.id);
      const all = demo.state().workspaces.filter((w) => w.projectId === p.id);
      if (all.length && !p.agents) throw new Error("remove its agents first");
      // As for real: the work on a host that is away can't be saved, so that one stays, and the project with it.
      const stuck = p.force ? [] : all.filter((w) => w.state === "unreachable");
      const saved = takeAway(all.filter((w) => !stuck.includes(w)), p.force);
      if (stuck.length) throw new Error(`${name} stays, because not everything in it could be removed. ${stuck.map((w) => `${w.name}: couldn't save its work, so it stays: ${w.detail?.split("\n")[0]}. Remove it with "force" to lose the work.`).join("; ")}`);
      return change((s) => {
        drop(s.projects, p.id);
        for (const k of s.sshKeys) k.projects = k.projects.filter((id) => id !== p.id);
        s.tasks = s.tasks.filter((t) => t.projectId !== p.id);
        s.schedules = s.schedules.filter((x) => x.projectId !== p.id);
        return { saved };
      });
    },
    "project.branches": () => ["main", "release/2.0", "mindhead/storefront-lead"],
    "project.found": () => [
      { name: "acme/design-system", url: "https://github.com/acme/design-system.git", host: "github.com", at: new Date(Date.now() - 86_400_000).toISOString(), private: true },
      { name: "you/dotfiles", url: "https://github.com/you/dotfiles.git", host: "github.com", at: new Date(Date.now() - 9 * 86_400_000).toISOString() },
    ],
    "project.issues": (p) => demoIssues(p.id),

    "workspace.create": (p) => create(p),
    "workspace.fromIssue": (p) => {
      const issue = demoIssues(p.projectId).find((i) => i.number === p.number);
      if (!issue) throw new Error(`there is no open issue #${p.number}`);
      return create({ ...p, prompt: `Work on issue #${p.number}: ${issue.title}`, issue: { number: issue.number, title: issue.title, url: issue.url } });
    },
    "workspace.start": (p) => void start(p.id),
    "workspace.rename": (p) => edit(p.id, { name: p.name }),
    "workspace.model": (p) => edit(p.id, { model: p.model || undefined }),
    "models.endpoints": ({ model }) => model?.includes("/anthropic/") ? [
      { name: "Anthropic", tag: "anthropic", price: [3, 15], context: 1000000, speed: 72, quantization: "bf16" },
      { name: "Amazon Bedrock", tag: "amazon-bedrock", price: [3.3, 16.5], context: 200000, speed: 51, quantization: "unknown" },
    ] : [
      { name: "DeepInfra", tag: "deepinfra/fp8", price: [0.16, 0.80], context: 128000, speed: 91, quantization: "fp8" },
      { name: "Together", tag: "together", price: [0.3, 1], context: 256000, speed: 125, quantization: "bf16" },
    ],
    "models.catalog": ({ projectId, harness }) => demo.state().models[projectId]?.[harness]?.browse?.length ? [{ ...router, models: router.models.slice(0, 63), notice: "The OpenRouter key limits the list to 63 of 84 models." }] : [],
    "workspace.usage": (p) => {
      const w = demo.workspace(p.id);
      const busy = w.agent.state === "working";
      return demoRoles(w).map((role) => ({ role, cpu: role === "workspace" ? (busy ? 74 : 3) : 1, memoryBytes: (role === "workspace" ? 1400 : role === "engine" ? 260 : role === "vm" ? 512 : 24) * 2 ** 20 }));
    },
    "workspace.others": () => ["dev-server"],
    "workspace.renew": none,
    "workspace.restart": restart,
    "workspace.restart.cancel": (p) => edit(p.id, { restartPending: undefined }),
    "workspace.restart.dismiss": (p) => edit(p.id, { restartError: undefined }),
    "workspace.stop": (p) => void stop(p.id),
    "workspace.pin": (p) => edit(p.id, { pinnedAt: p.pinned === false ? undefined : Date.now() }),
    "workspace.archive": (p) => {
      const w = demo.workspace(p.id);
      const q = queue(p.id);
      if (p.archived === false) {
        const { archivedAt, archivedRunning: ran } = w;
        if (!archivedAt) return {};
        if (q.pausedBy) Object.assign(q, { paused: undefined, pausedBy: undefined });
        q.held = "Its workspace is stopped.";
        edit(p.id, { archivedAt: undefined, archivedRunning: undefined });
        if (!ran) return {};
        start(p.id);
        return { started: true, cut: ran.cut };
      }
      if (w.archivedAt) return {};
      const why = whyNotArchived(w, demo.state().workspaces);
      if (why) throw new Error(why);
      const archivedRunning = w.state === "running" || w.state === "unreachable" ? { cut: inTurn(w.agent) } : undefined;
      stop(p.id);
      if (!q.paused) Object.assign(q, { paused: true, pausedBy: "archiving" });
      q.held = "Its workspace is archived.";
      edit(p.id, { archivedAt: Date.now(), archivedRunning });
      return {};
    },
    "workspace.remove": (p) => change((s) => { demo.workspace(p.id); drop(s.workspaces, p.id); drop(s.inbox.filter((i) => i.workspaceId === p.id), p.id); return {}; }),
    "workspace.audit": (p) => {
      const w = demo.workspace(p.id);
      return change(() => (w.audit = auditOf(w, Date.now())));
    },
    "workspace.blocked": (p) => demo.workspace(p.id).egress.mode === "open" ? [] : [
      { at: new Date(Date.now() - 4 * 60_000).toISOString(), host: "telemetry.example.net", port: 443, why: "not on the list" },
      { at: new Date(Date.now() - 2 * 60_000).toISOString(), host: "169.254.169.254", port: 80, why: "a private address" },
    ],
    "workspace.allow": (p) => void edit(p.id, { egress: { mode: "allowlist", allow: p.allow } }),
    "workspace.publish": (p) => {
      const w = demo.workspace(p.id);
      edit(p.id, { origin: { behind: 0, at: Date.now(), published: { branch: p.branch || w.branch, head: w.changes?.head ?? sha(p.id), merged: false } } });
      return { message: `Pushed to ${p.branch || w.branch}. (The demo pushes nothing.)` };
    },
    "workspace.pull": (p) => `${demo.workspace(p.id).branch} is up to date in ${p.folder}. (The demo writes nothing.)`,
    "workspace.pr": (p) => {
      const pr = demo.workspace(p.id).pr ?? { number: 1, url: "https://example.com/pr/1", state: "OPEN" };
      return { status: { ...pr, failing: [{ name: "test", url: pr.url }], comments: [{ author: "sam", body: "Please add a test for the last page." }] }, feedback: "The check \"test\" fails, and sam asks for a test for the last page." };
    },

    "agent.launch": (p) => {
      const t = terminal(p.id, "agent");
      edit(p.id, { terminals: [t, ...demo.workspace(p.id).terminals.filter((x) => x.kind !== "agent")], agent: { state: p.prompt ? "working" : "idle", since: Date.now() } });
      return t;
    },
    "agent.say": (p) => say(p.id, p.text, p.force),
    "agent.read": (p) => {
      const w = demo.workspace(p.id);
      const t = w.terminals.find((x) => x.kind === "agent");
      return t ? sessionFor(w, t).screen.replace(/\x1b\[[0-9;]*m/g, "").split("\r\n").slice(-(p.lines ?? 80)).join("\n") : "";
    },
    "search": (p) => search(demo.state(), conversations, p.query, p),

    "queue.add": (p) => change(() => {
      const q = queue(p.workspaceId);
      const item = { id: newId("q"), workspaceId: p.workspaceId, text: p.text, pos: q.items.length, at: Date.now() };
      q.items.push(item);
      return item;
    }),
    "queue.update": (p) => change(() => Object.assign(queued(p.id, p.workspaceId).item, { text: p.text })),
    "queue.hold": (p) => change((s) => {
      const windows = editors.get(p.id) ?? new Set();
      editors.set(p.id, windows);
      if (p.on) windows.add(p.by ?? "");
      else windows.delete(p.by ?? "");
      for (const q of Object.values(s.queued)) {
        q.editing = q.editing?.filter((id) => id !== p.id);
        if (windows.size && q.items.some((m) => m.id === p.id)) (q.editing ??= []).push(p.id);
      }
    }),
    "queue.move": (p) => change(() => {
      const { q, item } = queued(p.id, p.workspaceId);
      const rest = q.items.filter((m) => m !== item);
      q.items = rest.toSpliced(p.to, 0, item).map((m, pos) => ({ ...m, pos }));
    }),
    "queue.delete": (p) => change(() => { const { q, item } = queued(p.id, p.workspaceId); const line = q.items.map((m) => m.id); drop(q.items, p.id); back.delete(p.id); (q.gone ??= {})[p.id] = "removed"; return { items: [item], line }; }),
    "queue.clear": (p) => change(() => { const q = queue(p.workspaceId); const { items } = q; q.items = []; for (const m of items) { back.delete(m.id); (q.gone ??= {})[m.id] = "removed"; } return { items, line: items.map((m) => m.id) }; }),
    "queue.putBack": (p) => change(() => {
      if (p.items.some((m) => m.workspaceId !== p.workspaceId)) throw new Error("that message is in another agent's queue");
      const q = queue(p.workspaceId);
      const place = (m: { id: string }) => (p.line.includes(m.id) ? p.line.indexOf(m.id) : p.line.length);
      const again = p.items.filter((m) => !back.has(m.id) && !q.items.some((x) => x.id === m.id));
      if (!again.length) return;
      for (const m of again) { back.add(m.id); delete q.gone?.[m.id]; }
      q.items = [...q.items, ...again].sort((a, b) => place(a) - place(b)).map((m, pos) => ({ ...m, pos }));
    }),
    "queue.pause": (p) => change(() => void Object.assign(queue(p.workspaceId), { paused: p.paused, pausedBy: undefined })),
    "queue.send": (p) => change(() => {
      const waiting = p.id ? queued(p.id, p.workspaceId) : undefined;
      mayType(p.workspaceId, p.force);
      const text = waiting ? waiting.item.text : p.text;
      if (text) conversations.say(p.workspaceId, text);
      if (waiting) { const { q, item } = waiting; drop(q.items, item.id); (q.gone ??= {})[item.id] = "sent"; }
      demo.workspace(p.workspaceId).agent = { state: "working", since: Date.now(), turn: { at: Date.now() } };
      return "sent" as const;
    }),

    "terminal.shell": (p) => {
      const w = demo.workspace(p.id);
      const t = terminal(p.id, "shell", 10 + ++ids);
      edit(p.id, { terminals: [...w.terminals, t] });
      return t;
    },
    "terminal.close": (p) => void edit(p.id, { terminals: demo.workspace(p.id).terminals.filter((t) => t.id !== p.terminal) }),

    "repo.refresh": (p) => demo.workspace(p.id),
    "repo.status": (p) => repo.status(demo.workspace(p.id)),
    "repo.diff": (p) => repo.diff(p.id, p.path),
    "repo.against": (p) => repo.against(demo.workspace(p.id), demo.workspace(p.other), p.path),
    "repo.log": (p) => repo.log(p.id),
    "repo.commit": (p) => {
      const w = demo.workspace(p.id);
      edit(p.id, { changes: w.changes && { ...w.changes, dirty: false, rev: sha(`${p.id} ${p.message}`) } });
      return { head: w.changes?.head ?? sha(p.id) };
    },
    "repo.discard": none,
    "repo.restore": async (p) => {
      const w = demo.workspace(p.id);
      await hunks.restore(repo.tree(w), p);
      // The revision has to be a new one, or the window wouldn't read the diff again.
      if (w.changes) edit(p.id, { changes: { ...w.changes, ...summaryOf(w.id, w.branch), head: w.changes.head, dirty: true, rev: sha(`${p.id} restore ${++ids}`) } });
    },

    "checkpoint.list": (p) => repo.checkpoints(demo.workspace(p.id)),
    "checkpoint.take": (p) => change(() => repo.take(demo.workspace(p.id), p.label)),
    "checkpoint.diff": (p) => repo.checkpointDiff(demo.workspace(p.id), p.n, p.to),
    "checkpoint.plan": (p) => {
      const w = demo.workspace(p.id);
      const checkpoint = repo.checkpoints(w).find((c) => c.n === p.n);
      if (!checkpoint) throw new Error(`there is no checkpoint ${p.n}`);
      return { checkpoint, commits: repo.log(p.id).slice(0, 1), move: { ok: true } };
    },
    "checkpoint.restore": (p) => change(() => {
      const w = demo.workspace(p.id);
      if (!repo.checkpoints(w).some((c) => c.n === p.n)) throw new Error(`there is no checkpoint ${p.n}`);
      return { n: p.n, undo: repo.take(w, `before restoring to ${p.n}`).n, moved: !!p.branch, told: p.tell !== false };
    }),

    "file.list": (p) => repo.list(demo.workspace(p.id), p.path),
    "file.read": (p) => {
      const text = repo.files(demo.workspace(p.id)).get(p.path);
      if (text === undefined) throw new Error(`${p.path} isn't there`);
      return { data: base64(text), size: Buffer.byteLength(text) };
    },
    "file.write": (p) => ({ path: p.path }),

    "port.open": (p) => change((s) => {
      const localPort = behind(p);
      const open = s.forwards.find((f) => f.workspaceId === p.id && f.port === p.port);
      if (!open) s.forwards.push({ workspaceId: p.id, port: p.port, localPort });
      return { localPort: open?.localPort ?? localPort };
    }),
    "port.close": (p) => change((s) => {
      const others = (f: { workspaceId: string; port: number }) => f.workspaceId !== p.id || f.port !== p.port;
      s.forwards = s.forwards.filter(others);
      s.previews = s.previews.filter(others);
    }),

    "device.share": (p) => change((s) => {
      const d = s.devices.find((x) => x.id === p.id);
      if (!d) throw new Error("there is no such device");
      const [list, id] = p.projectId ? [d.projects, p.projectId] : [d.workspaces, p.workspaceId!];
      const at = list.indexOf(id);
      if (p.on && at < 0) list.push(id);
      if (!p.on && at >= 0) list.splice(at, 1);
      return d;
    }),

    "note.add": (p) => change((s) => put(s.notes, { ...p, id: newId("n"), at: Date.now() })),
    "note.delete": (p) => change((s) => drop(s.notes, p.id)),
    "note.send": (p) => change((s) => {
      mayType(p.id, p.force);
      const unsent = s.notes.filter((n) => n.workspaceId === p.id && !n.sentAt);
      for (const n of unsent) n.sentAt = Date.now();
      return "sent" as const;
    }),

    "orchestrator.begin": (p) => begin(p),
    "orchestrator.update": (p) => change(() => Object.assign(project(p.projectId), { orchestrator: { ...project(p.projectId).orchestrator, ...p.crew, ...(p.crew.assessor ? { assessor: p.crew.assessor.harness ? p.crew.assessor : undefined } : {}) } satisfies Partial<Crew> })),
    "orchestrator.pause": (p) => change(() => { const config = project(p.projectId); config.orchestrator = { ...crewOf(config), paused: p.paused ? "person" : undefined }; }),
    "orchestrator.remove": (p) => change((s) => void (s.workspaces = s.workspaces.filter((w) => w.projectId !== p.projectId || !(w.role || (p.agents && w.parentId))))),
    "orchestrator.restart": ({ projectId, ...wish }) => { const lead = leadOf(projectId); if (!lead) throw new Error("this project has no orchestrator to restart"); return restart({ id: lead.id, ...wish }); },
    "orchestrator.reset": (p) => {
      const config = project(p.projectId);
      const lead = leadOf(p.projectId);
      if (!lead) throw new Error("this project has no orchestrator to reset");
      const why = leadBusy(lead, demo.state().tasks, demo.state().inbox);
      if (why) throw new Error(`the orchestrator can't be reset now: ${why[0]!.toLowerCase()}${why.slice(1)}`);
      takeAway([lead]);
      change((s) => {
        s.tasks = s.tasks.filter((t) => t.projectId !== p.projectId);
        config.orchestrator = { ...config.orchestrator, paused: undefined, countedFrom: Date.now() };
      });
      return begin({ projectId: p.projectId, hostId: lead.hostId });
    },
    "orchestrator.issues": (p) => {
      const wanted = [...new Set(p.numbers)];
      if (!wanted.length) throw new Error("say which issues, by their numbers");
      if (wanted.length > 10) throw new Error("at most 10 issues at once");
      const open = demoIssues(p.projectId);
      const unknown = wanted.filter((n) => !open.some((i) => i.number === n));
      if (unknown.length) throw new Error(`there is no open issue ${unknown.map((n) => `#${n}`).join(", ")}`);
      const goal = `Address ${wanted.length === 1 ? "this open issue" : `these ${wanted.length} open issues`}: ${wanted.map((n) => `#${n} ${open.find((i) => i.number === n)!.title}`).join("; ")}`;
      const lead = leadOf(p.projectId);
      if (!lead) return begin({ projectId: p.projectId, goal });
      if (lead.state === "creating") throw new Error("it is just starting; tell it in a moment");
      say(lead.id, goal, p.force);
      return demo.workspace(lead.id);
    },
    "task.drop": (p) => change((s) => {
      const t = s.tasks.find((x) => x.id === p.id);
      if (t) Object.assign(t, { state: "dropped", note: "Dropped by you.", endedAt: Date.now() });
    }),

    "inbox.answer": (p) => answer(p.id, p.answer),
    "inbox.publish": (p) => {
      const message = p.approve ? "Pushed. (The demo pushes nothing.)" : `Not approved.${p.reason ? ` ${p.reason}` : ""}`;
      answer(p.id, message);
      return p.approve ? message : "Declined.";
    },
    "inbox.skill": (p) => {
      const skill = demo.state().inbox.find((i) => i.id === p.id)?.skill;
      if (!skill) throw new Error("that request was dealt with already");
      answer(p.id, p.approve ? "Approved." : `Refused.${p.reason ? ` ${p.reason}` : ""}`);
      const { projectId, ...rest } = skill;
      change((s) => put(s.skillDecisions, { id: `${projectId}/${rest.rev}`, projectId, skill: rest, approved: p.approve, reason: p.approve ? undefined : p.reason || undefined, at: Date.now() }));
    },

    "secret.set": (p) => change((s) => void (s.secrets.some((x) => x.scope === p.scope && x.name === p.name) || s.secrets.push({ scope: p.scope, name: p.name }))),
    "secret.delete": (p) => change((s) => void (s.secrets = s.secrets.filter((x) => x.scope !== p.scope || x.name !== p.name))),

    ...demoSshApi(demo),

    "service.put": (p) => ({ id: p.id ?? p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: p.name }),
    "service.delete": none,

    "skill.repo.add": ({ id, projects }) => change((s) => {
      const commit = sha(id);
      const skill = { id: id + "/example", name: "example", description: "A demo skill.", repository: id, path: "example", commit, files: [{ path: "SKILL.md", size: 60 }], exec: [], rev: "demo" };
      return put(s.skillRepos, { id, url: "https://github.com/" + id, projects: projects ?? [], commit, skills: [skill] });
    }),
    "skill.repo.update": ({ id }) => change((s) => {
      const repo = s.skillRepos.find((r) => r.id === id);
      if (repo?.waiting) return { commit: repo.commit, added: put(s.skillRepos, demoFetched(repo)).skills.map((k) => k.id), changed: [], gone: [] };
      return { commit: sha(id), added: [], changed: [], gone: [] };
    }),
    "skill.repo.delete": ({ id }) => change((s) => drop(s.skillRepos, id)),
    "skill.repo.share": ({ id, projects }) => change((s) => { const repo = s.skillRepos.find((r) => r.id === id); if (repo) repo.projects = projects; }),
    "skill.repo.get": ({ id, commit }) => demoSkillText(repoSkill(id, commit)),
    "skill.repo.copy": (p) => change((s) => {
      const { name, description, repository, path, commit, files, why } = repoSkill(p.id, p.commit);
      if (why) throw new Error(why);
      return put(s.skills, { id: p.name ?? name, description, source: { repository, path, commit }, projects: p.projects ?? "all", at: Date.now(), files: structuredClone(files) });
    }),
    "skill.public.get": ({ rev }) => demoPublicSkill(rev),
    "skill.public.decide": ({ projectId, rev, approve, reason }) => change((s) => {
      const said = s.skillDecisions.find((d) => d.projectId === projectId && d.skill.rev === rev);
      if (approve === undefined) drop(s.skillDecisions, said?.id ?? "");
      else if (said) Object.assign(said, { approved: approve, reason: approve ? undefined : reason, at: Date.now() });
    }),
    "skill.put": (p) => change((s) => put(s.skills, { id: p.name ?? "skill", description: "Added in the demo.", projects: p.projects ?? s.skills.find((x) => x.id === p.name)?.projects ?? "all", at: Date.now(), files: Object.entries(p.files).map(([path, data]) => ({ path, size: Buffer.byteLength(data, "base64") })) })),
    "skill.get": (p) => {
      const skill = demo.state().skills.find((x) => x.id === p.id);
      if (!skill) throw new Error(`there is no skill "${p.id}"`);
      const content = Object.fromEntries(skill.files.map((f) => [f.path, base64(f.path === "SKILL.md" ? `---\nname: ${skill.id}\ndescription: ${skill.description}\n---\n\n# ${skill.id}\n\n${skill.description}\n` : "#!/bin/sh\necho demo\n")]));
      return { ...skill, content, exec: skill.files.map((f) => f.path).filter((f) => f.endsWith(".sh")) };
    },
    "skill.update": (p) => change((s) => { const skill = s.skills.find((x) => x.id === p.id); if (skill) skill.projects = p.projects; }),
    "skill.delete": (p) => change((s) => drop(s.skills, p.id)),
    "skill.give": ({ id, skill }) => {
      const w = demo.workspace(id), h = skillHarness(w.harness);
      if (fixedSkills(w)) throw new Error(FIXED_SKILLS);
      if (!h?.takesSkills) throw new Error("Pick a harness that takes skills");
      const given = pickSkill(skill);
      const copies = w.givenSkills ?? [];
      if (copies.some((s) => s.id === given.id && s.pick !== given.pick)) throw new Error(`Take back the skill using the folder ${given.id} first`);
      edit(id, { skills: [...new Set([...(w.skills ?? []), given.pick])], givenSkills: [...copies.filter((g) => g.pick !== given.pick), given] });
      return { when: skillWhen(h.skillRefresh, w.state === "running") };
    },
    "skill.take": ({ id, skill }) => {
      const w = demo.workspace(id);
      if (fixedSkills(w)) throw new Error(FIXED_SKILLS);
      if (!w.skills?.includes(skill)) throw new Error(`${skill} wasn't given to ${w.name}`);
      edit(id, { skills: w.skills.filter((s) => s !== skill), givenSkills: w.givenSkills?.filter((g) => g.pick !== skill) });
      return {};
    },

    "template.put": (p) => change((s) => put(s.templates, { id: p.id ?? newId("tp"), name: p.name, body: p.body, projects: p.projects ?? "all", at: Date.now() })),
    "template.delete": (p) => change((s) => drop(s.templates, p.id)),
    "command.put": (p) => change((s) => put(s.commands, { id: p.id ?? newId("c"), name: p.name, command: p.command, projects: p.projects ?? "all", onStart: p.onStart, at: Date.now() })),
    "command.delete": (p) => change((s) => drop(s.commands, p.id)),
    "command.run": (p) => {
      if (p.wait) return { output: "12 pass, 0 fail\n", exitCode: 0 };
      if (p.terminal) return {};
      const w = demo.workspace(p.workspaceId);
      const t = terminal(w.id, "shell", 10 + ++ids, demo.state().commands.find((c) => c.id === p.id)?.name);
      edit(w.id, { terminals: [...w.terminals, t] });
      return { terminal: t };
    },

    "login.open": (p) => room(p),
    "login.close": none,
    "login.send": none,
    "login.found": () => [{ path: ".npmrc", size: 96 }],
    "login.save": none,
    "login.put": () => undefined,
    "login.token": none,
    "git.look": (p) => {
      const host = URL.parse(p.url)?.host ?? p.url.replace(/^.*@/, "").split(/[/:]/)[0]!;
      const kind: GitKind = host.includes("gitlab") ? "gitlab" : host === "github.com" ? "github" : "gitea";
      return { kind, name: host, host, url: `https://${host}`, tokenPage: `https://${host}/settings/tokens`, needs: "read and write repositories" };
    },
    "git.login": (p) => ({ id: "git-demo", name: URL.parse(p.url)?.host ?? p.url, account: p.user ?? "you", note: undefined }),
    "login.adopt": none,
    "login.update": (p) => change((s) => {
      const login = s.logins.find((l) => l.id === p.id);
      if (!login) return;
      const { id: _id, without, ...patch } = p;
      Object.assign(login, patch);
      if (without) for (const h of login.harnesses) h.off = without.includes(h.id);
    }),
    "login.models": () => true,
    "login.renew": () => true,
    "login.out": (p) => change((s) => { const login = s.logins.find((l) => l.id === p.id); if (login) Object.assign(login, { signedIn: false, problem: undefined, account: undefined }); }),
    "usage.bias": ({ provider, bias }) => change((s) => {
      // Of the git hosts only GitHub has models. Other logins, and a harness's own, are no services.
      if (!s.logins.some((l) => l.id === provider && !l.harnessOnly && (l.group === "models" || l.id === "github"))) throw new Error(`there is no provider "${provider}"`);
      if (bias !== "less" && bias !== "more" && bias !== "none") throw new Error("usage bias must be less, more or none");
      let usage = s.usage.find((u) => u.provider === provider);
      // One that nothing has run on yet is only among the logins.
      if (!usage) s.usage.push(usage = { provider, windows: [], source: "unknown", at: 0 });
      if (bias === "none") delete usage.bias;
      else usage.bias = bias;
    }),
    "usage.resetBias": () => change((s) => { for (const u of s.usage) delete u.bias; }),
    "usage.refresh": ({ provider }) => {
      const s = demo.state();
      if (provider && !s.logins.some((l) => l.id === provider)) throw new Error(`there is no provider "${provider}"`);
      const now = Date.now();
      const checks = s.usageChecks ?? {};
      const asked: string[] = [];
      const skipped: UsageRefresh["skipped"] = [];
      for (const [id, until] of Object.entries(checks)) {
        if ((provider && id !== provider) || !s.logins.some((l) => l.id === id && (l.key || (l.signedIn && !l.gitOnly)))) continue;
        if (until > now) skipped.push({ provider: id, until });
        else asked.push(id);
      }
      if (asked.length) change(() => {
        for (const id of asked) checks[id] = now + USAGE_ASK_GAP;
        s.usage = s.usage.map((u) => asked.includes(u.provider) ? {
          ...u,
          at: now,
          source: "service",
          windows: u.windows.map((w) => {
            if (w.left !== undefined && w.limit === undefined) {
              const debited = Math.min(0.25, w.left);
              const left = Math.round((w.left - debited) * 100) / 100;
              return { ...w, left, ...(w.used === undefined ? {} : { used: Math.round((w.used + debited) * 100) / 100 }) };
            }
            return {
              ...w,
              ...(w.usedPercent !== undefined && w.usedPercent < 100 ? { usedPercent: Math.min(100, w.usedPercent + 1) } : {}),
              ...(w.used !== undefined && w.limit !== undefined ? { used: Math.min(w.limit, w.used + 1) } : {}),
            };
          }),
        } : u);
      });
      return { usage: s.usage, asked, skipped };
    },

    "harness.update": none,

    "schedule.put": (p) => change((s) => put(s.schedules, { ...p, id: p.id ?? newId("s") })),
    "schedule.delete": (p) => change((s) => drop(s.schedules, p.id)),
    "schedule.run": (p) => {
      const schedule = demo.state().schedules.find((x) => x.id === p.id);
      if (!schedule) throw new Error("there is no such schedule");
      void create({ ...schedule, name: undefined, prompt: schedule.prompt });
    },
  };
}
