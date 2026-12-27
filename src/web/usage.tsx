/** How much of each plan or key is used up: on a page of its own, the plans in use on Overview, and on the logins page. */

import { plain } from "../core/untrusted.ts";
import type { AppState, ProviderUsage, UsageBias, UsageWindow } from "../shared/types.ts";
import { byNeed, clockAt, fullest, inWords, isLimited, limitedSays, levelOf, NEAR, share, SOURCE, usageRefreshText, usageWaitText, windowText } from "../shared/usage.ts";
import { usageLook } from "./status.ts";
import { ago, attempt, rpc, useApp, useClock } from "./store.ts";
import { Button, Hint, Segmented, StatusBadge, StatusDot } from "./ui.tsx";
import "./usage.css";

const nameOf = (app: AppState, id: string) => plain(app.logins.find((l) => l.id === id)?.name ?? id, 120);

export const askUsage = (provider?: string) => attempt(() => rpc("usage.refresh", { provider }), usageRefreshText);

export function useUsageWait(provider?: string): string | undefined {
  const { usageChecks } = useApp();
  useClock(1000);
  if (!usageChecks) return;
  const times = Object.entries(usageChecks).flatMap(([id, at]) => !provider || id === provider ? [at] : []);
  if (!times.length) return provider ? "This service can't be asked" : "No service can be asked";
  const now = Date.now();
  const until = Math.min(...times);
  if (until > now) return usageWaitText(until, now);
}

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

type Preference = UsageBias | "none";
const PREFERENCES: { value: Preference; label: string }[] = [{ value: "less", label: "Use less" }, { value: "none", label: "No preference" }, { value: "more", label: "Use more" }];

/** Whether orchestrators should prefer or spare a service. Saved at once. */
function Bias({ u, name }: { u: ProviderUsage; name: string }) {
  const set = (bias: Preference) => void attempt(() => rpc("usage.bias", { provider: u.provider, bias }), bias === "more" ? `Orchestrators prefer ${name} now` : bias === "less" ? `Orchestrators spare ${name} now` : `No preference for ${name}`);
  return <div className="usage-bias" data-bias={u.bias}><Segmented follow label={`Preference for ${name}`} value={u.bias ?? "none"} options={PREFERENCES} onChange={set} /></div>;
}

/** What the preferences do, and the way back to none. */
function AboutBias() {
  const some = useApp().usage.some((u) => u.bias);
  // It isn't `disabled` when there is nothing to reset: pressing it would take the keyboard away from it.
  const reset = () => { if (some) void attempt(() => rpc("usage.resetBias"), "No preference for any service"); };
  return <div className="usage-prefer">
    <p>Orchestrators prefer or spare these services when they choose a harness and model, among what a project allows. This doesn’t change what you pick by hand, and never switches a model by itself.</p>
    <Button {...(some ? {} : { "aria-disabled": true })} onClick={reset}>Reset preferences</Button>
  </div>;
}

/** Agents can run on it: there is a login that isn't for git alone, or a key. */
const signedIn = (app: AppState, id: string) => app.logins.some((l) => l.id === id && (l.key || (l.signedIn && !l.gitOnly)));

/** What is known about each service, and those that some harness gets a login or a key for but nothing has run on yet. */
function servicesOf(app: AppState): ProviderUsage[] {
  const known = new Set(app.usage.map((u) => u.provider));
  const unused = app.logins.filter((l) => !known.has(l.id) && !l.harnessOnly && signedIn(app, l.id) && l.harnesses.some((h) => h.gets));
  // By name where the need is the same, so that a row stays where it is, with the keyboard in it, once it has a preference.
  return [...app.usage, ...unused.map((l): ProviderUsage => ({ provider: l.id, windows: [], source: "unknown", at: 0 }))]
    .sort((a, b) => byNeed(a, b) || nameOf(app, a.provider).localeCompare(nameOf(app, b.provider)));
}

/** Everything that is known about each provider, and whether orchestrators should prefer or spare it. */
export function Usage() {
  const app = useApp();
  useClock();
  const list = servicesOf(app);
  return (
    <>
      {list.length > 0 && <AboutBias />}
      {list.length ? <div className="usage-list">
        {list.map((u) => {
          const name = nameOf(app, u.provider);
          const look = usageLook(u);
          const limited = isLimited(u);
          const balance = levelOf(u) === "balance";
          return <section key={u.provider} className="usage">
            <header className="usage-heading">
              <h2>{name}</h2>
              {balance ? <small>{look.label}</small> : look.tone === "ready" || look.tone === "unknown" ? <StatusDot look={look} /> : <StatusBadge look={look} />}
              {(u.bias || u.inUse || signedIn(app, u.provider)) && <Bias u={u} name={name} />}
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

/** One plan in a small space: its fullest window. A quiet one has no sign to look at; one that runs short has it, and says so. */
export function PlanRoom({ u }: { u: ProviderUsage }) {
  const app = useApp();
  const full = fullest(u) ?? u.windows.find((w) => w.left !== undefined) ?? u.windows[0];
  const balance = levelOf(u) === "balance";
  const limited = isLimited(u);
  const look = usageLook(u);
  const short = limited || look.tone === "needs";
  return <a className="room-cell" href="#/usage" data-tone={short ? look.tone : undefined}>
    <span className="room-name">{short && <StatusDot look={look} quiet />}<b title={nameOf(app, u.provider)}>{nameOf(app, u.provider)}</b><span className="room-value">{limited ? u.limitedUntil ? `Limited until ${clockAt(u.limitedUntil)}` : "Limited" : full ? plain(windowText(full), 120) : look.label}</span></span>
    {full && <Bar w={full} limited={limited} />}
    {full && <small>{balance ? look.label : plain(full.label, 120)}{short && !limited ? `, ${look.label.toLowerCase()}` : ""}{full.resetsAt ? `, ${resets(full.resetsAt)}` : ""}</small>}
  </a>;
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
