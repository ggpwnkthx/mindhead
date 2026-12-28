/** Lists that open from a button or at the pointer. */

import { Check, type LucideIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { plural } from "../format.ts";
import { comboboxField, OptionGroup, Said } from "./combobox.tsx";
import { Pick } from "./controls.tsx";
import "./menu.css";

export type Item =
  | { label: string; note?: string; icon?: LucideIcon; keys?: string; checked?: boolean; danger?: boolean; disabled?: boolean; /** Not left out by a search. */ always?: boolean; close?: boolean; run(): void }
  | "line"
  | { title: string };

interface MenuProps {
  items: Item[];
  /** What opens it. */
  trigger(props: { onClick(e: { currentTarget: Element }): void; "aria-expanded": boolean; "aria-haspopup": "menu" | "dialog" }): ReactNode;
  /** Adds a box to search in. */
  search?: string;
  /** Stays open when something is picked, for lists with checks. */
  sticky?: boolean;
  empty?: string;
  align?: "start" | "end";
  onOpen?(): void;
}

export function Menu({ items, trigger, search, sticky, empty = "Nothing found", align = "start", onOpen }: MenuProps) {
  const [anchor, setAnchor] = useState<Element>();
  return (
    <>
      {trigger({ onClick: (e) => { if (anchor) setAnchor(undefined); else { setAnchor(e.currentTarget); onOpen?.(); } }, "aria-expanded": !!anchor, "aria-haspopup": search === undefined ? "menu" : "dialog" })}
      {anchor && <MenuList at={anchor} {...{ items, search, sticky, empty, align }} onClose={(refocus) => { setAnchor(undefined); if (refocus) (anchor as HTMLElement).focus?.(); }} />}
    </>
  );
}

export function MenuList({ at, items, search, sticky, empty, align = "start", onClose }: { at: Element | { x: number; y: number }; onClose(refocus: boolean): void } & Pick<MenuProps, "items" | "search" | "sticky" | "empty" | "align">) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (i: Item) => i !== "line" && "run" in i && (i.always || words.every((w) => `${i.label} ${i.note ?? ""}`.toLowerCase().includes(w)));
  // A heading stays with what is found below it.
  const under = (n: number) => { const next = items.findIndex((i, k) => k > n && i !== "line" && "title" in i); return items.slice(n + 1, next < 0 ? undefined : next); };
  const shown = words.length ? items.filter((i, n) => (i !== "line" && "title" in i ? under(n).some(hit) : hit(i))) : items;
  const pickable = shown.flatMap((i, n) => (i !== "line" && "run" in i && !i.disabled ? [n] : []));
  const [current, setCurrent] = useState<number>();
  const active = current !== undefined && pickable.includes(current) ? current : search !== undefined ? pickable[0] : undefined;

  useLayoutEffect(() => {
    const el = ref.current!;
    // In the top layer, above dialogs and never cut off, but still their child.
    el.showPopover();
    const box = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
    const { width, height } = el.getBoundingClientRect();
    const left = align === "end" ? box.right - width : box.left;
    const below = box.bottom + 4 + height <= innerHeight - 8;
    el.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
    el.style.top = `${below ? box.bottom + 4 : Math.max(8, box.top - height - 4)}px`;
    // Nothing can be focused before it is shown, so autoFocus comes too early for the box.
    (search === undefined ? el : el.querySelector("input")!).focus();
    const outside = (e: Event) => { if (!el.contains(e.target as Node) && !(at instanceof Element && at.contains(e.target as Node))) onClose(false); };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", outside);
    return () => { window.removeEventListener("pointerdown", outside, true); window.removeEventListener("blur", outside); };
  }, []);

  const pick = (n: number | undefined) => {
    const item = n === undefined ? undefined : shown[n];
    if (!item || item === "line" || !("run" in item) || item.disabled) return;
    if (!sticky || item.close) onClose(true);
    item.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const at = active === undefined ? -1 : pickable.indexOf(active);
    // With nothing marked yet, down starts at the first and up at the last.
    if (e.key === "ArrowDown") setCurrent(pickable[(at + 1) % pickable.length]);
    else if (e.key === "ArrowUp") setCurrent(pickable.at(at < 0 ? -1 : at - 1));
    // In a box to search in, these are for the caret.
    else if (e.key === "Home" && search === undefined) setCurrent(pickable[0]);
    else if (e.key === "End" && search === undefined) setCurrent(pickable.at(-1));
    else if (e.key === "Enter" || (e.key === " " && search === undefined)) pick(active);
    else if (e.key === "Escape" || e.key === "Tab") onClose(true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  useEffect(() => { if (active !== undefined) ref.current?.querySelector(`[data-n="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);

  // With a box to search in, it is a combobox with a list of options. Without one, the menu itself has the keyboard.
  const id = useId();
  const searched = search !== undefined;
  // By the place in all of them, so that the same row keeps its id while others are left out.
  const rowId = (n: number) => `${id}${items.indexOf(shown[n]!)}`;
  const chosen = active === undefined ? undefined : rowId(active);
  const rows: ReactNode[] = [];
  let group: { name: string; rows: ReactNode[] } | undefined;
  const end = () => { if (group) rows.push(<OptionGroup key={`g${rows.length}`} name={group.name}>{group.rows}</OptionGroup>); group = undefined; };
  shown.forEach((item, n) => {
    if (item === "line") { end(); rows.push(<hr key={n} aria-hidden="true" />); }
    else if ("title" in item) { end(); group = { name: item.title, rows: [] }; }
    else (group?.rows ?? rows).push(
      <button key={n} id={rowId(n)} type="button" role={searched ? "option" : item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-selected={searched ? active === n : undefined} aria-checked={item.checked} tabIndex={searched ? -1 : undefined} data-n={n} className={`${active === n ? "active" : ""} ${item.danger ? "danger" : ""}`} disabled={item.disabled} onPointerMove={() => active !== n && setCurrent(n)} onClick={() => pick(n)}>
        {item.icon && <item.icon />}
        <span><b>{item.label}</b>{item.note && <small>{item.note}</small>}</span>
        {item.checked && <Check className="check" />}
        {item.keys && <kbd>{item.keys}</kbd>}
      </button>,
    );
  });
  end();

  return (
    <div ref={ref} popover="manual" className="menu" role={searched ? "dialog" : "menu"} aria-label={search} aria-activedescendant={searched ? undefined : chosen} tabIndex={-1} onKeyDown={onKeyDown}>
      {searched && <input value={query} onChange={(e) => { setQuery(e.target.value); setCurrent(undefined); }} placeholder={search} aria-label={search} {...comboboxField(`${id}list`, chosen, pickable.length > 0)} />}
      {searched && <Said calm>{!words.length ? "" : pickable.length ? plural(pickable.length, "hit") : empty ?? "Nothing found"}</Said>}
      <div className="menu-items">
        {searched ? <div id={`${id}list`} role="listbox" aria-label={search}>{rows}</div> : rows}
        {!shown.length && <p>{empty}</p>}
      </div>
    </div>
  );
}

/** A choice that shows what is chosen: the look of a select, with room for explanations. */
export function Choice<T extends string>({ value, options, onChange, icon: Icon, label, search, className = "" }: { value: T; options: { value: T; label: string; note?: string; disabled?: boolean }[]; onChange(value: T): void; icon?: LucideIcon; label: string; search?: string; className?: string }) {
  return (
    <Menu
      search={search}
      items={options.map((o) => ({ label: o.label, note: o.note, disabled: o.disabled, checked: o.value === value, run: () => onChange(o.value) }))}
      trigger={(p) => <Pick icon={Icon} className={className} aria-label={label} data-tip={Icon ? label : undefined} {...p}>{options.find((o) => o.value === value)?.label ?? value}</Pick>}
    />
  );
}
