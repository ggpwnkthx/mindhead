/**
 * The images, built on the host that runs them.
 *
 *   base ─ harness-<x> ─ run-<x>      what a workspace runs
 *        └ core                       the egress gate and the git helper
 *   engine-<high|low>                 the nested engine
 *   vm                                QEMU and firmware
 *
 * A tag is the hash of everything that went in, so a tag that exists is
 * right by definition, and an upgrade builds next to what is in use.
 */

import { existsSync, readFileSync } from "node:fs";
import type { Harness, HostFacts } from "../shared/types.ts";
import type { Engine } from "./engine.ts";
import { loadConfig } from "../core/config.ts";
import { guestBundle } from "../guest-bundle.ts";
import base from "../../images/base.Containerfile" with { type: "text" };
import harnessFile from "../../images/harness.Containerfile" with { type: "text" };
import runFile from "../../images/run.Containerfile" with { type: "text" };
import runCustomFile from "../../images/run-custom.Containerfile" with { type: "text" };
import vmFile from "../../images/vm.Containerfile" with { type: "text" };
import vmServer from "../../images/vm.py" with { type: "text" };
import vmShim from "../../images/vm.c" with { type: "text" };
import engineFile from "../../images/engine.Containerfile" with { type: "text" };
import prepare from "../../images/prepare.sh" with { type: "text" };
import init from "../../images/init.sh" with { type: "text" };
import compat from "../../images/compat.sh" with { type: "text" };
import dockerShim from "../../images/docker.sh" with { type: "text" };
import podmanShim from "../../images/podman.sh" with { type: "text" };
import mindheadShim from "../../images/mindhead.sh" with { type: "text" };
import engineEntry from "../../images/engine.sh" with { type: "text" };
import containersConf from "../../images/containers.conf" with { type: "text" };
import storageConf from "../../images/storage.conf" with { type: "text" };
import registriesConf from "../../images/registries.conf" with { type: "text" };
import orchestrator from "../../images/orchestrator.md" with { type: "text" };
import findSkills from "../../images/find-skills.md" with { type: "text" };
import skill from "../../images/skill.md" with { type: "text" };

/**
 * Which ids the containers inside a nested engine get.
 *
 * high: on a rootful engine a container's ids are the host's ids. This
 *       range is above what useradd, systemd and other container tools hand
 *       out, so a nested container's processes match no account at all.
 * low:  a rootless (or remapped) engine only has 65536 ids to give, and
 *       they are already not the host's. The gap is the engine's own user.
 */
const SUBIDS = { high: "2000000000:65536", low: "1:58999 59001:6535" };

export function subidRange(facts: Pick<HostFacts, "userns">): keyof typeof SUBIDS {
  return facts.userns ? "low" : "high";
}

const hash = (value: unknown) => new Bun.CryptoHasher("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 12);
const REPO = "localhost/mindhead";

export type Progress = (line: string) => void;

const running = new Map<string, Promise<void>>();

/** Builds an image unless it's there. Two callers that want the same one share the build. */
async function ensure(engine: Engine, { tag, files, args, labels }: Recipe, role: string, say: string, onLine?: Progress): Promise<string> {
  const key = `${engine.transport.label}\0${engine.name}\0${tag}`;
  let job = running.get(key);
  if (!job) {
    job = (async () => {
      if (await engine.hasImage(tag)) return;
      onLine?.(say);
      await engine.build(tag, files, { args, network: loadConfig().build.network, labels: { "mindhead.image": role, ...labels }, onLine });
    })().finally(() => running.delete(key));
    running.set(key, job);
  }
  await job;
  return tag;
}

function extraCa(): string {
  const file = loadConfig().build.caFile;
  if (!file) return "";
  if (!existsSync(file)) throw new Error(`the certificate file ${file} (build.caFile) does not exist`);
  return readFileSync(file, "utf8");
}

/** An image before it is built: what goes in, and so what it's called. */
interface Recipe {
  tag: string;
  files: Record<string, string>;
  args: Record<string, string>;
  /** Which harness is in it, so that older ones can be told from the current. They don't change what it is. */
  labels?: Record<string, string>;
}

const VERSION = "mindhead.version", HARNESS = "mindhead.harness";
const marked = (r: Recipe, h: Harness, version = ""): Recipe => ({ ...r, labels: { [HARNESS]: h.id, [VERSION]: version } });

const recipe = (name: string, files: Recipe["files"], args: Recipe["args"], more?: unknown): Recipe => ({ tag: `${REPO}/${name}:${hash([files, args, more])}`, files, args });

function baseRecipe(): Recipe {
  const config = loadConfig();
  const files = {
    Dockerfile: base, "vm.c": vmShim, "extra-ca.crt": extraCa(), "prepare.sh": prepare, "init.sh": init, "compat.sh": compat,
    "docker.sh": dockerShim, "podman.sh": podmanShim, "mindhead.sh": mindheadShim,
  };
  return recipe("base", files, { BASE: config.baseImage, ...(config.build.registry ? { REGISTRY: config.build.registry } : {}) });
}

/** The version is the one that was the latest when Mindhead last asked. Without one, it's whatever is the latest when it is built. */
interface Which { epoch: string; version?: string }

function harnessRecipe(h: Harness, { epoch, version }: Which): Recipe {
  const from = baseRecipe();
  if (!h.npm && !h.install) return from;
  const { registry } = loadConfig().build;
  return marked(recipe(`harness-${h.id}`, { Dockerfile: harnessFile }, { FROM: from.tag, HARNESS_NPM: h.npm && version ? `${h.npm}@${version}` : (h.npm ?? ""), HARNESS_BIN: h.bin, HARNESS_INSTALL: h.install ?? "", EPOCH: epoch, ...(registry ? { REGISTRY: registry } : {}) }), h, version);
}

/** What makes any image one of ours. */
const guestFiles = async () => ({ "guest.js": await guestBundle(), "skill.md": skill, "find-skills.md": findSkills, "orchestrator.md": orchestrator });

async function runRecipe(h: Harness, which: Which): Promise<Recipe> {
  return marked(recipe(`run-${h.id}`, { Dockerfile: runFile, ...(await guestFiles()) }, { FROM: harnessRecipe(h, which).tag }), h, which.version);
}

async function coreRecipe(): Promise<Recipe> {
  return recipe("core", { Dockerfile: runFile, ...(await guestFiles()) }, { FROM: baseRecipe().tag });
}

function vmRecipe(): Recipe {
  return recipe("vm", { Dockerfile: vmFile, "vm.py": vmServer, "extra-ca.crt": extraCa() }, { BASE: loadConfig().baseImage });
}

function engineRecipe(facts: Pick<HostFacts, "userns">): Recipe {
  const range = subidRange(facts);
  const files = {
    Dockerfile: engineFile, "extra-ca.crt": extraCa(), "engine.sh": engineEntry,
    "containers.conf": containersConf, "storage.conf": storageConf, "registries.conf": registriesConf,
  };
  return recipe(`engine-${range}`, files, { BASE: loadConfig().baseImage, SUBIDS: SUBIDS[range] });
}

const make = (engine: Engine, r: Recipe, role: string, say: string, onLine?: Progress) => ensure(engine, r, role, say, onLine);

export async function ensureBase(engine: Engine, onLine?: Progress): Promise<string> {
  return make(engine, baseRecipe(), "base", "Building the base image (only the first time on this host)", onLine);
}

async function ensureHarness(engine: Engine, h: Harness, which: Which, onLine?: Progress): Promise<string> {
  const from = await ensureBase(engine, onLine);
  const r = harnessRecipe(h, which);
  return r.tag === from ? from : make(engine, r, "harness", `Installing ${h.name}${which.version ? ` ${which.version}` : ""}`, onLine);
}

/** The image for a workspace: harness, supervisor, and the project's own image under it when it has one. */
export async function ensureRun(engine: Engine, h: Harness, opts: Which & { image?: string; onLine?: Progress }): Promise<string> {
  const from = await ensureHarness(engine, h, opts, opts.onLine);
  if (!opts.image) return make(engine, await runRecipe(h, opts), "run", "Adding the supervisor", opts.onLine);
  if (!/^[a-z0-9][A-Za-z0-9._:/@-]{0,250}$/.test(opts.image)) throw new Error(`"${opts.image}" is not a valid image name`);
  // Pull by hand, so that the tag can depend on what the name means right now.
  if (!(await engine.hasImage(opts.image))) {
    opts.onLine?.(`Pulling ${opts.image}`);
    await engine.exec(["pull", opts.image], { onLine: opts.onLine, timeoutMs: 30 * 60_000 });
  }
  const id = (await engine.exec(["image", "inspect", "--format", "{{.Id}}", opts.image], { timeoutMs: 30_000 })).stdout.trim();
  const files = { Dockerfile: runCustomFile, ...(await guestFiles()) };
  return make(engine, marked(recipe(`run-${h.id}`, files, { FROM: from, IMAGE: opts.image }, id), h, opts.version), "run", `Preparing ${opts.image}`, opts.onLine);
}

/** The base and the supervisor, for our own small containers. */
export async function ensureCore(engine: Engine, onLine?: Progress): Promise<string> {
  await ensureBase(engine, onLine);
  return make(engine, await coreRecipe(), "core", "Adding the supervisor", onLine);
}

export function ensureVm(engine: Engine, onLine?: Progress): Promise<string> {
  return make(engine, vmRecipe(), "vm", "Building QEMU and firmware", onLine);
}

export async function ensureNestedEngine(engine: Engine, onLine?: Progress): Promise<string> {
  return make(engine, engineRecipe(engine.facts), "engine", "Building the nested container engine (only the first time on this host)", onLine);
}

/** Takes away a harness's images in other versions, unless a container uses them. Each is some hundred megabytes. */
export async function dropVersions(engine: Engine, id: string, keep: string): Promise<string[]> {
  const list = async (label: string) => (await engine.exec(["images", "--filter", `label=${label}`, "--format", "{{.Repository}}:{{.Tag}}"], { timeoutMs: 60_000 })).stdout.split("\n").filter((t) => t.startsWith(`${REPO}/`));
  const current = new Set(await list(`${VERSION}=${keep}`));
  const old = (await list(`${HARNESS}=${id}`)).filter((t) => !current.has(t));
  const gone: string[] = [];
  // What a workspace runs is made of the harness's.
  for (const tag of old.sort((a, b) => Number(a.includes("/harness-")) - Number(b.includes("/harness-")))) if ((await engine.exec(["rmi", tag], { allowFailure: true, timeoutMs: 120_000 })).code === 0) gone.push(tag);
  return gone;
}

/** Takes away outdated images of ours that no container uses. The current ones stay, used or not. */
export async function pruneImages(engine: Engine, harnesses: ({ harness: Harness } & Which)[]): Promise<string[]> {
  const keep = new Set([baseRecipe().tag, (await coreRecipe()).tag, engineRecipe(engine.facts).tag, vmRecipe().tag]);
  for (const { harness, ...which } of harnesses) {
    keep.add(harnessRecipe(harness, which).tag);
    keep.add((await runRecipe(harness, which)).tag);
  }
  // What was built on something else goes first, so that it is free by its turn.
  const order = ["run-", "core", "harness-", "engine-", "base"];
  const rank = (tag: string) => order.findIndex((name) => tag.slice(REPO.length + 1).startsWith(name));
  const { stdout } = await engine.exec(["images", "--filter", "label=mindhead.managed=1", "--format", "{{.Repository}}:{{.Tag}}"], { timeoutMs: 60_000 });
  const removed: string[] = [];
  for (const tag of stdout.split("\n").filter((t) => t.startsWith(`${REPO}/`) && !keep.has(t)).sort((a, b) => rank(a) - rank(b))) {
    // Without -f the engine refuses to take away what a container uses.
    if ((await engine.exec(["rmi", tag], { allowFailure: true, timeoutMs: 120_000 })).code === 0) removed.push(tag);
  }
  return removed;
}
