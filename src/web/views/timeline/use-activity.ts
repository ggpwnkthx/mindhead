import { useEffect, useRef, useState } from "react";
import { keepSteps, type ActivityEvent, type ActivityPage } from "../../../shared/activity.ts";
import { rpc } from "../../store.ts";
import { Follow, mergeEvents } from "./model.ts";

interface History {
  events: readonly ActivityEvent[];
  coverage: ActivityPage["coverage"];
  why?: ActivityPage["why"];
  more: boolean;
}

const PAGE = 100;
const POLL = 3000;

/** The caller is keyed by agent. Each direction has its own cursor and can finish in either order. */
export function useActivity(id: string) {
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState(false);
  const [olderError, setOlderError] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const actions = useRef({ reload: () => {}, older: (_all?: boolean) => {} });

  useEffect(() => {
    let gone = false, reading = false, paging = false;
    let follow = new Follow();
    let before: string | undefined;
    let coverage: ActivityPage["coverage"] | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const read = async () => {
      if (gone || reading || document.hidden) return;
      clearTimeout(timer);
      reading = true;
      let catchUp = false;
      try {
        const initial = follow.cursor === undefined;
        let page = await rpc("activity.list", { id, cursor: follow.cursor, limit: PAGE });
        if (gone) return;
        // After fallback the controller cursor may be ahead of transcript events
        // that couldn't be read. Read the recent transcript again.
        const recovered = coverage === "messages" && page.coverage === "full";
        if (recovered) page = await rpc("activity.list", { id, limit: PAGE });
        if (gone) return;
        if (keepSteps(coverage, page)) {
          setHistory(old => old && { ...old, why: page.why });
          setError(false);
          return;
        }
        if (recovered) follow = new Follow();
        catchUp = follow.took(page);
        coverage = page.coverage;
        if (!before || recovered) before = page.events[0]?.id;
        setHistory(old => {
          const events = mergeEvents(old?.events ?? [], page.events);
          const more = initial || recovered ? page.more || !!old?.more : !!old?.more;
          // Most looks find only what is there already, and then nothing has to be drawn.
          return old && old.events === events && old.coverage === page.coverage && old.more === more && old.why === page.why ? old : { events, coverage: page.coverage, why: page.why, more };
        });
        setError(false);
      } catch {
        if (!gone) setError(true);
      } finally {
        reading = false;
        if (!gone) timer = setTimeout(read, catchUp ? 0 : POLL);
      }
    };

    const older = async (all = false) => {
      if (gone || paging || !before) return;
      paging = true;
      setOlderBusy(true);
      setOlderError(false);
      try {
        let more: boolean;
        do {
          const boundary: string = before!;
          const page = await rpc("activity.list", { id, before: boundary, limit: PAGE });
          if (gone || before !== boundary) return;
          const first = page.events[0]?.id;
          const advanced = !!first && first < boundary;
          if (keepSteps(coverage, page) || (page.more && !advanced)) {
            setOlderError(true);
            return;
          }
          if (advanced) before = first;
          more = page.more;
          setHistory(old => old && ({
            ...old, events: mergeEvents(old.events, page.events), more: page.more,
          }));
        } while (all && more);
      } catch {
        if (!gone) setOlderError(true);
      } finally {
        paging = false;
        if (!gone) setOlderBusy(false);
      }
    };

    actions.current = { reload: () => void read(), older: (all) => void older(all) };
    void read();
    document.addEventListener("visibilitychange", read);
    return () => {
      gone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [id]);

  return { history, error, olderError, olderBusy, reload: actions.current.reload, older: actions.current.older };
}
