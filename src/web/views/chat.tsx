/** The conversation, as a tab of an agent. A stub: the task "chat" fills it in. */

import type { Workspace } from "../../shared/types.ts";
import { Empty } from "../ui.tsx";
import "./chat.css";

export function Chat({ w }: { w: Workspace }) {
  return <div className="chat" data-workspace={w.id}><Empty title="The conversation">{"What you and the agent said to each other, to read and to answer. Coming with task chat."}</Empty></div>;
}
