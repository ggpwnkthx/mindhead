// First, so that what a component says about its own look comes after what all of them share.
import { Act, Empty, isMod, Loading, Notice, shortcut, Spinner, Tooltips } from "./ui.tsx";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-ext-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { ProjectConfig, Workspace } from "../shared/types.ts";
import { AgentPage } from "./agent/page.tsx";
import { TypeThere } from "./at-prompt.tsx";
import { after, inboxOf } from "./inbox.ts";
import { useNewAgent } from "./nav.ts";
import { SignIns } from "./needs.tsx";
import { order } from "./orders.ts";
import { atHand } from "./organize.ts";
import { ArchiveQuestion, putAway } from "./organize.tsx";
import { AgentsPage } from "./pages/agents.tsx";
import { HostsAndUsage } from "./pages/hosts.tsx";
import { InboxPage, nextEntry } from "./pages/inbox.tsx";
import { Overview } from "./pages/overview.tsx";
import { ProjectPage } from "./pages/project.tsx";
import { ProjectsPage } from "./pages/projects.tsx";
import { Palette } from "./palette.tsx";
import { enterPage, nextPart } from "./parts.ts";
import { pathOf, type Route, workspacePath } from "./route.ts";
import { type Left, useLeft } from "./search.tsx";
import { SettingsView } from "./settings.tsx";
import { FindContext, Nav } from "./shell/nav.tsx";
import { StartDialog } from "./start.tsx";
import { attempt, dismiss, fullTitle, go, signIn, start, useApp, useNarrow, useRoute, useSeen, useStore, useToasts } from "./store.ts";
import { CacheAlerts } from "./timers.tsx";
import "./shell.css";

function App() {
  const { connection, state, denied } = useStore();
  if (connection === "denied") return <Denied why={denied} />;
  if (!state) return <Loading>Connecting to Mindhead</Loading>;
  return <Shell lost={connection === "lost"} />;
}

function Denied({ why }: { why?: string }) {
  const [link, setLink] = useState("");
  return (
    <div className="fill center"><form className="denied" onSubmit={(e) => { e.preventDefault(); void attempt(() => signIn(link)); }}>
      <h1>Sign in to Mindhead</h1>
      {why && <Notice tone="failed">{why}</Notice>}
      <p>Run <code>mindhead</code> on the machine it runs on. It opens a window that is signed in, and prints a link for other browsers.</p>
      <div className="row"><input autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste the link here" aria-label="Sign-in link" /><Act kind="primary" disabled={!link.trim()} run={() => attempt(() => signIn(link))}>Sign in</Act></div>
    </form></div>
  );
}

const PAGE: Partial<Record<Route["page"], string>> = { inbox: "Inbox", agents: "Agents", projects: "Projects", hosts: "Hosts", usage: "Usage", settings: "Settings" };

function Shell({ lost }: { lost: boolean }) {
  const app = useApp();
  const seen = useSeen();
  const route = useRoute();
  const narrow = useNarrow();
  const [creating, setCreating] = useState<{ project?: string; several?: boolean }>();
  const [finding, setFinding] = useState<boolean | Left>(false);
  useLeft(undefined, setFinding);
  const find = useCallback(() => setFinding(true), []);
  const here = route.page === "workspace" ? app.workspaces.find((w) => w.id === route.id) : undefined;
  const project = app.projects.find((p) => p.id === (route.page === "project" ? route.id : here?.projectId));
  // Without a project there is nothing to start one for, and Overview says how to get one.
  const onNew = (id = project?.id, several?: boolean) => { if (app.projects.length) setCreating({ project: id, several }); else go("/"); };
  useNewAgent(onNew);
  const { needs } = inboxOf(app, seen);

  /** The next thing in the Inbox, which knows itself what it shows. On an agent's page that has something itself, that comes first. */
  const onward = () => {
    const own = here ? needs.filter((e) => e.kind === "need" && e.w.id === here.id) : [];
    if (here && own.length && !document.activeElement?.closest('[data-part="answer"]')) return order(here.id, { do: "answer" });
    if (route.page === "inbox" && nextEntry()) return;
    const next = after(needs, own.at(-1)?.key);
    go(pathOf({ page: "inbox", item: next?.key }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMod(e)) return;
      const list = atHand(app, seen, here?.id).map((w) => w.id);
      const at = here ? list.indexOf(here.id) : -1;
      const jump = (id: string | undefined) => id && go(workspacePath(id));
      const run = {
        KeyK: () => setFinding((f) => !f),
        KeyJ: () => onNew(),
        Period: onward,
        Semicolon: nextPart,
        KeyE: () => { if (here && !here.archivedAt) void putAway([here]); },
        ArrowDown: () => jump(list[(at + 1) % list.length]),
        ArrowUp: () => jump(list.at(at < 0 ? -1 : at - 1)),
      }[e.code];
      // In a text field with something in it, the arrows are for the text.
      const field = (e.target as Element).closest?.<HTMLInputElement>("input, textarea:not(.xterm-helper-textarea), .cm-content");
      if (!run || (e.code.startsWith("Arrow") && field && field.value !== "")) return;
      // Of all of these only the one that closes the search is the search's own.
      shortcut(e, run, { over: !!finding && e.code === "KeyK" });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  const title = here ? fullTitle(here) : route.page === "project" && project ? project.name : (PAGE[route.page] ?? "Mindhead");
  useEffect(() => { document.title = `${needs.length ? `(${needs.length}) ` : ""}${title}`; }, [needs.length, title]);

  // An agent's page finds its own place for the keyboard, and a phone would bring up its own.
  useEffect(() => {
    if (narrow || route.page === "workspace") return;
    const timer = setTimeout(enterPage);
    return () => clearTimeout(timer);
  }, [route.page, project?.id]);

  return (
    <>
      <SignIns>
        <FindContext value={find}>
          <div className="shell">
            <Nav />
            <Current route={route} here={here} project={project} />
          </div>
        </FindContext>
      </SignIns>
      {creating && <StartDialog {...creating} onClose={() => setCreating(undefined)} />}
      {finding && <Palette left={finding === true ? undefined : finding} here={here} projectId={project?.id} onNew={onNew} onClose={() => setFinding(false)} />}
      <ArchiveQuestion />
      <TypeThere />
      {lost && <p className="lost" role="status"><Spinner>Mindhead's server doesn't answer. Agents keep working.</Spinner></p>}
      <Toasts />
      <CacheAlerts />
      <Tooltips />
    </>
  );
}

function Current({ route, here, project }: { route: Route; here?: Workspace; project?: ProjectConfig }) {
  switch (route.page) {
    case "overview": return <Overview />;
    case "inbox": return <InboxPage item={route.item} />;
    case "agents": return <AgentsPage filter={route.filter} />;
    case "projects": return <ProjectsPage />;
    case "hosts": case "usage": return <HostsAndUsage tab={route.page} />;
    case "settings": return <SettingsView section={route.section} item={route.item} />;
    case "project": if (project) return <ProjectPage key={project.id} project={project} tab={route.tab} />; break;
    case "workspace": if (here) return <AgentPage key={here.id} w={here} route={route} />; break;
  }
  return <main className="fill"><Empty title="That one is gone"><p>It was removed. <a href={route.page === "project" ? "#/projects" : "#/agents"}>See the others</a></p></Empty></main>;
}

function Toasts() {
  return (
    <div className="toasts" role="status">
      {useToasts().map((t) => (
        <div key={t.id} className={`toast ${t.bad ? "bad" : ""}`}><p>{t.text}</p>{t.action && <button type="button" className="btn ghost" onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>}<button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => dismiss(t.id)}><X /></button></div>
      ))}
    </div>
  );
}

void start();
createRoot(document.getElementById("root")!).render(<App />);
