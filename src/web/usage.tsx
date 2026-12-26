/** How much of each plan or key is used up: on a page of its own, on Overview once there is something to watch, and on the logins page. */

import { plain } from "../core/untrusted.ts";
import type { AppState, ProviderUsage, UsageWindow } from "../shared/types.ts";
import { byNeed, fullest, inWords, isLimited, levelOf, limitedSays, NEAR, share, SOURCE, windowText } from "../shared/usage.ts";
import { usageLook } from "./status.ts";
import { ago, useApp, useClock } from "./store.ts";
import { Hint, ListRow, StatusBadge, StatusDot } from "./ui.tsx";
import "./usage.css";

const nameOf = (app: AppState, id: string) => plain(app.logins.find((l) => l.id === id)?.name ?? id, 120);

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
  return `Turning requests away${until}, ${u.limitedBy === "seen" ? `as Mindhead saw on an agent's screen${u.why ? `: “${plain(u.why, 500)}”` : ""}` : limitedSays(u)}`;
}

const Limited = ({ u }: { u: ProviderUsage }) => <small className="limited"><StatusBadge look={usageLook(u)} />{limitedLine(u)}</small>;

function Bar({ w, limited }: { w: UsageWindow; limited?: boolean }) {
  const used = share(w);
  if (used === undefined || !Number.isFinite(used)) return null;
  const value = Math.min(100, Math.max(0, used));
  // Red is for a service that turns requests away; a window that is merely full is still amber.
  const tone = used < NEAR ? undefined : used >= 100 && limited ? "failed" : "needs";
  return <span className="meter-bar" data-tone={tone} role="meter" aria-label={plain(w.label, 120)} aria-valuetext={plain(windowText(w), 120)} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${value}%` }} /></span>;
}

function Meter({ w, limited }: { w: UsageWindow; limited?: boolean }) {
  return (
    <div className="meter">
      <span className="meter-name">{plain(w.label, 120)}</span>
      <Bar w={w} limited={limited} />
      <span className="meter-value">{plain(windowText(w), 120)}</span>
      <span className="meter-resets">{w.resetsAt ? resets(w.resetsAt) : ""}</span>
    </div>
  );
}

/** Everything that is known about each provider. */
export function Usage() {
  const app = useApp();
  useClock();
  const list = [...app.usage].sort(byNeed);
  return (
    <>
      {list.length ? <div className="usage-list">
        {list.map((u) => {
          const look = usageLook(u);
          const limited = isLimited(u);
          return <section key={u.provider} className="usage">
            <header className="usage-heading">
              <h2>{nameOf(app, u.provider)}</h2>
              {look.tone === "ready" || look.tone === "unknown" ? <StatusDot look={look} /> : <StatusBadge look={look} />}
            </header>
            {u.windows.map((w) => <Meter key={w.label} w={w} limited={limited} />)}
            {limited && <small>{limitedLine(u)}</small>}
            {u.source !== "unknown" && <small>{SOURCE[u.source]}{lastKnown(u) && `, ${lastKnown(u)}`}</small>}
            {u.problem && <small>{plain(u.problem, 500)}</small>}
            {u.source === "unknown" && !u.problem && <small>Nothing known.</small>}
            {!u.inUse && <small>Nothing runs on it now.</small>}
          </section>;
        })}
      </div> : <Hint>Usage appears here when a service reports it or an agent reaches a limit.</Hint>}
      <footer className="usage-about">
        <p>Mindhead asks each service every few minutes while an agent uses it. Claude Code reports its plan usage with its answers. For services that don’t report usage, Mindhead shows limits agents run into.</p>
        <a href="#/settings/logins">Logins and keys</a>
      </footer>
    </>
  );
}

/** Only the plans to keep an eye on: nearly used up, or turning requests away. */
export function UsageWatch() {
  const app = useApp();
  useClock();
  return app.usage.filter((u) => u.inUse && ["near", "limited"].includes(levelOf(u))).sort(byNeed).map((u) => {
    const full = fullest(u);
    return <ListRow key={u.provider} href="#/usage" look={usageLook(u)} title={nameOf(app, u.provider)} note={isLimited(u) ? limitedLine(u) : full && plain(`${full.label}: ${windowText(full)}`, 200)} />;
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
      {u.problem && <small>{plain(u.problem, 500)}</small>}
      {u.source !== "unknown" && <small>{SOURCE[u.source]}{lastKnown(u) && `, ${lastKnown(u)}`}</small>}
    </div>
  );
}
