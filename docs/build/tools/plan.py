#!/usr/bin/env python3
"""Plan tool. Reads and updates the build plan in docs/build/.

Commands:
  next                 print the next action
  card <task-id>       print one task card with its sprint header
  req <ID> [<ID> ...]  print requirements and their verification text
  start <task-id>      record that a task is in work
  done <task-id>       record that a task is complete
  block <task-id> <Q-n>   record that a task waits for an answer
  unblock <task-id>    remove the block of a task
  sprint-done <sprint-id>      check off a sprint
  milestone-done <milestone>   check off a milestone
  status               print counts for each sprint
  check [<sprint-file> ...]    examine the plan files for format errors
"""
import datetime
import os
import re
import sys

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(BUILD))
SPECS = os.path.join(ROOT, "docs", "specs")
PROGRESS = os.path.join(BUILD, "progress.md")
ROADMAP = os.path.join(BUILD, "roadmap.md")
DIRS = {"M0": "m0-foundation", "M1": "m1-hosts", "M2": "m2-workspace", "M3": "m3-agent",
        "M4": "m4-window", "M5": "m5-orchestration", "M6": "m6-release"}
TASK_RE = re.compile(r"^(M\d)-S(\d+)-T(\d\d)$")
SPRINT_RE = re.compile(r"^(M\d)-S(\d+)$")
MAX_CARD_LINES = 70
MAX_STEPS = 8
MAX_REQS = 12
CARD_FIELDS = ["Size", "Depends on", "Implements", "Read", "Files"]
CARD_PARTS = ["**Goal.**", "**Steps**", "**Tests**", "**Acceptance**", "**Done when**"]
HEAD_FIELDS = ["Milestone", "Sprint", "Depends on", "Requirements", "Specifications", "Tasks",
               "New dependencies"]
SECTIONS = ["## Goal", "## Prerequisites", "## Deliveries", "## Tasks", "## Carried",
            "## Not by test", "## Sprint check", "## Demonstration"]


def die(msg):
    print("ERROR " + msg)
    sys.exit(2)


def sprint_path(sprint):
    m = SPRINT_RE.match(sprint)
    if not m or m.group(1) not in DIRS:
        die("not a sprint identifier: " + sprint)
    return os.path.join(BUILD, DIRS[m.group(1)], "sprint-%02d.md" % int(m.group(2)))


def rel(path):
    return os.path.relpath(path, ROOT)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


# ---------- requirement sets ----------

def parse_reqs(text):
    """'ISO 1-24, 40; DAT 20-29' -> set of 'ISO-1' ... ; 'none' -> empty set."""
    out = set()
    text = text.strip()
    if text in ("", "none"):
        return out
    for group in text.split(";"):
        group = group.strip()
        m = re.match(r"^([A-Z]{3}) (.+)$", group)
        if not m:
            raise ValueError("bad requirement group: " + group)
        for part in m.group(2).split(","):
            part = part.strip()
            r = re.match(r"^(\d+)(?:-(\d+))?$", part)
            if not r:
                raise ValueError("bad requirement range: " + part)
            lo = int(r.group(1))
            hi = int(r.group(2) or lo)
            for n in range(lo, hi + 1):
                out.add("%s-%d" % (m.group(1), n))
    return out


def parse_ids(text):
    """'ISO-1, ISO-2' -> list."""
    text = text.strip()
    if text in ("", "none"):
        return []
    ids = [x.strip() for x in text.split(",")]
    for i in ids:
        if not re.match(r"^[A-Z]{3}-\d+$", i):
            raise ValueError("bad requirement identifier: " + i)
    return ids


def spec_index():
    """prefix -> (path, set of ids)."""
    index = {}
    for base, _, files in sorted(os.walk(SPECS)):
        for name in sorted(files):
            if not name.endswith(".md"):
                continue
            path = os.path.join(base, name)
            lines = read(path)
            prefix = None
            for line in lines:
                if line.startswith("Identifier:"):
                    prefix = line.split()[1]
                    break
            if not prefix:
                continue
            ids = set()
            for line in lines:
                m = re.match(r"^- \*\*(%s-\d+)\*\*" % prefix, line)
                if m:
                    ids.add(m.group(1))
            index[prefix] = (path, ids)
    return index


# ---------- sprint files ----------

def parse_sprint(path):
    lines = read(path)
    head = {}
    cards = []
    cur = None
    in_tasks = False
    for n, line in enumerate(lines):
        if line.startswith("## "):
            in_tasks = line.strip() == "## Tasks"
            if cur:
                cur["end"] = n
                cur = None
            continue
        if not in_tasks and not cards:
            m = re.match(r"^([A-Z][A-Za-z ]+): (.*)$", line)
            if m and m.group(1) in HEAD_FIELDS:
                head[m.group(1)] = m.group(2).strip()
        if in_tasks and line.startswith("### "):
            if cur:
                cur["end"] = n
            parts = line[4:].split(" ", 1)
            cur = {"id": parts[0], "title": parts[1] if len(parts) > 1 else "",
                   "start": n, "end": len(lines), "fields": {}}
            cards.append(cur)
            continue
        if cur:
            m = re.match(r"^- ([A-Z][a-z ]+): (.*)$", line)
            if m and m.group(1) in CARD_FIELDS and m.group(1) not in cur["fields"]:
                cur["fields"][m.group(1)] = m.group(2).strip()
    for c in cards:
        body = lines[c["start"]:c["end"]]
        while body and body[-1].strip() == "":
            body.pop()
        c["lines"] = body
    return {"head": head, "cards": cards, "lines": lines}


def deps(card):
    text = card["fields"].get("Depends on", "none")
    return [] if text == "none" else [x.strip() for x in text.split(",")]


# ---------- progress file ----------

def load_progress():
    lines = read(PROGRESS)
    sprints, milestones, state, blocks = [], [], {}, {}
    section = ""
    for line in lines:
        if line.startswith("## "):
            section = line[3:].strip()
            continue
        m = re.match(r"^- \[( |x)\] (M\d(?:-S\d+)?) ", line)
        if m and section == "Sprints":
            sprints.append((m.group(2), m.group(1) == "x"))
        elif m and section == "Milestones":
            milestones.append((m.group(2), m.group(1) == "x"))
        elif section == "Task log":
            p = line.split()
            if len(p) >= 3 and TASK_RE.match(p[1]):
                state[p[1]] = p[2]
                if p[2] == "blocked" and len(p) > 3:
                    blocks[p[1]] = p[3]
    return {"lines": lines, "sprints": sprints, "milestones": milestones,
            "state": state, "blocks": blocks}


def append_log(text):
    lines = read(PROGRESS)
    while lines and lines[-1].strip() == "":
        lines.pop()
    lines.append("%s %s" % (datetime.date.today().isoformat(), text))
    with open(PROGRESS, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def tick(section, ident):
    lines = read(PROGRESS)
    cur = ""
    hit = False
    for n, line in enumerate(lines):
        if line.startswith("## "):
            cur = line[3:].strip()
        if cur == section and line.startswith("- [ ] %s " % ident):
            lines[n] = line.replace("- [ ]", "- [x]", 1)
            hit = True
    if not hit:
        die("%s is not an open entry of the section %s" % (ident, section))
    with open(PROGRESS, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def find_card(task):
    m = TASK_RE.match(task)
    if not m:
        die("not a task identifier: " + task)
    sprint = "%s-S%d" % (m.group(1), int(m.group(2)))
    path = sprint_path(sprint)
    if not os.path.exists(path):
        die("no sprint file " + rel(path))
    sp = parse_sprint(path)
    for c in sp["cards"]:
        if c["id"] == task:
            return sprint, path, sp, c
    die("no card %s in %s" % (task, rel(path)))


# ---------- commands ----------

def cmd_next():
    pr = load_progress()
    for sprint, done in pr["sprints"]:
        if done:
            continue
        ms = sprint.split("-")[0]
        path = sprint_path(sprint)
        if not os.path.exists(path):
            print("NO-PLAN %s  The sprint file %s does not exist. Stop and tell the person."
                  % (sprint, rel(path)))
            return
        sp = parse_sprint(path)
        state = pr["state"]
        for c in sp["cards"]:
            if state.get(c["id"]) == "started":
                print("RESUME %s  %s" % (c["id"], c["title"]))
                print("Show the card: python3 docs/build/tools/plan.py card " + c["id"])
                return
        waiting = []
        for c in sp["cards"]:
            st = state.get(c["id"])
            if st == "done":
                continue
            if st == "blocked":
                waiting.append("%s waits for %s" % (c["id"], pr["blocks"].get(c["id"], "?")))
                continue
            missing = [d for d in deps(c) if state.get(d) != "done"]
            if missing:
                waiting.append("%s waits for %s" % (c["id"], ", ".join(missing)))
                continue
            print("TASK %s  %s" % (c["id"], c["title"]))
            print("Show the card: python3 docs/build/tools/plan.py card " + c["id"])
            return
        if waiting:
            print("BLOCKED %s  No task of this sprint can start. Stop and tell the person." % sprint)
            for w in waiting:
                print("  " + w)
            return
        print("SPRINT-CHECK %s  All tasks are done. Run the sprint check and the demonstration of %s."
              % (sprint, rel(path)))
        return
    for ms, done in pr["milestones"]:
        if not done:
            print("MILESTONE-DEMO %s  All sprints are done. Run the exit demonstration of %s in docs/build/roadmap.md."
                  % (ms, ms))
            return
    print("COMPLETE  The plan has no open item.")


def cmd_card(task):
    sprint, path, sp, c = find_card(task)
    print("Sprint file: %s (lines %d to %d)" % (rel(path), c["start"] + 1, c["start"] + len(c["lines"])))
    for k in ("Sprint", "Requirements", "Specifications"):
        print("%s: %s" % (k, sp["head"].get(k, "?")))
    print()
    print("\n".join(c["lines"]))


def id_in_text(rid, text):
    prefix, num = rid.split("-")
    num = int(num)
    if re.search(r"\b%s\b(?!\d)" % re.escape(rid), text):
        return True
    for m in re.finditer(r"\b%s-(\d+) to %s-(\d+)\b" % (prefix, prefix), text):
        if int(m.group(1)) <= num <= int(m.group(2)):
            return True
    return False


def blocks_of(lines):
    """Split lines into list items and table rows; an indented line continues an item."""
    out, cur = [], None
    for line in lines:
        if line.startswith("- ") or line.startswith("|"):
            cur = [line]
            out.append(cur)
        elif cur is not None and line.startswith("  ") and not cur[0].startswith("|"):
            cur.append(line)
        elif line.strip() == "" and cur is not None and not cur[0].startswith("|"):
            cur.append(line)
        else:
            cur = None
    return ["\n".join(b).rstrip() for b in out]


def cmd_req(ids):
    index = spec_index()
    for rid in ids:
        prefix = rid.split("-")[0]
        if prefix not in index or rid not in index[prefix][1]:
            print("ERROR no requirement %s in docs/specs" % rid)
            continue
        path = index[prefix][0]
        lines = read(path)
        s5 = next(i for i, l in enumerate(lines) if l.startswith("## 5"))
        s6 = next(i for i, l in enumerate(lines) if l.startswith("## 6"))
        print("== %s  (%s)" % (rid, rel(path)))
        for b in blocks_of(lines[s5:s6]):
            if b.startswith("- **%s**" % rid):
                print(b)
        print("-- verification")
        found = False
        for b in blocks_of(lines[s6:]):
            first = b.split("\n")[0]
            key = first.split("|")[1] if first.startswith("|") else first.split("**")[1] if "**" in first else ""
            if id_in_text(rid, key):
                print(b)
                found = True
        if not found:
            print("(no verification text names %s; read section 6 of the file)" % rid)
        print()


def cmd_event(task, event, extra=""):
    find_card(task)
    pr = load_progress()
    st = pr["state"].get(task)
    if event == "done" and st == "done":
        die(task + " is already done")
    if event == "unblock":
        if st != "blocked":
            die(task + " is not blocked")
        event = "open"
    append_log(("%s %s %s" % (task, event, extra)).strip())
    print("OK %s %s" % (task, event))


def cmd_sprint_done(sprint):
    pr = load_progress()
    sp = parse_sprint(sprint_path(sprint))
    left = [c["id"] for c in sp["cards"] if pr["state"].get(c["id"]) != "done"]
    if left:
        die("tasks not done: " + ", ".join(left))
    tick("Sprints", sprint)
    print("OK %s checked off" % sprint)


def cmd_milestone_done(ms):
    pr = load_progress()
    left = [s for s, d in pr["sprints"] if s.startswith(ms + "-") and not d]
    if left:
        die("sprints not done: " + ", ".join(left))
    tick("Milestones", ms)
    print("OK %s checked off" % ms)


def cmd_status():
    pr = load_progress()
    for sprint, done in pr["sprints"]:
        path = sprint_path(sprint)
        if not os.path.exists(path):
            print("%-7s no sprint file" % sprint)
            continue
        cards = parse_sprint(path)["cards"]
        n = sum(1 for c in cards if pr["state"].get(c["id"]) == "done")
        print("%-7s %s %d/%d tasks" % (sprint, "done" if done else "open", n, len(cards)))


# ---------- check ----------

def roadmap_sprints():
    """sprint id -> (title, requirement text); also the deferred identifiers."""
    out, deferred = {}, set()
    cur = None
    section = ""
    for line in read(ROADMAP):
        if line.startswith("## "):
            section = line[3:].strip()
        m = re.match(r"^### (M\d-S\d+) (.+)$", line)
        if m:
            cur = m.group(1)
            out[cur] = [m.group(2).strip(), None]
            continue
        m = re.match(r"^- Requirements: (.*)$", line)
        if m and cur:
            out[cur][1] = m.group(1)
        m = re.match(r"^\| ([A-Z]{3}-\d+) \|", line)
        if m and section == "Deferred":
            deferred.add(m.group(1))
    return out, deferred


def check_roadmap(errors):
    index = spec_index()
    every = set()
    for _, ids in index.values():
        every |= ids
    road, deferred = roadmap_sprints()
    seen = {}
    for sprint, (title, text) in road.items():
        if text is None:
            errors.append("roadmap: %s has no Requirements line" % sprint)
            continue
        try:
            ids = parse_reqs(text)
        except ValueError as e:
            errors.append("roadmap: %s: %s" % (sprint, e))
            continue
        for i in ids:
            if i not in every:
                errors.append("roadmap: %s names %s, which is not in docs/specs" % (sprint, i))
            if i in seen:
                errors.append("roadmap: %s is in %s and in %s" % (i, seen[i], sprint))
            seen[i] = sprint
    for i in deferred:
        if i in seen:
            errors.append("roadmap: %s is deferred and also in %s" % (i, seen[i]))
    left = sorted(every - set(seen) - deferred)
    if left:
        errors.append("roadmap: requirements without a sprint: " + ", ".join(left))
    pr = load_progress()
    if [s for s, _ in pr["sprints"]] != list(road):
        errors.append("progress.md: the list of sprints is not the list of roadmap.md")
    return road, every


def check_sprint(path, road, every, errors):
    name = rel(path)
    sp = parse_sprint(path)
    head, lines = sp["head"], sp["lines"]

    def err(msg):
        errors.append("%s: %s" % (name, msg))

    for f in HEAD_FIELDS:
        if f not in head:
            err("header field missing: " + f)
    sprint = head.get("Sprint", "")
    if not SPRINT_RE.match(sprint) or sprint_path(sprint) != os.path.abspath(path):
        err("the field Sprint does not agree with the file name")
        return
    if not lines[0].startswith("# %s " % sprint):
        err("line 1 must be '# %s <title>'" % sprint)
    pos = -1
    for s in SECTIONS:
        idx = [n for n, l in enumerate(lines) if l.strip() == s]
        if len(idx) != 1:
            err("section missing or repeated: " + s)
        elif idx[0] < pos:
            err("section out of sequence: " + s)
        else:
            pos = idx[0]
    try:
        want = parse_reqs(head.get("Requirements", ""))
    except ValueError as e:
        err(str(e))
        want = set()
    if sprint in road and road[sprint][1] is not None and want != parse_reqs(road[sprint][1]):
        err("the field Requirements is not the same set as in roadmap.md")
    cards = sp["cards"]
    if head.get("Tasks") != str(len(cards)):
        err("the field Tasks says %s, the file has %d cards" % (head.get("Tasks"), len(cards)))
    if not 8 <= len(cards) <= 15:
        err("a sprint has 8 to 15 cards, this one has %d" % len(cards))
    covered = set()
    ids_before = []
    for k, c in enumerate(cards):
        cid = c["id"]
        if cid != "%s-T%02d" % (sprint, k + 1):
            err("card %d has the identifier %s, expected %s-T%02d" % (k + 1, cid, sprint, k + 1))
        body = c["lines"]
        text = "\n".join(body)
        if len(body) > MAX_CARD_LINES:
            err("%s has %d lines, the maximum is %d: split the card" % (cid, len(body), MAX_CARD_LINES))
        for f in CARD_FIELDS:
            if f not in c["fields"]:
                err("%s: field missing: %s" % (cid, f))
        if c["fields"].get("Size") not in ("small", "medium"):
            err("%s: Size must be small or medium" % cid)
        for d in deps(c):
            if d not in ids_before:
                err("%s: depends on %s, which is not an earlier card of this sprint" % (cid, d))
        try:
            impl = parse_ids(c["fields"].get("Implements", ""))
        except ValueError as e:
            err("%s: %s" % (cid, e))
            impl = []
        if len(impl) > MAX_REQS:
            err("%s implements %d requirements, the maximum is %d" % (cid, len(impl), MAX_REQS))
        for i in impl:
            if i not in every:
                err("%s: %s is not in docs/specs" % (cid, i))
            elif i not in want:
                err("%s: %s is not a requirement of this sprint" % (cid, i))
        covered |= set(impl)
        p = -1
        for part in CARD_PARTS:
            q = text.find("\n" + part)
            if q < 0:
                err("%s: part missing: %s" % (cid, part))
            elif q < p:
                err("%s: part out of sequence: %s" % (cid, part))
            else:
                p = q
        steps = re.findall(r"^\d+\. ", text.split("**Steps**")[-1].split("**Tests**")[0], re.M)
        if not steps:
            err("%s: no numbered step" % cid)
        if len(steps) > MAX_STEPS:
            err("%s has %d steps, the maximum is %d" % (cid, len(steps), MAX_STEPS))
        tests = text.split("**Tests**")[-1].split("**Acceptance**")[0]
        rows = [r for r in re.findall(r"^\| `([^`]+)` \|", tests, re.M)]
        if impl and not rows:
            err("%s: no test row; a card with requirements names its tests" % cid)
        for r in rows:
            if impl and not re.match(r"^[A-Z]{3}-\d+( [A-Z]{3}-\d+)*: ", r):
                err("%s: test name does not start with requirement identifiers and a colon: %s" % (cid, r))
        named = set(re.findall(r"[A-Z]{3}-\d+", " ".join(r.split(":")[0] for r in rows)))
        for i in impl:
            if i not in named:
                err("%s: no test name starts with %s" % (cid, i))
        acc = text.split("**Acceptance**")[-1].split("**Done when**")[0]
        if "```sh" not in acc or "Expected:" not in acc:
            err("%s: Acceptance needs a sh block and a line 'Expected:'" % cid)
        if not re.search(r"^- \[ \] ", text.split("**Done when**")[-1], re.M):
            err("%s: Done when needs checklist items" % cid)
        ids_before.append(cid)
    carried = set()
    section = ""
    for line in lines:
        if line.startswith("## "):
            section = line.strip()
        m = re.match(r"^\| ([A-Z]{3}-\d+) \|(.*)\|\s*$", line)
        if not m:
            continue
        if section == "## Carried":
            carried.add(m.group(1))
            target = m.group(2).split("|")[-1].strip()
            if target not in road:
                err("Carried: %s names the sprint %s, which is not in roadmap.md" % (m.group(1), target))
            elif list(road).index(target) <= list(road).index(sprint):
                err("Carried: %s names %s, which is not a later sprint" % (m.group(1), target))
        if section in ("## Carried", "## Not by test") and m.group(1) not in want:
            err("%s: %s is not a requirement of this sprint" % (section[3:], m.group(1)))
    missing = sorted(want - covered - carried)
    if missing:
        err("requirements in no card and not carried: " + ", ".join(missing))
    stripped = [l.strip() for l in lines]
    for s in ("## Sprint check", "## Demonstration"):
        if s not in stripped:
            continue
        start = stripped.index(s) + 1
        end = next((n for n in range(start, len(lines)) if lines[n].startswith("## ")), len(lines))
        seg = "\n".join(lines[start:end])
        if "```sh" not in seg or "Expected:" not in seg:
            err("%s needs a sh block and a line 'Expected:'" % s[3:])
    if "bun run trace " + sprint not in "\n".join(lines):
        err("the sprint check must run 'bun run trace %s'" % sprint)

def cmd_check(paths):
    errors = []
    road, every = check_roadmap(errors)
    if not paths:
        for ms in DIRS.values():
            d = os.path.join(BUILD, ms)
            for f in sorted(os.listdir(d)):
                if re.match(r"^sprint-\d\d\.md$", f):
                    paths.append(os.path.join(d, f))
    for p in paths:
        check_sprint(os.path.abspath(p), road, every, errors)
    for e in errors:
        print("ERROR " + e)
    print("%d sprint files examined, %d errors" % (len(paths), len(errors)))
    sys.exit(1 if errors else 0)


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        sys.exit(2)
    cmd, args = argv[1], argv[2:]
    if cmd == "next":
        cmd_next()
    elif cmd == "card" and len(args) == 1:
        cmd_card(args[0])
    elif cmd == "req" and args:
        cmd_req(args)
    elif cmd in ("start", "done", "unblock") and len(args) == 1:
        cmd_event(args[0], {"start": "started"}.get(cmd, cmd))
    elif cmd == "block" and len(args) == 2 and re.match(r"^Q-\d+$", args[1]):
        cmd_event(args[0], "blocked", args[1])
    elif cmd == "sprint-done" and len(args) == 1:
        cmd_sprint_done(args[0])
    elif cmd == "milestone-done" and len(args) == 1:
        cmd_milestone_done(args[0])
    elif cmd == "status":
        cmd_status()
    elif cmd == "check":
        cmd_check(list(args))
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv)
