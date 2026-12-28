/**
 * Where a choice comes from. There are three levels, and each goes before the
 * one above it: what holds everywhere in Mindhead, what a project says, and
 * what is said for one agent. A choice is made once, at its level, and holds
 * below it until somebody says otherwise there. Plain functions, for the tests.
 */

import type { AppState, EgressMode, ProjectConfig, VmMode } from "../shared/types.ts";
import { kvmUnavailable } from "./vms.ts";

export type Level = "app" | "project" | "agent";

export interface Held<T> {
  value: T;
  /** The level that says so. */
  from: Level;
  /** What would hold if nothing was said for this agent. */
  under?: T;
}

/** By harness. An empty one is the harness's own choice, and none is the project's. */
export type Picked = Record<string, string | undefined>;

/** What was said for one agent. What isn't in here follows the project. */
export interface Own { harnesses?: string[]; models?: Picked; hostId?: string; mode?: EgressMode; allow?: string[]; nested?: boolean; vms?: VmMode }

/** Everything a new agent starts with, in the order in which it is shown. */
export interface Start {
  harnesses: Held<string[]>;
  models: Record<string, Held<string>>;
  /** Nothing if no host is online. */
  hostId: Held<string | undefined>;
  mode: Held<EgressMode>;
  allow: Held<string[]>;
  nested: Held<boolean>;
  vms: Held<VmMode>;
  /** Why a KVM request would run emulated on the chosen host. */
  kvmUnavailable?: string;
  /** Why there can't be containers on that host, whatever anybody says. */
  cant?: string;
}

type Known = Pick<AppState, "hosts" | "harnesses" | "models">;

/** An empty value means that nobody picks one, and the harness does. */
export function modelFor(app: Pick<AppState, "models">, p: ProjectConfig, harness: string, own?: string): Held<string> {
  const usual = app.models[p.id]?.[harness]?.usual ?? "";
  // A model is a harness's: the project's says nothing about another one.
  const project = harness === p.defaults.harness ? p.defaults.model : undefined;
  const without = project || usual;
  return own === undefined ? { value: without, from: project ? "project" : "app" } : { value: own || usual, from: "agent", under: without };
}

export function startOf(app: Known, p: ProjectConfig, own: Own = {}): Start {
  const d = p.defaults;
  const held = <T>(project: T, mine: T | undefined): Held<T> => (mine === undefined ? { value: project, from: "project" } : { value: mine, from: "agent", under: project });
  // One that was picked some time ago may be gone.
  const mine = own.harnesses?.filter((id) => app.harnesses.some((h) => h.id === id));
  const harnesses = held([d.harness], mine?.length ? mine : undefined);
  const online = app.hosts.filter((h) => h.state === "online");
  const on = (id: string | undefined) => online.some((h) => h.id === id);
  // Without the project's host, any that is there will do, and the box says so.
  const usual: Held<string | undefined> = on(d.host) ? { value: d.host, from: "project" } : { value: online[0]?.id, from: "app" };
  const hostId: Held<string | undefined> = on(own.hostId) ? { value: own.hostId, from: "agent", under: d.host } : usual;
  const facts = online.find((h) => h.id === hostId.value)?.facts;
  const nesting = facts?.nesting;
  const cant = nesting && !nesting.ok ? (nesting.reason ?? "This host can't do that") : undefined;
  const nested = held(d.nested, own.nested);
  return {
    harnesses,
    models: Object.fromEntries(harnesses.value.map((h) => [h, modelFor(app, p, h, own.models?.[h])])),
    hostId,
    mode: held(d.egress.mode, own.mode),
    allow: held(d.egress.allow, own.allow),
    nested: cant ? { ...nested, value: false } : nested,
    vms: held(d.vms ?? "off", own.vms),
    kvmUnavailable: hostId.value ? kvmUnavailable(facts?.kvm) : undefined,
    cant,
  };
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Only what is different from the project. The same as the project's is no
 * choice of its own: it goes on following when the project's changes.
 */
export function differing(app: Known, p: ProjectConfig, own: Own): Own {
  const d = p.defaults;
  const models = Object.entries(own.models ?? {}).filter(([h, m]) => m !== undefined && modelFor(app, p, h, m).value !== modelFor(app, p, h).value);
  return {
    ...(own.harnesses?.length && !same(own.harnesses, [d.harness]) ? { harnesses: own.harnesses } : {}),
    ...(models.length ? { models: Object.fromEntries(models) } : {}),
    ...(own.hostId && own.hostId !== d.host ? { hostId: own.hostId } : {}),
    ...(own.mode && own.mode !== d.egress.mode ? { mode: own.mode } : {}),
    ...(own.allow && !same(own.allow, d.egress.allow) ? { allow: own.allow } : {}),
    ...(own.nested !== undefined && own.nested !== d.nested ? { nested: own.nested } : {}),
    ...(own.vms !== undefined && own.vms !== (d.vms ?? "off") ? { vms: own.vms } : {}),
  };
}

/** One more choice for the agent. One that is undefined goes back to the project's; a model only says something about its own harness. */
export const chosen = (app: Known, p: ProjectConfig, own: Own, patch: Own): Own =>
  differing(app, p, { ...own, ...patch, ...(patch.models ? { models: { ...own.models, ...patch.models } } : {}) });

/** The same choices, when they are made for the project: what its defaults become. */
export function toDefaults(d: ProjectConfig["defaults"], own: Own): Partial<ProjectConfig["defaults"]> {
  const harness = own.harnesses?.[0];
  const model = own.models?.[harness ?? d.harness];
  return {
    ...(harness ? { harness } : {}),
    ...(model !== undefined ? { model } : {}),
    ...(own.hostId ? { host: own.hostId } : {}),
    ...(own.mode || own.allow ? { egress: { mode: own.mode ?? d.egress.mode, allow: own.allow ?? d.egress.allow } } : {}),
    ...(own.nested !== undefined ? { nested: own.nested } : {}),
    ...(own.vms !== undefined ? { vms: own.vms } : {}),
  };
}

/** The words for it, next to a choice. `app` says who decides when nobody did, and `under` what the project has. */
export function origin(h: { from: Level }, at: "project" | "agent", say: { project: string; app: string; under?: string; last?: boolean }): string {
  if (h.from === "app") return say.app;
  if (at === "project") return "";
  if (h.from === "project") return `From ${say.project}`;
  return `${say.last ? "As last time" : "Only this agent"}${say.under ? `. ${say.project} has ${say.under}` : ""}`;
}

/** Everything in a box for allowed hosts. */
export const hostsIn = (text: string): string[] => text.split(/[\s,]+/).filter(Boolean);
