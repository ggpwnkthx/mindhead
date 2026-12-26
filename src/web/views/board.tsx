/** The tasks as a board, on a project's page. A stub: the task "board" fills it in. */

import { Empty } from "../ui.tsx";
import "./board.css";

export function Board({ projectId }: { projectId: string }) {
  return <div className="board" data-project={projectId}><Empty title="The tasks as a board">{"What is next, at work, to check and finished, side by side. Coming with task board."}</Empty></div>;
}
