/** Asking for things: a field with its label above, a row with its control at the right, and rows under a heading. */

import type { ReactNode } from "react";
import "./form.css";

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

/** One setting: what it is, a few words about it, and the control. Saved as soon as it is changed. */
export function Row({ label, note, children }: { label: string; note?: ReactNode; children: ReactNode }) {
  return <div className="set-row"><div><b>{label}</b>{note && <small>{note}</small>}</div><div className="set-control">{children}</div></div>;
}

/** Rows that belong together, under a heading. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="set">{title && <h2>{title}</h2>}{children}</section>;
}
