/** What the server has in demo mode where it usually has the controller: the state, changes to it, and terminals. */

import type { Announcement } from "../core/controller.ts";
import type { TerminalClient } from "../core/link.ts";
import type { Backend } from "../server/server.ts";
import type { AppState, Workspace } from "../shared/types.ts";
import { sessionFor } from "./terminals.ts";

const encoder = new TextEncoder();

export class DemoBackend implements Backend {
  private readonly listeners = new Set<() => void>();
  private readonly timers = new Map<TerminalClient, ReturnType<typeof setTimeout>[]>();

  constructor(private current: AppState) {}

  state(): AppState {
    return this.current;
  }

  /** Make a change in place, and tell the windows. */
  change<T>(change: (s: AppState) => T): T {
    const result = change(this.current);
    for (const listener of this.listeners) listener();
    return result;
  }

  workspace(id: string): Workspace {
    const found = this.current.workspaces.find((w) => w.id === id);
    if (!found) throw new Error("there is no such workspace");
    return found;
  }

  on(event: "state", listener: () => void): () => void;
  on(event: "announce", listener: (a: Announcement) => void): () => void;
  on(event: string, listener: (a: Announcement) => void): () => void {
    // The demo announces nothing: there is nobody working who could finish.
    if (event !== "state") return () => {};
    const fn = listener as () => void;
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  link(id: string) {
    const w = this.workspace(id);
    const clients = new Set<TerminalClient>();
    return {
      call: async () => undefined as never,
      input: (terminal: string, data: Uint8Array) => {
        const found = w.terminals.find((t) => t.id === terminal);
        if (found?.kind !== "shell") return;
        const typed = new TextDecoder().decode(data);
        for (const client of this.timers.keys()) client.data(encoder.encode(typed === "\r" ? "\r\nNothing runs in the demo.\r\n$ " : typed));
      },
      attach: async (terminal: string, client: TerminalClient) => {
        const found = w.terminals.find((t) => t.id === terminal);
        if (!found) return client.closed("there is no such terminal");
        clients.add(client);
        const { screen, tail } = sessionFor(w, found);
        client.reset(screen, found.cols, found.rows);
        this.timers.set(client, tail.map((line, i) => setTimeout(() => client.data(encoder.encode(`${line}\r\n`)), (i + 1) * 600)));
      },
      detach: (_terminal: string, client: TerminalClient) => this.drop(client),
    };
  }

  private drop(client: TerminalClient): void {
    for (const timer of this.timers.get(client) ?? []) clearTimeout(timer);
    this.timers.delete(client);
  }

  start(): void {}

  stop(): void {
    for (const client of [...this.timers.keys()]) this.drop(client);
    this.listeners.clear();
  }
}
