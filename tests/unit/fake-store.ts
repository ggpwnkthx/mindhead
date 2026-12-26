import { mock } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import type { AppState, Workspace } from "../../src/shared/types.ts";
import { statusIn } from "../../src/web/attention.ts";
import { ago, plural } from "../../src/web/format.ts";

const WEB = join(import.meta.dir, "../../src/web");
const FILE = join(WEB, "store.ts");
/** By name, since a component may import any of them, and a file that is loaded for one test stays loaded for the others. */
const NAMES = [...readFileSync(FILE, "utf8").matchAll(/^export (?:const|(?:async )?function) (\w+)/gm)].map((m) => m[1]!);

/**
 * The icons and the terminal are a third of what a page takes to load, and no
 * test looks at either: the one has thousands of icons in one file, the other
 * wants a browser. So an icon is an empty picture here, with what the page says
 * about it (its class, its label).
 */
function withoutPictures(): void {
  const icon = ({ size: _, ...rest }: { size?: unknown }) => createElement("svg", rest);
  const used = new Set<string>();
  for (const file of readdirSync(WEB, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const [, names] of readFileSync(join(WEB, file), "utf8").matchAll(/^import \{([^}]*)\} from "lucide-react";/gm)) for (const name of names!.split(",")) if (!name.includes("type ")) used.add(name.trim().split(" as ")[0]!);
  }
  used.delete("");
  mock.module("lucide-react", () => Object.fromEntries([...used].map((name) => [name, icon])));
  for (const [file, name] of [["xterm", "Terminal"], ["addon-fit", "FitAddon"], ["addon-search", "SearchAddon"], ["addon-webgl", "WebglAddon"], ["addon-web-links", "WebLinksAddon"]]) mock.module(`@xterm/${file}`, () => ({ [name!]: class {} }));
}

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
  withoutPictures();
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
