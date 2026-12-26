import { mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AppState, Workspace } from "../../src/shared/types.ts";
import { statusIn } from "../../src/web/attention.ts";
import { ago, plural } from "../../src/web/format.ts";

const FILE = join(import.meta.dir, "../../src/web/store.ts");
/** By name, since a component may import any of them, and a file that is loaded for one test stays loaded for the others. */
const NAMES = [...readFileSync(FILE, "utf8").matchAll(/^export (?:const|(?:async )?function) (\w+)/gm)].map((m) => m[1]!);

/**
 * Puts a stand-in in the place of the UI's store, which wants a browser. What
 * it exports is all there: what is easily done without a browser works, and the
 * rest does nothing. A test says what else has to do something.
 *
 * In one process a stand-in stays for the files that come after. So each test
 * file that gets to the store calls this, and none loads the real one: whether
 * it would get that depends on which file came before.
 */
export function standIn(own: Record<string, unknown> & { useApp?: () => unknown } = {}): void {
  const state = () => own.useApp?.() as AppState;
  mock.module(FILE, () => ({
    ...Object.fromEntries(NAMES.map((n) => [n, () => {}])),
    ago, plural,
    current: state,
    useSeen: () => ({}), usePrefs: () => ({}), useToasts: () => [], useRoute: () => ({ page: "overview" }), useVisits: () => 0, useNarrow: () => false, useAtLeast: () => true,
    loadStored: (_key: string, fallback: unknown) => fallback, saveStored: () => {},
    useStored: (_key: string, fallback: unknown) => [fallback, () => {}],
    message: String,
    rpc: async () => ({}),
    attempt: async (job: () => Promise<unknown>) => ({ ok: true, value: await job() }),
    firstLine: (text?: string) => (text ?? "").trim().split("\n")[0]!,
    titleOf: (w: Workspace) => (w.role ? "Orchestrator" : w.name), fullTitle: (w: Workspace) => w.name,
    statusOf: (w: Workspace, seenAt?: number) => statusIn(state(), w, seenAt),
    summary: (w: Workspace) => w.agent.message ?? w.detail ?? "",
    ...own,
  }));
}
