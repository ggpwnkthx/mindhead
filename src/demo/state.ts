/**
 * The demo's AppState: every state the window can tell apart, at once.
 * Times are counted back from `now`, so that "5 min ago" stays true.
 */

import { browse } from "./catalog.ts";
import type { AppState, ContainerUsage, Harness, Host, InboxItem, LoginInfo, ProjectConfig, ReviewNote, Task, TerminalInfo, Workspace } from "../shared/types.ts";
import { freshWork, WORK } from "./code.ts";
import { counts } from "./diff.ts";
import { graphTasks } from "./graph.ts";
import { demoHistory } from "./history.ts";
import { demoSshKeys } from "./ssh-keys.ts";
import { issueOf } from "./issues.ts";
import { demoAssessment, demoDecisions, demoDefaults, demoGiven, demoRepo, demoWish } from "./public-skills.ts";
import { demoTests } from "./tests.ts";
import { testRunSummary } from "../shared/tests.ts";
import { effectiveVms } from "../shared/vms.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** A commit id that looks like one and is always the same for the same name. */
export const sha = (seed: string) => new Bun.CryptoHasher("sha1").update(seed).digest("hex");

/** What a workspace says about its repository, from what the demo has in it. */
export function summaryOf(id: string, branch: string): NonNullable<Workspace["changes"]> {
  const work = WORK[id] ?? { changes: [], commits: [] };
  const each = work.changes.map(counts);
  const head = work.commits.length ? sha(`${id} ${work.commits[0]}`) : sha("main");
  return {
    files: work.changes.length,
    additions: each.reduce((n, c) => n + c.additions, 0),
    deletions: each.reduce((n, c) => n + c.deletions, 0),
    dirty: !!work.dirty,
    ahead: work.commits.length,
    branch,
    head,
    base: sha("main"),
    rev: sha(`${id} ${head} ${!!work.dirty}`),
  };
}

const project = (p: Pick<ProjectConfig, "id" | "name" | "source"> & Partial<Omit<ProjectConfig, "defaults">> & { defaults?: Partial<ProjectConfig["defaults"]> }): ProjectConfig => ({
  defaultBranch: "main",
  publish: "ask",
  ...p,
  defaults: { host: "local", harness: "claude", nested: false, egress: { mode: "public", allow: [] }, limits: { pids: 4096 }, ...p.defaults },
});

/** Named as the real ones are: the window knows the agent's terminal by the start of its id. */
export const terminal = (workspace: string, kind: TerminalInfo["kind"], n = 1, title?: string): TerminalInfo => ({ id: `${kind}-${workspace}${n > 1 ? `-${n}` : ""}`, n, title: title ?? (kind === "agent" ? "Agent" : kind === "setup" ? "Setup" : "Shell"), kind, cols: 100, rows: 30, running: true });

const CHECKS = [["user", "Runs without root", "uid 1000"], ["caps", "Has no extra privileges", "no capabilities"], ["mounts", "Sees nothing of the host's files", "volumes only"], ["seccomp", "System calls are filtered", "default profile"], ["network", "Can't reach other workspaces", "a network of its own"]] as const;

type DemoContainers = Pick<Workspace, "nested" | "egress" | "vms" | "kvm">;

export function demoRoles(w: DemoContainers): ContainerUsage["role"][] {
  const roles: ContainerUsage["role"][] = ["workspace"];
  if (w.nested) roles.push("engine");
  if (effectiveVms(w) !== "off") roles.push("vm");
  if (w.egress.mode !== "open") roles.push("egress");
  return roles;
}

export function auditOf(w: DemoContainers & Pick<Workspace, "id">, at: number): NonNullable<Workspace["audit"]> {
  return { at, ok: true, containers: demoRoles(w).map((role) => ({ name: `mindhead-${w.id}-${role}`, role, checks: [
    ...CHECKS.map(([id, label, found]) => ({ id, label, ok: true, found })),
    ...(role === "vm" ? [
      { id: "devices", label: effectiveVms(w) === "kvm" ? "Only the KVM device" : "No devices", ok: true, found: effectiveVms(w) === "kvm" ? "/dev/kvm" : "none" },
      { id: "vm-network", label: "Shares the workspace network", ok: true, found: `container:mindhead-${w.id}` },
    ] : []),
  ] })) };
}

export interface DemoOptions {
  now?: number;
  /** Where the demo's stand-in for an agent's app listens. */
  previewPort?: number;
}

export function demoState({ now = Date.now(), previewPort = 5173 }: DemoOptions = {}): AppState {
  const ago = (ms: number) => now - ms;
  // What an earlier demo in this process restored is back.
  freshWork();

  const noKvm = { ok: false, reason: "/dev/kvm is missing" } as const;
  const hosts: Host[] = [
    { id: "local", name: "this machine", state: "online", facts: { engine: "podman", engineVersion: "5.6.1", rootless: true, userns: true, cgroup: "v2", arch: "x64", os: "Fedora Linux 45", cpus: 16, memoryBytes: 64 * 2 ** 30, seccomp: true, apparmor: false, selinux: true, nesting: { ok: true } }, starting: 1, startsFailed: 3 },
    { id: "h_build", name: "build-server", ssh: { target: "dev@build-server" }, state: "offline", error: "ssh: connect to host build-server port 22: No route to host", starting: 0, startsFailed: 0 },
    { id: "h_test", name: "test-server", ssh: { target: "dev@test-server" }, state: "online", starting: 0, startsFailed: 0, facts: { engine: "docker", engineVersion: "29.0.0", rootless: false, userns: false, cgroup: "v2", arch: "x64", os: "Debian Linux", cpus: 4, memoryBytes: 8 * 2 ** 30, seccomp: true, apparmor: true, selinux: false, nesting: { ok: true }, kvm: noKvm } },
  ];
  hosts[0]!.facts!.kvm = { ok: true };

  const projects: ProjectConfig[] = [
    project({
      id: "p_shop", name: "storefront", source: "https://github.com/acme/storefront.git", setup: "bun install", ports: [5173],
      defaults: { nested: true, egress: { mode: "allowlist", allow: ["api.stripe.com", "registry.npmjs.org"] }, limits: { pids: 4096, memoryMb: 8192, cpus: 4 } },
      orchestrator: { harness: "claude", model: "opus", harnesses: ["claude", "codex", "opencode"], models: { claude: "sonnet" }, hosts: ["local", "h_build"], atOnce: 4, assessSkills: true },
    }),
    project({ id: "p_atlas", name: "atlas-api", testCommand: "go test ./...", source: "https://gitlab.example.com/platform/atlas-api.git", publish: "ask" }),
    project({ id: "p_fw", name: "sensor-firmware", source: "/home/you/code/sensor-firmware", publish: "deny", defaults: { egress: { mode: "open", allow: [] } } }),
  ];

  type Agent = Workspace["agent"];
  const idle = (mins: number, message?: string, extra: Partial<Agent> = {}): Agent => ({ state: "idle", since: ago(mins * MIN), message, turn: { at: ago((mins + 6) * MIN), ms: 6 * MIN }, cache: { at: ago(mins * MIN), ttlMs: HOUR, tokens: 84_000, model: "claude-sonnet" }, ...extra });
  const working = (mins: number): Agent => ({ state: "working", since: ago(mins * MIN), turn: { at: ago(mins * MIN) } });

  interface Spec extends Partial<Workspace> { id: string; name: string; projectId: string; agent: Agent }
  const ws = ({ id, name, ...spec }: Spec): Workspace => {
    const p = projects.find((x) => x.id === spec.projectId)!;
    const branch = spec.branch ?? `mindhead/${name}`;
    const state = spec.state ?? "running";
    const w: Workspace = {
      id, name, hostId: "local", harness: "claude", branch, base: sha("main"), nested: p.defaults.nested, egress: p.defaults.egress, limits: p.defaults.limits,
      image: "", createdAt: ago(5 * HOUR), launchedAt: ago(5 * HOUR), version: "2.1.0", state,
      terminals: state === "running" ? [terminal(id, "agent")] : [],
      ports: [],
      changes: state === "creating" ? undefined : summaryOf(id, branch),
      vms: p.defaults.vms ?? "off",
      ...spec,
    };
    if (w.vms === "kvm") w.kvm = hosts.find((h) => h.id === w.hostId)?.facts?.kvm;
    if (state === "running") w.audit = auditOf(w, ago(30 * MIN));
    if (state === "running" && w.changes) w.origin ??= { behind: 0, at: ago(MIN) };
    return w;
  };

  const SEARCH = "Add product search. A query box in the header filters the product list as you type. Add tests, and keep it dependency-free.";

  const workspaces: Workspace[] = [
    ws({ id: "w_lead", name: "storefront-lead", projectId: "p_shop", role: "orchestrator", model: "opus", prompt: "Build checkout end to end: cart, payments, receipts and tests.", createdAt: ago(9 * HOUR), agent: idle(4, "cart-service is merged. checkout-ui and payments are under way; inventory-sync is ready for me to check.", { cache: { at: ago(4 * MIN), ttlMs: HOUR, tokens: 142_000, model: "claude-opus" } }), ports: [{ port: 5173, loopback: true, by: "vite" }] }),
    ws({
      id: "w_checkout", name: "checkout-ui", projectId: "p_shop", parentId: "w_lead", model: "sonnet", skills: ["webapp-testing"], publicSkills: [demoGiven], prompt: "Build the checkout form on top of the cart API.", agent: working(39),
      restarts: [{ at: ago(36 * MIN), what: "restarted", by: "person", detail: { from: { harness: "claude", model: "haiku", skills: ["webapp-testing"], publicSkills: [demoGiven] }, to: { harness: "claude", model: "sonnet", skills: ["webapp-testing"], publicSkills: [demoGiven] } } }],
      vms: "emulated",
      terminals: [terminal("w_checkout", "agent"), terminal("w_checkout", "shell", 2)], ports: [{ port: 5173, loopback: true, by: "vite" }, { port: 5432, loopback: false, by: "postgres" }],
      vitals: {
        at: now, got: now, output: ago(9 * MIN),
        status: { text: "Waiting for the end-to-end tests… (39m 12s · ↓ 41.8k tokens)", at: now },
        command: { text: "sleep 590", since: ago(9 * MIN) },
        repeats: { text: "bun run test:e2e", times: 3, ms: 9.5 * MIN, first: ago(28.5 * MIN), last: ago(9.5 * MIN) },
        errors: { text: "Timed out waiting for the checkout receipt", times: 4, first: ago(37 * MIN), last: ago(9.5 * MIN) },
      },
    }),
    ws({
      id: "w_payments", name: "payments", projectId: "p_shop", parentId: "w_lead", harness: "codex", prompt: "Take payments with Stripe for the cart's total.",
      agent: { state: "waiting", asks: "agent", since: ago(11 * MIN), message: "Should refunds be part of this task, or a later one?", turn: { at: ago(25 * MIN) } },
      vitals: { at: now, got: now, output: ago(11 * MIN), tokens: 22_000, stalled: { tokens: 1600, since: ago(15 * MIN) } },
    }),
    // Its cache goes cold in under a minute.
    ws({ id: "w_inventory", name: "inventory-sync", projectId: "p_shop", parentId: "w_lead", prompt: "Report which products are out of stock.", agent: idle(59, "Done. syncStock() reports the products that are out of stock; tests pass.", { cache: { at: ago(HOUR - 50_000), ttlMs: HOUR, tokens: 96_000, model: "claude-sonnet" } }) }),
    ws({ id: "w_email", name: "email-receipts", projectId: "p_shop", parentId: "w_lead", harness: "opencode", prompt: "Send a receipt after a paid order.", state: "error", detail: ["the workspace didn't answer: its container exited with code 1", "Step: Create the containers. Waited: 8.1 s.", "Error: the connection ended", "Container mindhead-w_email exited with code 1.", "At that moment on this machine: 4 workspaces starting, with this one, load 21.4 on 16 CPUs, 3.2 GB of memory free, 0.0 GB free for volumes.", "Its last output:\nmkdir: cannot create directory '/home/agent/.config': no space left on device"].join("\n"), agent: { state: "none", since: ago(40 * MIN) }, changes: undefined, progress: { steps: [{ id: "images", label: "Get the images", state: "done", ms: 1200 }, { id: "repository", label: "Send the repository", state: "done", ms: 3400 }, { id: "containers", label: "Create the containers", state: "failed", ms: 8100 }, { id: "isolation", label: "Check the isolation", state: "todo" }, { id: "agent", label: "Start the agent", state: "todo" }], log: "Creating mindhead-w_email\nError: writing blob: no space left on device\n" } }),
    ws({
      id: "w_invoices", name: "invoices", projectId: "p_shop", parentId: "w_lead", prompt: "Make a PDF invoice for a paid order.", createdAt: ago(3 * HOUR), agent: working(5),
      vms: "kvm",
      vitals: { at: now, got: now, output: ago(30_000), status: { text: "Laying out the invoice… (5m 02s · ↓ 9.4k tokens)", at: now }, command: { text: "bun test src/invoices", since: ago(MIN) }, tokens: 450_000, stalled: { tokens: 430_000, since: ago(95 * MIN) } },
    }),
    ws({ id: "w_search_claude", name: "search-claude", projectId: "p_shop", prompt: SEARCH, createdAt: ago(2 * HOUR), agent: idle(9, "Search is in. Every word of the query has to match the name or a tag, and there are tests for it.") }),
    ws({ id: "w_search_codex", name: "search-codex", projectId: "p_shop", harness: "codex", model: "gpt-5.5", prompt: SEARCH, createdAt: ago(2 * HOUR), agent: working(3), version: "0.98.0", restartPending: { by: "person", at: ago(MIN), harness: "claude", model: "opus" }, vitals: { at: now, got: now, output: ago(4000), status: { text: "Ranking the results (3m 01s)", at: now }, command: { text: "bun test src/search", since: ago(20_000) } } }),
    ws({ id: "w_search_opencode", name: "search-opencode", projectId: "p_shop", harness: "opencode", model: "openrouter/qwen3-coder", prompt: SEARCH, createdAt: ago(2 * HOUR), agent: idle(31, "Added a small search() that matches on the product name."), version: "1.4.2" }),
    ws({ id: "w_dark", name: "dark-mode", projectId: "p_shop", prompt: "Add a dark theme with a switch in the header.", issue: issueOf("p_shop", 31), pinnedAt: ago(3 * HOUR), agent: { state: "waiting", asks: "person", since: ago(2 * MIN), message: "Should the theme follow the system setting until someone picks one?", turn: { at: ago(14 * MIN) }, cache: { at: ago(2 * MIN), ttlMs: HOUR, tokens: 118_000, model: "claude-sonnet" } }, ports: [{ port: 5173, loopback: true, by: "vite" }] }),
    ws({ id: "w_banner", name: "sale-banner", projectId: "p_shop", prompt: "Announce the winter sale in the header.", state: "stopped", archivedAt: ago(3 * DAY), createdAt: ago(4 * DAY), agent: { state: "none", since: ago(3 * DAY) } }),

    ws({ id: "w_ratelimit", name: "rate-limit", projectId: "p_atlas", prompt: "Limit each API key to 100 requests a minute.", state: "creating", detail: "Send the repository", createdAt: ago(20_000), agent: { state: "none", since: ago(20_000) }, progress: { steps: [{ id: "images", label: "Get the images", state: "done", ms: 900 }, { id: "repository", label: "Send the repository", state: "doing", startedAt: ago(8000) }, { id: "containers", label: "Create the containers", state: "todo" }, { id: "isolation", label: "Check the isolation", state: "todo" }, { id: "checkout", label: "Check out the code", state: "todo" }, { id: "agent", label: "Start the agent", state: "todo" }], log: "Counting objects: 812, done.\n" } }),
    ws({ id: "w_pagination", name: "order-pagination", projectId: "p_atlas", prompt: "Page through GET /orders with a cursor. Tests must pass.", agent: idle(12, "Pagination works; I asked to publish the branch."), issue: { number: 42, title: "GET /orders times out for big customers", url: "https://gitlab.example.com/platform/atlas-api/-/issues/42" }, pr: undefined, origin: { behind: 2, at: ago(MIN) } }),
    ws({ id: "w_metrics", name: "metrics", projectId: "p_atlas", hostId: "h_test", vms: "kvm", harness: "claude", model: "sonnet", pinnedAt: ago(HOUR), prompt: "Expose Prometheus metrics at /metrics.", agent: working(16), vitals: { at: now, got: now, output: ago(2000), status: { text: "Wiring up the handler… (16m 04s · ↓ 22.7k tokens)", at: now }, command: { text: "go test ./...", since: ago(40_000) } }, ports: [{ port: 8080, loopback: false, by: "atlas" }, { port: 9090, loopback: true, by: "prometheus" }], pr: { number: 18, url: "https://gitlab.example.com/platform/atlas-api/-/merge_requests/18", state: "OPEN" }, origin: { behind: 0, published: { branch: "mindhead/metrics", head: sha("w_metrics Expose metrics"), merged: false }, at: ago(MIN) } }),
    ws({ id: "w_auth", name: "token-auth", projectId: "p_atlas", harness: "gemini", prompt: "Require a bearer token on every route.", version: "0.21.0", agent: { state: "idle", since: ago(6 * MIN), signedOut: true } }),
    ws({ id: "w_docs", name: "api-docs", projectId: "p_atlas", harness: "codex", prompt: "Write the API reference from the handlers.", agent: idle(55, undefined, { cache: undefined }), version: "0.98.0" }),
    ws({ id: "w_flaky", name: "flaky-test", projectId: "p_atlas", prompt: "Find out why TestListOrders fails one run in ten.", state: "stopped", agent: { state: "none", since: ago(26 * HOUR) }, createdAt: ago(2 * DAY) }),

    // One that has nothing left to do, so it can be reset. The other project's is busy.
    ws({ id: "w_fw_lead", name: "sensor-firmware-lead", projectId: "p_fw", role: "orchestrator", prompt: "Send the readings in batches, to save the battery.", createdAt: ago(2 * DAY), agent: idle(26 * 60, "The readings go out in batches of ten now. Everything is merged and tested on the board.", { cache: undefined }) }),
    ws({ id: "w_ota", name: "ota-updates", projectId: "p_fw", hostId: "h_build", prompt: "Update the firmware over the air, and check the image's signature.", state: "unreachable", detail: "build-server can't be reached: No route to host", agent: { state: "working", since: ago(50 * MIN) } }),
    // Its cache has just gone cold, which is only said for a moment: look right after the demo starts.
    ws({ id: "w_sensor", name: "report-interval", projectId: "p_fw", prompt: "Make the report interval a setting, then flash the board and watch it.", terminals: [terminal("w_sensor", "agent"), terminal("w_sensor", "shell", 2)], agent: idle(60, "Flashed it. The board reports every 5 s now.", { cache: { at: ago(HOUR + 1000), ttlMs: HOUR, tokens: 131_000, model: "claude-sonnet" } }) }),
  ];

  const task = (t: Pick<Task, "name" | "brief" | "state"> & Partial<Task>): Task => ({ id: `t_${t.name}`, projectId: "p_shop", after: [], harness: "claude", at: ago(8 * HOUR), ...t });
  const done = (name: string, report: string, endedAgo: number, extra: Partial<Task> = {}): Task => task({ name, brief: report, state: "done", report, startedAt: ago(endedAgo + HOUR), endedAt: ago(endedAgo), changes: { files: 3, additions: 120, deletions: 14 }, ...extra });
  const tasks: Task[] = [
    done("api-contract", "Wrote the cart API's types and the endpoints it needs.", 7 * HOUR, { brief: "Define the cart and order API the other tasks build on.", ran: { ms: 18 * MIN } }),
    done("db-schema", "Added the orders and order_lines tables with a migration.", 6 * HOUR, { brief: "Add the tables for orders.", harness: "codex", ran: { ms: 23 * MIN } }),
    done("cart-service", "The cart merges equal lines and keeps a total. Tests pass.", 2 * HOUR, { brief: "Implement the cart service against the API contract.", after: ["api-contract", "db-schema"], ran: { ms: 19 * MIN } }),
    task({ name: "checkout-ui", brief: "Build the checkout form on top of the cart API.", state: "running", after: ["api-contract", "cart-service"], workspaceId: "w_checkout", model: "sonnet", skills: ["webapp-testing"], publicSkills: [demoGiven], startedAt: ago(40 * MIN), expect: 30 * MIN, ran: { ms: 0, since: ago(39 * MIN), told: true } }),
    task({ name: "payments", brief: "Take payments with Stripe for the cart's total.", state: "running", after: ["cart-service"], harness: "codex", workspaceId: "w_payments", startedAt: ago(30 * MIN) }),
    task({ name: "inventory-sync", brief: "Report which products are out of stock.", state: "review", after: ["db-schema"], workspaceId: "w_inventory", startedAt: ago(90 * MIN), report: "Done. syncStock() reports the products that are out of stock; tests pass.", changes: { files: 1, additions: 4, deletions: 0 } }),
    task({ name: "email-receipts", brief: "Send a receipt after a paid order.", state: "failed", after: ["cart-service"], harness: "opencode", workspaceId: "w_email", startedAt: ago(45 * MIN), failures: 2, note: "Its workspace couldn't be made: no space left on device", attempts: [
      { at: ago(47 * MIN), workspaceId: "w_email_1", workspaceName: "email-receipts", hostId: "local", harness: "opencode", ended: ago(47 * MIN - 75_700), how: "failed", why: "The nested container engine didn't start: it gave no answer in 60 seconds", step: "engine", again: true },
      { at: ago(45 * MIN), workspaceId: "w_email", workspaceName: "email-receipts", hostId: "local", harness: "opencode", ended: ago(45 * MIN - 12_700), how: "failed", why: "Its workspace couldn't be made: no space left on device", step: "containers" },
    ] }),
    // Another Mindhead planned it, and this one found its workspace.
    task({ name: "invoices", brief: "Make a PDF invoice for a paid order.", state: "running", workspaceId: "w_invoices", at: ago(3 * HOUR), startedAt: ago(3 * HOUR), ran: { ms: 155 * MIN, since: ago(5 * MIN) }, adopted: { at: ago(50 * MIN), from: "w_invoices", because: "no task pointed at it" } }),
    task({ name: "e2e-tests", brief: "Test a whole purchase in a browser.", state: "waiting", after: ["checkout-ui", "payments"], skills: ["webapp-testing"] }),
    task({ name: "load-test", brief: "Find out how many checkouts a second it takes.", state: "waiting", after: ["e2e-tests"], hostId: "h_build" }),
    task({ name: "translations", brief: "Translate the checkout to German and French.", state: "waiting", after: ["api-contract"], harness: "codex", held: { provider: "OpenAI", until: now + 2 * HOUR } }),
    // A stranger's skill, which a person has to approve first.
    task({ name: "a11y-check", brief: "Check the checkout for screen readers and the keyboard.", state: "waiting", publicSkills: [demoWish] }),
    task({ name: "admin-orders", brief: "A page that lists orders for staff.", state: "waiting", after: ["db-schema"], hostId: "h_build" }),
    task({ name: "legacy-cleanup", brief: "Remove the old basket code.", state: "dropped", workspaceId: "w_legacy", startedAt: ago(6 * HOUR), note: "cart-service replaced all of it already.", endedAt: ago(5 * HOUR) }),
    // Not after cart-service, which is done: what it turned up is why this one exists.
    task({ name: "fix-cart-rounding", brief: "Round the cart's total once, after the lines are added up.", state: "waiting", because: ["cart-service"], why: "totals were rounded twice", at: ago(100 * MIN) }),
    ...graphTasks(now),
  ];

  const ask = (i: Pick<InboxItem, "id" | "workspaceId" | "kind" | "body"> & Partial<InboxItem>, mins: number): InboxItem => ({ at: ago(mins * MIN), to: "user", ...i });
  const inbox: InboxItem[] = [
    ask({ id: "i_dark", workspaceId: "w_dark", kind: "ask", body: "Should the theme follow the system setting until someone picks one?" }, 2),
    ask({ id: "i_publish", workspaceId: "w_pagination", kind: "publish", body: JSON.stringify({ title: "Page through orders with a cursor", body: "GET /orders returns 50 at a time and a cursor for the next ones. Closes #42.", head: sha("w_pagination Page through orders with a cursor"), branch: "mindhead/order-pagination" }) }, 12),
    ask({ id: "i_report", workspaceId: "w_search_claude", kind: "report", body: "Product search is done and tested. Compare it with the other two before merging one." }, 9),
    ask({ id: "i_refunds", workspaceId: "w_payments", kind: "ask", body: "Should refunds be part of this task, or a later one?", to: "w_lead" }, 11),
    ask({ id: "i_old", workspaceId: "w_checkout", kind: "ask", body: "Which currency?", to: "w_lead", answer: "Euro for now.", answeredAt: ago(35 * MIN), answeredBy: "agent", toldAt: ago(34 * MIN) }, 38),
    ask({ id: "i_skill", workspaceId: "w_lead", kind: "skill", body: `Asks to use the public skill ${demoWish.id}`, skill: { ...demoWish, projectId: "p_shop" } }, 7),
  ];

  for (const t of tasks) t.history = demoHistory(t, workspaces, inbox, now);
  for (const w of workspaces) if (tasks.some((t) => t.workspaceId === w.id) || workspaces.some((parent) => parent.id === w.parentId && parent.role)) w.skillsFixed = true;

  const note = (n: Pick<ReviewNote, "id" | "workspaceId" | "path" | "line" | "code" | "body"> & Partial<ReviewNote>): ReviewNote => ({ side: "new", at: ago(5 * MIN), ...n });
  const notes: ReviewNote[] = [
    note({ id: "n_1", workspaceId: "w_search_claude", path: "src/search/search.ts", line: 5, code: "  const words = query.toLowerCase().split(/\\s+/).filter(Boolean);", body: "Trim accents too, so that “café” finds “cafe”." }),
    note({ id: "n_2", workspaceId: "w_dark", path: "src/ui/header.ts", line: 6, code: '  toggle.onclick = () => document.documentElement.toggleAttribute("data-theme");', body: "Remember the choice across reloads.", sentAt: ago(4 * MIN) }),
  ];

  const harness = (id: string, name: string, version: string, extra: Partial<AppState["harnesses"][number]> = {}): AppState["harnesses"][number] => ({ id, name, secrets: [], picks: id !== "shell", takesSkills: id !== "shell", version, ...extra });
  const signIn: Harness["signIn"] = { screen: "sign in", how: "Run gemini there and follow what it says." };
  const harnesses: AppState["harnesses"] = [
    harness("claude", "Claude Code", "2.1.0", { assesses: true, skillRefresh: "live", switches: "any", secrets: ["ANTHROPIC_API_KEY"], about: "Anthropic's agent. Good at large changes across many files." }),
    harness("codex", "Codex", "0.98.0", { assesses: true, skillRefresh: "live", switches: "named", secrets: ["OPENAI_API_KEY"], about: "OpenAI's agent. Careful with tests and reviews.", stuck: [{ hostId: "h_build", version: "0.97.0", why: "the registry didn't answer" }] }),
    harness("opencode", "OpenCode", "1.4.2", { secrets: ["OPENROUTER_API_KEY"], about: "Works with models of almost any service." }),
    harness("gemini", "Gemini CLI", "0.21.0", { skillRefresh: { command: "/skills reload" }, secrets: ["GEMINI_API_KEY"], about: "Google's agent.", signIn }),
    harness("shell", "Shell only", "", { picks: false, version: undefined }),
  ];

  const list = (...models: [string, string, string][]) => ({ list: models.map(([id, name, of]) => ({ id, name, of })) });
  const choices = {
    claude: { ...list(["opus", "Opus", "Claude Code"], ["sonnet", "Sonnet", "Claude Code"], ["haiku", "Haiku", "Claude Code"], ["minimax/MiniMax-M4", "MiniMax-M4", "MiniMax"], ["openrouter", "Claude's models at OpenRouter", "OpenRouter"]), browse },
    codex: list(["gpt-5.5", "GPT-5.5", "Codex"], ["gpt-5.5-mini", "GPT-5.5 mini", "Codex"]),
    opencode: { ...list(["openrouter/qwen3-coder", "Qwen3 Coder", "OpenRouter"], ["openrouter/kimi-k3", "Kimi K3", "OpenRouter"]), browse },
    gemini: list(["gemini-3-pro", "Gemini 3 Pro", "Gemini CLI"]),
  };

  const NAMES: Record<string, string> = { claude: "Claude Code", codex: "Codex", opencode: "OpenCode", gemini: "Gemini CLI" };
  const takers = (ids: string[], gets: "login" | "key" | undefined, extra: Partial<LoginInfo["harnesses"][number]> = {}) => ids.map((id) => ({ id, name: NAMES[id]!, account: true, key: true, gets, ...extra }));
  const login = (l: Pick<LoginInfo, "id" | "name" | "group"> & Partial<LoginInfo>): LoginInfo => ({ ways: [], token: false, signedIn: false, use: "login", harnesses: [], own: [], ...l });
  const logins: LoginInfo[] = [
    login({ id: "anthropic", name: "Anthropic", group: "models", ways: [{ label: "Claude account", paste: true }], signedIn: true, account: "you@example.com", at: ago(12 * DAY), renews: true, renewedAt: ago(3 * HOUR), keyName: "ANTHROPIC_API_KEY", keyPage: "https://console.anthropic.com", harnesses: takers(["claude", "opencode"], "login") }),
    login({ id: "openai", name: "OpenAI", group: "models", ways: [{ label: "ChatGPT account" }], signedIn: true, account: "you@example.com", at: ago(40 * DAY), renews: true, problem: "The refresh token was turned down. Sign in again.", keyName: "OPENAI_API_KEY", harnesses: takers(["codex", "opencode"], "login") }),
    login({ id: "google", name: "Google", group: "models", ways: [{ label: "Google account", paste: true }], keyName: "GEMINI_API_KEY", harnesses: takers(["gemini", "opencode"], undefined) }),
    login({ id: "openrouter", name: "OpenRouter", group: "models", keyName: "OPENROUTER_API_KEY", key: "OPENROUTER_API_KEY", use: "key", keyPage: "https://openrouter.ai/settings/keys", harnesses: takers(["claude", "opencode"], "key", { account: false }) }),
    login({ id: "routerplus", name: "RouterPlus", group: "models", keyName: "TM_API_KEY", key: "TM_API_KEY", use: "key", keyPage: "https://app.routerplus.com/console/keys", harnesses: takers(["claude", "opencode", "pi", "crush"], "key", { account: false }) }),
    login({ id: "github", name: "GitHub", group: "git", ways: [{ label: "Code in a browser" }], token: true, signedIn: true, account: "you", at: ago(20 * DAY), git: { kind: "github", host: "github.com", url: "https://github.com" }, projects: "all" }),
    login({ id: "npm", name: "npm registry", group: "other", signedIn: true, at: ago(8 * DAY), files: [".npmrc"], projects: ["p_shop"] }),
  ];

  // The last run of each, as the list of workspaces carries it.
  for (const [id, [last]] of Object.entries(demoTests(now))) workspaces.find((w) => w.id === id)!.tests = testRunSummary(last!);

  const state: AppState = {
    version: "0.10.0-demo",
    hosts,
    projects,
    workspaces,
    harnesses,
    about: { models: { "claude opus": "The strongest, for planning and hard problems. $5 in, $25 out", "claude sonnet": "Fast and capable, for most tasks. $3 in, $15 out", "codex gpt-5.5": "OpenAI's strongest for code. $2 in, $12 out" }, at: ago(5 * HOUR) },
    versions: { at: ago(5 * HOUR) },
    models: Object.fromEntries(projects.map((p) => [p.id, choices])),
    inbox,
    tasks,
    removed: [{ id: "w_legacy", name: "legacy-cleanup", taskId: "t_legacy-cleanup", by: "orchestrator", why: "when the task was dropped", at: ago(5 * HOUR), state: "running", saved: "refs/mindhead/w_legacy/snapshot" }],
    untold: { w_lead: 1 },
    queued: {
      w_search_claude: { ready: true, items: [] },
      w_checkout: { ready: false, items: [{ id: "q_1", workspaceId: "w_checkout", pos: 0, at: ago(5 * MIN), text: "Validate the email before you enable Pay." }, { id: "q_2", workspaceId: "w_checkout", pos: 1, at: ago(3 * MIN), text: "Then add a test for an empty cart." }] },
      w_search_codex: { ready: false, paused: true, items: [{ id: "q_3", workspaceId: "w_search_codex", pos: 0, at: ago(2 * MIN), text: "Also match SKUs." }] },
      w_flaky: { ready: false, held: "Its workspace is stopped.", items: [{ id: "q_4", workspaceId: "w_flaky", pos: 0, at: ago(25 * HOUR), text: "Run it a hundred times before you call it fixed." }, { id: "q_5", workspaceId: "w_flaky", pos: 1, at: ago(25 * HOUR), text: "Then write down what it was." }] },
      w_banner: { ready: false, paused: true, pausedBy: "archiving", held: "Its workspace is archived.", items: [{ id: "q_6", workspaceId: "w_banner", pos: 0, at: ago(3 * DAY), text: "Take the banner down again on 2 January." }] },
    },
    notes,
    schedules: [
      { id: "s_deps", name: "update-deps", projectId: "p_shop", harness: "claude", prompt: "Update the dependencies, run the tests, and publish if they pass.", cron: "0 6 * * 1", enabled: true, lastRunAt: ago(5 * DAY), nextRunAt: now + 2 * DAY },
      { id: "s_audit", name: "security-look", projectId: "p_atlas", harness: "codex", prompt: "Look for new security advisories that concern us.", cron: "0 6 * * 1-5", enabled: false },
    ],
    logins,
    usageChecks: { anthropic: 0, openai: 0, openrouter: 0, routerplus: 0, github: 0 },
    usage: [
      { provider: "anthropic", bias: "less", source: "agent", at: ago(2 * MIN), inUse: true, windows: [{ label: "5-hour limit", usedPercent: 62, resetsAt: now + 2 * HOUR }, { label: "Weekly limit", usedPercent: 34, resetsAt: now + 4 * DAY }] },
      { provider: "openai", source: "service", at: ago(8 * MIN), inUse: true, limited: true, limitedUntil: now + 2 * HOUR, limitedBy: "service", windows: [{ label: "5-hour limit", usedPercent: 100, resetsAt: now + 2 * HOUR }] },
      { provider: "openrouter", bias: "more", source: "service", at: ago(20 * MIN), inUse: true, windows: [{ label: "Credit", left: 12.5, unit: "USD" }] },
      { provider: "routerplus", source: "service", at: ago(3 * MIN), windows: [{ label: "Credits", left: 18.75, used: 6.25, unit: "USD" }] },
      { provider: "github", source: "service", at: ago(HOUR), windows: [{ label: "Premium requests", used: 250, limit: 300, unit: "requests", resetsAt: now + 5 * DAY }] },
    ],
    skillRepos: [...demoDefaults(), demoRepo("p_shop")],
    skillDecisions: demoDecisions("p_shop", ago(3 * DAY)),
    assessments: [demoAssessment(ago(7 * MIN))],
    assessing: [],
    skills: [
      { id: "release-notes", description: "How we write release notes: short, for users, newest first.", projects: "all", at: ago(30 * DAY), files: [{ path: "SKILL.md", size: 412 }] },
      { id: "stripe-testing", description: "Test cards and webhooks for payments work.", projects: ["p_shop"], at: ago(6 * DAY), files: [{ path: "SKILL.md", size: 640 }, { path: "scripts/webhook.sh", size: 188 }], missing: [{ workspaceId: "w_payments", why: "a skill of the repository has the same name" }] },
      // Shared with nobody: the orchestrator gives it to the tasks that need it.
      { id: "webapp-testing", description: "Test a web page in a real browser, with screenshots.", projects: [], at: ago(4 * DAY), files: [{ path: "SKILL.md", size: 980 }, { path: "scripts/shoot.sh", size: 310 }] },
    ],
    templates: [
      { id: "tp_fix", name: "fix-issue", body: "Fix {{what}} on {{branch}}. Write a test that fails first.", projects: "all", at: ago(30 * DAY) },
      { id: "tp_review", name: "review", body: "Review the changes on {{branch}} and list what worries you.", projects: ["p_shop"], at: ago(9 * DAY) },
    ],
    commands: [
      { id: "c_test", name: "test", command: "bun test", projects: ["p_shop"], at: ago(30 * DAY) },
      { id: "c_dev", name: "dev-server", command: "bun run dev", projects: ["p_shop"], onStart: true, at: ago(30 * DAY) },
      { id: "c_go", name: "go-test", command: "go test ./...", projects: ["p_atlas"], at: ago(12 * DAY) },
    ],
    forges: {
      p_shop: { kind: "github", host: "github.com", name: "GitHub", pr: "pull request", api: true },
      p_atlas: { kind: "gitlab", host: "gitlab.example.com", name: "GitLab", pr: "merge request", api: true },
    },
    rooms: [],
    secrets: [{ name: "OPENROUTER_API_KEY", scope: "all" }, { name: "STRIPE_TEST_KEY", scope: "p_shop" }],
    sshKeys: demoSshKeys(now),
    // Opened by the window, see preview.ts.
    previews: [],
    forwards: [
      { workspaceId: "w_checkout", port: 5173, localPort: previewPort },
      { workspaceId: "w_dark", port: 5173, localPort: previewPort },
    ],
    devices: [{ id: "d_esp", name: "ESP32-S3 devkit", path: "/dev/ttyACM0", present: true, port: 2217, workspaces: ["w_sensor"], projects: [], user: { workspaceId: "w_sensor", since: ago(HOUR) }, shifty: true }],
  };
  return state;
}
