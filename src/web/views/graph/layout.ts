/** Task names are unique within a project. IDs keep edges and focus stable across updates. */
export interface PlanTask {
  id: string;
  name: string;
  after: readonly string[];
}

export interface Edge {
  from: string;
  to: string;
  cycle: boolean;
}

export interface Plan {
  layers: string[][];
  edges: Edge[];
  upstream: Map<string, string[]>;
  downstream: Map<string, string[]>;
  missing: Map<string, string[]>;
  cyclic: Set<string>;
}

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

export function layoutPlan(tasks: readonly PlanTask[]): Plan {
  const ordered = [...tasks].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const names = new Map(ordered.map((task) => [task.name, task.id]));
  const upstream = new Map(ordered.map(({ id }) => [id, [] as string[]]));
  const downstream = new Map(ordered.map(({ id }) => [id, [] as string[]]));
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
  }

  // Two walks group cycles. Between groups every edge can move to a later layer.
  const finished: string[] = [];
  const seen = new Set<string>();
  for (const { id } of ordered) {
    if (!seen.has(id)) walk(id, downstream, seen, (node) => finished.push(node));
  }
  seen.clear();
  const groups: string[][] = [];
  const groupOf = new Map<string, number>();
  for (const id of finished.reverse()) {
    if (seen.has(id)) continue;
    const group: string[] = [];
    walk(id, upstream, seen, (node) => {
      group.push(node);
      groupOf.set(node, groups.length);
    });
    groups.push(group);
  }

  const layers: string[][] = [];
  const depth = groups.map(() => 0);
  const edges: Edge[] = [];
  const cyclic = new Set<string>();
  const acrossUp = new Map(ordered.map(({ id }) => [id, [] as string[]]));
  const acrossDown = new Map(ordered.map(({ id }) => [id, [] as string[]]));
  for (const [i, group] of groups.entries()) {
    const layer = layers[depth[i]!] ??= [];
    layer.push(...group);
    for (const from of group) {
      for (const to of downstream.get(from)!) {
        const j = groupOf.get(to)!;
        const cycle = i === j;
        edges.push({ from, to, cycle });
        if (cycle) {
          cyclic.add(from);
          cyclic.add(to);
        } else {
          depth[j] = Math.max(depth[j]!, depth[i]! + 1);
          acrossUp.get(to)!.push(from);
          acrossDown.get(from)!.push(to);
        }
      }
    }
  }
  // Seed ties by ID so the order does not depend on the state or arrival order.
  for (const layer of layers) layer.sort();
  orderLayers(layers, acrossUp, acrossDown);
  return { layers, edges, upstream, downstream, missing, cyclic };
}

export function relatives(plan: Plan, id: string) {
  function reach(neighbors: Map<string, string[]>) {
    const seen = new Set<string>();
    walk(id, neighbors, seen, () => {});
    seen.delete(id);
    return seen;
  }
  return { upstream: reach(plan.upstream), downstream: reach(plan.downstream) };
}

/** The longest path of unfinished tasks along edges between cycle groups. */
export function criticalChain(plan: Plan, remaining: ReadonlySet<string>): string[] {
  const best = new Map<string, { length: number; before?: string }>();
  let last: string | undefined;
  for (const layer of plan.layers) {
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
