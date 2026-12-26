/** Choosing an element with the mouse or the arrow keys. The page notices nothing of it: no click, no key, no styles. */

/** Everything that a click is made of, and what a page could do something on. */
const SWALLOWED = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "touchstart", "touchend", "dragstart"];

export class Picker {
  private readonly frame = part({ border: "2px solid #3b82f6", background: "rgba(59,130,246,.15)", "box-sizing": "border-box", "border-radius": "2px" });
  private readonly label = part({ background: "#1d4ed8", color: "#fff", font: "12px/18px ui-monospace, monospace", padding: "0 6px", "border-radius": "3px", "white-space": "nowrap", "max-width": "90vw", overflow: "hidden", "text-overflow": "ellipsis" });
  private at?: Element;
  /** What the mouse is on. The arrow keys lead away from it, until it is on something else. */
  private mouse?: Element;
  /** The way back down, after the arrow key up. */
  private below: Element[] = [];
  private done?: (el?: Element) => void;
  private drawing = 0;

  /** What it draws, which doesn't belong on a picture. */
  readonly parts = [this.frame, this.label];

  /** Nothing when the person changes their mind. One at a time: another call ends the first. */
  pick(): Promise<Element | undefined> {
    this.cancel();
    addEventListener("pointermove", this.move, true);
    for (const name of SWALLOWED) addEventListener(name, this.press, { capture: true, passive: false });
    addEventListener("keydown", this.key, true);
    addEventListener("keyup", swallow, true);
    addEventListener("keypress", swallow, true);
    this.at = this.mouse = undefined;
    this.below = [];
    // Keys go to whoever has the focus, which is the button in the window that began this.
    window.focus();
    const draw = () => { this.draw(); this.drawing = requestAnimationFrame(draw); };
    this.drawing = requestAnimationFrame(draw);
    return new Promise((done) => { this.done = done; });
  }

  cancel(): void {
    this.finish();
  }

  private finish(el?: Element): void {
    const { done } = this;
    if (!done) return;
    this.done = undefined;
    cancelAnimationFrame(this.drawing);
    for (const p of this.parts) p.remove();
    removeEventListener("pointermove", this.move, true);
    removeEventListener("keydown", this.key, true);
    const quiet = () => {
      removeEventListener("keyup", swallow, true);
      removeEventListener("keypress", swallow, true);
      if (!this.done) for (const name of SWALLOWED) removeEventListener(name, this.press, true);
    };
    // The rest of the click, or of the key, comes after the choice.
    if (el) setTimeout(quiet, 400);
    else setTimeout(quiet, 100);
    done(el);
  }

  private readonly move = (e: PointerEvent) => {
    const el = under(e.clientX, e.clientY);
    if (el && el !== this.mouse) { this.at = this.mouse = el; this.below = []; }
  };

  private readonly press = (raw: Event) => {
    swallow(raw);
    // The first of a click's events: some elements never get to the last one, like a button that is turned off.
    if (raw.type !== "pointerdown" || !this.done) return;
    const e = raw as PointerEvent;
    const now = under(e.clientX, e.clientY);
    const el = now && now === this.mouse ? this.at : now;
    if (e.button === 0 && el) this.finish(el);
  };

  private readonly key = (e: KeyboardEvent) => {
    if (e.key === "Escape") { swallow(e); return this.finish(); }
    if (e.key === "Enter") { swallow(e); if (this.at) this.finish(this.at); return; }
    if (!e.key.startsWith("Arrow")) return;
    swallow(e);
    const el = this.at;
    if (!el) { this.at = document.body; return; }
    const go = (next: Element | null | undefined, below: Element[] = []) => { if (next && !this.parts.includes(next as HTMLElement)) { this.at = next; this.below = below; next.scrollIntoView?.({ block: "nearest", inline: "nearest" }); } };
    const root = el.getRootNode();
    if (e.key === "ArrowUp") go(el.parentElement ?? (root instanceof ShadowRoot ? root.host : undefined), [el, ...this.below]);
    if (e.key === "ArrowDown") go(this.below[0] ?? el.shadowRoot?.firstElementChild ?? el.firstElementChild, this.below.slice(1));
    if (e.key === "ArrowLeft") go(el.previousElementSibling);
    if (e.key === "ArrowRight") go(el.nextElementSibling);
  };

  /** Each frame, since the page may move under the mouse. */
  private draw(): void {
    const el = this.at;
    if (!el?.isConnected) { for (const p of this.parts) p.remove(); return; }
    for (const p of this.parts) if (!p.isConnected) {
      document.documentElement.append(p);
      // Above a dialog of the page, too.
      try { p.popover = "manual"; p.showPopover(); } catch { /* an older browser */ }
    }
    const box = el.getBoundingClientRect();
    const px = (n: number) => `${Math.round(n)}px`;
    put(this.frame, { left: px(box.x), top: px(box.y), width: px(box.width), height: px(box.height) });
    const text = `${el.localName}${el.id ? `#${el.id}` : ""}  ${Math.round(box.width)} × ${Math.round(box.height)}`;
    if (this.label.textContent !== text) this.label.textContent = text;
    const over = box.y >= 22;
    put(this.label, { left: px(Math.max(0, Math.min(box.x, innerWidth - this.label.offsetWidth))), top: px(over ? box.y - 21 : Math.min(Math.max(0, box.bottom + 3), innerHeight - 20)) });
  }
}

function swallow(e: Event): void {
  if (e.cancelable) e.preventDefault();
  e.stopImmediatePropagation();
}

/** The element at a point, inside shadow roots as well. */
function under(x: number, y: number): Element | undefined {
  let el = document.elementFromPoint(x, y);
  for (let inner; el?.shadowRoot && (inner = el.shadowRoot.elementFromPoint(x, y)) && inner !== el; ) el = inner;
  return el ?? undefined;
}

/** Styles are set one by one, which a policy against inline styles doesn't mind, and win against the page's. */
function put(el: HTMLElement, styles: Record<string, string>): void {
  for (const [name, value] of Object.entries(styles)) if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value, "important");
}

function part(styles: Record<string, string>): HTMLElement {
  const el = document.createElement("div");
  put(el, { all: "initial", position: "fixed", display: "block", margin: "0", inset: "auto", "pointer-events": "none", "z-index": "2147483647", ...styles });
  el.setAttribute("aria-hidden", "true");
  return el;
}
