import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundleFailure, once } from "../../src/bundle.ts";
import { buildGuest } from "../../src/guest-bundle.ts";

test("a bundle that fails says why, and what to do about a package that isn't installed", async () => {
  const entry = join(mkdtempSync(join(tmpdir(), "mindhead-bundle-")), "main.ts");
  writeFileSync(entry, 'import { x } from "a-package-nobody-installed";\nconsole.log(x);\n');
  const err: Error = await buildGuest(entry).then(() => { throw new Error("it was bundled"); }, (e) => e);
  expect(err.message).toStartWith("The program for the workspaces couldn't be bundled: ");
  expect(err.message).toContain("a-package-nobody-installed");
  expect(err.message).toContain('Run "bun install" in ');
  expect(err.message).not.toBe("Bundle failed");

  writeFileSync(entry, "const x: number = ;\n");
  const broken: Error = await buildGuest(entry).then(() => { throw new Error("it was bundled"); }, (e) => e);
  expect(broken.message).toStartWith("The program for the workspaces couldn't be bundled: ");
  expect(broken.message).not.toContain("bun install");

  writeFileSync(entry, 'console.log("fine");\n');
  expect(await buildGuest(entry)).toContain("fine");
});

test("the reasons are plain lines, and only the first few", () => {
  const all = new AggregateError([new Error("one\n  two"), new Error("one two"), "three", { message: "four" }, new Error("five"), new Error("six")], "Bundle failed");
  expect(bundleFailure("It", all).message).toBe("It couldn't be bundled: one two; three; four; and 2 more.");
  expect(bundleFailure("It", new Error("no")).message).toBe("It couldn't be bundled: no.");
  expect(bundleFailure("It", new AggregateError([])).message).toBe("It couldn't be bundled: Bun gave no reason.");
});

test("what couldn't be made is made anew the next time, and what could is kept", async () => {
  let tries = 0;
  const made = once(async () => { if (++tries < 3) throw new Error(`try ${tries}`); return tries; });
  expect(made()).rejects.toThrow("try 1");
  await made().catch(() => {});
  // Both of those were one try, since the first hadn't failed yet when the second asked.
  await expect(made()).rejects.toThrow("try 2");
  expect(await made()).toBe(3);
  expect(await made()).toBe(3);
  expect(tries).toBe(3);
});

test("the program for the workspaces is bundled from this source", async () => {
  expect((await buildGuest()).length).toBeGreaterThan(100_000);
});
