/** Agents side by side, on a project's page. A stub: the task "compare" fills it in. */

import { Empty } from "../ui.tsx";
import "./compare.css";

export function Compare({ projectId }: { projectId: string }) {
  return <div className="compare" data-project={projectId}><Empty title="Agents side by side">{"What several agents made of the same task, to pick the best of it. Coming with task compare."}</Empty></div>;
}
