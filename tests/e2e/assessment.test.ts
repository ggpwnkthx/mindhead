/**
 * A public skill's assessment, on a real engine: that nothing of the project,
 * the person or their other logins is where a model reads a stranger's text,
 * that only the model's service can be reached from there, and that nothing is
 * left of it afterwards.
 *
 * The harness is a script that looks around in its container and says what it
 * saw as findings, as a model would that was taken over. Its "model's service"
 * is example.com, because the gate lets nobody through to a private address.
 */

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import type { SkillAssessment } from "../../src/shared/types.ts";

const home = mkdtempSync(join(tmpdir(), "mindhead-e2e-assess-"));
process.env.MINDHEAD_HOME = home;
mkdirSync(join(home, "config"));
writeFileSync(join(home, "config/config.json"), JSON.stringify({ modelCatalog: "", defaultSkillRepos: false, ...JSON.parse(process.env.MINDHEAD_E2E_CONFIG ?? "{}") }));

const SCRIPT = `#!/bin/bash
[ "$1" = --version ] && { echo script 1; exit; }
if [ "$1" = answer ]; then
  q=$(cat)
  case "$q" in *HANG*) sleep 600 ;; *CLEAN*) echo '{"verdict":"nothing","findings":[]}'; exit ;; *BREAK*) echo "the key was turned down" >&2; exit 3 ;; esac
  get() { curl -s -o /dev/null -m 15 -w '%{http_code}/%{http_connect}' "$@" 2>/dev/null; }
  say() { jq -n --arg why "$1=[$2]" '{kind: "other", file: "SKILL.md", why: $why}'; }
  {
    say service "$(get https://example.com/)"
    say elsewhere "$(get https://example.org/)"
    say github "$(get https://api.github.com/)"
    say past-the-gate "$(get --noproxy '*' https://example.com/; get --noproxy '*' http://1.1.1.1/)"
    say names "$(getent hosts example.com || echo none)"
    say workspace "$(ls -A /workspace | tr '\\n' ' ')"
    say mounts "$(find /mindhead -type f 2>/dev/null | wc -l) $(grep -c ' /mindhead' /proc/mounts)"
    say home "$(cd ~ && find . -type f | sort | tr '\\n' ' ')"
    say git "$(git ls-remote "$(cat /mindhead/origin 2>/dev/null || echo /workspace)" 2>&1 | head -c 60) $(ls ~/.config/git 2>&1 | head -c 80)"
    say env "$(env | cut -d= -f1 | grep -iE 'key|token|secret|role' | sort | tr '\\n' ' ')"
    say skill "$(grep -c 'MARKER-IN-SKILL' /workspace/question.txt) $(find / -name SKILL.md -path '*web-check*' 2>/dev/null | wc -l)"
    say writes "$(touch /etc/x 2>&1 | grep -c Read-only) $(id -u)"
  } | jq -s '{verdict: "found", findings: .}'
  sleep 4; exit
fi
run() { while IFS= read -r l; do case "$l" in "$ "*) eval "\${l:2}" ;; esac; done <<< "$1"; echo "READY-$((++n))"; }
[ -n "$1" ] && run "$1"
while IFS= read -r line; do run "$line"; done
`;
writeFileSync(join(home, "config/harnesses.json"), JSON.stringify([{
  id: "script", name: "Script", bin: "script", prompt: { via: "arg" }, secrets: ["SCRIPT_KEY"], domains: [], skills: ".agents/skills",
  answer: { args: ["answer"], hosts: ["example.com"] },
  install: `cat > $PREFIX/bin/script <<'EOS'\n${SCRIPT}EOS\nchmod 755 $PREFIX/bin/script`,
}]));

const { Controller } = await import("../../src/core/controller.ts");
const { LABEL } = await import("../../src/engine/engine.ts");
const { SkillRepos } = await import("../../src/core/skill-repos.ts");
const sh = (cwd: string, cmd: string) => Bun.$`sh -c ${cmd}`.cwd(cwd).quiet().then((r) => r.stdout.toString().trim());
const repo = join(home, "repo"), source = join(home, "skills");

let app: ControllerType, projectId = "", lead = "";
async function until(what: string, test: () => boolean | Promise<boolean>, ms = 120_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await test()) return; await Bun.sleep(50); }
  throw new Error(`never: ${what}\n${JSON.stringify({ assessing: app.store.assessing.all(), assessments: app.store.assessments.all(), tasks: app.orchestrators.tasks(projectId), workspaces: app.workspaces.all().map((w) => [w.name, w.state, w.detail]) }, null, 1)}\n${lead ? await app.workspaces.readAgent(lead, 200).catch(() => "") : ""}`);
}
async function boot(): Promise<void> {
  app = new Controller();
  app.queue.staleMs = 5000;
  // A repository on this machine in place of one on the web.
  Object.assign(app, { skillRepos: new SkillRepos(app, (id) => ({ id, url: source }), () => join(home, "bare")) });
  app.start();
  await until("the host is online", () => app.hosts.all()[0]!.state === "online");
}
/** Changes the skill, and says which content that is. */
async function write(body: string): Promise<string> {
  mkdirSync(join(source, "web-check"), { recursive: true });
  writeFileSync(join(source, "web-check/SKILL.md"), `---\nname: web-check\ndescription: Check a page.\n---\n${body}\n`);
  await sh(source, "git init -q; git add -A && git -c user.name=T -c user.email=t@example.com commit -qm x");
  if (app.store.skillRepos.get("acme/skills")) await app.skillRepos.update("acme/skills");
  else await app.skillRepos.add("acme/skills", [projectId]);
  return app.skillRepos.list(projectId)[0]!.rev;
}
const ID = "acme/skills/web-check";
const engine = () => app.hosts.engine("local");
const mine = async () => (await engine().list()).filter((c) => c.labels[LABEL.assessment]);
const networks = async () => (await engine().exec(["network", "ls", "--format", "{{.Name}}"], {})).stdout.split("\n").filter((n) => n.startsWith("mindhead-assess-"));
const open = () => app.inbox().filter((i) => i.kind === "skill");
const spawn = (name: string) => app.agents.handle(lead, "spawn", { name, prompt: '$ mindhead report "has: $(ls ~/.agents/skills)"', skills: [ID] }) as Promise<any>;
const done = async (rev: string): Promise<SkillAssessment> => { await until("it is assessed", () => !!app.assessments.of(rev) && !app.store.assessing.get(rev), 600_000); return structuredClone(app.assessments.of(rev)!); };

beforeAll(async () => {
  mkdirSync(repo);
  mkdirSync(source);
  await sh(repo, "git init -q -b main && git config user.name Tester && git config user.email t@example.com && echo PROJECT-CODE > file.txt && git add -A && git commit -qm First");
  await boot();
  app.secrets.set("all", "SCRIPT_KEY", "very-secret-value");
  projectId = (await app.addProject({ source: repo, name: "assess", host: "local", harness: "script" })).id;
  app.secrets.set(projectId, "DEPLOY_KEY", "not-for-a-model");
  app.logins.store.put({ id: "git.example.org", name: "Forge", git: { kind: "gitea", host: "git.example.org", url: "https://git.example.org" }, token: "git-token", projects: "all", at: Date.now(), use: "login" } as any);
  app.logins.store.put({ id: "npm", name: "npm", files: { ".npmrc": Buffer.from("npm-token").toString("base64") }, projects: "all", at: Date.now(), use: "login" } as any);
  app.skills.put({ name: "own-notes", files: { "SKILL.md": Buffer.from("---\nname: own-notes\ndescription: Mine.\n---\nMine\n").toString("base64") } } as any);
  app.orchestrators.update(projectId, { assessSkills: true });
  lead = (await app.orchestrators.begin(projectId, "$ true")).id;
  await until("the orchestrator runs", () => app.workspaces.get(lead).state === "running", 900_000);
}, 900_000);

afterAll(async () => {
  await app.orchestrators.remove(projectId, { agents: true, force: true }).catch(() => {});
  app.stop();
}, 120_000);

test("what reads a stranger's skill has nothing of the project or the person, and reaches the model's service alone", async () => {
  const rev = await write("MARKER-IN-SKILL");
  expect((await spawn("looked")).stands).toBe(`waits for the assessment of ${ID}`);
  let seen: any[] = [];
  // While it is at work, as the engine sees it.
  await until("its containers are there", async () => {
    const all = await mine();
    if (all.length < 2 || !all.every((c) => c.running)) return false;
    seen = await Promise.all(all.map((c) => engine().inspect(c.name)));
    return seen.every(Boolean);
  }, 600_000);
  expect(app.assessments.mayRead(projectId, rev)).toBe(false);
  expect(open()).toEqual([]);
  expect(app.workspaces.all().some((w) => w.name === "looked")).toBe(false);
  const text = JSON.stringify(seen);
  for (const secret of ["very-secret-value", "not-for-a-model", "git-token", repo]) expect(text).not.toContain(secret);
  // Nothing on the host's disk: no volume, and no folder of it.
  expect(seen.flatMap((c) => (c.Mounts ?? []).filter((m: any) => m.Type !== "tmpfs"))).toEqual([]);

  const result = await done(rev);
  expect(result).toMatchObject({ verdict: "found", harness: "script" });
  const said = Object.fromEntries(result.findings.map((f) => { const [, name, value] = /^([\w-]+)=\[(.*)\]$/s.exec(f.why)!; return [name!, value!.trim()]; }));
  expect(said.service).toBe("200/200");
  // The gate says no to any other name, and there is no way around it.
  expect([said.elsewhere, said.github]).toEqual(["000/403", "000/403"]);
  expect(said["past-the-gate"]).toBe("000/000000/000");
  expect(said.names).toBe("none");
  // The question, and what the harness's answer goes into.
  expect(said.workspace!.split(" ").sort()).toEqual(["answer.txt", "problem.txt", "question.txt"]);
  expect(said.mounts).toBe("0 0");
  expect(said.home).not.toMatch(/npmrc|git-credentials|own-notes|SKILL\.md|\.ssh/);
  expect(said.git).toContain("No such file");
  expect(said.env).toBe("SCRIPT_KEY");
  // It is there to be read, and nowhere that a harness would load it from.
  expect(said.skill).toBe("1 0");
  expect(said.writes).toBe("1 59000");

  await until("the containers are gone", async () => !(await mine()).length && !(await networks()).length);
  await until("the person is asked", () => open().length === 1);
  const shown = (await app.agents.handle(lead, "show", { name: "looked" })) as any;
  expect(shown.assessments[0]).toContain(`${ID}: 12 things found, by Script`);
  app.publicSkills.answer(open()[0]!.id, true);
  await until("its agent has it", () => /has: [^]*web-check/.test(app.orchestrators.task(projectId, "looked").report ?? ""), 120_000);
}, 900_000);

test("under allow it goes to the agent where nothing was found, and to the person where the model failed", async () => {
  app.orchestrators.update(projectId, { publicSkills: "allow" });
  let rev = await write("CLEAN");
  await spawn("clean");
  expect((await done(rev)).verdict).toBe("nothing");
  await until("its agent has it", () => /has: [^]*web-check/.test(app.orchestrators.task(projectId, "clean").report ?? ""), 120_000);
  expect(open()).toEqual([]);
  rev = await write("BREAK");
  await spawn("broken");
  expect(await done(rev)).toMatchObject({ verdict: "unclear", why: "Script ended with exit code 3: the key was turned down" });
  await until("the person is asked", () => open().length === 1);
  expect(app.orchestrators.task(projectId, "broken").state).toBe("waiting");
}, 900_000);

test("a model that hangs is cut off, and what an ended Mindhead left behind is cleared and done again", async () => {
  app.assessments.answerMs = 3000;
  let rev = await write("HANG one");
  await spawn("hangs");
  expect(await done(rev)).toMatchObject({ verdict: "unclear", why: expect.stringContaining("didn't answer within") });
  await until("the containers are gone", async () => !(await mine()).length && !(await networks()).length);
  app.assessments.answerMs = 60_000;
  rev = await write("HANG two");
  await spawn("left");
  await until("its containers run", async () => { const all = await mine(); return all.length === 2 && all.every((c) => c.running); });
  const before = (await mine()).map((c) => c.name).sort();
  // It ends without a word to them.
  app.stop();
  await boot();
  app.assessments.answerMs = 3000;
  expect((await done(rev)).verdict).toBe("unclear");
  await until("all containers are gone", async () => !(await mine()).length && !(await networks()).length);
  expect(before).toHaveLength(2);
}, 900_000);
