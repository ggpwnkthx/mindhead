/** What an orchestrator has its agents at. */

import { TasksPanel } from "../orchestrator.tsx";
import type { TabProps } from "./kit.ts";

export function AgentTasks({ w, repo }: TabProps) {
  return <div className="panel-body"><TasksPanel w={w} commits={repo.commits} reloadRepo={repo.reload} /></div>;
}
