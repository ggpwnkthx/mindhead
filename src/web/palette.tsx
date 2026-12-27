/** Everything there is to go to or to do, by typing a part of its name. */

import { Archive, ArchiveRestore, BookOpen, Bot, CalendarClock, ChartColumn, CirclePlay, CircleStop, FolderGit2, GitPullRequest, Globe, History, IdCard, Inbox, Keyboard, LayoutDashboard, MessagesSquare, Moon, NotebookPen, Pin, PinOff, Play, Plus, Search, Settings, SquareTerminal, Sun, Trash2, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { canArchive } from "../shared/organizing.ts";
import { notWeb } from "../shared/ports.ts";
import { fill, forProject } from "../shared/snippets.ts";
import type { Workspace } from "../shared/types.ts";
import { startShell } from "./agent/shell.tsx";
import { canOnlyRead } from "./attention.ts";
import { stop } from "./dialogs.tsx";
import { order } from "./orders.ts";
import { pin, putAway, unarchive } from "./organize.tsx";
import { ago, attempt, firstLine, go, rpc, setPrefs, type Status, fullTitle, useApp, usePrefs, useSeen, statusOf, summary } from "./store.ts";
import { openProject, openProjectSettings, openTab } from "./nav.ts";
import { AGENT_TABS, PROJECT_TABS, projectSettingsPath, READINGS, workspacePath } from "./route.ts";
import { sayTo } from "./say.ts";
import { findSettings, PAGES } from "./settings-index.ts";
import { type Look, workspaceLook } from "./status.ts";
import { AGENT_TAB, PROJECT_TAB } from "./views.ts";
import { knownIn, shellInFront } from "./snippets.tsx";
import { portName, openPort, isHere } from "./ports.tsx";
import { ConversationSearch, type Left } from "./search.tsx";
import { plural } from "./format.ts";
import { ctrlName, Dialog, keyName, mac, OptionGroup, Said, StatusDot, useCombobox } from "./ui.tsx";
import "./palette.css";

/** What of the settings' pages is a section, and so there already. */
const ELSEWHERE = new Set<string>(["hosts"]);

/** The six sections come first, as in the navigation. */
const SECTIONS = [
  { to: "/", label: "Overview", icon: LayoutDashboard }, { to: "/inbox", label: "Inbox", icon: Inbox, note: "What needs you, and what has finished" }, { to: "/agents", label: "Agents", icon: Bot }, { to: "/projects", label: "Projects", icon: FolderGit2 },
  { to: "/hosts", label: "Hosts and usage", icon: ChartColumn }, { to: "/usage", label: "Usage", icon: ChartColumn, note: "How full each plan is" }, { to: "/settings/general", label: "Settings", icon: Settings },
];

interface Entry { id: string; group: string; label: string; note?: string; icon?: LucideIcon; look?: Look; keys?: string; /** Where it leads, for what the settings list as well. */ href?: string; /** Stays open, to go on in it. */ keep?: boolean; run(typed: string): void }

/** How many rows a group has before anything is typed, so that none is crowded out of the list. The rest is found by typing. "Go to" and the open agent's own group are whole. */
const ROOM = new Map([["Agents", 12], ["Projects", 8], ["Archived", 3], ["Ports", 4], ["Mindhead", 8], ["Settings", 8]]);
/** How many are listed for typed words, best first. */
const MOST_HITS = 40;

/** The first of each group. */
function firstOfEach(entries: Entry[]): Entry[] {
  const had = new Map<string, number>();
  return entries.filter((e) => {
    const n = (had.get(e.group) ?? 0) + 1;
    had.set(e.group, n);
    return n <= (ROOM.get(e.group) ?? Infinity);
  });
}

/** What stands for a page of the settings. One that isn't named here has no icon. */
const SETTINGS_PAGES: Partial<Record<string, { icon: LucideIcon; note?: string }>> = {
  general: { icon: Settings }, shortcuts: { icon: Keyboard },
  logins: { icon: IdCard, note: "Services, Git hosts, and keys, for every agent on every host" },
  skills: { icon: BookOpen, note: "Share instructions and files with agents" },
  snippets: { icon: NotebookPen, note: "Prompts and commands you keep" },
  harnesses: { icon: Bot }, schedules: { icon: CalendarClock },
};

export function Palette({ left, here, projectId, onClose, onNew }: { /** A conversation search to go on with. */ left?: Left; here?: Workspace; /** The project one is in, on its page or with one of its agents. */ projectId?: string; onClose(): void; onNew(project?: string): void }) {
  const app = useApp();
  const seen = useSeen();
  const prefs = usePrefs();
  const [query, setQuery] = useState("");
  // What was typed so far is what to search for, once the search is picked.
  const [talk, setTalk] = useState(left?.words);
  const entries = useMemo<Entry[]>(() => {
    const ranks: Status[] = ["waiting", "failed", "done", "working", "held", "building", "ready", "lost", "stopped"];
    const spaces = app.workspaces.filter((w) => !w.archivedAt).map((w) => ({ w, status: statusOf(w, seen[w.id]) })).toSorted((a, b) => ranks.indexOf(a.status) - ranks.indexOf(b.status));
    const running = here?.state === "running";
    const mine = here ? fullTitle(here) : "";
    const say = here && sayTo(app, here);
    return [
      ...SECTIONS.map(({ to, ...e }): Entry => ({ id: `go-${to}`, group: "Go to", ...e, run: () => go(to) })),
      ...(here ? [
        ...AGENT_TABS.filter((t) => (t !== "tasks" || here.role) && (running || (AGENT_TAB[t].away && (canOnlyRead(here) || t !== "tests")))).map((t): Entry => ({ id: `tab-${t}`, group: mine, label: AGENT_TAB[t].label, note: AGENT_TAB[t].note, icon: AGENT_TAB[t].icon, keys: t === "changes" ? keyName("G") : t === "shell" ? ctrlName("`") : undefined, run: () => go(workspacePath(here.id, t)) })),
        ...(running ? READINGS.map((t): Entry => ({ id: `read-${t}`, group: mine, label: { chat: "Chat", terminal: "Terminal", timeline: "Timeline" }[t], note: { chat: "What was said, without the terminal", terminal: "The agent's own screen", timeline: "What the agent did, step by step" }[t], icon: { chat: MessagesSquare, terminal: SquareTerminal, timeline: History }[t], run: () => go(workspacePath(here.id, t)) })) : []),
        ...(here.archivedAt ? [{ id: "back", group: mine, label: "Bring back", icon: ArchiveRestore, run: () => void unarchive(here) }] : [
          ...(running ? [
            { id: "shell", group: mine, label: "New shell", icon: SquareTerminal, run: () => void startShell(here) },
            { id: "publish", group: mine, label: "Publish", note: "Under Changes: push the branch and open a pull request", icon: GitPullRequest, run: () => openTab(here.id, { tab: "changes" }) },
            { id: "stop", group: mine, label: "Stop", icon: CircleStop, run: () => stop(here, () => order(here.id, { do: "stop" })) },
            ...forProject(app.commands, here.projectId).flatMap((c): Entry[] => [
              { id: `run-${c.id}`, group: mine, label: `Run ${c.name}`, note: c.command, icon: Play, run: () => order(here.id, { do: "command", command: c.id }) },
              ...(shellInFront.get() ? [{ id: `type-${c.id}`, group: mine, label: `Type ${c.name} in the shell in front`, note: "Without pressing Enter", icon: Keyboard, run: () => order(here.id, { do: "command", command: c.id, terminal: shellInFront.get() }) }] : []),
            ]),
            ...forProject(app.templates, here.projectId).map((t): Entry => ({
              id: `tpl-${t.id}`, group: mine, label: say!.now ? `Send template ${t.name} to this agent` : `Queue template ${t.name} for this agent`, note: firstLine(fill(t.body, knownIn(app, here)).text), icon: NotebookPen,
              run: () => {
                const { text, left } = fill(t.body, knownIn(app, here));
                // Nothing to fill in: it goes out, or behind what waits. Otherwise the workspace opens a box for the blanks.
                if (left.length) order(here.id, { do: "template", template: t.id });
                else void say!.send(text, fullTitle(here));
              },
            })),
          ] : [{ id: "start", group: mine, label: "Start", icon: CirclePlay, run: () => void attempt(() => rpc("workspace.start", { id: here.id })) }]),
          { id: "pin", group: mine, label: here.pinnedAt ? "Unpin" : "Pin", icon: here.pinnedAt ? PinOff : Pin, run: () => void pin(here) },
          ...(canArchive(here) ? [{ id: "archive", group: mine, label: "Archive", note: "Stops it and puts it out of the way", icon: Archive, keys: keyName("E"), run: () => void putAway([here]) }] : []),
        ]),
        { id: "remove", group: mine, label: "Remove", icon: Trash2, run: () => order(here.id, { do: "remove" }) },
      ] : []),
      ...spaces.map(({ w, status }): Entry => ({ id: w.id, group: "Agents", label: fullTitle(w), note: summary(w, status), look: workspaceLook(status), run: () => go(`/w/${w.id}`) })),
      // Of the project one is in, each view; of the others, the page and its issues.
      ...app.projects.toSorted((a, b) => Number(b.id === projectId) - Number(a.id === projectId)).flatMap((p): Entry[] => (p.id === projectId ? PROJECT_TABS : (["overview", "issues"] as const)).map((view) => ({ id: `${view}-${p.id}`, group: "Projects", label: view === "overview" ? p.name : `${PROJECT_TAB[view].label} of ${p.name}`, note: PROJECT_TAB[view].note, icon: PROJECT_TAB[view].icon, run: () => openProject(p.id, view) }))),
      ...app.workspaces.filter((w) => w.archivedAt).map((w): Entry => ({ id: w.id, group: "Archived", label: fullTitle(w), note: ago(w.archivedAt!) === "now" ? "Archived just now" : `Archived ${ago(w.archivedAt!)} ago`, icon: Archive, run: () => go(`/w/${w.id}`) })),
      ...(isHere() ? spaces.flatMap(({ w }) => w.ports.filter((p) => !notWeb(p.port)).map((p): Entry => ({ id: `port-${w.id}-${p.port}`, group: "Ports", label: `Open ${p.port} of ${fullTitle(w)}`, note: portName(w, p), icon: Globe, run: () => void openPort(w.id, p.port) }))) : []),
      { id: "new", group: "Mindhead", label: "New agent", icon: Plus, keys: keyName("J"), run: () => onNew() },
      { id: "talk", group: "Mindhead", label: "Search conversations", note: "Find words in what was said", icon: Search, keep: true, run: (typed) => setTalk(beyond("Search conversations", typed)) },
      ...app.projects.filter((p) => !app.workspaces.some((w) => w.projectId === p.id && w.role)).map((p): Entry => ({ id: `lead-${p.id}`, group: "Mindhead", label: `Start an orchestrator for ${p.name}`, note: "It plans the work and has other agents do it", icon: Bot, run: () => void attempt(() => rpc("orchestrator.begin", { projectId: p.id })).then((r) => r.ok && go(`/w/${r.value.id}`)) })),
      ...(app.projects.length > 1 ? app.projects.map((p): Entry => ({ id: `new-${p.id}`, group: "Mindhead", label: `New agent in ${p.name}`, icon: Plus, run: () => onNew(p.id) })) : []),
      { id: "theme", group: "Mindhead", label: prefs.theme === "light" ? "Dark theme" : "Light theme", icon: prefs.theme === "light" ? Moon : Sun, run: () => setPrefs({ theme: prefs.theme === "light" ? "dark" : "light" }) },
      ...PAGES.flatMap((g) => [...g.pages]).filter((p) => !ELSEWHERE.has(p.to)).map((p): Entry => ({ id: `set-${p.to}`, group: "Settings", label: p.label, ...SETTINGS_PAGES[p.to], href: `#/settings/${p.to}`, run: () => go(`/settings/${p.to}`) })),
      { id: "add", group: "Settings", label: "Add a project", icon: FolderGit2, href: "#/settings/projects/new", run: () => go("/settings/projects/new") },
      ...app.projects.map((p): Entry => ({ id: `p-${p.id}`, group: "Settings", label: `Settings of ${p.name}`, icon: FolderGit2, href: `#${projectSettingsPath(p.id)}`, run: () => openProjectSettings(p.id) })),
    ];
  }, [app, here, projectId, prefs, seen]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = entries.filter((e) => words.every((w) => `${e.label} ${e.note ?? ""} ${e.group}`.toLowerCase().includes(w)));
  // Every single setting too, but only once words were typed: there are many. Not a second time what leads to the same place.
  const places = new Set(hits.map((e) => e.href));
  hits.push(...findSettings(query, app.projects, projectId).filter((f) => !places.has(f.href)).slice(0, 20).map((f): Entry => ({ id: `${f.href} ${f.label}`, group: "Settings", label: f.label, note: `Settings, ${f.where}`, icon: Settings, run: () => go(f.href.slice(1)) })));
  if (words.length) hits.sort((a, b) => Number(b.label.toLowerCase().startsWith(words[0]!)) - Number(a.label.toLowerCase().startsWith(words[0]!)));
  const shown = words.length ? hits.slice(0, MOST_HITS) : firstOfEach(hits);
  // The words may be in a conversation too, whatever else they lead to.
  if (words.length) shown.push({ id: "talk-for", group: "", label: `Search conversations for “${query.trim()}”`, icon: Search, keys: mac ? "⌘Enter" : "Ctrl+Enter", keep: true, run: () => setTalk(query.trim()) });
  const box = useCombobox("palette-list", shown.map((e) => e.id));
  const pick = (e: Entry | undefined) => { if (!e) return; if (e.keep) return e.run(query); onClose(); setTimeout(() => e.run(query)); };
  const others = words.length ? shown.length - 1 : 0;
  const row = (e: Entry, i: number) => (
    <button key={e.id} {...box.option(i)} onClick={() => pick(e)}>
      {e.look ? <StatusDot look={e.look} /> : e.icon && <e.icon />}
      <span><b>{e.label}</b>{e.note && <small>{e.note}</small>}</span>
      {e.keys && <kbd>{e.keys}</kbd>}
    </button>
  );
  // Headings are only for the whole list: what was typed for comes best first, whatever it is.
  const groups = words.length ? [] : [...new Set(shown.map((e) => e.group))];
  return (
    <Dialog size="top" label={talk !== undefined ? "Search conversations" : "Search"} onClose={onClose}>
      <div className="palette">
        {talk !== undefined ? <ConversationSearch here={here} initial={talk} left={left} onClose={onClose} /> : <>
        <input
          autoFocus value={query} onChange={(e) => { setQuery(e.target.value); box.setAt(); }} placeholder="Search agents and commands" aria-label="Search agents and commands" {...box.field}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setTalk(query.trim()); } else box.onKeyDown(e, (i) => pick(shown[i]));
          }}
        />
        <Said calm>{!words.length ? "" : others ? plural(others, "hit") : "Nothing found"}</Said>
        <div className="menu-items">
          <div {...box.list} aria-label="Results">
            {words.length ? shown.map(row) : groups.map((group) => <OptionGroup key={group} name={group}>{shown.map((e, i) => e.group === group && row(e, i))}</OptionGroup>)}
          </div>
        </div>
        </>}
      </div>
    </Dialog>
  );
}

/** What was typed besides an entry's own name, which was typed to get to the entry. */
function beyond(name: string, typed: string): string {
  const own = name.toLowerCase().split(" ");
  return typed.split(/\s+/).filter((w) => w && !own.some((o) => o.startsWith(w.toLowerCase()))).join(" ");
}
