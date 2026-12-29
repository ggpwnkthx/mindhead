/** Types the controller, the CLI and the UI share. */

import type { SignalKind, Vitals } from "./signals.ts";
import type { PersonalSkill, SkillRefresh } from "./skills.ts";
import type { SshKeyInfo } from "./ssh-keys.ts";
import type { TestRunSummary } from "./tests.ts";

export type VmMode = "off" | "emulated" | "kvm";
export type KvmAccess = { ok: true; gid?: number } | { ok: false; reason: string };

export type EngineName = "podman" | "docker";

// ── Hosts ────────────────────────────────────────────────────────────────

export interface HostConfig {
  id: string;
  name: string;
  /** Absent for the machine the controller runs on. */
  ssh?: { target: string; port?: number; identityFile?: string };
  /** Overrides detection. */
  engine?: EngineName;
  /** False: whoever runs this machine shouldn't get at your logins, so agents there get none. */
  logins?: boolean;
}

/** What a probe found out about a host. */
export interface HostFacts {
  engine: EngineName;
  engineVersion: string;
  /** The engine itself runs without root. */
  rootless: boolean;
  /** Container root is not host root (rootless engine, or a userns-remapped daemon). */
  userns: boolean;
  cgroup: "v1" | "v2" | "unknown";
  arch: "x64" | "arm64";
  os: string;
  cpus: number;
  memoryBytes: number;
  seccomp: boolean;
  apparmor: boolean;
  selinux: boolean;
  kvm?: KvmAccess;
  /** Can nested engines work here? With the reason when they can't. */
  nesting: { ok: boolean; reason?: string };
  /** Where the engine keeps volumes, on the host. Left out when that is inside of a virtual machine. */
  volumes?: string;
}

export type HostState = "connecting" | "online" | "offline";

export interface Host extends HostConfig {
  state: HostState;
  error?: string;
  facts?: HostFacts;
  /** Workspaces that are starting there right now. */
  starting: number;
  /** Starts that failed there in the last hour, since Mindhead was started. */
  startsFailed: number;
}

/** What a workspace says about its own container engine, once that answers or the time is up. */
export interface EngineAnswer {
  up: boolean;
  /** Something listened on its port at the last try. */
  open?: boolean;
  /** What the last try met. */
  error?: string;
  /** For how long it tried. */
  ms?: number;
}

// ── Projects ─────────────────────────────────────────────────────────────

export type EgressMode = "open" | "public" | "allowlist";

export interface EgressPolicy {
  mode: EgressMode;
  /** For allowlist: "example.com", "*.example.com" or "example.com:8443". */
  allow: string[];
}

export interface Limits {
  memoryMb?: number;
  cpus?: number;
  pids: number;
}

export interface ProjectConfig {
  id: string;
  name: string;
  /** A git URL, or an absolute path to a repository on the controller's machine. */
  source: string;
  defaultBranch: string;
  /** Image to work in. Empty means Mindhead's own. */
  image?: string;
  /** Runs in a terminal in every new workspace, e.g. "bun install". */
  setup?: string;
  /** The command the test panel runs in the workspace. */
  testCommand?: string;
  defaults: { host: string; harness: string; /** For that harness. */ model?: string; nested: boolean; vms?: VmMode; egress: EgressPolicy; limits: Limits };
  /** Ports that open on this machine by themselves once something listens on them. */
  ports?: number[];
  /** May an agent publish its branch by itself? */
  publish: "ask" | "allow" | "deny";
  /** Absent until somebody changed something; see `crewOf`. */
  orchestrator?: Partial<Crew>;
}

/** What a project's orchestrator is, and what it may use. Only a person changes this. */
export interface Crew {
  /** What the orchestrator itself runs on. An empty model leaves it to the harness, and none means the project's. */
  harness: string;
  model?: string;
  /** What its agents may run on, the first being the default. */
  harnesses: string[];
  /** The model they start with, by harness, unless it asks for another. */
  models?: Record<string, string>;
  /** The only models its agents may use, by harness. A harness that isn't named here may use any that the logins can serve. */
  allowedModels?: Record<string, string[]>;
  /** Where its agents may run. Without a wish, a task goes to the one with the most room. */
  hosts: string[];
  /** This many agents at the same time. */
  atOnce: number;
  /** After this many starts in a row Mindhead pauses, until a person lets it go on. 0: no limit. */
  startLimit: number;
  /** Skills out of the public repositories picked for the project. off: none. ask: a person approves each content first. allow: any of them. */
  publicSkills: "off" | "ask" | "allow";
  /** Has a model look each content of those over for threats, before anybody is asked and any agent gets it. */
  assessSkills: boolean;
  /** Which one, if the person fixed it. Otherwise the orchestrator may pick, and the cheapest one it is allowed does it. */
  assessor?: Assessor;
  /** Nothing new is started and nothing is told while it's set. "limit": Mindhead did it, after many starts in a row. */
  paused?: "person" | "limit";
  /** Starts are counted from here for that limit. */
  countedFrom?: number;
}

/** What looks a skill over. An empty harness in a change takes the choice back. */
export interface Assessor { harness: string; model?: string }

/** The version of a harness that an agent gets on a host: the latest, if it could be installed there. */
export const newest = (h: AppState["harnesses"][number] | undefined, hostId: string): string | undefined => h?.stuck?.find((s) => s.hostId === hostId)?.version ?? h?.version;

/** After this many starts somebody should have a look at what is going on, and at the bill, unless a person set another limit. */
export const START_LIMIT = 30;

export function crewOf(p: ProjectConfig): Crew {
  const own = p.orchestrator ?? {};
  return {
    ...own,
    harness: own.harness ?? p.defaults.harness,
    harnesses: own.harnesses?.length ? own.harnesses : [p.defaults.harness],
    hosts: own.hosts?.length ? own.hosts : [p.defaults.host],
    atOnce: own.atOnce ?? 4,
    startLimit: own.startLimit ?? START_LIMIT,
    publicSkills: own.publicSkills === "off" || own.publicSkills === "allow" ? own.publicSkills : "ask",
    assessSkills: own.assessSkills === true,
  };
}

// ── Harnesses ────────────────────────────────────────────────────────────

export interface Harness {
  id: string;
  name: string;
  /** npm package to install, or none when `install` does it all. */
  npm?: string;
  /** Extra shell run while the image is built, as root, with $PREFIX=/opt/mindhead/harness. */
  install?: string;
  bin: string;
  /** Always passed. The container is the boundary, so these normally skip the harness's own prompts. */
  args: string[];
  /** Shell run in the workspace right before each start, with the secrets in its environment. */
  before?: string;
  /** How the first prompt is given: as the last argument, after a flag, or typed in once it's up. */
  prompt: { via: "arg" } | { via: "flag"; flag: string } | { via: "type" };
  resume: string[];
  modelFlag?: string;
  /** What it's good for, in a line or two, for whoever has several to choose from. */
  about?: string;
  /** Whose models it has by itself. */
  native?: string;
  /** Names that its own service always has a model for. */
  models?: string[];
  /**
   * It has models that ask for no key, and takes those before a service that it is only told of. Then Mindhead
   * settles on a model and gives it as the default, here in its settings, so that whatever a person or the
   * repository says goes first. It finds a service by itself by any key that the catalog names. `reads` are some
   * of those that no service in Mindhead's list has, for when the catalog hasn't been read.
   */
  keyless?: { file: string; at: string; reads: string[] };
  /** It goes on with another model in the same conversation when it's started over with one. OpenCode, for one, does not. */
  switches?: boolean;
  /** What to call for to get rid of a model that a conversation still has. */
  usualModel?: string;
  /** How the supervisor learns what the agent is doing. */
  status: "claude" | "codex" | "generic";
  /** The accounts it can work with, by provider, and how it gets each of them. */
  accounts?: Record<string, Delivery>;
  /** For one that signs in to a service of its own: which files that leaves, the login first, and how it goes. */
  credentials?: string[];
  login?: Omit<LoginSpec, "files" | "harness">;
  /** Secret names this harness reads from its environment. */
  secrets: string[];
  /** What an allowlisted workspace has to reach for the harness to work. */
  domains: string[];
  env?: Record<string, string>;
  /** Files put in a new home folder. */
  seed?: Record<string, string>;
  /** Where it looks for skills, relative to the home folder. */
  skills?: string;
  /** How an active session discovers a new skill on disk. */
  skillRefresh?: SkillRefresh;
  /** Its own file of standing instructions, relative to the home folder. An orchestrator's go there. */
  memory?: string;
  /** Added for agents that Mindhead talks to instead of a person, so that they don't stop at a dialog. */
  unattended?: string[];
  /**
   * How it answers one question and ends: the question comes in on its standard
   * input, and its answer is all it prints there. `args` take the place of the
   * usual ones and give it no tools, as far as it can be told so. `hosts` is
   * where its models are, and nothing more. One without this can't assess skills.
   */
  answer?: { args: string[]; hosts: string[]; env?: Record<string, string> };
  /** What is on its screen when nobody is signed in (a regular expression), and how to sign in there. */
  signIn?: { screen: string; how: string };
  /** Only as it runs: pointed to another service than its own; see models.ts. */
  via?: {
    provider: string;
    /** What the service's key is called in its environment. */
    key: string;
    /** What a project may have set for its usual provider. It would take the key to the wrong place, or the other way round. */
    without: string[];
  };
}

export interface SkillSource {
  repository: string;
  commit: string;
  path: string;
}

export interface RepoSkill extends SkillSource {
  id: string;
  name: string;
  description: string;
  license?: string;
  files: SkillInfo["files"];
  exec: string[];
  rev: string;
  why?: string;
}

export interface SkillRepo {
  url: string;
  id: string;
  commit: string;
  projects: string[];
  skills: RepoSkill[];
  /** One that came with Mindhead and has yet to be fetched, at `commit`; and why the last try came to nothing. */
  waiting?: { problem?: string };
  /** The folders that were left out when `skills` was made. Reading one of them leaves out the same. */
  without?: string[];
}

/** A public skill as a task and its workspace keep it: where it is from, and which content it was then. */
export interface PublicSkill extends SkillSource {
  /** "<owner>/<repo>/<name>", with "@<path>" where a name is there twice. */
  id: string;
  /** Its folder in the workspace. */
  name: string;
  rev: string;
}

/** What a person said about a public skill's content in a project. It holds until they say something else. */
export interface SkillDecision {
  id: string;
  projectId: string;
  skill: PublicSkill;
  approved: boolean;
  /** Why not, in the person's words. */
  reason?: string;
  at: number;
}

/** What in a skill can run by itself or when its agent is told to, as far as its files show. */
export interface SkillRuns {
  /** Files that are marked as runnable, or look like it. */
  scripts: string[];
  /** Commands in SKILL.md that Claude Code runs before its model sees the text. */
  commands: string[];
  /** Tools it grants with `allowed-tools`. */
  tools?: string;
  /** Hooks it sets, which Claude Code runs on events. */
  hooks?: string;
  /** It is a plugin of Claude Code as well, which can bring hooks and servers of its own. */
  plugin: boolean;
  /** Files with characters that can't be seen. */
  hidden: string[];
  /** Hosts that web addresses in its files lead to, and bare IP addresses. */
  addresses: string[];
}

/** What a model may find in a skill. */
export type FindingKind = "sends" | "downloads" | "hides" | "overrides" | "hidden" | "loads" | "mismatch" | "other";

/** One thing it found, checked for its shape. All words are the model's or the skill's. */
export interface SkillFinding {
  kind: FindingKind;
  file: string;
  /** Both only where the quote really is in that file. */
  line?: number;
  quote?: string;
  why: string;
}

/** What came of having a model look a content over. "nothing" is what it found, and doesn't say that the skill is safe. */
export interface SkillAssessment extends Assessor {
  /** The content's `rev`. */
  id: string;
  verdict: "nothing" | "found" | "unclear";
  /** Why it is unclear. */
  why?: string;
  /** Parts that no model has seen, because they aren't text. */
  unread?: string[];
  /** It is over the limit, so another model wouldn't do either. */
  tooLarge?: true;
  /** A model looked at it and answered in form. Without it, "unclear" says that none did. */
  answered?: true;
  findings: SkillFinding[];
  at: number;
}

/** One that is under way, or waits for its turn. */
export interface PendingAssessment extends Partial<Assessor> {
  /** The content's `rev`. */
  id: string;
  /** Whose logins and models it goes by. */
  projectId: string;
  skill: PublicSkill;
  /** Whose orchestrators asked for it, each by its own name for the content. They are told the result. */
  askers?: { projectId: string; skill: PublicSkill }[];
  at: number;
}

/** A skill a person keeps in Mindhead: a folder with a SKILL.md, for the agents of every project or of some. */
export interface SkillInfo {
  source?: SkillSource;
  id: string; // Its name and its folder's: lowercase letters, digits and hyphens.
  description: string; // From SKILL.md.
  missing?: { workspaceId: string; why: string }[]; // Workspaces that should have it but didn't take it, and what to do.
  projects: "all" | string[]; // [] keeps it without anybody getting it by itself. An orchestrator can still give it to a task.
  files: { path: string; size: number }[];
  at: number;
}

/** A prompt a person keeps, with blanks like {{branch}} or {{what}} to fill in. */
export interface PromptTemplate {
  id: string;
  name: string;
  body: string;
  /** Whose agents it is offered for. [] keeps it without anybody getting it. */
  projects: "all" | string[];
  at: number;
}

/** A shell command a person keeps, to run in a workspace. */
export interface SavedCommand {
  id: string;
  name: string;
  command: string;
  projects: "all" | string[];
  /** Runs by itself whenever a workspace of its project starts. */
  onStart?: boolean;
  at: number;
}

// ── Logins ───────────────────────────────────────────────────────────────

/** Somebody to have an account with: a model provider, or a home for repositories. */
export interface Provider {
  id: string;
  name: string;
  /** Signing in with an account. Without this there are only API keys. */
  account?: LoginSpec;
  /** What an API key goes by in the environment. The first is the usual name; some harnesses have another. */
  keys?: string[];
  keyNote?: string;
  /** Where a person gets a key. */
  keyPage?: string;
  /** Its login is good for git as well, at this address. */
  git?: string;
  /** What programs call it that have another name for it. OpenCode's is also the public catalog's. */
  called?: { opencode?: string; pi?: string };
  /** The harnesses that know this service by themselves, and what each calls its key. */
  readers?: Record<string, string>;
  /** Where its models are. A restricted network lets an agent there once it has the key. */
  hosts?: string[];
  /** Claude Code and Codex can work with its models, too. As its own documentation says how. */
  claude?: {
    url: string;
    /** For everything Claude Code uses a model for. Without one, the service understands Claude's own names, or see `any`. */
    model?: string;
    /** Its documentation says that Claude Code can have any of its models there. One has to be named, since Claude's own names may mean nothing. */
    any?: boolean;
    /** What the key goes by there; usually ANTHROPIC_AUTH_TOKEN. */
    key?: string;
    env?: Record<string, string>;
  };
  codex?: { url: string; model: string };
  /** A person's own addition: no harness knows it, so each is told. */
  own?: { speaks: Protocol; url: string; models: string[] };
  /** In Mindhead's list, but no harness knows it: OpenCode, Pi and Crush are told where it is and of these models, OpenCode and Pi also of another one that the agent is on. */
  told?: { speaks: Protocol; url: string; models: { id: string; name: string; context: number; output: number }[] };
  /** How long the service keeps a conversation's prompt cache after its last use, where its own documentation says so. */
  cache?: { ttlMs: number; /** Where that is written down. */ doc: string; /** Only for models whose name matches this; without it, for all. */ models?: string };
}

/** OpenAI's older protocol, which nearly everything speaks; its newer one, which Codex needs; and Anthropic's, which Claude Code needs. */
export type Protocol = "chat" | "responses" | "anthropic";

export interface LoginSpec {
  /** What the account is called: "Claude account". */
  label?: string;
  /** Whose program signs in. Otherwise it is one that every image has. */
  harness?: string;
  /** What that leaves in the home folder. The login is in the first. */
  files: string[];
  /** Ways to sign in, each run in a terminal of its own; the first is the usual one. */
  ways: {
    label: string;
    command: string[];
    /** The browser comes back to this port, so it only works on the machine Mindhead runs on. */
    callback?: number;
    /** It waits for a code that the page shows at the end. */
    paste?: boolean;
    note?: string;
  }[];
  env?: Record<string, string>;
  /** The result is a token: on the screen, or in the first file. */
  token?: { pattern: string; days?: number; file?: boolean; env?: string };
  /** Or it is all of the files, once this shows up in the first. */
  ready?: string;
  /** What the program needs in its settings to use it, by file. */
  settings?: Record<string, unknown>;
  /**
   * The service gives out a new login each time it is renewed, and the old
   * one is dead. So only one place may renew it: Mindhead. Workspaces get it
   * without the part that renews. Paths are in the first file.
   */
  renew?: { secret: string; token: string; command: string[] };
  /** Where the account's name is: "file#path". A JWT gives its email. */
  account?: string;
  /** Pieces that other harnesses' forms are made of, by name, as paths in the first file. */
  parts?: Record<string, string>;
  /** An address that turns away an account whose plan has no models. Its login then stays away from harnesses that want it only for those. */
  models?: string;
  /** Why not every harness gets it. */
  only?: string;
  caution?: string;
}

/** How a harness gets an account: as the sign-in left it, as a variable, or as its own part of a JSON file. */
export type Delivery =
  | { files: true; settings?: Record<string, unknown> }
  | { env: string }
  /** `$access` and the like in the value are filled in from the login; `$expires` and `$expires_ms` say how long it lasts. A login that is a token is `$token`. */
  | { file: string; at: string; value: Record<string, unknown>; settings?: Record<string, unknown> };

export type GitKind = "github" | "gitlab" | "gitea" | "bitbucket" | "other";

/** What the window knows about a login. The login itself never leaves the controller except into a workspace. */
export interface LoginInfo {
  id: string;
  name: string;
  /** Model providers, git hosts, and anything else a person added. GitHub is a git host that has models, too. */
  group: "models" | "git" | "other";
  accountName?: string;
  ways: { label: string; callback?: number; paste?: boolean; note?: string }[];
  /** A token can be given instead of signing in. */
  token: boolean;
  only?: string;
  caution?: string;
  signedIn: boolean;
  account?: string;
  at?: number;
  expiresAt?: number;
  /** Mindhead renews it by itself. */
  renews?: boolean;
  renewedAt?: number;
  problem?: string;
  note?: string;
  /** The name its API key goes by, whether there is one for every project, and which of the two is used where both would do. */
  keyName?: string;
  keyNote?: string;
  keyPage?: string;
  key?: string;
  use: "login" | "key";
  /** The harnesses that work with it: whether they can take the account or a key, what they get now, and whether a person said no. */
  harnesses: { id: string; name: string; account: boolean; key: boolean; gets?: "login" | "key"; off?: boolean; /** Which of its models to pick for an agent; the harness doesn't have them by itself. */ model?: string }[];
  /** False if the provider said that this account's plan has no models. */
  models?: boolean;
  /** Kept for git alone: no harness gets it for models. Only for a provider that has a git host and models on its account. */
  gitOnly?: boolean;
  /** One harness's own sign-in and not a service, so there is no usage of it to prefer or spare. */
  harnessOnly?: boolean;
  /** Whose agents get it. For git hosts and other services; a model provider's login goes to every agent that can use it. */
  projects?: "all" | string[];
  files?: string[];
  /** Workspaces where somebody signed in by hand, just there. */
  own: string[];
  git?: { kind: GitKind; host: string; url: string };
  /** What a person said about a service of their own. */
  mine?: { speaks: Protocol; url: string; models: string[] };
}

// ── Usage ────────────────────────────────────────────────────────────────

export type UsageBias = "less" | "more";

/** How much of a plan or a key is used up, and whether its service turns requests away right now. */
export interface ProviderUsage {
  /** Whose: a provider's id. */
  provider: string;
  /** A hint for orchestrators across all projects. Absent when the person has no preference. */
  bias?: UsageBias;
  /** What is used up, each with when it starts over. */
  windows: UsageWindow[];
  /** The service turns requests away right now. */
  limited?: boolean;
  /** Until when, when that is known. */
  limitedUntil?: number;
  /** Who says so: the service itself, Claude Code, or Mindhead, which saw an agent being turned away. */
  limitedBy?: "service" | "agent" | "seen";
  /** What Mindhead saw, when it is Mindhead that says so. */
  why?: string;
  /** Where the numbers come from: the service's own, what Claude Code in a workspace told, what Mindhead saw on an agent's screen, or nothing yet. */
  source: "service" | "agent" | "seen" | "unknown";
  /** When the service last answered, when an agent last told, or when Mindhead saw what it saw. */
  at: number;
  /** Why the service couldn't be asked the last time. */
  problem?: string;
  /** An agent, or a project's own choice of model, runs on it. */
  inUse?: boolean;
}

export interface UsageWindow {
  label: string;
  /** 0 to 100, or more when a window is used up and then some. */
  usedPercent?: number;
  used?: number;
  limit?: number;
  /** What is left of a balance that has no limit to use up. */
  left?: number;
  unit?: string;
  resetsAt?: number;
}

/** Where a project's repository is, and what Mindhead can do there. */
export interface ForgeInfo {
  kind: GitKind;
  host: string;
  name: string;
  /** What it calls a request to merge. */
  pr: "pull request" | "merge request";
  /** Whether Mindhead can open those and read issues: with a login, or for GitHub with this machine's gh. */
  api: boolean;
}

/** An open issue. Its words are other people's. The optional ones are there where the git host says so. */
export interface Issue {
  number: number;
  title: string;
  body: string;
  url: string;
  labels: string[];
  author?: string;
  /** ISO, in UTC. */
  updatedAt?: string;
  /** How many. */
  comments?: number;
  assignees?: string[];
}

/** What a git host is, found out before somebody signs in to it. */
export interface GitHost {
  kind: GitKind;
  name: string;
  host: string;
  url: string;
  tokenPage?: string;
  /** What the token has to be allowed to do. */
  needs?: string;
  /** Its name for the person, when it takes one along with the token. */
  asksUser?: string;
}

/** A throwaway container to sign in in. */
export interface RoomInfo {
  id: string;
  provider?: string;
  name: string;
  way: number;
  hostId: string;
  state: "making" | "open" | "done" | "failed";
  detail?: string;
  terminal?: string;
  /** The page to open, and the code to enter there, as far as the terminal shows them. */
  url?: string;
  code?: string;
}

// ── Workspaces ───────────────────────────────────────────────────────────

export type WorkspaceState =
  | "creating"
  | "running"
  | "stopped"
  | "unreachable"
  | "removing"
  | "error";

export type AgentState = "none" | "starting" | "working" | "waiting" | "idle" | "exited";

/** One stage of making a workspace. */
export interface Step {
  id: "images" | "repository" | "containers" | "isolation" | "checkout" | "engine" | "setup" | "agent";
  label: string;
  state: "todo" | "doing" | "done" | "failed";
  startedAt?: number;
  ms?: number;
}

export interface RestartSettings {
  model?: string;
  harness?: string;
  skills?: string[];
  publicSkills?: PublicSkill[];
}

export type RestartRequest = RestartSettings & { by: "person" | "orchestrator" | "mindhead"; force?: boolean };
type PendingRestart = RestartRequest & { at: number };
export type RestartEvent = Extract<TaskEvent, { what: "restarted" }>;
export type BeforeRestart = Pick<WorkspaceConfig, "model" | "harness" | "skills" | "publicSkills" | "skillCopies" | "agentStart" | "switched" | "settled" | "version">;

export interface WorkspaceConfig {
  restartPending?: PendingRestart & { skillCopies?: PersonalSkill[] };
  restartError?: string;
  /**
   * It has new settings that haven't proved themselves, and these are the ones it had. `stopped`: it wasn't
   * running when it got them, and tries them the next time it starts. `began`: since when a restart is at work
   * on it. If Mindhead ends meanwhile, the next one finds this and settles it.
   */
  restartBefore?: { settings: BeforeRestart; by: RestartRequest["by"]; began?: number; stopped?: boolean };
  restarts?: RestartEvent[];
  previousHarnesses?: string[];
  id: string;
  name: string;
  projectId: string;
  hostId: string;
  harness: string;
  /** Of another service: "minimax/MiniMax-M4". Without one, the harness decides. */
  model?: string;
  /** Without one: what its harness was given as the default when its conversation began. See `Harness.keyless`. */
  settled?: string;
  /** It has been another one since its agent last started. */
  switched?: boolean;
  /** An orchestrator: what it was reminded of, so that it hears each thing once. */
  reminded?: string[];
  /** Of the harness, in the container it has now. */
  version?: string;
  /** It is only stopped to be started again. If Mindhead ends in between, the next one does it. */
  restarting?: boolean;
  branch: string;
  base: string;
  prompt?: string;
  /** Its task as it was written, if its name or its branch was filled in for {{workspace}} or {{branch}}. */
  asked?: string;
  /** The workspace whose agent made this one. */
  parentId?: string;
  /** The one agent that leads its project's others. */
  role?: "orchestrator";
  issue?: { number: number; title: string; url: string };
  nested: boolean;
  /** Missing on older workspaces means off. */
  vms?: VmMode;
  /** Actual grant at last start when KVM was requested. */
  kvm?: KvmAccess;
  egress: EgressPolicy;
  limits: Limits;
  image: string;
  createdAt: number;
  /** Set while it is pinned; the time says where among the pinned ones. */
  pinnedAt?: number;
  /** Set while it is put away: stopped, out of the lists, and nothing is sent to it. */
  archivedAt?: number;
  /** Set with it if it ran then, so that it is started again when it is brought back. `cut`: it was in a turn. */
  archivedRunning?: { cut: boolean };
  /** When its agent got the prompt. Until then a start is still the first one. */
  launchedAt?: number;
  /** When the supervisor that agent runs under came up; a later one means the container was restarted. */
  bootedAt?: number;
  /** Until it is launched: is its first bring-up under way? If Mindhead ends in between, the next one goes on with it. Not once it has failed, or was stopped or removed. */
  bringingUp?: boolean;
  /** Skills it gets beside those shared with its project, by their ids. One may have left the library since. */
  skills?: string[];
  /** The copies a person picked, stored together with the workspace's list. */
  skillCopies?: PersonalSkill[];
  skillsFixed?: boolean;
  /** Public ones it gets, of its task. */
  publicSkills?: PublicSkill[];
  /** When its agent was last started. `fresh`: no turn of its is known to have ended, so it may have no conversation yet; `resumed`: it was told to go on with one all the same. */
  agentStart?: { at: number; fresh: boolean; resumed?: boolean; /** For a harness that has its task typed: in which terminal, and whether it was. */ task?: { terminal: string; typed: boolean; handover?: boolean } };
}

export interface TerminalInfo {
  id: string;
  /** Number used as the channel on the link. */
  n: number;
  title: string;
  kind: "agent" | "shell" | "setup";
  cols: number;
  rows: number;
  running: boolean;
  exitCode?: number;
}

export interface ListeningPort {
  port: number;
  /** Bound to loopback only, inside the workspace. */
  loopback: boolean;
  /** The program that listens, if it can be told: "vite". */
  by?: string;
}

export interface Workspace extends Omit<WorkspaceConfig, "skillCopies" | "restartBefore" | "restartPending"> {
  restartPending?: PendingRestart;
  vmDown?: boolean;
  /** The copies a person picked, without their files. */
  givenSkills?: Pick<PersonalSkill, "id" | "pick" | "rev" | "source">[];
  skillsMissing?: Record<string, string>;
  state: WorkspaceState;
  /** Since when it has been in that state, as far as this Mindhead has seen. */
  stateAt?: number;
  /** What is happening while creating, or what went wrong. */
  detail?: string;
  /** Set while it is being made, and kept when that failed. */
  progress?: { steps: Step[]; log: string };
  /** `failed`: it waits because its last turn failed, and not at a prompt. `asks`: who it waits for, when it put a question with `mindhead ask`. `ownLogin`: somebody signed in in there. */
  agent: {
    state: AgentState;
    message?: string;
    failed?: boolean;
    since: number;
    signedOut?: boolean;
    ownLogin?: boolean;
    asks?: "person" | "agent";
    /** The turn that is running, or the last one: when it began, and once it is over how long it took. */
    turn?: { at: number; ms?: number };
    /** The prompt cache its last request left at the service: when that request went out, how long the entry stays where its harness says so, how much of the context it holds, and which model. */
    cache?: { at: number; ttlMs?: number; tokens?: number; model?: string };
  };
  terminals: TerminalInfo[];
  ports: ListeningPort[];
  changes?: RepoSummary;
  /** What its supervisor last saw of the agent, for the signals. Its times are on the supervisor's clock; `got` is the controller's when they arrived, so `got - at` turns one into the other. Absent until it has said something, or if it is too old to. */
  vitals?: Vitals & { got: number };
  tests?: TestRunSummary;
  /** How the branch stands to the origin. Absent until the controller has looked. */
  origin?: OriginState;
  /** The last isolation audit. */
  audit?: AuditReport;
  pr?: { number: number; url: string; state: string };
  /** Its project has SSH keys, but something is in the way of using them here: what, as in "it was started by an older Mindhead". */
  sshKeysWhy?: string;
}

/** Something the network gate turned away. */
export interface Blocked { at: string; host: string; port: number; why: string }

export interface ContainerUsage {
  role: "workspace" | "engine" | "vm" | "egress";
  /** Percent of one CPU. */
  cpu: number;
  memoryBytes: number;
}

export interface Commit {
  id: string;
  subject: string;
  at: number;
}

/** A moment's state of a workspace's code, kept as a git commit of Mindhead's own. */
export interface Checkpoint {
  /** Its number: refs/mindhead/checkpoints/<n>. */
  n: number;
  /** before: a prompt was given. after: a turn ended. hand: somebody asked for one. */
  why: "before" | "after" | "hand";
  at: number;
  /** The commit. */
  id: string;
  /** The branch head it sat on, and the branch's name then. */
  head: string;
  branch: string;
  /** The first line of the prompt that followed, where it is known. */
  prompt?: string;
  /** What somebody called it. */
  label?: string;
  /** It doesn't know what was staged, so restoring it stages everything in it. */
  stagesAll?: boolean;
}

/** Said before one with `stagesAll` is restored. */
export const STAGES_ALL = "This checkpoint is from before Mindhead kept what was staged: everything in it will be staged.";

// ── Audit ────────────────────────────────────────────────────────────────

export interface AuditCheck {
  id: string;
  label: string;
  ok: boolean;
  /** What was found, in the engine's or the kernel's own words. */
  found: string;
}

export interface AuditReport {
  at: number;
  ok: boolean;
  containers: { name: string; role: ContainerUsage["role"]; checks: AuditCheck[] }[];
}

// ── Git ──────────────────────────────────────────────────────────────────

export interface ChangedFile {
  path: string;
  oldPath?: string;
  status: "added" | "modified" | "deleted" | "renamed";
  additions: number;
  deletions: number;
  binary: boolean;
}

/**
 * What a workspace says about its repository, every time any of it changes.
 * `files`, `additions` and `deletions` are counted from where the branch left
 * the origin; `ahead` is its own commits since then.
 */
export interface RepoSummary {
  files: number;
  additions: number;
  deletions: number;
  dirty: boolean;
  ahead: number;
  /** The branch that is checked out now, which an agent may have switched; empty when HEAD is detached. */
  branch?: string;
  /** The commit HEAD is at. */
  head?: string;
  /** The commit all of this is counted from: where the branch left the origin. */
  base?: string;
  /**
   * Different whenever anything the diff, the commits or the files could show
   * is different: HEAD, the branch, the base, or the content of any changed
   * file, also when the counts stay the same. What the window reloads by.
   */
  rev?: string;
}

/** How a workspace's branch stands to the origin, as far as the controller's copy of the origin knows. */
export interface OriginState {
  /** Commits on the origin's main branch since this branch left it (`RepoSummary.base`). */
  behind: number;
  /** What Mindhead pushed last from this workspace. `merged`: the origin's main branch has it, as commits or by a merged pull request. */
  published?: { branch: string; head: string; merged: boolean };
  /** When the origin was last asked. */
  at: number;
  /** Why the origin couldn't be asked then, so that all of this is what was known before. */
  stale?: string;
}

export interface RepoStatus {
  branch: string;
  head: string;
  base: string;
  ahead: number;
  dirty: boolean;
  files: ChangedFile[];
  /** As in `RepoSummary`. */
  rev?: string;
}

// ── Orchestration ────────────────────────────────────────────────────────

export interface InboxItem {
  id: string;
  workspaceId: string;
  /** ask: the agent waits for an answer. publish: it wants its branch pushed. report: it finished. skill: tasks of the orchestrator wait for a public skill to be approved. */
  kind: "ask" | "publish" | "report" | "skill";
  body: string;
  /** What is to be approved. Its text is asked for by its `rev`. */
  skill?: PublicSkill & { projectId: string };
  at: number;
  /** Set once somebody has dealt with it. */
  answer?: string;
  answeredAt?: number;
  /** Who answered, when it was meant for an agent: the person did it in its place. */
  answeredBy?: "person" | "agent";
  /** When the agent it is for was told. */
  toldAt?: number;
  /** The orchestrator that asked on another workspace's behalf; the answer goes there. */
  by?: string;
  /** Where it goes: the person, or the agent that made this workspace. */
  to: "user" | string;
}

/** Who wanted a workspace removed, and what for, as the end of a sentence: "to start it over". */
export interface Removal {
  by: "person" | "orchestrator" | "agent" | "mindhead";
  why?: string;
}

/** What is still known of a workspace that is gone. */
export interface RemovedWorkspace extends Removal {
  id: string;
  name: string;
  /** The task that had it, if one did. */
  taskId?: string;
  at: number;
  /** The state it was in when its removal was asked for. */
  state: Workspace["state"];
  /** The ref in the project's mirror that has its work. None: nothing was saved. */
  saved?: string;
}

/** A piece of work the orchestrator planned. */
export interface Task {
  id: string;
  projectId: string;
  /** What the orchestrator calls it; also the name of its workspace, if that is free. */
  name: string;
  /** All that the agent gets to know. */
  brief: string;
  /** Tasks that have to be done first. */
  after: string[];
  /**
   * Earlier tasks that led to this one, by name: what they reported or turned up is why it exists.
   * Not waiting: they are usually done already, and nothing is held up by them. See shared/origin.ts.
   */
  because?: string[];
  /** Why they led to it, in a few words. Only with `because`. */
  why?: string;
  harness: string;
  model?: string;
  /** Asked for; otherwise it goes where there is room. */
  hostId?: string;
  /** A branch to start from instead of the orchestrator's own. */
  from?: string;
  /** Skills that only this task's agent gets, by their ids and in order. They are fixed once it starts. */
  skills?: string[];
  /** The same out of public repositories. It starts once nothing keeps any of them from its agent, see core/public-skills.ts. */
  publicSkills?: PublicSkill[];
  /** Those of them that its agent hasn't got, each with the reason, as the orchestrator was last told. Dropped when the task starts over. */
  lacking?: Record<string, string>;
  /**
   * A restart that the orchestrator asked for, until it knows what became of it.
   * What is missing stays as it is. `held`: a public skill keeps it back, and the
   * agent goes on meanwhile; otherwise its workspace has it. `error`: why it failed.
   */
  restart?: RestartSettings & { at: number; force?: boolean; held?: boolean; error?: string };
  /**
   * waiting: for other tasks, or for room. running: its agent is at it.
   * review: it reported, and the orchestrator has to look. failed: its
   * workspace couldn't be made. done: taken over. dropped: not wanted.
   */
  state: "waiting" | "running" | "review" | "failed" | "done" | "dropped";
  workspaceId?: string;
  /**
   * Workspaces it had before and that are to be removed, which can take
   * minutes. None of them is anybody's any more, and it isn't started again
   * while one is there. They stay listed: a container that outlived its
   * removal can be found on its host again.
   */
  leaving?: string[];
  /** What was said to its agent before that could start, while Mindhead puts another workspace in the place of the one that failed. */
  carried?: { items: QueuedMessage[]; paused?: boolean };
  report?: string;
  /** Why it failed or was dropped. */
  note?: string;
  changes?: { files: number; additions: number; deletions: number };
  at: number;
  startedAt?: number;
  endedAt?: number;
  /** How often its workspace couldn't be made. Mindhead tries once more by itself. */
  failures?: number;
  /**
   * One for each time it was started, the last 20. `ended` and `how` are absent
   * while that start is under way. `why` and `step`: what went wrong, and at
   * which step of making the workspace. `again`: Mindhead started it again by
   * itself after this one.
   */
  attempts?: { at: number; workspaceId?: string; workspaceName?: string; hostId?: string; harness: string; model?: string; ended?: number; how?: "failed" | "retried" | "dropped" | "done"; why?: string; step?: string; again?: boolean }[];
  /** What the orchestrator was last told about its agent, so that it hears of it once. */
  told?: string;
  /** The causes of the signals that the orchestrator was told of, as `causesOf` names them, so that it hears of each once. Dropped when the task starts over. */
  signalled?: string[];
  /** Its service turns requests away until then, so it waits although its turn has come. */
  held?: { provider: string; until: number };
  /** How long the orchestrator thinks it takes, in milliseconds. Once its agent has been running for longer, it is told, and nothing else happens. */
  expect?: number;
  /**
   * For how long its agent has been running: `ms` from before, and what goes
   * on since `since`, which is absent while the time doesn't count. `told`:
   * the orchestrator heard that it takes longer than expected. All of it is
   * dropped when the task starts over. Tasks that ended before Mindhead kept
   * this for all of them have it only with `expect`.
   */
  ran?: { ms: number; since?: number; told?: boolean };
  /** Nobody planned it here: Mindhead made it for a workspace of the orchestrator (`from`, its id) that it found without a task. */
  adopted?: { at: number; from: string; because: "no task pointed at it" };
  /** What happened to it, the oldest first and the last 200. Only ever added to. See history.ts. */
  history?: TaskEvent[];
}

/**
 * What an entry in a task's history says, by its kind. `workspaceId` and
 * `workspaceName` are those of that moment. `text` is the beginning of what was
 * said and `reason` the first line of one; both come out of workspaces.
 */
export interface TaskEventDetails {
  planned: { harness: string; model?: string; hostId?: string; after?: string[]; because?: string[]; why?: string; skills?: string[] };
  /** Each start has one, and only one. Without a workspace: it failed before there was one. `reclaimed`: Mindhead ended during it, and the next one found its workspace. */
  started: { workspaceId?: string; workspaceName?: string; hostId: string; harness: string; model?: string; reclaimed?: true };
  /** One bring-up of its workspace, written down when that is over, with every step it reached: since when, and for how long. If it failed or was called off, that was in the last one. */
  step: { workspaceId: string; workspaceName: string; how: "up" | "failed" | "called-off"; steps: { step: Step["id"]; at: number; ms: number }[] };
  /** Without a `started` before it, it wasn't allowed to start. */
  "start-failed": { workspaceId?: string; workspaceName?: string; step?: string; reason: string };
  /** Mindhead's own second try. The `started` of that comes when it has a workspace. */
  "started-again": Record<string, never>;
  sent: { text: string; how: SentHow };
  asked: { text: string };
  answered: { text: string };
  reported: { text: string };
  /** `text`: its last words. */
  stopped: { how: "no-report" | "stuck" | "failed" | "exited"; text?: string };
  /** What else Mindhead told the orchestrator about it. `signals`: those that tripped. */
  told: { about: "signal" | "overdue" | "archived" | "workspace-stopped" | "workspace-error" | "signed-out" | "limited" | "held" | "lost" | "not-removed" | "skills" | "skill-approved" | "restart"; signals?: SignalKind[]; reason?: string };
  adopted: { workspaceId: string; workspaceName: string; hostId: string; harness: string; model?: string; because: string };
  /** `version`: of the harness, where it is known. A restart may be for nothing but a newer one. */
  restarted: { from: RestartSettings & { version?: string }; to: RestartSettings & { version?: string } };
  /** With what it is to start now. */
  retried: { harness: string; model?: string; hostId?: string; skills?: string[] };
  dropped: { reason?: string };
  /** `merged`: its work was in the orchestrator's branch. */
  accepted: { merged: boolean; changes?: { files: number; additions: number; deletions: number } };
  /** `why` is the end of a sentence: "to start it over". `saved`: the ref in the project's mirror that has its work. */
  "workspace-removed": { workspaceId: string; workspaceName: string; why?: string; saved?: string };
}

/** Something that happened to a task, and who caused it. */
export type TaskEvent = { [K in keyof TaskEventDetails]: { at: number; what: K; by: "orchestrator" | "person" | "mindhead" | "agent"; detail: TaskEventDetails[K] } }[keyof TaskEventDetails];

/** Something Mindhead wants to say to an agent, once that one can listen. */
export interface AgentMessage {
  id: string;
  to: string;
  text: string;
  at: number;
  /** It was sent off with others in one text, under this name, and no answer has come yet. */
  sending?: string;
}

/** Something a person lined up for an agent: it goes in when the agent has finished the turn the one before started. */
export interface QueuedMessage {
  id: string;
  workspaceId: string;
  text: string;
  /** Its place in the line. */
  pos: number;
  at: number;
  /** Who said it, if it wasn't the person. */
  by?: Said["by"];
  /** It was meant to go in at once, but its agent was still starting: it goes before what was lined up, even if that is paused. */
  first?: boolean;
  /** It is being sent at once right now. Found at a start of Mindhead, it was when the last one ended. */
  sending?: boolean;
  /** It may have gone in: no answer came, and its workspace couldn't write down what was typed. Or it was taken out and put back after a try without an answer, or stands half typed where nobody can see it. Only a person sends it again. */
  maybe?: boolean;
  /** It was asked to be typed and no answer came, so it may have been. The queue asks again, under the same name. */
  tried?: boolean;
  /** What its workspace knows it by, if that isn't made of its id and text: see `deliveryOf`. Gone with another text. */
  as?: string;
}

/** What was taken out of a queue, with the ids of the whole line as it was, so that it can be put back at its place. */
export interface TakenOut {
  items: QueuedMessage[];
  line: string[];
}

/** What became of something said to an agent: typed into the one that runs, kept until the agent has started and heard its task, or typed into one that wasn't running and was started for it. "unsure": its workspace didn't answer in time, so it is in the queue, which finds out and types it if it wasn't. "maybe": the same, but its workspace can't write down what was typed, so nobody can find out, and it is only sent again by a person. */
export type SentHow = "sent" | "later" | "started" | "unsure" | "maybe";

/** An orchestrator, and what became of the goal it was given. A new one just has it, and then nothing is said of that. */
export type Begun = Workspace & { how?: SentHow };

/** Something that was said in a workspace, as the controller keeps it: what was sent to the agent, and what it said when a turn ended. */
export interface Said {
  /** Who said it. "agent" is this workspace's own agent, or another one, as `own` says. */
  by: "person" | "agent" | "mindhead";
  /** Its own agent said it when a turn ended; false when it was sent to it. (Older entries don't say, and are taken to be its own.) */
  own: boolean;
  text: string;
  at: number;
}

/** One place where the words were found. */
export interface SearchHit {
  workspaceId: string;
  by: "person" | "agent" | "mindhead";
  /** What it is, in a word. */
  kind: "task" | "message" | "question" | "answer" | "report" | "brief" | "note" | "terminal";
  /** When it was said, if that is known. */
  at?: number;
  /** A line of it for a list, with the words that matched marked. */
  snippet: { text: string; hit?: boolean }[];
  /** More of it, as it was written, for when the hit is opened on its own. */
  passage: { text: string; hit?: boolean }[];
  /** Where it is on the agent's terminal, if it was found there. */
  find?: { terminal: string; line: number; term: string };
}

export interface SearchResults {
  /** Newest first. When there are more than fit, the newest of every workspace comes before the rest. */
  hits: SearchHit[];
  /** Workspaces whose agent's side wasn't searched in full, and why. */
  skipped: { workspaceId: string; why: "stopped" | "offline" | "timeout" | "old" | "partial" }[];
  /** How many matches there were beyond those returned. */
  more: number;
  tookMs: number;
}

export interface ReviewNote {
  id: string;
  workspaceId: string;
  path: string;
  line: number;
  side: "old" | "new";
  code: string;
  body: string;
  at: number;
  sentAt?: number;
}

export interface Schedule {
  id: string;
  name: string;
  projectId: string;
  harness: string;
  model?: string;
  prompt: string;
  cron: string;
  enabled: boolean;
  lastRunAt?: number;
  nextRunAt?: number;
}

/** A serial device on the machine Mindhead runs on: a board, mostly. */
export interface DeviceInfo {
  id: string;
  name: string;
  path?: string;
  present: boolean;
  /** Where it is in every workspace that has it: rfc2217://localhost:<port>. */
  port?: number;
  /** Who has it. */
  workspaces: string[];
  projects: string[];
  /** Whose program is connected to it right now. */
  user?: { workspaceId: string; since: number };
  /** It has USB of its own, so what is on it can make it a keyboard to this machine. */
  shifty: boolean;
  /** Why it couldn't be opened the last time. */
  problem?: string;
}

/** The models a harness can be told to use in a project, with the logins and keys there are. */
export interface ModelChoices {
  list: { id: string; name: string; /** Whose: "MiniMax". */ of: string; /** What it's good for, and what it costs. */ note?: string }[];
  /** What it uses when nothing is picked, if that isn't up to the harness: nobody is signed in to its own service, or by itself it would go to one that nobody has a key for. */
  usual?: string;
  /** What an orchestrator's agents start with when it asks for none, with what a person picked and allows, and `without` that pick. Only for a harness that they may use. */
  crew?: { model?: string; without?: string };
  /** Services with too many to list, and how theirs are named. */
  many?: string[];
  /** The same services, for a window that lets a person look through them: "models.catalog" has their models. */
  browse?: { service: string; name: string; count: number }[];
}

/** One model of a service that has too many to list, as "models.catalog" gives it. */
export interface CatalogModel {
  /** To pick it with this harness, as `workspace.model` and a crew's models take it: "openrouter/anthropic/claude-opus-5.6". */
  id: string;
  /** Who made it, as the service writes it: "anthropic". Empty where the service doesn't say. */
  maker: string;
  /** Without the service and the maker: "claude-opus-5.6". */
  name: string;
  /** One line of plain text from the catalog. Somebody else's words. */
  description?: string;
  /** For a million tokens in, and out, in dollars. */
  price?: [number, number];
  /** Tokens. */
  context?: number;
  /** It takes no images. */
  textOnly?: boolean;
  /** "2026-11-03" or "2026-11". */
  released?: string;
}

/** All the models of one such service that a harness can use in a project. */
export interface ServiceCatalog {
  notice?: string;
  /** "openrouter" */
  service: string;
  /** "OpenRouter" */
  name: string;
  /** When the catalog was read. */
  at?: number;
  models: CatalogModel[];
}

/** What an orchestrator finds among those with `mindhead models`. */
export interface ModelHits {
  notices?: string[];
  /** How many it could have been, and how many it was. */
  among: number;
  found: number;
  /** The first of them. The descriptions are quoted already. */
  models: { id: string; harnesses: string[]; facts: string; description?: string }[];
}

// ── The whole state, as the UI gets it ───────────────────────────────────

export interface AppState {
  version: string;
  hosts: Host[];
  projects: ProjectConfig[];
  workspaces: Workspace[];
  harnesses: (Pick<Harness, "id" | "name" | "secrets" | "signIn" | "skillRefresh"> & { /** It has a skills folder. */ takesSkills?: boolean; /** It can be told which model to use. */ picks: boolean; /** It can look a skill over. */ assesses?: boolean; /** Also in the middle of a conversation: "any", or any "named" one but not its own choice. */ switches?: "any" | "named"; about?: string; /** The latest there is. */ version?: string; /** Hosts that are just getting it. */ updating?: string[]; /** Hosts where it couldn't be installed, and which one is used there instead. */ stuck?: { hostId: string; version: string; why: string }[] })[];
  /** What the models are good for, by "<harness> <model>", and since when that is known. */
  about: { models: Record<string, string>; at?: number; problem?: string };
  /** When the registry was last asked for new versions. */
  versions: { at?: number; problem?: string };
  /** What there is to pick from, by project and harness. */
  models: Record<string, Record<string, ModelChoices>>;
  inbox: InboxItem[];
  tasks: Task[];
  /** What became of the last workspace of a task, where that was removed. */
  removed: RemovedWorkspace[];
  /** How many messages wait for an agent, by workspace. */
  untold: Record<string, number>;
  /** What a person has lined up for an agent, by workspace: what waits, whether a message would go in right now, and why not. */
  queued: Record<string, {
    items: QueuedMessage[]; ready: boolean; paused?: boolean; held?: string;
    /** Archiving paused it and not a person, so it goes on once the agent is brought back. */
    pausedBy?: "archiving";
    /** The messages that are held because somebody edits them. */
    editing?: string[];
    /** What became of messages that went while somebody was editing them, by id. */
    gone?: Record<string, "sent" | "removed">;
  }>;
  notes: ReviewNote[];
  schedules: Schedule[];
  logins: LoginInfo[];
  /** How much of each plan or key is used up; by provider. */
  usage: ProviderUsage[];
  /** Services that can be asked for usage, with the time each can be asked again. */
  usageChecks?: Record<string, number>;
  skills: SkillInfo[];
  skillRepos: SkillRepo[];
  /** What was decided about public skills, in every project. */
  skillDecisions: SkillDecision[];
  /** What models found in public skills, by content. */
  assessments: SkillAssessment[];
  assessing: PendingAssessment[];
  templates: PromptTemplate[];
  commands: SavedCommand[];
  /** By project. None for one that has no address to push to. */
  forges: Record<string, ForgeInfo>;
  rooms: RoomInfo[];
  /** Names only; values never leave the controller except into a workspace. */
  secrets: { name: string; scope: string }[];
  /** Never the private halves. */
  sshKeys: SshKeyInfo[];
  forwards: { workspaceId: string; port: number; localPort: number }[];
  /** Forwarded ports that are open a second time, with our script in the pages. See core/preview.ts. */
  previews: { workspaceId: string; port: number; url: string; origin: string }[];
  devices: DeviceInfo[];
}

export interface ModelEndpoint {
  name: string;
  tag?: string;
  price?: [number, number];
  context?: number;
  speed?: number;
  quantization?: string;
}
