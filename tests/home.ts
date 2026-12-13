/** Before anything else in every test: nothing of the person who runs them is read or written. */

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.MINDHEAD_HOME = mkdtempSync(join(tmpdir(), "mindhead-test-"));

/** Nor does any of them ask a public server for something. */
export const OFFLINE = JSON.stringify({ modelCatalog: "", build: { registry: "http://127.0.0.1:9" } });
mkdirSync(join(process.env.MINDHEAD_HOME, "config"));
writeFileSync(join(process.env.MINDHEAD_HOME, "config/config.json"), OFFLINE);
