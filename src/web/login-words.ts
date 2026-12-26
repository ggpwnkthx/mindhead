/** What there is to say about logins in a few words. */

import type { AppState } from "../shared/types.ts";
import { loginTrouble } from "./status.ts";

export const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? ""));

/** The providers a harness works with. */
export const loginsOf = (app: AppState, harness: string) => app.logins.filter((l) => l.harnesses.some((h) => h.id === harness));

/** What a harness would work with in a project, in a few words. */
export function loginNote(app: AppState, harness: string, projectId: string): string | undefined {
  const all = loginsOf(app, harness);
  if (!all.length) return undefined;
  const reads = app.harnesses.find((h) => h.id === harness)?.secrets ?? [];
  const with_ = all.flatMap((l) => {
    const own = l.keyName && reads.includes(l.keyName) && app.secrets.some((s) => s.scope === projectId && s.name === l.keyName);
    const gets = own ? "key" : l.harnesses.find((h) => h.id === harness)!.gets;
    return gets ? [gets === "key" ? `${l.name} key` : loginTrouble(l) ? `${l.name}, needs a new sign-in` : l.name] : [];
  });
  return with_.length ? `With ${with_.length > 2 ? `${with_.slice(0, 2).join(", ")} and ${with_.length - 2} more` : list(with_)}` : all.some((l) => l.own.length) ? "Signed in in one workspace only" : "Not signed in yet";
}
