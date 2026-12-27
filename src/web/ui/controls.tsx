/** What one presses, switches and drags. */

import { ChevronDown, LoaderCircle, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { alongRow } from "./keys.ts";
import "./controls.css";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; kind?: "primary" | "plain" | "ghost" | "danger"; busy?: boolean; keys?: string };

/** While it is busy it can't be pressed, but it isn't `disabled`: that would take the keyboard away from it. */
export function Button({ icon: Icon, kind = "plain", busy, children, className = "", keys, disabled, onClick, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn ${kind} ${className}`} disabled={disabled && !busy} aria-disabled={busy || undefined} aria-busy={busy} onClick={busy ? (e) => e.preventDefault() : onClick} {...rest}>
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

export function Spinner({ children }: { children?: ReactNode }) {
  return <span className="spinner"><LoaderCircle className="spin" />{children}</span>;
}

/** A key, or several at once, written as `keyName` does. */
export const Kbd = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>;

/** The button of a menu that shows what is picked in it. */
export function Pick({ icon: Icon, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon }) {
  return <button type="button" className={`pick ${className}`} {...rest}>{Icon && <Icon />}<span>{children}</span><ChevronDown className="chev" /></button>;
}

/** One of a few. With `follow` it is a radio group to the keyboard: one stop for Tab, and the arrows pick. Without, they only go along, for where a pick takes the keyboard elsewhere. */
export function Segmented<T extends string>({ value, options, onChange, label, follow }: { value: T; options: { value: T; label: string; icon?: LucideIcon }[]; onChange(value: T): void; label: string; follow?: boolean }) {
  const pickAlong = (e: KeyboardEvent<HTMLElement>) => {
    alongRow(e, { upDown: true });
    const to = [...e.currentTarget.children].indexOf(document.activeElement!);
    // By where the keyboard went and not by `value`, which may be a keypress behind.
    if (to >= 0 && document.activeElement !== e.target) onChange(options[to]!.value);
  };
  return <div className="segmented" role="radiogroup" aria-label={label} onKeyDown={follow ? pickAlong : alongRow}>{options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={follow ? (o.value === value ? 0 : -1) : undefined} data-tip={o.icon ? o.label : undefined} aria-label={o.label} onClick={() => onChange(o.value)}>{o.icon ? <o.icon /> : o.label}</button>)}</div>;
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange(on: boolean): void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" disabled={disabled} onClick={() => onChange(!on)}><i /></button>;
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
