/** OpenRouter understands the two shortcuts. ~via~ is ours, removed before launch. */
export const providerTag = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/i;

export function route(id: string) {
  if (id.startsWith("openrouter/")) {
    const [base, ...tags] = id.split("~via~");
    if (tags.length) return { base: base!, order: tags };
    return { base: id.replace(/:(nitro|floor)$/, "") };
  }
  return { base: id };
}

// Presets can also add tools and prompts. A crew with a model list must list each preset explicitly. Without a list, logins decide.
export const catalogId = (id: string) => id.startsWith("openrouter/") ? route(id).base.replace(/@preset\/[\w-]+$/, "") : id;

export const sameModel = (a: string, b: string) => route(a).base === route(b).base;

export const claudeWarning = "OpenRouter guarantees only Anthropic’s models with Claude Code. Others may not work correctly.";
