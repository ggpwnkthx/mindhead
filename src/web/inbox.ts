/**
 * Everything that waits for a person, in one list, and what has finished in
 * another. The count in the navigation, on Overview and in the window's title is
 * the length of the first, so they can't disagree. Plain data, no React.
 */

import { waitingFor } from "../shared/skills.ts";
import type { AppState, Host, InboxItem, LoginInfo, Task, Workspace } from "../shared/types.ts";
import { type Need, needsOf, openItems, statusIn } from "./attention.ts";
import type { AgentFilter } from "./route.ts";
import { loginTrouble, type Status } from "./status.ts";

/** `key` stays the same for as long as the thing does; it is in the entry's address. */
export type Entry =
  | { key: string; kind: "need"; w: Workspace; need: Need; at: number }
  | { key: string; kind: "login"; login: LoginInfo; trouble: string }
  | { key: string; kind: "host"; host: Host; agents: number }
  | { key: string; kind: "report"; w: Workspace; item: InboxItem; at: number }
  | { key: string; kind: "done"; w: Workspace; at: number };

export interface Inbox { needs: Entry[]; finished: Entry[] }

const wentWrong = (need: Need) => need.kind === "failed" || need.kind === "setup";

/** `seen` is when this browser last looked at each agent. */
export function inboxOf(app: AppState, seen: Record<string, number>): Inbox {
  // One that is put away is out of all of this, its open questions included.
  const agents = app.workspaces.filter((w) => !w.archivedAt);
  const needs = agents.flatMap((w) => needsOf(app, w).map((need) => ({ w, need })));
  // Questions and the like before what went wrong: an answer is quick, and somebody goes on at once.
  const sorted = [...needs.filter((n) => !wentWrong(n.need)), ...needs.filter((n) => wentWrong(n.need))];
  const reports = agents.flatMap((w) => openItems(app, w).filter((i) => i.kind === "report").map((item) => ({ w, item })));
  const done = agents.filter((w) => statusIn(app, w, seen[w.id]) === "done" && !reports.some((r) => r.w === w));
  return {
    needs: [
      ...sorted.map(({ w, need }): Entry => "item" in need ? { key: need.item.id, kind: "need", w, need, at: need.item.at } : { key: `${w.id}:${need.kind}`, kind: "need", w, need, at: w.agent.since }),
      ...app.logins.flatMap((login): Entry[] => { const trouble = loginTrouble(login); return trouble ? [{ key: `login:${login.id}`, kind: "login", login, trouble }] : []; }),
      ...app.hosts.flatMap((host): Entry[] => {
        const count = host.state === "offline" ? agents.filter((w) => w.hostId === host.id).length : 0;
        return count ? [{ key: `host:${host.id}`, kind: "host", host, agents: count }] : [];
      }),
    ],
    finished: [
      ...reports.map(({ w, item }) => ({ key: item.id, kind: "report" as const, w, item, at: item.at })),
      ...done.map((w) => ({ key: `done:${w.id}`, kind: "done" as const, w, at: w.agent.since })),
    ].sort((a, b) => b.at - a.at),
  };
}

export type NeedEntry = Entry & { kind: "need" };

/** Where somebody settles what an agent waits for, or a planned task. That one has no agent yet: the request is its orchestrator's. */
export const entryOf = (needs: readonly Entry[], { w, task }: { w?: Workspace; task?: Task }): NeedEntry | undefined =>
  needs.find((e): e is NeedEntry => e.kind === "need" && e.w.id === w?.id)
  ?? needs.find((e): e is NeedEntry => e.kind === "need" && e.need.kind === "skill" && !!task && waitingFor(e.need.item, [task]).length > 0);

/** What the link there says. It only leads there: nothing is answered outside of the entry. */
export const entryLabel = ({ need }: NeedEntry): string => (need.kind === "question" ? "Answer" : need.kind === "skill" ? "Approve …" : "Inbox");

/** The one after this one, and after the last the first again. The first if this one is gone, and nothing only when there are none. */
export function after(entries: readonly Entry[], key: string | undefined): Entry | undefined {
  return entries[(entries.findIndex((e) => e.key === key) + 1) % entries.length];
}

const GROUP: Record<Status, Exclude<AgentFilter, "all" | "pinned" | "archived">> = {
  waiting: "needs", failed: "needs", working: "working", building: "working", held: "working", lost: "working", done: "finished", ready: "idle", stopped: "idle",
};
/** Which filter of the agents' table one is under. */
export const filterOf = (w: Workspace, status: Status): Exclude<AgentFilter, "all" | "pinned"> => (w.archivedAt ? "archived" : GROUP[status]);
