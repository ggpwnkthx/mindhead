/** How much of each plan or key is used up: in the sidebar's foot, and on the logins page. */

import { useState } from "react";
import type { AppState, ProviderUsage, UsageWindow } from "../shared/types.ts";
import { byNeed, fullest, inWords, isLimited, levelOf, limitedSays, NEAR, share, SOURCE, windowText } from "../shared/usage.ts";
import { usageLook } from "./status.ts";
import { ago, attempt, go, rpc, useApp, useClock } from "./store.ts";
import { Act, Button, Dialog, StatusBadge, StatusSign } from "./ui.tsx";
import "./usage.css";

const nameOf = (app: AppState, id: string) => app.logins.find((l) => l.id === id)?.name ?? id;
const width = (used: number) => `${Math.min(100, Math.max(0, used))}%`;

/** When a window starts over, in words. */
function resets(at: number): string {
  const left = at - Date.now();
  // Under half a minute there is no time to speak of, and inWords would say "now".
  return left <= 0 ? "starting over" : left > 30_000 ? `starts over in ${inWords(left)}` : "starts over in a moment";
}

/** When it was last known, in words. */
const lastKnown = (u: ProviderUsage) => (u.at ? (ago(u.at) === "now" ? "just now" : `${ago(u.at)} ago`) : "");

/** What a limited service says, with the time on the clock when it is today, and in words when it is further off. */
function limitedLine(u: ProviderUsage): string {
  const left = u.limitedUntil ? u.limitedUntil - Date.now() : 0;
  const until = !u.limitedUntil ? "" : left < 86_400_000 ? ` until ${new Date(u.limitedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ` for ${inWords(left)}`;
  return `Turning requests away${until}, ${u.limitedBy === "seen" ? `as Mindhead saw on an agent's screen${u.why ? `: “${u.why}”` : ""}` : limitedSays(u)}`;
}

const Limited = ({ u }: { u: ProviderUsage }) => <small className="limited"><StatusBadge look={usageLook(u)} />{limitedLine(u)}</small>;

function Bar({ w, limited }: { w?: UsageWindow; limited?: boolean }) {
  const used = w ? share(w) : undefined;
  // Red is for a service that turns requests away; a window that is merely full is still amber.
  const tone = used === undefined || used < NEAR ? undefined : used >= 100 && limited ? "failed" : "needs";
  return <span className="meter-bar" data-tone={tone} role={w ? "meter" : undefined} aria-label={w ? `${w.label}: ${windowText(w)}` : undefined} aria-valuenow={used === undefined ? undefined : Math.round(used)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: width(used ?? 0) }} /></span>;
}

function Meter({ w, limited }: { w: UsageWindow; limited?: boolean }) {
  return (
    <div className="meter">
      <span className="meter-name">{w.label}</span>
      <Bar w={w} limited={limited} />
      <span className="meter-value">{windowText(w)}</span>
      <span className="meter-resets">{w.resetsAt ? resets(w.resetsAt) : ""}</span>
    </div>
  );
}

/** The fullest window of every service in use, always in view. */
export function UsageFoot() {
  const app = useApp();
  useClock();
  const [open, setOpen] = useState(false);
  const list = app.usage.filter((u) => u.inUse && (u.windows.length > 0 || isLimited(u))).sort(byNeed);
  if (!list.length) return null;
  return (
    <>
      <div className="use-list">
        {list.slice(0, 4).map((u) => {
          const level = levelOf(u);
          const full = fullest(u);
          const used = full ? share(full) : undefined;
          const what = level === "limited" ? "limited" : used !== undefined ? `${Math.round(used)}%` : full ? windowText(full) : "";
          // Kept short: a tooltip is placed over the middle of what it is about.
          const tip = [
            nameOf(app, u.provider),
            ...u.windows.map((w) => `${w.label} ${windowText(w)}${w.resetsAt && w.resetsAt > Date.now() ? ` · ${inWords(w.resetsAt - Date.now())}` : ""}`),
            ...(isLimited(u) ? [`Turning requests away${u.limitedUntil ? ` for ${inWords(u.limitedUntil - Date.now())}` : ""}`] : []),
            ...(u.source === "unknown" ? [] : [`${SOURCE[u.source]}, ${lastKnown(u)}`]),
          ].join("\n");
          return (
            <button key={u.provider} type="button" className={`use ${used === undefined ? "plain" : ""}`} data-tone={level === "near" || level === "limited" ? usageLook(u).tone : undefined} data-tip={tip} aria-label={`${nameOf(app, u.provider)}: ${level === "limited" ? "turning requests away" : full ? `${full.label}, ${windowText(full)}` : "nothing known"}`} onClick={() => setOpen(true)}>
              <span className="use-name">{(level === "near" || level === "limited") && <StatusSign tone={usageLook(u).tone} size={11} />}{nameOf(app, u.provider)}</span>
              {used !== undefined && <Bar w={full} limited={level === "limited"} />}
              <span className="use-value">{what}</span>
            </button>
          );
        })}
        {list.length > 4 && <button type="button" className="use plain" onClick={() => setOpen(true)}><span className="use-name">{list.length - 4} more</span></button>}
      </div>
      {open && <UsageDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Everything that is known, with a way to ask again. */
export function UsageDialog({ onClose }: { onClose(): void }) {
  const app = useApp();
  useClock();
  const list = [...app.usage].sort(byNeed);
  return (
    <Dialog size="wide" title="Usage" onClose={onClose} footer={<><Button kind="ghost" onClick={() => { onClose(); go("/settings/logins"); }}>Logins</Button><Act kind="primary" run={() => attempt(() => rpc("usage.refresh"), "Asked every service that can tell")}>Look now</Act></>}>
      <p>How much of each plan or key is used up. Mindhead asks a service every few minutes while something runs on it. What Claude's plan has used, Claude Code tells with its answers. Where a service tells nothing, Mindhead goes by what agents run into.</p>
      {!list.length && <p className="muted">Nothing is known yet.</p>}
      {list.map((u) => (
        <section key={u.provider} className="usage">
          <b>{nameOf(app, u.provider)}</b>
          {isLimited(u) && <Limited u={u} />}
          {u.windows.map((w) => <Meter key={w.label} w={w} limited={isLimited(u)} />)}
          {u.source !== "unknown" && <small>{SOURCE[u.source]}{lastKnown(u) && `, ${lastKnown(u)}`}</small>}
          {u.problem && <small>{u.problem}.</small>}
          {u.source === "unknown" && !u.problem && <small>Nothing known.</small>}
          {!u.inUse && <small>Nothing runs on it now.</small>}
        </section>
      ))}
    </Dialog>
  );
}

/** What is known about one provider, for its card on the logins page. Nothing when there is nothing to say. */
export function UsageMeters({ id }: { id: string }) {
  const app = useApp();
  useClock();
  const u = app.usage.find((x) => x.provider === id);
  if (!u || (!u.windows.length && !isLimited(u) && !u.problem)) return null;
  return (
    <div className="usage">
      {isLimited(u) && <Limited u={u} />}
      {u.windows.map((w) => <Meter key={w.label} w={w} limited={isLimited(u)} />)}
      {u.problem && <small>{u.problem}.</small>}
      {u.source !== "unknown" && <small>{SOURCE[u.source]}{lastKnown(u) && `, ${lastKnown(u)}`}</small>}
    </div>
  );
}
