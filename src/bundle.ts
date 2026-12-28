/**
 * Bundling from source, with a failure that says what is wrong.
 *
 * Bun's own says "Bundle failed" and keeps the reason in a list that nobody
 * gets to see. The most likely one is a package that a newer version of
 * Mindhead needs and that isn't installed yet, and then every start fails.
 */

type Options = Parameters<typeof Bun.build>[0];

/** Mindhead's own folder, where its packages are installed. */
const HOME = Bun.fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");

/** What is said of a bundle that failed: the first reasons, in a line each, and what to do about a missing package. */
export function bundleFailure(what: string, err: unknown): Error {
  const reasons = (err instanceof AggregateError ? err.errors : [err])
    .map((e) => (e instanceof Error || (e && typeof e === "object" && "message" in e) ? String((e as { message: unknown }).message) : String(e)).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const said = [...new Set(reasons)];
  const shown = said.slice(0, 3).join("; ") + (said.length > 3 ? `; and ${said.length - 3} more` : "");
  const missing = said.some((r) => /could not resolve|cannot find (module|package)/i.test(r));
  const told = shown || "Bun gave no reason";
  return new Error(`${what} couldn't be bundled: ${told}${/[.?!]$/.test(told) ? "" : "."}${missing ? ` A package that this version of Mindhead needs isn't installed. Run "bun install" in ${HOME}, then start it again.` : ""}`, { cause: err });
}

/** Bun.build, for `what`: "The program for the workspaces". */
export async function bundle(what: string, options: Options): Promise<Awaited<ReturnType<typeof Bun.build>>> {
  let built: Awaited<ReturnType<typeof Bun.build>>;
  try {
    built = await Bun.build({ ...options, throw: true });
  } catch (err) {
    throw bundleFailure(what, err);
  }
  if (!built.success) throw bundleFailure(what, new AggregateError(built.logs));
  return built;
}

/** Made once and kept. A failure isn't kept: what was missing may be there the next time. */
export function once<T>(make: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | undefined;
  return () => {
    const now = (kept ??= make());
    now.catch(() => { if (kept === now) kept = undefined; });
    return now;
  };
}
