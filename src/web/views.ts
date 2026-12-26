/** Which tabs an agent and a project have, what they are called, what stands for them and what is in them. */

import { CircleDot, Columns3, FileDiff, Files, FlaskConical, GitCompare, Globe, LayoutDashboard, ListChecks, MessagesSquare, Settings, ShieldCheck, SquareTerminal, Workflow, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import { AgentChanges } from "./agent/changes.tsx";
import { Conversation } from "./agent/conversation.tsx";
import { AgentEnvironment } from "./agent/environment.tsx";
import { AgentFiles } from "./agent/files.tsx";
import type { TabProps } from "./agent/kit.ts";
import { AgentPreview } from "./agent/preview.tsx";
import { AgentShell } from "./agent/shell.tsx";
import { AgentTasks } from "./agent/tasks.tsx";
import { ProjectIssues } from "./pages/project-issues.tsx";
import { ProjectSettings } from "./pages/project-settings.tsx";
import { ProjectOverview } from "./pages/project.tsx";
import type { AgentTab, ProjectTab } from "./route.ts";
import type { Tone } from "./status.ts";
import { Board } from "./views/board.tsx";
import { Compare } from "./views/compare.tsx";
import { Graph } from "./views/graph.tsx";
import { Tests } from "./views/tests.tsx";

export interface About { label: string; /** In a menu, a few words. */ note: string; icon: LucideIcon }
export interface AgentTabInfo extends About {
  View: ComponentType<TabProps>;
  /** It can be read while the agent doesn't run. */
  away?: true;
  /** What is in it, coloured only for what is wrong. */
  count?(p: Pick<TabProps, "w" | "repo" | "blocked">): { n: number; tone?: Tone } | undefined;
}

export const AGENT_TAB: Record<AgentTab, AgentTabInfo> = {
  conversation: { label: "Conversation", note: "What was said, and what the agent did", icon: MessagesSquare, View: Conversation, away: true },
  tasks: { label: "Tasks", note: "What it has its agents at", icon: ListChecks, View: AgentTasks, away: true },
  changes: { label: "Changes", note: "What it changed, to review and to publish", icon: FileDiff, View: AgentChanges, count: ({ w }) => (w.changes?.files ? { n: w.changes.files } : undefined) },
  tests: { label: "Tests", note: "What passed and what failed", icon: FlaskConical, View: Tests, away: true, count: ({ w }) => (w.tests?.state === "failed" && w.tests.countsKnown !== false && w.tests.totals.failed ? { n: w.tests.totals.failed, tone: "failed" } : undefined) },
  preview: { label: "Preview", note: "What it built, and its ports", icon: Globe, View: AgentPreview },
  files: { label: "Files", note: "Everything in its workspace", icon: Files, View: AgentFiles },
  shell: { label: "Shell", note: "Terminals in its workspace", icon: SquareTerminal, View: AgentShell },
  environment: { label: "Environment", note: "Network, isolation, containers, hardware", icon: ShieldCheck, View: AgentEnvironment, count: ({ blocked }) => (blocked.list.length ? { n: blocked.list.length, tone: "needs" } : undefined) },
};

export const PROJECT_TAB: Record<ProjectTab, About & { View: ComponentType<{ projectId: string }> }> = {
  overview: { label: "Overview", note: "Who is at work, and at what", icon: LayoutDashboard, View: ProjectOverview },
  board: { label: "Board", note: "The tasks by how far they are", icon: Columns3, View: Board },
  graph: { label: "Graph", note: "Which task waits for which", icon: Workflow, View: Graph },
  issues: { label: "Issues", note: "What is open on the git host, to have it worked on", icon: CircleDot, View: ProjectIssues },
  compare: { label: "Compare", note: "Several agents at the same task", icon: GitCompare, View: Compare },
  settings: { label: "Settings", note: "What new agents of it start with", icon: Settings, View: ProjectSettings },
};
