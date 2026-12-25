/** Prompt templates and saved commands: what a person keeps to use again, by project. */

import { appliesTo, checkBody, checkCommand, checkName, checkScope, EXAMPLE_COMMANDS, EXAMPLE_TEMPLATES, forProject, type Scope } from "../shared/snippets.ts";
import type { PromptTemplate, SavedCommand, TerminalInfo } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { newId } from "./names.ts";
import { plain } from "./untrusted.ts";

export interface TemplateInput { id?: string; name: string; body: string; projects?: Scope }
export interface CommandInput { id?: string; name: string; command: string; projects?: Scope; onStart?: boolean }

export class Snippets {
  constructor(private readonly app: Controller) {}

  /** The examples come once, so that deleting them keeps them deleted. A name that is taken is left alone. */
  start(): void {
    const { store } = this.app;
    if (store.settings.get("snippets.examples")) return;
    store.settings.put({ id: "snippets.examples", value: "1" });
    const has = (list: { name: string }[], name: string) => list.some((x) => x.name.toLowerCase() === name.toLowerCase());
    for (const t of EXAMPLE_TEMPLATES) if (!has(this.templates(), t.name)) this.putTemplate(t);
    for (const c of EXAMPLE_COMMANDS) if (!has(this.commands(), c.name)) this.putCommand(c);
  }

  templates(): PromptTemplate[] {
    return this.app.store.templates.all().sort((a, b) => a.name.localeCompare(b.name));
  }

  commands(): SavedCommand[] {
    return this.app.store.commands.all().sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Project ids as they are, if every one of them is a project there is. */
  private projects(projects: Scope): Scope {
    if (projects === "all") return projects;
    return projects.map((id) => this.app.project(id).id);
  }

  /** A name that nothing else has. With an id, the one that has it must still be there. */
  private unique<T extends { id: string; name: string }>(list: T[], id: string | undefined, name: string, what: string): string {
    if (id && !list.some((x) => x.id === id)) throw new Error(`that ${what} doesn't exist (any more)`);
    if (list.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) throw new Error(`there is a ${what} called ${name} already`);
    return name;
  }

  putTemplate(p: TemplateInput): PromptTemplate {
    const name = this.unique(this.templates(), p.id, checkName(p.name), "template");
    const before = p.id ? this.app.store.templates.get(p.id) : undefined;
    const stored = this.app.store.templates.put({ id: before?.id ?? newId(), name, body: checkBody(p.body), projects: this.projects(p.projects ?? before?.projects ?? "all"), at: Date.now() });
    this.app.changed();
    return stored;
  }

  deleteTemplate(id: string): void {
    this.app.store.templates.delete(id);
    this.app.changed();
  }

  putCommand(p: CommandInput): SavedCommand {
    const name = this.unique(this.commands(), p.id, checkName(p.name), "command");
    const before = p.id ? this.app.store.commands.get(p.id) : undefined;
    const stored = this.app.store.commands.put({ id: before?.id ?? newId(), name, command: checkCommand(p.command), projects: this.projects(p.projects ?? before?.projects ?? "all"), onStart: (p.onStart ?? before?.onStart) || undefined, at: Date.now() });
    this.app.changed();
    return stored;
  }

  deleteCommand(id: string): void {
    this.app.store.commands.delete(id);
    this.app.changed();
  }

  /**
   * A saved command in a workspace: typed into the shell named, or into a new
   * shell of its own, which is named after the command. With `wait` it runs
   * to its end instead and gives back what it printed.
   */
  async run(p: { id: string; workspaceId: string; terminal?: string; wait?: boolean }): Promise<{ terminal?: TerminalInfo; output?: string; exitCode?: number }> {
    const c = this.app.store.commands.get(p.id);
    if (!c) throw new Error("that command doesn't exist (any more)");
    const ws = this.app.workspaces;
    const w = ws.config(p.workspaceId);
    if (!appliesTo(c.projects, w.projectId)) throw new Error(`${c.name} isn't for ${this.app.project(w.projectId).name}`);
    if (p.terminal) {
      const shell = ws.get(p.workspaceId).terminals.find((t) => t.id === p.terminal && t.kind === "shell" && t.running);
      if (!shell) throw new Error("that shell isn't there any more");
      // Without Enter: there may be something half typed there already.
      await ws.link(p.workspaceId).call("term.type", { id: shell.id, text: c.command, submit: false }, 60_000);
      return { terminal: shell };
    }
    if (!p.wait) return { terminal: await ws.openShell(p.workspaceId, { title: c.name, command: c.command }) };
    const link = ws.link(p.workspaceId);
    const terminal = await link.call<TerminalInfo>("term.open", { id: `run-${newId()}`, kind: "shell", title: c.name, argv: ["bash", "-lc", c.command] });
    try {
      for (;;) {
        const { running, exitCode } = await link.call<{ running: boolean; exitCode?: number }>("term.state", { id: terminal.id });
        // It is printed by the command line, and a workspace can put anything on a screen.
        if (!running) return { output: plain(await link.call<string>("term.read", { id: terminal.id, lines: 2000 }), 1_000_000), exitCode };
        await Bun.sleep(300);
      }
    } finally {
      await link.call("term.close", { id: terminal.id }).catch(() => {});
    }
  }

  /** The commands that run by themselves whenever a workspace starts, each in a shell of its own. */
  async onStart(workspaceId: string): Promise<void> {
    const ws = this.app.workspaces;
    const w = ws.config(workspaceId);
    for (const c of forProject(this.commands(), w.projectId)) {
      if (!c.onStart) continue;
      try { await ws.openShell(workspaceId, { title: c.name, command: c.command }); }
      catch (err) {
        // A workspace that is being torn down again doesn't need to hear about it.
        if (ws.get(workspaceId).state !== "running") return;
        console.error(`${c.name} in ${w.name}: ${err instanceof Error ? err.message : err}`);
      }
    }
  }

  /** A project is gone: nothing is kept for it any more. */
  forgetProject(id: string): void {
    const forget = <T extends { projects: Scope }>(list: T[], put: (item: T) => void) => {
      for (const item of list) if (item.projects !== "all" && item.projects.includes(id)) put({ ...item, projects: item.projects.filter((p) => p !== id) });
    };
    forget(this.templates(), (t) => this.app.store.templates.put(t));
    forget(this.commands(), (c) => this.app.store.commands.put(c));
  }
}
