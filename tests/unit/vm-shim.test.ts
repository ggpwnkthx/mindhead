import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Checkpoints } from "../../src/guest/checkpoints.ts";
import { git, init, snapshot } from "../../src/guest/repo.ts";
import { tempDir } from "../home.ts";

const cc = Bun.which(process.env.CC || "cc");
const python = Bun.which("python3");
const available = process.platform === "linux" && cc && python;
if (!available) console.log("Skipping VM bridge tests: they need Linux, a C compiler and python3.");

const images = join(import.meta.dir, "../../images");

if (available) describe("VM bridge", () => {
  const root = mkdtempSync(join(tmpdir(), "mindhead-vm-"));
  const shimDir = join(root, "shim");
  const realDir = join(root, "image-bin");
  const server = join(root, "vm.py");
  const shim = join(shimDir, "qemu-img");
  const absent = join(root, "missing");
  const address = `mindhead.vm.${process.pid}.${crypto.randomUUID()}`;
  const env = { ...process.env, PATH: `${shimDir}:${shimDir}:${realDir}`, MINDHEAD_VMS: undefined };
  const cmd = (args: string[], options: { env?: NodeJS.ProcessEnv; cwd?: string } = {}) => {
    const result = Bun.spawnSync(args, { stdin: "ignore", stdout: "pipe", stderr: "pipe", timeout: 4000, ...options });
    return { status: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() };
  };
  const check = (mode: string) => cmd([python!, "-I", server, mode]);
  const direct = String.raw`
import os, socket, sys
address, kind, cwd = sys.argv[1:]
if kind == "closed":
    fd = os.open(os.devnull, os.O_RDONLY)
    os.dup2(fd, 2)
    os.close(fd)
packet = os.fsencode(cwd) + b"\0qemu-img"
fds = [0, 1, 2]
with socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET) as sock:
    sock.settimeout(3)
    sock.connect("\0" + address)
    if kind == "gone":
        sys.exit(0)
    if kind == "malformed":
        packet = b"bad"
    if kind == "unknown":
        packet = os.fsencode(cwd) + b"\0unknown"
    if kind == "short":
        fds = [0, 1]
    if kind == "truncated":
        fds += [0] * 8
    if kind == "oversized":
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, 512 * 1024)
        packet = b"x" * (300 * 1024)
    if kind == "pipe":
        reader, writer = os.pipe()
        fds[2] = writer
    socket.send_fds(sock, [packet], fds)
    status = sock.recv(512)[0]
    if kind == "pipe":
        os.close(writer)
        os.write(2, os.read(reader, 512))
    sys.exit(status)
`;
  const raw = (kind: string) => cmd([python!, "-I", "-c", direct, address, kind, root]);

  async function withServer(run: () => void, limited = false) {
    const args = [python!, "-I", server];
    if (limited && process.getuid?.() === 0) {
      // Linux exempts root from RLIMIT_NPROC. Load the fixture before dropping UID.
      args.splice(2, 0, "-c", "import os, sys; code = compile(open(sys.argv[1], 'rb').read(), sys.argv[1], 'exec'); os.setuid(65534); sys.argv.pop(0); exec(code)");
    }
    const proc = Bun.spawn(limited
      ? ["bash", "-c", 'ulimit -S -u 1 && exec "$@"', "_", ...args]
      : args, { stdout: "ignore", stderr: "inherit" });
    try {
      expect(check("check")).toEqual({ status: 0, out: "", err: "" });
      run();
    } finally {
      proc.kill();
      await proc.exited;
    }
  }

  beforeAll(() => {
    mkdirSync(shimDir);
    mkdirSync(realDir);
    const source = join(root, "vm.c");
    writeFileSync(source, readFileSync(join(images, "vm.c"), "utf8").replaceAll("mindhead.vm", address));
    expect(cmd([cc!, "-Wall", "-Wextra", source, "-o", join(root, "vm")])).toEqual({ status: 0, out: "", err: "" });
    symlinkSync(join(root, "vm"), shim);
    symlinkSync(shim, join(realDir, "qemu-io"));
    symlinkSync(join(root, "vm"), join(shimDir, "qemu-io"));
    writeFileSync(join(realDir, "qemu-img"), "#!/bin/sh\nprintf '<%s>\\n' \"$@\"\n", { mode: 0o755 });
    // Give each run its own socket, a known-missing tool directory and, on a KVM
    // host, a known-missing device. Exercise the same server and check entry points.
    writeFileSync(server, readFileSync(join(images, "vm.py"), "utf8")
      .replaceAll("mindhead.vm", address)
      .replace('"/usr/bin/"', JSON.stringify(absent + "/"))
      .replace('os.open("/dev/kvm",', `os.open(${JSON.stringify(existsSync("/dev/kvm") ? absent : "/dev/kvm")},`));
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  test("uses the project command after the shim when VMs are off", () => {
    expect(cmd([shim, "a b", "", "--flag"], { env })).toEqual({ status: 0, out: "<a b>\n<>\n<--flag>\n", err: "" });
    const disabled = cmd([join(shimDir, "qemu-io")], { env });
    expect(disabled).toEqual({ status: 126, out: "", err: expect.stringMatching(/^Virtual machines aren't switched on[^\n]*\n$/) });
    expect(cmd([shim], { env: { ...env, MINDHEAD_VMS: "1" } })).toEqual({
      status: 126, out: "", err: expect.stringMatching(/^Virtual machine service unavailable[^\n]*\n$/),
    });
  });

  test("reports request refusals and keeps serving after malformed or abandoned requests", async () => {
    await withServer(() => {
      expect(raw("gone").status).toBe(0);
      for (const [kind, line] of [
        ["malformed", /^Invalid virtual machine request[^\n]*\n$/],
        ["unknown", /^Unknown virtual machine tool 'unknown'\n$/],
        ["short", /^$/], // No stderr descriptor arrived.
        ["closed", /^$/], // The descriptor arrived but is unwritable.
        ["truncated", /^Virtual machine request has truncated stream descriptors\n$/],
        ["oversized", /^Virtual machine request is too large\n$/],
      ] as const) {
        expect(raw(kind)).toEqual({ status: kind === "closed" ? 127 : 126, out: "", err: expect.stringMatching(line) });
      }
      // With the server listening, its tool wins over the project image's copy.
      expect(cmd([shim], { cwd: root, env })).toEqual({
        status: 127, out: "", err: expect.stringMatching(/^Cannot run qemu-img: [^\n]+\n$/),
      });
      const result = cmd([python!, "-I", "-c", direct, address, "cwd", join(root, "client-only\nfolder")]);
      expect(result).toEqual({
        status: 127, out: "", err: expect.stringMatching(/^Cannot use [^\n]+ in the VM container \(only \/workspace is shared\): [^\n]+\n$/),
      });
      expect(cmd([shim, ...Array<string>(3).fill("a".repeat(100000))], { env })).toEqual({
        status: 126, out: "", err: expect.stringMatching(/^Virtual machine request is too large[^\n]*\n$/),
      });
    });
  });

  test("survives a real failed fork and tells successive callers why", async () => {
    await withServer(() => {
      const refused = { status: 126, out: "", err: expect.stringMatching(/^VM service could not fork: [^\n]+\n$/) };
      if (process.getuid?.() !== 0) expect(raw("pipe")).toEqual(refused);
      expect(cmd([shim], { env })).toEqual(refused);
      const file = join(root, "fork-error");
      expect(cmd(["sh", "-c", '"$1" 2>"$2"', "_", shim, file])).toEqual({ status: 126, out: "", err: "" });
      expect(readFileSync(file, "utf8")).toMatch(/^VM service could not fork: [^\n]+\n$/);
      expect(check("check").status).toBe(0);
    }, true);
  });

  test("check succeeds with the service and check-kvm returns 3 for a missing device", async () => {
    await withServer(() => {
      expect(check("check-kvm")).toEqual({
        status: 3, out: "", err: "/dev/kvm can't be opened by the container's user (no such file or directory)\n",
      });
    });
  });

  test("both checks return 1 after waiting for a missing service", async () => {
    const start = performance.now();
    const results = await Promise.all(["check", "check-kvm"].map(async (mode) => {
      const proc = Bun.spawn([python!, "-I", server, mode], { stdout: "pipe", stderr: "pipe", timeout: 35000 });
      const [status, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
      return { status, out, err };
    }));
    expect(results).toEqual(Array(2).fill({ status: 1, out: "", err: "VM service did not start within 30 seconds\n" }));
    expect(performance.now() - start).toBeGreaterThanOrEqual(29900);
  }, 36000);
});

test("workspace setup excludes VM disks from both checkpoints and the saved snapshot", async () => {
  const root = tempDir("vm-checkpoints-");
  const mirror = join(root, "mirror");
  const work = join(root, "workspace");
  try {
    mkdirSync(mirror);
    await git(["init", "-q", "-b", "main"], { cwd: mirror });
    writeFileSync(join(mirror, ".gitignore"), "*.log\n");
    await git(["add", "."], { cwd: mirror });
    await git(["-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-qm", "first"], { cwd: mirror });
    const base = (await git(["rev-parse", "HEAD"], { cwd: mirror })).trim();
    await init({ branch: "agent", base }, work, mirror);
    writeFileSync(join(work, ".vms", "disk.qcow2"), "disk data");
    writeFileSync(join(work, "saved.txt"), "ordinary untracked work");
    expect(readFileSync(join(work, ".gitignore"), "utf8")).toBe("*.log\n");

    const { checkpoint } = await new Checkpoints(work).take({ why: "before" });
    const saved = await snapshot(work);
    expect(saved.dirty).toBe(true);
    for (const commit of [checkpoint.id, saved.commit]) {
      expect(await git(["ls-tree", "-r", "--name-only", commit], { cwd: work })).toBe(".gitignore\nsaved.txt\n");
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
