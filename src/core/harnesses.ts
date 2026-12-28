/**
 * The harnesses Mindhead knows.
 *
 * They all run without their own permission prompts: the container is the
 * boundary, and it holds whether or not the harness behaves. Flags were
 * checked against the packages' own --help.
 *
 * ~/.config/mindhead/harnesses.json adds to these or replaces them; it is a
 * list of the same objects.
 */

import { existsSync, readFileSync } from "node:fs";
import type { Delivery, Harness } from "../shared/types.ts";
import { paths } from "./paths.ts";
import { services } from "./providers.ts";

const HOOK = "/opt/mindhead/bin/mindhead hook claude";
const hook = (matcher?: string) => [{ ...(matcher ? { matcher } : {}), hooks: [{ type: "command", command: HOOK, timeout: 10 }] }];

/**
 * Claude Code tells the supervisor itself when it starts, stops and needs
 * somebody, and with its status line how much of its plan is used. A hook that
 * a version doesn't know makes it stop at a warning before it starts, so there
 * is none here for a "no" or Esc: Interrupt came with 2.1.335.
 */
export const CLAUDE_SETTINGS = {
  hooks: {
    UserPromptSubmit: hook(),
    // It comes before a permission prompt, not after the answer, so for other tools it would cost a process per call and tell nothing.
    PreToolUse: hook("AskUserQuestion|ExitPlanMode"),
    // As the prompt shows. Its notification comes about six seconds later.
    PermissionRequest: hook(),
    PostToolUse: hook(),
    PostToolUseFailure: hook(),
    Notification: hook(),
    Stop: hook(),
    StopFailure: hook(),
    SessionEnd: hook(),
  },
  // It prints nothing, so there is no line to see. A project's own status line doesn't come up next to this one.
  statusLine: { type: "command", command: `${HOOK}-status` },
  skipDangerousModePermissionPrompt: true,
  // Commits and pull requests are the person's, without a line of Claude Code's own.
  attribution: { commit: "", pr: "", sessionUrl: false },
};

/**
 * A conversation of Codex's belongs to the service it began with. "resume
 * --last" finds only those of the one it is started with, and going on with
 * another's is refused. A fork isn't, but the reasoning in it is encrypted,
 * and nobody but that service can read it; so that is blanked out.
 */
const CODEX_GOES_ON = `if [ "$2 $3" = "resume --last" ]; then
  how=$(/opt/mindhead/lib/bun --no-env-file --config=/dev/null -e '
const { readFileSync, writeFileSync, readdirSync, statSync } = require("node:fs");
const home = process.env.CODEX_HOME || process.env.HOME + "/.codex", root = home + "/sessions";
let config = "";
try { config = readFileSync(home + "/config.toml", "utf8"); } catch {}
const wanted = (/model_provider="?([\\w-]+)/.exec(process.argv.slice(1).join("\\n")) ?? /^model_provider *= *"([\\w-]+)"/m.exec(config))?.[1] ?? "openai";
const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".jsonl")).map((f) => root + "/" + f).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\\n");
  const about = JSON.parse(lines[0]).payload;
  // Its own helpers have conversations as well.
  if (typeof about.source !== "string" || !/^[0-9a-f-]{36}$/.test(about.id)) continue;
  if (about.model_provider === wanted) { console.log("resume " + about.id); break; }
  // Codex has an index of this file by position, so it keeps its length.
  const sealed = /^(reasoning|compaction|context_compaction)$/, gone = { type: "other" };
  const kept = lines.map((l) => {
    if (!/"(reasoning|compaction|context_compaction)"/.test(l)) return l;
    try {
      const line = JSON.parse(l), past = line.payload.replacement_history;
      if (sealed.test(line.payload.type)) line.payload = gone;
      else if (Array.isArray(past)) line.payload.replacement_history = past.map((x) => (sealed.test(x.type) ? gone : x));
      else return l;
      const text = JSON.stringify(line), room = Buffer.byteLength(l) - Buffer.byteLength(text);
      return room < 0 ? l : text + " ".repeat(room);
    } catch { return l; }
  });
  writeFileSync(file, kept.join("\\n"));
  console.log("fork " + about.id);
  break;
}
' "$@" 2>/dev/null)
  [ -z "$how" ] || { bin=$1; shift 3; set -- "$bin" $how "$@"; }
fi`;

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** Where the usual models are, for harnesses that work with any. Others are let through once there is a key for them. */
const ANY_MODEL = ["*.anthropic.com", "*.openai.com", "chatgpt.com", "generativelanguage.googleapis.com", "openrouter.ai", "opencode.ai", "api.x.ai", "api.mistral.ai", "api.deepseek.com", "api.groq.com", "api.cerebras.ai", "api.moonshot.ai", "router.huggingface.co", "*.githubcopilot.com"];
/** Without the part that renews it, which stays with Mindhead. */
const CHATGPT = { type: "oauth", access: "$access", refresh: "", expires: "$expires_ms", accountId: "$account_id" };

const BUILT_IN: Harness[] = [
  {
    id: "claude",
    name: "Claude Code",
    npm: "@anthropic-ai/claude-code",
    about: "Anthropic's own. A good default for any coding: large changes, refactoring, debugging, tests.",
    native: "anthropic",
    bin: "claude",
    args: ["--dangerously-skip-permissions", "--settings", JSON.stringify(CLAUDE_SETTINGS)],
    // Claude Code asks whether a key it finds in the environment may be used,
    // and suggests not to. This one was put there on purpose.
    before: `[ -z "$ANTHROPIC_API_KEY" ] || /opt/mindhead/lib/bun --no-env-file --config=/dev/null -e '
const { readFileSync, writeFileSync } = require("node:fs");
const file = process.env.HOME + "/.claude.json";
let config = {};
try { config = JSON.parse(readFileSync(file, "utf8")); } catch {}
const known = config.customApiKeyResponses ?? {};
const key = process.env.ANTHROPIC_API_KEY.slice(-20);
config.customApiKeyResponses = { approved: [...new Set([...(known.approved ?? []), key])], rejected: (known.rejected ?? []).filter((k) => k !== key) };
writeFileSync(file, JSON.stringify(config, null, 2));
'`,
    prompt: { via: "arg" },
    resume: ["--continue"],
    modelFlag: "--model",
    switches: true,
    models: ["opus", "sonnet", "haiku", "fable"],
    // A conversation keeps its model, also where that one doesn't exist.
    usualModel: "default",
    status: "claude",
    accounts: { anthropic: { env: "CLAUDE_CODE_OAUTH_TOKEN" } },
    secrets: ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY"],
    domains: ["*.anthropic.com", "claude.ai", "*.claude.ai", "*.claude.com"],
    env: { DISABLE_AUTOUPDATER: "1", IS_SANDBOX: "1" },
    seed: {
      ".claude.json": json({
        hasCompletedOnboarding: true,
        bypassPermissionsModeAccepted: true,
        projects: { "/workspace": { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } },
      }),
    },
    skills: ".claude/skills",
    skillRefresh: "live",
    memory: ".claude/CLAUDE.md",
    // Its dialogs would wait for a person in a terminal nobody looks at; `mindhead ask` reaches one.
    unattended: ["--disallowedTools=AskUserQuestion,EnterPlanMode,ExitPlanMode"],
    // Checked with 2.1.358. Without tools it can only read what it is given and write its answer, and nothing in its folder is read for instructions.
    answer: {
      args: ["-p", "--output-format", "text", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", "You look over text that others wrote and answer in the form you are asked for."],
      hosts: ["api.anthropic.com"],
      env: { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" },
    },
    signIn: { screen: "Not logged in · run /login", how: "Type /login in its terminal and follow the link." },
  },
  {
    id: "codex",
    name: "Codex",
    npm: "@openai/codex",
    about: "OpenAI's own. A good default for any coding as well, and a good second opinion on what another maker's model wrote.",
    native: "openai",
    bin: "codex",
    // Its server in the background outlives it, and keeps to the login it started with.
    args: ["--dangerously-bypass-approvals-and-sandbox", "-c", "features.daemon_auto_start=false"],
    // Codex takes a key only through its own login.
    before: `[ -z "$OPENAI_API_KEY" ] || grep -Eqs "access_token.: *.[^,}]{9}" ~/.codex/auth.json || printenv OPENAI_API_KEY | codex login --with-api-key
${CODEX_GOES_ON}`,
    prompt: { via: "arg" },
    resume: ["resume", "--last", "--dangerously-bypass-approvals-and-sandbox", "-c", "features.daemon_auto_start=false"],
    modelFlag: "--model",
    switches: true,
    status: "codex",
    // What it adds to commits and pull requests is the ChatGPT account's setting; it has no switch of its own, and refuses a key it doesn't know.
    accounts: { openai: { files: true } },
    secrets: ["OPENAI_API_KEY"],
    domains: ["*.openai.com", "chatgpt.com", "*.chatgpt.com"],
    seed: {
      ".codex/config.toml": [
        'notify = ["/opt/mindhead/bin/mindhead", "hook", "codex"]',
        'cli_auth_credentials_store = "file"',
        "check_for_update_on_startup = false",
        "",
        '[projects."/workspace"]',
        'trust_level = "trusted"',
        "",
      ].join("\n"),
    },
    skills: ".agents/skills",
    skillRefresh: "live",
    memory: ".codex/AGENTS.md",
    // Checked with 0.180.0. Its last message is all it prints on its standard output. What it can't be told to leave out, its own sandbox keeps to reading.
    answer: {
      args: ["exec", "--skip-git-repo-check", "--ephemeral", "--ignore-rules", "--color", "never", "--sandbox", "read-only", "--web-search", "disabled", "--disable", "shell_tool", "--disable", "unified_exec", "--disable", "view_image", "--disable", "apps", "--disable", "plugins", "--disable", "hooks", "--disable", "multi_agent", "--disable", "image_generation", "-c", "features.daemon_auto_start=false"],
      hosts: ["api.openai.com", "chatgpt.com"],
    },
    signIn: { screen: "Sign in with ChatGPT|Sign in with Device Code", how: "Pick \"Sign in with Device Code\" in its terminal; the other way needs a browser in the workspace." },
  },
  {
    id: "opencode",
    name: "OpenCode",
    npm: "opencode-ai",
    about: "Open source, and at home with nearly every service, so the one for putting a particular model on a task.",
    bin: "opencode",
    args: ["--auto"],
    prompt: { via: "flag", flag: "--prompt" },
    resume: ["--continue"],
    modelFlag: "--model",
    // Seen with 1.19.6: its own Zen comes before what is only in its config, and has free models for whoever has no key.
    keyless: {
      file: ".config/opencode/opencode.json", at: "model",
      reads: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_VERTEX_PROJECT", "GOOGLE_VERTEX_LOCATION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "AWS_BEARER_TOKEN_BEDROCK", "AZURE_API_KEY", "AZURE_RESOURCE_NAME", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY", "CLOUDFLARE_ACCOUNT_ID", "GITLAB_TOKEN", "COPILOT_GITHUB_TOKEN"],
    },
    status: "generic",
    accounts: {
      openai: { file: ".local/share/opencode/auth.json", at: "openai", value: CHATGPT },
      // GitHub supports OpenCode, and takes the token of a sign-in as it is.
      github: { file: ".local/share/opencode/auth.json", at: "github-copilot", value: { type: "oauth", access: "$token", refresh: "$token", expires: 0 } },
    },
    secrets: [],
    domains: ["*.opencode.ai", "models.dev", ...ANY_MODEL],
    env: { OPENCODE_DISABLE_AUTOUPDATE: "1" },
    skills: ".agents/skills",
    skillRefresh: "restart",
    memory: ".config/opencode/AGENTS.md",
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    npm: "@google/gemini-cli",
    about: "Google's own, for its Gemini models. For general coding, and for work from screenshots and diagrams.",
    native: "google",
    bin: "gemini",
    args: ["--yolo"],
    prompt: { via: "flag", flag: "--prompt-interactive" },
    resume: ["--resume", "latest"],
    modelFlag: "--model",
    status: "generic",
    accounts: { google: { files: true, settings: { ".gemini/settings.json": { security: { auth: { selectedType: "oauth-personal" } } } } } },
    secrets: ["GEMINI_API_KEY"],
    domains: ["*.googleapis.com", "accounts.google.com"],
    seed: { ".gemini/settings.json": json({ security: { folderTrust: { enabled: false } }, general: { disableAutoUpdate: true } }) },
    skills: ".agents/skills",
    skillRefresh: { command: "/skills reload" },
    memory: ".gemini/GEMINI.md",
    signIn: { screen: "How would you like to authenticate|Get started", how: "Choose a way to sign in, in its terminal." },
  },
  {
    id: "pi",
    name: "Pi",
    npm: "@earendil-works/pi-coding-agent",
    about: "Small on purpose: it reads, writes, edits and runs commands, without a plan mode or helpers of its own. At home with most services. For tasks with a clear description.",
    bin: "pi",
    args: ["--approve"],
    prompt: { via: "arg" },
    resume: ["--continue"],
    modelFlag: "--model",
    switches: true,
    status: "generic",
    // Pi has two entries for OpenAI. This is the one for the sign-in that Codex uses.
    accounts: {
      openai: { file: ".pi/agent/auth.json", at: "openai-codex", value: CHATGPT },
      // By itself, Pi asks at an address that is only for personal plans.
      github: { file: ".pi/agent/auth.json", at: "github-copilot", value: { type: "api_key", key: "$token" }, settings: { ".pi/agent/models.json": { providers: { "github-copilot": { baseUrl: "https://api.githubcopilot.com" } } } } },
    },
    secrets: [],
    domains: ANY_MODEL,
    skills: ".pi/agent/skills",
    skillRefresh: { command: "/reload" },
    memory: ".pi/agent/AGENTS.md",
  },
  {
    id: "copilot",
    name: "GitHub Copilot CLI",
    npm: "@github/copilot",
    about: "GitHub's own. Models of several makers in one Copilot plan. For general coding.",
    native: "github",
    bin: "copilot",
    args: ["--yolo"],
    prompt: { via: "flag", flag: "--interactive" },
    resume: ["--continue"],
    modelFlag: "--model",
    status: "generic",
    accounts: { github: { env: "COPILOT_GITHUB_TOKEN" } },
    secrets: ["COPILOT_GITHUB_TOKEN"],
    domains: ["*.githubcopilot.com", "api.github.com", "github.com"],
    seed: {
      ".copilot/config.json": json({ trusted_folders: ["/workspace"], trustedFolders: ["/workspace"] }),
      // Its settings are a file of their own, next to that one.
      ".copilot/settings.json": json({ includeCoAuthoredBy: false }),
    },
    skills: ".agents/skills",
    skillRefresh: { command: "/skills reload" },
    memory: ".copilot/copilot-instructions.md",
    signIn: { screen: "Please use /login to sign in", how: "Type /login in its terminal and follow the link." },
  },
  {
    id: "qwen",
    name: "Qwen Code",
    npm: "@qwen-code/qwen-code",
    about: "Alibaba's own, open source and made along with its Qwen models. For general coding.",
    native: "qwen",
    bin: "qwen",
    args: ["--yolo"],
    prompt: { via: "flag", flag: "--prompt-interactive" },
    resume: ["--continue"],
    modelFlag: "--model",
    status: "generic",
    secrets: ["DASHSCOPE_API_KEY", "OPENAI_API_KEY"],
    domains: ["*.aliyuncs.com", "*.qwen.ai", "*.openai.com"],
    seed: { ".qwen/settings.json": json({ general: { gitCoAuthor: { commit: false, pr: false } } }) },
    skills: ".agents/skills",
    skillRefresh: "live",
    memory: ".qwen/QWEN.md",
    signIn: { screen: "Connect a Provider", how: "Pick a provider in its terminal." },
  },
  {
    id: "crush",
    name: "Crush",
    npm: "@charmland/crush",
    about: "Open source, and at home with most services. It understands code through language servers. Its model can't be picked for a task: it uses the one it is set to.",
    bin: "crush",
    args: ["--yolo"],
    prompt: { via: "type" },
    resume: ["--continue"],
    status: "generic",
    accounts: {
      openai: { file: ".local/share/crush/crush.json", at: "providers.openai", value: { api_key: "$access", oauth: { access_token: "$access", refresh_token: "", expires_at: "$expires" } } },
      // It would try to exchange one that ends. This one doesn't.
      github: { file: ".local/share/crush/crush.json", at: "providers.copilot", value: { api_key: "$token", oauth: { access_token: "$token", refresh_token: "", expires_at: 4102444800 } } },
    },
    secrets: [],
    domains: ["*.charm.land", ...ANY_MODEL],
    // Not the file its login is written to, which is under .local/share.
    seed: { ".config/crush/crush.json": json({ options: { attribution: { trailer_style: "none", generated_with: false } } }) },
    skills: ".agents/skills",
    skillRefresh: "restart",
    signIn: { screen: "Authenticate with|Choose a model provider", how: "Pick a provider in its terminal." },
  },
  {
    id: "shell",
    name: "Shell only",
    bin: "bash",
    args: ["-l"],
    prompt: { via: "type" },
    resume: [],
    status: "generic",
    secrets: [],
    domains: [],
  },
];

let cache: Map<string, Harness> | undefined;

/** The list of providers changed, and which keys a harness reads comes from there. */
export const forgetHarnesses = (): void => { cache = undefined; };

export function harnesses(): Map<string, Harness> {
  if (cache) return cache;
  const known = [...services().values()];
  const reads = (id: string) => known.flatMap((p) => p.readers?.[id] ?? []);
  const all = new Map(BUILT_IN.map((h) => [h.id, { ...h, secrets: [...new Set([...h.secrets, ...reads(h.id)])] }]));
  const file = paths.harnessesFile();
  if (existsSync(file)) {
    const extra = JSON.parse(readFileSync(file, "utf8")) as Partial<Harness>[];
    if (!Array.isArray(extra)) throw new Error(`${file} has to be a list of harnesses`);
    for (const h of extra) {
      if (!h.id || !/^[a-z0-9][a-z0-9-]{0,30}$/.test(h.id)) throw new Error(`${file}: "${h.id}" is not a valid harness id`);
      const base = all.get(h.id);
      if (!base && (!h.bin || (!h.npm && !h.install))) throw new Error(`${file}: harness ${h.id} needs "bin", and "npm" or "install"`);
      all.set(h.id, {
        name: h.id, bin: h.id, args: [], prompt: { via: "type" }, resume: [], status: "generic",
        secrets: [], domains: [],
        ...base, ...h, id: h.id,
        // What a harness is good for is Mindhead's to say.
        about: base?.about ?? "Added by a person. Mindhead knows nothing about what it's good for.",
      });
    }
  }
  return (cache = all);
}

/** The accounts it takes, by provider. One with a sign-in of its own is its own provider. */
export function accountsOf(h: Harness): Record<string, Delivery> {
  if (!h.login) return h.accounts ?? {};
  return { ...h.accounts, [h.id]: h.login.token?.env ? { env: h.login.token.env } : { files: true, settings: h.login.settings } };
}

export function harness(id: string): Harness {
  const found = harnesses().get(id);
  if (!found) throw new Error(`there is no harness "${id}"; known: ${[...harnesses().keys()].join(", ")}`);
  return found;
}

/** Whether it can answer one question and end, which is what looking a skill over takes. */
export const canAnswer = (id: string): boolean => !!harnesses().get(id)?.answer;

/** The command line that answers what is on its standard input. */
export function answerArgv(h: Harness, model: string | undefined): string[] {
  if (!h.answer) throw new Error(`${h.name} can't answer a single question`);
  return [h.bin, ...h.answer.args, ...(model && h.modelFlag ? [h.modelFlag, model] : [])];
}

/** The command line for a harness, first start or resumed. */
export function launchArgv(h: Harness, opts: { prompt?: string; model?: string; /** It had another one until now. */ switched?: boolean; resume?: boolean; unattended?: boolean }): { argv: string[]; type?: string } {
  const which = opts.model ?? (opts.switched ? h.usualModel : undefined);
  const model = [...((opts.unattended && h.unattended) || []), ...(which && h.modelFlag ? [h.modelFlag, which] : [])];
  if (opts.resume && h.resume.length) {
    // Codex takes "resume" as a subcommand, with its own copy of the flags.
    const own = h.resume[0]!.startsWith("-") ? h.args : [];
    return { argv: [h.bin, ...own, ...h.resume, ...model] };
  }
  const argv = [h.bin, ...h.args, ...model];
  if (!opts.prompt) return { argv };
  if (h.prompt.via === "arg") {
    // A prompt that starts with a dash would be taken for an option.
    return { argv: [...argv, opts.prompt.startsWith("-") ? ` ${opts.prompt}` : opts.prompt] };
  }
  if (h.prompt.via === "flag") return { argv: [...argv, h.prompt.flag, opts.prompt] };
  return { argv, type: opts.prompt };
}
