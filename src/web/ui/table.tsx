/**
 * Many things of one kind, to sort, to tick and to go to. On a phone each row
 * is two or three lines. Take it from here and not from ui.tsx: it remembers its
 * order, so it needs the store, which the other controls do without.
 */

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import type { Look } from "../status.ts";
import { Choice } from "./menu.tsx";
import { useNarrow, useStored } from "../store.ts";
import { StatusDot } from "./status.tsx";
import "./table.css";

/** The first column is the link of its row, so there can't be a button in it. */
export interface Column<T> { id: string; label: string; cell(row: T): ReactNode; sort?(a: T, b: T): number; width?: string; /** Where it is on a phone. Without it, it isn't. */ phone?: "title" | "note" | "side" }
export interface TableProps<T> {
  label: string; rows: T[]; columns: Column<T>[]; keyOf(row: T): string; href(row: T): string; look?(row: T): Look;
  /** Keeps the order somebody picked under this name. */
  stored?: string;
  /** With it, rows have a box to tick. */
  picked?: ReadonlySet<string>; onPick?(keys: Set<string>): void; empty: ReactNode;
}

/** By which column, and whether from the end. */
export interface Order { by: string; down: boolean }

/** The rows in the order of a column. Without one, or with one that is gone, they stay as they came. */
export function sorted<T>(rows: readonly T[], columns: readonly Column<T>[], order: Order | null): T[] {
  const sort = order && columns.find((c) => c.id === order.by)?.sort;
  return sort ? rows.toSorted((a, b) => (order.down ? sort(b, a) : sort(a, b))) : [...rows];
}

/** What pressing a column's name does: sort by it, then the other way round, then as it was. */
export const nextOrder = (now: Order | null, by: string): Order | null => (now?.by !== by ? { by, down: false } : now.down ? null : { by, down: true });

/** The ticked ones after these were ticked, or no longer are. */
export function withPicked(picked: ReadonlySet<string>, keys: readonly string[], on: boolean): Set<string> {
  const next = new Set(picked);
  for (const key of keys) if (on) next.add(key); else next.delete(key);
  return next;
}

export function Table<T>({ label, rows, columns, keyOf, href, look, stored, picked, onPick, empty }: TableProps<T>): ReactNode {
  const kept = useStored<Order | null>(`table.${stored}`, null);
  const own = useState<Order | null>(null);
  const [order, setOrder] = stored ? kept : own;
  const narrow = useNarrow();
  if (!rows.length) return empty;
  const shown = sorted(rows, columns, order);
  const keys = shown.map(keyOf);
  const all = !!picked && keys.every((k) => picked.has(k));
  const some = !!picked && keys.some((k) => picked.has(k));

  /** The arrows go through the rows, and Space ticks the one the keyboard is at. Enter is the link's own. */
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const link = (e.target as Element).closest<HTMLElement>("a.table-open");
    if (!link || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const links = [...e.currentTarget.querySelectorAll<HTMLElement>("a.table-open")];
    const at = links.indexOf(link);
    if (e.key === "ArrowDown") links[Math.min(at + 1, links.length - 1)]!.focus();
    else if (e.key === "ArrowUp") links[Math.max(at - 1, 0)]!.focus();
    else if (e.key === "Home") links[0]!.focus();
    else if (e.key === "End") links.at(-1)!.focus();
    else if (e.key === " " && picked && onPick) onPick(withPicked(picked, [keys[at]!], !picked.has(keys[at]!)));
    else return;
    e.preventDefault();
  };
  /** All of a row leads to the thing, except what does something of its own. */
  const onRow = (e: MouseEvent<HTMLElement>) => {
    if ((e.target as Element).closest("a, button, input, label, .menu") || getSelection()?.toString()) return;
    e.currentTarget.querySelector<HTMLElement>("a.table-open")?.click();
  };

  // The roles are spelled out: on a phone the rows are laid out by CSS, and browsers then forget that this is a table.
  return (
    <>
    {narrow && columns.some(c => c.sort) && <div className="table-order">
      <Choice label={`Sort ${label}`} value={order && columns.some(c => c.id === order.by) ? order.by + (order.down ? "-" : "+") : ""}
        options={[{ value: "", label: "Sort by" }, ...columns.filter(c => c.sort).flatMap(c => [
          { value: c.id + "+", label: `${c.label} ↑` }, { value: c.id + "-", label: `${c.label} ↓` },
        ])]} onChange={v => setOrder(v ? { by: v.slice(0, -1), down: v.endsWith("-") } : null)} />
    </div>}
    <table className={`table ${picked ? "ticks" : ""}`} role="table" aria-label={label} onKeyDown={onKeyDown}>
      <colgroup>{picked && <col style={{ width: 34 }} />}{columns.map((c) => <col key={c.id} style={{ width: c.width }} />)}</colgroup>
      <thead role="rowgroup">
        <tr role="row">
          {picked && <th role="columnheader" className="table-tick"><input type="checkbox" aria-label="All of them" checked={all} ref={(el) => { if (el) el.indeterminate = some && !all; }} onChange={() => onPick?.(withPicked(picked, keys, !all))} /></th>}
          {columns.map((c) => {
            const mine = order?.by === c.id;
            return (
              <th key={c.id} role="columnheader" data-column={c.id} aria-sort={!c.sort ? undefined : !mine ? "none" : order.down ? "descending" : "ascending"}>
                {c.sort ? <button type="button" onClick={() => setOrder(nextOrder(order, c.id))}>{c.label}{mine && (order.down ? <ArrowDown /> : <ArrowUp />)}</button> : c.label}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {shown.map((row, i) => {
          const key = keys[i]!;
          const on = !!picked?.has(key);
          return (
            <tr key={key} role="row" data-key={key} aria-selected={picked ? on : undefined} onClick={onRow}>
              {picked && <td role="cell" className="table-tick"><input type="checkbox" aria-label={`Tick ${key}`} aria-labelledby={`row-${key}`} checked={on} onChange={() => onPick?.(withPicked(picked, [key], !on))} /></td>}
              {columns.map((c, n) => (
                <td key={c.id} role="cell" data-column={c.id} data-phone={c.phone ?? "none"}>
                  {n ? c.cell(row) : <a className="table-open" id={picked && `row-${key}`} href={href(row)}>{look && <StatusDot look={look(row)} />}<span>{c.cell(row)}</span></a>}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
    </>
  );
}
