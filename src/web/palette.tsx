/** Everything there is to go to or to do, by typing a part of its name. */

import { Archive, ArchiveRestore, BookOpen, Bot, CalendarClock, CirclePlay, CircleStop, FileDiff, FolderGit2, GitPullRequest, Globe, House, IdCard, Keyboard, Moon, NotebookPen, PanelRight, Pin, PinOff, Plus, Search, Server, Settings, SquareTerminal, Sun, Trash2, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { notWeb } from "../shared/ports.ts";
import { fill, forProject } from "../shared/snippets.ts";
import type { Workspace } from "../shared/types.ts";
import { canOnlyRead } from "./attention.ts";
import { stop } from "./dialogs.tsx";
import { archive, pin, unarchive } from "./organize.tsx";
import { ago, attempt, firstLine, go, rpc, setPrefs, type Status, fullTitle, useApp, usePrefs, useSeen, statusOf, summary } from "./store.ts";
import { VIEW_KINDS } from "./layout.ts";
import { openProject, openProjectSettings, openTab } from "./nav.ts";
import { PROJECT_VIEWS, projectSettingsPath } from "./route.ts";
import { findSettings, PAGES } from "./settings-index.ts";
import { type Look, workspaceLook } from "./status.ts";
import { AGENT_VIEWS, PROJECT_PAGES } from "./views.ts";
import { knownIn, shellInFront } from "./snippets.tsx";
import { portName, openPort, isHere } from "./ports.tsx";
import { ConversationSearch } from "./search.tsx";
import { ctrlName, Dialog, keyName, mac, StatusDot } from "./ui.tsx";
import "./palette.css";

interface Entry { id: string; group: string; label: string; note?: string; icon?: LucideIcon; look?: Look; keys?: string; /** Where it leads, for what the settings list as well. */ href?: string; /** Stays open, to go on in it. */ keep?: boolean; run(): void }

const SETTINGS_PAGES: Record<(typeof PAGES)[number]["pages"][number]["to"], { icon: LucideIcon; note?: string }> = {
  general: { icon: Settings }, shortcuts: { icon: Keyboard },
  logins: { icon: IdCard, note: "Services, Git hosts, and keys, for every agent on every host" },
  skills: { icon: BookOpen, note: "Share instructions and files with agents" },
  snippets: { icon: NotebookPen, note: "Prompts and commands you keep" },
  hosts: { icon: Server }, harnesses: { icon: Bot }, schedules: { icon: CalendarClock },
};

export function Palette({ here, projectId, onClose, onNew }: { here?: Workspace; /** The project one is in, on its page or with one of its agents. */ projectId?: string; onClose(): void; onNew(project?: string): void }) {
  const app = useApp();
  const seen = useSeen();
  const prefs = usePrefs();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  // What was typed so far is what to search for, once the search is picked.
  const [talk, setTalk] = useState<string>();
  // The keys do these in the workspace itself; from here they go the same way.
  const press = (code: string, plain = false) => window.dispatchEvent(new KeyboardEvent("keydown", { code, ctrlKey: plain || !mac, shiftKey: !plain && !mac, metaKey: !plain && mac, bubbles: true }));

  const entries = useMemo<Entry[]>(() => {
    const order: Status[] = ["waiting", "failed", "done", "working", "held", "building", "ready", "lost", "stopped"];
    const spaces = app.workspaces.filter((w) => !w.archivedAt).map((w) => ({ w, status: statusOf(w, seen[w.id]) })).toSorted((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    const running = here?.state === "running";
    // The tabs aren't here, so a saved command or a template is asked for by the workspace itself.
    const ask = (detail: { template?: string; command?: string; here?: boolean }) => window.dispatchEvent(new CustomEvent("mindhead-snippet", { detail }));
    return [
      ...spaces.map(({ w, status }): Entry => ({ id: w.id, group: "Agents", label: fullTitle(w), note: summary(w, status), look: workspaceLook(status), run: () => go(`/w/${w.id}`) })),
      ...(here ? [
        ...(canOnlyRead(here) ? (["chat", "tests"] as const).map((tab) => ({ id: tab, group: fullTitle(here), label: `Open ${AGENT_VIEWS[tab].label.toLowerCase()}`, note: AGENT_VIEWS[tab].note, icon: AGENT_VIEWS[tab].icon, run: () => openTab(here.id, { tab }) })) : []),
        ...(here.archivedAt ? [{ id: "back", group: fullTitle(here), label: "Bring back", icon: ArchiveRestore, run: () => void unarchive(here) }] : [
          ...(running ? [
            { id: "shell", group: fullTitle(here), label: "New shell", icon: SquareTerminal, keys: ctrlName("`"), run: () => press("Backquote", true) },
            { id: "review", group: fullTitle(here), label: "Review the changes", icon: FileDiff, keys: keyName("G"), run: () => press("KeyG") },
            ...VIEW_KINDS.map((kind): Entry => ({ id: kind, group: fullTitle(here), label: `Open ${AGENT_VIEWS[kind].label.toLowerCase()}`, note: AGENT_VIEWS[kind].note, icon: AGENT_VIEWS[kind].icon, run: () => openTab(here.id, { tab: kind }) })),
            { id: "publish", group: fullTitle(here), label: "Publish", note: "Push the branch and open a pull request", icon: GitPullRequest, run: () => window.dispatchEvent(new CustomEvent("mindhead", { detail: "publish" })) },
            { id: "stop", group: fullTitle(here), label: "Stop", icon: CircleStop, run: () => stop(here, () => window.dispatchEvent(new CustomEvent("mindhead", { detail: "stop" }))) },
            ...forProject(app.commands, here.projectId).flatMap((c): Entry[] => [
              { id: `run-${c.id}`, group: fullTitle(here), label: `Run ${c.name}`, note: c.command, icon: SquareTerminal, run: () => ask({ command: c.id }) },
              ...(shellInFront.get() ? [{ id: `type-${c.id}`, group: fullTitle(here), label: `Type ${c.name} in the shell in front`, note: "Without pressing Enter", icon: SquareTerminal, run: () => ask({ command: c.id, here: true }) }] : []),
            ]),
            ...forProject(app.templates, here.projectId).map((t): Entry => ({
              id: `tpl-${t.id}`, group: fullTitle(here), label: `Send template ${t.name} to this agent`, note: firstLine(fill(t.body, knownIn(app, here)).text), icon: NotebookPen,
              run: () => {
                const { text, left } = fill(t.body, knownIn(app, here));
                // Nothing to fill in: it goes at once. Otherwise the workspace opens a box for the blanks.
                if (left.length) ask({ template: t.id });
                else void attempt(() => rpc("agent.say", { id: here.id, text }), `Sent to ${fullTitle(here)}`);
              },
            })),
          ] : [{ id: "start", group: fullTitle(here), label: "Start", icon: CirclePlay, run: () => void attempt(() => rpc("workspace.start", { id: here.id })) }]),
          { id: "pin", group: fullTitle(here), label: here.pinnedAt ? "Unpin" : "Pin", icon: here.pinnedAt ? PinOff : Pin, run: () => void pin(here) },
          { id: "archive", group: fullTitle(here), label: "Archive", note: "Stops it and puts it out of the way", icon: Archive, keys: keyName("E"), run: () => void archive(here) },
        ]),
        { id: "remove", group: fullTitle(here), label: "Remove", icon: Trash2, run: () => window.dispatchEvent(new CustomEvent("mindhead", { detail: "remove" })) },
      ] : []),
      // Of the project one is in, each view; of the others, the page.
      ...app.projects.toSorted((a, b) => Number(b.id === projectId) - Number(a.id === projectId)).flatMap((p): Entry[] => (p.id === projectId ? PROJECT_VIEWS : (["agents"] as const)).map((view) => ({ id: `${view}-${p.id}`, group: "Projects", label: view === "agents" ? p.name : `${PROJECT_PAGES[view].label} of ${p.name}`, note: PROJECT_PAGES[view].note, icon: PROJECT_PAGES[view].icon, run: () => openProject(p.id, view) }))),
      ...app.workspaces.filter((w) => w.archivedAt).map((w): Entry => ({ id: w.id, group: "Archived", label: fullTitle(w), note: ago(w.archivedAt!) === "now" ? "Archived just now" : `Archived ${ago(w.archivedAt!)} ago`, icon: Archive, run: () => go(`/w/${w.id}`) })),
      ...(isHere() ? spaces.flatMap(({ w }) => w.ports.filter((p) => !notWeb(p.port)).map((p): Entry => ({ id: `port-${w.id}-${p.port}`, group: "Ports", label: `Open ${p.port} of ${fullTitle(w)}`, note: portName(w, p), icon: Globe, run: () => void openPort(w.id, p.port) }))) : []),
      { id: "new", group: "Mindhead", label: "New agent", icon: Plus, keys: keyName("J"), run: () => onNew() },
      { id: "talk", group: "Mindhead", label: "Search conversations", note: "Find words in what was said", icon: Search, keep: true, run: () => setTalk("") },
      ...app.projects.filter((p) => !app.workspaces.some((w) => w.projectId === p.id && w.role)).map((p): Entry => ({ id: `lead-${p.id}`, group: "Mindhead", label: `Start an orchestrator for ${p.name}`, note: "It plans the work and has other agents do it", icon: Bot, run: () => void attempt(() => rpc("orchestrator.begin", { projectId: p.id })).then((r) => r.ok && go(`/w/${r.value.id}`)) })),
      ...(app.projects.length > 1 ? app.projects.map((p): Entry => ({ id: `new-${p.id}`, group: "Mindhead", label: `New agent in ${p.name}`, icon: Plus, run: () => onNew(p.id) })) : []),
      { id: "home", group: "Mindhead", label: "Home", icon: House, run: () => go("/") },
      { id: "panel", group: "Mindhead", label: prefs.panel ? "Hide the side panel" : "Show the side panel", icon: PanelRight, keys: keyName("\\"), run: () => setPrefs({ panel: !prefs.panel }) },
      { id: "theme", group: "Mindhead", label: prefs.theme === "light" ? "Dark theme" : "Light theme", icon: prefs.theme === "light" ? Moon : Sun, run: () => setPrefs({ theme: prefs.theme === "light" ? "dark" : "light" }) },
      ...PAGES.flatMap((g) => [...g.pages]).map((p): Entry => ({ id: `set-${p.to}`, group: "Settings", label: p.label, ...SETTINGS_PAGES[p.to], href: `#/settings/${p.to}`, run: () => go(`/settings/${p.to}`) })),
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
  const shown = hits.slice(0, 40);
  // Nothing to go to or to do: the words may be in a conversation.
  if (words.length && !shown.length) shown.push({ id: "talk-for", group: "", label: `Search conversations for “${query.trim()}”`, icon: Search, keep: true, run: () => setTalk(query) });
  const pick = (e: Entry | undefined) => { if (!e) return; if (e.keep) return e.run(); onClose(); setTimeout(() => e.run()); };
  return (
    <Dialog size="top" onClose={onClose}>
      <div className="palette" onKeyDown={(e) => {
        if (talk !== undefined) return;
        if (e.key === "ArrowDown") setAt((at + 1) % shown.length);
        else if (e.key === "ArrowUp") setAt((at - 1 + shown.length) % shown.length);
        else if (e.key === "Enter") pick(shown[at]);
        else return;
        e.preventDefault();
      }}>
        {talk !== undefined ? <ConversationSearch here={here} initial={talk} onClose={onClose} /> : <>
        <input autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} placeholder="Search agents and commands" aria-label="Search agents and commands" role="combobox" aria-expanded="true" aria-controls="palette-list" />
        <div className="menu-items" id="palette-list" role="listbox">
          {shown.map((e, i) => [
            !words.length && e.group !== shown[i - 1]?.group && <h4 key={`g${e.group}`}>{e.group}</h4>,
            <button key={e.id} ref={(el) => { if (i === at) el?.scrollIntoView({ block: "nearest" }); }} type="button" role="option" aria-selected={i === at} className={i === at ? "active" : ""} onPointerMove={() => at !== i && setAt(i)} onClick={() => pick(e)}>
              {e.look ? <StatusDot look={e.look} /> : e.icon && <e.icon />}
              <span><b>{e.label}</b>{e.note && <small>{e.note}</small>}</span>
              {e.keys && <kbd>{e.keys}</kbd>}
            </button>,
          ])}
          {!shown.length && <p>Nothing found</p>}
        </div>
        </>}
      </div>
    </Dialog>
  );
}
