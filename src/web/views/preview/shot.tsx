import { Camera, Images, Monitor, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal, flushSync } from "react-dom";
import { withoutControls } from "../../../shared/plain.ts";
import type { CaptureOf, PickedElement, Screenshot } from "../../preview-bridge.ts";
import { useSay } from "../../say.ts";
import { plural } from "../../store.ts";
import { Button, Dialog, Empty, Hint, IconButton, isMod, keyName, List, Loading, Notice } from "../../ui.tsx";
import type { ToolProps } from "../preview.tsx";
import { asInside } from "./message.ts";
import { ShotEditor, type Shot } from "./shot-editor.tsx";
import { captureWords } from "./shot-message.ts";
import { bottom, emptyHistory, right, type ElementAt } from "./shot-model.ts";
import { canCaptureScreen, captureScreen } from "./shot-screen.ts";
import "./shot.css";

type Target = Extract<CaptureOf, string>;
type Open = "tray" | "editor" | "capture";
const TRAY_LIMIT = 8;
const TRAY_BYTES = 96 * 1024 * 1024;
const NONE: Shot[] = [];
const trays = new Map<string, Shot[]>();
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => { listeners.add(tell); return () => void listeners.delete(tell); };

function store(workspace: string, shots: Shot[]) {
  if (shots.length) trays.set(workspace, shots);
  else trays.delete(workspace);
  for (const tell of listeners) tell();
}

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
  const tray = useSyncExternalStore(subscribe, () => trays.get(w.id) ?? NONE, () => NONE);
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
  const pageUrl = () => asInside(page.connected && page.location?.url ? page.location.url : url, {
    port, origins: [new URL(url).origin, frame.current ? new URL(frame.current.src).origin : ""],
  }).slice(0, 2000);

  const keep = (picture: Screenshot, method: Shot["method"], at: string, element?: ElementAt) => {
    const all = trays.get(w.id) ?? NONE;
    if (all.length >= TRAY_LIMIT || all.reduce((n, s) => n + s.picture.png.size, picture.png.size) > TRAY_BYTES) {
      setProblem({ text: "The capture tray is full. Delete a screenshot to make room." });
      if (!dismissed.current) setOpen("tray");
      return;
    }
    const shot: Shot = {
      id: crypto.randomUUID(), picture, src: URL.createObjectURL(picture.png), url: at,
      method, history: emptyHistory(), note: "", picked: element,
    };
    // The first picture stays available, even if its replacement shows more.
    store(w.id, [shot, ...all]);
    if (!dismissed.current) {
      setActive(shot.id);
      setOpen("editor");
    }
  };

  const update = (shot: Shot) => {
    const all = trays.get(w.id) ?? NONE;
    if (all.some((s) => s.id === shot.id)) store(w.id, all.map((s) => s.id === shot.id ? shot : s));
  };

  const remove = (shot: Shot) => {
    URL.revokeObjectURL(shot.src);
    store(w.id, (trays.get(w.id) ?? NONE).filter((s) => s.id !== shot.id));
    if (problem && !problem.fallback) setProblem(undefined);
  };

  const capture = async (of: Target) => {
    if (running.current) return;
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
      if (alive.current) keep(picture, "page", at, of === "picked" ? pickedIn(picture, picked, page.location?.url) : undefined);
    } catch (err) {
      if (alive.current && !dismissed.current) setProblem({ text: `The page capture failed. ${reason(err)}`.trim(), fallback: of });
    } finally {
      running.current = false;
      if (alive.current) setBusy(undefined);
    }
  };

  const share = async (from?: Shot) => {
    const el = frame.current;
    if (!el || running.current || !screen) return;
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
          : reason(err) || "The browser couldn't capture the preview. Try sharing this tab again.";
        setProblem({ text, fallback: "view" });
        setOpen("capture");
      }
    } finally {
      running.current = false;
      if (alive.current) setBusy(undefined);
    }
  };

  const latest = useRef(capture);
  latest.current = capture;
  useEffect(() => {
    const onKey = (e: KeyboardEvent & { mindhead?: boolean }) => {
      if (!isMod(e) || (e.code !== "KeyY" && e.code !== "KeyU") || e.mindhead || e.repeat || running.current || document.querySelector("dialog[open]")) return;
      const focus = document.activeElement?.closest(".preview");
      if (focus && focus !== button.current?.closest(".preview")) return;
      e.preventDefault();
      e.mindhead = true;
      void latest.current(e.code === "KeyY" ? "view" : "picked");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const close = () => { dismissed.current = true; setOpen(undefined); };
  const captureOptions = () => { setProblem(undefined); setOpen("capture"); };
  return <>
    <span className="shot-trigger" ref={button}>
      <IconButton icon={Camera} label={busy === "screen" ? "Capturing shared tab" : "Take a screenshot"} keys={keyName("Y")} aria-busy={!!busy} disabled={!!busy}
        aria-haspopup="dialog" onClick={captureOptions} />
      <IconButton icon={Images} label={tray.length ? `View ${plural(tray.length, "capture")}` : "View captures"} aria-haspopup="dialog"
        disabled={!!busy} onClick={() => { setProblem(undefined); setOpen("tray"); }} />
    </span>
    {open && createPortal(open === "editor" && current
      ? <ShotEditor key={current.id} shot={current} say={say} workspace={w.id} update={update} onClose={close}
        onTray={() => setOpen("tray")} canRetry={screen} onRetry={() => void share(current)} />
      : open === "capture"
        ? <Dialog title="Take a screenshot" onClose={close}>
          <div className="shot-captures">
            {busy === "page" ? <Loading>Capturing the page</Loading> : <>
              {problem && <Notice tone="failed">{problem.text}</Notice>}
              <div className="shot-actions">
                <Button icon={Camera} keys={keyName("Y")} onClick={() => void capture("view")}>Capture visible page</Button>
                <Button icon={Camera} keys={keyName("U")} disabled={!page.connected} onClick={() => void capture("picked")}>Capture picked element</Button>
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
            {problem && <Notice tone="needs">{problem.text}</Notice>}
            {tray.length === 0
              ? <Empty icon={Images} title="No captures yet" action={<Button onClick={captureOptions}>Take a screenshot</Button>}>Take a screenshot to mark it up or use it again during this session.</Empty>
              : <>
                <List>{tray.map((shot, i) => <li className="shot-capture" key={shot.id}>
                  <button type="button" className="list-row" aria-label={`Open capture ${tray.length - i}`} onClick={() => { setActive(shot.id); setOpen("editor"); }}>
                    <img src={shot.src} alt="" />
                    <span><b>{captureWords[shot.method]}</b><span className="list-note">{shot.url}</span></span>
                  </button>
                  <IconButton icon={Trash2} label={`Delete capture ${tray.length - i}`} onClick={() => remove(shot)} />
                </li>)}</List>
                <Button icon={Camera} onClick={captureOptions}>Take a screenshot</Button>
              </>}
          </div>
        </Dialog>, document.body)}
  </>;
}
