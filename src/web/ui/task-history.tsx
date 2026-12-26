import { historyLines } from "../../shared/history.ts";
import type { Task } from "../../shared/types.ts";
import { useApp, useClock } from "../store.ts";
import { Section } from "../ui.tsx";
import "./task-history.css";

/** What happened to a task, in a fold that starts out closed; the same lines as on the command line. Nothing for a task of which nothing was written down. */
export function TaskHistory({ task }: { task: Task }) {
  const n = task.history?.length ?? 0;
  return n > 0 ? <div className="task-history">
    <Section title="History" side={<span className="muted">{n}</span>} folded><HistoryList task={task} /></Section>
  </div> : null;
}

/** An entry per line, the oldest first. The times go on by themselves. */
export function HistoryList({ task }: { task: Task }) {
  useClock();
  const { hosts } = useApp();
  const lines = historyLines(task, { hostName: (id) => hosts.find((h) => h.id === id)?.name, now: Date.now() });
  return <ol aria-label={`History of ${task.name}`}>{lines.map((line, i) => <li key={i}>{line}</li>)}</ol>;
}
