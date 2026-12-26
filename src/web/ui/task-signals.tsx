import { plural } from "../format.ts";
import { Badge } from "../ui.tsx";
import "./task-signals.css";

export function SignalBadge({ lines }: { lines: string[] }) {
  return lines.length > 0 ? <Badge tip={lines.join("\n")}>{plural(lines.length, "signal")}</Badge> : null;
}

export function SignalList({ lines }: { lines: string[] }) {
  return lines.length > 0 ? <ul className="signal-list" aria-label="Task signals">
    {lines.map((line) => <li key={line}>{line}</li>)}
  </ul> : null;
}
