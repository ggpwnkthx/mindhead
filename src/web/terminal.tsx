/** One terminal, as the browser shows it. The real one is in the workspace. */

import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebglAddon } from "@xterm/addon-webgl";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState } from "react";
import type { SearchHit } from "../shared/types.ts";
import { toBase64 } from "./base64.ts";
import { followLink } from "./ports.tsx";
import { attempt, getToken, rpc, socketUrl, usePrefs } from "./store.ts";
import { Spinner } from "./ui.tsx";
import "./terminal.css";

// Dark in both themes: that's what the programs in it draw for.
const THEME = {
  background: "#101417", scrollbarSliderBackground: "rgba(196,219,235,.12)", scrollbarSliderHoverBackground: "rgba(196,219,235,.25)", scrollbarSliderActiveBackground: "rgba(196,219,235,.3)", foreground: "#dde4e8", cursor: "#dde4e8", cursorAccent: "#101417", selectionBackground: "#34556e",
  black: "#1f262b", red: "#f07f76", green: "#5fc28a", yellow: "#f0b84a", blue: "#6cb2eb", magenta: "#d79bd8", cyan: "#62c5c5", white: "#c6d0d6",
  brightBlack: "#74828c", brightRed: "#ff9d95", brightGreen: "#86dca8", brightYellow: "#ffd17a", brightBlue: "#97cdf7", brightMagenta: "#e9b9ea", brightCyan: "#8fdede", brightWhite: "#f4f7f9",
};
const FONT = 'ui-monospace, "SF Mono", Menlo, "Cascadia Mono", "JetBrains Mono", "DejaVu Sans Mono", "Liberation Mono", monospace';

// Where a search found something, in the terminal's own dark colours.
const FOUND = { matchBackground: "#2c4a63", matchBorder: "#34556e", matchOverviewRuler: "#34556e", activeMatchBackground: "#7a5a14", activeMatchBorder: "#f0b84a", activeMatchColorOverviewRuler: "#f0b84a" };

const KEYS: [string, string][] = [["Esc", "\x1b"], ["Tab", "\t"], ["^C", "\x03"], ["↑", "\x1b[A"], ["↓", "\x1b[B"], ["←", "\x1b[D"], ["→", "\x1b[C"], ["⏎", "\r"]];

export function TerminalPane({ workspace, terminal, shown, focus, onFocus }: { workspace: string; terminal: string; /** In front in its group. */ shown: boolean; focus: boolean; onFocus(): void }) {
  const { terminalSize } = usePrefs();
  const holder = useRef<HTMLDivElement>(null);
  const term = useRef<Terminal>(undefined);
  const search = useRef<SearchAddon>(undefined);
  const send = useRef<(data: string) => void>(() => {});
  const refit = useRef<() => void>(() => {});
  const [state, setState] = useState<"opening" | "open" | "lost">("opening");
  const [dropping, setDropping] = useState(false);

  useEffect(() => {
    const t = new Terminal({ theme: THEME, fontFamily: FONT, fontSize: terminalSize, lineHeight: 1.2, scrollback: 5000, allowProposedApi: true, macOptionIsMeta: true, cursorBlink: false });
    term.current = t;
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.loadAddon(new WebLinksAddon((_, link) => followLink(workspace, link)));
    const finder = new SearchAddon();
    t.loadAddon(finder);
    search.current = finder;
    // The supervisor's own copy of the screen answers what programs ask
    // their terminal. If every browser did too, they'd get it twice.
    for (const id of [{ final: "c" }, { prefix: ">", final: "c" }, { prefix: "=", final: "c" }, { final: "n" }, { prefix: "?", final: "n" }, { prefix: ">", final: "q" }, { intermediates: "$", final: "p" }, { prefix: "?", intermediates: "$", final: "p" }]) t.parser.registerCsiHandler(id, () => true);
    for (const code of [10, 11, 12]) t.parser.registerOscHandler(code, (data) => data === "?");
    t.parser.registerDcsHandler({ intermediates: "$", final: "q" }, () => true);
    // Mindhead's own shortcuts go past the terminal, to the window.
    t.attachCustomKeyEventHandler((e) => !(e.type === "keydown" && (e as KeyboardEvent & { mindhead?: boolean }).mindhead));
    t.open(holder.current!);
    try {
      const gl = new WebglAddon();
      gl.onContextLoss(() => gl.dispose());
      t.loadAddon(gl);
    } catch { /* the plain renderer does it too */ }

    let socket: WebSocket | undefined;
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const encoder = new TextEncoder();
    const resize = () => {
      if (!holder.current?.offsetWidth) return;
      fit.fit();
      if (socket?.readyState === 1) socket.send(JSON.stringify({ cols: t.cols, rows: t.rows }));
    };
    refit.current = resize;
    const open = () => {
      const s = new WebSocket(socketUrl(`/ws/terminal?workspace=${workspace}&terminal=${terminal}`), ["mindhead", getToken()]);
      s.binaryType = "arraybuffer";
      socket = s;
      s.onmessage = ({ data }) => {
        if (typeof data !== "string") return t.write(new Uint8Array(data));
        const screen = JSON.parse(data);
        setState("open");
        t.reset();
        t.resize(screen.cols, screen.rows);
        t.write(screen.snapshot, resize);
      };
      s.onclose = () => {
        if (closed) return;
        setState("lost");
        timer = setTimeout(open, 1500);
      };
    };
    open();
    send.current = (data) => socket?.readyState === 1 && socket.send(encoder.encode(data));
    // What somebody types makes the marks of a search go away.
    t.onData((data) => { search.current?.clearDecorations(); send.current(data); });
    t.onBinary((data) => socket?.readyState === 1 && socket.send(Uint8Array.from(data, (c) => c.charCodeAt(0))));

    let frame = 0;
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(resize); });
    observer.observe(holder.current!);
    // With the same terminal open in two places, it fits the one in use.
    window.addEventListener("focus", resize);
    return () => {
      closed = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("focus", resize);
      socket?.close();
      t.dispose();
    };
  }, [workspace, terminal]);

  // A search found something on this terminal: go to its line, and mark the word there.
  useEffect(() => {
    const onFind = (e: Event) => {
      const hit = (e as CustomEvent<SearchHit>).detail;
      const find = hit.find;
      const t = term.current;
      if (!find || find.terminal !== terminal || !t || !search.current) return;
      t.scrollToLine(Math.max(0, find.line - 3));
      // The search starts where this leaves the cursor; with nothing selected it would start at the top.
      t.select(0, find.line, 1);
      const found = search.current.findNext(find.term, { decorations: FOUND });
      const at = t.getSelectionPosition();
      // Not there any more, or only above: it is shown on its own then.
      if (!found || !at || at.start.y < find.line) window.dispatchEvent(new CustomEvent("mindhead:passage", { detail: hit }));
    };
    window.addEventListener("mindhead:find", onFind);
    return () => window.removeEventListener("mindhead:find", onFind);
  }, [terminal]);
  useEffect(() => { if (term.current) { term.current.options.fontSize = terminalSize; refit.current(); } }, [terminalSize]);
  useEffect(() => { if (shown && focus) term.current?.focus(); }, [shown, focus]);

  /** Files go into the home folder, where git doesn't see them, and their paths into the prompt. */
  const give = async (files: File[]) => {
    for (const file of files) {
      const path = `/home/agent/drops/${Date.now().toString(36)}-${(file.name || "pasted.png").replace(/[^\w.-]+/g, "_")}`;
      if ((await attempt(async () => rpc("file.write", { id: workspace, path, data: toBase64(new Uint8Array(await file.arrayBuffer())) }))).ok) send.current(`${path} `);
    }
    term.current?.focus();
  };

  return (
    <div
      className="term-pane" hidden={!shown} onFocus={onFocus}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setDropping(false); void give([...e.dataTransfer.files]); }}
      onPasteCapture={(e) => { const files = [...e.clipboardData.files]; if (files.length) { e.preventDefault(); e.stopPropagation(); void give(files); } }}
    >
      <div className="screen" ref={holder} />
      {state === "lost" && <p className="float" role="status"><Spinner>Reconnecting. The agent keeps working.</Spinner></p>}
      {dropping && <div className="drop-here">Drop to give it to the agent</div>}
      <div className="touch-keys">{KEYS.map(([label, data]) => <button key={label} type="button" onPointerDown={(e) => { e.preventDefault(); send.current(data); }}>{label}</button>)}</div>
    </div>
  );
}
