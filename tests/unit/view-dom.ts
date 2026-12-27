import { Window as DOMWindow } from "happy-dom";
import { act, type ReactNode } from "react";

export async function withView(view: ReactNode, check: (host: HTMLElement, win: Window & typeof globalThis) => Promise<void>) {
  const dom = new DOMWindow({ settings: { disableJavaScriptEvaluation: true } });
  const win = dom as unknown as Window & typeof globalThis;
  const globals = {
    window: win, document: win.document, matchMedia: win.matchMedia.bind(win),
    ResizeObserver: win.ResizeObserver, IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  const host = win.document.body.appendChild(win.document.createElement("div"));
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(host);
  try {
    await act(() => root.render(view));
    await check(host, win);
  } finally {
    await act(() => root.unmount());
    await dom.happyDOM.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

export function button(inView: ParentNode, label: string) {
  const found = [...inView.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === label);
  if (!found) throw new Error(`No button named "${label}"`);
  return found;
}
