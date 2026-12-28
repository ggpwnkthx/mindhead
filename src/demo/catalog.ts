import type { CatalogModel, ServiceCatalog } from "../shared/types.ts";

// Illustrative models and rates, like the balances on the Usage page.
const families: [string, string, string][] = [
  ["anthropic", "claude-opus-5.6 claude-opus-4.6 claude-sonnet-4.6 claude-haiku-4.5 claude-opus-4.5 claude-sonnet-4 claude-3.5-haiku", "Planning, code review and long sessions with tools."],
  ["openai", "gpt-5.5 gpt-5.4 gpt-5.4-mini gpt-5.3-codex gpt-5.2 gpt-4.1 gpt-4o", "General reasoning and structured answers with function calls."],
  ["google", "gemini-3-pro gemini-3-flash gemini-2.5-pro gemini-2.5-flash gemini-2.5-flash-lite gemma-3-27b gemma-3-12b", "Compare documents and extract details from long reports."],
  ["qwen", "qwen3.5-plus qwen3-max qwen3-coder qwen3-vl qwen3-235b qwen3-32b qwen3-8b", "Multilingual chat, mathematics and writing code."],
  ["deepseek", "deepseek-v4-pro deepseek-v4-flash deepseek-v3.2 deepseek-v3.1 deepseek-r1 deepseek-r1-0528 deepseek-chat", "Solve reasoning problems in science and programming."],
  ["mistralai", "mistral-large-3 devstral-2 codestral mistral-medium-3 mistral-small-3 ministral-8b mixtral-8x7b", "European languages, search and document analysis."],
  ["meta-llama", "llama-4-maverick llama-4-scout llama-3.3-70b llama-3.2-90b llama-3.2-11b llama-3.1-70b llama-3.1-8b", "Instruction following for assistants and creative writing."],
  ["moonshotai", "kimi-k3 kimi-k2.5 kimi-k2-thinking kimi-k2-0905 kimi-k2 kimi-vl moonshot-v1", "Research across many files and multi-step tool use."],
  ["z-ai", "glm-5 glm-4.7 glm-4.7-flash glm-4.6 glm-4.5-air glm-4.5 glm-4-32b", "English and Chinese coding assistant for complex tasks."],
  ["x-ai", "grok-4.1-fast grok-4 grok-code-fast-1 grok-3 grok-3-mini grok-2-vision grok-2", "Interactive problem solving and technical questions."],
  ["cohere", "command-a-plus command-a-reasoning command-a-vision command-a command-r-plus command-r command-r7b", "Retrieval and summaries with citations to sources."],
  ["nvidia", "nemotron-3-super nemotron-3-nano nemotron-ultra nemotron-super nemotron-nano nemotron-70b nemotron-mini", "Agent workflows with search and structured tool output."],
];

export const router: ServiceCatalog = {
  service: "openrouter", name: "OpenRouter",
  models: families.flatMap(([maker, names, description], i) => names.split(" ").map((name, j): CatalogModel => {
    const rate = [5, 3, 1, 0.8, 0.5, 0.25, 0.1][j]! / (i < 3 ? 1 : 5);
    return {
      id: `openrouter/${maker}/${name}`, name, maker, description,
      price: (i + j) % 13 === 8 ? undefined : [rate, +(rate * 5).toFixed(2)],
      context: [1_000_000, 256_000, 200_000, 128_000, 64_000, 32_000][(i + j) % 6],
      released: new Date(Date.UTC(2026, 10 - j * 3 - i, 3 + i)).toISOString().slice(0, 10),
      textOnly: i >= 3 && !/vision|vl/.test(name) && j > 1,
    };
  })),
};
export const browse = [{ service: router.service, name: router.name, count: router.models.length }];
