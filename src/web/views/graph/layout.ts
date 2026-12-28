/** Task names are unique within a project. IDs keep edges and focus stable across updates. */
export interface PlanTask {
  id: string;
  name: string;
  after: readonly string[];
  /** Earlier tasks that led to this one. Names that aren't in the plan are left out of the drawing. */
  because?: readonly string[];
}

export interface Edge {
  from: string;
  to: string;
  /** "after": `to` waits for `from`. "because": it only came from it, and never waits. */
  kind: "after" | "because";
  /** Part of a loop, so it can't lead from left to right. */
  cycle: boolean;
}

export interface Plan {
  /** The columns, left to right: each task after all it waits for and all it came from. */
  layers: string[][];
  /** Tasks without any edge, by name. They are in no column. */
  alone: string[];
  /** Where a pair has both kinds, only the one of waiting is here. */
  edges: Edge[];
  /** Waiting only, as all that is said about what blocks what. */
  upstream: Map<string, string[]>;
  downstream: Map<string, string[]>;
  /** What each task came from, and what came from it. */
  origins: Map<string, string[]>;
  offspring: Map<string, string[]>;
  missing: Map<string, string[]>;
  /** Tasks in a loop of waiting. A loop that an origin closes holds nothing up. */
  cyclic: Set<string>;
  /** All tasks in the columns that waiting alone gives, for the critical chain. */
  rounds: string[][];
}

type Neighbors = Map<string, string[]>;

function walk(
  start: string, neighbors: ReadonlyMap<string, string[]>, seen: Set<string>, finish: (id: string) => void,
) {
  seen.add(start);
  const stack = [{ id: start, next: 0 }];
  while (stack.length) {
    const frame = stack.at(-1)!;
    const id = neighbors.get(frame.id)?.[frame.next++];
    if (id === undefined) {
      finish(frame.id);
      stack.pop();
    } else if (!seen.has(id)) {
      seen.add(id);
      stack.push({ id, next: 0 });
    }
  }
}

function orderLayers(layers: string[][], upstream: Map<string, string[]>, downstream: Map<string, string[]>) {
  const ranks = new Map<string, number>();
  const rank = (layer: string[]) => layer.forEach((id, i) => ranks.set(id, (i + 0.5) / layer.length));
  layers.forEach(rank);
  for (let pass = 0; pass < 4; pass++) {
    const forward = pass % 2 === 0;
    for (let step = 1; step < layers.length; step++) {
      const i = forward ? step : layers.length - 1 - step;
      const layer = layers[i]!;
      const neighbors = forward ? upstream : downstream;
      const barycenter = new Map(layer.map((id) => {
        const adjacent = neighbors.get(id)!;
        const sum = adjacent.reduce((total, other) => total + ranks.get(other)!, 0);
        return [id, adjacent.length ? sum / adjacent.length : ranks.get(id)!];
      }));
      layer.sort((a, b) => barycenter.get(a)! - barycenter.get(b)!);
      rank(layer);
    }
  }
}

/** Says the same for tasks with the same followers. One without any is a family of its own. */
export function familiesOf(edges: readonly Edge[]): (id: string) => string {
  const followers = Map.groupBy(edges.filter((edge) => !edge.cycle), (edge) => edge.from);
  return (id) => JSON.stringify(followers.get(id)?.map((edge) => edge.to).sort() ?? id);
}

/** Which loop each task is in, by number. A task in no loop has a number of its own, and edges lead from lower numbers to higher ones. */
function groupsOf(ids: readonly string[], upstream: Neighbors, downstream: Neighbors): Map<string, number> {
  // Two walks group cycles. Between groups every edge can move to a later layer.
  const finished: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) if (!seen.has(id)) walk(id, downstream, seen, (node) => finished.push(node));
  seen.clear();
  const groupOf = new Map<string, number>();
  let group = 0;
  for (const id of finished.reverse()) {
    if (seen.has(id)) continue;
    walk(id, upstream, seen, (node) => groupOf.set(node, group));
    group++;
  }
  return groupOf;
}

/** Puts each task after all that `edges` lead from. Those of a loop don't count, but a loop of waiting stays in one column. */
function arrange(ids: readonly string[], edges: readonly Edge[], loops: ReadonlyMap<string, number>): string[][] {
  const forward = edges.filter((edge) => !edge.cycle);
  const up: Neighbors = new Map(ids.map((id) => [id, []]));
  const down: Neighbors = new Map(ids.map((id) => [id, []]));
  for (const { from, to } of forward) {
    up.get(to)!.push(from);
    down.get(from)!.push(to);
  }
  const members = Map.groupBy(ids, (id) => loops.get(id)!);
  const open = new Map([...members.keys()].map((group) => [group, 0]));
  for (const { to } of forward) open.set(loops.get(to)!, open.get(loops.get(to)!)! + 1);
  const depth = new Map([...open.keys()].map((group) => [group, 0]));
  const ready = [...open.keys()].filter((group) => !open.get(group));
  const layers: string[][] = [];
  for (let group = ready.pop(); group !== undefined; group = ready.pop()) {
    const own = depth.get(group)!;
    for (const from of members.get(group)!) {
      (layers[own] ??= []).push(from);
      for (const to of down.get(from)!) {
        const next = loops.get(to)!;
        depth.set(next, Math.max(depth.get(next)!, own + 1));
        open.set(next, open.get(next)! - 1);
        if (!open.get(next)) ready.push(next);
      }
    }
  }
  // Seed ties by ID so the order does not depend on the state or arrival order.
  for (const layer of layers) layer.sort();
  orderLayers(layers, up, down);
  // Barycenters can tie by chance, so a family is put together at the end, where the first of it is.
  const family = familiesOf(edges);
  return layers.map((layer) => [...Map.groupBy(layer, family).values()].flat());
}

export function layoutPlan(tasks: readonly PlanTask[]): Plan {
  const ordered = [...tasks].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const ids = ordered.map((task) => task.id);
  const names = new Map(ordered.map((task) => [task.name, task.id]));
  const none = (): Neighbors => new Map(ids.map((id) => [id, []]));
  const upstream = none(), downstream = none(), origins = none(), offspring = none();
  const missing = new Map<string, string[]>();
  for (const task of ordered) {
    for (const name of [...new Set(task.after)].sort()) {
      const from = names.get(name);
      if (from === undefined) {
        const unknown = missing.get(task.id) ?? [];
        unknown.push(name);
        missing.set(task.id, unknown);
      } else {
        upstream.get(task.id)!.push(from);
        downstream.get(from)!.push(task.id);
      }
    }
    for (const name of [...new Set(task.because)].sort()) {
      const from = names.get(name);
      if (from === undefined || from === task.id) continue;
      origins.get(task.id)!.push(from);
      offspring.get(from)!.push(task.id);
    }
  }

  const loops = groupsOf(ids, upstream, downstream);
  const waiting = ids.flatMap((from) => downstream.get(from)!.map((to): Edge => ({ from, to, kind: "after", cycle: loops.get(from) === loops.get(to) })));
  const cyclic = new Set(waiting.filter((edge) => edge.cycle).flatMap(({ from, to }) => [from, to]));
  // Where an origin would close a loop it gives way, and waiting alone says who stands on the left.
  const either = groupsOf(ids, merged(upstream, origins), merged(downstream, offspring));
  const came = ids.flatMap((from) => offspring.get(from)!.filter((to) => !downstream.get(from)!.includes(to))
    .map((to): Edge => ({ from, to, kind: "because", cycle: either.get(from) === either.get(to) })));
  const edges = [...waiting, ...came];

  const tied = new Set(edges.flatMap(({ from, to }) => [from, to]));
  const placed = ids.filter((id) => tied.has(id) || missing.has(id));
  const alone = ordered.filter(({ id }) => !tied.has(id) && !missing.has(id))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).map(({ id }) => id);
  return { layers: arrange(placed, edges, loops), alone, edges, upstream, downstream, origins, offspring, missing, cyclic, rounds: arrange(ids, waiting, loops) };
}

const merged = (a: Neighbors, b: Neighbors): Neighbors => new Map([...a].map(([id, list]) => [id, [...new Set([...list, ...b.get(id)!])]]));

/** All that leads to a task and all that it leads to, by waiting and by origin. */
export function relatives(plan: Plan, id: string) {
  function reach(neighbors: Neighbors) {
    const seen = new Set<string>();
    walk(id, neighbors, seen, () => {});
    seen.delete(id);
    return seen;
  }
  return { upstream: reach(merged(plan.upstream, plan.origins)), downstream: reach(merged(plan.downstream, plan.offspring)) };
}

/** What is left when only one task is shown: itself and its relatives. */
export function around(plan: Plan, id: string): Set<string> {
  const { upstream, downstream } = relatives(plan, id);
  return new Set([id, ...upstream, ...downstream]);
}

/** The longest path of unfinished tasks along edges of waiting between cycle groups. What a task came from holds nothing up. */
export function criticalChain(plan: Plan, remaining: ReadonlySet<string>): string[] {
  const best = new Map<string, { length: number; before?: string }>();
  let last: string | undefined;
  for (const layer of plan.rounds) {
    const together = new Set(layer);
    for (const id of layer) {
      if (!remaining.has(id)) continue;
      let path: { length: number; before?: string } = { length: 1 };
      for (const before of plan.upstream.get(id)!) {
        const previous = best.get(before);
        if (!together.has(before) && previous && previous.length + 1 > path.length) {
          path = { length: previous.length + 1, before };
        }
      }
      best.set(id, path);
      if (last === undefined || path.length > best.get(last)!.length) last = id;
    }
  }
  const chain: string[] = [];
  while (last !== undefined) {
    chain.push(last);
    last = best.get(last)?.before;
  }
  return chain.reverse();
}
