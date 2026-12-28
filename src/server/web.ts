/** The UI's files: built from source, or taken from the compiled binary. */

import { bundle, once } from "../bundle.ts";
import { embedded } from "../embedded.ts";

export interface Asset {
  type: string;
  body: Uint8Array<ArrayBuffer>;
}

export async function buildWeb(minify = true): Promise<Record<string, Asset>> {
  const built = await bundle("The window", {
    entrypoints: [Bun.fileURLToPath(new URL("../web/index.html", import.meta.url))],
    target: "browser",
    minify,
    naming: { entry: "[name].[ext]", chunk: "[name]-[hash].[ext]", asset: "[name]-[hash].[ext]" },
    publicPath: "/",
    define: { "process.env.NODE_ENV": JSON.stringify(minify ? "production" : "development") },
  });
  const files: Record<string, Asset> = {};
  for (const out of built.outputs) files[out.path.replace(/^\.?\/?/, "/")] = { type: out.type, body: new Uint8Array(await out.arrayBuffer()) };
  // Lets a browser install it as an app, with a window of its own.
  const icon = await Bun.file(new URL("../web/icon.svg", import.meta.url)).bytes();
  const manifest = { name: "Mindhead", short_name: "Mindhead", start_url: "/", display: "standalone", background_color: "#12171b", theme_color: "#12171b", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }] };
  files["/icon.svg"] = { type: "image/svg+xml", body: icon as Uint8Array<ArrayBuffer> };
  // The bundler would give it a name of its own, so the link is put in here.
  const page = files["/index.html"]!;
  page.body = new TextEncoder().encode(new TextDecoder().decode(page.body).replace("</head>", '<link rel="manifest" href="/manifest.webmanifest"></head>'));
  files["/manifest.webmanifest"] = { type: "application/manifest+json", body: new TextEncoder().encode(JSON.stringify(manifest)) };
  return files;
}

let cache: Promise<Record<string, Asset>> | undefined;

export function webAssets(dev: boolean): Promise<Record<string, Asset>> {
  if (embedded.web) {
    return (cache ??= Promise.resolve(Object.fromEntries(Object.entries(embedded.web).map(([path, f]) => [path, { type: f.type, body: new Uint8Array(Buffer.from(f.base64, "base64")) }]))));
  }
  if (dev) return buildWeb(false);
  return built();
}

/** Kept once it is made, and tried again if it couldn't be. */
const built = once(() => buildWeb());
