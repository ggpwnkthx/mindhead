/** Where each setting is: the one list that the navigation and its search go by. Plain data, for the tests. */

import { pathOf } from "./route.ts";

export interface Setting {
  label: string;
  /** Its page, and where on it. "p" stands for a project's id. */
  to: string;
  /** What else somebody may look for it by. */
  words?: string;
}

export const PAGES: readonly { title: string; pages: readonly { to: string; label: string }[] }[] = [
  { title: "Mindhead", pages: [
    { to: "general", label: "General" },
    { to: "logins", label: "Logins and keys" },
    { to: "ssh-keys", label: "SSH keys" },
    { to: "harnesses", label: "Harnesses" },
    { to: "hosts", label: "Hosts" },
    { to: "skills", label: "Skills" },
    { to: "snippets", label: "Templates" },
    { to: "schedules", label: "Schedules" },
  ] },
];

/** What was a page of its own once. Its address still leads to where that is now. */
const MOVED: Record<string, { section: string; spot: string }> = {
  keys: { section: "logins", spot: "variables" },
  shortcuts: { section: "general", spot: "shortcuts" },
};

export const SETTINGS: readonly Setting[] = [
  { label: "Theme", to: "general/theme", words: "dark light colours appearance" },
  { label: "Terminal text size", to: "general/text-size", words: "font letters zoom" },
  { label: "Turn timer", to: "general/turn-timer", words: "time clock" },
  { label: "Prompt cache countdown", to: "general/cache", words: "timer cold context" },
  { label: "Notifications", to: "general/notifications", words: "alerts sound background" },
  { label: "Another browser, or a phone", to: "general/link", words: "sign in link mobile" },
  { label: "Keyboard shortcuts", to: "general/shortcuts", words: "keys hotkeys" },
  { label: "Sign in to a service", to: "logins", words: "login account subscription api key token anthropic claude openai chatgpt codex google gemini copilot provider" },
  { label: "Git hosts", to: "logins/git", words: "github gitlab bitbucket gitea forgejo codeberg login token repositories" },
  { label: "Keys and variables", to: "logins/variables", words: "api key secret environment env token" },
  { label: "SSH keys", to: "ssh-keys", words: "deploy key authorized_keys public private server git host fingerprint agent" },
  { label: "Skills", to: "skills", words: "instructions files skill.md" },
  { label: "Prompt templates", to: "snippets", words: "snippets blanks" },
  { label: "Terminal commands", to: "snippets/commands", words: "saved shell snippets run by itself" },
  { label: "Hosts", to: "hosts", words: "machines ssh server podman docker engine images clean up" },
  { label: "Logins may be used here", to: "hosts", words: "trust host" },
  { label: "Usage", to: "usage", words: "quota limits plan subscription credit requests bias preference preferred spare use less more" },
  { label: "Harnesses", to: "harnesses", words: "versions update claude code codex opencode gemini models prices" },
  { label: "Schedules", to: "schedules", words: "cron repeat every day automatic" },
  { label: "Add a project", to: "projects/new", words: "repository clone new" },
];

export const PROJECT_SETTINGS: readonly Setting[] = [
  { label: "Harness", to: "p/harness", words: "default agent claude code codex opencode gemini" },
  { label: "Model", to: "p/model", words: "default opus sonnet gpt" },
  { label: "Host", to: "p/host", words: "default machine where runs" },
  { label: "Network", to: "p/network", words: "internet firewall allowlist open public egress" },
  { label: "Allowed hosts", to: "p/network", words: "network allowlist domains" },
  { label: "Containers", to: "p/containers", words: "docker podman compose nested" },
  { label: "Virtual machines", to: "p/vms", words: "virtual machines qemu kvm vm" },
  { label: "Setup command", to: "p/setup", words: "install dependencies start" },
  { label: "Test command", to: "p/test", words: "tests run" },
  { label: "Main branch", to: "p/branch", words: "base git default" },
  { label: "Image", to: "p/image", words: "container toolchain docker" },
  { label: "Ports that open by themselves", to: "p/ports", words: "forward localhost" },
  { label: "Memory limit", to: "p/memory", words: "ram limits" },
  { label: "CPU limit", to: "p/cpu", words: "cores limits" },
  { label: "Skills", to: "p/skills", words: "instructions" },
  { label: "Hardware", to: "p/hardware", words: "devices boards usb serial esp32 arduino" },
  { label: "SSH keys", to: "p/ssh-keys", words: "deploy key server git host" },
  { label: "When an agent wants to publish", to: "p/publish", words: "push pull request ask allow refuse" },
  { label: "Orchestrator", to: "p/orchestrator", words: "team crew tasks" },
  { label: "Agents at the same time", to: "p/at-once", words: "orchestrator parallel at once how many" },
  { label: "Starts before a pause", to: "p/start-limit", words: "orchestrator agents limit paused number unlimited" },
  { label: "Its agents may use", to: "p/crew-harnesses", words: "orchestrator harnesses" },
  { label: "Their models", to: "p/crew-models", words: "orchestrator agents model" },
  { label: "Only these models", to: "p/crew-allowed", words: "orchestrator allowed models restrict" },
  { label: "Its agents run on", to: "p/crew-hosts", words: "orchestrator hosts machines" },
  { label: "Public skills for its agents", to: "p/crew-skills", words: "orchestrator skill repositories approve ask allow off refused" },
  { label: "Assess public skills first", to: "p/crew-assess", words: "orchestrator skill threats malicious security check scan" },
  { label: "Who assesses them", to: "p/crew-assessor", words: "orchestrator public skill assessment model harness" },
  { label: "The orchestrator runs on", to: "p/crew-harness", words: "harness" },
  { label: "The orchestrator's model", to: "p/crew-model", words: "model" },
  { label: "Remove this project", to: "p/remove", words: "delete forget" },
];

export interface Found { label: string; where: string; href: string }

const pageOf = (to: string) => {
  if (to === "usage") return "Usage";
  return PAGES.flatMap((g) => [...g.pages]).find((p) => p.to === to.split("/")[0])?.label ?? "Projects";
};

const hrefOf = (to: string) => (to === "usage" ? "#/usage" : `#/settings/${to}`);

/** Every word has to be there. What it is called counts for more than what else it is known by. `here` is the project one is looking at. */
export function findSettings(query: string, projects: readonly { id: string; name: string }[], here?: string): Found[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const all = [
    ...SETTINGS.map((s) => ({ ...s, where: pageOf(s.to), href: hrefOf(s.to), mine: false })),
    ...projects.flatMap((p) => PROJECT_SETTINGS.map((s) => ({ ...s, where: p.name, href: settingPath(p.id, s.to.slice(2)), mine: p.id === here }))),
    ...projects.map((p) => ({ label: p.name, words: "project settings", where: "Projects", href: settingPath(p.id, ""), mine: p.id === here })),
  ];
  const rank = (s: (typeof all)[number]) => {
    const label = s.label.toLowerCase();
    if (!words.every((w) => `${label} ${s.words ?? ""} ${s.where}`.toLowerCase().includes(w))) return 0;
    return (label.startsWith(words[0]!) ? 4 : words.some((w) => label.includes(w)) ? 2 : 1) + (s.mine ? 0.5 : 0);
  };
  return all.map((s) => ({ s, n: rank(s) })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n).map(({ s }) => ({ label: s.label, where: s.where, href: s.href }));
}

/** An address under #/settings: which page, whose, and where on it. One that means nothing is General. */
export function settingsAt(hash: string): { section: string; item?: string; spot?: string } {
  const [, , section = "", a, b] = hash.split("/");
  if (section === "projects") return { section, item: a || "new", spot: b || undefined };
  if (Object.hasOwn(MOVED, section)) return { ...MOVED[section]! };
  const known = PAGES.some((g) => g.pages.some((p) => p.to === section));
  return { section: known ? section : "general", spot: (known && a) || undefined };
}

export const settingPath = (project: string, spot: string) => `#${pathOf({ page: "project", id: project, tab: "settings", rest: spot ? [spot] : [] })}`;
