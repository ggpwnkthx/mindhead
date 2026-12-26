/** The controls everything else is made of. */

import { Check, ChevronDown, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import type { Status } from "./store.ts";
import "./ui/controls.css";
import "./ui/menu.css";
import "./ui/dialog.css";
import "./ui/form.css";
import "./ui/layout.css";
import "./ui/status.css";

export const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** Ctrl belongs to the terminal, so elsewhere than on a Mac Mindhead's own shortcuts are with Ctrl and Shift. */
export const isMod = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) => !e.altKey && (mac ? e.metaKey && !e.ctrlKey && !e.shiftKey : e.ctrlKey && e.shiftKey);
export const keyName = (key: string) => (mac ? `⌘${key}` : `Ctrl+Shift+${key}`);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; kind?: "primary" | "plain" | "ghost" | "danger"; busy?: boolean; keys?: string };

export function Button({ icon: Icon, kind = "plain", busy, children, className = "", keys, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn ${kind} ${className}`} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy ? <LoaderCircle className="spin" /> : Icon && <Icon />}
      {children}
      {keys && <kbd>{keys}</kbd>}
    </button>
  );
}

/** A button that shows its work is under way and can't be pressed again meanwhile. */
export function Act({ run, ...rest }: Omit<ButtonProps, "onClick"> & { run(): Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  return <Button {...rest} busy={busy} onClick={async () => { setBusy(true); try { await run(); } finally { if (alive.current) setBusy(false); } }} />;
}

export function IconButton({ icon: Icon, label, keys, active, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; keys?: string; active?: boolean }) {
  return <button type="button" className={`icon-btn ${className}`} aria-label={label} data-tip={keys ? `${label}  ${keys}` : label} aria-pressed={active} {...rest}><Icon /></button>;
}

export function StatusDot({ status }: { status: Status }) {
  return <span className={`status ${status}`} aria-hidden="true">{status === "building" && <LoaderCircle className="spin" />}</span>;
}

export function Spinner({ children }: { children?: ReactNode }) {
  return <span className="spinner"><LoaderCircle className="spin" />{children}</span>;
}

// ── Menus ────────────────────────────────────────────────────────────────

export type Item =
  | { label: string; note?: string; icon?: LucideIcon; keys?: string; checked?: boolean; danger?: boolean; disabled?: boolean; /** Not left out by a search. */ always?: boolean; run(): void }
  | "line"
  | { title: string };

interface MenuProps {
  items: Item[];
  /** What opens it. */
  trigger(props: { onClick(e: { currentTarget: Element }): void; "aria-expanded": boolean; "aria-haspopup": "menu" }): ReactNode;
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
      {trigger({ onClick: (e) => { if (anchor) setAnchor(undefined); else { setAnchor(e.currentTarget); onOpen?.(); } }, "aria-expanded": !!anchor, "aria-haspopup": "menu" })}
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
    if (!sticky) onClose(true);
    item.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const at = active === undefined ? -1 : pickable.indexOf(active);
    if (e.key === "ArrowDown") setCurrent(pickable[(at + 1) % pickable.length]);
    else if (e.key === "ArrowUp") setCurrent(pickable[(at - 1 + pickable.length) % pickable.length]);
    else if (e.key === "Enter" || (e.key === " " && search === undefined)) pick(active);
    else if (e.key === "Escape" || e.key === "Tab") onClose(true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  useEffect(() => { if (active !== undefined) ref.current?.querySelector(`[data-n="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);

  return (
    <div ref={ref} popover="manual" className="menu" role="menu" tabIndex={-1} onKeyDown={onKeyDown}>
      {search !== undefined && <input value={query} onChange={(e) => { setQuery(e.target.value); setCurrent(undefined); }} placeholder={search} aria-label={search} />}
      <div className="menu-items">
        {shown.map((item, n) =>
          item === "line" ? <hr key={n} /> : "title" in item ? <h4 key={n}>{item.title}</h4> : (
            <button key={n} type="button" role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked} data-n={n} className={`${active === n ? "active" : ""} ${item.danger ? "danger" : ""}`} disabled={item.disabled} onPointerMove={() => active !== n && setCurrent(n)} onClick={() => pick(n)}>
              {item.icon && <item.icon />}
              <span><b>{item.label}</b>{item.note && <small>{item.note}</small>}</span>
              {item.checked && <Check className="check" />}
              {item.keys && <kbd>{item.keys}</kbd>}
            </button>
          ))}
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
      trigger={(p) => <button type="button" className={`pick ${className}`} aria-label={label} data-tip={Icon ? label : undefined} {...p}>{Icon && <Icon />}<span>{options.find((o) => o.value === value)?.label ?? value}</span><ChevronDown className="chev" /></button>}
    />
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; icon?: LucideIcon }[]; onChange(value: T): void; label: string }) {
  return <div className="segmented" role="radiogroup" aria-label={label}>{options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} data-tip={o.icon ? o.label : undefined} aria-label={o.label} onClick={() => onChange(o.value)}>{o.icon ? <o.icon /> : o.label}</button>)}</div>;
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange(on: boolean): void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" disabled={disabled} onClick={() => onChange(!on)}><i /></button>;
}

// ── Dialogs ──────────────────────────────────────────────────────────────

export function Dialog({ title, onClose, children, footer, size = "" }: { title?: string; onClose(): void; children: ReactNode; footer?: ReactNode; size?: "" | "wide" | "top" }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before anything inside measures itself or asks for focus, which a closed dialog can't give.
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLElement>(".dialog-body :is(input:not([type=checkbox]), textarea, select), footer .btn:is(.primary, .danger)")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className={size} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}>
      {title && <header><h2>{title}</h2><IconButton icon={X} label="Close" onClick={onClose} /></header>}
      <div className="dialog-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>
  );
}

/** For what can't be taken back. */
export function Confirm({ title, children, action, danger, onClose, run }: { title: string; children: ReactNode; action: string; danger?: boolean; onClose(): void; run(): Promise<boolean> }) {
  return (
    <Dialog title={title} onClose={onClose} footer={<><Button kind="ghost" onClick={onClose}>Cancel</Button><Act kind={danger ? "danger" : "primary"} autoFocus run={async () => { if (await run()) onClose(); }}>{action}</Act></>}>
      {children}
    </Dialog>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

// ── Layout helpers ───────────────────────────────────────────────────────

export function Row({ label, note, children }: { label: string; note?: ReactNode; children: ReactNode }) {
  return <div className="set-row"><div><b>{label}</b>{note && <small>{note}</small>}</div><div className="set-control">{children}</div></div>;
}

/** The line between two areas, to drag. */
export function Resizer({ dir, onDrag, onEnd, label }: { dir: "row" | "column"; onDrag(px: number): void; onEnd?(): void; label: string }) {
  return (
    <div
      className={`resizer by-${dir}`} role="separator" aria-label={label} aria-orientation={dir === "row" ? "vertical" : "horizontal"} tabIndex={0}
      onKeyDown={(e) => { const step = { ArrowLeft: -16, ArrowUp: -16, ArrowRight: 16, ArrowDown: 16 }[e.key]; if (step) { e.preventDefault(); onDrag(step); onEnd?.(); } }}
      onPointerDown={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        document.body.classList.add("resizing");
        let last = dir === "row" ? e.clientX : e.clientY;
        const move = (m: PointerEvent) => { const at = dir === "row" ? m.clientX : m.clientY; onDrag(at - last); last = at; };
        const up = () => { document.body.classList.remove("resizing"); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); onEnd?.(); };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      }}
    />
  );
}

/** One tooltip for the whole page: anything with data-tip gets it. */
export function Tooltips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; up: boolean }>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let target: Element | null = null;
    const over = (e: Event) => {
      const el = (e.target as Element).closest?.("[data-tip]") ?? null;
      if (el === target) return;
      target = el;
      clearTimeout(timer);
      setTip(undefined);
      if (!el || (e.type === "focusin" && !el.matches(":focus-visible"))) return;
      timer = setTimeout(() => {
        const box = el.getBoundingClientRect();
        const text = el.getAttribute("data-tip");
        if (text && box.width) setTip({ text, x: Math.max(60, Math.min(box.left + box.width / 2, innerWidth - 60)), y: box.bottom + 34 > innerHeight ? box.top - 6 : box.bottom + 6, up: box.bottom + 34 > innerHeight });
      }, 450);
    };
    const hide = () => { clearTimeout(timer); target = null; setTip(undefined); };
    for (const type of ["pointerover", "focusin"]) document.addEventListener(type, over);
    for (const type of ["pointerdown", "keydown", "scroll"]) document.addEventListener(type, hide, true);
    return () => { for (const type of ["pointerover", "focusin"]) document.removeEventListener(type, over); for (const type of ["pointerdown", "keydown", "scroll"]) document.removeEventListener(type, hide, true); };
  }, []);
  return tip ? <div className={`tip ${tip.up ? "up" : ""}`} role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div> : null;
}

export function copy(text: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  // Over plain HTTP from another machine, browsers only have the old way.
  const before = document.activeElement as HTMLElement | null;
  const area = Object.assign(document.createElement("textarea"), { value: text });
  area.style.cssText = "position:fixed;opacity:0";
  (document.querySelector("dialog[open]") ?? document.body).append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  before?.focus();
  return ok ? Promise.resolve() : Promise.reject(new Error("The browser doesn't let Mindhead copy"));
}
