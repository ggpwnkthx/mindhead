/** Test results, as a tab of an agent. A stub: the task "tests-panel" fills it in. */

import type { Workspace } from "../../shared/types.ts";
import { Empty } from "../ui.tsx";
import "./tests.css";

export function Tests({ w }: { w: Workspace }) {
  return <div className="tests" data-workspace={w.id}><Empty title="Test results">{"What passed and what failed, and a way to run them again. Coming with task tests-panel."}</Empty></div>;
}
