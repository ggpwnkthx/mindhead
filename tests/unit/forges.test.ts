import { afterAll, expect, test } from "bun:test";
import { startForge, TOKEN } from "../forge.ts";

// Nothing of this machine's own git may help out.
Object.assign(process.env, { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" });
const { check, createPr, feedbackPrompt, gitEnv, issues, look, prStatus, repos } = await import("../../src/core/forges.ts");
const { Mirror } = await import("../../src/core/repos.ts");

const forge = startForge();
afterAll(forge.stop);

test("a server says what it is, and whose a token is", async () => {
  const host = await look(forge.url);
  expect(host).toMatchObject({ kind: "gitea", url: forge.url, tokenPage: `${forge.url}/user/settings/applications` });
  expect(await check(host, TOKEN)).toMatchObject({ account: "ada", login: { kind: "gitea", username: "ada", name: "Ada L", email: "ada@example.com" } });
  expect(check(host, "bad")).rejects.toThrow("doesn't accept the login");
  // These are known without asking.
  expect(await look("gitlab.com")).toMatchObject({ kind: "gitlab", name: "GitLab", needs: "api" });
  expect(await look("https://bitbucket.org/")).toMatchObject({ kind: "bitbucket", asksUser: expect.any(String) });
});

test("a private repository: only with the login, there and back", async () => {
  const project = { id: "p1", source: forge.repo };
  await expect(new Mirror(project).update()).rejects.toThrow(`mindhead login ${new URL(forge.url).host}`);
  const { login } = await check(await look(forge.url), TOKEN);
  const wrong = new Mirror({ ...project, id: "p2" }, (remote) => gitEnv(login, "bad", remote));
  await expect(wrong.update()).rejects.toThrow("may not reach this repository");

  const mirror = new Mirror({ ...project, id: "p3" }, (remote) => gitEnv(login, TOKEN, remote));
  await mirror.update();
  expect(await mirror.defaultBranch()).toBe("main");
  await mirror.publish("refs/heads/main", "mindhead/x");
  expect(forge.git("-C", forge.dir, "branch", "--list", "mindhead/x")).toContain("mindhead/x");
  // Its address over SSH leads to the same place.
  const ssh = new Mirror({ id: "p4", source: "ssh://git@127.0.0.1:2222/ada/shop.git" }, (remote) => gitEnv(login, TOKEN, remote));
  await ssh.update();
  expect(await ssh.branches()).toContain("mindhead/x");
});

test("a pull request, once per branch, and what people say to it", async () => {
  const f = { kind: "gitea" as const, url: forge.url, path: "ada/shop", token: TOKEN };
  const p = { branch: "mindhead/x", base: "main", title: "Hello", body: "Closes #7" };
  const made = await createPr(f, p);
  expect(made).toEqual({ number: 1, url: `${forge.url}/ada/shop/pulls/1` });
  expect(await createPr(f, p)).toEqual(made);
  const status = await prStatus(f, 1);
  expect(status).toMatchObject({ state: "OPEN", failing: [{ name: "test" }] });
  expect(status.comments).toEqual([{ author: "bob", body: "Nearly" }, { author: "eve", body: "Thanks" }, { author: "bob", body: "Here", path: "a.txt", line: 3 }]);
  expect(feedbackPrompt(status)).toContain("bob on a.txt:3: Here");
  expect(await issues(f)).toEqual([{ number: 7, title: "Say hello", body: "Politely.", url: `${forge.url}/ada/shop/issues/7`, labels: ["easy"] }]);
  expect(await repos({ kind: "gitea", url: forge.url, username: "ada" }, TOKEN)).toMatchObject([{ name: "ada/shop", url: forge.repo, private: true }]);
  expect(issues({ ...f, token: "bad" })).rejects.toThrow("doesn't accept the login");
});
