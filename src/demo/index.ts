/** Demo mode: the real server and window, with made-up state instead of containers, hosts and logins. */

import type { Asset } from "../server/web.ts";
import type { Demo } from "../server/server.ts";
import { demoApi } from "./api.ts";
import { DemoBackend } from "./backend.ts";
import { previewServer } from "./preview.ts";
import { demoState } from "./state.ts";

export const DEMO_PORT = 4320;

/**
 * The window wants a token before it connects. Any will do here, and it is put
 * in place by a script of its own, since the page allows no inline ones.
 */
const SIGN_IN = 'localStorage.setItem("mindhead.token", JSON.stringify("demo"));';

export function signedIn(assets: Record<string, Asset>): Record<string, Asset> {
  const page = assets["/index.html"]!;
  const text = new TextDecoder().decode(page.body).replace("<head>", '<head><script src="/demo-sign-in.js"></script>');
  return {
    ...assets,
    "/index.html": { ...page, body: new TextEncoder().encode(text) },
    "/demo-sign-in.js": { type: "text/javascript; charset=utf-8", body: new TextEncoder().encode(SIGN_IN) },
  };
}

export function createDemo(): Demo {
  const preview = previewServer();
  const app = new DemoBackend(demoState({ previewPort: preview.port }));
  return {
    app,
    api: demoApi(app, preview.port, preview.dataPort),
    assets: signedIn,
    stop: () => preview.stop(),
  };
}
