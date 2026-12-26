/** How much of each plan or key is used up: on a page of its own, on Overview once there is something to watch, and on the logins page. */

import type { AppState, ProviderUsage, UsageWindow } from "../shared/types.ts";
import { byNeed, fullest, inWords, isLimited, levelOf, limitedSays, NEAR, share, SOURCE, windowText } from "../shared/usage.ts";
import { usageLook } from "./status.ts";
import { ago, attempt, rpc, useApp, useClock } from "./store.ts";
import { Act, ListRow, PageHead, StatusBadge } from "./ui.tsx";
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

/** Everything that is known, with a way to ask again. */
export function Usage() {
  const app = useApp();
  useClock();
  const list = [...app.usage].sort(byNeed);
  return (
    <>
      <PageHead title="Usage" actions={<div className="row"><a className="btn ghost" href="#/settings/logins">Logins</a><Act run={() => attempt(() => rpc("usage.refresh"), "Asked every service that can tell")}>Look now</Act></div>}>How much of each plan or key is used up. Mindhead asks a service every few minutes while something runs on it. What Claude's plan has used, Claude Code tells with its answers. Where a service tells nothing, Mindhead goes by what agents run into.</PageHead>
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
    </>
  );
}

/** Only the plans to keep an eye on: nearly used up, or turning requests away. */
export function UsageWatch() {
  const app = useApp();
  useClock();
  return app.usage.filter((u) => u.inUse && ["near", "limited"].includes(levelOf(u))).sort(byNeed).map((u) => {
    const full = fullest(u);
    return <ListRow key={u.provider} href="#/usage" look={usageLook(u)} title={nameOf(app, u.provider)} note={isLimited(u) ? limitedLine(u) : full && `${full.label}: ${windowText(full)}`} />;
  });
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
