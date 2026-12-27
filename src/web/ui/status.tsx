/** The signs for a state. What gets which is in ../status.ts; here they are only drawn. */

import { GitMerge, GitPullRequest, GitPullRequestClosed, Pin } from "lucide-react";
import type { ReactNode } from "react";
import { pullLook, type Look, type Tone } from "../status.ts";
import "./status.css";

/** Each has a shape of its own, so that they can be told apart without their colours. */
const SIGN: Record<Tone, ReactNode> = {
  working: <><circle className="line rest" cx="7" cy="7" r="4.75" strokeWidth="2" /><path className="line turn" d="M7 2.25A4.75 4.75 0 0 1 11.75 7" strokeWidth="2" /></>,
  needs: <><circle className="halo" cx="7" cy="7" r="7" /><circle className="full" cx="7" cy="7" r="5" /><path className="cut" d="M7 4.3v3.1M7 9.6v.01" strokeWidth="1.5" /></>,
  held: <><circle className="line" cx="7" cy="7" r="5.25" strokeWidth="1.3" /><path className="line" d="M5.7 5.2v3.6M8.3 5.2v3.6" strokeWidth="1.4" /></>,
  next: <circle className="line" cx="7" cy="7" r="4.75" strokeWidth="1.3" strokeDasharray="1.9 1.83" />,
  done: <><circle className="full" cx="7" cy="7" r="5.5" /><path className="cut" d="M4.6 7.2l1.7 1.7 3.1-3.4" strokeWidth="1.5" /></>,
  ready: <circle className="line" cx="7" cy="7" r="3.75" strokeWidth="1.6" />,
  stopped: <rect className="line" x="3.4" y="3.4" width="7.2" height="7.2" rx="1.6" strokeWidth="1.4" />,
  failed: <><rect className="full" x="1.7" y="1.7" width="10.6" height="10.6" rx="2.6" /><path className="cut" d="M4.9 4.9l4.2 4.2M9.1 4.9L4.9 9.1" strokeWidth="1.5" /></>,
  unknown: <><circle className="line" cx="7" cy="7" r="5.75" strokeWidth="1.1" /><path className="line" d="M5.5 5.7A1.5 1.5 0 1 1 7.6 7C7.1 7.25 7 7.5 7 7.9M7 9.9v.01" strokeWidth="1.2" /></>,
};

/** The sign alone, at any size, also inside of another SVG (with x and y). */
export function StatusSign({ tone, size = 14, x, y }: { tone: Tone; size?: number; x?: number; y?: number }) {
  return <svg className="sign" data-tone={tone} width={size} height={size} x={x} y={y} viewBox="0 0 14 14" aria-hidden="true">{SIGN[tone]}</svg>;
}

/** Beside a name, in a list or a heading. `quiet` is for when its words stand next to it anyway. */
export function StatusDot({ look, quiet }: { look: Look; quiet?: boolean }) {
  return <span className="status" {...(quiet ? { "aria-hidden": true } : { role: "img", "aria-label": look.label })}><StatusSign tone={look.tone} /></span>;
}

/** Larger, at the head of something that is about this state. */
export function StatusIcon({ look, size = 20 }: { look: Look; size?: number }) {
  return <span className="status" role="img" aria-label={look.label} style={{ width: size, height: size }}><StatusSign tone={look.tone} size={size} /></span>;
}

/** With its words, where there is no other text that says it. `children` say it better than the usual ones. */
export function StatusBadge({ look, children }: { look: Look; children?: ReactNode }) {
  return <span className="badge" data-tone={look.tone}><StatusSign tone={look.tone} size={12} />{children ?? look.label}</span>;
}

/** By the name of an agent that is pinned. */
export const PinMark = () => <Pin className="pinned" role="img" aria-label="Pinned" />;

/** A pull request has a sign that everybody knows. Its shape says the state, and the colour is that of its tone. */
export function PullIcon({ pr }: { pr: { number: number; state: string } }) {
  const { tone, label } = pullLook(pr);
  const Icon = tone === "done" ? GitMerge : tone === "stopped" ? GitPullRequestClosed : GitPullRequest;
  return <Icon className="pull" data-tone={tone} role="img" aria-label={`Pull request ${pr.number}, ${label.toLowerCase()}`} />;
}
