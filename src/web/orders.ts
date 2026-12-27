/**
 * What the search and the menus ask of an agent's page, which has the dialogs
 * and the boxes for it. The page may not be open yet, so an order is kept until
 * a part of the page takes it.
 */

import { useEffect, useRef } from "react";
import type { PromptTemplate, SearchHit } from "../shared/types.ts";
import { parseRoute, workspacePath } from "./route.ts";
import { go, replace } from "./store.ts";

export type Order =
  | { do: "publish" | "rename" | "update" | "stop" | "remove" | "find" | "answer" }
  | { do: "template"; template: PromptTemplate["id"] }
  /** A saved command, in a shell of its own or typed into the one that is given. */
  | { do: "command"; command: string; terminal?: string }
  /** A hit of the conversation search, and the words it was found by. */
  | { do: "show"; hit: SearchHit; words: string }
  /** From the chat: what was said at that time isn't in it. */
  | { do: "unshown"; at: number; why: string };

type Act = (what: Order) => boolean;

/** Forgotten after that, rather than done much later when nobody expects it any more. */
const PATIENCE = 10_000;
let pending: { id: string; what: Order; at: number } | undefined;
const there = new Map<string, Set<Act>>();

/** Gives the order that waits, if one does, to whoever takes it first. */
function deliver(id: string): void {
  const order = pending;
  if (order?.id !== id) return;
  if (Date.now() - order.at > PATIENCE) return void (pending = undefined);
  for (const act of there.get(id) ?? []) {
    if (!act(order.what)) continue;
    // Taking it may have led to another one.
    if (pending === order) pending = undefined;
    return;
  }
}

/** Ask this of an agent. Its page opens if it isn't. On the page, the tab only changes for a command, which goes to the shells, and to publish, which is in Changes. `to` is another place on it to do it at, which `replaces` the address that is there if it says so. */
export function order(workspaceId: string, what: Order, to?: { path: string; replaces?: boolean }): void {
  pending = { id: workspaceId, what, at: Date.now() };
  const at = parseRoute(location.hash);
  const here = at.page === "workspace" && at.id === workspaceId;
  if (to) (to.replaces ? replace : go)(to.path);
  else if (what.do === "command" && !(here && at.tab === "shell")) go(workspacePath(workspaceId, "shell", ...(what.terminal ? [what.terminal] : [])));
  else if (what.do === "publish" && !(here && at.tab === "changes")) go(workspacePath(workspaceId, "changes"));
  else if (!here) go(workspacePath(workspaceId));
  deliver(workspaceId);
}

/**
 * For a part of an agent's page: does what is asked, now or once it is ready
 * for it. `act` says false to what isn't its own, or can't be done yet; it is
 * asked again whenever the part is drawn anew.
 */
export function useOrders(workspaceId: string, act: (what: Order) => boolean): void {
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    const mine: Act = (what) => latest.current(what);
    const all = there.get(workspaceId) ?? new Set();
    there.set(workspaceId, all.add(mine));
    return () => { all.delete(mine); if (!all.size && there.get(workspaceId) === all) there.delete(workspaceId); };
  }, [workspaceId]);
  useEffect(() => deliver(workspaceId));
}
