/** Settings that belong to the controller's machine rather than to a project. */

import { existsSync, readFileSync } from "node:fs";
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

export function loadConfig(): Config {
  const file = paths.configFile();
  if (!existsSync(file)) return DEFAULTS;
  let own: Partial<Config>;
  try {
    own = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${err instanceof Error ? err.message : err}`);
  }
  return { ...DEFAULTS, ...own, build: { ...DEFAULTS.build, ...own.build } };
}
