/** The workspace's own container engine, as seen from the workspace: the side that matters. */

import type { EngineAnswer } from "../shared/types.ts";

const API = "http://127.0.0.1:2375/_ping";

/** Asks until it answers or the time is up. If it doesn't, says what the last try met. */
export async function engineUp(url = API, forMs = 30_000): Promise<EngineAnswer> {
  const began = Date.now();
  let open = false;
  let error: string | undefined;
  while (Date.now() - began < forMs) {
    try {
      const { ok, status } = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (ok) return { up: true, open: true, ms: Date.now() - began };
      open = true;
      error = `it answered with ${status}`;
    } catch (err) {
      open = !/refused|FailedToOpenSocket/i.test(String((err as { code?: unknown })?.code));
      error = err instanceof Error ? err.message : String(err);
    }
    await Bun.sleep(150);
  }
  return { up: false, open, error, ms: Date.now() - began };
}
