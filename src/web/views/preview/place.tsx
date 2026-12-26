/** A place in the code, which opens the file if the workspace has it. */

import { useEffect, useState } from "react";
import type { Workspace } from "../../../shared/types.ts";
import { openTab } from "../../nav.ts";
import type { Places } from "./places.ts";

/** `at` is the page's word for the file and `line` for where in it, `text` what is shown. It is plain text until the file was found. */
export function Place({ w, places, at, line, text }: { w: Workspace; places: Places; at: string; line?: number; text: string }) {
  const [found, setFound] = useState<{ at: string; path?: string }>();
  useEffect(() => {
    let gone = false;
    void places.find(at).then((path) => { if (!gone) setFound({ at, path }); });
    return () => { gone = true; };
  }, [places, at]);
  const path = found?.at === at ? found.path : undefined;
  if (!path) return <>{text}</>;
  return <button type="button" className="link" data-tip={`Open ${path}${line ? `, line ${line}` : ""}`} onClick={() => openTab(w.id, { tab: "file", path, line })}>{text}</button>;
}

/** The files behind several places, for a message. */
export async function filesFor(places: Places, at: Iterable<string>): Promise<Map<string, string>> {
  const found = await Promise.all([...new Set(at)].map(async (x) => [x, await places.find(x)] as const));
  return new Map(found.flatMap(([x, path]) => (path ? [[x, path] as [string, string]] : [])));
}
