/**
 * The supervisor: one per workspace, started by tini as the container's
 * main program, running as the agent's own user.
 *
 * It listens on a Unix socket in a tmpfs of the container. The controller
 * reaches that through `exec`, the agent's `mindhead` command and the harness
 * hooks reach it directly. It is not a security boundary: the agent could
 * kill it or lie through it, and the controller treats what it says as
 * coming from the agent.
 */

import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync, existsSync, lstatSync } from "node:fs";
import { connect as netConnect, createServer, type Server, type Socket } from "node:net";
import { dirname, join, resolve } from "node:path";
import { FROM_THERE, Kind, Peer, PROTOCOL_VERSION, type Frame } from "../shared/protocol.ts";
import { deviceScan } from "../shared/devices.ts";
import { Share, Tunnel } from "../shared/tunnel.ts";
import type { TerminalInfo } from "../shared/types.ts";
import { engineUp } from "./engine.ts";
import { AgentStatus, QUIET_MS } from "./status.ts";
import { isBlank } from "../shared/plain.ts";
import { atPrompt } from "../shared/prompt.ts";
import { answers, Terminal, type Enter, type MayType, type OpenOptions, type Typed } from "./terminals.ts";
import * as repo from "./repo.ts";
import * as hunks from "./hunks.ts";
import { Changes } from "./changes.ts";
import { TestRuns } from "./tests.ts";
import { Checkpoints } from "./checkpoints.ts";
import { Deliveries } from "./deliveries.ts";
import { Limits } from "./limits.ts";
import { Logins } from "./logins.ts";
import { Skills } from "./skills.ts";
import { SSH_SOCKET, SshAgent } from "./ssh-agent.ts";
import { ActivityReader } from "./activity.ts";
import { AgentVitals } from "./vitals.ts";
import { inTerminal, inTranscripts } from "./search.ts";
import { listeningPorts, others } from "./watchers.ts";

export const SOCKET = "/run/mindhead/guest.sock";
const HOME = "/home/agent";
const MAX_FILE = 20 * 1024 * 1024;
/** A new agent waits this long for the one before it to end, which is killed two seconds after it is closed. */
const LAST_AGENT_MS = 10_000;

/** Given through the environment, so that it holds without a controller around. Never secrets. */
interface GuestConfig {
  id: string;
  name: string;
  /** Where the harness's login is, and what is in there once somebody signed in. */
  login?: { file: string; ready: string };
  skills?: string;
  /** Where the harness looks for standing instructions. */
  memory?: string;
  role?: "orchestrator";
  /** A regular expression for the harness's "you're not signed in" screen. */
  signedOut?: string;
  seed: Record<string, string>;
}

class Connection {
  readonly peer: Peer;
  controller = false;
  readonly attached = new Map<number, { terminal: Terminal; listener: (d: Uint8Array) => void }>();
  readonly tunnels = new Map<number, Tunnel>();
  readonly share = new Share();

  constructor(
    readonly socket: Socket,
    supervisor: Supervisor,
  ) {
    this.peer = new Peer((data) => socket.writable && socket.write(data), {
      onRequest: (method, params) => supervisor.request(this, method, params),
      onBinary: (frame) => supervisor.binary(this, frame),
    });
  }

  close(): void {
    this.peer.close();
    for (const { terminal, listener } of this.attached.values()) terminal.detach(listener);
    for (const tunnel of [...this.tunnels.values()]) tunnel.close();
  }
}

/** What an agent can read about its place here. */
export const guides = (role?: string) => ({ mindhead: guide(role), ...(role === "orchestrator" ? { "find-skills": "/opt/mindhead/find-skills.md" } : {}) });

export const guide = (role?: string) => (role === "orchestrator" ? "/opt/mindhead/orchestrator.md" : "/opt/mindhead/skill.md");

export class Supervisor {
  private readonly terminals = new Map<string, Terminal>();
  /** The agents' terminals whose process hasn't ended, also those that are closed already and not among `terminals` any more. */
  private readonly alive = new Set<Terminal>();
  private readonly connections = new Set<Connection>();
  private readonly started = Date.now();
  private nextTerminal = 1;
  private ports = "";
  private readonly changes = new Changes((summary) => {
    this.vitals.changed(summary);
    this.broadcast("changes", summary);
  });
  private readonly vitals = new AgentVitals(HOME, (vitals) => this.broadcast("vitals", vitals));
  private readonly tests = new TestRuns(repo.WORKSPACE, join(HOME, ".mindhead", "test-runs.json"), (run) => this.broadcast("tests", run));
  private readonly checkpoints = new Checkpoints();
  private readonly deliveries = new Deliveries();
  private readonly activity = new ActivityReader(HOME);
  /** Which harness the agent terminal runs. */
  private harness: "claude" | "codex" | "generic" = "generic";
  /** A turn is open from the moment a prompt is given until the agent is done with it. */
  private turn = false;
  /** The prompt that opened it, as far as it is known. */
  private prompt?: string;
  private promptAt = 0;
  private readonly status = new AgentStatus((s) => {
    this.vitals.status(s.state);
    this.broadcast("agent", this.agentNow(s));
    if (s.state === "working") this.turn = true;
    // A harness that says itself when it is done says so here. One that is only watched ends by going quiet; see endTurnIfQuiet.
    else if (s.state === "idle" || s.state === "exited") void this.endTurn();
  }, undefined, (text) => this.broadcast("turn", { text }));

  /** The agent's terminal while its task still has to be typed there. Nothing of Mindhead's own goes ahead of that. */
  private untold?: Terminal;

  private readonly limits = new Limits((told) => this.broadcast("limits", told));

  private readonly logins = new Logins(HOME);

  private readonly ssh = new SshAgent(HOME, { proxied: !!process.env.HTTPS_PROXY });

  private readonly skills: Skills;

  /** The repository as restoring a hunk needs it: the diff the window shows, and git to apply a patch. */
  private readonly tree: hunks.Tree = { diff: () => repo.diffBytes({}), apply: repo.applyPatch };

  constructor(private readonly config: GuestConfig) {
    this.skills = new Skills(HOME, config.skills);
  }

  private agentNow(s: AgentStatus) {
    return { state: s.state, message: s.message, failed: s.failed || undefined, since: s.since, signedOut: s.signedOut, ownLogin: s.ownLogin, turn: s.turn, cache: s.cache };
  }

  /** Checkpoints must never get in the agent's way: a repository that is in the middle of something is left alone. */
  private async checkpoint(why: "before" | "after", prompt?: string): Promise<void> {
    if (!repo.isReady()) return;
    try {
      await this.checkpoints.take({ why, prompt });
    } catch {
      // The repository can be in the middle of anything.
    }
  }

  /** A prompt is given to the agent: what the code is now is worth keeping. */
  private async startTurn(prompt?: string): Promise<void> {
    this.turn = true;
    this.prompt = prompt;
    this.promptAt = Date.now();
    this.vitals.prompted();
    await this.checkpoint("before", prompt);
  }

  private async endTurn(): Promise<void> {
    if (!this.turn) return;
    this.turn = false;
    await this.checkpoint("after");
  }

  /** A harness that doesn't say when it is done: nothing from its terminal for a while, and it isn't at work. */
  private endTurnIfQuiet(): void {
    const agent = [...this.terminals.values()].findLast((t) => t.kind === "agent" && t.running);
    const { state } = this.status;
    if (!agent || state === "working" || state === "waiting" || state === "starting") return;
    if (Date.now() - Math.max(agent.lastOutput, this.promptAt) < QUIET_MS) return;
    void this.endTurn();
  }

  start(): void {
    mkdirSync(dirname(SOCKET), { recursive: true, mode: 0o700 });
    rmSync(SOCKET, { force: true });
    this.prepareHome();
    this.deliveries.open(join(HOME, ".mindhead", "typed.json"));
    const { login } = this.config;
    if (login) setInterval(() => this.status.setOwnLogin(this.logins.own(login.file, new RegExp(login.ready))), 3000);

    createServer((socket) => {
      const connection = new Connection(socket, this);
      this.connections.add(connection);
      socket.on("data", (data) => {
        try {
          connection.peer.feed(data as Buffer);
        } catch {
          socket.destroy();
        }
      });
      socket.on("error", () => socket.destroy());
      socket.on("close", () => {
        connection.close();
        this.connections.delete(connection);
      });
    }).listen(SOCKET);
    this.ssh.listen();

    setInterval(() => this.checkPorts(), 2500);
    setInterval(() => this.endTurnIfQuiet(), 1000);
    setInterval(() => { if (repo.isReady()) void this.changes.tick(); }, 3000);
    setInterval(() => void this.vitals.look(), 5000);
    if (this.config.signedOut) setInterval(() => void this.checkSignIn(new RegExp(this.config.signedOut!, "i")), 2000);
    process.on("SIGTERM", () => this.stop());
    process.on("SIGINT", () => this.stop());
    console.log(`mindhead: ${this.config.name} (${this.config.id}) is up`);
  }

  private stop(): void {
    for (const terminal of this.terminals.values()) terminal.close();
    this.logins.clear();
    // A harness saves its session when it is hung up on.
    setTimeout(() => { this.logins.clear(); process.exit(0); }, 1500);
  }

  /** Files a harness expects. In one of them there can be a login, too, and it goes away with that. */
  private seed(): void {
    for (const [file, content] of Object.entries(this.config.seed)) {
      const path = join(HOME, file);
      if (existsSync(path)) continue;
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, { mode: 0o600 });
    }
  }

  private prepareHome(): void {
    this.seed();
    if (this.config.skills) for (const [name, file] of Object.entries(guides(this.config.role))) try {
      const dir = join(this.skills.root(), name);
      mkdirSync(dir, { recursive: true });
      // A link the workspace put there is its own, and nothing is written through it.
      if (lstatSync(dir).isDirectory()) copyFileSync(file, join(dir, "SKILL.md"));
    } catch { /* A blocked skills folder mustn't keep the supervisor from starting. */ }
    // An orchestrator lives long, and its first instructions scroll out of its memory.
    if (this.config.role && this.config.memory) {
      const path = join(HOME, this.config.memory);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, readFileSync(guide(this.config.role), "utf8").replace(/^---\n[\s\S]*?\n---\n+/, ""));
    }
    mkdirSync(join(HOME, ".tmp"), { recursive: true });
  }

  private broadcast(event: string, data: unknown): void {
    for (const c of this.connections) if (c.controller) c.peer.event(event, data);
  }

  // ── Requests ───────────────────────────────────────────────────────────

  async request(from: Connection, method: string, p: any): Promise<unknown> {
    switch (method) {
      // From the controller. The agent could call these too: they give it
      // nothing it doesn't have as the same user in the same container.
      case "hello":
        from.controller = true;
        return {
          protocol: PROTOCOL_VERSION,
          name: this.config.name,
          started: this.started,
          terminals: this.list(),
          agent: this.agentNow(this.status),
          ports: this.openPorts(),
          ready: repo.isReady(),
          changes: this.changes.summary,
          vitals: this.vitals.now(),
          testRuns: this.tests.known(),
          kernel: kernelFacts(),
          confirms: true,
          devices: true,
          sshKeys: true,
          limits: this.limits.now(),
          toldTask: this.deliveries.task,
        };
      case "ping": return "pong";
      // Labels can't be changed. This is where another controller finds the name.
      case "rename": this.config.name = String(p.name); return;
      case "repo.init": return repo.init(p);
      // Told to everybody as well, so that nobody goes on with something older than this answer.
      case "repo.status": return this.changes.look();
      case "repo.diff": return repo.diff(p);
      case "repo.commit": return repo.commit(p).finally(() => this.lookAtChanges());
      case "repo.discard": return repo.discard(p).finally(() => this.lookAtChanges());
      case "repo.restore": return hunks.restore(this.tree, p).finally(() => this.lookAtChanges());
      case "repo.log": return repo.log();
      case "repo.snapshot": return repo.snapshot();
      case "repo.base": return repo.setBase(p).finally(() => this.lookAtChanges());
      case "tests.command": return this.tests.command();
      case "tests.run": {
        if (!repo.isReady()) throw new Error("The workspace is still getting ready");
        const selected = this.tests.command(p.command);
        if (!selected) throw new Error("Set a test command first");
        return this.tests.start(selected.command, selected.guessed, baseEnv(), p.by === "mindhead" ? "mindhead" : "person");
      }
      case "tests.cancel": return this.tests.cancel(p.run);
      case "checkpoint.list": return this.checkpoints.list();
      case "checkpoint.take": return this.checkpoints.take({ why: p.why === "before" || p.why === "after" ? p.why : "hand", prompt: typeof p.prompt === "string" ? p.prompt : undefined, label: typeof p.label === "string" ? p.label : undefined, always: p.always === true });
      case "checkpoint.diff": return this.checkpoints.diff({ n: Number(p.n), to: p.to === undefined || p.to === null ? undefined : Number(p.to) });
      case "checkpoint.plan": return this.checkpoints.plan(Number(p.n));
      case "checkpoint.restore": return this.checkpoints.restore({ n: Number(p.n), branch: p.branch === true }).finally(() => this.lookAtChanges());
      case "term.open":
        if (p.kind === "agent") await this.lastAgentGone();
        // A prompt that goes in with the command starts a turn as the agent starts: what the code was before it is kept before that.
        if (p.kind === "agent" && p.prompt) await this.startTurn(p.prompt);
        return this.open(p);
      case "term.attach": return this.attach(from, p.id);
      case "term.detach": return this.detach(from, p.id);
      case "term.resize": return this.terminal(p.id).resize(p.cols, p.rows);
      case "term.close": return this.closeTerminal(p.id);
      case "term.read": return this.terminal(p.id).text(Math.min(Number(p.lines) || 60, 2000));
      case "term.type": return this.deliveries.once(p.delivery, async (before, failed) => {
        const terminal = this.terminal(p.id);
        if (isBlank(String(p.text))) return;
        // An agent's terminal that isn't the one that runs gets nothing.
        if (terminal.kind === "agent" && this.agent() !== terminal) throw new Error("the program in that terminal has ended");
        // Its task comes first, also ahead of what a person forces. The controller keeps this until then.
        if (terminal === this.untold) return { deferred: true };
        if (p.whenReady) await terminal.settled();
        // It may have been closed meanwhile, and what is known of prompts and turns is another one's by now.
        if (!terminal.running) throw new Error("the program in that terminal has ended");
        // Its harness waits at a prompt, and Enter could answer that. The controller says when that is fine.
        const may: MayType | undefined = p.notAtPrompt === true && terminal.kind === "agent" ? () => !atPrompt(this.status) : undefined;
        const refusal = () => ({ atPrompt: { line: this.status.message } });
        if (may && !may("text")) return refusal();
        // A prompt to the agent starts a turn: what the code is now is worth keeping. That takes a moment, too, so the terminal asks again.
        if (terminal.kind === "agent" && p.submit !== false) await this.startTurn(String(p.text));
        const typed = await terminal.type(String(p.text), p.submit !== false, may, { before, failed });
        if (typed === "ended") throw new Error("the program in that terminal has ended");
        if (typed === "refused") return refusal();
        if (typed === "half") return { ...refusal(), half: true };
        if (typed === "stuck") return { atPrompt: {}, half: true, stuck: true };
        return;
      }, p);
      case "term.state": { const t = this.terminal(p.id); return { running: t.running, exitCode: t.info().exitCode }; }
      case "skill.plan": return this.skills.plan(String(p.by), p.skills);
      case "skill.put": return this.skills.put(String(p.by), p.skill);
      case "login.put": this.logins.put(String(p.by), p.logins); return this.seed();
      case "login.look": return this.logins.look(p.files);
      case "login.changed": return this.logins.changed(this.started);
      case "others": return this.others();
      case "activity.checkpoints": return this.checkpoints.list().then(all => all.slice(0, 100));
      case "activity.list": return this.activity.list(p);
      case "search": return this.search(p);
      case "agent.tell": return this.deliveries.once(p.delivery, async (before, failed) => { const typed = await this.tell(String(p.text), { before, failed }, p.terminal); return { taken: typed === "typed", ...(typed === "stuck" ? { half: true } : {}) }; }, p).then((r) => ({ taken: !("unnoted" in r), ...r }));
      case "fs.list": return listFolder(String(p.path));
      case "fs.read": return readBlob(String(p.path));
      case "fs.write": return writeBlob(String(p.path), String(p.data));
      case "ssh.put": return this.ssh.put(String(p.by), p.keys, (what) => from.peer.call("ssh.sign", what, 20_000));
      case "devices.put": return this.listenFor(new Set((p.ports as unknown[]).map(Number)));
      case "tcp.open": return this.connect(from, Number(p.channel), Number(p.port), p.confirms === true);

      // A controller from before asks without `details` and takes anything but a plain false for a yes.
      case "engine.wait": return engineUp().then((answer) => (p?.details === true ? answer : answer.up));

      // From inside the workspace.
      case "hook": {
        if (p.source === "claude-status") return this.limits.status(p.data);
        const submitted = p.source === "claude" && p.data?.hook_event_name === "UserPromptSubmit";
        // A late word of a harness that has ended, or whose terminal is closed, starts nothing.
        if (submitted && !this.agent()) return;
        // Claude Code says what the prompt was; the others only say when a turn is over.
        // One that somebody started by hand beside another harness gives that no turn.
        if (submitted && this.harness === "claude") {
          const prompt = typeof p.data.prompt === "string" ? p.data.prompt : undefined;
          // One that was typed, or went in with the command, is this same prompt and not a second.
          if (!this.turn || prompt?.trim() !== this.prompt?.trim()) await this.startTurn(prompt);
        }
        // Tests that ran say how the code is, whoever ran them.
        this.tests.observe(p.source, p.data);
        // The status takes it only from the harness that runs here.
        return this.status.hook(String(p.source), p.data);
      }
      case "agent": {
        const result = await this.forward(String(p.command), p.params);
        // The harness gave up on the command that waited for this. It still has to hear it.
        if (p.command === "answered" && from.socket.destroyed && typeof (result as { answer?: unknown })?.answer === "string") void this.insist(`[Mindhead] The answer to what you asked: ${(result as { answer: string }).answer}`);
        return result;
      }
    }
    throw new Error(`unknown request ${method}`);
  }

  /** What was said in here. A harness that keeps transcripts is read first; otherwise the agent's terminal. */
  private async search(p: any): Promise<unknown> {
    const query = String(p?.query ?? "").slice(0, 300);
    const limit = Math.min(Math.max(Math.floor(Number(p?.limit)) || 12, 1), 50);
    const written = await inTranscripts(HOME, query, limit);
    if (written) return { source: "transcript", ...written };
    const agent = [...this.terminals.values()].findLast((t) => t.kind === "agent");
    return { source: "terminal", ...(agent ? await inTerminal(agent, query, limit) : { hits: [], more: 0 }) };
  }

  binary(from: Connection, frame: Frame): void {
    if (frame.kind === Kind.TermIn) {
      for (const t of this.terminals.values()) if (t.n === frame.channel) {
        // Somebody typed something and pressed Enter. Claude Code tells what it was; for the others it can't wait for that.
        if (t.kind === "agent" && this.harness !== "claude" && t.submits(frame.payload)) void this.startTurn();
        t.input(frame.payload);
        if (t === this.untold && answers(frame.payload)) this.status.answered();
      }
    } else from.tunnels.get(frame.channel)?.frame(frame);
  }

  /** The agent's terminal while its program runs. There is one at a time: see `lastAgentGone`. */
  private agent(): Terminal | undefined {
    return [...this.terminals.values()].findLast((t) => t.kind === "agent" && t.running);
  }

  /** Until no agent runs any more. A second one would share the first one's status, and a prompt of one would not hold what goes to the other. */
  private async lastAgentGone(): Promise<void> {
    if (this.agent()) throw new Error("the agent is running already");
    // One that was closed is killed if it doesn't end by itself, so this is short.
    const ended = Promise.all([...this.alive].map((t) => t.gone)).then(() => true);
    if (!(await Promise.race([ended, Bun.sleep(LAST_AGENT_MS).then(() => false)]))) throw new Error("the agent that ran before hasn't ended yet");
  }

  /** Says something to the agent, if this is a moment to: between two turns, and with nobody typing. `terminal` is the one the controller means, if it says. "stuck": see Terminal.type. */
  private async tell(text: string, enter?: Enter, terminal?: unknown): Promise<Typed | "busy"> {
    const agent = this.agent();
    if (!agent || (typeof terminal === "string" && terminal !== agent.id)) return "busy";
    const free = () => this.agent() === agent && this.untold !== agent && !agent.composing && this.status.state === "idle" && !this.status.signedOut;
    if (!free()) return "busy";
    // This takes a moment, and so does what is being typed already. The terminal asks again right before it writes.
    await this.startTurn(text);
    return agent.type(text, true, (what) => (what === "text" ? free() : !atPrompt(this.status)), enter);
  }

  /** Types the task of a harness that doesn't take it with its command: once it is ready, no prompt is in the way and nobody is typing. If this ends before that, the controller hands the task over again at the next start, so it has to know. */
  private async typeTask(terminal: Terminal, text: string): Promise<void> {
    this.untold = terminal;
    const told = () => this.broadcast("told", { task: terminal.id });
    const may: MayType = (what) => !atPrompt(this.status) && (what === "enter" || !terminal.composing);
    try {
      for (;; await Bun.sleep(300)) {
        await terminal.settled();
        if (!terminal.running) return;
        // With nothing in it to type it is done, and the controller has to know that just the same.
        if (isBlank(text)) {
          this.deliveries.told(terminal.id);
          return told();
        }
        if (!may("text")) continue;
        await this.startTurn(text);
        // Its task is typed again where it isn't seen: without it the agent does nothing at all.
        const last = this.deliveries.task;
        const typed = await terminal.type(text, true, may, { before: () => this.deliveries.told(terminal.id), failed: () => this.deliveries.told(last), after: told }, true);
        if (typed === "typed") return;
      }
    } finally {
      if (this.untold === terminal) this.untold = undefined;
    }
  }

  /** What would be lost if this container were started over now, besides the harness's own process, which goes on where it was. */
  private others(): string[] {
    const agent = [...this.terminals.values()].findLast((t) => t.kind === "agent" && t.running);
    return [
      ...others(agent?.pid, agent?.program ?? ""),
      ...([...this.terminals.values()].some((t) => t.composing) ? ["a text somebody is writing"] : []),
      ...(this.status.later ? ["something its agent does later or in the background"] : []),
    ];
  }

  private async insist(text: string): Promise<void> {
    while ((await this.tell(text)) !== "typed") await Bun.sleep(2000);
  }

  /** The agent's own `mindhead` command: answered by the controller, which knows this workspace by its link. */
  private async forward(command: string, params: unknown): Promise<unknown> {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const controller = [...this.connections].filter((c) => c.controller).at(-1);
      if (controller) return controller.peer.call(`agent.${command}`, params, 0);
      if (Date.now() > deadline) throw new Error("no Mindhead controller is connected right now; try again later");
      await Bun.sleep(500);
    }
  }

  // ── Terminals ──────────────────────────────────────────────────────────

  private list(): TerminalInfo[] {
    return [...this.terminals.values()].map((t) => t.info());
  }

  private terminal(id: string): Terminal {
    const found = this.terminals.get(id);
    if (!found) throw new Error("that terminal is gone");
    return found;
  }

  private open(p: OpenOptions & { typeWhenReady?: string; /** A prompt that goes in with the command, as the controller tells. */ prompt?: string; status?: "claude" | "codex" | "generic" }): TerminalInfo {
    if (this.terminals.has(p.id)) throw new Error("that terminal exists already");
    // Another one may have been opened since `lastAgentGone`.
    if (p.kind === "agent" && (this.agent() || this.alive.size)) throw new Error("the agent is running already");
    const terminal = new Terminal(this.nextTerminal++, { ...p, env: { ...baseEnv(), ...p.env } }, {
      exit: (t) => {
        this.alive.delete(t);
        // Another starts only after this.
        if (t.kind === "agent") {
          this.status.exited(t.exitCode);
          this.vitals.exited();
        }
        this.broadcast("terminals", this.list());
        this.lookAtChanges();
      },
      activity: (t, solicited) => {
        this.changes.stir();
        if (t.kind === "agent") this.vitals.activity(solicited);
        this.status.activity(t, solicited);
      },
      attention: (t, message) => this.status.attention(t, message),
      status: (t, status) => this.status.program(t, status),
    });
    this.terminals.set(p.id, terminal);
    if (p.kind === "agent") {
      this.alive.add(terminal);
      this.status.launched(p.status ?? "generic");
      this.harness = p.status ?? "generic";
      this.vitals.launched(terminal.program, () => terminal.visible());
      if (p.status === "claude") void this.watchScreen(terminal);
      // This is the one place that keeps what the code was before a prompt, whatever way the prompt comes.
      if (p.typeWhenReady) void this.typeTask(terminal, p.typeWhenReady);
    }
    this.broadcast("terminals", this.list());
    return terminal.info();
  }

  /** The snapshot goes out as an event, because its place among the output is what counts. */
  private async attach(from: Connection, id: string): Promise<void> {
    const terminal = this.terminal(id);
    this.detach(from, id);
    const listener = (data: Uint8Array) => {
      // A client that can't keep up gets a fresh screen later instead of a queue without end.
      if (from.socket.writableLength > 8 * 1024 * 1024) {
        this.detach(from, id);
        from.peer.event("terminal.lagged", { id });
        return;
      }
      from.peer.binary(Kind.TermOut, terminal.n, data);
    };
    from.attached.set(terminal.n, { terminal, listener });
    await terminal.attach((screen) => from.peer.event("terminal.screen", { id, n: terminal.n, ...screen }), listener);
  }

  private detach(from: Connection, id: string): void {
    const terminal = this.terminals.get(id);
    const entry = terminal && from.attached.get(terminal.n);
    if (!entry) return;
    terminal.detach(entry.listener);
    from.attached.delete(terminal.n);
  }

  private closeTerminal(id: string): void {
    const terminal = this.terminal(id);
    terminal.close();
    this.terminals.delete(id);
    this.broadcast("terminals", this.list());
  }

  // ── Port forwarding ────────────────────────────────────────────────────

  private async connect(from: Connection, channel: number, port: number, confirms: boolean): Promise<void> {
    if (!(port > 0 && port < 65536)) throw new Error("bad port");
    // Before anything else: what the client says may be right behind.
    const tunnel = new Tunnel(from.peer, channel, confirms, from.share, () => from.tunnels.delete(channel));
    from.tunnels.set(channel, tunnel);
    let last: unknown;
    for (const host of ["127.0.0.1", "::1"]) {
      try {
        return tunnel.use(await dial(host, port));
      } catch (err) {
        last = err;
      }
    }
    tunnel.close();
    throw new Error(`nothing answers on port ${port}: ${last instanceof Error ? last.message : last}`);
  }

  // ── Devices of the controller's machine ────────────────────────────────

  /** One port each, and whoever connects to it is connected to the device. */
  private readonly devices = new Map<number, Server>();
  private nextFromHere = FROM_THERE;

  private async listenFor(ports: Set<number>): Promise<void> {
    for (const [port, server] of this.devices) if (!ports.has(port)) { server.close(); this.devices.delete(port); }
    for (const port of ports) {
      if (this.devices.has(port)) continue;
      const server = createServer({ allowHalfOpen: true, pauseOnConnect: true }, (socket) => this.toDevice(socket, port));
      this.devices.set(port, server);
      await new Promise<void>((done, fail) => {
        server.once("error", (err) => { this.devices.delete(port); fail(new Error(`port ${port} is taken in the workspace: ${err.message}`)); });
        server.listen(port, "127.0.0.1", () => done());
      });
      server.on("error", () => {});
    }
    this.checkPorts();
  }

  private toDevice(socket: Socket, port: number): void {
    socket.on("error", () => socket.destroy());
    const controller = [...this.connections].filter((c) => c.controller).at(-1);
    if (!controller) return void socket.destroy();
    const channel = this.nextFromHere;
    this.nextFromHere = channel === 0xffffffff ? FROM_THERE : channel + 1;
    const tunnel = new Tunnel(controller.peer, channel, true, controller.share, () => controller.tunnels.delete(channel));
    controller.tunnels.set(channel, tunnel);
    // It is there before anything the program says.
    controller.peer.call("device.open", { channel, port }, 15_000).catch(() => tunnel.close());
    tunnel.use(socket);
  }

  // ── Watching ───────────────────────────────────────────────────────────

  /** Those of the agent's programs, not the ones that lead to a device. */
  private openPorts() {
    return listeningPorts().filter((p) => !this.devices.has(p.port));
  }

  private checkPorts(): void {
    const ports = this.openPorts();
    const now = JSON.stringify(ports);
    if (now === this.ports) return;
    this.ports = now;
    this.broadcast("ports", ports);
  }

  /** Claude Code's hooks don't tell of every prompt, nor that one was allowed. Its screen does. */
  private async watchScreen(terminal: Terminal): Promise<void> {
    for (; terminal.running; await Bun.sleep(300)) {
      const shown = await terminal.visible();
      // Another one may have been started in the meantime, and the status is that one's.
      if ([...this.terminals.values()].findLast((t) => t.kind === "agent") !== terminal) return;
      if (terminal.running) this.status.screen(shown);
    }
  }

  private async checkSignIn(pattern: RegExp): Promise<void> {
    const agent = [...this.terminals.values()].findLast((t) => t.kind === "agent" && t.running);
    // The visible screen only: what scrolled away was then, not now.
    if (agent) this.status.setShown(pattern.test(await agent.visible()));
  }

  /** Something was just done to the repository. */
  private lookAtChanges(): void {
    if (repo.isReady()) void this.changes.look().catch(() => {});
  }
}

function dial(host: string, port: number): Promise<Socket> {
  return new Promise((done, fail) => {
    const socket = netConnect({ host, port, allowHalfOpen: true });
    socket.once("connect", () => done(socket));
    socket.once("error", fail);
  });
}

function baseEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== "MINDHEAD_SPEC") env[key] = value;
  }
  return { ...env, HOME, USER: "agent", SHELL: "/bin/bash", LANG: "C.UTF-8", TMPDIR: `${HOME}/.tmp`, SSH_AUTH_SOCK: SSH_SOCKET, MINDHEAD: "1" };
}

/** What the kernel says this container may do. Part of the audit. */
function kernelFacts(): Record<string, string> {
  let devices = "";
  try {
    const scan = Bun.spawnSync(["/bin/sh", "-c", deviceScan], { timeout: 15_000 });
    if (scan.success) devices = scan.stdout.toString();
  } catch { /* The controller retries through the engine. */ }
  const status = readFileSync("/proc/self/status", "utf8");
  const field = (name: string) => new RegExp(`^${name}:\\s*(.+)$`, "m").exec(status)?.[1]?.trim() ?? "";
  return {
    devices,
    uid: field("Uid").split(/\s+/)[0] ?? "",
    capEff: field("CapEff"),
    capBnd: field("CapBnd"),
    noNewPrivs: field("NoNewPrivs"),
    seccomp: field("Seccomp"),
    uidMap: readFileSync("/proc/self/uid_map", "utf8").trim().replace(/\s+/g, " "),
  };
}

function within(path: string): string {
  const full = resolve("/workspace", path);
  if (!["/workspace", HOME].some((root) => full === root || full.startsWith(`${root}/`))) throw new Error("only files in the workspace or the home folder");
  return full;
}

function listFolder(path: string): { name: string; dir: boolean; size: number }[] {
  const full = within(path);
  return readdirSync(full, { withFileTypes: true })
    .filter((e) => e.name !== ".git")
    .map((e) => {
      let size = 0;
      let dir = e.isDirectory();
      try {
        const st = statSync(join(full, e.name));
        size = st.size;
        dir = st.isDirectory();
      } catch { /* a dangling link */ }
      return { name: e.name, dir, size };
    })
    .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
    .slice(0, 5000);
}

function readBlob(path: string): { data: string; size: number } {
  const full = within(path);
  const { size } = statSync(full);
  if (size > MAX_FILE) throw new Error(`the file is too large to show (${Math.round(size / 1024 / 1024)} MB)`);
  return { data: readFileSync(full).toString("base64"), size };
}

function writeBlob(path: string, data: string): { path: string } {
  const full = within(path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, Buffer.from(data, "base64"));
  return { path: full };
}
