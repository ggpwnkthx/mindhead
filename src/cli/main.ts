#!/usr/bin/env bun
/** `mindhead` on your machine. Inside a workspace the same name is a different program, see src/guest/cli.ts. */

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { DEFAULT_REPOS, GUIDE, GUIDE_HEAD, notFetched, repoName } from "../shared/default-repos.ts";
import { type AppState, type Begun, type Crew, crewOf, newest, type ProviderUsage, type SentHow, type SearchHit, type SkillInfo, STAGES_ALL, type Workspace } from "../shared/types.ts";
import { isBack, pinned } from "../shared/organizing.ts";
import { byNeed, inWords, isLimited, limitedSays, SOURCE, usageRefreshText, windowText } from "../shared/usage.ts";
import { SKIPPED } from "../shared/search.ts";
import { address, notWeb } from "../shared/ports.ts";
import type { Api, ApiMethod, ApiParams, ApiResult } from "../server/api.ts";
import type { ServerInfo } from "../server/server.ts";
import { paths } from "../core/paths.ts";
import { VERSION } from "../version.ts";
import { copyNotice, reservedSkill, missingLine, skillChanges } from "../shared/skills.ts";
import { fill, fillKeeping, forProject, knownFor, LATER } from "../shared/snippets.ts";
import { nowLines, nowOf } from "../shared/now.ts";
import { NO_PROBLEMS, problemsOf } from "../shared/problems.ts";
import { AtPrompt, type Failure, thrown } from "../shared/prompt.ts";
import { sentLine } from "../shared/sent.ts";
import { becauseOf, cameFrom } from "../shared/origin.ts";
import { wideLine } from "../shared/wide.ts";
import { indexOf, WAIT_LABEL, waitOf, whyOf } from "../shared/waiting.ts";
import { cacheText, entryOf, tokens, turnText } from "../shared/timers.ts";
import { readSkill } from "./skills.ts";
import { sshKey } from "./ssh-keys.ts";

const HELP = `mindhead ${VERSION}: coding agents in containers, here and on any machine you can SSH to

  mindhead [--tab]                          start Mindhead and open it, in a window of its own or in a tab
  mindhead serve [--port n] [--listen addr] start it without opening anything
  mindhead serve --demo [--port n]          the window with made-up agents, for looking at it; no engine, no logins
  mindhead status                           hosts, projects and workspaces
  mindhead doctor [host] [--deep]           what a host has; --deep tries it out

  mindhead host add <user@host> [--name n] [--port n] [--identity file] [--engine podman|docker]
  mindhead host set <name> [--engine podman|docker] [--name n] [--logins on|off]   off keeps logins away from it
  mindhead host login <name> [--workspaces n]   sign in to a host whose SSH asks for something
  mindhead host rm <name>

  mindhead project add <git url | folder> [--name n] [--host h] [--harness h]
  mindhead project set <name> [--setup cmd] [--test-command cmd] [--image i] [--host h] [--harness h] [--model m] [--containers on|off] [--vms off|on|kvm]
                       [--network open|public|allowlist] [--allow a,b] [--memory mb] [--cpus n]
                       [--publish ask|allow|deny] [--ports 3000,5432]   ports that open here by themselves
  mindhead project rm <name> [--agents] [--force]   --agents removes its orchestrator, agents and archived workspaces
                       first, and saves their work on this machine; --force doesn't save it

  mindhead orchestrate ["<goal>"] [--project p]   one agent that plans the work, has others do it in
                       parallel, checks and merges it; starts it, or tells the one that is there
                       [--force]            also while that waits at a prompt in its terminal, which the goal can answer
                       [--harness h] [--model m] what it runs on itself, when it is started
                       [--agents h,h] [--hosts h,h] [--at-once n]   what its agents may use; --agents claude:minimax,codex
                       has them start on MiniMax's model in Claude Code
                       [--starts n|none]    after so many starts Mindhead pauses until you let it go on; 30 unless you say otherwise
                       [--models h=m,m;h]   the only models its agents may use, per harness, like claude=opus,sonnet;codex;
                       a harness named without models may use any, and --models all takes every limit off
                       [--public-skills off|ask|allow]   skills of the public repositories picked for the project
                       [--assess-skills on|off|claude/haiku]   has a model look each of them over first: one that the
                       orchestrator picks, or else the cheapest it may use; or always the one you name
  mindhead orchestrate --pause | --resume
  mindhead orchestrate --issue 12,15 [--project p] [--force]   have it address open issues, up to 10 at once
  mindhead orchestrate --restart [--model m] [--harness h] [--project p] [--force]
                       go on with the same tasks, branch, work and count of starts. Its conversation goes on
                       in the same harness. Another harness starts with a handover. See restart below
  mindhead orchestrate --reset [--project p]   a fresh one in its place, once it isn't working on anything; its work
                       is saved, its tasks and conversation go
  mindhead tasks [--project p] [--now]      what it has planned, and where that stands; --now as below.
                       AFTER is what a task waits for, BECAUSE the earlier tasks that led to it
                       [--wide]             also where each is: its workspace's name and id, how many attempts,
                       the host, the step that one which is starting is at, and why it came from others
  mindhead tasks --problems [--project p]   instead, what doesn't add up between its tasks and workspaces

  mindhead new "<task>" [--project p] [--host h] [--harness h] [--model m] [--name n] [--base branch]
                       [--containers] [--vms off|on|kvm] [--network open|public|allowlist] [--allow a,b] [--issue n]
                       --vms on emulates, kvm allows hardware acceleration with emulation as fallback
                       [--skill <name | owner/repo/name>]   give this agent a skill; repeat for more
                       [--template name] [--set what=text]   start from a template; its blanks are asked for
  mindhead model [workspace] [<model>]      which there are, or have an agent go on with another one: opus,
                       minimax/MiniMax-M4, or just minimax. "default" leaves it to the harness again
  mindhead ls [--now]                       --now: also what each running one is doing: its status line, its
                       command, its last output and what it changed; no model is asked
  mindhead ls --archived                    the ones that are put away
  mindhead attach <workspace> [--shell]     its terminal, right here; Ctrl-\\ leaves it
  mindhead send <workspace> "<text>" [--template name] [--set what=text]   types it now, whatever the agent is doing
                       [--force]            also while it waits at a prompt in its terminal, which your text can answer
  mindhead say <workspace> "<text>"         the same; --queue "<text>" lines it up instead: it goes in when the
                       agent has finished the turn it is in, one message per turn
  mindhead queue [<workspace>]              what is lined up, and why it waits
  mindhead queue add <workspace> "<text>" | edit <workspace> <n> "<text>" | move <workspace> <n> <to>
                       | now <workspace> <n> [--force] (at once) | rm <workspace> <n> | clear <workspace> | pause | resume
  mindhead template                         prompt templates you keep, and which projects they are for
  mindhead run <workspace> [<name>]         run a saved command there in a shell of its own: attaches in a terminal,
                       prints what it said otherwise
  mindhead read <workspace> [--lines n]
  mindhead search <words> [--project p] [--workspace w]   find words in what was said: tasks, messages, questions, answers,
                       reports and what the agents wrote; "two words" in quotes are found together
  mindhead diff <workspace>
  mindhead checkpoints <workspace>           the moments its code can go back to: before and after each turn, and by hand
  mindhead checkpoint <workspace> [label]    take one now
  mindhead restore <workspace> <n>           put the files and what git has staged back to checkpoint n; a checkpoint of
                       [--move-branch] [--quiet] [--force]   now is taken first. The branch keeps its commits since
                       then, which show as changes; --move-branch moves it back too. --quiet doesn't tell the
                       agent, --force restores while the agent is in the middle of a turn
  mindhead audit <workspace>                how it is isolated, checked on the running containers
  mindhead pull <workspace> [--into folder] [--all]   its branch, in a repository of yours
  mindhead publish <workspace> [--title t] [--body b] [--branch b] [--force] [--no-pr]
  mindhead ports [workspace]                what listens in there, and where that is on this machine
  mindhead forward <workspace> [<port>[:<local port>] ...] [--off]   on this machine's localhost; all of them
                       when no port is named, and still there after a restart
  mindhead devices                          boards and other serial devices on this machine, and who has them
  mindhead device share <device> <workspace> | --project p   lets an agent, or all of a project, use one, on
                       whatever host it is: flash, reset, monitor. <device> can also be a path. --off ends it
  mindhead start|stop <workspace>
  mindhead pin|unpin <workspace>            keep one at hand in the window and first in "mindhead ls"
  mindhead archive <workspace>              stop it and put it out of the way; its files and branch stay
  mindhead unarchive <workspace>            bring it back as it was: if it ran, it is started again
  mindhead rm <workspace> [--force]

  mindhead usage [--now]                   how much of each plan or key is used up, and whether a service
                       is turning requests away; --now asks every service that can tell
  mindhead usage bias <provider> less|more|none   tell orchestrators which services to spare or prefer
  mindhead usage bias --reset               clear preferences for all services
  mindhead login                            who is signed in, and what that is for
  mindhead login anthropic|openai|google    sign in once, for every agent that can use it, on every host
                       [--device]           with a code to enter in any browser, where there is that
                       [--key]              store an API key instead; more providers have only that
  mindhead login add <name> --url u --models a,b [--speaks chat|responses|anthropic]   a provider that isn't in the list,
                       or a server of your own; the key can be piped in. mindhead login remove <name>
  mindhead login github                     for clones, pushes and pull requests, and for Copilot's models
  mindhead login <address>                  the same on a GitLab, Gitea, Forgejo, Bitbucket or any other git host
                       [--token] [--user u] with a token, which can be piped in
  mindhead login <name> --files a,b [--project p]   files from your home folder that sign in to something else,
                       like .npmrc, for every agent or for a project's
  mindhead login share <name> [--project p | --off]   let agents use a git login themselves
  mindhead login share <name> --for all|none|codex,pi   which harnesses get an account
  mindhead login share <name> --models on|off   whether any harness gets it for models; off leaves it for git only
  mindhead logout <name>                    everywhere at once
  mindhead secret set <NAME> [--project p]  reads the value from the terminal or from stdin
  mindhead secret rm <NAME> [--project p]
  mindhead ssh-key                          SSH keys that Mindhead made for agents: what for, which hosts, which projects
  mindhead ssh-key new <name> [--note "..."]   make one and print its public half. The private half stays on this machine:
                       agents can use the key, but not read it
  mindhead ssh-key show <name>              its public half again
  mindhead ssh-key host <key> <host> [--port n] [--user u]   a host it is for: agents know its host keys then, and can
                       reach it with an allowlist. Asks the host for its keys and you whether they are right
                       [--host-key "<line>"] [--yes]   takes them from here, or piped in; --yes doesn't ask
  mindhead ssh-key host rm <key> <host> [--port n]
  mindhead ssh-key share <key> --project p [--off]   for every agent of a project, at once; --off takes it back
  mindhead ssh-key rm <name>                delete it, for everybody
  mindhead ssh-key log [name]               who used it, and when
  mindhead skill                            skills: folders with a SKILL.md that tell agents how to do something,
                       for every project or for some; they are kept here and given to every harness
  mindhead skill add <folder | SKILL.md> [--name n] [--project p]   keep one, read from this machine
  mindhead skill repo add <owner/repo> [--project p]   pin a public repository
  mindhead skill repo ls                    three come with Mindhead, shared with no project until you say so
  mindhead skill repo guide                 which of those three to choose
  mindhead skill repo share <owner/repo> --project p [--off]
  mindhead skill repo update <owner/repo>
  mindhead skill repo rm <owner/repo>
  mindhead skill add <owner/repo/name> [--name n] [--project p]   copy into your library
  mindhead skill show <name | owner/repo/name>                its SKILL.md, and what else is in it
  mindhead skill give <name | owner/repo/name> <workspace>    give one independent agent a skill
  mindhead skill take <name | owner/repo/name> <workspace>    take back a skill given to one agent
  mindhead skill share <name> [--project p | --off]   who gets it by itself; --off for nobody, --project p --off for one less
  mindhead skill rm <name>
  mindhead harness                          what there is, in which version, and what each is good for
  mindhead harness update [id]              look for newer versions now, and not only at the next start
  mindhead restart <workspace> [--model m] [--harness h] [--skill a,b | --no-skills] [--force]
                       go on in the same workspace, with its branch and work. With no settings, use the newest
                       version of its harness. The conversation goes on in the same harness. Another harness
                       starts a new conversation with a handover
                       --skill takes library names or owner/repo/name. --no-skills clears the skills picked for it
                       waits for the current turn to finish. --force cuts it short and allows other processes
                       in the container to end if the container needs to be rebuilt
  mindhead restart <workspace> --cancel    take back a restart that's waiting for its turn to finish
                       retry starts a task's work over. orchestrate --reset starts a fresh orchestrator
  mindhead prune [host]                     remove outdated images, and what older versions left
`;

const { values: flags, positionals } = (() => {
  try {
    return parseArgs({
      // `--containers` alone means on, but the parser wants a value for it. So does `--agents`, which is a list everywhere else.
      args: process.argv.slice(2).map((arg, i, all) => (arg === "--agents" && all[0] === "project" && all[1] === "rm" ? "--agents=on" : arg === "--containers" && !/^(on|off|yes|no)$/.test(all[i + 1] ?? "") ? "--containers=on" : arg)),
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" }, dev: { type: "boolean" }, demo: { type: "boolean" }, deep: { type: "boolean" }, archived: { type: "boolean" }, now: { type: "boolean" }, wide: { type: "boolean" }, problems: { type: "boolean" },
        port: { type: "string" }, listen: { type: "string" }, name: { type: "string" }, identity: { type: "string" }, engine: { type: "string" },
        host: { type: "string" }, harness: { type: "string" }, project: { type: "string" }, model: { type: "string" }, base: { type: "string" },
        skill: { type: "string", multiple: true },
        "no-skills": { type: "boolean" }, cancel: { type: "boolean" }, restart: { type: "boolean" },
        containers: { type: "string" }, vms: { type: "string" }, network: { type: "string" }, allow: { type: "string" }, issue: { type: "string" }, setup: { type: "string" }, "test-command": { type: "string" },
        image: { type: "string" }, memory: { type: "string" }, cpus: { type: "string" }, publish: { type: "string" }, shell: { type: "boolean" },
        lines: { type: "string" }, into: { type: "string" }, all: { type: "boolean" }, title: { type: "string" }, body: { type: "string" },
        branch: { type: "string" }, force: { type: "boolean" }, quiet: { type: "boolean" }, "move-branch": { type: "boolean" }, queue: { type: "string" }, "no-pr": { type: "boolean" }, tab: { type: "boolean" }, agents: { type: "string" }, hosts: { type: "string" }, "at-once": { type: "string" }, starts: { type: "string" }, "public-skills": { type: "string" }, "assess-skills": { type: "string" }, pause: { type: "boolean" }, reset: { type: "boolean" }, resume: { type: "boolean" }, workspaces: { type: "string" }, workspace: { type: "string" }, device: { type: "boolean" }, files: { type: "string" }, logins: { type: "string" }, key: { type: "boolean" }, token: { type: "boolean" }, user: { type: "string" }, note: { type: "string" }, "host-key": { type: "string", multiple: true }, yes: { type: "boolean" }, off: { type: "boolean" }, for: { type: "string" }, ports: { type: "string" }, url: { type: "string" }, models: { type: "string" }, speaks: { type: "string" }, template: { type: "string" }, set: { type: "string", multiple: true },
      },
    });
  } catch (err) {
    fail(err);
  }
})();

function fail(err: unknown): never {
  console.error(`mindhead: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}

// ── Talking to the server ────────────────────────────────────────────────

async function running(): Promise<ServerInfo | undefined> {
  if (!existsSync(paths.serverFile())) return undefined;
  try {
    const info = JSON.parse(readFileSync(paths.serverFile(), "utf8")) as ServerInfo;
    const res = await fetch(`${info.url}/health`, { signal: AbortSignal.timeout(3000) });
    return (await res.text()) === "mindhead" ? info : undefined;
  } catch {
    return undefined;
  }
}

let server: ServerInfo | undefined;

/** The commands need the server; one that isn't running is started and stays. */
async function ensureServer(): Promise<ServerInfo> {
  if (server) return server;
  server = await running();
  if (server) return server;
  const self = process.argv[1]?.endsWith(".ts") && existsSync(process.argv[1]) ? [process.execPath, process.argv[1]] : [process.execPath];
  const log = `${paths.state()}/server.log`;
  Bun.spawn(["sh", "-c", 'exec "$@" >>"$0" 2>&1', log, ...self, "serve"], { stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true }).unref();
  for (let i = 0; i < 100; i++) {
    await Bun.sleep(100);
    if ((server = await running())) return server;
  }
  throw new Error(`the server didn't start; see ${log}`);
}

async function call<M extends ApiMethod>(method: M, params?: ApiParams<M>): Promise<ApiResult<M>> {
  const { url, token } = await ensureServer();
  const res = await fetch(`${url}/api/${method}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(params ?? {}), ...({ timeout: false } as object) });
  const answer = (await res.json()) as { result: ApiResult<M> } & Partial<Failure>;
  if (answer.error) throw thrown({ ...answer, error: answer.error });
  return answer.result;
}

/** For the commands that type something at once. */
const orForce = <T>(sending: Promise<T>): Promise<T> => sending.catch((err) => { throw err instanceof AtPrompt ? new Error(`${err.message}, or add --force to type this there all the same`) : err; });

/** --force is for the agent's terminal as this command saw it. One that is started later isn't typed into with it. */
const forceIn = (force: boolean | undefined, w: Pick<Workspace, "terminals"> | undefined): string | undefined => (force ? w?.terminals.find((t) => t.kind === "agent" && t.running)?.id ?? "" : undefined);

const deliveryLine = (how: SentHow): string => how === "later" && flags.force ? "It waits in the queue without force." : sentLine(how);

const state = () => call("state") as Promise<AppState>;

function findWorkspace(workspaces: Workspace[], key: string): Workspace | undefined {
  return workspaces.find((w) => w.name === key || w.id === key) ?? only(workspaces.filter((w) => w.name.startsWith(key)));
}

async function workspace(key: string | undefined): Promise<Workspace> {
  if (!key) throw new Error("which workspace?");
  const found = findWorkspace((await state()).workspaces, key);
  if (!found) throw new Error(`there is no workspace "${key}"; see mindhead ls`);
  return found;
}

function only<T>(list: T[]): T | undefined {
  return list.length === 1 ? list[0] : undefined;
}

async function byName<T extends { id: string; name: string }>(list: T[], key: string, what: string): Promise<T> {
  const found = list.find((x) => x.name === key || x.id === key) ?? list.find((x) => x.name.toLowerCase() === key.toLowerCase());
  if (!found) throw new Error(`there is no ${what} "${key}"; there is: ${list.map((x) => x.name).join(", ") || "none"}`);
  return found;
}

/** The project that was named, or the one this folder belongs to, or the only one. */
async function project(s: AppState) {
  if (flags.project) return byName(s.projects, flags.project, "project");
  const git = async (...args: string[]) => (await Bun.$`git ${args}`.nothrow().quiet().text()).trim();
  const top = await git("rev-parse", "--show-toplevel");
  const origin = await git("config", "--get", "remote.origin.url");
  const here = s.projects.find((p) => (top && p.source === top) || (origin && p.source === origin));
  if (here) return here;
  const single = only(s.projects);
  if (single) return single;
  throw new Error(s.projects.length ? "which project? Say --project <name>" : "add a project first: mindhead project add <git url or folder>");
}

function egress() {
  if (!flags.network) return undefined;
  if (!["open", "public", "allowlist"].includes(flags.network)) throw new Error("--network is open, public or allowlist");
  return { mode: flags.network as "open" | "public" | "allowlist", allow: (flags.allow ?? "").split(",").map((s) => s.trim()).filter(Boolean) };
}

function vms(): Workspace["vms"] {
  const value = flags.vms;
  if (value === "on") return "emulated";
  if (value === undefined || value === "off" || value === "kvm") return value;
  throw new Error("--vms takes off, on (emulated) or kvm");
}

const on = (value: string | undefined) => (value === undefined ? undefined : !["off", "no", "false", "0"].includes(value));

/** Who has something, in words: every project, the projects' names, or nobody. */
const whose = (s: AppState, projects: "all" | string[]) => (projects === "all" ? "every project" : projects.map((id) => s.projects.find((p) => p.id === id)?.name ?? id).join(", ") || "nobody");

/** A template's text with its blanks filled: what Mindhead knows, then --set, then what is asked for. Those in `later` stay, and `at` says where they are: the same braces in what somebody wrote aren't blanks. */
async function fromTemplate(s: AppState, key: string, known: Record<string, string | undefined>, later: readonly string[] = []): Promise<{ text: string; at: number[] }> {
  const t = await byName(s.templates, key, "template");
  const given: Record<string, string> = {};
  for (const x of flags.set ?? []) {
    const at = x.indexOf("=");
    if (at < 1) throw new Error(`--set is what=text, not "${x}"`);
    given[x.slice(0, at).trim()] = x.slice(at + 1);
  }
  const left = fill(t.body, { ...known, ...given }).left.filter((name) => !later.includes(name));
  if (left.length && !process.stdin.isTTY) throw new Error(`${t.name} has ${left.map((n) => `{{${n}}}`).join(", ")} left; fill each with --set ${left[0]}=...`);
  for (const name of left) {
    const answer = prompt(`${name}: `)?.trim();
    if (!answer) throw new Error(`${t.name} has {{${name}}} left; fill it with --set ${name}=...`);
    given[name] = answer;
  }
  return fillKeeping(t.body, { ...known, ...given });
}

/** `under`: lines that belong to a row, by its place. */
function table(rows: string[][], under: Record<number, string[]> = {}): void {
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => (r[i] ?? "").length)));
  for (const [n, row] of rows.entries()) {
    console.log(row.map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd(widths[i]!))).join("  ").trimEnd());
    for (const line of under[n] ?? []) console.log(`    ${line}`);
  }
}

// ── Commands ─────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const [command, ...args] = positionals;
  if (flags.version) return console.log(VERSION);
  if (flags.help || command === "help") return console.log(HELP);
  if (flags.restart && command !== "orchestrate") throw new Error("--restart goes with mindhead orchestrate");
  if (flags.restart && (flags.skill || flags["no-skills"])) throw new Error("an orchestrator has no skills of its own to pick");
  if ((flags.cancel || flags["no-skills"]) && command !== "restart") throw new Error(`${flags.cancel ? "--cancel" : "--no-skills"} goes with mindhead restart`);

  switch (command) {
    case undefined: {
      const { url, token } = await ensureServer();
      const link = async () => {
        const res = await fetch(`${url}/api/login.code`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
        return `${url}/#code=${((await res.json()) as { result: { code: string } }).result.code}`;
      };
      if (openWindow(await link(), flags.tab ?? false)) console.log("Opened Mindhead. For another browser, this link works once, within ten minutes:");
      else console.log("Open this link. It works once, within ten minutes:");
      return console.log(`  ${await link()}`);
    }
    case "serve": {
      if (flags.demo) {
        if (flags.listen) throw new Error("the demo only listens on this machine");
        const [{ serve }, { createDemo, DEMO_PORT }] = await Promise.all([import("../server/server.ts"), import("../demo/index.ts")]);
        const s = await serve({ port: flags.port ? Number(flags.port) : DEMO_PORT, dev: flags.dev, demo: createDemo() });
        console.log(`Mindhead ${VERSION}, demo. Open ${s.link()} (everything in it is made up)`);
        const stop = () => { s.stop(); process.exit(0); };
        process.on("SIGINT", stop);
        process.on("SIGTERM", stop);
        return new Promise(() => {});
      }
      if (await running()) throw new Error("Mindhead is running already");
      const { serve, DEFAULT_PORT } = await import("../server/server.ts");
      const s = await serve({ port: flags.port ? Number(flags.port) : DEFAULT_PORT, hostname: flags.listen, dev: flags.dev });
      console.log(`Mindhead ${VERSION}. Open ${s.link()} (it works once, within ten minutes; "mindhead" makes another)`);
      if (flags.listen && !["127.0.0.1", "localhost"].includes(flags.listen)) console.log("It listens beyond this machine, without encryption. Put it behind a VPN or a TLS proxy.");
      const stop = () => { s.stop(); process.exit(0); };
      process.on("SIGINT", stop);
      process.on("SIGTERM", stop);
      return new Promise(() => {});
    }
    case "status": {
      const s = await state();
      table([["HOST", "STATE", "ENGINE"], ...s.hosts.map((h) => [h.name, h.state, h.facts ? `${h.facts.engine} ${h.facts.engineVersion}${h.facts.rootless ? ", rootless" : ""}` : (h.error ?? "").split("\n")[0]!])]);
      console.log();
      if (s.projects.length) table([["PROJECT", "SOURCE"], ...s.projects.map((p) => [p.name, p.source])]);
      if (s.workspaces.length) console.log();
      return list(s);
    }
    case "ls": return list(await state(), flags.archived ?? false);
    case "doctor": return (await import("./doctor.ts")).doctor(args[0], flags.deep ?? false);
    case "host": return host(args);
    case "project": return projects(args);
    case "new": return create(args.join(" "));
    case "orchestrate": return orchestrate(args.join(" "));
    case "tasks": {
      const s = await state();
      const p = await project(s);
      const tasks = s.tasks.filter((t) => t.projectId === p.id);
      if (flags.problems) {
        const lead = s.workspaces.find((w) => w.projectId === p.id && w.role === "orchestrator");
        return console.log(problemsOf(tasks, s.workspaces, lead?.id, Date.now()).map((x) => x.text).join("\n") || NO_PROBLEMS);
      }
      if (!tasks.length) return console.log("No tasks.");
      const { paused, startLimit } = crewOf(p);
      if (paused) console.log(paused === "limit" ? `Paused after ${startLimit || "many"} new agents in a row. Let it go on with: mindhead orchestrate --resume\n` : "Paused. Let it go on with: mindhead orchestrate --resume\n");
      const now = rightNow(tasks.map((t) => (t.state === "running" ? s.workspaces.find((x) => x.id === t.workspaceId) : undefined)));
      const under = tasks.map((t, i) => [...(flags.wide ? [wideLine(t, s.workspaces.find((x) => x.id === t.workspaceId), (id) => s.hosts.find((h) => h.id === id)?.name), cameFrom(t)].filter(Boolean) : []), ...(now[i + 1] ?? [])]);
      const byName = indexOf(tasks, p.id);
      // Only once a task came from another, like PINNED in ls.
      const led = tasks.some((t) => becauseOf(t).length);
      return table([["TASK", "STATE", "AGENT", "HOST", "AFTER", ...(led ? ["BECAUSE"] : []), ""], ...tasks.map((t) => {
        const wait = t.state === "waiting" ? waitOf(t, s, byName) : undefined;
        const w = s.workspaces.find((x) => x.id === t.workspaceId);
        return [t.name, wait ? WAIT_LABEL[wait.on].toLowerCase() : t.state, `${t.harness}${w && w.state === "running" ? `: ${w.agent.state}` : ""}`, s.hosts.find((h) => h.id === w?.hostId)?.name ?? "", t.after.join(","), ...(led ? [becauseOf(t).join(",")] : []), wait ? whyOf(wait) : (t.note ?? t.report ?? t.brief).split("\n")[0]!.slice(0, 80)];
      })], Object.fromEntries(under.map((lines, i) => [i + 1, lines])));
    }
    case "attach": {
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("attach needs a terminal; mindhead read and mindhead send work without one");
      const w = await workspace(args[0]);
      let terminal = w.terminals.findLast((t) => (flags.shell ? t.kind === "shell" : t.kind === "agent") && t.running)?.id;
      if (!terminal) terminal = flags.shell ? (await call("terminal.shell", { id: w.id })).id : (await call("agent.launch", { id: w.id, resume: true })).id;
      const { attach } = await import("./attach.ts");
      return attach(await ensureServer(), w.id, terminal);
    }
    case "model": return model(args);
    case "send": {
      const s = await state();
      const w = await workspace(args[0]);
      const typed = args.slice(1).join(" ");
      const text = flags.template ? [(await fromTemplate(s, flags.template, knownFor(w, s.projects.find((p) => p.id === w.projectId)?.name ?? ""))).text, typed].filter((x) => x.trim()).join("\n\n") : typed;
      if (!text.trim()) throw new Error("what should be sent?");
      return console.log(deliveryLine(await orForce(call("agent.say", { id: w.id, text, force: forceIn(flags.force, w) }))));
    }
    case "template": {
      const s = await state();
      if (!s.templates.length) return console.log("No templates yet. Add one under Templates in the window.");
      return table([["TEMPLATE", "FOR", "TEXT"], ...s.templates.map((t) => [t.name, whose(s, t.projects), t.body.split("\n")[0]!.slice(0, 80)])]);
    }
    case "run": {
      const s = await state();
      const w = await workspace(args[0]);
      const list = forProject(s.commands, w.projectId);
      if (!args[1]) {
        if (!list.length) return console.log("No saved commands for this workspace. Add one under Templates in the window.");
        return table([["COMMAND", "RUNS"], ...list.map((c) => [c.name, c.command])]);
      }
      const c = await byName(list, args[1], "command");
      // Without a terminal to sit at, the command runs to its end and what it said is printed.
      if (!process.stdin.isTTY || !process.stdout.isTTY) {
        const { output, exitCode } = await call("command.run", { id: c.id, workspaceId: w.id, wait: true });
        console.log(output);
        if (exitCode) process.exitCode = exitCode;
        return;
      }
      const { terminal } = await call("command.run", { id: c.id, workspaceId: w.id });
      const { attach } = await import("./attach.ts");
      return attach(await ensureServer(), w.id, terminal!.id);
    }
    case "say": {
      const w = await workspace(args[0]);
      const text = flags.queue || args.slice(1).join(" ");
      if (!text) throw new Error('what should be said? mindhead say <workspace> "<text>", or --queue "<text>" to line it up');
      if (!flags.queue) return console.log(deliveryLine(await orForce(call("agent.say", { id: w.id, text, force: forceIn(flags.force, w) }))));
      await call("queue.add", { workspaceId: w.id, text });
      return console.log(`Lined up for ${w.name}. See: mindhead queue ${w.name}`);
    }
    case "queue": return queue(args);
    case "read": return console.log(await call("agent.read", { id: (await workspace(args[0])).id, lines: Number(flags.lines ?? 80) }));
    case "search": return search(args);
    case "diff": return void process.stdout.write((await call("repo.diff", { id: (await workspace(args[0])).id })).text);
    case "checkpoints": {
      const list = await call("checkpoint.list", { id: (await workspace(args[0])).id });
      if (!list.length) return console.log("None yet. One is taken before and after each turn, when something has changed.");
      const today = (at: number) => new Date(at).toDateString() === new Date().toDateString();
      return table([["N", "WHEN", "WHY", "PROMPT"], ...list.map((c) => [String(c.n), today(c.at) ? new Date(c.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : new Date(c.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }), c.why === "hand" ? `by hand${c.label ? `: ${c.label}` : ""}` : c.why === "before" ? "before turn" : "after turn", c.prompt ?? ""])]);
    }
    case "checkpoint": {
      const c = await call("checkpoint.take", { id: (await workspace(args[0])).id, label: args.slice(1).join(" ") || undefined });
      return console.log(`Checkpoint ${c.n} taken. Put the files back to it with: mindhead restore ${args[0]} ${c.n}`);
    }
    case "restore": {
      if (!/^\d+$/.test(args[1] ?? "")) throw new Error("mindhead restore <workspace> <n> [--move-branch] [--quiet] [--force]");
      const w = await workspace(args[0]);
      const n = Number(args[1]);
      const plan = await call("checkpoint.plan", { id: w.id, n });
      if (plan.checkpoint.stagesAll) console.log(STAGES_ALL);
      const { undo, moved, told } = await call("checkpoint.restore", { id: w.id, n, branch: flags["move-branch"] === true, tell: !flags.quiet, anyway: flags.force });
      const since = plan.commits.length;
      const lines = [`Restored ${w.name} to checkpoint ${n}.`];
      if (moved) lines.push(since ? `The branch went back to where it was then, and ${since === 1 ? "its commit" : `its ${since} commits`} since then ${since === 1 ? "is" : "are"} kept in checkpoint ${undo}.` : "The branch went back to where it was then.");
      else if (since) lines.push(`The branch stays where it is: ${since === 1 ? "its commit" : `its ${since} commits`} since then ${since === 1 ? "is" : "are"} kept, and what ${since === 1 ? "it" : "they"} changed shows as changes to commit.`);
      if (undo) lines.push(`Checkpoint ${undo} holds how it was just before: mindhead restore ${args[0]} ${undo} undoes this.`);
      if (told) lines.push("The agent is told, when it is between turns.");
      return console.log(lines.join(" "));
    }
    case "audit": {
      const report = await call("workspace.audit", { id: (await workspace(args[0])).id });
      for (const c of report.containers) {
        console.log(`\n${c.role}  ${c.name}`);
        for (const check of c.checks) console.log(`  ${check.ok ? "ok  " : "FAIL"}  ${check.label}  (${check.found})`);
      }
      if (!report.ok) process.exitCode = 1;
      return;
    }
    case "pull": return console.log(await call("workspace.pull", { id: (await workspace(args[0])).id, folder: resolve(flags.into ?? "."), everything: flags.all }));
    case "publish": return console.log((await call("workspace.publish", { id: (await workspace(args[0])).id, title: flags.title, body: flags.body, branch: flags.branch, force: flags.force, pr: !flags["no-pr"] })).message);
    case "ports": {
      const s = await state();
      const some = args[0] ? [await workspace(args[0])] : s.workspaces;
      const rows = some.flatMap((w) => {
        const open = s.forwards.filter((f) => f.workspaceId === w.id);
        const ports = [...w.ports, ...open.filter((f) => !w.ports.some((p) => p.port === f.port)).map((f) => ({ port: f.port, by: "nothing listens now" }))].sort((a, b) => a.port - b.port);
        return ports.map((p) => { const f = open.find((x) => x.port === p.port); return [w.name, String(p.port), p.by ?? notWeb(p.port) ?? (w.nested ? "in a container" : ""), f ? address(p.port, f.localPort) : "-"]; });
      });
      if (!rows.length) return console.log("Nothing listens.");
      return table([["WORKSPACE", "PORT", "PROGRAM", "HERE"], ...rows]);
    }
    case "devices": {
      const s = await state();
      if (!s.devices.length) return console.log("No serial devices are plugged in.");
      const who = (d: AppState["devices"][number]) => [...d.workspaces.map((id) => s.workspaces.find((w) => w.id === id)?.name), ...d.projects.map((id) => `all of ${s.projects.find((p) => p.id === id)?.name}`)].join(", ");
      return table([["DEVICE", "PATH", "FOR", ""], ...s.devices.map((d) => [d.name, d.path ?? "", who(d) || "-", d.problem ?? (!d.present ? "not plugged in" : d.user ? `in use by ${s.workspaces.find((w) => w.id === d.user!.workspaceId)?.name}` : "")])]);
    }
    case "device": {
      if (args[0] !== "share" || !args[1] || (!args[2] && !flags.project)) throw new Error("mindhead device share <device> <workspace> | --project p [--off]");
      const s = await state();
      const path = args[1].startsWith("/") ? s.devices.find((d) => d.path === args[1])?.id ?? args[1] : undefined;
      const id = path ?? (await byName(s.devices, args[1], "device")).id;
      const w = args[2] ? await workspace(args[2]) : undefined;
      const p = w ? undefined : await project(s);
      const d = await call("device.share", { id, workspaceId: w?.id, projectId: p?.id, on: !flags.off });
      const whose = w ? w.name : `Every agent of ${p!.name}`;
      if (flags.off) return console.log(`${w ? w.name : `Agents of ${p!.name}`} can't use ${d.name} any more.`);
      return console.log(`${whose} has it at rfc2217://localhost:${d.port}, and finds it with "mindhead devices".${d.shifty ? "\nIt has USB of its own. On many such boards, a program can act as a keyboard for this machine. If the board has a second port marked UART or COM, rather use that." : ""}`);
    }
    case "forward": {
      const w = await workspace(args[0]);
      const open = (await state()).forwards.filter((f) => f.workspaceId === w.id);
      const wanted = args.slice(1).flatMap((x) => x.split(",")).map((x) => {
        if (!/^\d+(:\d+)?$/.test(x)) throw new Error(`"${x}" isn't a port; it's 3000, or 3000:8080 for another one here`);
        const [port, localPort] = x.split(":").map(Number);
        return { port: port!, localPort };
      });
      if (flags.off) {
        for (const { port } of wanted.length ? wanted : open) await call("port.close", { id: w.id, port });
        return console.log("Closed.");
      }
      if (!wanted.length && !w.ports.length) throw new Error(`nothing listens in ${w.name} right now; name a port to open it already`);
      for (const { port, localPort } of wanted.length ? wanted : w.ports.map((p) => ({ port: p.port, localPort: undefined }))) {
        const at = await call("port.open", { id: w.id, port, localPort });
        console.log(wanted.length === 1 ? address(port, at.localPort) : `${port}\t${address(port, at.localPort)}`);
        if (!w.ports.some((p) => p.port === port)) console.error(`Nothing listens on ${port} in ${w.name} yet. It works as soon as something does.`);
      }
      return;
    }
    case "start": return void (await call("workspace.start", { id: (await workspace(args[0])).id }));
    case "restart": return restart(args);
    case "stop": return void (await call("workspace.stop", { id: (await workspace(args[0])).id }));
    case "pin":
    case "unpin": {
      const now = await call("workspace.pin", { id: (await workspace(args[0])).id, pinned: command === "pin" });
      return console.log(now.pinnedAt ? `Pinned ${now.name}.` : `Unpinned ${now.name}.`);
    }
    case "archive": {
      const w = await workspace(args[0]);
      const { saved } = await call("workspace.archive", { id: w.id });
      return console.log(saved ? `Archived ${w.name}. Its work, uncommitted files included, is kept as ${saved} in the project's mirror.` : `Archived ${w.name}.`);
    }
    case "unarchive": {
      const w = await workspace(args[0]);
      if (!w.archivedAt) return console.log(`${w.name} isn't archived.`);
      const back = await call("workspace.archive", { id: w.id, archived: false });
      console.log(isBack(w.name, back));
      if (!back.started && w.state === "stopped") console.log(`It is stopped. Start it with: mindhead start ${w.name}`);
      return;
    }
    case "rm": {
      const { saved } = await call("workspace.remove", { id: (await workspace(args[0])).id, force: flags.force });
      return console.log(saved ? `Removed. Its work, uncommitted files included, is kept as ${saved} in the project's mirror.` : "Removed.");
    }
    case "usage": return usage(args);
    case "login": {
      if (args[0] === "add") {
        const name = args.slice(1).join(" ");
        if (!name || !flags.url || !flags.models) throw new Error("mindhead login add <name> --url https://api.example.com/v1 --models big,small [--speaks chat|responses|anthropic]");
        const key = await secretFrom("API key", process.stdin.isTTY ? "" : (await Bun.stdin.text()).trim());
        const made = await call("service.put", { name, url: flags.url, models: flags.models.split(","), speaks: (flags.speaks ?? "chat") as "chat", key });
        return console.log(described((await state()).logins.find((l) => l.id === made.id)!));
      }
      if (args[0] === "remove" && args[1]) {
        const l = await byName((await state()).logins.filter((l) => l.mine), args.slice(1).join(" "), "provider of your own");
        await call("service.delete", { id: l.id });
        return console.log(`${l.name} is gone, and its key.`);
      }
      if (args[0] !== "share" || !args[1]) return login(args.join(" "));
      const s = await state();
      if (flags.models !== undefined) {
        if (flags.models !== "on" && flags.models !== "off") throw new Error("mindhead login share <name> --models on|off");
        const l = await byName(s.logins.filter((l) => l.signedIn && l.git && l.harnesses.some((h) => h.account)), args.slice(1).join(" "), "login");
        const off = flags.models === "off";
        await call("login.update", { id: l.id, gitOnly: off });
        const after = await state();
        if (!!after.logins.find((x) => x.id === l.id)?.gitOnly !== off) throw new Error(`${l.name}'s login is for git already: it has no models to switch on or off`);
        return listLogins(after);
      }
      if (flags.for !== undefined) {
        const l = await byName(s.logins.filter((l) => l.signedIn && l.harnesses.some((h) => h.account)), args.slice(1).join(" "), "login");
        if (l.gitOnly) throw new Error(`${l.name} is for git only, so no harness gets it for models. Turn that on with: mindhead login share ${l.name} --models on`);
        const can = l.harnesses.filter((h) => h.account);
        const some = await Promise.all(flags.for.split(",").filter((x) => !["", "all", "none"].includes(x.trim())).map((x) => byName(can, x.trim(), `harness that can use ${l.name}`)));
        await call("login.update", { id: l.id, without: flags.for === "all" ? [] : can.filter((h) => !some.includes(h)).map((h) => h.id) });
        return listLogins(await state());
      }
      const l = await byName(s.logins.filter((l) => l.signedIn && l.projects), args.slice(1).join(" "), "login");
      await call("login.update", { id: l.id, projects: flags.off ? [] : flags.project ? [...new Set([...(l.projects === "all" ? [] : l.projects ?? []), (await project(s)).id])] : "all" });
      const models = names(l, "login");
      return console.log(flags.off ? `Agents don't have ${l.name}'s login for git any more.${models ? ` ${models} still have it for models; --for none ends that.` : ""}` : `Agents in ${flags.project ?? "every project"} have it now. They can do with it whatever it allows.`);
    }
    case "logout": {
      const { logins } = await state();
      const l = await byName(logins.filter((l) => l.signedIn), args.join(" "), "login");
      await call("login.out", { id: l.id });
      return console.log(`Signed out of ${l.name} on every host.${l.group === "other" ? "" : " The service itself may still list it; you can end it there."}`);
    }
    case "secret": return secret(args);
    case "ssh-key": return sshKey(args, flags, { call, state, project, table });
    case "skill": return skill(args);
    case "harness":
      if (args[0] && args[0] !== "update") throw new Error("mindhead harness, or mindhead harness update [id]");
      if (args[0]) await call("harness.update", { id: args[1] });
      return listHarnesses(await state(), args[1]);
    case "prune": {
      const s = await state();
      const h = args[0] ? await byName(s.hosts, args[0], "host") : s.hosts[0]!;
      const gone = await call("host.prune", { id: h.id });
      return console.log(gone.length ? gone.join("\n") : "Nothing to remove.");
    }
  }
  throw new Error(`there is no command "${command}"; see mindhead --help`);
}

/** In a window of its own where there's a browser that can do that, or in a tab. */
function openWindow(link: string, tab: boolean): boolean {
  const start = (argv: string[]) => {
    Bun.spawn(argv, { stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true }).unref();
    return true;
  };
  if (process.platform === "darwin") {
    const app = !tab && ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"].find((name) => existsSync(`/Applications/${name}.app`));
    return start(app ? ["open", "-na", app, "--args", `--app=${link}`] : ["open", link]);
  }
  if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  const browser = !tab && ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"].find((name) => Bun.which(name));
  if (browser) return start([browser, `--app=${link}`]);
  return Bun.which("xdg-open") ? start(["xdg-open", link]) : false;
}

function list(s: AppState, archived = false): void {
  const all = s.workspaces.filter((w) => !!w.archivedAt === archived);
  if (!all.length) return console.log(archived ? "No archived workspaces." : "No workspaces yet.");
  const name = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? "?";
  const changes = (w: Workspace) => (w.changes?.files ? `${w.changes.files} files +${w.changes.additions} -${w.changes.deletions}` : "");
  if (archived) return table([["WORKSPACE", "ARCHIVED", "PROJECT", "BRANCH", "CHANGES"], ...all.toSorted((a, b) => b.archivedAt! - a.archivedAt!).map((w) => [w.name, new Date(w.archivedAt!).toLocaleString(), name(s.projects, w.projectId), w.branch, changes(w)])]);
  const first = pinned(all);
  const rows = [...first, ...all.filter((w) => !first.includes(w))];
  // Only there when there is one to mark.
  const mark = (text: string) => (first.length ? [text] : []);
  table([["WORKSPACE", ...mark("PINNED"), "STATE", "AGENT", "HOST", "PROJECT", "TIMER", "CHANGES"], ...rows.map((w) => [
    w.name, ...mark(w.pinnedAt ? "pinned" : ""), w.state, `${w.harness}${w.model ? ` (${w.model})` : ""}${w.state === "running" ? `: ${w.agent.state}` : ""}`, name(s.hosts, w.hostId), name(s.projects, w.projectId), timer(w),
    w.detail?.split("\n")[0] ?? changes(w),
  ])], rightNow(rows));
}

/** With --now, what each is doing, for the lines under its row. The first row has the titles. */
function rightNow(list: (Workspace | undefined)[]): Record<number, string[]> {
  const now = Date.now();
  return flags.now ? Object.fromEntries(list.map((w, i) => [i + 1, nowLines(nowOf(w, now))])) : {};
}

/** What time matters for a workspace right now: its turn, and how long its prompt cache stays warm once it isn't working. */
function timer(w: Workspace): string {
  if (w.state !== "running") return "";
  const now = Date.now();
  const cache = entryOf(w.agent);
  if (!cache || !["idle", "waiting"].includes(w.agent.state)) return turnText(w.agent, now) ?? "";
  const cold = cacheText(cache, now);
  return [turnText(w.agent, now), cold && `${cold}${cache.tokens ? ` (${tokens(cache.tokens)})` : ""}`].filter(Boolean).join(", ");
}

async function host([what, target]: string[]): Promise<void> {
  const s = await state();
  if (what === "add" && target) {
    const h = await call("host.add", { target, name: flags.name, port: flags.port ? Number(flags.port) : undefined, identityFile: flags.identity ? resolve(flags.identity) : undefined, engine: flags.engine as any });
    if (h.state !== "online") throw new Error(`added ${h.name}, but it can't be used yet: ${h.error}`);
    return console.log(`${h.name}: ${h.facts!.engine} ${h.facts!.engineVersion} on ${h.facts!.os}`);
  }
  if (what === "set" && target) {
    const { id } = await byName(s.hosts, target, "host");
    if (flags.logins !== undefined) {
      await call("host.update", { id, logins: on(flags.logins) });
      if (!flags.name && !flags.engine) return console.log(on(flags.logins) ? `Agents on ${target} get the logins they need.` : `Agents on ${target} get no logins.`);
    }
    const h = await call("host.update", { id, name: flags.name, engine: flags.engine as any });
    return console.log(`${h.name}: ${h.facts ? `${h.facts.engine} ${h.facts.engineVersion}` : h.error}`);
  }
  if (what === "rm" && target) return void (await call("host.remove", { id: (await byName(s.hosts, target, "host")).id }));
  if (what === "login" && target) {
    const h = await byName(s.hosts, target, "host");
    if (!h.ssh) throw new Error("this machine needs no login");
    const { SshTransport, SESSIONS_PER_CONNECTION } = await import("../engine/transport.ts");
    const transport = new SshTransport(h.ssh);
    const workspaces = Number(flags.workspaces ?? SESSIONS_PER_CONNECTION);
    const connections = 1 + Math.max(1, Math.ceil(workspaces / SESSIONS_PER_CONNECTION));
    for (let slot = 0; slot < connections; slot++) {
      console.log(`Connection ${slot + 1} of ${connections}`);
      const proc = Bun.spawn(transport.loginArgv(slot), { stdin: "inherit", stdout: "inherit", stderr: "inherit" });
      if ((await proc.exited) !== 0) throw new Error("ssh didn't get in");
    }
    await call("host.probe", { id: h.id });
    return console.log(`Signed in, with room for ${(connections - 1) * SESSIONS_PER_CONNECTION} running workspaces. It lasts while Mindhead runs, and ten minutes longer.`);
  }
  throw new Error("mindhead host add <user@host> | set <name> | login <name> | rm <name>");
}

async function projects([what, target]: string[]): Promise<void> {
  if (what === "add" && target) {
    const source = /^([a-z]+:\/\/|[^/\s]+@[^/\s]+:)/.test(target) ? target : resolve(target);
    const s = await state();
    const h = flags.host ? (await byName(s.hosts, flags.host, "host")).id : undefined;
    const p = await call("project.add", { source, name: flags.name, host: h, harness: flags.harness });
    return console.log(`${p.name}: ${p.source}, from ${p.defaultBranch}`);
  }
  const s = await state();
  if (what === "rm" && target) {
    const { id } = await byName(s.projects, target, "project");
    const { saved } = await call("project.remove", { id, agents: on(flags.agents), force: flags.force });
    if (saved.length) console.log(`Removed ${target}. The work of its agents is saved in ${join(paths.mirrors(), `${id}.git`)} as:\n${saved.map((ref) => `  ${ref}`).join("\n")}`);
    return;
  }
  if (what === "set" && target) {
    const p = await byName(s.projects, target, "project");
    const d = p.defaults;
    await call("project.update", {
      id: p.id,
      patch: {
        ...(flags.setup !== undefined ? { setup: flags.setup } : {}),
        ...(flags["test-command"] !== undefined ? { testCommand: flags["test-command"] } : {}),
        ...(flags.image !== undefined ? { image: flags.image } : {}),
        ...(flags.publish ? { publish: flags.publish as any } : {}),
        ...(flags.ports !== undefined ? { ports: flags.ports.split(/[\s,]+/).filter(Boolean).map(Number) } : {}),
        defaults: {
          host: flags.host ? (await byName(s.hosts, flags.host, "host")).id : d.host,
          harness: flags.harness ?? d.harness,
          model: flags.model === undefined ? (flags.harness && flags.harness !== d.harness ? undefined : d.model) : flags.model === "default" ? "" : flags.model,
          nested: on(flags.containers) ?? d.nested,
          vms: vms() ?? d.vms ?? "off",
          egress: egress() ?? d.egress,
          limits: { ...d.limits, ...(flags.memory ? { memoryMb: Number(flags.memory) } : {}), ...(flags.cpus ? { cpus: Number(flags.cpus) } : {}) },
        },
      },
    });
    return;
  }
  throw new Error("mindhead project add <git url | folder> | set <name> ... | rm <name> [--agents] [--force]");
}

/** "on" leaves the choice to the orchestrator, also after one was named. A model can have slashes of its own. */
function assessing(value: string): Partial<Crew> {
  if (value === "off") return { assessSkills: false };
  const [harness, ...model] = value === "on" ? [""] : value.split("/");
  return { assessSkills: true, assessor: { harness: harness!, model: model.join("/") || undefined } };
}

const restartSettings = () => ({ harness: flags.harness, model: flags.model === "default" ? "" : flags.model, force: flags.force });

const cannotMove = "a workspace can't be moved to another host yet";

async function checkRestart(w: Workspace, onlySettings: boolean): Promise<void> {
  if (w.archivedAt) throw new Error(`${w.name} is archived; bring it back first`);
  const handover = flags.harness !== undefined && flags.harness !== w.harness;
  if ((handover || !onlySettings) && w.state === "running" && !flags.force) {
    const others = await call("workspace.others", { id: w.id });
    if (others.length) throw new Error(`this would end with it: ${others.join(", ")}. If that's fine, add --force`);
  }
  if (handover) {
    console.log("The workspace, branch and work stay. The conversation doesn't carry over to another harness. The new one starts with a handover.");
  }
}

async function restarted({ workspace: w, queued }: ApiResult<"workspace.restart">, newest: boolean): Promise<void> {
  if (queued) {
    console.log(`${w.name} restarts after this turn. Take it back with: mindhead restart ${w.name} --cancel`);
  } else if (w.state === "stopped" || w.state === "error") {
    if (newest) {
      await call("workspace.start", { id: w.id });
      console.log(`Restarted ${w.name}. Look with: mindhead attach ${w.name}`);
    } else {
      console.log(`${w.name} will use these settings the next time it starts. Start it with: mindhead start ${w.name}`);
    }
  } else {
    console.log(`Restarted ${w.name}. Look with: mindhead attach ${w.name}`);
  }
}

async function restart([key, ...extra]: string[]): Promise<void> {
  if (!key) throw new Error("which workspace?");
  if (extra.length) throw new Error("mindhead restart takes one workspace");
  if (flags.host !== undefined) {
    const s = await state().catch(() => undefined);
    const w = s && findWorkspace(s.workspaces, key);
    const plain = w && !w.skillsFixed && s?.tasks?.every((t) => t.workspaceId !== w.id && !t.leaving?.includes(w.id));
    throw new Error(w?.role || plain ? cannotMove : `${cannotMove}; "mindhead retry --host" starts it over there`);
  }
  const w = await workspace(key);
  const settings = restartSettings();
  if (flags.cancel) {
    if (settings.harness !== undefined || settings.model !== undefined || flags.skill || flags["no-skills"] || flags.force)
      throw new Error("--cancel takes no settings or --force");
    await call("workspace.restart.cancel", { id: w.id });
    return console.log(`Canceled the restart of ${w.name}.`);
  }
  if (flags.skill && flags["no-skills"]) throw new Error("use either --skill or --no-skills");
  const picked = flags.skill?.flatMap((value) => value.split(",")).map((name) => name.trim()).filter(Boolean);
  if (picked && !picked.length) throw new Error("--skill needs the name of a skill; see mindhead skill ls");
  const skills = flags["no-skills"] ? [] : picked;
  const newest = settings.model === undefined && settings.harness === undefined && skills === undefined;
  await checkRestart(w, settings.model !== undefined || skills !== undefined);
  return restarted(await call("workspace.restart", { id: w.id, ...settings, skills, publicSkills: skills === undefined ? undefined : [] }), newest);
}

async function orchestrate(goal: string): Promise<void> {
  const s = await state();
  const p = await project(s);
  const lead = s.workspaces.find((w) => w.projectId === p.id && w.role === "orchestrator");
  if (flags.restart) {
    if (flags.reset || flags.pause || flags.resume || flags.issue !== undefined)
      throw new Error("--restart doesn't go with --reset, --pause, --resume or --issue");
    if (goal) throw new Error("--restart takes no goal; give it one in a command of its own");
    if (flags.host !== undefined) throw new Error(cannotMove);
    const settings = restartSettings();
    if (lead) await checkRestart(lead, settings.model !== undefined);
    return restarted(await call("orchestrator.restart", { projectId: p.id, ...settings }), settings.model === undefined && settings.harness === undefined);
  }
  if (flags.pause || flags.resume) return void (await call("orchestrator.pause", { projectId: p.id, paused: !!flags.pause }));
  const list = (value: string) => value.split(",").map((x) => x.trim()).filter(Boolean);
  // Only the harnesses that are named change; "all" takes every limit off.
  const limits = flags.models ? Object.fromEntries(flags.models.split(";").filter((x) => x.trim()).map((x) => { const at = x.indexOf("="); return [at < 0 ? x.trim() : x.slice(0, at).trim(), at < 0 ? [] : list(x.slice(at + 1))]; })) : undefined;
  const crew: Partial<Crew> = {
    ...(flags.harness ? { harness: flags.harness } : {}),
    ...(flags.model ? { model: flags.model } : {}),
    // "claude:minimax" is Claude Code, on MiniMax's model.
    ...(flags.agents ? { harnesses: list(flags.agents).map((x) => x.split(":")[0]!), models: Object.fromEntries(list(flags.agents).flatMap((x) => (x.includes(":") ? [[x.slice(0, x.indexOf(":")), x.slice(x.indexOf(":") + 1)]] : []))) } : {}),
    ...(limits ? { allowedModels: flags.models === "all" ? {} : { ...crewOf(p).allowedModels, ...limits } } : {}),
    ...(flags.hosts ? { hosts: await Promise.all(list(flags.hosts).map(async (name) => (await byName(s.hosts, name, "host")).id)) } : {}),
    ...(flags["at-once"] ? { atOnce: Number(flags["at-once"]) } : {}),
    ...(flags.starts ? { startLimit: flags.starts === "none" ? 0 : Number(flags.starts) } : {}),
    ...(flags["public-skills"] ? { publicSkills: flags["public-skills"] as Crew["publicSkills"] } : {}),
    ...(flags["assess-skills"] ? assessing(flags["assess-skills"]) : {}),
  };
  const there = !!lead;
  if (flags.reset || flags.issue !== undefined) {
    const flag = flags.reset ? "--reset" : "--issue";
    if (flags.reset && flags.issue !== undefined) throw new Error("--reset and --issue are two steps: reset it first");
    if (goal) throw new Error(`${flag} takes no goal; give it one in a command of its own`);
    if (flags.host) throw new Error(`${flag} doesn't go with --host`);
    const numbers = list(flags.issue ?? "").map((n) => { if (!/^#?\d+$/.test(n)) throw new Error(`"${n}" isn't the number of an issue`); return Number(n.replace("#", "")); });
    if (Object.keys(crew).length) await call("orchestrator.update", { projectId: p.id, crew });
    const w = flags.reset ? await call("orchestrator.reset", { projectId: p.id }) : await orForce(call("orchestrator.issues", { projectId: p.id, numbers, force: forceIn(flags.force, lead) }));
    return (there || "how" in w) && !flags.reset ? console.log(told(w)) : settled(w.id);
  }
  const w = await orForce(call("orchestrator.begin", { projectId: p.id, goal: goal || undefined, crew, hostId: flags.host ? (await byName(s.hosts, flags.host, "host")).id : undefined, force: forceIn(flags.force, lead) }));
  if (there || w.how) {
    if (goal) return console.log(told(w));
    const now = crewOf((await state()).projects.find((x) => x.id === p.id)!);
    console.log(`${w.name} is there already. Its agents may use ${now.harnesses.map((id) => { const allowed = now.allowedModels?.[id]; return `${s.harnesses.find((h) => h.id === id)?.name ?? id}${allowed?.length ? ` (${allowed.join(", ")})` : ""}`; }).join(", ")}. Look with: mindhead attach ${w.name}`);
    return;
  }
  return settled(w.id);
}

/** What became of a goal, if it didn't just go in. */
const told = ({ name, how }: Begun): string => (!how || how === "sent" ? `Told ${name}.` : deliveryLine(how));

/** What a person lined up for an agent, and what to do with it. */
const QUEUE_WORDS = new Set(["add", "edit", "move", "now", "rm", "clear", "pause", "resume"]);

async function queue([what, key, ...rest]: string[]): Promise<void> {
  const s = await state();
  // No word, or just a workspace: what is lined up.
  if (!what || !QUEUE_WORDS.has(what)) {
    const some = what ? [await workspace(what)] : s.workspaces;
    const rows = some.flatMap((w) => (s.queued[w.id]?.items ?? []).map((m, n) => [w.name, String(n + 1), `${m.maybe ? "(may not have arrived) " : ""}${m.text.split("\n")[0]!.slice(0, 80)}`]));
    if (!rows.length) return console.log("Nothing is lined up.");
    table([["WORKSPACE", "#", "MESSAGE"], ...rows]);
    for (const w of some) {
      const q = s.queued[w.id];
      if (!q?.items.length) continue;
      console.log(`${w.name}: ${q.paused && !q.pausedBy ? "Paused. " : ""}${q.held ? `Holding: ${q.held}` : q.ready ? "The next one goes in now." : "Waiting for it to finish this turn."}`);
    }
    return;
  }
  const w = await workspace(key);
  const items = s.queued[w.id]?.items ?? [];
  const at = (n: string | undefined) => {
    const item = items[Number(n) - 1];
    if (!item) throw new Error(`there is no message ${n} in ${w.name}'s queue; see mindhead queue ${w.name}`);
    return item;
  };
  const text = (t: string | undefined) => { if (!t?.trim()) throw new Error("what should it say?"); return t; };
  if (what === "add") {
    await call("queue.add", { workspaceId: w.id, text: text(rest.join(" ")) });
    return console.log(`Lined up as number ${items.length + 1} for ${w.name}.`);
  }
  if (what === "edit") return void (await call("queue.update", { id: at(rest[0]).id, workspaceId: w.id, text: text(rest.slice(1).join(" ")) }));
  if (what === "move") return void (await call("queue.move", { id: at(rest[0]).id, workspaceId: w.id, to: Number(rest[1]) - 1 }));
  if (what === "now") {
    const how = await orForce(call("queue.send", { workspaceId: w.id, id: at(rest[0]).id, force: forceIn(flags.force, w) }));
    return console.log(how === "sent" ? `Sent to ${w.name} now.` : deliveryLine(how));
  }
  if (what === "rm") return void (await call("queue.delete", { id: at(rest[0]).id, workspaceId: w.id }));
  if (what === "clear") return void (await call("queue.clear", { workspaceId: w.id }));
  if (what === "pause" || what === "resume") {
    await call("queue.pause", { workspaceId: w.id, paused: what === "pause" });
    return console.log(what === "pause" ? `Nothing more goes to ${w.name} from its queue until you resume it.` : `${w.name}'s queue goes on.`);
  }
  throw new Error('mindhead queue [<workspace>] | add <workspace> "<text>" | edit <workspace> <n> "<text>" | move <workspace> <n> <to> | now <workspace> <n> [--force] | rm <workspace> <n> | clear <workspace> | pause <workspace> | resume <workspace>');
}

async function model([which, wanted]: string[]): Promise<void> {
  const s = await state();
  const w = which ? await workspace(which) : undefined;
  if (w && wanted) {
    const now = await call("workspace.model", { id: w.id, model: wanted === "default" ? "" : wanted });
    return console.log(`${w.name} ${now.state === "running" ? "goes on" : "will go on"} with ${now.model ?? "the usual model"}.`);
  }
  const p = w ? s.projects.find((x) => x.id === w.projectId)! : await project(s);
  const only = w?.harness ?? flags.harness;
  const rows = Object.entries(s.models[p.id] ?? {}).filter(([id]) => (only ? id === only : true)).flatMap(([id, { list, usual }]) => {
    const inUse = w ? (w.model ?? w.settled ?? "") : (id === p.defaults.harness ? p.defaults.model : undefined) ?? usual ?? "";
    const known = list.some((m) => m.id === inUse) || !inUse ? list : [{ id: inUse, name: inUse, of: "" }, ...list];
    return [...(usual ? [] : [["default", ""]]), ...known.map((m) => [m.id, m.of])].map(([name, of], i) => [i ? "" : id, name!, of!, (name === "default" ? "" : name) === inUse ? (w ? "in use" : "for new agents") : "", s.about.models[`${id} ${name}`] ?? ""]);
  });
  table([["HARNESS", "MODEL", "OF", "", "GOOD FOR"], ...rows]);
}

function listHarnesses(s: AppState, only?: string): void {
  const host = (id: string) => s.hosts.find((h) => h.id === id)?.name ?? id;
  const shown = s.harnesses.filter((h) => (only ? h.id === only : h.about));
  table([["HARNESS", "VERSION", "GOOD FOR"], ...shown.map((h) => [h.id, h.version ?? "-", h.about ?? ""])]);
  for (const h of shown) for (const x of h.stuck ?? []) console.log(`\n${h.name} ${h.version} couldn't be installed on ${host(x.hostId)}, so it's ${x.version} there: ${x.why.split("\n")[0]}`);
  for (const h of shown) if (h.updating) console.log(`\nInstalling ${h.name} ${h.version} on ${h.updating.map(host).join(", ")}`);
  const old = s.workspaces.filter((w) => w.state === "running" && shown.some((h) => h.id === w.harness && h.version && w.version !== newest(h, w.hostId)));
  if (old.length) console.log(`\nWith an older version, until their next start: ${old.map((w) => w.name).join(", ")}`);
  if (s.versions.problem) console.log(`\nNot all could be asked for: ${s.versions.problem}`);
}

async function create(prompt: string): Promise<void> {
  const s = await state();
  const p = await project(s);
  // Its name and its branch come from the task, so those blanks stay in it until the controller has settled both.
  const template = flags.template ? await fromTemplate(s, flags.template, { project: p.name, base: flags.base ?? p.defaultBranch }, LATER) : undefined;
  const text = template ? [template.text, prompt].filter((x) => x.trim()).join("\n\n") : prompt;
  const common = {
    projectId: p.id, harness: flags.harness, model: flags.model === "default" ? "" : flags.model, name: flags.name, base: flags.base, image: flags.image,
    skills: flags.skill,
    hostId: flags.host ? (await byName(s.hosts, flags.host, "host")).id : undefined,
    nested: on(flags.containers), vms: vms(), egress: egress(),
    limits: { ...(flags.memory ? { memoryMb: Number(flags.memory) } : {}), ...(flags.cpus ? { cpus: Number(flags.cpus) } : {}) },
  };
  const w = flags.issue ? await call("workspace.fromIssue", { ...common, number: Number(flags.issue) }) : await call("workspace.create", { ...common, prompt: text || undefined, fillIn: template?.at ?? false });
  return settled(w.id);
}

/** How much of each plan or key is used up, and whether a service is turning requests away. */
async function usage(args: string[]): Promise<void> {
  const [action, provider, bias] = args;
  if (args.length || flags.reset) {
    if (action === "bias" && flags.reset && args.length === 1) await call("usage.resetBias");
    else if (action === "bias" && !flags.reset && args.length === 3 && provider && (bias === "less" || bias === "more" || bias === "none")) {
      await call("usage.bias", { provider, bias });
    } else throw new Error("mindhead usage bias <provider> less|more|none or mindhead usage bias --reset");
  }
  const s = await state();
  const refresh = flags.now ? await call("usage.refresh") : undefined;
  const all = refresh?.usage ?? s.usage;
  if (refresh?.skipped.length) console.log(usageRefreshText(refresh));
  const name = (id: string) => {
    const label = s.logins.find((l) => l.id === id)?.name;
    return label && label !== id ? `${label} (${id})` : id;
  };
  const ago = (at: number) => { const since = inWords(Date.now() - at); return at ? since === "now" ? ", just now" : `, ${since} ago` : ""; };
  if (!all.length) return console.log("Nothing is known yet. Mindhead asks a service once something runs on it. Ask now with: mindhead usage --now");
  const rows = [...all].sort(byNeed).flatMap((u) => {
    const state = isLimited(u)
      ? `turning requests away${u.limitedUntil ? ` for ${inWords(u.limitedUntil - Date.now())}` : ""} (${u.limitedBy === "seen" ? `seen by Mindhead${u.why ? `: "${u.why}"` : ""}` : limitedSays(u)})`
      : [SOURCE[u.source] + ago(u.at), u.problem, u.inUse ? "" : "not in use"].filter(Boolean).join("; ");
    const windows = u.windows.map((w) => [w.label, windowText(w), w.resetsAt ? (w.resetsAt > Date.now() ? `in ${inWords(w.resetsAt - Date.now())}` : "now") : ""]);
    const preference = u.bias ? `Use ${u.bias}` : "No preference";
    return windows.length ? windows.map((row, i) => [i ? "" : name(u.provider), i ? "" : preference, ...row, i === windows.length - 1 ? state : ""]) : [[name(u.provider), preference, "", "", "", state]];
  });
  table([["PROVIDER", "BIAS", "WINDOW", "USED", "STARTS OVER", ""], ...rows]);
}

/** What was said, by workspace, newest first. */
async function search(args: string[]): Promise<void> {
  // What the shell kept together is a phrase, as if it were quoted in the search itself.
  const text = args.map((a) => (/\s/.test(a) ? `"${a.replaceAll('"', "")}"` : a)).join(" ");
  if (!text.trim()) throw new Error("what should be searched for? mindhead search <words> [--project p] [--workspace w]");
  const s = await state();
  const { hits, skipped, more } = await call("search", { query: text, projectId: flags.project ? (await byName(s.projects, flags.project, "project")).id : undefined, workspaceId: flags.workspace ? (await workspace(flags.workspace)).id : undefined });
  const title = (id: string) => { const w = s.workspaces.find((x) => x.id === id); return w ? (w.role ? `Orchestrator of ${s.projects.find((p) => p.id === w.projectId)?.name}` : w.name) : id; };
  const bold = process.stdout.isTTY;
  const marked = (parts: SearchHit["snippet"]) => parts.map((p) => (p.hit ? (bold ? `\x1b[1m${p.text}\x1b[22m` : `«${p.text}»`) : p.text)).join("");
  const when = (at: number | undefined) => { if (!at) return ""; const secs = Math.round((Date.now() - at) / 1000); return secs < 60 ? "just now" : secs < 3600 ? `${Math.floor(secs / 60)} min ago` : secs < 86400 ? `${Math.floor(secs / 3600)} h ago` : new Date(at).toLocaleDateString(); };
  const who = { person: "You", agent: "Agent", mindhead: "Mindhead" };
  const groups = new Map<string, SearchHit[]>();
  for (const h of hits) groups.set(h.workspaceId, [...(groups.get(h.workspaceId) ?? []), h]);
  // A blank line between the parts, and not before the first.
  let began = false;
  const apart = () => { if (began) console.log(); began = true; };
  for (const [id, list] of groups) {
    apart();
    console.log(title(id));
    table([["WHO", "WHEN", "WHAT", ""], ...list.map((h) => [who[h.by], when(h.at), h.kind, marked(h.snippet)])]);
    const skip = skipped.find((x) => x.workspaceId === id);
    if (skip) console.log(`  ${SKIPPED[skip.why]}`);
  }
  const others = skipped.filter((x) => !groups.has(x.workspaceId));
  if (others.length) {
    apart();
    console.log("Not searched in full:");
    for (const why of [...new Set(others.map((x) => x.why))]) {
      const sentence = SKIPPED[why];
      console.log(`  ${others.filter((x) => x.why === why).map((x) => title(x.workspaceId)).join(", ")}: ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`);
    }
  }
  if (more) { apart(); console.log(`${more} more matches weren't shown. Add words to narrow it down.`); }
  if (!hits.length && !others.length) console.log("Nothing found.");
}

/** Who has a git login for models. */
async function models(id: string): Promise<string> {
  const l = (await state()).logins.find((x) => x.id === id);
  if (!l?.harnesses.length) return "";
  if (l.gitOnly) return " It is for git only, so no agent gets it for models.";
  return `${names(l, "login") ? ` For Copilot's models, ${names(l, "login")} agents have it, too.` : ""}${l.models === false ? " GitHub says that this account has no Copilot." : ""}`;
}

/** Something that was piped in, or is typed now. */
async function secretFrom(what: string, piped: string): Promise<string> {
  if (piped) return piped;
  if (!process.stdin.isTTY) throw new Error(`pipe the ${what} in, or run this in a terminal`);
  process.stdout.write(`${what[0]!.toUpperCase()}${what.slice(1)}: `);
  return hidden();
}

/** Who can use a key, and how. */
function described(l: AppState["logins"][number]): string {
  const model = l.harnesses.find((x) => x.model)?.model;
  return `Stored. For ${l.harnesses.filter((x) => x.key).map((x) => x.name).join(", ")}, in every project.${model ? ` Start one with: mindhead new "<task>" --model ${model}` : ""}${l.gitOnly ? " The login itself is for git only, so no agent gets it for models." : ""}`;
}

const names = (l: AppState["logins"][number], gets: "login" | "key") => l.harnesses.filter((h) => h.gets === gets).map((h) => h.name).join(", ");

function listLogins(s: AppState): void {
  const day = (at: number) => new Date(at).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
  const shared = (l: AppState["logins"][number]) => (l.projects === "all" ? "every project" : l.projects?.map((id) => s.projects.find((p) => p.id === id)?.name).filter(Boolean).join(", "));
  const shown = s.logins.filter((l) => l.signedIn || l.key || l.ways.length);
  table([["LOGIN", "ACCOUNT", "FOR"], ...shown.flatMap((l) => {
    const lasts = l.renews ? ", renewed by Mindhead" : l.expiresAt ? `, until ${day(l.expiresAt)}` : "";
    const uses = [l.git ? (l.gitOnly ? "Mindhead's git only" : "Mindhead's git") : "", names(l, "login"), l.git || l.group === "other" ? (shared(l) ? `agents in ${shared(l)}` : "") : ""].filter(Boolean).join(", ");
    return [
      ...(l.signedIn ? [[l.name, `${l.account ?? "signed in"}${lasts}`, l.problem ?? uses]] : []),
      ...(l.key ? [[l.signedIn ? "" : l.name, l.git ? "token" : "API key", names(l, "key") || "nothing now; the account is used"]] : []),
      ...(!l.signedIn && !l.key ? [[l.name, "-", ""]] : []),
    ];
  })]);
  console.log(`\nMore with an API key: ${s.logins.filter((l) => !shown.includes(l)).map((l) => l.id).join(", ")}`);
}

/** Until it runs, saying what it is at. */
async function settled(id: string): Promise<void> {
  let said = "";
  for (;;) {
    const now = (await state()).workspaces.find((x) => x.id === id);
    if (!now) throw new Error("it was removed");
    if (now.detail && now.detail !== said && process.stdout.isTTY) process.stdout.write(`\r\x1b[K${now.detail.split("\n")[0]!.slice(0, (process.stdout.columns || 80) - 1)}`);
    said = now.detail ?? "";
    if (now.state !== "creating") {
      if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
      if (now.state === "error") throw new Error(now.detail);
      return console.log(`${now.name} is running. Look with: mindhead attach ${now.name}`);
    }
    await Bun.sleep(400);
  }
}

async function login(name: string): Promise<void> {
  const s = await state();
  if (!name) return listLogins(s);
  if (flags.files) {
    const files: Record<string, string> = {};
    for (const path of flags.files.split(",").map((f) => f.trim().replace(/^~\//, ""))) files[path] = readFileSync(resolve(homedir(), path)).toString("base64");
    const before = s.logins.find((l) => l.group === "other" && l.name.toLowerCase() === name.toLowerCase());
    await call("login.put", { id: before?.id, name, files, projects: flags.project ? [(await project(s)).id] : "all" });
    return console.log(`Every agent${flags.project ? ` in ${flags.project}` : ""} has it now.`);
  }
  const wanted = name.toLowerCase();
  // By the provider, or by a harness that has just one.
  const h = s.harnesses.find((h) => h.id === wanted || h.name.toLowerCase() === wanted);
  const several = s.logins.filter((l) => l.ways.length && h && l.harnesses.some((x) => x.id === h.id && x.account));
  const l = s.logins.find((l) => l.group !== "other" && (l.id === wanted || l.name.toLowerCase() === wanted || l.git?.host === wanted))
    ?? only(several);
  if (!l && several.length) throw new Error(`${h!.name} works with ${several.map((x) => x.name).join(" and ")}. Say which: mindhead login ${several.map((x) => x.id).join(" or mindhead login ")}`);
  // Something is piped in, or there's just no terminal. Where a browser would do as well, don't wait for long to find out.
  const stdin = process.stdin.isTTY ? Promise.resolve("") : Bun.stdin.text();
  const piped = (await (flags.key || flags.token || !l?.ways.length ? stdin : Promise.race([stdin, Bun.sleep(1500).then(() => "")]))).trim();
  const secretValue = (what: string) => secretFrom(what, piped);
  if (flags.key) {
    if (!l?.keyName) throw new Error(`Mindhead knows no API key for "${name}"; see mindhead login`);
    if (l.keyNote) console.log(l.keyNote);
    if (l.keyPage && !piped) console.log(`Make one at ${l.keyPage}`);
    const value = await secretValue(l.git ? "token" : "API key");
    if (!value) throw new Error("no key was given");
    await call("secret.set", { scope: "all", name: l.keyName, value });
    return console.log(described(l));
  }
  if (!l && !/[.:]|^localhost/.test(name)) throw new Error(`there is no provider "${name}". There is: ${s.logins.filter((x) => x.group !== "other").map((x) => x.id).join(", ")}. For a git host, give its address`);
  if (l && !l.ways.length && !l.git) throw new Error(`${l.name} has only API keys: mindhead login ${l.id} --key`);

  // Git hosts take a token. GitHub has a sign-in of its own as well, for a server of one's own, too.
  const at = l ? (l.git && (l.id !== "github" || flags.token || piped) ? await call("git.look", { url: l.git.url }) : undefined) : await call("git.look", { url: name });
  const server = at?.kind === "github" && at.host !== "github.com" ? at.url : undefined;
  if (at && (at.kind !== "github" || flags.token || piped)) {
    if (!piped) console.log(at.tokenPage ? `Make a token at ${at.tokenPage}\nIt needs: ${at.needs}` : `${at.host} is no GitHub, GitLab, Gitea or Bitbucket. Mindhead can clone from it and push to it.`);
    if (at.url.startsWith("http:")) console.log("This address isn't encrypted. Everybody on the way there can read the token.");
    const user = at.asksUser ? flags.user ?? (process.stdin.isTTY ? prompt(`${at.asksUser}:`) ?? "" : undefined) : undefined;
    if (at.asksUser && !user) throw new Error(`it needs --user (${at.asksUser.toLowerCase()})`);
    const token = await secretValue(at.kind === "other" ? "token or password" : "token");
    if (!token) throw new Error("no token was given");
    const done = await call("git.login", { url: at.url, token, user });
    return console.log(`Signed in to ${done.name}${done.account ? ` as ${done.account}` : ""}. Mindhead uses it for projects on ${at.host}.${await models(done.id)}${done.note ? ` ${done.note}.` : ""}`);
  }
  const provider = l ?? s.logins.find((x) => x.id === "github")!;
  if (h && l && h.id === wanted) console.log(`${h.name} signs in to ${l.name}.`);
  const everywhere = async (account?: string) => {
    const users = provider.git ? "" : names((await state()).logins.find((x) => x.id === provider.id)!, "login");
    console.log(`Signed in to ${server ? at!.host : provider.name}${account ? ` as ${account}` : ""}.${provider.git ? ` Mindhead uses it for your repositories there.${await models(server ? at!.host : provider.id)}` : ""}${users ? ` For ${users}, on every host.` : ""}`);
    if (provider.only) console.log(provider.only);
  };
  if (piped) {
    await call("login.token", { provider: provider.id, token: piped });
    return everywhere();
  }
  // Without a window here, a browser elsewhere couldn't come back to this machine.
  const remote = !!process.env.SSH_CONNECTION;
  const way = Math.max(0, flags.device || remote ? provider.ways.findIndex((w) => !w.callback) : 0);
  if (provider.caution && !server) console.log(provider.caution);
  if (provider.ways[way]!.note) console.log(provider.ways[way]!.note);
  const { id } = await call("login.open", { provider: provider.id, way, server });
  const room = async () => (await state()).rooms.find((r) => r.id === id);
  const until = async (test: (r: NonNullable<Awaited<ReturnType<typeof room>>>) => boolean) => {
    for (let said = ""; ; await Bun.sleep(400)) {
      const r = await room();
      if (!r) throw new Error("it took too long");
      if (r.state === "making" && r.detail && r.detail !== said && process.stdout.isTTY) process.stdout.write(`\r\x1b[K${said = r.detail.slice(0, (process.stdout.columns || 80) - 1)}`);
      if (r.state === "failed") throw new Error(r.detail);
      if (test(r)) return r;
    }
  };
  try {
    const open = await until((r) => r.state !== "making");
    if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
    const done = until((r) => r.state === "done");
    done.catch(() => {});
    if (process.stdin.isTTY && process.stdout.isTTY) {
      const { attach } = await import("./attach.ts");
      let left = true;
      void done.then(() => (left = false), () => (left = false));
      await attach(await ensureServer(), id, open.terminal!, done.catch(() => {}));
      if (left) return console.log("Left. Nothing was changed.");
    } else {
      const { url, code } = await until((r) => !!r.url);
      console.log(`Open ${url}${code ? `\nand enter ${code}` : ""}`);
    }
    await everywhere((await done).detail);
  } finally {
    await call("login.close", { room: id }).catch(() => {});
  }
}

async function secret([what, name]: string[]): Promise<void> {
  if (!name || (what !== "set" && what !== "rm")) throw new Error("mindhead secret set|rm <NAME>");
  const scope = flags.project ? (await project(await state())).id : "all";
  if (what === "rm") return void (await call("secret.delete", { scope, name }));
  let value: string;
  if (process.stdin.isTTY) {
    process.stdout.write(`${name}: `);
    value = await hidden();
  } else value = (await Bun.stdin.text()).trim();
  if (!value) throw new Error("no value was given");
  await call("secret.set", { scope, name, value });
}

async function skill([what, target, id]: string[]): Promise<void> {
  if (what === "give" || what === "take") {
    if (!target || !id) throw new Error(`mindhead skill ${what} <skill> <workspace>`);
    const w = await workspace(id);
    const result = what === "give" ? await call("skill.give", { id: w.id, skill: target }) : await call("skill.take", { id: w.id, skill: target });
    if (result.why) throw new Error(`Saved the change for ${w.name}. ${result.why}`);
    return console.log(what === "give" ? `Gave ${target} to ${w.name}. ${result.when}` : `Took ${target} from ${w.name}.`);
  }
  if (what === "repo" && target === "guide") {
    table([[...GUIDE_HEAD], ...GUIDE.map((row) => [...row])]);
    console.log();
    for (const r of DEFAULT_REPOS) console.log(`${r.name} is ${r.id}`);
    return;
  }
  const s = await state();
  const named = async (key: string) => (await byName(s.skills.map((x) => ({ id: x.id, name: x.id, skill: x })), key, "skill")).skill;
  /** Who has a skill, in words: every project, the projects' names, or nobody. */
  const who = (projects: SkillInfo["projects"]) => (projects === "all" ? "every project" : projects.map((id) => s.projects.find((p) => p.id === id)?.name ?? id).join(", ") || "nobody");
  // Running workspaces are given it at once, so that is worth saying when there are some.
  const running = s.workspaces.some((w) => w.state === "running") ? " Running ones too." : "";
  /** Workspaces that should have a skill but didn't take it, one line each. */
  const missing = (k: Pick<SkillInfo, "missing">) => (k.missing ?? []).map((m) => missingLine(s.workspaces.find((w) => w.id === m.workspaceId)?.name ?? m.workspaceId, m.why));
  const sayMissing = (k: Pick<SkillInfo, "id" | "missing">) => {
    const why = reservedSkill(k.id);
    if (why) console.log(why);
    for (const line of missing(k)) console.log(line);
  };
  const has = (id: string, projects: SkillInfo["projects"]) => (projects === "all" || projects.length ? `Agents in ${who(projects)} have ${id} now, in all harnesses.${running}` : `No agent gets ${id} by itself now. An orchestrator can still give it to a task.`);
  if (what === "repo") {
    if (target === "ls") {
      if (!s.skillRepos.length) return console.log("Add a repository with mindhead skill repo add <owner/repo>");
      for (const r of s.skillRepos) {
        const name = repoName(r);
        console.log(`${name ? `${name}, ` : ""}${r.id} at ${r.commit} · orchestrators for ${who(r.projects)}`);
        if (r.waiting) console.log(`  ${notFetched(r)}${r.waiting.problem ? ` To try now: mindhead skill repo update ${r.id}` : ""}`);
        for (const k of r.skills) console.log(`  ${k.id}  ${k.why ?? k.description}  (${k.license ?? "no license given"})`);
      }
      return;
    }
    if (!id) throw new Error("mindhead skill repo add|update|share|rm <owner/repo>, or mindhead skill repo ls|guide");
    if (target === "add") {
      const r = await call("skill.repo.add", { id, projects: flags.project ? [(await project(s)).id] : [] });
      return console.log(`${r.id} at ${r.commit}, ${r.skills.length} skills. See mindhead skill repo ls`);
    }
    if (target === "update") {
      const diff = await call("skill.repo.update", { id });
      if (s.skillRepos.find((r) => r.id === id)?.waiting) return console.log(`${id} at ${diff.commit}, ${diff.added.length} skills. See mindhead skill repo ls`);
      return console.log(`${id} at ${diff.commit}\n${skillChanges(diff)}`);
    }
    if (target === "rm") {
      await call("skill.repo.delete", { id });
      return console.log(`Removed ${id}. Library copies stay as they are.`);
    }
    if (target === "share" && flags.project) {
      const r = s.skillRepos.find((r) => r.id === id);
      if (!r) throw new Error(`add ${id} first`);
      const p = (await project(s)).id;
      const projects = flags.off ? r.projects.filter((x) => x !== p) : [...new Set([...r.projects, p])];
      await call("skill.repo.share", { id, projects });
      return console.log(`${id} saved for ${who(projects)}. Orchestrators can't use it yet.`);
    }
    throw new Error("mindhead skill repo share <owner/repo> --project p [--off]");
  }
  const from = s.skillRepos.flatMap((r) => r.skills).find((k) => k.id === target);
  if (from && what === "show") {
    const { id, commit } = from;
    console.log(`${id} at ${commit} in ${from.path} · ${from.license ?? "no license given"}`);
    for (const f of from.files) console.log(`${f.path}  ${f.size} B${from.exec.includes(f.path) ? "  can be run" : ""}`);
    if (from.why) console.log(from.why);
    return console.log(await call("skill.repo.get", { id, commit }));
  }
  if (from && what === "add") {
    const k = await call("skill.repo.copy", { id: from.id, commit: from.commit, name: flags.name, projects: flags.project ? [(await project(s)).id] : undefined });
    return console.log(copyNotice, has(k.id, k.projects));
  }
  if (!what) {
    if (!s.skills.length) return console.log("No skills yet. Add one with: mindhead skill add <folder>");
    table([["SKILL", "FOR", "FILES", "DESCRIPTION"], ...s.skills.map((k) => [k.id, who(k.projects), String(k.files.length), k.description.split("\n")[0]!])]);
    for (const k of s.skills) sayMissing(k);
    return;
  }
  if (what === "add") {
    if (!target) throw new Error("mindhead skill add <folder | SKILL.md> [--name n] [--project p]");
    const { files, exec } = readSkill(resolve(target));
    // Without a project the server decides: a new skill is for every project, and one that is replaced keeps who has it.
    const p = flags.project ? await project(s) : undefined;
    const k = await call("skill.put", { name: flags.name, files, exec, ...(p ? { projects: [p.id] } : {}) });
    return console.log(has(k.id, k.projects));
  }
  if (what === "show" && target) {
    const k = await call("skill.get", { id: (await named(target)).id });
    if (k.source) console.log(`Copied from ${k.source.repository} at ${k.source.commit} in ${k.source.path}`);
    const entry = Buffer.from(k.content["SKILL.md"]!, "base64").toString();
    process.stdout.write(entry.endsWith("\n") ? entry : `${entry}\n`);
    const others = k.files.filter((f) => f.path !== "SKILL.md");
    if (others.length) {
      console.log("\nAlso in it:");
      table([["FILE", "SIZE", ""], ...others.map((f) => [f.path, f.size < 1024 ? `${f.size} B` : `${(f.size / 1024).toFixed(1)} kB`, k.exec.includes(f.path) ? "can be run" : ""])]);
    }
    console.log(`${k.id} has ${k.files.length} file${k.files.length === 1 ? "" : "s"}, for ${who(k.projects)}.`);
    return sayMissing(k);
  }
  if (what === "share" && target) {
    const k = await named(target);
    const p = flags.project ? await project(s) : undefined;
    if (flags.off && p && k.projects === "all") throw new Error(`${k.id} goes to every project, so ${p.name} can't be taken out of it alone. Keep it from all with: mindhead skill share ${k.id} --off, then add each project that should have it`);
    const list = k.projects === "all" ? [] : k.projects;
    const projects = flags.off ? (p ? list.filter((id) => id !== p.id) : []) : p ? [...new Set([...list, p.id])] : "all";
    await call("skill.update", { id: k.id, projects });
    if (!flags.off) return console.log(has(k.id, projects));
    return console.log(p ? `Agents in ${p.name} don't get ${k.id} by themselves any more.${projects.length ? ` ${who(projects)} still do.` : ""}${running}` : `No agent gets ${k.id} by itself any more.${running && " Running ones lost it."} An orchestrator can still give it to a task, and agents that have it that way keep it.`);
  }
  if (what === "rm" && target) {
    const { id } = await named(target);
    await call("skill.delete", { id });
    return console.log(`${id} is gone from the library.${running}`);
  }
  throw new Error("mindhead skill [add <folder | SKILL.md> | show <name> | share <name> | rm <name> | give <skill> <workspace> | take <skill> <workspace>]");
}

/** Reads a line without showing it. */
function hidden(): Promise<string> {
  return new Promise((done) => {
    let typed = "";
    process.stdin.setRawMode(true).setEncoding("utf8").on("data", (chunk) => {
      for (const c of String(chunk)) {
        if (c === "\x03") process.exit(130);
        if (c === "\r" || c === "\n") {
          process.stdin.setRawMode(false).pause();
          process.stdout.write("\n");
          return done(typed);
        }
        typed = c === "\x7f" ? typed.slice(0, -1) : typed + c;
      }
    });
  });
}

main().then(() => process.exit(), fail);

export type { Api };
