/**
 * A list that is worked with the arrows while the keyboard stays where it is, mostly a box
 * to type in: what a screen reader needs to follow that, the ARIA combobox pattern.
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import "./combobox.css";

/** For the box: that there is a list, whether there is anything in it, and which row Enter would take. */
export const comboboxField = (list: string, chosen: string | undefined, open: boolean) =>
  ({ role: "combobox", "aria-expanded": open, "aria-controls": list, "aria-activedescendant": chosen, "aria-autocomplete": "list" }) as const;

/**
 * A box with its rows of hits. `list` is the list's id. A row is told apart by
 * `rows`: by a name, or by the thing itself. So another row in the same place
 * gets another id, and is read out. `keyOf` can name the same row in a new answer.
 * With `none`, no row is chosen until an arrow is pressed.
 */
export function useCombobox<T extends string | object>(list: string, rows: T[], { first, none, keyOf }: { first?: string; none?: boolean; keyOf?(row: T): string } = {}) {
  const [selected, select] = useState<string | T | undefined>(first);
  const keys = rows.map((row) => keyOf?.(row) ?? row);
  const at = selected === undefined ? -1 : keys.indexOf(selected);
  // If two rows have the same name, only the exact row can keep the choice.
  const picked = selected !== undefined && at >= 0 && at === keys.lastIndexOf(selected) ? at : rows.findIndex((row) => row === selected);
  /** `among` is for a row that is only there from the next time on. */
  const setAt = (i?: number, among?: T[]) => {
    const all = among?.map((row) => keyOf?.(row) ?? row) ?? keys;
    const key = i === undefined ? undefined : all[i];
    select(i !== undefined && key !== undefined && all.indexOf(key) !== all.lastIndexOf(key) ? (among ?? rows)[i] : key);
  };
  if (!none && selected !== undefined && picked < 0) select(undefined);
  const numbers = useRef({ of: new WeakMap<object, number>(), last: 0 });
  const ids = rows.map((row) => {
    if (typeof row === "string") return `${list}-${row.replace(/\s+/g, "_")}`;
    const { of } = numbers.current;
    if (!of.has(row)) of.set(row, ++numbers.current.last);
    return `${list}-${of.get(row)}`;
  });
  const chosen = none || !rows.length ? -1 : Math.max(0, picked);
  return {
    chosen, setAt,
    field: comboboxField(list, ids[chosen], rows.length > 0),
    list: { id: list, role: "listbox" },
    option: (i: number) => ({
      id: ids[i], type: "button" as const, role: "option", tabIndex: -1, "aria-selected": i === chosen, className: i === chosen ? "active" : "",
      ref: (el: HTMLElement | null) => { if (i === chosen) el?.scrollIntoView({ block: "nearest" }); },
      onPointerMove: () => { if (i !== chosen) setAt(i); },
    }),
    /** Arrows go around the rows and Enter picks the chosen one. True if the key was for the list. */
    onKeyDown(e: KeyboardEvent, pick: (i: number) => void): boolean {
      if (!rows.length) return false;
      if (e.key === "ArrowDown") setAt((chosen + 1) % rows.length);
      else if (e.key === "ArrowUp") setAt(((chosen < 0 ? 0 : chosen) - 1 + rows.length) % rows.length);
      else if (e.key === "Enter") { if (chosen >= 0) pick(chosen); }
      else return false;
      e.preventDefault();
      return true;
    },
  };
}

/** Rows under a heading, which names them. `side` stands beside the name and is no part of it; `note` says more about them. */
export function OptionGroup({ name, side, note, children }: { name: string; side?: ReactNode; note?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}name`} aria-describedby={note ? `${id}note` : undefined}>
      <h4 role="presentation"><span id={`${id}name`}>{name}</span>{side}</h4>
      {children}
      {note && <div id={`${id}note`}>{note}</div>}
    </div>
  );
}

/** How long nothing must change before a count that follows typing is said. */
export const SAID_AFTER = 500;

/**
 * Says to a screen reader what changed, when it is quiet. It has to be there before there is
 * something to say. With `calm`, for what follows typing: it is said once the typing pauses,
 * after the chosen row and not for every letter on the way.
 */
export function Said({ children, calm }: { children: string; calm?: boolean }) {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    if (!calm) return;
    if (!children) return setSettled("");
    const timer = setTimeout(() => setSettled(children), SAID_AFTER);
    return () => clearTimeout(timer);
  }, [calm, children]);
  return <div className="said" role="status" aria-live="polite">{calm ? (children ? settled : "") : children}</div>;
}
