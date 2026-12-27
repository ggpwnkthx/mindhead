/** The app an agent works on, next to the agent: to look at, to point at, and to see what goes wrong in it. */

import { ArrowLeft, ArrowRight, ExternalLink, MonitorSmartphone, MousePointerClick, RotateCw, Unplug } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent as Key, type RefObject } from "react";
import type { Workspace } from "../../shared/types.ts";
import { AWAY, isHere, PortPick } from "../ports.tsx";
import { type PickedElement, type PreviewControls, type PreviewError, usePreviewBridge } from "../preview-bridge.ts";
import { useSay } from "../say.ts";
import { previewLook } from "../status.ts";
import { loadStored, message, plural, rpc, saveStored, toast, useApp, useStored } from "../store.ts";
import { Banner, Button, Choice, Count, Empty, IconButton, isMod, keyName, Loading, shortcut, StatusDot, Toolbar } from "../ui.tsx";
import { addressIn, pathIn } from "./preview/address.ts";
import { current, isEarlier, type Load, withLoad, worstOf } from "./preview/errors.ts";
import { ErrorsPanel } from "./preview/errors-panel.tsx";
import { countText, earlierText, errorsTold, type Here, MESSAGE_LIMITS, picksMessage } from "./preview/message.ts";
import { PickTray, usePicks } from "./preview/picks.tsx";
import { filesFor } from "./preview/place.tsx";
import { usePlaces } from "./preview/places.ts";
import { Screenshots } from "./preview/shot.tsx";
import { type Size, SIZES, Stage } from "./preview/stage.tsx";
import { useSent, useTelling } from "./preview/telling.ts";
import "./preview.css";

/** What a tool of the preview gets to work with. */
export interface ToolProps {
  w: Workspace;
  /** In the workspace. */
  port: number;
  /** What is shown now, on this machine. */
  url: string;
  /** The frame it is shown in. It is another one after a reload. */
  frame: RefObject<HTMLIFrameElement | null>;
  /** The page itself, as far as it answers: `page.connected` says whether it does. */
  page: PreviewControls;
  picked?: PickedElement;
  reload(): void;
}

/** More buttons for the toolbar, after picking and errors. Each is a component of its own, in a file of its own in preview/. The screenshot goes here. */
const TOOLS: ComponentType<ToolProps>[] = [Screenshots];

const NONE: PreviewError[] = [];

/** How long a page that has loaded has to say that the tools work in it. */
const PATIENCE_MS = 2500;

/** Something that listens in the workspace, seen through its link. */
export function Preview({ w, port }: { w: Workspace; port: number }) {
  if (!isHere()) return <Empty title="Not from this computer">{`${AWAY} Run Mindhead on this one as well and add the same host. It finds the agents that are there.`}</Empty>;
  return <Browser key={`${w.id}:${port}`} w={w} port={port} />;
}

/**
 * Where the page is to be had: through the proxy that puts our script in, or,
 * where that doesn't work, straight from the port as in a browser tab.
 */
function useAddress(w: Workspace, port: number) {
  const { forwards, previews } = useApp();
  const forward = forwards.find((f) => f.workspaceId === w.id && f.port === port);
  const listed = previews.find((p) => p.workspaceId === w.id && p.port === port)?.origin;
  const [opened, setOpened] = useState<string>();
  const [plain, setPlain] = useState(false);
  const [error, setError] = useState<string>();
  const [turn, setTurn] = useState(0);
  // Another host name than Mindhead's own, so that it can't get at Mindhead's storage.
  const straight = forward && `http://localhost:${forward.localPort}`;
  const there = plain ? !!straight : !!listed;
  useEffect(() => {
    if (there) return;
    let gone = false;
    const open = async () => {
      if (!plain) {
        try { const { origin } = await rpc("preview.open", { id: w.id, port }); if (!gone) setOpened(origin); return; } catch { /* perhaps it can be shown without the tools */ }
      }
      try { await rpc("port.open", { id: w.id, port }); if (!gone) setPlain(true); } catch (err) { if (!gone) setError(message(err)); }
    };
    void open();
    return () => { gone = true; };
  }, [w.id, port, there, plain, turn]);
  return {
    origin: plain ? straight : (listed ?? opened),
    straight, plain, error,
    fallBack: () => setPlain(true),
    again: () => { setError(undefined); setPlain(false); setTurn((n) => n + 1); },
  };
}

function Browser({ w, port }: { w: Workspace; port: number }) {
  const key = `preview.${w.id}.${port}`;
  const { origin, straight, plain, error, fallBack, again } = useAddress(w, port);
  const frame = useRef<HTMLIFrameElement>(null);
  const page = usePreviewBridge(frame, plain ? undefined : origin);
  const say = useSay(w);
  const [turn, setTurn] = useState(0);
  // Where it is when the page can't say. Another tab in front takes the page away, and it is back at the same place after.
  const [path, setPath] = useState(() => loadStored<string>(`${key}.path`, "/"));
  const [size, setSize] = useStored<Size>(`${key}.size`, "fit");
  const [telling, setTelling] = useStored(`${key}.tell`, false);
  const [tray, setTray] = useState<"picks" | "errors">();
  const picks = usePicks(`${key}.picks`);
  const [fresh, setFresh] = useState<string>();
  const pickButton = useRef<HTMLSpanElement>(null);

  // ── Whether the tools work ─────────────────────────────────────────────

  const [loaded, setLoaded] = useState(0);
  const [silent, setSilent] = useState(false);
  const everConnected = useRef(false);
  useEffect(() => {
    if (page.connected) { everConnected.current = true; setSilent(false); }
    // The next page is on its way. One that has just loaded has nothing to say.
    else setLoaded((at) => (Date.now() - at < PATIENCE_MS ? at : 0));
  }, [page.connected]);
  useEffect(() => {
    if (plain || !loaded || page.connected) return;
    // What answered before was a page, so this one is only a picture, some JSON, or a server that is away.
    const timer = setTimeout(() => { if (everConnected.current) setSilent(true); else fallBack(); }, PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [loaded, page.connected, plain]);
  const off = plain || silent;

  // ── What went wrong, in this load and in earlier ones ──────────────────

  const [keep, setKeep] = useStored(`${key}.keep`, true);
  const [known, setKnown] = useState<readonly Load[]>([]);
  // What is left from the page before isn't about this one.
  const loads = withLoad(known, off ? { errors: NONE } : page, keep);
  if (loads !== known) setKnown(loads);
  const errors = loads.find((l) => !isEarlier(l))?.errors ?? NONE;
  const clearErrors = () => { setKnown([]); page.clearErrors(); };
  const idle = w.agent.state === "idle";
  const [rest, setRest] = useState({ idle, from: 0 });
  if (rest.idle !== idle) setRest({ idle, from: Date.now() });
  const news = useMemo(() => current(loads, rest.from), [loads, rest.from]);

  // ── Where it is ────────────────────────────────────────────────────────

  const told = page.connected ? page.location?.url : undefined;
  const at = (told && origin && pathIn(told, [origin])) || path;
  useEffect(() => { setPath(at); saveStored(`${key}.path`, at); }, [at]);
  const [start, setStart] = useState(path);
  /** Loads the frame anew, at a place. */
  const load = (to: string) => { setPath(to); setStart(to); setLoaded(0); setSilent(false); setTurn((n) => n + 1); };
  const goTo = (typed: string) => {
    const to = addressIn(typed, [port, ...[origin, straight].flatMap((o) => (o ? [Number(new URL(o).port)] : []))]);
    if (!to) return toast(`Only what is on port ${port} can be shown here.`, { bad: true });
    if (!page.connected || !page.navigate(to)) load(to);
  };
  const reload = () => { if (page.connected) page.reload(); else load(at); };
  const retry = () => { everConnected.current = false; setStart(at); setLoaded(0); setSilent(false); setTurn((n) => n + 1); again(); };

  // ── What the agent is told ─────────────────────────────────────────────

  const { previews } = useApp();
  const here: Here = { port, origins: [origin ?? "", straight ?? ""], beside: previews.filter((p) => p.workspaceId === w.id && p.port !== port) };
  const places = usePlaces(w, origin ?? "http://localhost");
  const passOn = async (text: string, words = "Sent to the agent") => {
    const now = say.now;
    const ok = await say.send(text);
    // Lined up is said already.
    if (ok && now) toast(words);
    return ok;
  };
  const sendPicks = async () => {
    // Others can be picked, written or brought back while it is on its way.
    const those = picks.all;
    const files = await filesFor(places, those.flatMap((p) => p.element.source?.file ?? []));
    if (await passOn(picksMessage(those, here, files)) && !picks.sent(those)) setTray((now) => (now === "picks" ? undefined : now));
  };
  const writeErrors = async (some: PreviewError[], itself = false) => errorsTold(some, here, { files: await filesFor(places, some.slice(0, MESSAGE_LIMITS.errors).flatMap((e) => e.source?.url ?? [])), itself });
  const [sentAt, noteSent] = useSent(`${key}.sent`);
  const sendErrors = async (some: PreviewError[]) => {
    const { text, listed } = await writeErrors(some);
    if (await passOn(text)) { mark(listed); noteSent(listed); }
  };
  const mark = useTelling(w, `${key}.told`, telling, news, async (news, begin) => {
    const { text, listed } = await writeErrors(news, true);
    if (begin(listed) && await passOn(text, `Told the agent about ${plural(listed.length, "new error")}`)) noteSent(listed);
  });

  // ── Picking ────────────────────────────────────────────────────────────

  const pick = async () => {
    if (page.picking) return page.cancelPick();
    if (!page.connected) return;
    if (picks.all.length >= MESSAGE_LIMITS.picks) { setTray("picks"); return toast(`${MESSAGE_LIMITS.picks} elements fit in one message. Send these first.`, { bad: true }); }
    try {
      const element = await page.pick();
      if (!element) return pickButton.current?.querySelector("button")?.focus();
      const id = picks.add(element);
      setFresh(id);
      setTray("picks");
      // Nice to have: without one, the card says enough.
      page.capture("picked").then((shot) => picks.picture(id, shot.png), () => {});
    } catch (err) { toast(message(err), { bad: true }); }
  };
  const latestPick = useRef(pick);
  latestPick.current = pick;
  useEffect(() => {
    const onKey = (e: KeyboardEvent & { mindhead?: boolean }) => {
      // Two previews side by side: the one it was pressed in takes it, or else the first.
      if (!isMod(e) || e.code !== "KeyB" || e.mindhead) return;
      const pressedIn = (e.target as Element | null)?.closest?.(".preview");
      if (pressedIn && pressedIn !== pickButton.current?.closest(".preview")) return;
      // Under a dialog, a menu or the search nobody sees what it would pick.
      shortcut(e, () => void latestPick.current());
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const toggle = (which: "picks" | "errors") => setTray((now) => (now === which ? undefined : which));
  const closeOnEscape = (e: Key) => { if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); setTray(undefined); pickButton.current?.querySelector("button")?.focus(); } };
  const onLoad = useCallback(() => setLoaded(Date.now()), []);

  // The way to another port is there also when this one can't be had.
  if (error) return <div className="preview"><Toolbar><PortPick w={w} port={port} /></Toolbar><Empty title="The port can't be opened" action={<Button onClick={again}>Try again</Button>}>{error}</Empty></div>;
  const url = straight ? straight + at : origin && origin + at;
  const look = previewLook(off || !page.connected ? undefined : worstOf(errors));
  const failures = errors.filter((e) => e.level === "error").length;
  const errorWords = (off || !page.connected ? look.label : countText(errors, ", ") || look.label) + earlierText(loads.filter(isEarlier).flatMap((l) => l.errors));
  return (
    <div className="preview">
      <Toolbar onSubmit={(e) => { e.preventDefault(); goTo(String(new FormData(e.currentTarget).get("path"))); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <PortPick w={w} port={port} />
        {url && <a className="btn preview-open" href={url} target="_blank" rel="noreferrer" data-tip="Open in a browser tab"><ExternalLink />Open</a>}
        <IconButton icon={ArrowLeft} label="Back" disabled={!page.connected || page.location?.canGoBack === false} onClick={page.back} />
        <IconButton icon={ArrowRight} label="Forward" disabled={!page.connected || page.location?.canGoForward === false} onClick={page.forward} />
        <IconButton icon={RotateCw} label="Reload" disabled={!origin} onClick={reload} />
        <Address path={at} title={off ? undefined : page.location?.title} />
        <div className="preview-tools">
          <Choice icon={MonitorSmartphone} label="Size of the page" value={size} onChange={setSize} options={(Object.keys(SIZES) as Size[]).map((value) => ({ value, label: SIZES[value].label, note: SIZES[value].note }))} />
          <span ref={pickButton} className="preview-pick">
            <IconButton icon={MousePointerClick} label={off ? "Elements can't be picked on this page" : page.picking ? "Stop picking" : "Pick an element"} keys={keyName("B")} active={page.picking} disabled={!page.connected} onClick={() => void pick()} />
          </span>
          {picks.all.length > 0 && <button type="button" className="btn ghost" aria-expanded={tray === "picks"} aria-label={`${plural(picks.all.length, "element")} picked`} data-tip="What you picked" onClick={() => toggle("picks")}><Count n={picks.all.length} label={plural(picks.all.length, "element")} />Picked</button>}
          <button type="button" className="btn ghost" aria-expanded={tray === "errors"} aria-label={`Errors of the page: ${errorWords}`} data-tip={errorWords} onClick={() => toggle("errors")}><StatusDot look={look} quiet />{failures || "Errors"}</button>
          {url && TOOLS.map((Tool, i) => <Tool key={i} {...{ w, port, url, frame, page, reload }} picked={picks.all.find((p) => p.id === fresh)?.element} />)}
        </div>
      </Toolbar>
      {page.picking && <p className="preview-hint" role="status">Click an element, or go there with the arrow keys and press Enter. Escape stops.</p>}
      {off && (
        <Banner icon={Unplug} actions={<Button kind="ghost" onClick={retry}>Try again</Button>}>
          <p>The tools are off: picking elements and seeing errors.<span>{plain ? "Mindhead's script didn't answer. This may not be a web page, or one that doesn't allow it. If nothing shows, open it in a browser tab." : "This isn't a web page, or its server doesn't answer right now."}</span></p>
        </Banner>
      )}
      <Stage size={size}>
        {origin ? <iframe ref={frame} key={`${origin} ${turn}`} src={origin + start} title={`Port ${port}`} onLoad={onLoad} sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals" /> : <Loading>Opening port {port}</Loading>}
      </Stage>
      {tray && (
        <div className="preview-below" onKeyDown={closeOnEscape}>
          {tray === "picks" ? <PickTray {...{ w, picks, fresh, here, places, say }} canPick={page.connected && !page.picking} onPick={() => void pick()} onSend={sendPicks} onClose={() => setTray(undefined)} />
            : <ErrorsPanel {...{ w, loads, off }} elsewhere={off ? undefined : page.elsewhere} {...{ here, places, say, telling, keep, sentAt }} onKeep={setKeep} onTelling={(on) => { if (on) mark(loads.flatMap((l) => l.errors)); setTelling(on); }} onSend={sendErrors} onClear={clearErrors} onClose={() => setTray(undefined)} />}
        </div>
      )}
    </div>
  );
}

/** Follows the page, except while somebody types in it. */
function Address({ path, title }: { path: string; title?: string }) {
  const [draft, setDraft] = useState<string>();
  return (
    <label className="address">
      <input name="path" value={draft ?? path} aria-label="Path" autoComplete="off" spellCheck={false} onChange={(e) => setDraft(e.target.value)} onBlur={() => setDraft(undefined)} onKeyDown={(e) => { if (e.key === "Escape") { setDraft(undefined); e.currentTarget.blur(); } }} />
      {title && <span className="address-title" title={title}>{title}</span>}
    </label>
  );
}
