import { Camera, Images, Monitor, MousePointerClick, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal, flushSync } from "react-dom";
import { withoutControls } from "../../../shared/plain.ts";
import type { CaptureOf, PickedElement, Screenshot } from "../../preview-bridge.ts";
import { useSay } from "../../say.ts";
import { ago, plural, toast } from "../../store.ts";
import { Button, Dialog, Empty, Hint, IconButton, isMod, keyName, List, Loading, Notice } from "../../ui.tsx";
import type { ToolProps } from "../preview.tsx";
import { asInside } from "./message.ts";
import { usePlaces } from "./places.ts";
import { ShotEditor, type Shot } from "./shot-editor.tsx";
import { captureWords } from "./shot-message.ts";
import { bottom, emptyHistory, right, type ElementAt } from "./shot-model.ts";
import { canCaptureScreen, captureScreen } from "./shot-screen.ts";
import "./shot.css";

type Target = Extract<CaptureOf, string>;
type Open = "tray" | "editor" | "capture";
/**
 * So many are kept. A new one takes the place of one without an unsent drawing. When there is none it
 * is kept past the limit, and no other is taken until one is deleted.
 */
const TRAY_LIMIT = 8;
const TRAY_BYTES = 96 * 1024 * 1024;
const FULL = "The tray is full. Delete a capture before you take another.";
interface Undo { removed: Shot[]; text: string }
interface Tray {
  /** The newest first. */
  shots: Shot[];
  undo?: Undo;
}
const EMPTY: Tray = { shots: [] };
const trays = new Map<string, Tray>();
const trayOf = (workspace: string) => trays.get(workspace) ?? EMPTY;
const full = (shots: Shot[]) => shots.length > TRAY_LIMIT || shots.reduce((n, s) => n + s.picture.png.size, 0) > TRAY_BYTES;
const hasRoom = (workspace: string) => !full(trayOf(workspace).shots);
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => { listeners.add(tell); return () => void listeners.delete(tell); };

/** The addresses of pictures that are good as long as the tray is like this. */
const addresses = ({ shots, undo }: Tray) => new Set([...shots, ...(undo?.removed ?? [])].map((shot) => shot.src));

function store(workspace: string, next: Tray) {
  const retained = addresses(next);
  for (const src of addresses(trayOf(workspace))) if (!retained.has(src)) URL.revokeObjectURL(src);
  if (next.shots.length || next.undo) trays.set(workspace, next);
  else trays.delete(workspace);
  for (const tell of listeners) tell();
}

/** Each goes back to its place, and what was drawn or taken since stays. A notice can ask for this after the tray has forgotten the pictures. */
function restore(workspace: string, undo: Undo) {
  const tray = trayOf(workspace);
  const good = addresses(tray);
  const back = undo.removed.filter((s) => !tray.shots.some((t) => t.id === s.id))
    .map((s) => (good.has(s.src) ? s : { ...s, src: URL.createObjectURL(s.picture.png) }));
  store(workspace, { shots: [...tray.shots, ...back].sort((a, b) => b.at - a.at), undo: tray.undo === undo ? undefined : tray.undo });
}

const drawn = (shot: Shot) => !!(shot.history.now.shapes.length || shot.history.now.crop);
const captureNumber = (shots: Shot[], shot: Shot) => shots.length - shots.indexOf(shot);

const reason = (error: unknown) => error instanceof Error ? withoutControls(error.message.slice(0, 500)) : "";

/** The bridge can identify the element of a picked capture when its box
 * agrees with the pick made in this tab. */
function pickedIn(picture: Screenshot, pick: PickedElement | undefined, url?: string): ElementAt | undefined {
  if (!pick || pick.url !== url) return undefined;
  const { box } = picture;
  if (box.x !== Math.floor(pick.box.x) || box.y !== Math.floor(pick.box.y)
    || right(box) !== Math.ceil(right(pick.box)) || bottom(box) !== Math.ceil(bottom(pick.box))) return undefined;
  return { selector: pick.selector, hosts: pick.hosts, source: pick.source };
}

export function Screenshots({ w, port, url, frame, page, picked }: ToolProps) {
  const say = useSay(w);
  const { shots: tray, undo } = useSyncExternalStore(subscribe, () => trayOf(w.id), () => EMPTY);
  const isFull = full(tray);
  const [open, setOpen] = useState<Open>();
  const [active, setActive] = useState<string>();
  const [busy, setBusy] = useState<"page" | "screen">();
  const [problem, setProblem] = useState<{ text: string; fallback?: Target }>();
  const running = useRef(false);
  const dismissed = useRef(false);
  const alive = useRef(true);
  const button = useRef<HTMLSpanElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const current = tray.find((s) => s.id === active);
  const screen = canCaptureScreen();
  const places = usePlaces(w, URL.parse(page.location?.url ?? "")?.origin ?? new URL(url).origin);
  // Another page doesn't have it any more, whatever was picked on the one before.
  const there = page.connected && picked && picked.url === page.location?.url ? picked : undefined;
  const pageUrl = () => asInside(page.connected && page.location?.url ? page.location.url : url, {
    port, origins: [new URL(url).origin, frame.current ? new URL(frame.current.src).origin : ""],
  }).slice(0, 2000);

  const keep = (picture: Screenshot, method: Shot["method"], where: string, element?: ElementAt) => {
    const { shots: before } = trayOf(w.id);
    const shot: Shot = {
      id: crypto.randomUUID(), picture, src: URL.createObjectURL(picture.png), url: where,
      method, at: Math.max(Date.now(), (before[0]?.at ?? 0) + 1), history: emptyHistory(), note: "", picked: element,
    };
    let kept = before;
    // Try the whole change before removing anything, in case even that won't make room.
    const first = (s: Shot) => !drawn(s) && s.sent === s.history.now;
    const candidates = before.toReversed()
      .filter((s) => !drawn(s) || s.sent === s.history.now)
      .sort((a, b) => Number(first(b)) - Number(first(a)));
    for (const candidate of candidates) {
      if (!full([shot, ...kept])) break;
      kept = kept.filter((s) => s !== candidate);
    }
    if (full([shot, ...kept])) kept = before;
    const removed = before.filter((s) => !kept.includes(s));
    const text = removed.length === 1 ? `Capture ${captureNumber(before, removed[0]!)} was removed to make room.`
      : `Captures ${removed.map((s) => captureNumber(before, s)).join(", ")} were removed to make room.`;
    const undo = removed.length ? { removed, text } : undefined;
    store(w.id, { shots: [shot, ...kept], undo });
    if (!dismissed.current) {
      setActive(shot.id);
      setOpen("editor");
      // The tray's own notice is only in its dialogs, and the next capture takes its place.
    } else if (undo) toast(text, { action: { label: "Undo", run: () => restore(w.id, undo) } });
  };

  const update = (shot: Shot) => {
    const saved = trayOf(w.id);
    if (saved.shots.some((s) => s.id === shot.id)) {
      store(w.id, { ...saved, shots: saved.shots.map((s) => s.id === shot.id ? shot : s) });
    }
  };

  const remove = (shot: Shot) => {
    const { shots: before } = trayOf(w.id);
    const text = `Capture ${captureNumber(before, shot)} was deleted.`;
    store(w.id, { shots: before.filter((s) => s.id !== shot.id), undo: { removed: [shot], text } });
  };

  const trayNotice = <>
    {undo && <Notice><span role="status">{undo.text}</span> <Button kind="ghost" aria-label="Undo capture removal" onClick={() => restore(w.id, undo)}>Undo</Button></Notice>}
    {isFull && <Notice><span role="status">{FULL}</span></Notice>}
  </>;
  const showTray = () => { setProblem(undefined); setOpen("tray"); };
  /** Whether another can be taken. If not, the tray opens and says why. */
  const makeRoom = () => { const room = hasRoom(w.id); if (!room) showTray(); return room; };

  /** `element` is the one that was picked just now, for this. */
  const capture = async (of: Target, element = picked) => {
    if (running.current || !makeRoom()) return;
    const at = pageUrl();
    running.current = true;
    dismissed.current = false;
    setBusy("page");
    setProblem(undefined);
    setOpen("capture");
    try {
      const picture = await page.capture(of);
      // A PNG header can be valid even when the browser cannot decode the picture.
      const decoded = await createImageBitmap(picture.png);
      decoded.close();
      const shown = of === "picked" ? pickedIn(picture, element, page.location?.url) : undefined;
      const file = shown?.source?.file && await places.find(shown.source.file);
      if (alive.current) keep(picture, "page", at, shown && file ? { ...shown, source: { ...shown.source!, file } } : shown);
    } catch (err) {
      if (alive.current && !dismissed.current) setProblem({ text: `The page capture failed. ${reason(err)}`.trim(), fallback: of });
    } finally {
      running.current = false;
      if (alive.current) setBusy(undefined);
    }
  };

  /** The page takes the keyboard and the pointer for this, so nothing may stand in front of it. */
  const pickOne = async () => {
    if (running.current || page.picking || !makeRoom()) return;
    if (!page.connected) { setProblem({ text: "Elements can't be picked on this page.", fallback: "picked" }); return setOpen("capture"); }
    flushSync(() => { setProblem(undefined); setOpen(undefined); });
    let element: PickedElement | undefined;
    try { element = await page.pick(); } catch (err) {
      if (alive.current) { setProblem({ text: `No element was picked. ${reason(err)}`.trim() }); setOpen("capture"); }
      return;
    }
    if (!alive.current) return;
    if (element) await capture("picked", element);
    else button.current?.querySelector("button")?.focus();
  };
  const captureElement = () => (there ? capture("picked") : pickOne());

  const share = async (from?: Shot) => {
    const el = frame.current;
    if (!el || running.current || !screen || !makeRoom()) return;
    const at = pageUrl();
    running.current = true;
    dismissed.current = false;
    // A modal would be in the pixels the browser sees when it starts sharing.
    flushSync(() => { setOpen(undefined); setBusy("screen"); setProblem(undefined); });
    try {
      const box = from?.url === at ? from.picture.box : undefined;
      const picture = await captureScreen(el, box);
      if (alive.current) keep(picture, "screen", at, box ? from?.picked : undefined);
    } catch (err) {
      if (alive.current) {
        const text = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")
          ? "Sharing was cancelled. Share this Mindhead tab to try again."
          : (!(err instanceof DOMException) && reason(err)) || "The browser couldn't capture the preview. Try sharing this tab again.";
        setProblem({ text, fallback: "view" });
        setOpen("capture");
      }
    } finally {
      running.current = false;
      if (alive.current) setBusy(undefined);
    }
  };

  const byKey = { KeyY: () => capture("view"), KeyU: captureElement };
  const latest = useRef(byKey);
  latest.current = byKey;
  useEffect(() => {
    const onKey = (e: KeyboardEvent & { mindhead?: boolean }) => {
      if (!isMod(e) || (e.code !== "KeyY" && e.code !== "KeyU") || e.mindhead || e.repeat || running.current || document.querySelector("dialog[open]")) return;
      const focus = document.activeElement?.closest(".preview");
      if (focus && focus !== button.current?.closest(".preview")) return;
      e.preventDefault();
      e.mindhead = true;
      void latest.current[e.code]();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const close = () => { dismissed.current = true; setOpen(undefined); };
  const captureOptions = () => { if (!makeRoom()) return; setProblem(undefined); setOpen("capture"); };
  return <>
    <span className="shot-trigger" ref={button}>
      <IconButton icon={Camera} label={busy === "screen" ? "Capturing shared tab" : isFull ? FULL : "Take a screenshot"} keys={keyName("Y")} aria-busy={!!busy} disabled={!!busy}
        aria-haspopup="dialog" onClick={captureOptions} />
      <IconButton icon={Images} label={tray.length ? `View ${plural(tray.length, "capture")}` : "View captures"} aria-haspopup="dialog"
        disabled={!!busy} onClick={showTray} />
    </span>
    {open && createPortal(open === "editor" && current
      ? <ShotEditor key={current.id} shot={current} say={say} workspace={w.id} update={update} onClose={close}
        onTray={() => setOpen("tray")} trayNotice={trayNotice} canRetry={screen && !isFull} onRetry={() => void share(current)} />
      : open === "capture"
        ? <Dialog title="Take a screenshot" onClose={close}>
          <div className="shot-captures">
            {busy === "page" ? <Loading>Capturing the page</Loading> : <>
              {problem && <Notice tone="failed">{problem.text}</Notice>}
              <div className="shot-actions">
                <Button icon={Camera} keys={keyName("Y")} onClick={() => void capture("view")}>Capture visible page</Button>
                {there && <Button icon={Camera} keys={keyName("U")} onClick={() => void capture("picked")}>Capture picked element</Button>}
                <Button icon={MousePointerClick} keys={there ? undefined : keyName("U")} disabled={!page.connected} onClick={() => void pickOne()}>{there ? "Pick another element" : "Pick an element to capture"}</Button>
              </div>
              {problem?.fallback && (screen ? <>
                <Hint>{problem.fallback === "picked" ? "Share this Mindhead tab to capture the visible preview. Crop to the element in the editor." : "Share this Mindhead tab to capture the preview as it appears on screen."}</Hint>
                <Button icon={Monitor} onClick={() => void share()}>Share this tab</Button>
              </> : <Hint>This browser can't crop a shared tab to the preview. Try again in a browser with tab cropping.</Hint>)}
            </>}
          </div>
        </Dialog>
        : <Dialog title="Captures" onClose={close}>
          <div className="shot-captures">
            {trayNotice}
            {problem && <Notice tone="needs">{problem.text}</Notice>}
            {tray.length === 0
              ? <Empty icon={Images} title="No captures yet" action={<Button onClick={captureOptions}>Take a screenshot</Button>}>Take a screenshot to mark it up or use it again during this session.</Empty>
              : <>
                <List>{tray.map((shot, i) => <li className="shot-capture" key={shot.id}>
                  <button type="button" className="list-row" aria-label={`Open capture ${tray.length - i}`} onClick={() => { setActive(shot.id); setOpen("editor"); }}>
                    <img src={shot.src} alt="" />
                    <span><b>{shot.note.trim() || captureWords[shot.method]}</b><span className="list-note">{[ago(shot.at), `${shot.picture.width} × ${shot.picture.height}`, shot.picked?.selector, shot.url].filter(Boolean).join(" · ")}</span></span>
                  </button>
                  <IconButton icon={Trash2} label={`Delete capture ${tray.length - i}`} onClick={() => remove(shot)} />
                </li>)}</List>
                <Button icon={Camera} onClick={captureOptions} disabled={isFull}>Take a screenshot</Button>
              </>}
          </div>
        </Dialog>, document.body)}
  </>;
}
