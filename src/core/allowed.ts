/**
 * Which models a project's orchestrator may give its agents.
 *
 * A person can say, for each harness the crew may use, which models are
 * allowed. Nothing said means any model that the logins can serve, as it
 * always was. This is the one place that decides it, so that planning,
 * starting over, dispatching, taking over and status can't drift apart.
 */

import { sameModel } from "../shared/routing.ts";
import type { Crew, ProjectConfig } from "../shared/types.ts";
import type { Controller } from "./controller.ts";
import { harness as harnessOf } from "./harnesses.ts";
import { named } from "./models.ts";

/** The models a harness may use, if a person narrowed them down. None: any that the logins can serve. */
export function allowedOf(crew: Crew, harness: string): string[] | undefined {
  const list = crew.allowedModels?.[harness];
  if (!Array.isArray(list)) return undefined;
  // How the harness itself writes them, so that "minimax" and "minimax/MiniMax-M4" are one model.
  const models = list.filter((model): model is string => typeof model === "string").map((model) => named(harness, model) ?? model);
  return models.length ? [...new Set(models)] : undefined;
}

/** Why the crew doesn't let an agent run on this harness and model, or nothing when it does. Without a model it gets the usual one, which is looked at when it starts. */
export function refused(crew: Crew, harness: string, model: string | undefined): string | undefined {
  if (!crew.harnesses.includes(harness)) return `"${harness}" isn't one of the harnesses this project lets you use: ${crew.harnesses.join(", ")}`;
  const allowed = allowedOf(crew, harness);
  if (allowed && model && !allowed.some((id) => sameModel(id, named(harness, model) ?? model))) return `"${model}" isn't one of the models this project lets you use with ${harnessOf(harness).name}: ${allowed.join(", ")}`;
  return undefined;
}

/** Every model a harness may use in a project: the ones a person allowed, or else what the logins can serve. A service with too many to list is there by how its models are named. */
export function modelsFor(app: Controller, project: ProjectConfig, crew: Crew, harness: string, hostId: string): string[] {
  const allowed = allowedOf(crew, harness);
  if (allowed) return allowed.filter((m) => app.logins.permits(project.id, m));
  const { list, many } = app.logins.models({ harness, projectId: project.id, hostId });
  const named = (many ?? []).map((text) => /named (\S+\/<model>)$/.exec(text)?.[1]).filter((name): name is string => !!name);
  return [...list.map((m) => m.id), ...named];
}

/** The model a task gets when it asks for none: the one the person picked for the harness, the project's own, or what the logins leave. With a list of allowed models it has to be one of them, or the first one is taken. */
export function usualModel(app: Controller, project: ProjectConfig, crew: Crew, harness: string, hostId: string): string | undefined {
  const picked = crew.models?.[harness] || (harness === project.defaults.harness ? project.defaults.model : undefined);
  const usual = (picked ? named(harness, picked) : undefined) ?? app.logins.models({ harness, projectId: project.id, hostId }).usual;
  const allowed = allowedOf(crew, harness);
  if (usual && app.logins.permits(project.id, usual) && (!allowed || allowed.some((id) => sameModel(id, usual)))) return usual;
  return allowed?.find((m) => app.logins.permits(project.id, m));
}

/** The model for a task on this harness: the one it asks for, or the usual one if a person narrowed the models down. Otherwise none is settled here: the workspace does it when it starts, as it always did. */
export function modelFor(app: Controller, project: ProjectConfig, crew: Crew, harness: string, asked: string | undefined, hostId: string): string | undefined {
  if (!asked) {
    if (!allowedOf(crew, harness)) {
      const picked = crew.models?.[harness] || (harness === project.defaults.harness ? project.defaults.model : undefined);
      if (picked && !app.logins.permits(project.id, picked)) throw new Error("The key does not allow the usual model");
      return undefined;
    }
    const usual = usualModel(app, project, crew, harness, hostId);
    if (!usual) throw new Error("The key allows none of the models picked for this harness");
    return usual;
  }
  // Said now, while it can still pick another one, and not when the task's turn comes.
  const why = refused(crew, harness, asked);
  if (why) throw new Error(why);
  return app.logins.wanted({ harness, model: asked, projectId: project.id, hostId });
}
