/** What stands in front of everything else until it is answered. */

import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Act, Button, IconButton } from "./controls.tsx";
import "./dialog.css";

export function Dialog({ title, label, onClose, children, footer, size = "" }: { title?: string; /** Its name, where no title shows. */ label?: string; onClose(): void; children: ReactNode; footer?: ReactNode; size?: "" | "wide" | "top" | "full" }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before anything inside measures itself or asks for focus, which a closed dialog can't give.
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    // On a phone a field would bring up the keyboard over what there is to read. Without a title there is only a box to type in.
    const heading = matchMedia("(max-width: 760px)").matches && el.querySelector<HTMLElement>("header > h2");
    if (heading) heading.focus();
    else el.querySelector<HTMLElement>(".dialog-body :is(input:not([type=checkbox]), textarea, select), footer .btn:is(.primary, .danger)")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className={size} aria-label={title ?? label} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}>
      {title && <header><h2 tabIndex={-1}>{title}</h2><IconButton icon={X} label="Close" onClick={onClose} /></header>}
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
