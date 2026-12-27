import { nowLines, nowOf } from "../../shared/now.ts";
import type { Workspace } from "../../shared/types.ts";
import { useClock } from "../store.ts";
import "./right-now.css";

/** What a running agent is doing, one fact per line; the same lines as on the command line. The times go on by themselves. Nothing for one that doesn't run. */
export function RightNow({ w, waitingForAnswer }: { w: Workspace | undefined; waitingForAnswer?: boolean }) {
  useClock(5000);
  const now = nowOf(w, Date.now());
  const lines = nowLines(waitingForAnswer && w?.state === "running" ? { ...now, status: "Waiting for an answer" } : now);
  return lines.length > 0 ? <div className="right-now">
    <h4>What is it doing?</h4>
    <ul aria-label="What is it doing?">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
  </div> : null;
}
