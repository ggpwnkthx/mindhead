/** Adding a project: on the projects' page, and while Mindhead is set up. */

import { FolderGit2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ProjectConfig } from "../../shared/types.ts";
import { ago, attempt, rpc, useApp, useNarrow } from "../store.ts";
import { Act, Spinner } from "../ui.tsx";
import "./add-project.css";

/** By address, or picked from what the git logins can see. */
export function AddProject({ onAdded }: { onAdded?(p: ProjectConfig): void }) {
  const narrow = useNarrow();
  const app = useApp();
  const [source, setSource] = useState("");
  const [found, setFound] = useState<{ name: string; url: string; host: string; at?: string; private?: boolean }[]>();
  const hosts = app.logins.filter((l) => l.group === "git" && l.signedIn).map((l) => l.id).join();
  useEffect(() => { if (hosts) void rpc("project.found").then(setFound, () => setFound([])); }, [hosts]);
  const add = async (url = source) => { const r = await attempt(() => rpc("project.add", { source: url }), (p) => `Added ${p.name}`); if (r.ok) { setSource(""); onAdded?.(r.value); } };
  const words = source.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (found ?? []).filter((r) => !app.projects.some((p) => p.source === r.url) && words.every((w) => `${r.host}/${r.name} ${r.url}`.toLowerCase().includes(w))).slice(0, 8);
  return (
    <div className="add-project">
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (source.trim()) void add(); }}>
        <input autoFocus={!narrow} value={source} onChange={(e) => setSource(e.target.value)} placeholder={hosts ? "Search your repositories, or give an address" : "git@github.com:you/project.git"} aria-label="Git URL or folder" />
        <Act kind="primary" disabled={!/[/:]/.test(source)} run={() => add()}>Add project</Act>
      </form>
      {hosts && !found && <p><Spinner>Looking for your repositories</Spinner></p>}
      {shown.length > 0 && <ul className="repos">{shown.map((r) => <li key={r.url}><FolderGit2 /><span><b>{r.name}</b><small>{r.host}{r.private ? ", private" : ""}{r.at ? `, ${ago(Date.parse(r.at)) === "now" ? "just now" : `${ago(Date.parse(r.at))} ago`}` : ""}</small></span><Act run={() => add(r.url)}>Add</Act></li>)}</ul>}
      {!hosts && <p className="muted">A private one? <a href="#/settings/logins">Sign in to where it is</a>, unless git on this machine can reach it already.</p>}
    </div>
  );
}
