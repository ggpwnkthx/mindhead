/** Finding a model for an orchestrator among the many of services like OpenRouter, which `mindhead status` only counts. */

import { claudeWarning, route } from "../shared/routing.ts";
import { quoted } from "../shared/quote.ts";
import { parseQuery } from "../shared/search.ts";
import { type CatalogModel, crewOf, type ModelHits } from "../shared/types.ts";
import { facts } from "./about.ts";
import { allowedOf, refused } from "./allowed.ts";
import type { Controller } from "./controller.ts";

/** With two lines for each, that is a screenful. */
const MOST = 10;

/** Those that match the most of the words, with hits in the name first, then the newest. Only what the person lets the crew use. */
export async function findModels(app: Controller, projectId: string, query: string, only?: string): Promise<ModelHits> {
  const { all } = parseQuery(query);
  if (!all.length) throw new Error("give some words to look for");
  const crew = crewOf(app.project(projectId));
  const why = only && refused(crew, only, undefined);
  if (why) throw new Error(why);

  // OpenCode and Pi mostly have the same name for one.
  const notices = new Set<string>();
  const models = new Map<string, { m: CatalogModel; harnesses: string[] }>();
  for (const harness of only ? [only] : crew.harnesses) {
    const allowed = new Set(allowedOf(crew, harness)?.map((id) => route(id).base));
    const catalogs = await app.logins.catalog({ harness, projectId, hostId: crew.hosts[0]! });
    for (const s of catalogs) {
      if (s.notice) notices.add(s.notice);
      if (harness === "claude" && s.service === "openrouter") notices.add(claudeWarning);
    }
    for (const m of catalogs.flatMap((s) => s.models)) {
      if (allowed.size && !allowed.has(m.id)) continue;
      const there = models.get(m.id);
      if (there) there.harnesses.push(harness);
      else models.set(m.id, { m, harnesses: [harness] });
    }
  }

  const hits = [...models.values()].flatMap(({ m, harnesses }) => {
    const inName = all.filter((word) => word.test(m.id)).length;
    const matches = all.filter((word) => word.test(m.id) || word.test(m.description ?? "")).length;
    return matches ? [{ m, harnesses, inName, matches }] : [];
  });
  const best = Math.max(0, ...hits.map((h) => h.matches));
  const good = hits.filter((h) => h.matches === best)
    .sort((a, b) => b.inName - a.inName || (b.m.released ?? "").localeCompare(a.m.released ?? "") || a.m.id.localeCompare(b.m.id));
  return {
    notices: [...notices], among: models.size, found: good.length,
    models: good.slice(0, MOST).map(({ m, harnesses }) => ({
      id: m.id, harnesses, facts: [facts(m), m.textOnly && "takes no images", m.released && `released ${m.released}`].filter(Boolean).join(", "),
      // Anybody can propose a change to the catalog.
      ...(m.description ? { description: quoted(m.description, 110) } : {}),
    })),
  };
}
