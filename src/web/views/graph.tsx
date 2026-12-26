/** What waits for what, on a project's page. A stub: the task "graph" fills it in. */

import { Empty } from "../ui.tsx";
import "./graph.css";

export function Graph({ projectId }: { projectId: string }) {
  return <div className="graph" data-project={projectId}><Empty title="What waits for what">{"The tasks and the order they depend on each other in. Coming with task graph."}</Empty></div>;
}
