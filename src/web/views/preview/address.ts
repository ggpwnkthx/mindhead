/** What is in the address bar, and what a person types into it. */

/** The path of an address, if it is at one of these origins. */
export function pathIn(address: string, origins: readonly string[]): string | undefined {
  try {
    const url = new URL(address);
    return origins.includes(url.origin) ? url.pathname + url.search + url.hash : undefined;
  } catch { return undefined; }
}

/** A path, or an address on this machine with one of the ports that lead to the page. `undefined` for anywhere else. */
export function addressIn(typed: string, ports: readonly number[]): string | undefined {
  const text = typed.trim();
  const full = /^https?:\/\//i.test(text) ? text : /^(localhost|127\.0\.0\.1):\d+/i.test(text) ? `http://${text}` : undefined;
  try {
    // Two slashes at the front would be another host.
    const url = full ? new URL(full) : new URL(`http://localhost/${text.replace(/^[/\\]+/, "")}`);
    if (full && !(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".localhost") ? ports.includes(Number(url.port || 80)) : false)) return undefined;
    return url.pathname.replace(/^\/+/, "/") + url.search + url.hash;
  } catch { return undefined; }
}
