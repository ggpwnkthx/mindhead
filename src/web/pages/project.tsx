/** One project: its tabs, and on the first of them who plans the work and who is at it. */

import { Bot, Pause, Play, Plus } from "lucide-react";
import { crewOf, type ProjectConfig } from "../../shared/types.ts";
import { newAgent, openWorkspace } from "../nav.ts";
import { tree } from "../organize.ts";
import { PROJECT_TABS, type ProjectTab, projectPath, workspacePath } from "../route.ts";
import { PhoneBar } from "../shell/nav.tsx";
import { attempt, plural, progress, rpc, summary, useApp, useNarrow } from "../store.ts";
import { Act, Button, Card, Empty, Guard, Header, Level, Page, Tabs } from "../ui.tsx";
import { useStatus } from "../views/kit.ts";
import { PROJECT_TAB } from "../views.ts";
import { AgentsTable } from "./agents.tsx";

export function ProjectPage({ project: p, tab }: { project: ProjectConfig; tab: ProjectTab }) {
  const app = useApp();
  const narrow = useNarrow();
  const agents = app.workspaces.filter((w) => w.projectId === p.id && !w.archivedAt);
  const items = PROJECT_TABS.map((value) => ({ value, label: PROJECT_TAB[value].label, icon: PROJECT_TAB[value].icon, href: `#${projectPath(p.id, value)}` }));
  const { View } = PROJECT_TAB[tab];
  return (
    <Level header={
      <Header back={narrow ? { href: "#/projects", label: "All projects" } : undefined} up={{ href: "#/projects", label: "Projects" }} title={p.name} note={progress(p.id) || plural(agents.length, "agent")}>
        <Button icon={Plus} onClick={() => newAgent(p.id)}>New agent</Button>
      </Header>
    }>
      {!narrow && <Tabs label={`Of ${p.name}`} value={tab} items={items} />}
      <div className="level-view"><Guard key={tab}><View projectId={p.id} /></Guard></div>
      {narrow && <PhoneBar label="Of this project" here={tab} items={items} />}
    </Level>
  );
}

export function ProjectOverview({ projectId }: { projectId: string }) {
  const app = useApp();
  const status = useStatus();
  const project = app.projects.find((p) => p.id === projectId);
  if (!project) return null;
  // The pinned ones too: they are at hand elsewhere, but they are of this project.
  const agents = app.workspaces.filter((w) => w.projectId === projectId && !w.archivedAt);
  const lead = agents.find((w) => w.role);
  const paused = !!crewOf(project).paused;
  return (
    <Page wide>
      {lead ? (
        <Card look={status(lead).look} title="Orchestrator" note={progress(projectId)} actions={<>
          <Act kind="ghost" icon={paused ? Play : Pause} run={() => attempt(() => rpc("orchestrator.pause", { projectId, paused: !paused }))}>{paused ? "Go on" : "Pause"}</Act>
          <a className="btn" href={`#${workspacePath(lead.id)}`}>Open</a>
        </>}><p>{lead.agent.message || summary(lead, status(lead).status)}</p></Card>
      ) : (
        <Card title="Nobody plans the work here" actions={<Act icon={Bot} run={async () => { const r = await attempt(() => rpc("orchestrator.begin", { projectId })); if (r.ok) openWorkspace(r.value.id); }}>Start an orchestrator</Act>}><p>An orchestrator plans the work and has other agents do it.</p></Card>
      )}
      <AgentsTable agents={tree(agents.filter((w) => w !== lead)).map((x) => x.w)} hide={["project"]} stored="project" empty={<Empty title="No agents here" action={<Button kind="primary" icon={Plus} onClick={() => newAgent(projectId)}>New agent</Button>}>Give one a task. It works on a copy of the project, on a branch of its own.</Empty>} />
    </Page>
  );
}
