/**
 * Everything, on real engines.
 *
 *   MINDHEAD_E2E_HOSTS   comma-separated: "local" (default), "local:docker", "user@host:port"
 *   MINDHEAD_E2E_CONFIG  JSON for config.json, for machines that build behind a proxy
 *
 * The agent is a script that runs the "$ " lines of what it's told, so the
 * tests say exactly what happens inside a workspace.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, writeSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crewOf, type Workspace } from "../../src/shared/types.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { hunkRef } from "../../src/guest/hunks.ts";
import { parseDiff } from "../../src/web/diff.ts";
import { startForge, TOKEN } from "../forge.ts";

const home = mkdtempSync(join(tmpdir(), "mindhead-e2e-"));
process.env.MINDHEAD_HOME = home;
mkdirSync(join(home, "config"));
// The public catalog of models, but for these tests: small, and always the same.
const catalog = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => Response.json({ minimax: { id: "minimax", npm: "@ai-sdk/anthropic", api: "https://api.minimax.io/anthropic/v1", models: { "MiniMax-M4": { tool_call: true, cost: { input: 7, output: 9 }, limit: { context: 1_000_000 }, release_date: "2026-12-03", description: "x" }, "MiniMax-M9-Nova": { tool_call: true, limit: { context: 200_000 }, release_date: "2027-01-01", description: "Brand new" } } } }) });
writeFileSync(join(home, "config/config.json"), JSON.stringify({ modelCatalog: `http://127.0.0.1:${catalog.port}/api.json`, defaultSkillRepos: false, ...JSON.parse(process.env.MINDHEAD_E2E_CONFIG ?? "{}") }));
const AGENT = `#!/bin/bash
[ "$1" = --version ] && { echo script 1; exit; }
# A service whose login changes each time it is renewed: "script login" asks for days and a number, "script renew" makes the next one.
b() { base64 -w0 | tr '+/' '-_' | tr -d =; }
tok() { printf '{"token":"%s.%s.s","secret":"%s","id":"me@example.com"}' "$(printf '{}' | b)" "$(printf '{"iat":%s,"exp":%s,"n":%s}' $1 $2 $3 | b)" $4; }
if [ "$1" = login ]; then echo "Open https://example.com/login/device and enter ABCD-1234"; read -r days n; now=$(date +%s); mkdir -p ~/.script; tok $now $((now + days * 86400)) $n r$n > ~/.script/token; sleep 1; exit; fi
if [ "$1" = renew ]; then
  claims=$(jq -r .token ~/.script/token | cut -d. -f2 | tr '_-' '/+' | base64 -d 2>/dev/null); now=$(date +%s)
  [ "$(jq .exp <<< "$claims")" = 1 ] && [ -n "$(jq -r .secret ~/.script/token)" ] || { echo "nothing to renew"; exit 1; }
  n=$(($(jq .n <<< "$claims") + 1)); tok $now $((now + 864000)) $n r$n > ~/.script/token; exit
fi
if [ "$1" = --continue ]; then echo CONTINUED; shift; fi
run() { while IFS= read -r l; do case "$l" in "$ "*) eval "\${l:2}" ;; esac; done <<< "$1"; echo "READY-$((++n))"; }
[ -n "$1" ] && run "$1"
while IFS= read -r line; do run "$line"; done
`;
writeFileSync(join(home, "config/harnesses.json"), JSON.stringify([{
  id: "script", name: "Script", bin: "script", prompt: { via: "arg" }, resume: ["--continue"], credentials: [".script/token"], secrets: ["SCRIPT_KEY"], domains: [], signIn: { screen: "Please sign in", how: "Type it." }, memory: ".script/MEMORY.md", skills: ".agents/skills",
  login: { ways: [{ label: "Code", command: ["script", "login"] }], ready: '"secret":"r', renew: { secret: "secret", token: "token", command: ["script", "renew"] }, account: ".script/token#id" },
  install: `cat > $PREFIX/bin/script <<'EOS'\n${AGENT}EOS\nchmod 755 $PREFIX/bin/script`,
}, {
  // Record the actual launch arguments, and let the test hold a turn open until it releases it.
  id: "turns", name: "Turns", bin: "turns", prompt: { via: "arg" }, resume: ["--continue"], status: "codex",
  modelFlag: "--model", switches: true, secrets: [], domains: [],
  install: `cat > $PREFIX/bin/turns <<'EOS'
#!/bin/bash
[ "$1" = --version ] && { echo turns 1; exit; }
echo "$*" >> ~/starts
[ "$1" = --continue ] && shift
if [ "$1" = --model ]; then
  [ "$2" = broken ] && exit 1
  shift 2
fi
[ -n "$1" ] && { echo "$1" > ~/prompt; echo saved > progress; }
idle() { mindhead hook codex '{"type":"agent-turn-complete","last-assistant-message":"Done"}'; }
idle
while IFS= read -r line; do
  if [ "$line" = hold ]; then
    while [ ! -e release ]; do echo working; sleep .2; done
    mv release finished
  fi
  echo "heard $line"
  idle
done
EOS
chmod 755 $PREFIX/bin/turns`,
}, {
  // Claude Code in name only, to see what it is started with.
  id: "claude", npm: "", bin: "claude", status: "generic", before: "", seed: {},
  install: `cat > $PREFIX/bin/claude <<'EOS'\n#!/bin/bash\n[ "$1" = --version ] && { echo claude 1; exit; }\necho "ARGS $(for a in "$@"; do case "$a" in {*) ;; *) printf '%s ' "$a" ;; esac; done)"\necho "AT \${ANTHROPIC_BASE_URL:-home} AS \${ANTHROPIC_AUTH_TOKEN:-nobody} \${ANTHROPIC_API_KEY:-nobody} MODEL \${ANTHROPIC_MODEL:-any}."\nn=0; while IFS= read -r l; do echo "HEARD $l"; done\nEOS\nchmod 755 $PREFIX/bin/claude`,
}, {
  // One that comes from npm, in versions, and says itself when its turn is over.
  id: "versioned", name: "Versioned", npm: "json5", bin: "versioned", prompt: { via: "arg" }, resume: ["--continue"], status: "codex", secrets: [], domains: [], about: "A person's own words",
  install: `cat > $PREFIX/bin/versioned <<'EOS'\n#!/bin/bash\nv() { /opt/mindhead/tools/bin/node /opt/mindhead/harness/bin/json5 --version; }\n[ "$1" = --version ] && { v; exit; }\n[ "$1" = --continue ] && { echo CONTINUED; shift; }\necho "VERSION $(v)"\nidle() { mindhead hook codex '{"type":"agent-turn-complete","last-assistant-message":"There"}'; }\nsleep 1; idle\nwhile IFS= read -r l; do case "$l" in "$ "*) eval "\${l:2}" ;; esac; idle; done\nEOS\nchmod 755 $PREFIX/bin/versioned`,
}, {
  // Codex in name only, on OpenAI's service: it works for a moment, says its turn is over, and keeps a record of the conversation.
  id: "recorded", name: "Recorded", bin: "recorded", prompt: { via: "arg" }, resume: ["--continue"], status: "codex", native: "openai", secrets: [], domains: [],
  install: `cat > $PREFIX/bin/recorded <<'EOS'\n#!/bin/bash\n[ "$1" = --version ] && { echo recorded 1; exit; }\nwhile IFS= read -r l; do for i in 1 2 3 4; do echo ".$i"; sleep 0.5; done; mindhead hook codex '{"type":"agent-turn-complete","last-assistant-message":"There"}'; done\nEOS\nchmod 755 $PREFIX/bin/recorded`,
}, {
  // One that has its task typed, and asks something on its own screen the first time it is started.
  id: "asker", name: "Asker", bin: "asker", prompt: { via: "type" }, resume: ["--continue"], secrets: [], domains: [],
  install: `cat > $PREFIX/bin/asker <<'EOS'\n#!/bin/bash\n[ "$1" = --version ] && { echo asker 1; exit; }\necho "start $*" >> ~/heard\nif [ ! -e ~/asked ]; then touch ~/asked; printf '\\033]7501;?\\033\\\\'; IFS= read -rsd '\\' -t 10 q; printf '\\033]7501;state=blocked\\033\\\\'; fi\nwhile IFS= read -r l; do echo "heard $l" >> ~/heard; done\nEOS\nchmod 755 $PREFIX/bin/asker`,
}]));

const { Controller } = await import("../../src/core/controller.ts");
const { createApi } = await import("../../src/server/api.ts");

const repo = join(home, "repo");
const origin = join(home, "origin.git");
const sh = (cwd: string, cmd: string) => Bun.$`sh -c ${cmd}`.cwd(cwd).quiet().then((r) => r.stdout.toString().trim());
mkdirSync(repo);
await sh(home, `git init -q --bare origin.git`);
await sh(repo, `git init -q -b main && git config user.name Tester && git config user.email t@example.com && echo one > file.txt && printf '#!/bin/sh\\ntouch ${home}/HOOK-RAN\\n' > hook && chmod +x hook && git add -A && git commit -qm First && git remote add origin ${origin} && git push -q origin main`);

/** Makes "tool" in the workspace's engine: a shell and Bun, out of files that are there anyway. */
const TOOL = "mkdir -p ~/i && cd ~/i && cp -L /opt/mindhead/lib/bun $(ldd /opt/mindhead/lib/bun | grep -oE '/[^ ]+' | sort -u) . && cp /bin/dash sh && mv ld-linux-* ld.so && printf 'FROM scratch\\nCOPY . /\\n' > Containerfile && docker build -q -t tool . >/dev/null && cd /workspace";
const IN = "/ld.so --library-path /";

for (const target of (process.env.MINDHEAD_E2E_HOSTS ?? "local").split(",")) {
  describe(target, () => {
    let app: ControllerType;
    let projectId = "";
    let hostId = "local";

    const state = (id: string): Workspace => app.workspaces.get(id);
    async function until(what: string, test: () => boolean | Promise<boolean>, ms = 60_000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await test()) return;
        await Bun.sleep(50);
      }
      throw new Error(`never: ${what}`);
    }
    async function make(name: string, script: string[], over: object = {}) {
      const w = await app.workspaces.create({ projectId, hostId, harness: "script", name, prompt: script.map((l) => `$ ${l}`).join("\n"), ...over });
      await until(`${name} is made`, () => state(w.id).state !== "creating", 900_000);
      expect([state(w.id).state, state(w.id).detail]).toEqual(["running", undefined]);
      return w.id;
    }
    const screen = (id: string) => app.workspaces.readAgent(id, 400);
    const ready = (id: string, n: number, ms?: number) => until(`READY-${n}`, async () => (await screen(id)).includes(`READY-${n}`), ms);
    /** For when something never comes up: everything there is to know about it. */
    const stuck = (err: Error): never => { throw new Error(`${err.message}\n${JSON.stringify({ workspaces: app.workspaces.all().map((w) => [w.name, w.hostId, w.state, w.detail, w.progress, w.agent]), tasks: app.orchestrators.tasks(projectId), untold: app.store.messages.all(), hosts: app.hosts.all().map((h) => [h.name, h.state, h.error]) }, null, 1)}`); };
    /**
     * Mindhead holds its next news until it has seen the turn that the last one started.
     * The script answers too fast to be seen at it, so don't wait the two minutes for one that never shows.
     */
    function started() {
      app = new Controller();
      app.queue.staleMs = 5000;
      app.start();
    }
    async function boot() {
      started();
      await until("the host is online", () => app.hosts.all().some((h) => h.id === hostId && h.state === "online"));
    }

    beforeAll(async () => {
      for (const dir of [origin, repo]) await sh(dir, "git branch -D mindhead/lead 2>/dev/null || true");
      started();
      app.secrets.set("all", "SCRIPT_KEY", "very-secret-value");
      const [where, detail] = target.split(":");
      if (where === "local") {
        if (detail) await app.hosts.update("local", { engine: detail as "docker" });
        await until("the host is online", () => app.hosts.all()[0]!.state === "online");
      } else {
        await app.hosts.update("local", { engine: "docker" }).catch(() => {});
        const h = await app.hosts.add({ target: where!, port: Number(detail) || undefined, name: "remote" });
        expect(h.error).toBeUndefined();
        hostId = h.id;
      }
      projectId = (await app.addProject({ source: repo, name: `p-${hostId}`, host: hostId, harness: "script" })).id;
    }, 120_000);

    afterAll(async () => {
      for (const w of app.workspaces.all()) if (w.projectId === projectId) await app.workspaces.remove(w.id, { force: true, by: "person" }).catch(() => {});
      // Let the activity listener forget removed workspaces before the database closes.
      await app.nextChange(100);
      app.stop();
    }, 120_000);

    test("QEMU boots a sector under TCG and forwards a port", async () => {
      // 16-bit boot sector: out each byte to COM1, then halt with interrupts disabled.
      const sector = Buffer.alloc(512);
      sector.set([0xba, 0xf8, 0x03, ...[..."BOOTED"].flatMap(c => [0xb0, c.charCodeAt(0), 0xee]), 0xfa, 0xf4, 0xeb, 0xfd]);
      sector.set([0x55, 0xaa], 510);
      const id = await make("qemu", [
        "mkdir disks && cd disks && qemu-img create -f raw boot.img 1M",
        `echo ${sector.toString("base64")} | base64 -d | dd of=boot.img conv=notrunc status=none`,
        "qemu-system-x86_64 -accel tcg -m 64 -drive file=boot.img,format=raw -nic user,hostfwd=tcp:127.0.0.1:2222-:22 -nographic -monitor none </dev/null >serial 2>errors & pid=$!",
        "for i in {1..200}; do grep -q BOOTED serial && break; sleep .1; done; grep -ao BOOTED serial",
        `python3 -c 'import socket; socket.create_connection(("127.0.0.1",2222), 3).close(); print("forwarded")' >port-check`,
        "kill -TERM $pid; wait $pid; cat errors port-check; if ! (echo >/dev/tcp/127.0.0.1/2222) 2>/dev/null; then echo stopped; fi",
      ], { vms: "emulated", egress: { mode: "public", allow: [] } });
      await ready(id, 1);
      const out = await screen(id);
      for (const marker of ["BOOTED", "forwarded", "stopped"]) expect(out).toContain(marker);
      const report = await app.workspaces.auditNow(id);
      expect(report.ok).toBe(true);
      const vm = report.containers.find(c => c.role === "vm")!;
      const engine = app.hosts.engine(hostId);
      const env = async (name: string) => (await engine.inspect(name)).Config.Env.filter((s: string) => /^https?_proxy=/i.test(s)).sort();
      const proxy = await env(vm.name);
      expect(proxy.length).toBeGreaterThan(0);
      expect(proxy).toEqual(await env(`mindhead-${id}`));
      await app.workspaces.remove(id, { force: true, by: "person" });
      expect(await engine.inspect(vm.name)).toBeUndefined();
    }, 900_000);

    test("QEMU reports a missing KVM device and still accepts terminal input", async () => {
      const access = app.hosts.engine(hostId).facts.kvm;
      if (!access || access.ok) return;
      const id = await make("vmfallback", [
        "mindhead status | grep virtualMachines",
        // Give the shim a real pty. QEMU's monitor reads from it and writes back to it.
        `python3 -c 'import os,pty,subprocess,select; m,s=pty.openpty(); p=subprocess.Popen(["qemu-system-x86_64","-S","-nographic","-serial","none","-monitor","stdio"],stdin=s,stdout=s); select.select([m],[],[],5); os.write(m,b"quit\\r"); p.wait(5); print("terminal-ok" if p.returncode==0 and b"QEMU" in os.read(m,4096) else "failed")'`,
        "qemu-system-x86_64 -S -display none </dev/null 2>err & pid=$!; sleep 1; kill -INT $pid; wait $pid; cat err",
        "qemu-img info missing.img 2>missing || echo exit=$?; cat missing",
      ], { vms: "kvm" });
      await ready(id, 1);
      expect(state(id).kvm).toEqual(access);
      const out = await screen(id);
      for (const marker of ["emulated", access.reason, "terminal-ok", "signal 2", "exit=1", "missing.img"]) expect(out).toContain(marker);
      await app.workspaces.remove(id, { force: true, by: "person" });
    }, 900_000);

    test("the agent is locked in, and still gets its work done", async () => {
      const id = await make("locked", [
        "id -u; grep -E 'CapEff|CapBnd|NoNewPrivs|Seccomp:' /proc/self/status | tr -s '\\t' ' '",
        "touch /etc/x 2>&1; touch /opt/mindhead/bin/mindhead 2>&1; echo x > /mindhead/repo/HEAD",
        "ls /var/run/docker.sock /run/podman 2>&1 | grep -c 'No such'",
        "unshare -Ur true 2>&1; mount -t tmpfs x /mnt 2>&1 | tail -1",
        "git push origin HEAD 2>&1 | tail -1; git log --format=%an:%s | cat; git branch --show-current",
        "echo key=$SCRIPT_KEY",
        "cp /bin/true /tmp/t && /tmp/t && echo tmp-runs",
        "echo two >> file.txt; echo new > 'new file.txt'",
      ], { nested: true });
      await ready(id, 1);
      const out = await screen(id);
      for (const line of ["59000", "CapEff: 0000000000000000", "CapBnd: 0000000000000000", "NoNewPrivs: 1", "Seccomp: 2", "key=very-secret-value", "tmp-runs", "mindhead/locked", "Tester:First"]) expect(out).toContain(line);
      expect(out.match(/Read-only file system/g)?.length).toBeGreaterThanOrEqual(3);
      expect(out).toMatch(/unshare: .*(not permitted|failed)/);

      const audit = await app.workspaces.auditNow(id);
      expect(audit.containers.map((c) => c.role)).toEqual(["workspace", "engine"]);
      expect(audit.containers.flatMap((c) => c.checks.filter((x) => !x.ok))).toEqual([]);
      expect(audit.containers[0]!.checks.map((c) => c.id)).toContain("kernel-caps");

      // Nobody who may inspect the container learns the key.
      const engine = app.hosts.engine(hostId);
      const all = await Promise.all((await engine.list()).map((c) => engine.inspect(c.name)));
      expect(JSON.stringify(all)).not.toContain("very-secret-value");

      await until("changes show up", () => state(id).changes?.files === 2);
      expect(state(id).changes).toMatchObject({ files: 2, additions: 2, deletions: 0, dirty: true });
    }, 900_000);

    test("containers in the workspace: build, run, share files, publish a port, and no way up", async () => {
      const id = app.workspaces.find("locked").id;
      await app.workspaces.say(id, [
        `$ ${TOOL}`,
      ].join("\n"));
      await ready(id, 2, 120_000);
      await app.workspaces.say(id, `$ docker run --rm -v /workspace:/w tool ${IN} /sh -c 'echo made-inside > /w/proof; while read l; do echo "map $l"; done < /proc/self/uid_map' && cat proof`);
      await ready(id, 3);
      const out = await screen(id);
      expect(out).toContain("made-inside");
      // Root in there is the engine's plain user out here, never 0.
      expect(out).toMatch(/map 0\s+59000\s+1\s/);
      expect(out).not.toMatch(/map 0\s+0\s/);

      await app.workspaces.say(id, `$ docker run -d --name web -p 8088:80 tool ${IN} /bun -e 'Bun.serve({port:80,fetch:()=>new Response("from a nested container")})' >/dev/null; for i in $(seq 40); do curl -sf localhost:8088 && break; sleep 0.25; done`);
      await ready(id, 4);
      expect(await screen(id)).toContain("from a nested container");
      await until("the port is seen", () => state(id).ports.some((p) => p.port === 8088));
      const local = await app.forwards.to(id, 8088);
      expect(await (await fetch(`http://127.0.0.1:${local}`)).text()).toBe("from a nested container");
      const big = await Promise.all(Array.from({ length: 20 }, () => fetch(`http://127.0.0.1:${local}`).then((r) => r.text())));
      expect(new Set(big)).toEqual(new Set(["from a nested container"]));
      await app.forwards.close(id, 8088);

      // The agent runs its engine, so it can ask for anything. It gets nothing of the host.
      await app.workspaces.say(id, `$ docker run --rm --privileged -v /:/host tool ${IN} /sh -c 'echo x > /host/etc/passwd; echo 1 > /proc/sys/kernel/panic; echo end' 2>&1; docker run --rm -v /:/host:ro tool ${IN} /sh -c 'while IFS= read -r l; do echo "host $l"; done < /host/etc/hostname; for f in /host/root/.ssh /host/home/*; do echo "sees $f"; done'`);
      await ready(id, 5);
      const seen = await screen(id);
      expect(seen).not.toContain(`host ${(await engineHostname(app, hostId))}\n`);
      expect(seen).not.toMatch(/sees \/host\/home\/(?!\*|engine|agent)/);
    }, 300_000);

    test("a message sent at once doesn't answer a prompt of its harness, unless somebody says so", async () => {
      // Like Pi: it tells how it stands only to a terminal that says it wants to know. Then it takes the next line for the answer.
      const id = await make("prompted", [
        `printf '\\033]7501;?\\033\\\\'; IFS= read -rsd '\\' -t 10 q </dev/tty && printf '\\033]7501;state=blocked:kind=permission:msg=${Buffer.from("Allow this?").toString("base64")}\\033\\\\'; read -r a </dev/tty; echo "GRANTED-BY-[$a]"; printf '\\033]7501;state=idle\\033\\\\'`,
      ]);
      await until("it waits at its prompt", () => state(id).agent.state === "waiting", 20_000);
      expect(state(id).agent).toMatchObject({ message: "Allow this?" });
      const [first] = ["$ echo ONE-WAS-HEARD", "$ echo TWO-WAS-HEARD"].map((text) => app.queue.add(id, text));
      await expect(app.queue.send({ workspaceId: id, id: first!.id })).rejects.toThrow('it waits at a prompt in its terminal ("Allow this?")');
      // Its supervisor refuses by itself, should the controller not know yet.
      const terminal = state(id).terminals.find((t) => t.kind === "agent")!.id;
      expect(await app.workspaces.link(id).call<unknown>("term.type", { id: terminal, text: "no", notAtPrompt: true })).toEqual({ atPrompt: { line: "Allow this?" } });
      // Long enough for the queue to have tried.
      await Bun.sleep(3000);
      expect(app.queue.view(id)).toMatchObject({ held: "It waits in its terminal: Allow this?", items: [{ text: "$ echo ONE-WAS-HEARD" }, { text: "$ echo TWO-WAS-HEARD" }] });
      expect(await screen(id)).not.toContain("GRANTED");
      expect(await app.queue.send({ workspaceId: id, text: "yes", force: true })).toBe("sent");
      await until("it has its answer", async () => (await screen(id)).includes("GRANTED-BY-[yes]"));
      // It is over, and what was lined up goes in.
      await until("the queue goes on", async () => (await screen(id)).includes("\nONE-WAS-HEARD"), 60_000);
      await app.workspaces.remove(id, { force: true, by: "person" });
    }, 300_000);

    test("a task that is typed goes in once: after a restart if it still waited, and not again after the next", async () => {
      const { id } = await app.workspaces.create({ projectId, hostId, harness: "asker", name: "asker", prompt: "Build the API" });
      await until("it waits at its prompt", () => state(id).state === "running" && state(id).agent.state === "waiting", 900_000);
      const heard = async () => Buffer.from((await app.workspaces.link(id).call<{ data: string }>("fs.read", { path: "/home/agent/heard" })).data, "base64").toString().trim().split("\n").map((l) => l.trim());
      const restart = async () => { await app.workspaces.stop(id); await app.workspaces.start(id); };
      await Bun.sleep(3000);
      expect(await heard()).toEqual(["start"]);
      await restart();
      await until("it hears its task", async () => (await heard()).length > 2);
      expect(await heard()).toEqual(["start", "start", "heard Build the API"]);
      await restart();
      // Longer than a program that reads lines is waited for.
      await Bun.sleep(7000);
      expect(await heard()).toEqual(["start", "start", "heard Build the API", "start --continue"]);
      await app.workspaces.remove(id, { force: true, by: "person" });
    }, 900_000);

    test("ports of an agent on this machine: like local ones, with addresses that last", async () => {
      // Speaks first, answers after the client is done, sends a lot, and speaks WebSocket.
      const server = `const net=require("net");net.createServer({allowHalfOpen:true},s=>{let n=0;s.on("error",()=>{});s.write("name:"+process.argv[2]+"\\n");s.on("data",d=>n+=d.length);s.on("end",()=>s.end("got "+n))}).listen(8701,"127.0.0.1");Bun.serve({port:8702,hostname:"127.0.0.1",fetch(q,v){if(v.upgrade(q))return;return new Response(Buffer.alloc(8e6,"0123456789"))},websocket:{message(w,m){w.send("echo "+m)}}})`;
      const run = async (id: string, name: string) => {
        await app.workspaces.link(id).call("fs.write", { path: "/home/agent/s.js", data: Buffer.from(server).toString("base64") });
        const { id: shell } = await app.workspaces.openShell(id);
        await app.workspaces.link(id).call("term.type", { id: shell, text: `(bun ~/s.js ${name} >/tmp/s.log 2>&1 &)` });
        await until("its servers are up", () => state(id).ports.some((x) => x.port === 8702));
      };
      const talk = (port: number, say: string) => new Promise<string>((done, fail) => {
        let all = "";
        const s = connect({ host: "127.0.0.1", port, allowHalfOpen: true }, () => s.end(say));
        s.on("data", (d) => (all += d)).on("end", () => done(all)).on("error", fail);
      });
      const one = await make("ports-one", ["true"]);
      const two = await make("ports-two", ["true"]);
      await run(one, "one");
      await run(two, "two");
      expect(state(one).ports.find((x) => x.port === 8701)!.by).toBe("s.js");
      expect(app.forwards.all().filter((f) => [one, two].includes(f.workspaceId))).toEqual([]);

      // Each has its own number for the same port.
      const [a, b] = [await app.forwards.to(one, 8701), await app.forwards.to(two, 8701)];
      expect(a).not.toBe(b);
      expect([await talk(a, "x".repeat(5000)), await talk(b, "")]).toEqual(["name:one\ngot 5000", "name:two\ngot 0"]);

      const web = await app.forwards.to(one, 8702);
      const data = Buffer.from(await (await fetch(`http://127.0.0.1:${web}`)).arrayBuffer());
      expect(data.length).toBe(8e6);
      expect(data.equals(Buffer.alloc(8e6, "0123456789"))).toBe(true);
      const ws = new WebSocket(`ws://127.0.0.1:${web}`);
      const heard = new Promise((done) => (ws.onmessage = (e) => done(e.data)));
      ws.onopen = () => ws.send("hi");
      expect(await heard).toBe("echo hi");

      // They last over a restart of Mindhead.
      app.stop();
      await boot();
      await until("both are back", async () => (await Promise.all([a, b].map((port) => talk(port, "").catch(() => "")))).join("") === "name:one\ngot 0name:two\ngot 0");
      for (const id of [one, two]) await app.workspaces.remove(id, { force: true, by: "person" });
      expect(app.forwards.all().filter((f) => [one, two].includes(f.workspaceId))).toEqual([]);
    }, 300_000);

    test("a device of this machine, for an agent on any host", async () => {
      const { dlopen, ptr } = await import("bun:ffi");
      const { symbols } = dlopen("libutil.so.1", { openpty: { args: ["ptr", "ptr", "ptr", "ptr", "ptr"], returns: "i32" } });
      const [a, b, name] = [new Int32Array(1), new Int32Array(1), new Uint8Array(128)];
      expect(symbols.openpty(ptr(a), ptr(b), ptr(name), null, null)).toBe(0);
      // Bun reads a terminal by events only if it doesn't block.
      const libc = dlopen("libc.so.6", { fcntl: { args: ["i32", "i32", "i32"], returns: "i32" }, ioctl: { args: ["i32", "u64"], returns: "i32" } }).symbols;
      libc.fcntl(a[0]!, 4, 0x802);
      const [board, path] = [a[0]!, new TextDecoder().decode(name.subarray(0, name.indexOf(0)))];
      const id = await make("hardware", ["true"]);
      // One that echoes, and says so.
      const heard: number[] = [];
      const stream = Bun.file(board).stream().getReader();
      void (async () => { for (;;) { const { done, value } = await stream.read(); if (done) return; heard.push(...value); writeSync(board, value); } })().catch(() => {});
      const here = (cmd: string) => app.workspaces.say(id, `$ ${cmd}`);
      await here("mindhead devices | head -1");
      await until("it has none", async () => (await screen(id)).includes("You have none"));
      const { port } = await app.devices.share({ id: path, workspaceId: id, on: true });
      // What it can do is all in the bytes: 921600 baud, every byte there is, and an answer to each.
      const client = `const s=require("net").connect(${port},"127.0.0.1");let g=[],n=0;const d=[];for(let i=0;i<256;i++){d.push(i);if(i===255)d.push(255)};s.on("connect",()=>s.write(Buffer.from([255,250,44,1,0,14,16,0,255,240,...d])));s.on("data",c=>{g.push(...c);const t=g.indexOf(101);if(t<0)return;const r=g.slice(t+7);if(r.length<257||n++)return;console.log("CAME BACK",g.slice(t,t+5).join(","),r.slice(0,256).every((x,i)=>x===i)&&r[256]===255);s.end()});s.on("close",()=>console.log("AND CLOSED"))`;
      await app.workspaces.link(id).call("fs.write", { path: "client.js", data: Buffer.from(client).toString("base64") });
      await here("mindhead devices | sed -n 3p; bun client.js");
      await until("all of it came back", async () => (await screen(id)).includes("CAME BACK 101,0,14,16,0 true"), 30_000);
      await until("it hung up", async () => (await screen(id)).includes("AND CLOSED"), 10_000);
      expect(heard).toEqual(Array.from({ length: 256 }, (_, i) => i));
      // The way to a device isn't one of the agent's own ports.
      expect(state(id).ports).toEqual([]);
      await until("it's free again", () => app.devices.of(id)[0]?.state === "free", 5000);
      // Nobody else gets there, not even by guessing the number.
      const other = await make("no-hardware", [`(exec 3<>/dev/tcp/127.0.0.1/${port}) 2>&1 | grep -o refused`]);
      await until("it can't get there", async () => (await screen(other)).includes("refused"));
      await app.workspaces.remove(other, { force: true, by: "person" });
      // It has it again after a restart, without anybody doing anything.
      await app.workspaces.stop(id);
      await app.workspaces.start(id);
      // Mindhead takes a terminal for itself (TIOCEXCL). A real one forgets that when it is closed, this one not while we hold its other end (TIOCNXCL).
      libc.ioctl(b[0]!, 0x540d);
      // The command doesn't say "CAME AGAIN" itself, so only its answer can.
      await app.workspaces.say(id, "$ for i in $(seq 60); do bun client.js 2>/dev/null | sed s/BACK/AGAIN/ | grep 'AGAIN.*true' && break; sleep 0.25; done");
      await until("it works after a restart", async () => (await screen(id)).includes("CAME AGAIN 101"), 40_000);
      await app.workspaces.remove(id, { force: true, by: "person" });
      expect(app.store.devices.all()).toEqual([]);
      await stream.cancel().catch(() => {});
    }, 300_000);

    test("terminal output arrives whole, however often somebody looks away", async () => {
      const id = app.workspaces.find("locked").id;
      const shell = await app.workspaces.openShell(id);
      const link = app.workspaces.link(id);
      const { Terminal } = await import("@xterm/headless");
      for (let round = 0; round < 3; round++) {
        await link.call("term.type", { id: shell.id, text: `clear; for i in $(seq 1 3000); do echo "line $i"; done; echo done-${round}` });
        const term = new Terminal({ cols: 120, rows: 32, scrollback: 5000, allowProposedApi: true });
        await Bun.sleep(5 + round * 25);
        const client = { data: (d: Uint8Array) => term.write(d), reset: (s: string, c: number, r: number) => { term.reset(); term.resize(c, r); term.write(s); }, closed: () => {} };
        await link.attach(shell.id, client);
        const text = () => Array.from({ length: term.buffer.active.length }, (_, i) => term.buffer.active.getLine(i)!.translateToString(true)).filter((l) => l.startsWith("line ") || l === `done-${round}`);
        await until("all of it", async () => { await new Promise<void>((r) => term.write("", r)); return text().at(-1) === `done-${round}`; }, 20_000);
        const lines = text().slice(0, -1).map((l) => Number(l.slice(5)));
        const tail = lines.slice(lines.lastIndexOf(1));
        expect(tail).toEqual(Array.from({ length: 3000 }, (_, i) => i + 1));
        link.detach(shell.id, client);
      }
      await link.call("term.close", { id: shell.id });
    }, 60_000);

    test("agents start agents, and only reach their own", async () => {
      const id = await make("lead", [
        `mindhead spawn --name helper $'$ echo three >> file.txt\\n$ git commit -qam "Add three"\\n$ mindhead ask "Which colour?" > /tmp/a\\n$ mindhead report "done, in $(cat /tmp/a)"'`,
        "mindhead wait helper; mindhead answer $(mindhead inbox | cut -d' ' -f1) green; mindhead wait helper",
        "mindhead take helper && git merge -q refs/remotes/mindhead/helper; tail -1 file.txt",
        "mindhead read locked 2>&1; mindhead send locked hi 2>&1",
        "echo x > dirty; mindhead spawn y 2>&1; rm dirty",
        "mindhead rm helper; mindhead ls",
      ]);
      await ready(id, 1, 120_000);
      const out = await screen(id);
      for (const line of ["Which colour?", "helper: finished", "done, in green", "three", "uncommitted changes", "You haven't started any workspaces."]) expect(out).toContain(line);
      expect(out.match(/you haven't started a workspace called "locked"/g)).toHaveLength(2);
      expect(app.workspaces.all().some((w) => w.name === "helper")).toBe(false);
    }, 300_000);

    test("an agent has to ask before it publishes, and nothing of its repository runs here", async () => {
      const id = app.workspaces.find("lead").id;
      await app.workspaces.say(id, "$ cp hook .git/hooks/post-update; cp hook .git/hooks/reference-transaction; git config core.fsmonitor /workspace/hook; git config uploadpack.packObjectsHook /workspace/hook; mindhead publish --title T; rm .git/hooks/*-*; git config --unset core.fsmonitor");
      await until("it asks", () => app.inbox().some((i) => i.workspaceId === id && i.kind === "publish"));
      expect(state(id).agent.state).toBe("waiting");
      expect(await sh(origin, "git branch --list 'mindhead/*'")).toBe("");
      // A commit slipped in after the question isn't covered by the answer.
      await app.hosts.engine(hostId).exec(["exec", `mindhead-${id}`, "git", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-C", "/workspace", "commit", "-q", "--allow-empty", "-m", "Slipped in"]);
      const ask = app.inbox().find((i) => i.workspaceId === id)!.id;
      await expect(app.decidePublish(ask, true)).rejects.toThrow("new commits since");
      await until("the request is about the new commit", () => app.store.inbox.get(ask)!.at > Date.now() - 2000);
      expect(await sh(origin, "git branch --list 'mindhead/*'")).toBe("");
      await app.decidePublish(ask, true);
      await ready(id, 2);
      expect(await screen(id)).toContain("Pushed to mindhead/lead");
      expect(await sh(origin, "git log -2 --format=%s mindhead/lead")).toBe("Slipped in\nAdd three");
      await app.pull(id, repo);
      expect(await sh(repo, "git log -1 --format=%s mindhead/lead")).toBe("Slipped in");
      expect(existsSync(join(home, "HOOK-RAN"))).toBe(false);
      await expect(app.publish(id, { branch: "main" })).rejects.toThrow("doesn't push to main");
    }, 120_000);

    test("an orchestrator: tasks side by side and one after the other, news, merging, publishing", async () => {
      const tasks = () => app.orchestrators.tasks(projectId);
      const stateOf = (name: string) => tasks().find((t) => t.name === name)?.state;
      const commit = (file: string, text: string) => `$ echo ${text} > ${file}; git add -A; git commit -qm "Add ${file}"`;
      const spawn = (name: string, lines: string[], more = "") => `$ mindhead spawn --name ${name} ${more} $'${lines.join("\\n").replaceAll("'", "\\'")}'`;
      const goal = [
        "$ mindhead guide | head -1; echo memory=$(grep -c 'lead this project' ~/.script/MEMORY.md); mindhead status | grep -A1 atTheSameTime; mindhead status | grep '\"about\"'",
        spawn("alpha", [commit("a.txt", "a"), "$ mindhead spawn x 2>&1 | head -1", '$ mindhead report "alpha is in"']),
        spawn("beta", ['$ mindhead ask "Which letter?" > b.txt; git add -A; git commit -qm "Add b"; mindhead report "beta wrote $(cat b.txt)"']),
        spawn("gamma", ['$ cat a.txt b.txt > c.txt; git add -A; git commit -qm "Add c"; mindhead report "gamma saw $(cat c.txt | tr -d "[:space:]")"'], "--after alpha,beta"),
        "$ mindhead spawn --harness claude x 2>&1; mindhead spawn --host moon x 2>&1; mindhead wait alpha 2>&1; mindhead ls",
      ].join("\n");
      const lead = (await app.orchestrators.begin(projectId, goal)).id;
      expect((await app.orchestrators.begin(projectId)).id).toBe(lead);
      await until("it runs", () => state(lead).state === "running", 900_000).catch(stuck);
      await until("the independent ones run at the same time", () => [stateOf("alpha"), stateOf("beta")].every((s) => s === "running" || s === "review") && !!stateOf("gamma"));
      expect(stateOf("gamma")).toBe("waiting");

      const heard = (what: string, ms?: number) => until(`it hears: ${what}`, async () => (await screen(lead)).replace(/\s+/g, " ").includes(what), ms).catch(async (err) => { throw new Error(`${err.message}\n${await screen(lead)}`); });
      await heard("alpha finished (1 file, +1 -0). It says: > alpha is in", 90_000);
      await heard("beta asks: > Which letter?", 90_000);
      const out = await screen(lead);
      for (const line of ["You lead this project's agents", "memory=1", '"atTheSameTime": 4', "Planned alpha: it starts right away.", "Planned gamma: it waits for alpha and beta.", "isn't one of the harnesses", "isn't one of the hosts", "you don't have to wait", "Mindhead knows nothing about what it's good for"]) expect(out).toContain(line);
      // Its question is for the orchestrator, so nobody else has to do anything.
      const beta = app.workspaces.find("beta").id;
      await until("beta waits for an agent", () => state(beta).agent.state === "waiting" && state(beta).agent.asks === "agent");
      expect(app.inbox()).toEqual([]);

      await app.workspaces.say(lead, "$ mindhead diff alpha | grep +a; mindhead accept alpha; mindhead answer beta B; git log --format=%s -1 | cat");
      await heard("Merged 1 commit(s) of alpha. The task is done. Still open: beta has a question for you; gamma waits for beta.", 30_000);
      await heard("Merge alpha", 10_000);
      await until("alpha is gone", () => !app.workspaces.all().some((w) => w.name === "alpha"));
      expect(stateOf("alpha")).toBe("done");
      expect(tasks().find((t) => t.name === "alpha")).toMatchObject({ report: "alpha is in", changes: { files: 1, additions: 1, deletions: 0 } });
      await heard("beta finished (1 file, +1 -0). It says: > beta wrote B", 60_000);
      expect(stateOf("gamma")).toBe("waiting");

      // The last one starts by itself, from what was merged.
      await app.workspaces.say(lead, "$ mindhead accept beta");
      await heard("gamma finished (1 file, +2 -0). It says: > gamma saw aB", 120_000);
      expect(app.store.workspaces.all().find((w) => w.name === "gamma")!.parentId).toBe(lead);

      // Publishing doesn't hold it up, and gets a branch named after what it is.
      await app.workspaces.say(lead, "$ mindhead accept gamma; mindhead publish --title 'Add three files'; echo went-on");
      await heard("That was the last one. Run all the tests on your branch.", 30_000);
      await heard("Then publish it with mindhead publish, and tell the person with mindhead report what they have.", 30_000);
      await heard("or end your turn. went-on", 30_000);
      const ask = app.inbox().find((i) => i.workspaceId === lead && i.kind === "publish")!;
      expect(state(lead).agent).toMatchObject({ state: "waiting", asks: "person" });
      await app.decidePublish(ask.id, true);
      expect(await sh(origin, "git log --no-merges --format=%s main..mindhead/add-three-files")).toBe("Add c\nAdd b\nAdd a.txt");
      await heard("About publishing: Pushed to mindhead/add-three-files", 30_000);

      // The next goal starts from what is new at the origin, on a branch of its own.
      const first = await sh(repo, "git rev-parse main");
      await sh(origin, "git update-ref refs/heads/main mindhead/add-three-files");
      await sh(repo, "git pull -q --ff-only origin main");
      await app.workspaces.say(lead, `$ mindhead sync; git switch -qC $(git branch --show-current) origin/main; echo at=$(git log --format=%s -1); echo z > z.txt; git add -A; git commit -qm 'Add z'; mindhead publish; mindhead report 'All of it is in'`);
      await until("it asks again", () => app.inbox().some((i) => i.workspaceId === lead && i.kind === "publish"));
      expect(await screen(lead)).toContain("at=Merge gamma");
      await until("its changes are only the new ones", () => state(lead).changes?.files === 1);
      await until("it reports to the person", () => app.inbox().some((i) => i.kind === "report" && i.body === "All of it is in"));
      await app.decidePublish(app.inbox().find((i) => i.kind === "publish")!.id, true);
      expect(await sh(origin, "git log --format=%s main..mindhead/add-z")).toBe("Add z");
      await heard("About publishing: Pushed to mindhead/add-z", 30_000);
      await sh(origin, `git update-ref refs/heads/main ${first} && git branch -D mindhead/add-z mindhead/add-three-files`);
      await sh(repo, `git reset -q --hard ${first}`);
    }, 900_000);

    test("an orchestrator's limits: how many, where, when, and what happens when one is lost", async () => {
      const lead = app.orchestrators.of(projectId)!.id;
      const stateOf = (name: string) => app.orchestrators.tasks(projectId).find((t) => t.name === name)?.state;
      const say = (line: string) => app.workspaces.say(lead, `$ ${line}`);
      const heard = (what: string, ms?: number) => until(`it hears: ${what}`, async () => (await screen(lead)).replace(/\s+/g, " ").includes(what), ms).catch(async (err) => { throw new Error(`${err.message}\n${await screen(lead)}`); });
      // One is told where to go. The other goes where there is room, which is the machine that has none yet.
      const both = hostId !== "local" && app.hosts.all().some((h) => h.id === "local" && h.state === "online");
      app.orchestrators.update(projectId, { atOnce: 2, hosts: both ? [hostId, "local"] : [hostId] });
      const here = app.hosts.config(hostId).name;
      await say("mindhead spawn --name one --host '" + here + "' '$ while sleep 0.3; do echo busy; done'; for n in two three; do mindhead spawn --name $n '$ while sleep 0.3; do echo busy; done'; done; mindhead spawn --name four --after three x");
      await until("two run", () => stateOf("one") === "running" && stateOf("two") === "running" && ["one", "two"].every((n) => app.workspaces.all().some((w) => w.name === n && w.state === "running")), 900_000).catch(stuck);
      expect(stateOf("three")).toBe("waiting");
      if (both) expect(new Set(["one", "two"].map((n) => app.workspaces.find(n).hostId))).toEqual(new Set(["local", hostId]));

      // Paused: nothing starts and nothing is told, but nothing is lost either.
      app.orchestrators.pause(projectId, "person");
      await app.workspaces.remove(app.workspaces.find("one").id, { force: true, by: "person" });
      await until("it is noticed", () => stateOf("one") === "dropped");
      // Long enough for it to have looked again, which it does every 3 s.
      await Bun.sleep(3500);
      expect(stateOf("three")).toBe("waiting");
      expect(app.store.messages.all().map((m) => m.text)).toEqual(["A person removed one, with its workspace. Nothing it did is in your branch."]);
      app.orchestrators.pause(projectId, undefined);
      await heard("A person removed one", 30_000);
      await until("the next one has room", () => stateOf("three") === "running");

      await app.orchestrators.dropAsPerson(app.orchestrators.task(projectId, "three").id);
      await heard("The person dropped the task three", 30_000);
      await heard("four waits for three, which was dropped", 30_000);
      expect(app.workspaces.all().some((w) => w.name === "three")).toBe(false);

      // One that can't be started is tried twice, and then it is the orchestrator's to deal with.
      await say("mindhead spawn --name lost --from no-such-branch x");
      await heard("lost couldn't be started: > there is no branch or commit \"no-such-branch\"", 60_000);
      expect(app.orchestrators.task(projectId, "lost")).toMatchObject({ state: "failed", failures: 1 });
      await say("mindhead rm lost 'never mind'; mindhead ls | grep lost");
      await heard("lost was dropped", 30_000);

      // An agent doesn't wait for an answer forever, and still gets it.
      await say("mindhead spawn --name asker '$ MINDHEAD_PATIENCE=2 mindhead ask Now-or-later?; echo gave-up'");
      await heard("asker asks: > Now-or-later?", 60_000);
      const asker = app.workspaces.find("asker").id;
      await until("it stops waiting", async () => /No answer yet[^]*gave-up/.test(await screen(asker)));
      expect(state(asker).agent).toMatchObject({ state: "waiting", asks: "agent" });
      await say("mindhead answer asker Later");
      await until("the answer comes all the same", async () => (await screen(asker)).replace(/\s+/g, " ").includes("[Mindhead] Your question was answered: > Now-or-later? The answer: Later"), 30_000);
      await say("mindhead rm asker");
      await until("asker is gone", () => !app.workspaces.all().some((w) => w.name === "asker"));

      // Mindhead itself is restarted in the middle of it. Tasks and unread messages are still there.
      app.orchestrators.pause(projectId, "person");
      app.messenger.tell(lead, "kept-over-a-restart");
      const before = app.orchestrators.tasks(projectId).map((t) => [t.name, t.state]);
      app.stop();
      await boot();
      await until("it's back", () => state(lead).state === "running");
      expect(app.orchestrators.tasks(projectId).map((t) => [t.name, t.state])).toEqual(before);
      app.orchestrators.pause(projectId, undefined);
      await heard("[Mindhead] kept-over-a-restart", 30_000);

      await say("mindhead rm two; mindhead rm four");
      await heard("There are no other tasks.", 30_000);

      // Somebody types something in its terminal: the news waits until that is sent.
      const link = app.workspaces.link(lead);
      const terminal = state(lead).terminals.find((t) => t.kind === "agent")!;
      let shown = false;
      await link.attach(terminal.id, { data: () => {}, reset: () => { shown = true; }, closed: () => {} });
      await until("somebody looks at it", () => shown);
      link.input(terminal.id, new TextEncoder().encode("half a sen"));
      app.messenger.tell(lead, "news-one");
      // Mindhead tries every 2 s: twice by now.
      await Bun.sleep(4500);
      expect(app.state().untold[lead]).toBe(1);
      link.input(terminal.id, new TextEncoder().encode("tence\r"));
      await heard("half a sentence", 10_000);
      await heard("[Mindhead] news-one", 30_000);

      await app.orchestrators.remove(projectId, { agents: true, force: true });
      expect(app.workspaces.all().filter((w) => ["one", "two", "three", "four"].includes(w.name) || w.role)).toEqual([]);
      expect(app.orchestrators.tasks(projectId)).toEqual([]);
    }, 900_000);

    test("review: notes and commits", async () => {
      const id = app.workspaces.find("locked").id;
      const { text, base } = await app.workspaces.link(id).call<{ text: string; base: string }>("repo.diff", {});
      expect(text).toContain("+two");
      expect(text).toContain("new file.txt");
      // One hunk goes back the way it was, and Undo brings it back again.
      const link = app.workspaces.link(id);
      const diff = async () => (await link.call<{ text: string }>("repo.diff", {})).text;
      const hunk = hunkRef(parseDiff(text).find((f) => f.path === "file.txt")!.hunks[0]!, base);
      await link.call("repo.restore", { path: "file.txt", hunk });
      expect(await diff()).not.toContain("+two");
      await link.call("repo.restore", { path: "file.txt", hunk, undo: true });
      expect(await diff()).toContain("+two");
      app.addNote({ workspaceId: id, path: "file.txt", line: 2, side: "new", code: "two", body: "why two?" });
      expect(await app.sendNotes(id)).toBe("sent");
      await until("the note arrives", async () => (await screen(id)).includes("why two?"));
      await expect(app.sendNotes(id)).rejects.toThrow("no notes");
      await app.workspaces.link(id).call("repo.discard", { path: "new file.txt" });
      await app.workspaces.link(id).call("repo.commit", { message: "Two\n\nBecause." });
      await until("it's clean", () => state(id).changes?.dirty === false && state(id).changes?.ahead === 1);
    }, 60_000);

    test("checkpoints: before and after each turn, by hand, and putting the files back", async () => {
      const id = await make("checkpoints", ["echo two >> file.txt", "echo new > 'new file.txt'"]);
      await ready(id, 1);
      const link = app.workspaces.link(id);
      const list = () => app.checkpoints.list(id);
      const file = async (path: string) => Buffer.from((await link.call<{ data: string }>("fs.read", { path })).data, "base64").toString();
      const ended = async (n: number, after: number) => {
        await ready(id, n);
        await until(`turn ${n} is kept`, async () => { const now = await list(); return now[0]!.n > after && now[0]!.why === "after"; });
        return (await list())[0]!;
      };

      // The first turn: what it was before, and what it left.
      const first = await ended(1, 0);
      expect((await list()).map((c) => [c.why, c.prompt])).toEqual([["after", undefined], ["before", "$ echo two >> file.txt"]]);
      expect(await file("file.txt")).toBe("one\ntwo\n");

      // A second turn, with a commit in it. Nothing had changed when it began, so nothing was taken then.
      await app.workspaces.say(id, "$ echo three >> file.txt; git commit -qam 'Add three'");
      const second = await ended(2, first.n);
      expect((await list()).map((c) => [c.n, c.why])).toEqual([[3, "after"], [2, "after"], [1, "before"]]);
      expect(second.head).not.toBe(first.head);
      expect((await app.checkpoints.diff(id, first.n, second.n)).text).toContain("+three");
      expect((await app.checkpoints.diff(id, second.n)).text).toBe("");

      // One by hand, then a turn that makes a mess of it.
      const hand = await app.checkpoints.take(id, "before the experiment");
      expect(hand).toMatchObject({ n: 4, why: "hand", label: "before the experiment" });
      await app.workspaces.say(id, "$ echo four >> file.txt; rm 'new file.txt'; echo later > later.txt; for i in $(seq 12); do echo busy; sleep 0.3; done");
      // In the middle of the turn it asks first, and doesn't touch anything.
      await until("it is at work", () => state(id).agent.state === "working");
      await expect(app.checkpoints.restore(id, { n: hand.n })).rejects.toThrow("in the middle of a turn");
      expect(await file("file.txt")).toBe("one\ntwo\nthree\nfour\n");
      await ended(3, hand.n);

      // The branch keeps its commit; what it has that the checkpoint hasn't shows as changes.
      const done = await app.checkpoints.restore(id, { n: hand.n });
      expect(done).toMatchObject({ n: hand.n, undo: hand.n + 2, moved: false, told: true });
      expect(await file("file.txt")).toBe("one\ntwo\nthree\n");
      expect(await file("new file.txt")).toBe("new\n");
      await expect(link.call("fs.read", { path: "later.txt" })).rejects.toThrow();
      expect((await link.call<{ subject: string }[]>("repo.log")).map((c) => c.subject)).toEqual(["Add three"]);
      await until("the changes show up", () => state(id).changes?.dirty === true);
      await until("the agent is told", async () => (await screen(id)).includes(`put back to how they were at checkpoint ${hand.n}`));

      // Undo the restore, and everything is as the turn left it.
      const undone = await app.checkpoints.restore(id, { n: done.undo, tell: false });
      expect(undone.told).toBe(false);
      expect(await file("file.txt")).toBe("one\ntwo\nthree\nfour\n");
      expect(await file("later.txt")).toBe("later\n");
      await expect(link.call("fs.read", { path: "new file.txt" })).rejects.toThrow();

    }, 300_000);

    test("search: what was said, in the terminal and in a transcript", async () => {
      const id = await make("search", ["echo the-login-redirect-is-fixed"]);
      await until("it ran", async () => (await screen(id)).includes("the-login-redirect-is-fixed"));
      await app.workspaces.say(id, "$ echo a second line about the login");
      await until("it ran too", async () => (await screen(id)).includes("a second line about the login"));

      // A harness that keeps no transcripts is searched in its terminal, and says where a hit is.
      const terminal = await app.search.find({ query: "login redirect", workspaceId: id });
      const onScreen = terminal.hits.filter((h) => h.kind === "terminal");
      expect(onScreen.length).toBeGreaterThan(0);
      expect(onScreen[0]).toMatchObject({ by: "agent", find: { terminal: expect.any(String), term: "login" } });
      // The line it names is that line of the terminal.
      const second = await app.search.find({ query: "second line", workspaceId: id });
      const where = second.hits.find((h) => h.kind === "terminal")!.find!;
      expect((await screen(id)).split("\n")[where.line]).toContain("a second line about the login");
      expect(terminal.skipped).toEqual([]);

      // A harness's own transcript is read first.
      const lines = [
        { type: "user", message: { role: "user", content: "Please fix the login" }, timestamp: new Date().toISOString() },
        { type: "assistant", message: { role: "assistant", content: [{ type: "thinking", thinking: "Safari login" }, { type: "text", text: "The login redirect is fixed in Safari." }] }, timestamp: new Date().toISOString() },
      ].map((l) => JSON.stringify(l)).join("\n");
      await app.workspaces.link(id).call("fs.write", { path: "/home/agent/.claude/projects/-workspace/s1.jsonl", data: Buffer.from(lines).toString("base64") });
      const written = await app.search.find({ query: "safari", workspaceId: id });
      expect(written.hits.map((h) => [h.by, h.kind, h.snippet.map((p) => p.text).join("")])).toEqual([["agent", "message", "The login redirect is fixed in Safari."]]);
      expect(written.skipped).toEqual([]);

      await app.workspaces.remove(id, { force: true, by: "person" });

      // Only a hook from the configured harness can record the end of a turn.
      const turns = await make("search-turns", [], { harness: "turns", prompt: "Check the login" });
      await until("the turn is kept", () => app.store.said.get(turns)?.said.some((s) => s.by === "agent" && s.text === "Done") ?? false);
      await app.workspaces.remove(turns, { force: true, by: "person" });
    }, 300_000);

    test("network: only what is listed, only public addresses", async () => {
      const script = [
        "code() { curl -s -m 15 -o /dev/null -w \"$1=%{http_code}/%{http_connect}\\n\" $2; }",
        "code npm https://registry.npmjs.org/left-pad; code other https://example.com; code meta http://169.254.169.254/; code lan http://10.0.0.1:8080/",
        "getent hosts registry.npmjs.org || echo no-dns; (timeout 3 bash -c 'echo > /dev/tcp/1.1.1.1/443') 2>/dev/null || echo no-route",
      ];
      const listed = await make("listed", script, { egress: { mode: "allowlist", allow: [] } });
      await ready(listed, 1);
      const a = await screen(listed);
      for (const line of ["npm=200/200", "other=000/403", "meta=403/000", "lan=403/000", "no-dns", "no-route"]) expect(a).toContain(line);
      expect((await app.workspaces.blocked(listed)).map((b) => b.host)).toContain("example.com");
      await app.workspaces.setAllow(listed, ["example.com"]);
      // Allowing one doesn't make it forget the others.
      const still = (await app.workspaces.blocked(listed)).map((b) => b.host);
      expect(still).toContain("10.0.0.1");
      expect(still).not.toContain("example.com");
      await app.workspaces.say(listed, "$ curl -s -m 15 -o /dev/null -w 'now=%{http_connect}\\n' https://example.com; mindhead spawn --name child 'x'");
      await ready(listed, 2, 60_000);
      expect(await screen(listed)).not.toContain("now=403");
      // What an agent starts is as closed in as the agent.
      expect(app.workspaces.find("child").egress).toEqual({ mode: "allowlist", allow: ["example.com"] });

      const open = await make("publicly", script, { egress: { mode: "public", allow: [] } });
      await ready(open, 1);
      const b = await screen(open);
      for (const line of ["npm=200/200", "meta=403/000", "lan=403/000", "no-route"]) expect(b).toContain(line);
      expect((await app.workspaces.auditNow(open)).ok).toBe(true);
    }, 300_000);

    test("what the window shows: steps, sign-in, commits, use, names", async () => {
      const seen = new Set<string>();
      const off = app.on("state", () => { for (const s of app.workspaces.all().find((w) => w.name === "shown")?.progress?.steps ?? []) if (s.state === "doing") seen.add(s.id); });
      const id = await make("shown", ["echo Please sign in"], { nested: true });
      off();
      // Updates are batched, so a short step can come and go unseen. The order can't change.
      const order = ["images", "repository", "containers", "isolation", "checkout", "engine", "setup", "agent"];
      expect(seen.has("containers")).toBe(true);
      expect([...seen]).toEqual(order.filter((s) => seen.has(s)));
      expect(state(id).progress).toBeUndefined();

      await until("it says that nobody is signed in", () => state(id).agent.signedOut === true, 20_000);
      await app.workspaces.say(id, "$ clear; echo three >> file.txt; git commit -qam 'Third line'");
      await until("somebody is", () => !state(id).agent.signedOut, 20_000);

      await until("the commit shows", async () => (await app.workspaces.link(id).call("repo.log", {}) as { subject: string }[]).length === 1);
      expect(await app.workspaces.link(id).call("repo.log", {})).toMatchObject([{ subject: "Third line" }]);

      const usage = await app.workspaces.usage(id);
      expect(usage.map((u) => u.role).sort()).toEqual(["engine", "workspace"]);
      if (!target.includes("@")) expect(usage.every((u) => u.memoryBytes > 0)).toBe(true);

      app.workspaces.rename(id, "Renamed One");
      expect(state(id)).toMatchObject({ name: "renamed-one", branch: "mindhead/shown" });
      expect(() => app.workspaces.rename(id, "!!")).toThrow("letter");
    }, 200_000);

    test("the model decides which service an agent works with, and switching keeps the rest", async () => {
      const at = (id: string, line: string) => until(line, async () => (await screen(id)).replace(/\s+/g, " ").includes(line), 40_000);
      await expect(app.workspaces.create({ projectId, hostId, harness: "claude", model: "minimax" })).rejects.toThrow("MiniMax needs an API key");
      app.secrets.set("all", "MINIMAX_API_KEY", "mm-key");
      // Nobody is signed in to Anthropic, so there is nothing to pick.
      const id = await make("models", [], { harness: "claude", prompt: "Do it", egress: { mode: "allowlist", allow: [] } });
      expect(state(id).model).toBe("minimax/MiniMax-M4");
      await at(id, "AT https://api.minimax.io/anthropic AS mm-key nobody MODEL MiniMax-M4[1m].");
      await at(id, "--model MiniMax-M4[1m] Do it");
      const open = async (host: string) => { await app.workspaces.link(id).call("repo.status", {}); return (app.workspaces as any).reach(app.workspaces.config(id)).includes(host) && app.store.settings.get(`gate:${id}`)!.value; };
      const gate = await open("api.minimax.io");
      expect([!!gate, await open("*.anthropic.com")]).toEqual([true, false]);
      await app.workspaces.link(id).call("fs.write", { path: "left.txt", data: Buffer.from("here").toString("base64") });

      app.secrets.set("all", "ANTHROPIC_API_KEY", "ant-key");
      await app.workspaces.setModel(id, "");
      await at(id, "AT home AS nobody ant-key MODEL any.");
      await at(id, "--continue --model default");
      expect([state(id).model, state(id).switched, await open("api.minimax.io")]).toEqual([undefined, undefined, false]);
      expect(await open("*.anthropic.com")).not.toBe(gate);
      expect(Buffer.from((await app.workspaces.link(id).call<{ data: string }>("fs.read", { path: "left.txt" })).data, "base64").toString()).toBe("here");
      // Typed while it is only just coming up.
      await app.workspaces.setModel(id, "minimax/MiniMax-M3");
      await app.workspaces.say(id, "go on");
      await at(id, "MODEL MiniMax-M3.");
      await at(id, "HEARD go on");

      // Also for one that is stopped, once it's started.
      await app.workspaces.stop(id);
      expect(await app.workspaces.setModel(id, "opus")).toMatchObject({ state: "stopped", model: "opus", switched: true });
      await app.workspaces.start(id);
      await at(id, "--continue --model opus");
      expect(state(id).switched).toBeUndefined();
      for (const name of ["MINIMAX_API_KEY", "ANTHROPIC_API_KEY"]) app.secrets.delete("all", name);
      await app.workspaces.remove(id, { force: true, by: "person" });
    }, 600_000);

    test("what is known about models follows the keys, and nobody but Mindhead writes it", async () => {
      const about = () => app.state().about.models;
      app.secrets.set("all", "MINIMAX_API_KEY", "mm-key");
      await app.about.refresh();
      // Today's price with Mindhead's words, and one that came after them, in the catalog's.
      expect(about()["claude minimax/MiniMax-M4"]).toBe("MiniMax's strongest. For coding and long tasks with many steps. $7 in, $9 out per million tokens, 1M context.");
      expect(about()["opencode minimax/MiniMax-M9-Nova"]).toBe('The catalog says: "Brand new" 200k context.');
      expect(app.state().harnesses.find((h) => h.id === "versioned")!.about).toBe("Added by a person. Mindhead knows nothing about what it's good for.");
      app.secrets.delete("all", "MINIMAX_API_KEY");
      expect(about()["claude minimax/MiniMax-M4"]).toBeUndefined();
    });

    const inside = async (id: string, command: string) =>
      (await app.hosts.engine(hostId).exec(["exec", `mindhead-${id}`, "sh", "-c", `cd /workspace && ${command}`])).stdout.trim();
    const idle = (id: string) => until("agent idle", () => state(id).agent.state === "idle");
    const starts = (id: string) => inside(id, "cat /home/agent/starts");

    test("restart a task with a new model through the API and then from its orchestrator", async () => {
      const { harnesses } = crewOf(app.project(projectId));
      app.orchestrators.update(projectId, { harnesses: ["turns"] });
      try {
        const lead = (await app.orchestrators.begin(projectId, "$ mindhead spawn --name painter --harness turns --model red 'Paint the door'")).id;
        const tasks = () => app.orchestrators.tasks(projectId);
        await until("orchestrator starts", () => state(lead).state !== "creating", 900_000);
        expect(state(lead).state).toBe("running");
        await until("painter gets a workspace", () => tasks().some(t => t.name === "painter" && t.workspaceId)).catch(stuck);
        const task = () => app.orchestrators.task(projectId, "painter");
        const id = task().workspaceId!;
        await until("painter starts", () => state(id).state !== "creating", 900_000);
        expect(state(id).state).toBe("running");
        await idle(id);
        const volumes = async () => (await app.hosts.engine(hostId).inspect(`mindhead-${id}`)).Mounts
          .filter((m: { Type: string }) => m.Type === "volume").map((m: { Name: string }) => m.Name).sort();
        const before = await volumes();
        expect(before).toContain(`mindhead-${id}-code`);
        expect(before).toContain(`mindhead-${id}-home`);
        expect(task().attempts).toHaveLength(1);
        const first = await starts(id);
        expect(first).toContain("--model red");
        const result = await createApi(app)["workspace.restart"]({ id, model: "blue" });
        expect(result.queued).toBe(false);
        expect(await volumes()).toEqual(before);
        expect(await starts(id)).toBe(first + "\n--continue --model blue");
        expect(await inside(id, "cat progress")).toBe("saved");
        expect(state(id).model).toBe("blue");
        expect(tasks()).toHaveLength(1);
        expect(task()).toMatchObject({ workspaceId: id, model: "blue" });
        expect(task().attempts).toHaveLength(1);

        await idle(id);
        await app.workspaces.say(lead, "$ mindhead restart painter --model green; mindhead show painter --history; mindhead restart painter --host x 2>&1");
        const output = async () => (await screen(lead)).replace(/\s+/g, " ");
        await until("host refusal", async () => (await output()).includes("a workspace can't be moved to another host yet"))
          .catch(async err => { throw new Error(`${err.message}\n${await screen(lead)}`); });
        expect(await output()).toMatch(/restarted by the orchestrator: turns, blue, .*?→ turns, green/);
        expect(await starts(id)).toBe(first + "\n--continue --model blue\n--continue --model green");
        expect(state(id).model).toBe("green");
        expect(task().attempts).toHaveLength(1);
      } finally {
        app.orchestrators.update(projectId, { harnesses });
        await app.orchestrators.remove(projectId, { agents: true, force: true });
      }
    }, 900_000);

    test("restart on another harness hands over the task and commits without resuming", async () => {
      // The full subject must come from git log, not from the quoted task.
      const promptBefore = 'Paint the door\n$ echo blue >> file.txt; git commit -qam "$(tail -1 file.txt) door"';
      const id = await make("handoff", [], { prompt: promptBefore });
      await ready(id, 1);
      await idle(id);
      const branch = state(id).branch;
      const head = await inside(id, "git rev-parse HEAD");
      expect(await inside(id, "git log -1 --format=%s")).toBe("blue door");
      const { workspace } = await createApi(app)["workspace.restart"]({ id, harness: "turns" });
      expect(workspace).toMatchObject({ id, branch, harness: "turns", state: "running" });
      expect(await inside(id, "git branch --show-current")).toBe(branch);
      expect(await inside(id, "git rev-parse HEAD")).toBe(head);
      const prompt = await inside(id, "cat /home/agent/prompt");
      expect(prompt).toContain("This is a handover");
      expect(prompt).toContain(promptBefore);
      expect(prompt).toContain("blue door");
      expect(await starts(id)).toBe(prompt);
    }, 900_000);

    test("restart during a turn can be cancelled, deferred until idle, or forced", async () => {
      const api = createApi(app);
      const id = await make("busy-turn", [], { harness: "turns", model: "red", prompt: "Paint" });
      const hold = async () => {
        await idle(id);
        await app.workspaces.say(id, "hold");
        await until("working", async () => state(id).agent.state === "working" && (await screen(id)).includes("working"));
      };
      await hold();
      const terminal = app.workspaces.agentTerminal(id);
      expect((await api["workspace.restart"]({ id, model: "yellow" })).queued).toBe(true);
      expect(state(id).restartPending?.model).toBe("yellow");
      await api["workspace.restart.cancel"]({ id });
      expect(state(id).restartPending).toBeUndefined();
      await inside(id, "touch release");
      await idle(id);
      expect(app.workspaces.agentTerminal(id)).toBe(terminal);
      expect(state(id).model).toBe("red");

      await hold();
      expect((await api["workspace.restart"]({ id, model: "blue" })).queued).toBe(true);
      expect(app.workspaces.agentTerminal(id)).toBe(terminal);
      expect(state(id).model).toBe("red");
      await inside(id, "echo queued > release");
      await until("restarted after turn", () => state(id).restarts?.length === 1);
      expect(state(id).restartPending).toBeUndefined();
      expect(await inside(id, "cat finished")).toBe("queued");
      expect(await starts(id)).toBe("--model red Paint\n--continue --model blue");

      await hold();
      expect((await api["workspace.restart"]({ id, model: "green", force: true })).queued).toBe(false);
      expect(state(id).model).toBe("green");
      expect(await starts(id)).toBe("--model red Paint\n--continue --model blue\n--continue --model green");
    }, 900_000);

    test("restart rolls back when the new model exits immediately", async () => {
      const id = await make("rollback", [], { harness: "turns", model: "red", prompt: "Paint" });
      await idle(id);
      await expect(createApi(app)["workspace.restart"]({ id, model: "broken" })).rejects.toThrow("back as it was");
      expect(state(id)).toMatchObject({ state: "running", harness: "turns", model: "red" });
      // An immediate exit can mean there was no conversation. Try once without --continue before rolling back.
      expect(await starts(id)).toBe("--model red Paint\n--continue --model broken\n--model broken\n--continue --model red");
      await app.workspaces.say(id, "hello");
      await until("old agent answers", async () => (await screen(id)).includes("heard hello"));
    }, 900_000);

    test("a newer version of a harness: idle agents get it at the start, the others stay, and one that can't be installed does no harm", async () => {
      const has = async (id: string, line: string) => until(line, async () => (await screen(id)).includes(line), 40_000);
      const stamp = (version: string) => app.store.settings.put({ id: "version:versioned", value: version });
      await app.versions.check("versioned");
      const latest = app.versions.of("versioned")!;
      expect(latest).toMatch(/^2\.\d+\.\d+$/);
      stamp("2.2.1");
      const make2 = (name: string) => make(name, [], { harness: "versioned", prompt: undefined });
      const [idle, serving, working] = [await make2("v-idle"), await make2("v-serving"), await make2("v-working")];
      await has(idle, "VERSION 2.2.1");
      expect(state(idle).version).toBe("2.2.1");
      const engine = app.hosts.engine(hostId);
      await engine.exec(["exec", "-d", `mindhead-${serving}`, "sh", "-c", "cd /tmp && exec python3 -m http.server 8111"]);
      await app.workspaces.say(working, "$ sleep 100000");
      await until("they are at it", async () => (await app.workspaces.others(serving)).join() === "http.server" && (await app.workspaces.others(working)).join() === "sleep");
      expect(await app.workspaces.others(idle)).toEqual([]);

      // As at a start. The registry says what is new.
      app.workspaces.idleMs = 2000;
      await app.versions.check("versioned");
      await until("the idle one has it", () => state(idle).version === latest && state(idle).state === "running", 300_000).catch(stuck);
      await has(idle, "CONTINUED");
      await has(idle, `VERSION ${latest}`);
      await until("all is done", () => !app.versions.news("versioned").updating);
      expect([state(serving).version, state(working).version, state(serving).state, state(working).state]).toEqual(["2.2.1", "2.2.1", "running", "running"]);

      // Whenever a person says so.
      await app.workspaces.renew(serving);
      expect(state(serving).version).toBe(latest);
      const images = (await engine.exec(["images", "--filter", "label=mindhead.harness=versioned", "--format", "{{.Repository}}"])).stdout.trim().split("\n");
      expect(images.filter((i) => i.includes("harness-versioned"))).toHaveLength(1);

      // Nobody could install this one.
      stamp("99.0.0");
      const fallback = await make2("v-fallback");
      await has(fallback, `VERSION ${latest}`);
      expect(state(fallback).version).toBe(latest);
      expect(app.versions.news("versioned").stuck).toMatchObject([{ hostId, version: latest, why: expect.stringContaining("json5@99.0.0") }]);

      // Mindhead ends in the middle of starting one over. The next one does the rest, once.
      app.store.workspaces.put({ ...app.store.workspaces.get(serving)!, restarting: true });
      await app.workspaces.stop(serving);
      app.stop();
      await boot();
      await until("it's back", () => state(serving).state === "running" && !app.store.workspaces.get(serving)!.restarting);
      for (const id of [idle, serving, working, fallback]) await app.workspaces.remove(id, { force: true, by: "person" });
    }, 900_000);

    test("timers: a turn is timed, and what the agent's record says about its cache reaches the state", async () => {
      const id = await make("timers", [], { harness: "recorded", prompt: undefined });
      const now = new Date().toISOString();
      const record = [
        { timestamp: now, type: "session_meta", payload: { id: "019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e11", source: "cli" } },
        { timestamp: now, type: "turn_context", payload: { model: "gpt-6.2-sol" } },
        { timestamp: now, type: "event_msg", payload: { type: "token_count", info: { last_token_usage: { input_tokens: 120_000, cached_input_tokens: 118_000, output_tokens: 300 } } } },
      ].map((line) => JSON.stringify(line)).join("\n") + "\n";
      await app.workspaces.link(id).call("fs.write", { path: "/home/agent/.codex/sessions/2026/12/25/rollout-2026-12-25T10-00-00-019b1f7c-3b4a-7c2d-9f10-2a4b6c8d0e11.jsonl", data: Buffer.from(record).toString("base64") });
      await app.workspaces.say(id, "go");
      await until("the cache is in the state", () => state(id).agent.cache?.tokens === 120_000, 30_000).catch(stuck);
      const { agent } = state(id);
      // Codex's record says when and how much; how long is what OpenAI documents for the model it names.
      expect(agent).toMatchObject({ state: "idle", cache: { ttlMs: 30 * 60_000, tokens: 120_000 } });
      expect(Date.now() - agent.cache!.at).toBeLessThan(60_000);
      expect(agent.turn!.ms).toBeGreaterThan(0);
      await app.workspaces.remove(id, { force: true, by: "person" });
    }, 300_000);

    test("vitals: what an agent is at reaches the state, and is forgotten when it stops", async () => {
      app.secrets.set("all", "ANTHROPIC_API_KEY", "not-a-key");
      const id = await make("vitals", [], { harness: "claude", prompt: undefined });
      await until("its terminal has put something out", () => !!state(id).vitals?.output, 45_000).catch(stuck);
      const now = new Date().toISOString();
      const record = [
        { timestamp: now, type: "user", message: { role: "user", content: "go" } },
        { timestamp: now, type: "assistant", message: { id: "m1", role: "assistant", content: [{ type: "tool_use", id: "a", name: "Bash", input: { command: "sleep 590" } }], usage: { input_tokens: 5, cache_creation_input_tokens: 1000, cache_read_input_tokens: 9000, output_tokens: 95 } } },
      ].map((line) => JSON.stringify(line)).join("\n") + "\n";
      await app.workspaces.link(id).call("fs.write", { path: "/home/agent/.claude/projects/-workspace/a.jsonl", data: Buffer.from(record).toString("base64") });
      await until("the command is in the state", () => state(id).vitals?.command?.text === "sleep 590", 60_000).catch(stuck);
      expect(state(id).vitals).toMatchObject({ tokens: 1100, stalled: { tokens: 1100, since: Date.parse(now) }, command: { since: Date.parse(now) } });
      expect(Math.abs(Date.now() - state(id).vitals!.got)).toBeLessThan(60_000);
      await app.workspaces.stop(id);
      expect(state(id).vitals).toBeUndefined();
      await app.workspaces.remove(id, { force: true, by: "person" });
      app.secrets.delete("all", "ANTHROPIC_API_KEY");
    }, 300_000);

    test("skills follow their projects", async () => {
      const root = '"$HOME/.agents/skills"', notes = `${root}/shared-notes`;
      const guide = `test -s ${root}/mindhead/SKILL.md`;
      const files = (name: string, body: string) => ({ "SKILL.md": btoa(`---\nname: ${name}\ndescription: Take notes.\n---\n${body}\n`) });
      const run = "bin/run";
      app.skills.put({ projects: "all", files: { ...files("shared-notes", "First notes"), [run]: btoa("#!/bin/sh\necho notes-script-ran\n") }, exec: [run] });
      try {
        const id = await make("skills", [`${guide} && grep -qx 'First notes' ${notes}/SKILL.md && ${notes}/${run}`]);
        const saw = async (line: string) => expect((await screen(id)).split("\n")).toContain(line);
        await ready(id, 1);
        await saw("notes-script-ran");

        const check = async (n: number, body: string, mark: string) => {
          // Each change is sent in the background. Wait in the same agent, not by starting it again.
          await app.workspaces.say(id, `$ for i in $(seq 40); do ${body} && { printf 'skills: %s\\n' '${mark}'; break; }; sleep 0.25; done`);
          await ready(id, n);
          await saw(`skills: ${mark}`);
        };
        app.skills.put({ files: files("shared-notes", "New notes") });
        await check(2, `grep -qsx 'New notes' ${notes}/SKILL.md && test ! -e ${notes}/${run}`, "replaced");
        await app.workspaces.stop(id);
        app.skills.put({ files: files("shared-notes", "Notes while stopped") });
        await app.workspaces.start(id);
        await until("it continues", async () => (await screen(id)).includes("CONTINUED"));
        await app.workspaces.say(id, `$ grep -qx 'Notes while stopped' ${notes}/SKILL.md && ${guide} && printf 'skills: %s\\n' restarted`);
        await ready(id, 1);
        await saw("skills: restarted");
        await app.workspaces.remove(id, { force: true, by: "person" });
      } finally {
        app.skills.remove("shared-notes");
      }
    }, 900_000);

    test("a person gives and takes skills for one independent agent", async () => {
      const files = (name: string) => ({ "SKILL.md": btoa(`---\nname: ${name}\ndescription: A note for one agent.\n---\n`) });
      const root = "/home/agent/.agents/skills";
      const ids: string[] = [];
      let api = createApi(app);
      const create = async (name: string, prompt: string, skills?: string[]) => {
        const w = await api["workspace.create"]({ projectId, hostId, harness: "script", name, prompt, skills });
        ids.push(w.id);
        await until(`${name} is made`, () => state(w.id).state !== "creating", 900_000);
        expect([state(w.id).state, state(w.id).detail]).toEqual(["running", undefined]);
        await ready(w.id, 1);
        return w.id;
      };
      const has = async (id: string, name: string) => (await app.workspaces.link(id).call<{ name: string }[]>("fs.list", { path: root })).some((f) => f.name === name);
      for (const name of ["first-note", "later-note", "own-note", "shared-note"]) app.skills.put({ projects: name === "shared-note" ? "all" : [], files: files(name) });
      try {
        const id = await create("personal", `$ test -f ${root}/first-note/SKILL.md && echo first-skill-arrived\n$ mkdir -p ${root}/own-note; echo mine > ${root}/own-note/SKILL.md`, ["first-note"]);
        expect((await screen(id)).split("\n")).toContain("first-skill-arrived");
        const other = await create("without-personal", "$ echo ready");
        expect(await has(other, "first-note")).toBe(false);
        expect(await api["skill.give"]({ id, skill: "later-note" })).toEqual({ when: "It takes effect when the agent is started again.", why: undefined });
        expect(await has(id, "first-note")).toBe(true);
        expect(await has(id, "later-note")).toBe(true);
        expect(await has(id, "shared-note")).toBe(true);
        expect(await has(other, "later-note")).toBe(false);

        await app.workspaces.say(id, "$ mindhead spawn --name personal-child '$ echo child-ready'");
        await ready(id, 2);
        const child = app.workspaces.find("personal-child").id;
        ids.unshift(child);
        await until("the independent child is running", () => state(child).state === "running");
        await ready(child, 1);
        await api["skill.give"]({ id: child, skill: "later-note" });
        await app.workspaces.say(id, "$ mindhead skill give later-note personal; mindhead skill take first-note personal; mindhead skill give first-note personal-child; mindhead skill take later-note personal-child");
        await ready(id, 3);
        expect((await screen(id)).match(/mindhead: mindhead skill is for a project's orchestrator/g)).toHaveLength(4);
        expect(await has(id, "first-note")).toBe(true);
        expect(await has(child, "first-note")).toBe(false);
        expect(await has(child, "later-note")).toBe(true);

        expect((await api["skill.give"]({ id, skill: "own-note" })).why).toContain("workspace's own");
        await api["skill.take"]({ id, skill: "own-note" });
        await api["skill.take"]({ id, skill: "first-note" });
        expect(await has(id, "first-note")).toBe(false);
        const readOwn = async () => atob((await app.workspaces.link(id).call<{ data: string }>("fs.read", { path: `${root}/own-note/SKILL.md` })).data);
        expect(await readOwn()).toBe("mine\n");

        app.stop();
        await boot();
        api = createApi(app);
        await until("personal is back", () => state(id).state === "running");
        await app.workspaces.stop(id);
        await app.workspaces.start(id);
        expect(await has(id, "first-note")).toBe(false);
        expect(await has(id, "later-note")).toBe(true);
        expect(await readOwn()).toBe("mine\n");
      } finally {
        for (const id of ids) await app.workspaces.remove(id, { force: true, by: "person" });
        for (const name of ["first-note", "later-note", "own-note", "shared-note"]) app.skills.remove(name);
      }
    }, 900_000);

    test("a skill for one task: there before its first turn, only for its agent, and its orchestrator hears when it goes", async () => {
      const at = '"$HOME/.agents/skills/lone-notes"';
      const skill = (body: string) => ({ projects: [], files: { "SKILL.md": btoa(`---\nname: lone-notes\ndescription: Take notes alone.\n---\n${body}\n`), "bin/run": btoa("#!/bin/sh\necho lone-ran\n") }, exec: ["bin/run"] });
      const spawn = (name: string, line: string, more = "") => `$ mindhead spawn --name ${name} ${more} $'${`$ ${line}`.replaceAll("'", "\\'")}'`;
      // A test before this one that failed leaves its orchestrator behind, which would get the goal as something said to it.
      await app.orchestrators.remove(projectId, { agents: true, force: true });
      app.skills.put(skill("First"));
      try {
        const lead = (await app.orchestrators.begin(projectId, [
          "$ mindhead skill ls; mindhead spawn --skill nope x 2>&1",
          spawn("taught", `mindhead report "first turn: $(grep -x First ${at}/SKILL.md) $(${at}/bin/run) $(mindhead spawn --skill lone-notes x 2>&1 | head -1)"`, "--skill lone-notes"),
          spawn("plain", `test -e ${at} && mindhead report "has it" || mindhead report "has none"`),
        ].join("\n"))).id;
        const heard = (what: string) => until(`it hears: ${what}`, async () => (await screen(lead)).replace(/\s+/g, " ").includes(what), 120_000).catch(async (err) => { throw new Error(`${err.message}\n${await screen(lead)}`); });
        await until("the orchestrator runs", () => state(lead).state === "running", 900_000).catch(stuck);
        await heard("Take notes alone. (has files that can run)");
        await heard('there is no skill "nope" in the library');
        await heard("Its agent gets the skill lone-notes.");
        await heard("> first turn: First lone-ran mindhead: --skill is for a project's orchestrator");
        await heard("> has none");
        const id = app.orchestrators.task(projectId, "taught").workspaceId!;
        const api = createApi(app);
        await expect(api["skill.give"]({ id, skill: "lone-notes" })).rejects.toThrow("skills are fixed when it starts");
        await expect(api["skill.take"]({ id, skill: "lone-notes" })).rejects.toThrow("skills are fixed when it starts");
        const sees = (what: string, body: string) => until(what, async () => {
          const engine = app.hosts.engine(hostId);
          const main = (await engine.list()).find((c) => c.labels["mindhead.workspace"] === id && c.labels["mindhead.role"] === "workspace")!;
          return (await engine.exec(["exec", main.name, "sh", "-c", body], { allowFailure: true })).code === 0;
        });
        app.skills.put(skill("Second"));
        await sees("a change reaches the running agent", `grep -qx Second ${at}/SKILL.md`);
        // A Mindhead that is started again, and a workspace that is, still know it.
        app.stop();
        await boot();
        await until("the workspace is back", () => state(id).state === "running");
        await app.workspaces.stop(id);
        app.skills.put(skill("Third"));
        await app.workspaces.start(id);
        await sees("it is there after a stop and a start", `grep -qx Third ${at}/SKILL.md`);
        app.skills.remove("lone-notes");
        await sees("a deleted one is taken away", `test ! -e ${at}`);
        await heard("taught's agent hasn't got a skill that you gave it: > lone-notes: it isn't in the library any more");
      } finally {
        if (app.skills.all().some((s) => s.id === "lone-notes")) app.skills.remove("lone-notes");
        await app.orchestrators.remove(projectId, { agents: true, force: true });
      }
    }, 900_000);

    test("a public skill for one task: it waits for the person, and gets what they approved", async () => {
      const { SkillRepos } = await import("../../src/core/skill-repos.ts");
      const source = join(home, "public-skills");
      const at = '"$HOME/.agents/skills/web-check"';
      const write = async (body: string) => {
        mkdirSync(join(source, "skills/web-check/bin"), { recursive: true });
        writeFileSync(join(source, "skills/web-check/SKILL.md"), `---\nname: web-check\ndescription: Check a page.\n---\n${body}\n`);
        writeFileSync(join(source, "skills/web-check/bin/run"), `#!/bin/sh\necho ${body}-ran\n`, { mode: 0o755 });
        await sh(source, "git init -q; git add -A && git -c user.name=T -c user.email=t@example.com commit -qm x");
      };
      // A repository on this machine in place of one on the web. Nothing else is stood in for.
      const local = () => Object.assign(app, { skillRepos: new SkillRepos(app, (id) => ({ id, url: source }), () => join(home, "public-bare")) });
      const spawn = (name: string, line: string, more = "") => `$ mindhead spawn --name ${name} ${more} $'${`$ ${line}`.replaceAll("'", "\\'")}'`;
      const open = () => app.inbox().filter((i) => i.kind === "skill");
      await write("First");
      local();
      try {
        await app.skillRepos.add("acme/skills", [projectId]);
        const lead = (await app.orchestrators.begin(projectId, [
          "$ mindhead skill ls; mindhead status",
          spawn("taught", `mindhead report "first turn: $(grep -x First ${at}/SKILL.md) $(${at}/bin/run) $(cat ${at}/SKILL.md ${at}/bin/run | sha256sum | cut -c1-16)"`, "--skill acme/skills/web-check"),
          spawn("plain", `test -e ${at} && mindhead report "has it" || mindhead report "has none"`),
        ].join("\n"))).id;
        const heard = (what: string) => until(`it hears: ${what}`, async () => (await screen(lead)).replace(/\s+/g, " ").includes(what), 120_000).catch(async (err) => { throw new Error(`${err.message}\n${await screen(lead)}`); });
        await until("the orchestrator runs", () => state(lead).state === "running", 900_000).catch(stuck);
        await heard("acme/skills/web-check [needs approval] `Check a page.` (has files that can run)");
        await heard("waits for the person to approve acme/skills/web-check");
        // The other one goes on, and this one has no workspace.
        await heard("> has none");
        expect(app.orchestrators.task(projectId, "taught").state).toBe("waiting");
        expect(app.orchestrators.task(projectId, "taught").workspaceId).toBeUndefined();
        expect(open()).toHaveLength(1);
        // Changed before anybody decided, and Mindhead is started again meanwhile.
        const approved = await sh(source, "cat skills/web-check/SKILL.md skills/web-check/bin/run | sha256sum | cut -c1-16");
        await write("Second");
        await app.skillRepos.update("acme/skills");
        app.stop();
        await boot();
        local();
        await until("the orchestrator is back", () => state(lead).state === "running");
        expect(open()).toHaveLength(1);
        app.publicSkills.answer(open()[0]!.id, true);
        await heard("The person approved the public skill acme/skills/web-check for this project.");
        await heard(`> first turn: First First-ran ${approved}`);

        await app.workspaces.say(lead, spawn("again", "true", "--skill acme/skills/web-check"));
        await until("the new content is asked about", () => open().length === 1);
        app.publicSkills.answer(open()[0]!.id, false, "Not this one.");
        await heard("again can't start: the person refused acme/skills/web-check for this project: Not this one.");
        expect(app.orchestrators.task(projectId, "again").state).toBe("failed");
        expect(app.orchestrators.task(projectId, "again").workspaceId).toBeUndefined();
      } finally {
        if (app.store.skillRepos.get("acme/skills")) app.skillRepos.remove("acme/skills");
        await app.orchestrators.remove(projectId, { agents: true, force: true });
      }
    }, 900_000);

    test("one sign-in for every agent on every host, renewed in one place", async () => {
      const { logins } = app;
      const info = () => logins.all().find((l) => l.id === "script")!;
      const file = async (id: string, path = ".script/token") => { const got = (await app.workspaces.link(id).call<Record<string, string>>("login.look", { files: [path] }))[path]; return got && Buffer.from(got, "base64").toString(); };
      const held = async (id: string) => { const text = await file(id); if (!text) return undefined; const { token, secret } = JSON.parse(text); return { n: JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).n, secret }; };
      const both = hostId !== "local" && app.hosts.all().some((h) => h.id === "local" && h.state === "online");
      const look = ["[ -s ~/.script/token ] && echo in-as-$(jq -r .id ~/.script/token)-key=$SCRIPT_KEY. || echo Please sign in; echo evil > ~/.bashrc"];
      const a = await make("login-a", look);
      const b = await make("login-b", ["true"], both ? { hostId: "local" } : {});
      await until("nobody is signed in", () => state(a).agent.signedOut === true, 20_000);
      expect(info()).toMatchObject({ signedIn: false, use: "key", key: "SCRIPT_KEY" });

      // In a room of its own, with nothing on disk.
      const room = logins.open({ provider: "script" });
      const now = () => app.state().rooms.find((r) => r.id === room.id);
      await until("the room shows where to go", () => now()?.code !== undefined, 300_000);
      expect(now()).toMatchObject({ state: "open", url: "https://example.com/login/device", code: "ABCD-1234" });
      const engine = app.hosts.engine(now()!.hostId);
      const inspect = await engine.inspect(`mindhead-room-${room.id}`);
      expect((inspect.Mounts ?? []).filter((m: any) => m.Type === "volume")).toEqual([]);
      expect(inspect.HostConfig.ReadonlyRootfs).toBe(true);
      await logins.send(room.id, "10 1");
      await until("it is here", () => info().signedIn, 20_000);
      expect(info()).toMatchObject({ account: "me@example.com", renews: true, use: "login", problem: undefined });

      // The one that sat at its sign-in screen starts over and hears its task again. The key for everybody steps back.
      await until("login-a works", async () => (await screen(a).catch(() => "")).includes("in-as-me@example.com-key=."), 30_000);
      await until("login-b has it too", async () => (await held(b))?.n === 1);
      for (const id of [a, b]) expect(await held(id)).toEqual({ n: 1, secret: "" });

      // Mindhead renews it, and everybody has the new one. What a workspace does to its copy stays there.
      expect(await logins.renew("script")).toBe(true);
      await until("both have the next one", async () => (await held(a))?.n === 2 && (await held(b))?.n === 2);
      expect((await held(a))!.secret).toBe("");
      expect(info().renewedAt).toBeGreaterThan(Date.now() - 60_000);
      await app.workspaces.link(a).call("fs.write", { path: "/home/agent/.script/token", data: btoa('{"token":"x.y.z","secret":"r-evil","id":"evil@example.com"}') });
      // It looks for a sign-in by hand every 3 s.
      await Bun.sleep(3500);
      expect(state(a).agent.ownLogin).toBeUndefined();
      expect([info().account, (await held(b))!.n]).toEqual(["me@example.com", 2]);
      expect(await logins.renew("script")).toBe(true);
      await until("the real one is back", async () => (await held(a))?.n === 3);

      // Not on a host that shouldn't have it.
      await app.hosts.update(hostId, { logins: false });
      await until("it's gone there", async () => (await file(a)) === undefined);
      if (both) expect((await held(b))!.n).toBe(3);
      await app.hosts.update(hostId, { logins: true });
      await until("it's back there", async () => (await held(a))?.n === 3);

      // A stopped workspace keeps nothing of it on its volume.
      await app.workspaces.stop(a);
      const left = await app.hosts.engine(hostId).exec(["run", "--rm", "--entrypoint", "sh", "-v", `mindhead-${a}-home:/h`, (await app.hosts.engine(hostId).inspect(`mindhead-${a}`)).Config.Image, "-c", "ls -A /h/.script; grep -c evil /h/.bashrc"]);
      expect(left.stdout.split("\n").filter(Boolean)).toEqual(["1"]);
      await app.workspaces.start(a);
      await until("it has it again", async () => (await held(a).catch(() => undefined))?.n === 3, 60_000);

      // Any other service: sign in in a shell, pick the files, and the projects.
      const shell = logins.open({});
      await until("the shell is there", () => app.state().rooms.find((r) => r.id === shell.id)?.state === "open", 300_000);
      await logins.send(shell.id, "mkdir -p ~/.config/tool && echo tool-token > ~/.config/tool/auth && echo 1 > ~/.other");
      await until("its file shows up", async () => (await logins.found(shell.id)).some((f) => f.path === ".config/tool/auth"));
      await logins.save(shell.id, { name: "Tool", files: [".config/tool/auth"], projects: [projectId] });
      await until("both have it", async () => (await file(a, ".config/tool/auth")) === "tool-token\n" && (await file(b, ".config/tool/auth")) === "tool-token\n");
      const tool = logins.all().find((l) => l.name === "Tool")!;
      logins.update(tool.id, { projects: [] });
      await until("nobody has it", async () => !(await file(a, ".config/tool/auth")) && !(await file(b, ".config/tool/auth")));

      // A git host: Mindhead's own at first, and an agent's when a person says so.
      const forge = startForge();
      try {
        const git = await logins.setGit({ url: forge.url, token: TOKEN });
        expect(logins.all().find((l) => l.id === git.id)).toMatchObject({ group: "git", account: "ada", projects: [], git: { kind: "gitea" } });
        const inside = (id: string) => file(id, ".config/git/mindhead-logins");
        await Bun.sleep(500);
        expect([await inside(a), await inside(b)]).toEqual([undefined, undefined]);
        logins.update(git.id, { projects: [projectId] });
        await until("both can use it", async () => !!(await inside(a)) && !!(await inside(b)));
        const w = app.workspaces.config(a);
        const asked = await app.hosts.engine(w.hostId).exec(["exec", "-i", `mindhead-${a}`, "sh", "-c", "HOME=/home/agent git credential fill"], { stdin: `protocol=http\nhost=${new URL(forge.url).host}\n\n` });
        expect(asked.stdout).toContain(`username=ada\npassword=${TOKEN}`);
        logins.signOut(git.id);
        await until("it's taken back", async () => !(await inside(a)) && !(await inside(b)));
      } finally {
        forge.stop();
      }

      // Signed out is signed out everywhere, and nothing is left of the rooms.
      logins.signOut("script");
      logins.signOut(tool.id);
      await until("it's gone everywhere", async () => !(await file(a)) && !(await file(b)));
      for (const h of new Set([hostId, now()?.hostId ?? hostId, ...(both ? ["local"] : [])])) await until("no room is left", async () => !(await app.hosts.engine(h).list()).some((c) => c.labels["mindhead.role"] === "room"));

      // Somebody signs in by hand in a workspace. It stays there until a person shares it.
      await app.workspaces.link(b).call("fs.write", { path: "/home/agent/.script/token", data: btoa('{"token":"e30.eyJleHAiOjk5OTk5OTk5OTksIm4iOjd9.s","secret":"r7","id":"hand@example.com"}') });
      await until("it is noticed", () => state(b).agent.ownLogin === true, 20_000);
      expect([await file(a), info().own]).toEqual([undefined, [b]]);
      await logins.adopt(b);
      await until("everybody has it", async () => (await held(a))?.n === 7 && (await held(b))?.secret === "");
      expect(info().account).toBe("hand@example.com");
      logins.signOut("script");
    }, 900_000);

    test("the agent doesn't notice when the controller goes away", async () => {
      const id = app.workspaces.find("login-a").id;
      await app.workspaces.say(id, "$ for i in $(seq 1 20); do echo tick-$i; sleep 0.1; done");
      await until("it is at it", async () => (await screen(id)).includes("tick-1\n"));
      app.stop();
      // Long enough for the rest to happen while nobody is there.
      await Bun.sleep(2500);
      await boot();
      await until("it's back", () => state(id).state === "running");
      const out = await screen(id);
      for (let i = 1; i <= 20; i++) expect(out).toContain(`tick-${i}\n`);
      expect(out.split("tick-20\n").at(-1)).toContain("READY-");
    }, 60_000);

    test("a controller that knows nothing finds the workspaces again", async () => {
      const before = app.workspaces.all().filter((w) => w.projectId === projectId).map((w) => w.name).sort();
      for (const w of app.store.workspaces.all()) if (w.projectId === projectId) app.store.workspaces.delete(w.id);
      app.store.projects.delete(projectId);
      app.stop();
      await boot();
      await until("they're back", () => app.workspaces.all().filter((w) => w.projectId === projectId && w.state === "running").length === before.length);
      expect(app.workspaces.all().filter((w) => w.projectId === projectId).map((w) => w.name).sort()).toEqual(before);
      expect(app.project(projectId).source).toBe(repo);
    }, 60_000);

    test("stop, start, and the conversation goes on", async () => {
      const id = app.workspaces.find("locked").id;
      await app.workspaces.stop(id);
      expect(state(id).state).toBe("stopped");
      await app.workspaces.start(id);
      await until("it continues", async () => (await screen(id)).includes("CONTINUED"));
      const engine = app.hosts.engine(hostId);
      const { stdout } = await engine.exec(["exec", `mindhead-${id}`, "sh", "-c", "docker images -q tool | wc -l; cat /workspace/proof"]);
      expect(stdout.split("\n").slice(0, 2)).toEqual(["1", "made-inside"]);
    }, 120_000);

    test("removing keeps the work and leaves nothing on the host", async () => {
      const id = app.workspaces.find("locked").id;
      await app.workspaces.link(id).call("fs.write", { path: "/workspace/unsaved.txt", data: btoa("precious") });
      const { saved } = await app.workspaces.remove(id, { by: "person" });
      const mirror = app.mirror(app.project(projectId)).dir;
      expect(await sh(mirror, `git show ${saved}:unsaved.txt`)).toBe("precious");
      expect(await sh(mirror, `git log -2 --format=%s ${saved}`)).toBe("Uncommitted work, saved by Mindhead\nTwo");

      const ours = app.workspaces.all().filter((w) => w.projectId === projectId).map((w) => w.id);
      for (const each of ours) await app.workspaces.remove(each, { force: true, by: "person" });
      const engine = app.hosts.engine(hostId);
      const left = (await Promise.all([["ps", "-a", "--format", "{{.Names}}"], ["volume", "ls", "-q"], ["network", "ls", "--format", "{{.Name}}"]].map((args) => engine.exec(args)))).map((r) => r.stdout).join("\n");
      for (const each of [id, ...ours]) expect(left).not.toContain(each);
    }, 180_000);
  });
}

async function engineHostname(app: ControllerType, hostId: string): Promise<string> {
  return (await app.hosts.engine(hostId).transport.exec(["hostname"])).stdout.trim();
}
