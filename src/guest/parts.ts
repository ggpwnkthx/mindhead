import { endOf as end, find, type Node, type Options, parse, type Path, remove, set, valueOf } from "./jsonc.ts";

export interface Part { file: string; at: string; value: unknown; smallModel?: string; /** Only a default: what somebody else put there stays. */ yields?: boolean }
// Keep only the displaced leaf, never a copy of a provider (which may hold keys).
interface Change { path: Path; created: number; before?: string; model?: string }
export interface KeptPart { file: string; at: string; changes?: Change[]; yields?: boolean; /** By one that yields, to tell it from what somebody else put there. */ wrote?: unknown }

/** OpenCode reads its settings with comments and commas after the last entry. The others are plain JSON. */
function how(file: string): Options {
  const comments = file.endsWith("opencode.json");
  return { comments, trailingCommas: comments };
}

function tree(file: string, text: string) {
  let root: Node | undefined;
  try { root = parse(text, how(file)); } catch { /* said below */ }
  if (root?.type !== "object") throw new Error(`Cannot parse ${file} as a JSON object. Fix it before starting.`);
  return root;
}

const locate = (root: Node, path: Path) => find(root, path);

function modelIndex(array: Node | undefined, id: string) {
  return array?.children?.findIndex((child) => locate(child, ["id"])?.value === id) ?? -1;
}

/** Insert first so the comma we add is ours too, before any existing comments. */
function put(file: string, text: string, path: Path, value: unknown, changes?: Change[], model?: string) {
  const root = tree(file, text);
  let parent = root;
  let created = 0;
  for (const [i, key] of path.entries()) {
    if (parent.type !== (typeof key === "number" ? "array" : "object")) throw new Error(`Unexpected settings in ${file} at ${path.slice(0, i).join(".")}`);
    // A later duplicate could silently defeat a provider restriction.
    if (typeof key === "string" && (parent.children ?? []).filter((p) => p.children?.[0]?.value === key).length > 1) {
      throw new Error(`Duplicate setting ${key} in ${file}`);
    }
    const node = locate(parent, [key]);
    if (!node) {
      created = path.length - i;
      break;
    }
    parent = node;
  }
  const before = created ? undefined : text.slice(parent.offset, end(parent));
  changes?.push({ path, created, before, model });
  if (changes && before && typeof value === "object") value = merged(valueOf(parent), value);
  if (value === undefined) return created ? text : undo(file, text, { path, created: 1 });
  return set(text, path, value, how(file));
}

function undo(file: string, text: string, { path, created, before, model }: Change) {
  const root = tree(file, text);
  if (model) {
    const models = path.slice(0, -1);
    const index = modelIndex(locate(root, models), model);
    if (index < 0) return text;
    path = [...models, index];
  }
  let node = locate(root, path);
  if (!node) return text;
  if (before !== undefined) return text.slice(0, node.offset) + before + text.slice(end(node));
  // Prune only containers we created, and only while nobody else uses them.
  let length = path.length;
  for (let i = 1; i < created; i++) {
    const parent: Node = node.parent!.type === "property" ? node.parent!.parent! : node.parent!;
    if (parent.children?.length !== 1) break;
    node = parent;
    length--;
  }
  if (node.parent?.type === "property") node = node.parent;
  if (node.parent?.children?.[0] !== node) {
    if (text[node.offset - 1] === ",") return text.slice(0, node.offset - 1) + text.slice(end(node));
    return remove(text, path.slice(0, length), how(file));
  }
  if (node.parent?.children?.length !== 1 && text[end(node)] !== ",") {
    return remove(text, path.slice(0, length), how(file));
  }
  return text.slice(0, node.offset) + text.slice(end(node)).replace(/^,/, "");
}

export function editPart(text: string, part: Part, previous?: KeptPart) {
  const { file, at, value, smallModel } = part;
  const kept: KeptPart = { file, at };
  const path = at.split(".");
  if (part.yields) {
    const node = locate(tree(file, text), path);
    const ours = previous && (!previous.yields || (previous.wrote !== undefined && node && valueOf(node) === previous.wrote));
    if (node && !ours) return { text, kept: { ...kept, yields: true } };
    return { text: put(file, text, path, value), kept: { ...kept, yields: true, wrote: value } };
  }
  if (at !== "providers.openrouter" && at !== "provider.openrouter") return { text: put(file, text, path, value), kept };

  for (const change of previous?.changes ?? []) text = undo(file, text, change);
  if (value !== undefined) {
    const changes: Change[] = [];
    if (at === "providers.openrouter") {
      const model = (value as { models: { id: string }[] }).models[0]!;
      const models = [...path, "models"];
      const array = locate(tree(file, text), models);
      const index = modelIndex(array, model.id);
      if (index >= 0 && array?.children?.some((m, i) => i !== index && locate(m, ["id"])?.value === model.id)) {
        throw new Error(`Duplicate model ${model.id} in ${file}`);
      }
      text = put(file, text, [...models, index < 0 ? array?.children?.length ?? 0 : index], model, changes, model.id);
    } else {
      const [id, model] = Object.entries((value as { models: Record<string, unknown> }).models)[0]!;
      text = put(file, text, [...path, "models", id], model, changes);
      if (smallModel) text = put(file, text, ["small_model"], smallModel, changes);
    }
    kept.changes = changes.reverse();
  }
  tree(file, text);
  return { text, kept };
}

export function merged(a: any, b: any): any {
  const plain = (x: any) => x && typeof x === "object" && !Array.isArray(x);
  if (!plain(a) || !plain(b)) return b;
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => [key, key in b ? merged(a[key], b[key]) : a[key]]));
}
