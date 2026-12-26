/** The projects, and the box to add one. */

import { Plus } from "lucide-react";
import { useState } from "react";
import type { ProjectConfig } from "../../shared/types.ts";
import { tally } from "../attention.ts";
import { openProjectSettings } from "../nav.ts";
import { projectPath } from "../route.ts";
import { plural, progress, statusOf, useApp, useSeen } from "../store.ts";
import { type Column, Table } from "../ui/table.tsx";
import { Button, Empty, Header, Level, StatusBadge } from "../ui.tsx";
import { AddProject } from "./add-project.tsx";
import "./projects.css";

export function ProjectsPage() {
  const app = useApp();
  const seen = useSeen();
  // The address from before says that somebody came to add one.
  const [adding, setAdding] = useState(() => location.hash.startsWith("#/settings/projects"));
  const agents = (p: ProjectConfig) => app.workspaces.filter((w) => w.projectId === p.id && !w.archivedAt);
  const led = (p: ProjectConfig) => app.workspaces.some((w) => w.projectId === p.id && w.role && !w.archivedAt);
  const columns: Column<ProjectConfig>[] = [
    { id: "name", label: "Name", cell: (p) => p.name, sort: (a, b) => a.name.localeCompare(b.name), width: "24%", phone: "title" },
    { id: "agents", label: "Agents", cell: (p) => { const t = tally(agents(p).map((w) => statusOf(w, seen[w.id]))); return <span className="project-tally">{t.length ? t.map((x) => <StatusBadge key={x.tone} look={x}>{x.n}</StatusBadge>) : plural(agents(p).length, "agent")}</span>; }, sort: (a, b) => agents(b).length - agents(a).length, width: "22%", phone: "side" },
    { id: "goal", label: "Goal", cell: (p) => progress(p.id) || (led(p) ? "Nothing planned" : "No orchestrator"), phone: "note" },
    { id: "branch", label: "Branch", cell: (p) => p.defaultBranch, width: "16%" },
  ];
  return (
    <Level header={<Header title="Projects" note={plural(app.projects.length, "project")}>{!adding && <Button icon={Plus} onClick={() => setAdding(true)}>Add a project</Button>}</Header>}>
      <div className="projects-page">
        {adding && <section className="card"><p>A git URL, or a folder on the machine Mindhead runs on. Agents work on copies of it.</p><AddProject onAdded={(p) => openProjectSettings(p.id)} /><div className="row"><Button kind="ghost" onClick={() => setAdding(false)}>Close</Button></div></section>}
        <Table label="Projects" rows={app.projects} columns={columns} keyOf={(p) => p.id} href={(p) => `#${projectPath(p.id)}`} stored="projects" empty={adding ? null : <Empty title="No projects yet" action={<Button kind="primary" icon={Plus} onClick={() => setAdding(true)}>Add a project</Button>}>Agents work on copies of a project, each on a branch of its own.</Empty>} />
      </div>
    </Level>
  );
}
