/** Settings that belong to the controller's machine rather than to a project. */

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { UsageBias } from "../shared/types.ts";
import { services } from "./providers.ts";
import { paths } from "./paths.ts";

export interface Config {
  /** What every image is built from. */
  baseImage: string;
  build: {
    /** "host" for machines where builds only reach the network that way. */
    network?: string;
    /** Path of a PEM file with extra certificate authorities, for networks that inspect TLS. */
    caFile?: string;
    /** An npm registry mirror. */
    registry?: string;
  };
  /** Hosts always reachable from an allowlisted workspace, on top of the harness's own. */
  allow: string[];
  /** Where to read what models there are and what they cost, at each start. Empty: nowhere. */
  modelCatalog: string;
  usageBias?: Record<string, UsageBias>;
  /** Whether the public skill repositories that come with Mindhead are added, and fetched from GitHub. */
  defaultSkillRepos: boolean;
}

const DEFAULTS: Config = {
  baseImage: "docker.io/library/ubuntu:26.04",
  build: {},
  allow: ["registry.npmjs.org", "pypi.org", "files.pythonhosted.org", "crates.io", "static.crates.io", "index.crates.io", "proxy.golang.org", "sum.golang.org"],
  modelCatalog: "https://models.dev/api.json",
  defaultSkillRepos: true,
};

function settings(): Partial<Config> {
  const file = paths.configFile();
  if (!existsSync(file)) return {};
  let own: Partial<Config>;
  try {
    own = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${err instanceof Error ? err.message : err}`);
  }
  if (!own || typeof own !== "object" || Array.isArray(own)) throw new Error(`${file} must contain an object`);
  if (own.usageBias !== undefined) {
    own.usageBias = Object.fromEntries(Object.entries(own.usageBias ?? {}).filter(([id, bias]) =>
      services().has(id) && (bias === "less" || bias === "more")));
  }
  return own;
}

/** Keep the person's other settings, including any edits made since startup. */
export function saveUsageBias(change?: { provider: string; bias: UsageBias | "none" }): Map<string, UsageBias> {
  const own = settings();
  const biases = new Map(Object.entries(own.usageBias ?? {}));
  if (change) {
    const { provider, bias } = change;
    if (!services().has(provider)) throw new Error(`there is no provider "${provider}"`);
    if (bias === "none") biases.delete(provider);
    else if (bias === "less" || bias === "more") biases.set(provider, bias);
    else throw new Error("usage bias must be less, more or none");
  } else biases.clear();
  if (biases.size) own.usageBias = Object.fromEntries(biases);
  else delete own.usageBias;
  const file = paths.configFile();
  writeFileSync(file + ".new", JSON.stringify(own, null, 2) + "\n", { mode: 0o600 });
  renameSync(file + ".new", file);
  return biases;
}

export function loadConfig(): Config {
  const own = settings();
  return { ...DEFAULTS, ...own, build: { ...DEFAULTS.build, ...own.build } };
}
