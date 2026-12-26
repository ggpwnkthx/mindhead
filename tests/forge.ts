/** A small git host that behaves like Gitea: one private repository, one token. */

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TOKEN = "good-token";

export function startForge() {
  const root = mkdtempSync(join(tmpdir(), "mindhead-forge-"));
  const git = (...args: string[]) => Bun.spawnSync(["git", "-c", "user.name=T", "-c", "user.email=t@example.com", ...args], { env: { PATH: process.env.PATH!, HOME: root } }).stdout.toString().trim();
  git("init", "-q", "-b", "main", join(root, "work"));
  git("-C", join(root, "work"), "commit", "-q", "--allow-empty", "-m", "First");
  git("clone", "-q", "--bare", join(root, "work"), join(root, "ada/shop.git"));
  git("-C", join(root, "ada/shop.git"), "config", "http.receivepack", "true");
  const pulls: { number: number; title: string; head: { ref: string; sha: string }; state: string; html_url: string; body: string }[] = [];
  const asked: string[] = [];

  const server: Bun.Server<undefined> = Bun.serve({
    port: 0, hostname: "127.0.0.1",
    async fetch(req): Promise<Response> {
      const url = new URL(req.url);
      const auth = req.headers.get("authorization") ?? "";
      asked.push(`${req.method} ${url.pathname}`);
      if (url.pathname.startsWith("/api/v1/")) {
        const path = url.pathname.slice("/api/v1/".length);
        if (path === "version") return Response.json({ version: "1.26.0" });
        if (auth !== `token ${TOKEN}`) return Response.json({ message: "no such token" }, { status: 401 });
        if (path === "user") return Response.json({ login: "ada", full_name: "Ada L", email: "ada@example.com" });
        if (path === "user/repos") return Response.json([{ full_name: "ada/shop", clone_url: `${server.url.origin}/ada/shop.git`, private: true, updated_at: "2026-01-01T00:00:00Z" }]);
        if (path === "repos/ada/shop/issues") return Response.json([{ number: 7, title: "Say hello", body: "Politely.", html_url: `${server.url.origin}/ada/shop/issues/7`, labels: [{ name: "easy" }], user: { login: "bob" }, updated_at: "2026-01-02T01:00:00+01:00", comments: 2, assignees: null }]);
        if (path === "repos/ada/shop/pulls" && req.method === "POST") {
          const p = (await req.json()) as { title: string; head: string; body: string };
          if (pulls.some((x) => x.head.ref === p.head && x.state === "open")) return Response.json({ message: "it exists" }, { status: 409 });
          const number = pulls.length + 1;
          pulls.push({ number, title: p.title, body: p.body, state: "open", head: { ref: p.head, sha: git("-C", join(root, "ada/shop.git"), "rev-parse", p.head) }, html_url: `${server.url.origin}/ada/shop/pulls/${number}` });
          return Response.json(pulls.at(-1), { status: 201 });
        }
        if (path === "repos/ada/shop/pulls") return Response.json(pulls);
        const [, number, what] = /^repos\/ada\/shop\/pulls\/(\d+)(?:\/(\w+))?$/.exec(path) ?? [];
        if (number && !what) return Response.json(pulls[Number(number) - 1]);
        if (what === "reviews") return Response.json([{ id: 1, body: "Nearly", user: { login: "bob" }, comments_count: 1 }]);
        if (/reviews\/1\/comments$/.test(path)) return Response.json([{ body: "Here", path: "a.txt", position: 3, user: { login: "bob" } }, { body: "Done already", path: "a.txt", resolver: { login: "ada" }, user: { login: "bob" } }]);
        if (/commits\/\w+\/status$/.test(path)) return Response.json({ statuses: [{ status: "failure", context: "test", target_url: "https://ci.example/1" }, { status: "success", context: "lint" }] });
        if (/issues\/\d+\/comments$/.test(path)) return Response.json([{ body: "Thanks", user: { login: "eve" } }]);
        return Response.json({ message: "not here" }, { status: 404 });
      }
      if (auth !== `Basic ${btoa(`ada:${TOKEN}`)}`) return new Response("", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="x"' } });
      const cgi = Bun.spawn(["git", "http-backend"], {
        stdin: new Uint8Array(await req.arrayBuffer()), stdout: "pipe", stderr: "ignore",
        env: { PATH: process.env.PATH!, HOME: root, GIT_PROJECT_ROOT: root, GIT_HTTP_EXPORT_ALL: "1", REMOTE_USER: "ada", REQUEST_METHOD: req.method, PATH_INFO: url.pathname, QUERY_STRING: url.search.slice(1), CONTENT_TYPE: req.headers.get("content-type") ?? "", HTTP_CONTENT_ENCODING: req.headers.get("content-encoding") ?? "", HTTP_GIT_PROTOCOL: req.headers.get("git-protocol") ?? "" },
      });
      const out = new Uint8Array(await new Response(cgi.stdout).arrayBuffer());
      const end = Buffer.from(out).indexOf("\r\n\r\n");
      const headers = new Headers(Buffer.from(out.subarray(0, end)).toString().split("\r\n").map((h) => h.split(/:\s*/, 2) as [string, string]));
      const status = Number(headers.get("status")?.split(" ")[0]) || 200;
      headers.delete("status");
      return new Response(out.subarray(end + 4), { status, headers });
    },
  });
  return { url: server.url.origin, repo: `${server.url.origin}/ada/shop.git`, pulls, asked, dir: join(root, "ada/shop.git"), git, stop: () => server.stop(true) };
}
