import type { ActivityReason } from "../../../shared/activity.ts";
import type { Workspace } from "../../../shared/types.ts";
import { useApp } from "../../store.ts";
import { Button, Notice } from "../../ui.tsx";

const faults = {
  "not-answering": "The workspace didn’t answer in time.",
  "old-supervisor": "This version of the workspace supervisor can’t give details about the steps.",
  limit: "Mindhead reached its reading limit before it found any steps.",
  error: "Mindhead couldn’t read the agent’s activity.",
};

export function ActivityNote({ w, why, retry, chat }: {
  w: Workspace; why: ActivityReason; retry(): void; chat?: boolean;
}) {
  const app = useApp();
  const quiet = chat ? "chat-partly" : "muted";
  if (w.state !== "running" || why === "not-running")
    return <p className={quiet}>{w.state === "unreachable" ? "It can't be reached right now" : "It isn't running"}, so this is only what Mindhead itself knows: what was said to it, and its last words of each turn.</p>;
  if (why === "harness") {
    const name = app.harnesses.find(h => h.id === w.harness)?.name ?? w.harness;
    return <p className={quiet}>Mindhead can’t read {name}’s steps. The terminal has the rest.</p>;
  }
  if (why === "nothing-yet") return <p className={quiet} role="status">No steps to show yet. Mindhead will keep checking.</p>;
  // What is shown below is then only what was said: say so, and keep it in the chat's column.
  const fault = <Notice tone="failed">{faults[why]} Until it can, this is only what was said to it, and its last words of each turn. <Button onClick={retry}>Try again</Button></Notice>;
  return chat ? <div className="chat-partly">{fault}</div> : fault;
}
