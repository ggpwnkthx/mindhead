/** One project: who is at work in it, and its views of the whole of it. */

import { Bot, Plus, Settings } from "lucide-react";
import type { ProjectConfig } from "../shared/types.ts";
import { Counts } from "./changes.tsx";
import { inProject } from "./organize.ts";
import { projectPath, projectSettingsPath, PROJECT_VIEWS, type ProjectView, workspacePath } from "./route.ts";
import { tree } from "./sidebar.tsx";
import { ago, attempt, plural, progress, rpc, summary, titleOf, useApp, useClock, useNarrow } from "./store.ts";
import { Act, Button, Empty, Guard, Header, Level, List, ListRow, Page, Tabs } from "./ui.tsx";
import { newAgent, openWorkspace } from "./nav.ts";
import { PROJECT_PAGES } from "./views.ts";
import { useStatus } from "./views/kit.ts";

export function ProjectPage({ project: p, view }: { project: ProjectConfig; view: ProjectView }) {
  const app = useApp();
  const narrow = useNarrow();
  const agents = inProject(app.workspaces, p.id);
  const lead = app.workspaces.find((w) => w.projectId === p.id && w.role && !w.archivedAt);
  const { View } = PROJECT_PAGES[view];
  const words = (n: string) => <span>{n}</span>;
  return (
    <Level header={
      <Header back={narrow ? { href: "#/", label: "All agents" } : undefined} title={p.name} note={progress(p.id) || plural(agents.length, "agent")}>
        {lead ? <a className="btn ghost can-shrink" href={`#${workspacePath(lead.id)}`} aria-label="Orchestrator" data-tip="It plans the work and has other agents do it"><Bot />{words("Orchestrator")}</a>
          : <Act kind="ghost" icon={Bot} className="can-shrink" aria-label="Start an orchestrator" data-tip="It plans the work and has other agents do it" run={async () => { const r = await attempt(() => rpc("orchestrator.begin", { projectId: p.id })); if (r.ok) openWorkspace(r.value.id); }}>{words("Start an orchestrator")}</Act>}
        <a className="btn ghost can-shrink" href={`#${projectSettingsPath(p.id)}`} aria-label="Project settings"><Settings />{words("Settings")}</a>
        <Button icon={Plus} onClick={() => newAgent(p.id)}>New agent</Button>
      </Header>
    }>
      <Tabs label={`Views of ${p.name}`} value={view} items={PROJECT_VIEWS.map((v) => ({ value: v, label: PROJECT_PAGES[v].label, icon: PROJECT_PAGES[v].icon, href: `#${projectPath(p.id, v)}`, count: v === "agents" ? agents.length : undefined }))} />
      <div className="level-view">{View ? <Guard key={view}><View projectId={p.id} /></Guard> : <Agents project={p} />}</div>
    </Level>
  );
}

function Agents({ project: p }: { project: ProjectConfig }) {
  const app = useApp();
  const status = useStatus();
  useClock();
  const list = tree(inProject(app.workspaces, p.id));
  if (!list.length) return <Empty title="No agents here" action={<Button kind="primary" icon={Plus} onClick={() => newAgent(p.id)}>New agent</Button>}>Give one a task. It works on a copy of the project, on a branch of its own.</Empty>;
  return (
    <Page>
      <List>{list.map(({ w, depth }) => {
        const { status: s, look } = status(w);
        return <ListRow key={w.id} href={`#${workspacePath(w.id)}`} indent={depth} look={look} title={titleOf(w)} note={summary(w, s)} side={<>{!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}<time>{w.state === "running" ? ago(w.agent.since) : ""}</time></>} />;
      })}</List>
    </Page>
  );
}
