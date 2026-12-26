/** One project: its tabs, and on the first of them who plans the work and who is at it. */

import { Bot, Pause, Play, Plus } from "lucide-react";
import { useState } from "react";
import { crewOf, type Workspace, type ProjectConfig } from "../../shared/types.ts";
import { newAgent, openWorkspace } from "../nav.ts";
import { Counts } from "../changes.tsx";
import { ProjectMenu, RemoveProjectDialog, ResetLeadButton } from "../dialogs.tsx";
import { clearDraft, useDraft } from "../drafts.ts";
import "./project.css";
import { PROJECT_TABS, type ProjectTab, projectPath, workspacePath } from "../route.ts";
import { PhoneBar } from "../shell/nav.tsx";
import { useKnownIssues } from "../issues.ts";
import { ago, attempt, plural, rpc, progress, useApp, useClock, useNarrow } from "../store.ts";
import { Act, Button, Card, Empty, Guard, Header, Level, Page, Tabs } from "../ui.tsx";
import { useSay, useProject, useStatus } from "../views/kit.ts";
import { PROJECT_TAB } from "../views.ts";
import { AgentsTable } from "./agents.tsx";

export function ProjectPage({ project: p, tab }: { project: ProjectConfig; tab: ProjectTab }) {
  const narrow = useNarrow();
  const [removing, setRemoving] = useState<string>();
  // What the Issues tab has read already; this asks nothing.
  const issues = useKnownIssues(p.id);
  const items = PROJECT_TABS.map((value) => ({ value, label: PROJECT_TAB[value].label, icon: PROJECT_TAB[value].icon, href: `#${projectPath(p.id, value)}`, count: value === "issues" ? issues?.count : undefined }));
  const { View } = PROJECT_TAB[tab];
  return (
    <Level header={
      <Header back={narrow ? { href: "#/projects", label: "All projects" } : undefined} up={{ href: "#/projects", label: "Projects" }} title={p.name}>
        <Button icon={Plus} aria-label="New agent" onClick={() => newAgent(p.id)}>{!narrow && "New agent"}</Button>
        <ProjectMenu project={p} onRemove={() => setRemoving(p.id)} />
      </Header>
    }>
      {!narrow && <Tabs label={`Of ${p.name}`} value={tab} items={items} />}
      <div className="level-view"><Guard key={p.id + tab}><View projectId={p.id} /></Guard></div>
      {narrow && <PhoneBar label="Of this project" here={tab} items={items} />}
      {removing === p.id && <RemoveProjectDialog key={p.id} project={p} onClose={() => setRemoving(undefined)} />}
    </Level>
  );
}

export function ProjectOverview({ projectId }: { projectId: string }) {
  const data = useProject(projectId);
  const issues = useKnownIssues(projectId);
  if (!data) return null;
  const agents = data.agents.filter(w => w !== data.lead);
  return (
    <Page wide>
      {data.lead ? <Lead w={data.lead} paused={!!crewOf(data.project).paused} /> :
        <Card className="project-plan" title="Nobody plans the work here" actions={<Act icon={Bot} run={async () => {
          const r = await attempt(() => rpc("orchestrator.begin", { projectId }));
          if (r.ok) openWorkspace(r.value.id);
        }}>Start an orchestrator</Act>} />}
      {!!issues?.count && <p><a href={`#${projectPath(projectId, "issues")}`}>{plural(issues.count, "open issue")}</a></p>}
      <section>
        <h2>Agents {agents.length}</h2>
        <AgentsTable agents={agents} hide={["project"]} stored="project" empty={<Empty title="No agents here" action={<Button kind="primary" icon={Plus} onClick={() => newAgent(projectId)}>New agent</Button>}>Give one a task. It works on a copy of the project, on a branch of its own.</Empty>} />
      </section>
    </Page>
  );
}

function Lead({ w, paused }: { w: Workspace; paused: boolean }) {
  const { projectId } = w;
  const tasks = useApp().tasks.filter(t => t.projectId === projectId && t.state !== "dropped");
  const done = tasks.filter(t => t.state === "done").length;
  const look = useStatus()(w).look;
  const key = `message ${w.id}`;
  const [text, setText] = useDraft(key);
  const say = useSay(w);
  useClock();
  return (
    <Card className="project-plan" look={look} title="Orchestrator" note={`${look.label} · ${ago(w.agent.since)}`}>
      {w.prompt && <div>{w.prompt.slice(0, 1000)}</div>}
      {!!tasks.length && <a className="project-progress" href={`#${workspacePath(w.id, "tasks")}`}>
        <progress aria-label="Tasks done" value={done} max={tasks.length} />
        {done} of {tasks.length} tasks done
      </a>}
      {progress(projectId) && <div>{progress(projectId)}</div>}
      {w.agent.message && <p>{w.agent.message.slice(0, 1000)}</p>}
      {w.state === "running" && <div className="project-message">
        <textarea rows={2} value={text} onChange={e => setText(e.target.value)} aria-label="Message the orchestrator" placeholder="Tell the orchestrator something" />
        <Act disabled={!text.trim()} run={async () => { if (await say.send(text)) clearDraft(key, text); }}>{say.label}</Act>
      </div>}
      <div className="project-actions">
        <a className="btn" href={`#${workspacePath(w.id)}`}>Open</a>
        <a className="btn" href={`#${workspacePath(w.id, "changes")}`}>Changes {!!w.changes?.files && <Counts add={w.changes.additions} del={w.changes.deletions} />}</a>
        <Act kind="ghost" icon={paused ? Play : Pause} run={() => attempt(() => rpc("orchestrator.pause", { projectId, paused: !paused }))}>{paused ? "Go on" : "Pause"}</Act>
        <ResetLeadButton w={w} />
      </div>
    </Card>
  );
}
