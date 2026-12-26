/** What it did, as a tab of an agent. A stub: the task "timeline" fills it in. */

import type { Workspace } from "../../shared/types.ts";
import { Empty } from "../ui.tsx";
import "./timeline.css";

export function Timeline({ w }: { w: Workspace }) {
  return <div className="timeline" data-workspace={w.id}><Empty title="What it did">{"Every turn, command and edit of the agent, in the order they happened. Coming with task timeline."}</Empty></div>;
}
