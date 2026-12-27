/** The way around: the six sections on every page, and the agents at hand. In a narrower window it is a rail of icons, and on a phone a bar at the bottom. */

import { Bot, ChartColumn, Ellipsis, FolderGit2, Inbox, LayoutDashboard, Plus, Search, Settings, type LucideIcon } from "lucide-react";
import { createContext, use } from "react";
import { inboxOf } from "../inbox.ts";
import { newAgent } from "../nav.ts";
import { atHand, morePinned } from "../organize.ts";
import { pathOf, type Route, workspacePath } from "../route.ts";
import { workspaceLook } from "../status.ts";
import { go, plural, statusOf, summary, titleOf, useApp, useNarrow, useRoute, useSeen } from "../store.ts";
import { type Item, keyName, Menu, PinMark, StatusDot, type TabItem } from "../ui.tsx";
import "./nav.css";

type Section = "overview" | "inbox" | "agents" | "projects" | "hosts" | "settings";
/** `short` is for the bar on a phone, where the whole name would be cut off. */
const SECTIONS: Record<Section, { label: string; short?: string; icon: LucideIcon; href: string }> = {
  overview: { label: "Overview", icon: LayoutDashboard, href: "#/" },
  inbox: { label: "Inbox", icon: Inbox, href: "#/inbox" },
  agents: { label: "Agents", icon: Bot, href: "#/agents" },
  projects: { label: "Projects", icon: FolderGit2, href: "#/projects" },
  hosts: { label: "Hosts and usage", short: "Hosts", icon: ChartColumn, href: "#/hosts" },
  settings: { label: "Settings", icon: Settings, href: "#/settings/general" },
};
/** Which section a page is inside of. */
const OF: Record<Route["page"], Section> = { overview: "overview", inbox: "inbox", agents: "agents", workspace: "agents", projects: "projects", project: "projects", hosts: "hosts", usage: "hosts", settings: "settings" };

/** What opens the search. The window itself has it, and every bar on a phone leads to it. */
export const FindContext = createContext<() => void>(() => {});

export function Nav() {
  const onFind = use(FindContext);
  const app = useApp();
  const seen = useSeen();
  const route = useRoute();
  const narrow = useNarrow();
  const here = OF[route.page];
  const waiting = inboxOf(app, seen).needs.length;
  if (narrow) {
    // Those two have their own tabs there.
    if (route.page === "workspace" || route.page === "project") return null;
    return <PhoneBar label="Sections" here={here} items={(Object.keys(SECTIONS) as Section[]).map((value) => ({ ...SECTIONS[value], value, count: value === "inbox" ? waiting : undefined, tone: "needs" }))} />;
  }
  const open = route.page === "workspace" ? route.id : undefined;
  const agents = app.workspaces.filter((w) => !w.archivedAt).length;
  const near = atHand(app, seen, open);
  const more = morePinned(app, near);
  return (
    <nav className="nav" aria-label="Mindhead" data-part="nav">
      <div className="nav-top">
        <button type="button" className="nav-row nav-find" onClick={onFind} aria-label="Search or run a command" data-tip={`Search or run a command  ${keyName("K")}`}><Search /><span>Search</span><kbd>{keyName("K")}</kbd></button>
        <button type="button" className="nav-row nav-new" onClick={() => newAgent()} aria-label="New agent" data-tip={`New agent  ${keyName("J")}`}><Plus /><span>New agent</span><kbd>{keyName("J")}</kbd></button>
      </div>
      <ul>
        {(Object.keys(SECTIONS) as Section[]).map((s) => {
          const { label, icon: Icon, href } = SECTIONS[s];
          return <li key={s}><a className="nav-row" href={href} aria-label={s === "inbox" && waiting ? `${label}, ${waiting} for you` : label} title={label} aria-current={here === s ? (route.page === s ? "page" : "true") : undefined}><Icon /><span>{label}</span>{s === "inbox" && waiting > 0 && <b className="nav-count">{waiting}</b>}</a></li>;
        })}
      </ul>
      {agents > 0 && (
        <section className="at-hand" aria-label="At hand">
          <h2>At hand</h2>
          <ul>{near.map((w) => {
            const status = statusOf(w, seen[w.id]);
            const look = w.archivedAt ? { tone: "stopped" as const, label: "Archived" } : workspaceLook(status);
            return <li key={w.id}><a className="nav-row" href={`#${workspacePath(w.id)}`} aria-current={w.id === open ? "page" : undefined} title={`${app.projects.find((p) => p.id === w.projectId)?.name ?? ""}\n${look.label}: ${summary(w, status)}`}><StatusDot look={look} /><span>{titleOf(w)}</span>{w.pinnedAt && !w.archivedAt && <PinMark />}</a></li>;
          })}</ul>
          {more > 0 && <a className="nav-row nav-all" href={`#${pathOf({ page: "agents", filter: "pinned" })}`}>and {more} more pinned</a>}
          <a className="nav-row nav-all" href="#/agents">{agents === 1 ? "The one agent" : `All ${plural(agents, "agent")}`}</a>
        </section>
      )}
    </nav>
  );
}

/** What is in the bar itself on a phone. The rest is one step further, under More. */
const IN_BAR = 4;

/** The bar at the bottom on a phone: the sections, or the tabs of the page one is on. The search is under More on all of them. */
export function PhoneBar<T extends string>({ label, here, items }: { label: string; here: T; items: (TabItem<T> & { short?: string })[] }) {
  const onFind = use(FindContext);
  const rest = items.slice(IN_BAR);
  const inRest = rest.find((t) => t.value === here);
  const More = inRest?.icon ?? Ellipsis;
  return (
    <nav className="phone-bar" aria-label={label} data-part="nav">
      {items.slice(0, IN_BAR).map((t) => <a key={t.value} href={t.href} aria-current={t.value === here ? "page" : undefined}>{t.icon && <t.icon />}<span>{t.short ?? t.label}{!!t.count && <small data-tone={t.tone}>{t.count}</small>}</span></a>)}
      <Menu align="end" trigger={(p) => <button type="button" aria-current={inRest ? "page" : undefined} {...p}><More /><span>{inRest?.short ?? inRest?.label ?? "More"}</span></button>} items={[...rest.map((t): Item => ({ label: t.count ? `${t.label}, ${t.count}` : t.label, icon: t.icon, checked: t.value === here, run: () => go(t.href!.slice(1)) })), ...(rest.length ? ["line" as const] : []), { label: "Search", icon: Search, run: onFind }]} />
    </nav>
  );
}
