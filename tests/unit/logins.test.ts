import { fitted } from "../../src/core/models.ts";
import { parse as tree, valueOf } from "../../src/guest/jsonc.ts";

import { expect, test } from "bun:test";
import { existsSync, mkdirSync, utimesSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tempDir } from "../home.ts";
import { join } from "node:path";
import { gitEnv, filesFor, type GitLogin, isAt, parseRemote, serverUrl } from "../../src/core/forges.ts";
import { accountsOf, harness, harnesses } from "../../src/core/harnesses.ts";
import { checkHomePath, claims, converted, forWorkspaces, lifetime, Logins as Central, LoginStore, readPrompt, runOut } from "../../src/core/logins.ts";
import { providers } from "../../src/core/providers.ts";
import { Secrets } from "../../src/core/store.ts";
import { Logins } from "../../src/guest/logins.ts";
import { AgentStatus } from "../../src/guest/status.ts";

/** As OpenCode reads its settings: with comments, and commas after the last entry. */
const parse = (text: string) => valueOf(tree(text, { comments: true, trailingCommas: true }));

const temp = () => tempDir("logins-");
const b64 = (value: unknown) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64");
const jwt = (payload: object) => `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.sig`;
const DAY = 86_400;
const now = Math.floor(Date.now() / 1000);
const openai = providers().get("openai")!.account!;
const codex = harness("codex");
const auth = (exp: number, refresh = "r1") => ({ ".codex/auth.json": b64({ auth_mode: "chatgpt", tokens: { id_token: jwt({ email: "me@example.com" }), access_token: jwt({ iat: exp - 10 * DAY, exp, n: 1 }), refresh_token: refresh, account_id: "a" }, last_refresh: "x" }) });
const read = (files: Record<string, string>) => JSON.parse(Buffer.from(files[".codex/auth.json"]!, "base64").toString());

test("workspaces get a login without the part that renews it", () => {
  const files = auth(now + 5 * DAY, "private-refresh-token");
  const given = read(forWorkspaces(files, openai));
  expect(given.tokens.refresh_token).toBe("");
  expect(given.tokens.access_token).toBe(read(files).tokens.access_token);
  expect(given.last_refresh).toBe("x");
  expect(JSON.stringify(given)).not.toContain("private-refresh-token");
  // Others don't change when they are renewed, so they go out whole.
  const google = { ".gemini/oauth_creds.json": b64({ refresh_token: "1//x" }) };
  expect(forWorkspaces(google, providers().get("google")!.account)).toEqual(google);
});

test("what runs before a harness is a script that a shell understands", () => {
  for (const h of harnesses().values()) if (h.before) expect(Bun.spawnSync(["bash", "-n", "-c", h.before]).exitCode).toBe(0);
  // Codex: a key replaces the key from before, but not a login.
  const home = temp();
  mkdirSync(join(home, ".codex"));
  const run = () => Bun.spawnSync(["bash", "-c", `codex() { echo "codex $*"; }; ${codex.before}`], { env: { HOME: home, PATH: process.env.PATH!, OPENAI_API_KEY: "sk-1" } }).stdout.toString();
  expect(run()).toBe("codex login --with-api-key\n");
  writeFileSync(join(home, ".codex/auth.json"), '{"OPENAI_API_KEY":"sk-0","tokens":null}');
  expect(run()).toBe("codex login --with-api-key\n");
  writeFileSync(join(home, ".codex/auth.json"), Buffer.from(auth(now)[".codex/auth.json"], "base64"));
  expect(run()).toBe("");
});

test("when a login has to be renewed", () => {
  const life = lifetime(auth(now + 10 * DAY), openai)!;
  expect(life.ends).toBe((now + 10 * DAY) * 1000);
  expect(life.renewAt).toBe((now + 7 * DAY) * 1000);
  // With an API key in the file, or nothing to renew with, never.
  expect(lifetime({ ".codex/auth.json": b64({ OPENAI_API_KEY: "sk-x" }) }, openai)).toBeUndefined();
  expect(lifetime(auth(now + DAY, ""), openai)).toBeUndefined();
  expect(lifetime({ ".codex/auth.json": b64("not json") }, openai)).toBeUndefined();
  const spent = runOut(jwt({ exp: now + DAY, sub: "me" }));
  expect(claims(spent)).toEqual({ exp: 1, sub: "me" });
  expect(spent.split(".")).toHaveLength(3);
});

test("only plain files in the home folder can be a login", () => {
  for (const good of [".npmrc", ".docker/config.json", ".config/gh/hosts.yml", ".aws/sso/cache/a_b-c.json"]) expect(checkHomePath(good)).toBe(good);
  for (const bad of ["", "/etc/passwd", "../x", ".ssh/../../x", "a//b", "./x", ".mindhead/logins.json", "a b", "x\n", "~/.x", undefined, 7]) expect(() => checkHomePath(bad)).toThrow("isn't a file in the home folder");
});

test("what a sign-in program prints, as a page and a code", () => {
  expect(readPrompt("Starting local login server on http://localhost:1455.\nIf your browser did not open:\n\nhttps://auth.openai.com/oauth/authorize?a=1&b=2\n")).toEqual({ url: "https://auth.openai.com/oauth/authorize?a=1&b=2", code: undefined });
  expect(readPrompt("See https://docs.example.com/help.\n1. Open https://github.com/login/device\n2. Enter this one-time code: WDJB-MJHT\n")).toEqual({ url: "https://github.com/login/device", code: "WDJB-MJHT" });
  expect(readPrompt("│ https://claude.ai/oauth/authorize?x=y │")).toEqual({ url: "https://claude.ai/oauth/authorize?x=y", code: undefined });
  expect(readPrompt("nothing yet, ABCD-1234")).toEqual({ url: undefined, code: undefined });
});

test("the store is a file only you can read", () => {
  const file = join(temp(), "logins.json");
  const store = new LoginStore(file);
  store.put({ id: "openai", name: "OpenAI", provider: "openai", files: auth(now), at: 1, use: "login" });
  expect(statSync(file).mode & 0o777).toBe(0o600);
  expect(new LoginStore(file).get("openai")!.name).toBe("OpenAI");
  store.delete("openai");
  expect(new LoginStore(file).all()).toEqual([]);
  expect(new LoginStore(file).by).toBe(store.by);
});

test("logins that 0.4 kept by harness become the provider's", () => {
  const file = join(temp(), "logins.json");
  const old = (id: string) => ({ id, name: id, harness: id, at: 1, use: "login" });
  writeFileSync(file, JSON.stringify({ by: "me", logins: { claude: { ...old("claude"), token: "t" }, codex: { ...old("codex"), files: auth(now) }, pi: old("pi"), n1: { id: "n1", name: "npm", files: {}, at: 1, use: "login", projects: "all" } } }));
  const store = new LoginStore(file);
  expect(store.all().map((l) => [l.id, l.name, l.provider])).toEqual([["anthropic", "Anthropic", "anthropic"], ["openai", "OpenAI", "openai"], ["n1", "npm", undefined]]);
  expect(store.by).toBe("me");
});

test("one login, in the words of every harness that can use it", () => {
  const files = auth(now + 5 * DAY, "private-refresh-token");
  const access = read(files).tokens.access_token;
  const as = (id: string) => { const how = accountsOf(harness(id)).openai!; return "value" in how ? { at: how.at, value: converted(how.value, { files }, openai) as any } : how; };
  expect(as("codex")).toEqual({ files: true });
  const oauth = { type: "oauth", access, refresh: "", expires: (now + 5 * DAY) * 1000, accountId: "a" };
  expect(as("opencode")).toEqual({ at: "openai", value: oauth });
  expect(as("pi")).toEqual({ at: "openai-codex", value: oauth });
  expect(as("crush")).toEqual({ at: "providers.openai", value: { api_key: access, oauth: { access_token: access, refresh_token: "", expires_at: now + 5 * DAY } } });
  for (const id of ["opencode", "pi", "crush"]) expect(JSON.stringify(as(id))).not.toContain("r1");
  // One that is a token has nothing to take apart.
  const github = accountsOf(harness("opencode")).github as { at: string; value: unknown };
  expect([github.at, converted(github.value, { token: "gho_x" }, providers().get("github")!.account!)]).toEqual(["github-copilot", { type: "oauth", access: "gho_x", refresh: "gho_x", expires: 0 }]);
});

test("which of an account and a key a harness gets", () => {
  const secrets = new Secrets(join(temp(), "secrets.json"));
  const central = new Central({ secrets, hosts: { config: (id: string) => ({ logins: id !== "distrusted" }) } } as any);
  (central as any).store = new LoginStore(join(temp(), "logins.json"));
  const env = (id: string, projectId = "p", hostId = "h") => central.env({ harness: id, projectId, hostId } as any, harness(id));
  const sign = (id: string, more: object) => central.store.put({ id, name: id, provider: id, at: 1, use: "login", ...more });
  const git = { kind: "github", url: "https://github.com", username: "me" } as const;

  secrets.set("all", "ANTHROPIC_API_KEY", "key");
  expect(env("claude")).toEqual({ ANTHROPIC_API_KEY: "key" });
  sign("anthropic", { token: "account" });
  // The account goes first where it can be used, and the key is for the others.
  expect(env("claude")).toEqual({ CLAUDE_CODE_OAUTH_TOKEN: "account" });
  expect(env("pi")).toEqual({ ANTHROPIC_API_KEY: "key" });
  expect(env("claude", "p", "distrusted")).toEqual({ ANTHROPIC_API_KEY: "key" });
  sign("anthropic", { token: "account", use: "key" });
  expect(env("claude")).toEqual({ ANTHROPIC_API_KEY: "key" });
  sign("anthropic", { token: "account" });
  secrets.set("special", "ANTHROPIC_API_KEY", "its own");
  expect(env("claude", "special")).toEqual({ ANTHROPIC_API_KEY: "its own" });

  // A token just for Copilot is there to keep the login away from it.
  sign("github", { token: "gho_all", git });
  expect(env("copilot")).toEqual({ COPILOT_GITHUB_TOKEN: "gho_all" });
  secrets.set("all", "COPILOT_GITHUB_TOKEN", "github_pat_small");
  expect(env("copilot")).toEqual({ COPILOT_GITHUB_TOKEN: "github_pat_small" });
  secrets.delete("all", "COPILOT_GITHUB_TOKEN");
  // The others get it in their own files, and only if it is of use there.
  const parts = (id: string) => (central as any).given({ harness: id, projectId: "p", hostId: "h" }).flatMap((l: any) => (l.id === "github" ? l.parts : []));
  expect(env("opencode")).toEqual({ ANTHROPIC_API_KEY: "key" });
  expect(["opencode", "pi", "crush", "copilot"].map((id) => parts(id).map((p: any) => p.at))).toEqual([["github-copilot"], ["github-copilot"], ["providers.copilot"], []]);
  for (const no of [{ token: "gho_all", git, models: false }, { token: "github_pat_x", git }]) {
    sign("github", no);
    expect(["opencode", "pi", "crush"].flatMap(parts)).toEqual([]);
    expect(env("copilot")).toEqual({ COPILOT_GITHUB_TOKEN: no.token });
  }
  for (const no of [{ token: "ghp_classic", git }, { token: "gho_all", git, without: ["copilot"] }]) { sign("github", no); expect(env("copilot")).toEqual({}); }
});

test("a login can be kept for git alone, and brought back", async () => {
  const secrets = new Secrets(join(temp(), "secrets.json"));
  const central = new Central({
    secrets, changed: () => {}, about: { loginsChanged: () => {} }, hosts: { config: () => ({}) },
    workspaces: { all: () => [] }, store: { workspaces: { all: () => [] } }, project: () => ({ id: "p", source: "https://github.com/me/shop.git" }),
  } as any);
  (central as any).store = new LoginStore(join(temp(), "logins.json"));
  const git = { kind: "github", url: "https://github.com", username: "me" } as const;
  central.store.put({ id: "github", name: "GitHub", provider: "github", token: "gho_all", git, at: 1, use: "login", without: ["opencode"], projects: ["p"] });
  const w = (id: string) => ({ harness: id, projectId: "p", hostId: "h" }) as any;
  const env = (id: string) => central.env(w(id), harness(id));
  const has = (id: string) => (central as any).given(w(id)).some((l: any) => l.id === "github");
  const info = () => central.all().find((l) => l.id === "github")!;
  const gets = () => info().harnesses.filter((h) => h.gets === "login").map((h) => h.id).sort();

  // As it comes: three harnesses have it, one was unticked.
  expect([gets(), env("copilot"), ["opencode", "pi", "crush"].map(has), info().gitOnly]).toEqual([["copilot", "crush", "pi"], { COPILOT_GITHUB_TOKEN: "gho_all" }, [false, true, true], undefined]);

  central.update("github", { gitOnly: true });
  expect([info().gitOnly, gets()]).toEqual([true, []]);
  // Nobody has it for models, Copilot CLI included: not in its environment, not in anybody's files, not among its accounts.
  expect(["opencode", "pi", "crush", "copilot"].map((id) => [has(id), env(id), (central as any).accounts(w(id)).length])).toEqual(Array(4).fill([false, {}, 0]));
  // The ticks and the projects it is shared with are as they were.
  expect([central.store.get("github")!.without, central.store.get("github")!.projects, info().harnesses.find((h) => h.id === "opencode")!.off]).toEqual([["opencode"], ["p"], true]);
  // Git is unchanged: Mindhead's own, and what the agents of that project get.
  expect([central.gitFor("https://github.com/me/shop.git")!.token, (central as any).given(w("shell")).map((l: any) => l.id)]).toEqual(["gho_all", ["git"]]);

  // A token of its own is not the login, and still goes to Copilot CLI.
  secrets.set("all", "COPILOT_GITHUB_TOKEN", "github_pat_small");
  expect([env("copilot"), info().harnesses.find((h) => h.id === "copilot")!.gets]).toEqual([{ COPILOT_GITHUB_TOKEN: "github_pat_small" }, "key"]);
  secrets.delete("all", "COPILOT_GITHUB_TOKEN");
  // And nothing is asked about Copilot with the login.
  expect(await central.askModels("github")).toBeUndefined();

  // Switching it off brings everything back, with the ticks as they were.
  central.update("github", { gitOnly: false });
  expect([info().gitOnly, gets(), env("copilot"), ["opencode", "pi", "crush"].map(has), central.store.get("github")!.without]).toEqual([undefined, ["copilot", "crush", "pi"], { COPILOT_GITHUB_TOKEN: "gho_all" }, [false, true, true], ["opencode"]]);

  // A login that has no models to switch off is left alone.
  central.store.put({ id: "openai", name: "OpenAI", provider: "openai", files: auth(now), at: 1, use: "login" });
  central.update("openai", { gitOnly: true });
  expect([central.store.get("openai")!.gitOnly, central.all().find((l) => l.id === "openai")!.gitOnly, central.all().find((l) => l.id === "openai")!.harnesses.filter((h) => h.gets === "login").map((h) => h.id).sort()]).toEqual([undefined, undefined, ["codex", "crush", "opencode", "pi"]]);
});

test("signing in again keeps it for git alone, and asks GitHub nothing about Copilot", async () => {
  const asked: string[] = [];
  const server = Bun.serve({ port: 0, fetch: (req) => {
    const path = new URL(req.url).pathname;
    asked.push(path);
    if (path === "/api/v3/meta") return new Response("{}", { headers: { "x-github-request-id": "1" } });
    if (path === "/api/v3/user") return Response.json({ login: "me", id: 1, name: "Me", email: "me@example.com" });
    return new Response("{}", { status: 200 });
  } });
  const github = providers().get("github")!;
  const real = { git: github.git, models: github.account!.models };
  github.git = server.url.origin;
  github.account!.models = `${server.url.origin}/models`;
  try {
    const central = new Central({
      secrets: new Secrets(join(temp(), "secrets.json")), changed: () => {}, forgesChanged: () => {}, about: { loginsChanged: () => {} }, hosts: { config: () => ({}) },
      workspaces: { all: () => [] }, store: { workspaces: { all: () => [] } }, project: () => ({ id: "p", source: "https://github.com/me/shop.git" }),
    } as any);
    (central as any).store = new LoginStore(join(temp(), "logins.json"));
    const askedModels = () => asked.filter((p) => p === "/models").length;

    await central.setGit({ url: server.url.origin, token: "gho_one" });
    expect([central.store.get("github")!.models, askedModels()]).toEqual([true, 1]);

    central.update("github", { without: ["opencode"], gitOnly: true });
    await central.setGit({ url: server.url.origin, token: "gho_two" });
    const stored = central.store.get("github")!;
    // The new token, still for git alone, with the ticks and what was known about the plan.
    expect([stored.token, stored.gitOnly, stored.without, stored.projects, stored.models]).toEqual(["gho_two", true, ["opencode"], [], true]);
    expect(askedModels()).toBe(1);
    expect(await central.askModels("github")).toBe(true);
    expect(askedModels()).toBe(1);
    expect(central.all().find((l) => l.id === "github")!.harnesses.filter((h) => h.gets === "login")).toEqual([]);

    central.update("github", { gitOnly: false });
    expect(central.all().find((l) => l.id === "github")!.harnesses.filter((h) => h.gets === "login").map((h) => h.id).sort()).toEqual(["copilot", "crush", "pi"]);
  } finally {
    github.git = real.git;
    github.account!.models = real.models;
    server.stop(true);
  }
});

test("a git login goes out for models only if its account has any", async () => {
  let answer = 200;
  const asked: (string | null)[] = [];
  const server = Bun.serve({ port: 0, fetch: (req) => { asked.push(req.headers.get("authorization")); return new Response("{}", { status: answer, headers: answer === 302 ? { location: "/else" } : {} }); } });
  const account = providers().get("github")!.account!;
  const real = account.models;
  account.models = server.url.href;
  try {
    const central = new Central({ changed: () => {}, about: { loginsChanged: () => {} }, workspaces: { all: () => [] } } as any);
    (central as any).store = new LoginStore(join(temp(), "logins.json"));
    const git = { kind: "github", url: "https://github.com", username: "me" } as const;
    const sign = (token: string) => central.store.put({ id: "github", name: "GitHub", provider: "github", token, git, at: 1, use: "login" });
    const ask = async (status: number) => { answer = status; await central.askModels("github"); return central.store.get("github")!.models; };
    sign("gho_x");
    expect(await ask(503)).toBeUndefined();
    expect(await ask(403)).toBe(false);
    // Trouble on the way says nothing about the plan, and a redirect isn't followed with a token.
    for (const status of [503, 302]) expect(await ask(status)).toBe(false);
    expect(await ask(200)).toBe(true);
    expect(asked).toEqual(Array(5).fill("Bearer gho_x"));
    // Another kind of token is no use there anyway.
    sign("github_pat_x");
    expect(await ask(200)).toBeUndefined();
    expect(asked).toHaveLength(5);
  } finally {
    account.models = real;
    server.stop(true);
  }
});

test("providers and harnesses fit together", () => {
  for (const h of harnesses().values()) {
    for (const id of Object.keys(accountsOf(h))) expect(providers().get(id)?.account).toBeDefined();
    // Every key it reads belongs to somebody, or nobody could ever hand it one from the page.
    for (const name of h.secrets) if (name !== "CLAUDE_CODE_OAUTH_TOKEN") expect([...providers().values()].filter((p) => p.keys?.includes(name))).toHaveLength(1);
  }
  // Subscriptions that a provider keeps to its own program go to no other.
  const users = (id: string) => [...harnesses().values()].filter((h) => id in accountsOf(h)).map((h) => h.id).sort();
  expect([users("anthropic"), users("google"), users("openai"), users("github")]).toEqual([["claude"], ["gemini"], ["codex", "crush", "opencode", "pi"], ["copilot", "crush", "opencode", "pi"]]);
});

test("addresses of repositories and of servers", () => {
  const cases: [string, string, string][] = [
    ["git@github.com:a/b.git", "github.com", "a/b"], ["https://github.com/a/b/", "github.com", "a/b"], ["ssh://git@git.example.com:2222/team/sub/x.git", "git.example.com", "team/sub/x"],
    ["https://me@git.example.com:3000/a/b.git", "git.example.com:3000", "a/b"], ["host:a/b", "host", "a/b"],
  ];
  for (const [remote, host, path] of cases) expect(parseRemote(remote)).toMatchObject({ host, path });
  for (const none of ["/home/me/x", "relative", ""]) expect(parseRemote(none)).toBeUndefined();
  // SSH has its own port, so there only the name counts.
  expect(isAt("ssh://git@git.example.com:2222/a/b", "https://git.example.com:3000")).toBe(true);
  expect(isAt("https://git.example.com/a/b", "https://git.example.com:3000")).toBe(false);
  expect(isAt("https://github.com.evil.example/a/b", "https://github.com")).toBe(false);
  expect(["GitLab.com", "https://git.example.com:3000/", "http://localhost:3000", "https://x.example/gitlab/"].map(serverUrl)).toEqual(["https://gitlab.com", "https://git.example.com:3000", "http://localhost:3000", "https://x.example/gitlab"]);
  for (const bad of ["", "nodots", "https://me:pw@x.example", "ftp://x.example", "a b.example"]) expect(() => serverUrl(bad)).toThrow("isn't the address of a server");
});

test("git gets a login for its own server only, and never on a command line", () => {
  const login: GitLogin = { kind: "gitea", url: "https://git.example.com:3000", username: "me" };
  const home = temp();
  const ask = (env: Record<string, string>, host: string) => Bun.spawnSync(["git", "credential", "fill"], { stdin: Buffer.from(`protocol=https\nhost=${host}\n\n`), env: { PATH: process.env.PATH!, HOME: home, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/bin/false", ...env } }).stdout.toString();
  const env = gitEnv(login, "to'ken$1");
  expect(ask(env, "git.example.com:3000")).toContain("username=me\npassword=to'ken$1\n");
  expect(ask(env, "github.com")).not.toContain("password");
  expect(Object.entries(env).filter(([key]) => key.startsWith("GIT_")).map(([, value]) => value).join()).not.toContain("ken$1");
  for (const remote of ["git@git.example.com:a/b.git", "ssh://git@git.example.com:2222/a/b.git", "git.example.com:a/b.git"]) {
    const url = Bun.spawnSync(["git", "ls-remote", "--get-url", remote], { env: { PATH: process.env.PATH!, HOME: home, ...gitEnv(login, "x", remote) } }).stdout.toString().trim();
    expect(url).toBe("https://git.example.com:3000/a/b.git");
  }

  // The same in a workspace that may use it, as files.
  for (const [path, text] of Object.entries(filesFor([{ login, token: "a/b@c" }, { login: { kind: "github", url: "https://github.com", username: "octo" }, token: "gho_x" }]))) { mkdirSync(join(home, path, ".."), { recursive: true }); writeFileSync(join(home, path), text); }
  expect(ask({}, "git.example.com:3000")).toContain("username=me\npassword=a/b@c\n");
  expect(ask({}, "github.com")).toContain("username=octo\npassword=gho_x\n");
  expect(ask({}, "gitlab.com")).not.toContain("password");
  expect(readFileSync(join(home, ".config/gh/hosts.yml"), "utf8")).toContain("github.com:\n    git_protocol: https");
});

test("in a workspace: a login next to others in one file", () => {
  const home = temp();
  const file = join(home, ".x/auth.json");
  const json = () => JSON.parse(readFileSync(file, "utf8"));
  mkdirSync(join(home, ".x"));
  writeFileSync(file, '{"groq":{"key":"mine"}}');
  const put = (rev: string, value: unknown) => new Logins(home).put("a", [{ id: "openai", rev, files: {}, parts: [{ file: ".x/auth.json", at: "providers.openai", value }] }]);
  put("1", { access: "one" });
  expect(json()).toEqual({ groq: { key: "mine" }, providers: { openai: { access: "one" } } });
  put("1", { access: "one" });
  put("2", { access: "two" });
  expect(json().providers.openai.access).toBe("two");
  new Logins(home).clear();
  expect(json()).toEqual({ groq: { key: "mine" }, providers: {} });
  put("2", { access: "two" });
  new Logins(home).put("a", []);
  expect(json().providers).toEqual({});
  expect(json().groq.key).toBe("mine");
});

test("in a workspace: a default model gives way to one that somebody else put there, and goes when it no longer holds", () => {
  const home = temp(), at = ".config/opencode/opencode.json", file = join(home, at);
  const read = () => readFileSync(file, "utf8"), model = () => parse(read()).model;
  const put = (value?: string) => new Logins(home).put("a", [
    { id: "service-x", rev: "1", files: {}, parts: [{ file: at, at: "provider.x", value: { name: "X" } }] },
    ...(value ? [{ id: "default-model", rev: value, files: {}, parts: [{ file: at, at: "model", value, yields: true }] }] : []),
  ]);
  put("x/one");
  expect(parse(read())).toEqual({ provider: { x: { name: "X" } }, model: "x/one" });
  put("x/one");
  put("x/two");
  expect(model()).toBe("x/two");
  // It no longer applies, or somebody picked one: only that goes.
  put();
  expect(parse(read())).toEqual({ provider: { x: { name: "X" } } });
  // A stop takes it out, twice, and the next start brings it back.
  put("x/one");
  new Logins(home).clear();
  new Logins(home).clear();
  expect(model()).toBeUndefined();
  put("x/one");
  expect(model()).toBe("x/one");
  // Somebody writes another one in its place: that stays, whatever comes.
  writeFileSync(file, read().replace("x/one", "their/own"));
  for (const next of ["x/one", "x/two", undefined, "x/one"]) { put(next); expect(model()).toBe("their/own"); }
  new Logins(home).clear();
  expect(model()).toBe("their/own");
  // One that was there first, with comments, isn't touched at all.
  const theirs = '{ // mine\n  "model": "their/own", "provider": { "x": { "name": "X" } },\n}';
  writeFileSync(file, theirs);
  put("x/one");
  put("x/two");
  expect(read()).toContain('{ // mine\n  "model": "their/own"');
  // Until they take it out.
  writeFileSync(file, "{}");
  put("x/two");
  expect(model()).toBe("x/two");
});

test("in a workspace: written once, changed when a new one comes, gone when it's taken back", () => {
  const home = temp();
  const at = (path: string) => readFileSync(join(home, path), "utf8");
  const logins = new Logins(home);
  const one = { id: "codex", rev: "1", files: { ".codex/auth.json": b64("first") } };
  logins.put("a", [one, { id: "npm", rev: "1", files: { ".npmrc": b64("token=x"), ".old": b64("y") } }]);
  expect([at(".codex/auth.json"), at(".npmrc")]).toEqual(["first", "token=x"]);
  expect(statSync(join(home, ".codex/auth.json")).mode & 0o777).toBe(0o600);

  // The harness changed its copy. The same login doesn't undo that; a new one does.
  writeFileSync(join(home, ".codex/auth.json"), "first, refreshed");
  logins.put("a", [one, { id: "npm", rev: "2", files: { ".npmrc": b64("token=z") } }]);
  expect(at(".codex/auth.json")).toBe("first, refreshed");
  expect(at(".npmrc")).toBe("token=z");
  expect(existsSync(join(home, ".old"))).toBe(false);
  new Logins(home).put("a", [{ ...one, rev: "2", files: { ".codex/auth.json": b64("second") } }]);
  expect(at(".codex/auth.json")).toBe("second");
  expect(existsSync(join(home, ".npmrc"))).toBe(false);

  // Another Mindhead, with no login of its own.
  new Logins(home).put("b", []);
  expect(at(".codex/auth.json")).toBe("second");
  new Logins(home).put("a", []);
  expect(existsSync(join(home, ".codex/auth.json"))).toBe(false);
});

test("in a workspace: a sign-in by hand is told from one that was sent, and stays", () => {
  const home = temp();
  const logins = new Logins(home);
  expect(logins.own(".x/token", /mine|sent/)).toBe(false);
  mkdirSync(join(home, ".x"));
  writeFileSync(join(home, ".x/token"), "{}");
  expect(logins.own(".x/token", /mine|sent/)).toBe(false);
  writeFileSync(join(home, ".x/token"), "mine");
  expect(logins.own(".x/token", /mine|sent/)).toBe(true);
  logins.put("a", []);
  logins.clear();
  expect(readFileSync(join(home, ".x/token"), "utf8")).toBe("mine");
  logins.put("a", [{ id: "x", rev: "1", files: { ".x/token": b64("sent") } }]);
  expect(logins.own(".x/token", /mine|sent/)).toBe(false);
  logins.clear();
  expect(existsSync(join(home, ".x/token"))).toBe(false);
});

test("in a workspace: links aren't followed, settings are added to, new files are found", () => {
  const home = temp();
  const outside = join(temp(), "secret");
  writeFileSync(outside, "not yours");
  symlinkSync(outside, join(home, "link"));
  const logins = new Logins(home);
  expect(logins.look(["link", "missing"])).toEqual({});
  mkdirSync(join(home, ".gemini"));
  writeFileSync(join(home, ".gemini/settings.json"), '{"ui":{"theme":"x"},"security":{"folderTrust":{"enabled":false}}}');
  logins.put("a", [{ id: "g", rev: "1", files: {}, settings: { ".gemini/settings.json": { security: { auth: { selectedType: "oauth" } } } } }]);
  expect(JSON.parse(readFileSync(join(home, ".gemini/settings.json"), "utf8"))).toEqual({ ui: { theme: "x" }, security: { folderTrust: { enabled: false }, auth: { selectedType: "oauth" } } });

  // A file stamped exactly at the cutoff isn't new.
  const settings = join(home, ".gemini/settings.json");
  utimesSync(settings, 1, 1);
  const since = statSync(settings).mtimeMs;
  mkdirSync(join(home, ".config/gh"), { recursive: true });
  mkdirSync(join(home, ".cache"));
  for (const [path, text] of [[".config/gh/hosts.yml", "token"], [".cache/big", "x"], [".bash_history", "gh auth login"], [".empty", ""]] as const) writeFileSync(join(home, path), text);
  expect(logins.changed(since)).toEqual([{ path: ".config/gh/hosts.yml", size: 5 }]);
});

test("Claude Code says when a turn failed for want of a login, and a turn that works ends that", () => {
  const seen: boolean[] = [];
  const status = new AgentStatus((s) => seen.push(s.signedOut));
  status.launched("claude");
  status.hook("claude", { hook_event_name: "UserPromptSubmit" });
  status.hook("claude", { hook_event_name: "StopFailure", error: "overloaded" });
  expect(status.signedOut).toBe(false);
  status.hook("claude", { hook_event_name: "StopFailure", error: "authentication_failed" });
  // The screen has nothing to say about it, which doesn't mean that it's over.
  status.setShown(false);
  expect(status.signedOut).toBe(true);
  // A late end of the turn that failed is not one that works.
  status.hook("claude", { hook_event_name: "Stop", last_assistant_message: "Done" });
  expect(status.signedOut).toBe(true);
  status.hook("claude", { hook_event_name: "UserPromptSubmit" });
  status.hook("claude", { hook_event_name: "Stop", last_assistant_message: "Done" });
  expect(status.signedOut).toBe(false);
  status.setShown(true);
  expect(status.signedOut).toBe(true);
  status.launched("claude");
  expect(status.signedOut).toBe(false);
  expect(seen).toContain(true);
});

test("routing preserves personal models, settings and JSONC across puts, switches and stops", () => {
  for (const harness of ["pi", "opencode"]) {
    const home = temp();
    const part = (suffix: string) => fitted({ harness, model: "openrouter/a/m.1" + suffix }).part!;
    const file = join(home, part(":floor").file);
    mkdirSync(join(file, ".."), { recursive: true });
    const put = (suffix: string) => new Logins(home).put("a", suffix ? [{ id: "openrouter-route", rev: suffix, files: {}, parts: [part(suffix)] }] : []);
    const read = () => readFileSync(file, "utf8");
    const original = harness === "pi"
      ? '{"providers":{"openrouter":{"baseUrl":"mine","models":[ { "id":"my.model" } ]}}}'
      : '{ // keep\n "theme":"mine", "small_model": "old/model", "provider":{"openrouter":{"options":{"baseURL":"mine"},"models":{ /* my model */ "my.model":{},},}},}';
    for (const text of [original, original.replace("my.model", "a/m.1"), "{}"]) {
      writeFileSync(file, text);
      put("~via~first");
      put("~via~first");
      const data = parse(read());
      if (harness === "opencode") {
        expect(data.small_model).toBe("openrouter/a/m.1");
        expect(data.provider.openrouter.models["a/m.1"].options.provider.only).toEqual(["first"]);
      } else {
        expect(data.providers.openrouter.models.filter((m: any) => m.id === "a/m.1")).toHaveLength(1);
      }
      if (text === original) {
        expect(read()).toContain("mine");
        expect(read()).toContain("my.model");
      }
      put(":floor");
      expect(read()).not.toContain("first");
      expect(parse(read()).small_model).toBe(parse(text).small_model);
      new Logins(home).clear();
      expect(read()).toBe(text);
      put("~via~second");
      put("");
      expect(read()).toBe(text);
    }
    writeFileSync(file, '{"incomplete":');
    expect(() => put(":floor")).toThrow("Cannot parse");
    expect(read()).toBe('{"incomplete":');
  }
});
