/** Which views there are, what they are called and what stands for them. The components are in views/, one file each. */

import { Columns3, GitCompare, History, FlaskConical, MessagesSquare, Users, Workflow, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import type { Workspace } from "../shared/types.ts";
import type { ViewKind } from "./layout.ts";
import type { ProjectView } from "./route.ts";
import { Board } from "./views/board.tsx";
import { Chat } from "./views/chat.tsx";
import { Compare } from "./views/compare.tsx";
import { Graph } from "./views/graph.tsx";
import { Tests } from "./views/tests.tsx";
import { Timeline } from "./views/timeline.tsx";

interface About { label: string; /** In a menu, a few words. */ note: string; icon: LucideIcon }

/** Tabs of an agent, next to its terminal, its changes and its files. */
export const AGENT_VIEWS: Record<ViewKind, About & { View: ComponentType<{ w: Workspace }> }> = {
  chat: { label: "Chat", note: "What was said, without the terminal", icon: MessagesSquare, View: Chat },
  timeline: { label: "Timeline", note: "What the agent did, step by step", icon: History, View: Timeline },
  tests: { label: "Tests", note: "What passed and what failed", icon: FlaskConical, View: Tests },
};

/** Views of a project's page. Its agents are on the page itself (project.tsx). */
export const PROJECT_PAGES: Record<ProjectView, About & { View?: ComponentType<{ projectId: string }> }> = {
  agents: { label: "Agents", note: "Who is at work, and at what", icon: Users },
  board: { label: "Board", note: "The tasks by how far they are", icon: Columns3, View: Board },
  graph: { label: "Graph", note: "Which task waits for which", icon: Workflow, View: Graph },
  compare: { label: "Compare", note: "Several agents at the same task", icon: GitCompare, View: Compare },
};
