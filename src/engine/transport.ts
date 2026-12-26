/**
 * How a command reaches the machine the engine is on.
 *
 * Mindhead never talks to an engine over a network API. It runs the engine's
 * own CLI on the engine's own machine: directly, or through ssh. A remote
 * host therefore needs sshd and Podman or Docker, and nothing else: no
 * daemon of ours, no open port, no Docker API on TCP.
 */

import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { HostConfig } from "../shared/types.ts";
import { paths } from "../core/paths.ts";

export interface ExecOptions {
  stdin?: string | Uint8Array | ReadableStream<Uint8Array>;
  timeoutMs?: number;
  /** Give up when it says nothing for this long. For what may take hours but always shows progress. */
  idleMs?: number;
  /** Called with each line of stderr and stdout as it arrives. */
  onLine?: (line: string) => void;
  /** Don't throw on a non-zero exit. */
  allowFailure?: boolean;
  /** Added to the environment, for what must not be on a command line. Only for programs on this machine. */
  env?: Record<string, string>;
  /** Give up when somebody doesn't want it any more. */
  signal?: AbortSignal;
  /** How long a command that was given up on is left before it is killed outright. */
  graceMs?: number;
  /** How often it is looked at whether it has said nothing for `idleMs`. */
  idleCheckMs?: number;
}

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export class ExecError extends Error {
  constructor(
    readonly command: string,
    readonly result: ExecResult,
  ) {
    const detail = (result.stderr.trim() || result.stdout.trim()).split("\n").slice(-6).join("\n");
    super(`${command} failed (exit ${result.code})${detail ? `: ${detail}` : ""}`);
  }
}

/** Quote for a POSIX shell. Plain words stay readable. */
export function shellQuote(word: string): string {
  if (word !== "" && /^[A-Za-z0-9_@%+=:,./-]+$/.test(word)) return word;
  return `'${word.replaceAll("'", `'\\''`)}'`;
}

export abstract class Transport {
  abstract readonly label: string;

  /** The argv to spawn here so that `command` runs there. */
  abstract argv(command: string[], opts?: { tty?: boolean; session?: number }): string[];

  async exec(command: string[], opts: ExecOptions = {}): Promise<ExecResult> {
    return run(this.argv(command), opts, command.slice(0, 3).join(" "));
  }
}

export class LocalTransport extends Transport {
  readonly label = "this machine";
  argv(command: string[]): string[] {
    return command;
  }
}

/**
 * macOS keeps Podman in a virtual machine, and its CLI there is a remote
 * client that can't hand over a seccomp profile. Running the CLI inside the
 * machine makes it a normal Linux host.
 */
export class PodmanMachineTransport extends Transport {
  readonly label = "the Podman machine";
  argv(command: string[]): string[] {
    return ["podman", "machine", "ssh", command.map(shellQuote).join(" ")];
  }
}

/** sshd allows 10 sessions on one connection by default; stay under it. */
export const SESSIONS_PER_CONNECTION = 8;

export class SshTransport extends Transport {
  readonly label: string;
  private readonly key: string;
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly ssh: NonNullable<HostConfig["ssh"]>) {
    super();
    // A target that starts with "-" would be read as an option of ssh.
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.@:%[\]-]*$/.test(ssh.target)) {
      throw new Error(`"${ssh.target}" is not a valid SSH target`);
    }
    this.label = ssh.target;
    this.key = createHash("sha256")
      .update(JSON.stringify([ssh.target, ssh.port ?? 0, ssh.identityFile ?? ""]))
      .digest("hex")
      .slice(0, 16);
  }

  /** Not more at once than connection 0 has room for; git uses it too. */
  override async exec(command: string[], opts: ExecOptions = {}): Promise<ExecResult> {
    if (this.running >= SESSIONS_PER_CONNECTION - 1) await new Promise<void>((go) => this.waiting.push(go));
    this.running++;
    try {
      return await super.exec(command, opts);
    } finally {
      this.running--;
      this.waiting.shift()?.();
    }
  }

  /**
   * Short commands share connection 0. Long-lived links pass their own
   * number and are spread over further connections.
   */
  argv(command: string[], opts: { tty?: boolean; session?: number } = {}): string[] {
    const slot = opts.session === undefined ? 0 : 1 + Math.floor(opts.session / SESSIONS_PER_CONNECTION);
    return [...this.base(slot, opts.tty ?? false), "--", this.ssh.target, command.map(shellQuote).join(" ")];
  }

  /**
   * Opens connection `slot` with the terminal attached, so that ssh can ask
   * for a passphrase or a code. Everything after that goes over the open
   * connections: 0 for commands, each further one for eight workspaces.
   */
  loginArgv(slot: number): string[] {
    const argv = this.base(slot, false).filter((arg, i, all) => arg !== "BatchMode=yes" && !(arg === "-o" && all[i + 1] === "BatchMode=yes"));
    return [...argv, "--", this.ssh.target, "true"];
  }

  private base(slot: number, tty: boolean): string[] {
    const dir = paths.sshControl();
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const argv = [
      "ssh",
      "-o", "BatchMode=yes",
      "-o", "ConnectTimeout=10",
      "-o", "ServerAliveInterval=15",
      "-o", "ServerAliveCountMax=3",
      "-o", "ControlMaster=auto",
      "-o", `ControlPath=${join(dir, `${this.key}-${slot}`)}`,
      "-o", "ControlPersist=600",
      // Nothing of the user's session goes to the host.
      "-o", "ForwardAgent=no",
      "-o", "ForwardX11=no",
      "-o", "ClearAllForwardings=yes",
      "-o", "PermitLocalCommand=no",
    ];
    if (this.ssh.port) argv.push("-p", String(this.ssh.port));
    if (this.ssh.identityFile) argv.push("-i", this.ssh.identityFile);
    argv.push(tty ? "-t" : "-T");
    return argv;
  }
}

/** Run a command here and collect what it says. */
export async function run(argv: string[], opts: ExecOptions = {}, name = argv.slice(0, 2).join(" ")): Promise<ExecResult> {
  let proc: Bun.Subprocess<any, "pipe", "pipe">;
  try {
    proc = Bun.spawn(argv, {
      stdin: opts.stdin === undefined ? "ignore" : typeof opts.stdin === "string" ? new TextEncoder().encode(opts.stdin) : (opts.stdin as any),
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, ...opts.env },
    });
  } catch (err) {
    const result = { code: 127, stdout: "", stderr: err instanceof Error ? err.message : String(err) };
    if (opts.allowFailure) return result;
    throw new ExecError(name, result);
  }
  const out = { stdout: "", stderr: "" };
  let late: string | undefined;
  let last = Date.now();
  const gaveUp = Promise.withResolvers<number>();
  const giveUp = (why: string) => {
    late = why;
    proc.kill();
    // What it started may live on and hold its output open: an ssh below a git. That must not hold us.
    setTimeout(() => { proc.kill("SIGKILL"); gaveUp.resolve(124); }, opts.graceMs ?? 1500);
  };
  const calledOff = () => giveUp("it was called off");
  if (opts.signal?.aborted) calledOff();
  else opts.signal?.addEventListener("abort", calledOff, { once: true });
  const timer = opts.timeoutMs ? setTimeout(() => giveUp(`timed out after ${opts.timeoutMs! / 1000}s`), opts.timeoutMs) : undefined;
  const idle = opts.idleMs ? setInterval(() => { if (!late && Date.now() - last > opts.idleMs!) giveUp(`nothing happened for ${opts.idleMs! / 1000}s`); }, opts.idleCheckMs ?? 1000) : undefined;
  const collected = Promise.all((["stdout", "stderr"] as const).map((from) => collect(proc[from], (text) => { last = Date.now(); out[from] += text; }, opts.onLine)));
  const code = await Promise.race([collected.then(() => proc.exited), gaveUp.promise]);
  clearTimeout(timer);
  clearInterval(idle);
  opts.signal?.removeEventListener("abort", calledOff);
  const result: ExecResult = {
    code: late ? 124 : code,
    stdout: out.stdout,
    stderr: late ? `${out.stderr}\n${late}`.trim() : out.stderr,
  };
  if (result.code !== 0 && !opts.allowFailure) throw new ExecError(name, result);
  return result;
}

async function collect(stream: ReadableStream<Uint8Array>, onText: (text: string) => void, onLine?: (line: string) => void): Promise<void> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of stream) {
    const text = decoder.decode(chunk, { stream: true });
    onText(text);
    if (!onLine) continue;
    const lines = (rest + text).split(/\r?\n/);
    rest = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onLine(line);
  }
  if (onLine && rest.trim()) onLine(rest);
}
