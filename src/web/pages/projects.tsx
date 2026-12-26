/** The projects, and the box to add one. */

import { Plus } from "lucide-react";
import { useState } from "react";
import type { ProjectConfig } from "../../shared/types.ts";
import { tally } from "../attention.ts";
import { ProjectMenu, RemoveProjectDialog } from "../dialogs.tsx";
import { openProjectSettings } from "../nav.ts";
import { projectPath } from "../route.ts";
import { go, plural, progress, statusOf, useApp, useNarrow, useSeen } from "../store.ts";
import { type Column, Table } from "../ui/table.tsx";
import { Button, Dialog, Empty, Header, Level, StatusBadge } from "../ui.tsx";
import { AddProject } from "./add-project.tsx";
import "./projects.css";

export function ProjectsPage() {
  const app = useApp();
  const narrow = useNarrow();
  const seen = useSeen();
  // The address from before says that somebody came to add one.
  const [opened, setOpened] = useState(false);
  const [removing, setRemoving] = useState<ProjectConfig>();
  const fromSettings = location.hash.startsWith("#/settings/projects");
  const adding = opened || fromSettings;
  const close = () => {
    setOpened(false);
    if (fromSettings) go("/projects");
  };
  const agents = (p: ProjectConfig) => app.workspaces.filter((w) => w.projectId === p.id && !w.archivedAt);
  const led = (p: ProjectConfig) => app.workspaces.some((w) => w.projectId === p.id && w.role && !w.archivedAt);
  const goal = (p: ProjectConfig) => progress(p.id) || (led(p) ? "Nothing planned" : "No orchestrator");
  const columns: Column<ProjectConfig>[] = [
    { id: "name", label: "Name", cell: (p) => p.name, sort: (a, b) => a.name.localeCompare(b.name), width: "24%", phone: "title" },
    { id: "agents", label: "Agents", cell: (p) => { const t = tally(agents(p).map((w) => statusOf(w, seen[w.id]))); return <span className="project-tally">{t.length ? t.map((x) => <StatusBadge key={x.tone} look={x}>{x.n}</StatusBadge>) : plural(agents(p).length, "agent")}</span>; }, sort: (a, b) => agents(b).length - agents(a).length, width: "22%", phone: "side" },
    { id: "goal", label: "Goal", cell: goal, sort: (a, b) => goal(a).localeCompare(goal(b)), phone: "note" },
    { id: "branch", label: "Branch", cell: (p) => p.defaultBranch.slice(0, 250), sort: (a, b) => a.defaultBranch.localeCompare(b.defaultBranch), width: "16%" },
    { id: "menu", label: "", cell: (p) => <ProjectMenu project={p} onRemove={() => setRemoving(p)} />, width: "44px", phone: "side" },
  ];
  return (
    <Level header={<Header title="Projects"><Button icon={Plus} aria-label="Add a project" onClick={() => setOpened(true)}>{!narrow && "Add a project"}</Button></Header>}>
      <div className="projects-page">
        {adding && <Dialog title="Add a project" onClose={close}><p>A git URL, or a folder on the machine Mindhead runs on. Agents work on copies of it.</p><AddProject onAdded={(p) => openProjectSettings(p.id)} /></Dialog>}
        <Table label="Projects" rows={app.projects} columns={columns} keyOf={(p) => p.id} href={(p) => `#${projectPath(p.id)}`} stored="projects" empty={adding ? null : <Empty title="No projects yet" action={<Button kind="primary" icon={Plus} onClick={() => setOpened(true)}>Add a project</Button>}>Agents work on copies of a project, each on a branch of its own.</Empty>} />
        {removing && <RemoveProjectDialog project={app.projects.find((p) => p.id === removing.id) ?? removing} onClose={() => setRemoving(undefined)} />}
      </div>
    </Level>
  );
}
