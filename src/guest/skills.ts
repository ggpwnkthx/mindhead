import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { reservedSkill, checkSkillName, checkSkillPath, type GivenSkill } from "../shared/skills.ts";

type Kept = { rev: string; by: string; folder: string };

/** A person can remove a skill and make another of the same name. Don't take that one back. */
function folder(path: string): string | undefined {
  const st = lstatSync(path, { throwIfNoEntry: false });
  return st && (st.isDirectory() ? `${st.ino}:${st.birthtimeMs}` : "");
}

/** Recover a lost record only for an exact copy, with no extra files or links. */
function matches(path: string, { files, exec }: GivenSkill): boolean {
  const dirs = new Set([path]);
  try {
    for (const [name, data] of Object.entries(files)) {
      let parent = path;
      for (const part of name.split("/").slice(0, -1)) {
        parent = join(parent, part);
        if (!folder(parent)) return false;
        dirs.add(parent);
      }
      const file = join(path, name), st = lstatSync(file);
      if (!st.isFile() || st.size !== Buffer.byteLength(data, "base64") || !!(st.mode & 0o111) !== exec.includes(name)) return false;
      if (!readFileSync(file).equals(Buffer.from(data, "base64"))) return false;
    }
    return [...dirs].reduce((n, dir) => n + readdirSync(dir).length, 0) === Object.keys(files).length + dirs.size - 1;
  } catch { return false; }
}

export class Skills {
  private readonly record: string;
  private readonly have = new Map<string, Kept>();

  constructor(private readonly home: string, private readonly dir?: string) {
    this.record = join(home, ".mindhead/skills.json");
    try {
      const kept: Record<string, Kept> = JSON.parse(readFileSync(this.record, "utf8"));
      // The workspace can write this file. What we couldn't have written ourselves is no record at all.
      for (const [id, value] of Object.entries(kept ?? {})) {
        const { rev, by, folder: keptFolder } = (value ?? {}) as Partial<Kept>;
        if (typeof rev !== "string" || typeof by !== "string" || typeof keptFolder !== "string") continue;
        // Take back a library copy from before the name was reserved.
        if (id === "find-skills") {
          const path = join(this.root(), id);
          if (keptFolder && keptFolder === folder(path)) rmSync(path, { recursive: true });
          continue;
        }
        try { this.have.set(checkSkillName(id), { rev, by, folder: keptFolder }); } catch { /* Not a name we would have given it. */ }
      }
    } catch { /* Without a record there's nothing we can take back. */ }
  }

  root(): string {
    if (!this.dir) throw new Error("set a skills folder for this harness");
    let root = this.home;
    for (const part of checkSkillPath(this.dir).split("/")) {
      root = join(root, part);
      if (folder(root) === "") throw new Error(`use a directory, not a file or link, for ${root}`);
      mkdirSync(root, { recursive: true });
    }
    return root;
  }

  plan(by: string, skills: Pick<GivenSkill, "id" | "rev">[]) {
    const root = this.root(), need: string[] = [], skipped: string[] = [];
    const next = new Map(skills.filter((s) => !reservedSkill(s.id)).map((s) => [checkSkillName(s.id), s.rev]));
    for (const [id, old] of this.have) if (old.by === by && !next.has(id)) {
      const path = join(root, id), current = folder(path);
      if (current && current === old.folder) rmSync(path, { recursive: true });
      this.have.delete(id);
    }
    for (const [id, rev] of next) {
      const current = folder(join(root, id)), old = this.have.get(id);
      if (current === "") skipped.push(id);
      else if (!current || current !== old?.folder || old.rev !== rev) need.push(id);
      else this.have.set(id, { ...old, by });
    }
    this.save();
    return { need, skipped };
  }

  put(by: string, skill: GivenSkill) {
    const id = checkSkillName(skill.id);
    for (const path of [...Object.keys(skill.files), ...skill.exec]) checkSkillPath(path);
    const path = join(this.root(), id), current = folder(path);
    if (current !== undefined && (!current || current !== this.have.get(id)?.folder)) {
      if (!current || !matches(path, skill) || folder(path) !== current) return { skipped: [id] };
    } else this.write(path, current, skill);
    this.have.set(id, { by, rev: skill.rev, folder: folder(path)! });
    this.save();
    return { skipped: [] };
  }

  private save(): void {
    mkdirSync(dirname(this.record), { recursive: true, mode: 0o700 });
    const temp = `${this.record}.${crypto.randomUUID()}.new`;
    writeFileSync(temp, JSON.stringify(Object.fromEntries(this.have)), { flag: "wx" });
    renameSync(temp, this.record);
  }

  /** Start with an empty folder: no old files to keep or links to follow. */
  private write(path: string, current: string | undefined, { files, exec }: GivenSkill): void {
    const temp = mkdtempSync(`${path}.new-`);
    try {
      for (const [file, data] of Object.entries(files)) {
        const dest = join(temp, file);
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, Buffer.from(data, "base64"), { flag: "wx" });
        chmodSync(dest, exec.includes(file) ? 0o755 : 0o644);
      }
      if (folder(path) !== current) throw new Error(`the folder ${path} changed while copying the skill; try again`);
      if (current) rmSync(path, { recursive: true });
      renameSync(temp, path);
    } finally { rmSync(temp, { recursive: true, force: true }); }
  }
}
