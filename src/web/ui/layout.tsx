/** What pages and panels are laid out with. */

import { ChevronDown, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { Component, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { Look, Tone } from "../status.ts";
import { Button, Spinner } from "./controls.tsx";
import { alongRow } from "./keys.ts";
import { StatusDot } from "./status.tsx";
import "./layout.css";

// ── The three levels: Mindhead, a project, an agent ──────────────────────

/**
 * The bar at the top of every page. It reads the same on each level: the way
 * back, what this belongs to, its state, its name, a word about it, and at the
 * right what can be done.
 */
export function Header({ back, up, look, title, tip, note, children }: { /** On a phone, where the list isn't beside it. */ back?: { href: string; label: string }; up?: { href: string; label: string }; look?: Look; title: string; tip?: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="head">
      {back && <a className="icon-btn" href={back.href} aria-label={back.label}><ChevronLeft /></a>}
      {up && <><a className="head-up" href={up.href}>{up.label}</a><ChevronRight className="head-sep" aria-hidden="true" /></>}
      {look && <StatusDot look={look} />}
      <h1 title={tip}>{title}</h1>
      {note && <span className="head-note">{note}</span>}
      <span className="grow" />
      {children}
    </header>
  );
}

/** A page: its header, and below it whatever fills the rest. */
export function Level({ header, children, className = "" }: { header: ReactNode; children: ReactNode; className?: string }) {
  return <main className={`level ${className}`}>{header}<div className="level-body" data-part="content">{children}</div></main>;
}

/** Something to read or to go through from top to bottom, in a column that isn't too wide. */
export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className="page"><div className={`page-in ${wide ? "wide-page" : ""}`}>{children}</div></div>;
}

/** The top of a page's text: what it is, what can be added, and a sentence or two. */
export function PageHead({ title, actions, children }: { title: string; actions?: ReactNode; children?: ReactNode }) {
  return <><header className="page-head"><h1>{title}</h1>{actions}</header>{children && <p className="lead">{children}</p>}</>;
}

/** Above what it acts on: names at the left, buttons at the right. With `onSubmit` it is a form. */
export function Toolbar({ children, onSubmit }: { children: ReactNode; onSubmit?(e: FormEvent<HTMLFormElement>): void }) {
  return onSubmit ? <form className="toolbar" onSubmit={onSubmit}>{children}</form> : <div className="toolbar">{children}</div>;
}

export interface TabItem<T extends string> { value: T; label: string; icon?: LucideIcon; count?: number; /** For the count, when it is one to look at. */ tone?: Tone; /** Goes to an address, instead of `onChange`. */ href?: string }

/** One of several views of the same thing. Along links the arrows only move the keyboard, and Enter opens one. */
export function Tabs<T extends string>({ value, items, onChange, label }: { value: T; items: TabItem<T>[]; onChange?(value: T): void; label: string }) {
  const inside = (t: TabItem<T>) => <>{t.icon && <t.icon />}{t.label}{!!t.count && <small data-tone={t.tone}>{t.count}</small>}</>;
  if (items.every((t) => t.href)) return <nav className="tab-row" aria-label={label} data-part="tabs" onKeyDown={alongRow}>{items.map((t) => <a key={t.value} href={t.href} aria-current={t.value === value ? "page" : undefined}>{inside(t)}</a>)}</nav>;
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = items.findIndex((t) => t.value === value);
    const to = { ArrowRight: (at + 1) % items.length, ArrowLeft: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    (e.currentTarget.children[to] as HTMLElement).focus();
    onChange?.(items[to]!.value);
  };
  return <div className="tab-row" role="tablist" aria-label={label} onKeyDown={keys}>{items.map((t) => <button key={t.value} type="button" role="tab" aria-selected={t.value === value} tabIndex={t.value === value ? 0 : -1} onClick={() => onChange?.(t.value)}>{inside(t)}</button>)}</div>;
}

// ── Parts of a page or a panel ───────────────────────────────────────────

/** A part of a panel that can be folded away. */
export function Section({ title, side, children, folded }: { title: string; side?: ReactNode; children: ReactNode; folded?: boolean }) {
  const [open, setOpen] = useState(!folded);
  return (
    <section className="section">
      <div className="section-title"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronDown /> : <ChevronRight />}{title}</button>{side}</div>
      {open && children}
    </section>
  );
}

/** A thing of its own on a page, with what can be done with it at the right of its name. */
export function Card({ look, title, note, actions, children, className = "" }: { look?: Look; title?: string; note?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title !== undefined && <header>{look && <StatusDot look={look} />}<h2>{title}</h2><span className="muted grow">{note}</span>{actions}</header>}
      {children}
    </section>
  );
}

/** Rows with a line between them. */
export const List = ({ children }: { children: ReactNode }) => <ul className="list">{children}</ul>;

/** One line of a list: a state or an icon, a name, what there is to say, and numbers or buttons at the right. All of it is the link. */
export function ListRow({ look, icon: Icon, title, note, side, href, onClick, tip, indent = 0 }: { look?: Look; icon?: LucideIcon; title: string; /** How far in, for one that belongs to the row above. */ indent?: number; note?: ReactNode; side?: ReactNode; href?: string; onClick?(): void; tip?: string }) {
  const inside = <>{look && <StatusDot look={look} />}{Icon && <Icon />}<b>{title}</b><span className="list-note">{note}</span></>;
  // Buttons can't be inside of a link, so what is at the right is only part of it when nothing in it can be pressed.
  return <li style={indent ? { paddingLeft: indent * 22 } : undefined}>{href ? <a className="list-row" href={href} title={tip}>{inside}{side}</a> : onClick ? <button type="button" className="list-row" title={tip} onClick={onClick}>{inside}{side}</button> : <div className="list-row" title={tip}>{inside}{side}</div>}</li>;
}

/** Nothing is here: what would be, and the way to it. It fills the room there is. */
export function Empty({ icon: Icon, title, children, action }: { icon?: LucideIcon; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return <div className="fill center"><div className="empty">{Icon && <Icon />}{title && <h3>{title}</h3>}{typeof children === "string" ? <p>{children}</p> : children}{action}</div></div>;
}

/** The same in one line, for a part of a panel or a list. */
export const Hint = ({ children, small }: { children: ReactNode; small?: boolean }) => <p className={`hint ${small ? "small" : ""}`}>{children}</p>;

/** While something is read that fills the room. */
export const Loading = ({ children }: { children?: ReactNode }) => <div className="fill center"><Spinner>{children}</Spinner></div>;

// ── Something to know, or to answer ──────────────────────────────────────

/** Across a page or as a block of its own: something about all of it that wants an answer (needs), went wrong (failed), or is good to know. */
export function Banner({ tone, icon: Icon, look, href, actions, children }: { tone?: "needs" | "failed"; icon?: LucideIcon; look?: Look; href?: string; actions?: ReactNode; children: ReactNode }) {
  const inside = <>{look ? <StatusDot look={look} /> : Icon && <Icon />}<div className="grow">{children}</div>{actions}</>;
  return href ? <a className="banner" data-tone={tone} href={href}>{inside}</a> : <div className="banner" data-tone={tone}>{inside}</div>;
}

/** In a form or on a card, next to what it is about. */
export function Notice({ tone = "needs", children }: { tone?: "needs" | "failed"; children: ReactNode }) {
  return <div className="notice" data-tone={tone} role={tone === "failed" ? "alert" : undefined}>{children}</div>;
}

/** A word or a number about something, that isn't a state. For a state there is StatusBadge. */
export const Badge = ({ children, tip }: { children: ReactNode; tip?: string }) => <span className="badge" data-tip={tip}>{children}</span>;

/** How many. `hollow` when they are on hold. */
export const Count = ({ n, label, tip, hollow }: { n: number; label: string; tip?: string; hollow?: boolean }) => <span className={`count ${hollow ? "hollow" : ""}`} data-tip={tip} aria-label={label}>{n}</span>;

/** Keeps what goes wrong in one view from taking the whole window with it. */
export class Guard extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  override render() {
    if (!this.state.error) return this.props.children;
    return <Empty title="This can't be shown" action={<Button onClick={() => this.setState({ error: undefined })}>Try again</Button>}>{this.state.error.message}</Empty>;
  }
}
