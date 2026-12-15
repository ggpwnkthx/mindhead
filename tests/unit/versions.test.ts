import { afterEach, beforeEach, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { OFFLINE } from "../home.ts";
import { paths } from "../../src/core/paths.ts";
import { harness } from "../../src/core/harnesses.ts";
import type { Controller as ControllerType } from "../../src/core/controller.ts";
import { latest } from "../../src/core/versions.ts";
import { whatWentWrong } from "../../src/engine/engine.ts";
import { newest } from "../../src/shared/types.ts";

const { Controller } = await import("../../src/core/controller.ts");

let app: ControllerType;
let answer: (name: string) => Response;
let server: ReturnType<typeof Bun.serve>;
beforeEach(() => {
  server = Bun.serve({ port: 0, fetch: (req) => answer(decodeURIComponent(new URL(req.url).pathname)) });
  writeFileSync(paths.configFile(), JSON.stringify({ build: { registry: server.url.href }, modelCatalog: "" }));
  app = new Controller();
});
afterEach(() => {
  for (const x of app.store.settings.all()) app.store.settings.delete(x.id);
  app.store.close(); server.stop(true); writeFileSync(paths.configFile(), OFFLINE);
});

test("the latest version, from the registry that images are built from", async () => {
  answer = (path) => Response.json({ version: path === "/@openai/codex/latest" ? "1.2.3" : "4.5.6-beta.1" });
  expect([await latest("@openai/codex"), await latest("x")]).toEqual(["1.2.3", "4.5.6-beta.1"]);
  // It becomes a word in a shell command.
  for (const bad of ["1.2.3; rm -rf /", "$(id)", "latest", 7, undefined]) {
    answer = () => Response.json({ version: bad });
    await expect(latest("x")).rejects.toThrow("isn't a version");
  }
});

test("what is known stays when the registry can't say", async () => {
  answer = (path) => (path.includes("codex") ? new Response("", { status: 500 }) : Response.json({ version: "2.0.0" }));
  await app.versions.check();
  expect([app.versions.of("claude"), app.versions.of("codex"), app.versions.of("shell")]).toEqual(["2.0.0", undefined, undefined]);
  expect(app.versions.problem).toContain("500 for @openai/codex");
  answer = () => Response.json({ version: "3.0.0" });
  await app.versions.check("codex");
  expect([app.versions.of("claude"), app.versions.of("codex"), app.versions.problem]).toEqual(["2.0.0", "3.0.0", undefined]);
});

test("a person's file can hold a harness at a version", () => {
  const h = harness("codex");
  expect(app.versions.isFree(h)).toBe(true);
  for (const npm of ["@openai/codex@0.180.0", "https://example.com/x.tgz", "github:a/b", "", undefined]) expect(app.versions.isFree({ ...h, npm })).toBe(false);
});

test("which version an agent gets where", () => {
  const h = { version: "3.0.0", stuck: [{ hostId: "a", version: "2.0.0", why: "x" }] } as any;
  expect([newest(h, "a"), newest(h, "b"), newest(undefined, "a")]).toEqual(["2.0.0", "3.0.0", undefined]);
});

test("why an image couldn't be built, in the words of what failed", () => {
  const docker = `#9 [2/2] RUN set -eu; npm install\n#9 3.456 npm error code ETARGET\n#9 3.457 npm error notarget No matching version found for x@9.9.9.\n#9 3.457 npm error notarget In most cases\n#9 3.458 npm error A complete log of this run can be found in: /root/.npm/x\n------\n  23 | >>> esac; \\\nERROR: failed to build: failed to solve: process "/bin/sh -c set -eu"`;
  expect(whatWentWrong(docker)).toBe("No matching version found for x@9.9.9.\nIn most cases");
  expect(whatWentWrong('Error: building at STEP "RUN x": exit status 1')).toBeUndefined();
  expect(whatWentWrong("E: Unable to locate package nope")).toBe("E: Unable to locate package nope");
});
