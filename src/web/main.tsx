// First, so that what a component says about its own look comes after what all of them share.
import { Act, Empty, isMod, Loading, Notice, Resizer, Spinner, Tooltips } from "./ui.tsx";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-ext-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Home } from "./home.tsx";
import { inProject, pinnedFirst } from "./organize.ts";
import { archive } from "./organize.tsx";
import { Palette } from "./palette.tsx";
import { ProjectPage } from "./project.tsx";
import { SettingsView } from "./settings.tsx";
import { Sidebar, tree } from "./sidebar.tsx";
import { StartDialog } from "./start.tsx";
import { CacheAlerts } from "./timers.tsx";
import { attempt, dismiss, fullTitle, go, setPrefs, signIn, start, statusOf, useApp, useNarrow, usePrefs, useRoute, useSeen, useStore, useToasts } from "./store.ts";
import { WorkspaceView } from "./workspace.tsx";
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

function Shell({ lost }: { lost: boolean }) {
  const app = useApp();
  const route = useRoute();
  const seen = useSeen();
  const narrow = useNarrow();
  const { sidebarWidth } = usePrefs();
  const [creating, setCreating] = useState<{ project?: string }>();
  const [finding, setFinding] = useState(false);
  const here = route.page === "workspace" ? app.workspaces.find((w) => w.id === route.id) : undefined;
  const project = app.projects.find((p) => p.id === (route.page === "project" ? route.id : here?.projectId));
  const onNew = (project?: string) => { if (app.projects.length) setCreating({ project }); else go("/"); };
  const waiting = app.workspaces.filter((w) => !w.archivedAt && ["waiting", "failed"].includes(statusOf(w, seen[w.id])));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMod(e)) return;
      const list = [...pinnedFirst(app.workspaces).map((w) => w.id), ...app.projects.flatMap((p) => tree(inProject(app.workspaces, p.id)).map((x) => x.w.id))];
      const at = here ? list.indexOf(here.id) : -1;
      const jump = (id: string | undefined) => id && go(`/w/${id}`);
      const run = {
        KeyK: () => setFinding((f) => !f),
        KeyJ: () => onNew(project?.id),
        Period: () => jump(waiting[(waiting.findIndex((w) => w.id === here?.id) + 1) % waiting.length]?.id),
        KeyE: () => { if (here && !here.archivedAt) void archive(here); },
        ArrowDown: () => jump(list[(at + 1) % list.length]),
        ArrowUp: () => jump(list[(at - 1 + list.length) % list.length]),
      }[e.code];
      // In a text field, the arrows are for the text.
      if (!run || (e.code.startsWith("Arrow") && (e.target as Element).matches?.("input, textarea:not(.xterm-helper-textarea), .cm-content"))) return;
      e.preventDefault();
      // The terminal looks for this and leaves the key alone.
      (e as KeyboardEvent & { mindhead?: boolean }).mindhead = true;
      run();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  // Views ask for it, since the dialog is here.
  useEffect(() => {
    const onAsk = (e: Event) => onNew((e as CustomEvent<string | undefined>).detail);
    window.addEventListener("mindhead:new", onAsk);
    return () => window.removeEventListener("mindhead:new", onAsk);
  });
  const title = here ? fullTitle(here) : route.page === "project" && project ? project.name : "Mindhead";
  useEffect(() => { document.title = `${waiting.length ? `(${waiting.length}) ` : ""}${title}`; }, [waiting.length, title]);

  const page = route.page === "settings" ? <SettingsView section={route.section} item={route.item} />
    : route.page === "home" ? <Home />
    : route.page === "project" && project ? <ProjectPage key={project.id} project={project} view={route.view} />
    : here ? <WorkspaceView key={here.id} w={here} />
    : <main className="fill"><Empty title="That one is gone"><p>It was removed. <a href="#/">See the others</a></p></Empty></main>;
  return (
    <>
      <div className={`shell ${narrow ? `narrow ${route.page}` : ""}`} style={narrow ? undefined : { gridTemplateColumns: `${sidebarWidth}px 1px minmax(0, 1fr)` }}>
        {(!narrow || route.page === "home") && <Sidebar here={here?.id} project={route.page === "project" ? route.id : undefined} onNew={onNew} onFind={() => setFinding(true)} />}
        {!narrow && <Resizer dir="row" label="Resize the list" onDrag={(px) => setPrefs({ sidebarWidth: Math.min(420, Math.max(210, sidebarWidth + px)) })} />}
        {(!narrow || route.page !== "home" || !app.projects.length) && page}
      </div>
      {creating && <StartDialog {...creating} onClose={() => setCreating(undefined)} />}
      {finding && <Palette here={here} projectId={project?.id} onNew={onNew} onClose={() => setFinding(false)} />}
      {lost && <p className="lost" role="status"><Spinner>Mindhead's server doesn't answer. Agents keep working.</Spinner></p>}
      <Toasts />
      <CacheAlerts />
      <Tooltips />
    </>
  );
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
