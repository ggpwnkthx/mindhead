#!/usr/bin/env python3
"""Plan tool. Reads and updates the build plan in docs/build/.

Commands for a work session:
  next                 print the next action
  card <task-id>       print one task card with its sprint header and the names that it uses
  req <ID> [<ID> ...]  print requirements and their verification text
  start <task-id>      record that a task is in work
  done <task-id>       record that a task is complete
  block <task-id> <Q-n>   record that a task waits for an answer
  unblock <task-id>    remove the block of a task
  sprint-done <sprint-id>      check off a sprint
  milestone-done <milestone>   check off a milestone
  status               print counts for each sprint

Commands for a writer of the plan:
  check                        examine all plan files; print counts for each file and milestone
  check <sprint-file> ...      print the errors of these files, grouped by card, each with its fix
  check --local <sprint-file> ...   the same, but a name from a card outside these files is only
                               compared with names.md (for work on a part of the plan)
  names [<text>]               print the registry: name, file, signature, giving card, using cards
  carried [--open]             print each Carried row with its target card; --open prints the rows
                               without a target card as the text of review/carried-open.md
  milestones                   write the card counts into milestones.md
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
NAMES = os.path.join(BUILD, "names.md")
MILESTONES = os.path.join(BUILD, "milestones.md")
DIRS = {"M0": "m0-foundation", "M1": "m1-hosts", "M2": "m2-workspace", "M3": "m3-agent",
        "M4": "m4-window", "M5": "m5-orchestration", "M6": "m6-release"}
TASK_RE = re.compile(r"^(M\d)-S(\d+)(b?)-T(\d\d)([b-d]?)$")
SPRINT_RE = re.compile(r"^(M\d)-S(\d+)(b?)$")
ID_RE = r"[A-Z]{3}-\d+"

# The limits of templates/task.md. Change them there and here together.
MAX_CARD_LINES = 80
MAX_STEP_CHARS = 400
MAX_NAMES = 12                       # entries of Gives, and of Uses
MAX_SIG_CHARS = 300
# conventions.md section 5.7: names that a card uses without an entry in Uses
GROUND = {"Outcome", "UnknownCause", "Found", "success", "failure", "unknown", "found", "ABSENT", "Bug",
          "assertNever", "Secret", "parseSecret", "OutsideText", "OutsideSource", "outsideText", "Clock", "IdSource"}
GROUND_FILES = {"src/shared/outcome.ts", "src/shared/bug.ts", "src/shared/secret.ts", "src/shared/outside-text.ts",
                "src/shared/clock.ts", "src/shared/id-source.ts"}
# a name that is clearly an exported name: camelCase with a second word, or UPPER_SNAKE
DISTINCT_RE = re.compile(r"^(?:[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][A-Z0-9]*_[A-Z0-9_]+)$")
LIMITS = {                           # size: steps, requirements, test rows, source files, components
    "small": {"steps": 6, "reqs": 4, "rows": 5, "files": 3, "components": 1},
    "medium": {"steps": 8, "reqs": 8, "rows": 8, "files": 5, "components": 2},
}
MIN_CARDS, MAX_CARDS, MAX_WITH_PARTS = 8, 15, 24
MIN_CARDS_CARRY = 3                  # a sprint with `Requirements: none`
COMPONENTS = ("shared", "controller", "supervisor", "server", "window", "cli", "agentcmd")
NO_CHECK_YET = ("M0-S1-T01", "M0-S1-T02", "M0-S1-T03", "M0-S1-T04")   # before `bun run check` exists
PATH_START = r"(?:src|tests|scripts|images|\.github)/"
ROOT_FILES = ("package.json", "bun.lock", "bunfig.toml", "tsconfig.json", "biome.json",
              ".bun-version", ".gitignore", "AGENTS.md", "CHANGES.md", "LICENSE", "README.md")
NO_EXTENSION = ("Containerfile", "LICENSE", "NOTICE")
VAGUE = [r"\bworks\b", r"\bcorrectly\b", r"\bproperly\b", r"\bas expected\b", r"\blooks\b",
         r"\bis correct\b", r"\bnames the (?!`)", r"\bappropriate\b", r"\bsuitable\b"]

CARD_FIELDS = ["Size", "Depends on", "Implements", "Secondary", "Read", "Files", "Gives", "Uses"]
REQUIRED_FIELDS = ["Size", "Depends on", "Implements", "Read", "Files", "Gives", "Uses"]
LIST_FIELDS = ("Gives", "Uses")
CARD_PARTS = ["**Goal.**", "**Steps**", "**Tests**", "**Acceptance**", "**Done when**"]
HEAD_FIELDS = ["Milestone", "Sprint", "Depends on", "Requirements", "Specifications", "Tasks",
               "New dependencies"]
SECTIONS = ["## Goal", "## Prerequisites", "## Deliveries", "## Tasks", "## Carried",
            "## Not by test", "## Sprint check", "## Demonstration"]
GIVES_RE = re.compile(r"^`([^`]+)`(?: in `([^`]+)`)?: `([^`]+)`$")
USES_RE = re.compile(r"^`([^`]+)`(?: in `([^`]+)`)?: `([^`]+)` \((M\d-S\d+b?-T\d\d[b-d]?)\)$")
FILE_RE = re.compile(r"^(create|change|delete) `([^`]+)`(?: \([^()]*\))?$")


def die(msg):
    print("ERROR " + msg)
    sys.exit(2)


def sprint_path(sprint):
    m = SPRINT_RE.match(sprint)
    if not m or m.group(1) not in DIRS:
        die("not a sprint identifier: " + sprint)
    return os.path.join(BUILD, DIRS[m.group(1)], "sprint-%02d%s.md" % (int(m.group(2)), m.group(3)))


def sprint_of(task):
    m = TASK_RE.match(task)
    return "%s-S%d%s" % (m.group(1), int(m.group(2)), m.group(3)) if m else ""


def rel(path):
    return os.path.relpath(path, ROOT)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


def squeeze(text):
    return re.sub(r"\s+", " ", text).strip()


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
        if not re.match(r"^%s$" % ID_RE, i):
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

def expand_braces(path):
    """'a/{b,c}.ts' -> ['a/b.ts', 'a/c.ts']."""
    m = re.search(r"\{([^{}]*)\}", path)
    if not m:
        return [path]
    out = []
    for alt in m.group(1).split(","):
        out.extend(expand_braces(path[:m.start()] + alt.strip() + path[m.end():]))
    return out


def exact_path(path):
    """True if the text is one file path below the root of the build tree."""
    if not re.match(r"^[A-Za-z0-9_.@/+-]+$", path) or path.startswith("/") or path.endswith("/"):
        return False
    if ".." in path.split("/") or path.startswith("docs/specs/"):
        return False
    last = path.split("/")[-1]
    return "." in last.strip(".") or last.startswith(".") or last in NO_EXTENSION


def section(text, start, end):
    return text.split(start, 1)[-1].split(end, 1)[0] if start in text else ""


def parse_card(card):
    """Fill the parsed parts of one card: files, gives, uses, steps, tests, commands."""
    f = card["fields"]
    text = "\n".join(card["lines"])
    card["text"] = text
    card["files"], card["bad_files"] = [], []
    for entry in [e.strip() for e in f.get("Files", "").split(";") if e.strip()]:
        m = FILE_RE.match(entry)
        paths = expand_braces(m.group(2)) if m else []
        if not m or not all(exact_path(p) for p in paths):
            card["bad_files"].append(entry)
            continue
        for p in paths:
            card["files"].append((m.group(1), p))
    card["gives"], card["uses"], card["bad_names"] = [], [], []
    for field, pattern in (("Gives", GIVES_RE), ("Uses", USES_RE)):
        for item in card["lists"].get(field, []):
            m = pattern.match(item)
            if not m:
                card["bad_names"].append((field, item))
                continue
            name, path, sig = m.group(1), m.group(2) or m.group(1), squeeze(m.group(3))
            if field == "Gives":
                card["gives"].append((name, path, sig))
            else:
                card["uses"].append((name, path, sig, m.group(4)))
    card["steps"] = re.findall(r"^\d+\. (.*)$", section(text, "\n**Steps**", "\n**Tests**"), re.M)
    card["rows"], card["bad_rows"] = [], []
    last = ""
    for line in section(text, "\n**Tests**", "\n**Acceptance**").split("\n"):
        m = re.match(r"^\| `([^`]+)` \| (.*?) \| (.*) \|\s*$", line)
        if not m:
            continue
        cell = m.group(2).strip()
        if cell == "same" and last:
            path = last
        elif re.match(r"^`[^`]+`$", cell) and exact_path(cell[1:-1]):
            path = last = cell[1:-1]
        else:
            card["bad_rows"].append(m.group(1))
            continue
        card["rows"].append((m.group(1), path, m.group(3)))
    acc = section(text, "\n**Acceptance**", "\n**Done when**")
    block = re.search(r"```sh\n(.*?)\n```", acc, re.S)
    card["commands"] = []
    if block:
        joined = re.sub(r"\\\n\s*", " ", block.group(1))
        card["commands"] = [l.strip() for l in joined.split("\n")
                            if l.strip() and not l.strip().startswith("#")]
    exp = re.search(r"^Expected: (.*)$", acc, re.M)
    card["expected"] = None
    if exp:
        hidden = re.sub(r"`[^`]*`", lambda m: m.group(0).replace(";", "\x00"), exp.group(1))
        card["expected"] = [p.replace("\x00", ";").strip() for p in hidden.split(";")]
    card["has_sh"] = block is not None


def parse_sprint(path):
    lines = read(path)
    head = {}
    cards = []
    cur = None
    in_tasks = False
    open_list = None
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
                   "start": n, "end": len(lines), "fields": {}, "lists": {}, "path": path}
            cards.append(cur)
            open_list = None
            continue
        if cur:
            if open_list and line.startswith("  - "):
                cur["lists"][open_list].append(line[4:].strip())
                continue
            open_list = None
            m = re.match(r"^- ([A-Z][a-z ]+):(?: (.*))?$", line)
            if m and m.group(1) in CARD_FIELDS and m.group(1) not in cur["fields"]:
                value = (m.group(2) or "").strip()
                cur["fields"][m.group(1)] = value
                if m.group(1) in LIST_FIELDS and value == "":
                    open_list = m.group(1)
                    cur["lists"][open_list] = []
    for c in cards:
        body = lines[c["start"]:c["end"]]
        while body and body[-1].strip() == "":
            body.pop()
        c["lines"] = body
        parse_card(c)
    return {"head": head, "cards": cards, "lines": lines, "path": path}


def deps(card):
    text = card["fields"].get("Depends on", "none")
    return [] if text == "none" else [x.strip() for x in text.split(",")]


# ---------- progress file ----------

def load_progress():
    lines = read(PROGRESS)
    sprints, milestones, state, blocks = [], [], {}, {}
    section_name = ""
    for line in lines:
        if line.startswith("## "):
            section_name = line[3:].strip()
            continue
        m = re.match(r"^- \[( |x)\] (M\d(?:-S\d+b?)?) ", line)
        if m and section_name == "Sprints":
            sprints.append((m.group(2), m.group(1) == "x"))
        elif m and section_name == "Milestones":
            milestones.append((m.group(2), m.group(1) == "x"))
        elif section_name == "Task log":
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


def tick(section_name, ident):
    lines = read(PROGRESS)
    cur = ""
    hit = False
    for n, line in enumerate(lines):
        if line.startswith("## "):
            cur = line[3:].strip()
        if cur == section_name and line.startswith("- [ ] %s " % ident):
            lines[n] = line.replace("- [ ]", "- [x]", 1)
            hit = True
    if not hit:
        die("%s is not an open entry of the section %s" % (ident, section_name))
    with open(PROGRESS, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def find_card(task):
    if not TASK_RE.match(task):
        die("not a task identifier: " + task)
    sprint = sprint_of(task)
    path = sprint_path(sprint)
    if not os.path.exists(path):
        die("no sprint file " + rel(path))
    sp = parse_sprint(path)
    for c in sp["cards"]:
        if c["id"] == task:
            return sprint, path, sp, c
    die("no card %s in %s" % (task, rel(path)))


# ---------- the whole plan: order, files, names, tests ----------

def roadmap_sprints():
    """sprint id -> [title, requirement text]; also the deferred identifiers."""
    out, deferred = {}, set()
    cur = None
    section_name = ""
    for line in read(ROADMAP):
        if line.startswith("## "):
            section_name = line[3:].strip()
        m = re.match(r"^### (M\d-S\d+b?) (.+)$", line)
        if m:
            cur = m.group(1)
            out[cur] = [m.group(2).strip(), None]
            continue
        m = re.match(r"^- Requirements: (.*)$", line)
        if m and cur:
            out[cur][1] = m.group(1)
        m = re.match(r"^\| (%s) \|" % ID_RE, line)
        if m and section_name == "Deferred":
            deferred.add(m.group(1))
    return out, deferred


def load_names():
    """names.md -> (name -> {path, sig, made}, list of (wrong text, correct text))."""
    names, wrong = {}, []
    if not os.path.exists(NAMES):
        return names, wrong
    for line in read(NAMES):
        if not line.startswith("| ") or line.startswith("| ---") or line.startswith("| Thing"):
            continue
        cells = [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", line)[1:-1]]
        if len(cells) != 6:
            continue
        path = re.match(r"^`([^`]+)`", cells[1])
        if not path:
            continue
        made = re.search(r"M\d-S\d+b?(?:-T\d\d[b-d]?)?", cells[3])
        made = made.group(0) if made else ""
        extended = cells[4] not in ("", "-")
        for m in re.finditer(r"`([^`]+)`(?:: `([^`]+)`)?", cells[2]):
            names[m.group(1)] = {"path": path.group(1), "sig": squeeze(m.group(2)) if m.group(2) else None,
                                 "made": made, "extended": extended}
        names.setdefault(path.group(1), {"path": path.group(1), "sig": None, "made": made, "extended": extended})
        for m in re.finditer(r"`([^`]+)`", cells[5]):
            wrong.append((m.group(1), path.group(1)))
    return names, wrong


class Plan:
    """All sprint files in the order of work, with the registry of files, names and tests."""

    def __init__(self):
        self.road, self.deferred = roadmap_sprints()
        self.order = list(self.road)
        self.sprints = {}
        self.cards = {}
        self.index = {}
        for s in self.order:
            path = sprint_path(s)
            if not os.path.exists(path):
                continue
            sp = parse_sprint(path)
            self.sprints[s] = sp
            for k, c in enumerate(sp["cards"]):
                c["sprint"] = s
                if c["id"] not in self.cards:
                    self.cards[c["id"]] = c
                    self.index[c["id"]] = (self.order.index(s), k)
        self.names, self.wrong = load_names()
        self.closure = {}
        self.carried = None
        self.events = {}     # path -> [(card id, verb)] in the order of work
        self.givers = {}     # name -> [(card id, path, signature)] in the order of work
        self.users = {}      # (name, giving card) -> [card id]
        self.tests = {}      # test file -> [(card id, test name)] in the order of work
        for cid in sorted(self.cards, key=lambda i: self.index[i]):
            c = self.cards[cid]
            for verb, path in c["files"]:
                self.events.setdefault(path, []).append((cid, verb))
            for name, path, sig in c["gives"]:
                self.givers.setdefault(name, []).append((cid, path, sig))
            for name, path, sig, giver in c["uses"]:
                self.users.setdefault((name, giver), []).append(cid)
            for name, path, _ in c["rows"]:
                self.tests.setdefault(path, []).append((cid, name))

    def needs(self, cid):
        """The cards of the same sprint that must be done before this card."""
        if cid not in self.closure:
            out, todo = set(), list(deps(self.cards[cid])) if cid in self.cards else []
            while todo:
                d = todo.pop()
                if d in out or d not in self.cards:
                    continue
                out.add(d)
                todo.extend(deps(self.cards[d]))
            self.closure[cid] = out
        return self.closure[cid]

    def before(self, a, b):
        """True if card a is certainly done when card b starts."""
        if a not in self.index or b not in self.index:
            return False
        if self.index[a][0] != self.index[b][0]:
            return self.index[a][0] < self.index[b][0]
        return a in self.needs(b)

    def position(self, a, b):
        """True if card a comes before card b in the files (not: is done before)."""
        return a in self.index and b in self.index and self.index[a] < self.index[b]

    def file_state(self, path, cid):
        """('exists', creator) | ('absent', None) | ('deleted', card) just before card cid."""
        state = ("absent", None)
        for other, verb in self.events.get(path, []):
            if other == cid or not self.position(other, cid):
                continue
            if verb == "create":
                state = ("exists", other)
            elif verb == "delete":
                state = ("deleted", other)
        return state

    def test_count(self, paths, cid, pattern=None):
        """Number of test rows in these files up to and including card cid; and the cards."""
        n, cards = 0, set()
        for p in paths:
            for other, name in self.tests.get(p, []):
                if other != cid and not self.position(other, cid):
                    continue
                if pattern is not None and not re.search(pattern, name):
                    continue
                n += 1
                cards.add(other)
        return n, cards


# ---------- commands of a work session ----------

def cmd_next():
    pr = load_progress()
    for sprint, done in pr["sprints"]:
        if done:
            continue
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
    print()
    if not c["uses"]:
        print("Names from earlier cards: none. This card needs no file that it does not make.")
        return
    plan = Plan()
    print("Names from earlier cards (each exists; you can read its file, do not change it unless Files names it):")
    for name, upath, sig, giver in c["uses"]:
        title = plan.cards[giver]["title"] if giver in plan.cards else "?"
        where = "" if name == upath else "  in %s" % upath
        print("  %s%s  (made by %s %s)" % (name, where, giver, title))
        print("      %s" % sig)
        now = [g for g in plan.givers.get(name, []) if g[0] == giver]
        if now and now[0][2] != sig:
            print("      WARNING the giving card says: %s" % now[0][2])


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


# ---------- carried rows ----------

def carried_rows(plan):
    """[(source sprint, requirement, what is left, target sprint, target card or None)]."""
    if plan.carried is not None:
        return plan.carried
    out = plan.carried = []
    for s in plan.order:
        sp = plan.sprints.get(s)
        if not sp:
            continue
        section_name = ""
        for line in sp["lines"]:
            if line.startswith("## "):
                section_name = line.strip()
            m = re.match(r"^\| (%s) \|(.*)\|\s*$" % ID_RE, line)
            if not m or section_name != "## Carried":
                continue
            cells = [x.strip() for x in m.group(2).split("|")]
            out.append((s, m.group(1), " | ".join(cells[:-1]), cells[-1],
                        carried_card(plan, m.group(1), cells[-1])))
    return out


def carried_card(plan, rid, target):
    sp = plan.sprints.get(target)
    if not sp:
        return None
    for c in sp["cards"]:
        try:
            named = parse_ids(c["fields"].get("Implements", "")) + parse_ids(c["fields"].get("Secondary", ""))
        except ValueError:
            named = []
        for name, _, _ in c["rows"]:
            named += re.findall(ID_RE, name.split(":")[0])
        if rid in named:
            return c["id"]
    return None


def cmd_carried(only_open):
    plan = Plan()
    rows = carried_rows(plan)
    if not only_open:
        for src, rid, left, target, card in rows:
            print("%-7s %-8s -> %-7s %-12s %s" % (src, rid, target, card or "OPEN", left))
        print("%d carried rows, %d without a target card" % (len(rows), sum(1 for r in rows if not r[4])))
        return
    open_rows = [r for r in rows if not r[4]]
    print("# Carried rows without a target card")
    print()
    print("Made by `python3 docs/build/tools/plan.py carried --open`. Do not edit by hand: make it again.")
    print("Each row is a part of a requirement that an earlier sprint could not show.")
    print("The target sprint needs a card that shows it: the requirement goes into `Secondary` of that card")
    print("and into the start of a test name. `docs/build/review/hardening.md` section 6 gives the procedure.")
    print("If the last column names a card, that card probably shows the row already: add the requirement to its")
    print("`Secondary` and to the name of the test that shows it. Else add a card.")
    print("%d rows are open, of %d carried rows." % (len(open_rows), len(rows)))
    for target in plan.order + sorted(set(r[3] for r in open_rows) - set(plan.order)):
        mine = [r for r in open_rows if r[3] == target]
        if not mine:
            continue
        sp = plan.sprints.get(target)
        print()
        print("## %s %s (%s cards now)" % (target, plan.road.get(target, ["not in roadmap.md"])[0],
                                           len(sp["cards"]) if sp else "no"))
        print()
        print("| Requirement | From | What is left | Card that names it in its text |")
        print("| --- | --- | --- | --- |")
        for src, rid, left, _, _ in mine:
            near = [c["id"] for c in (sp["cards"] if sp else []) if id_in_text(rid, c["text"])]
            print("| %s | %s | %s | %s |" % (rid, src, left, ", ".join(near[:3]) or "none: add a card"))


# ---------- names ----------

def cmd_names(args):
    plan = Plan()
    want = args[0] if args else ""
    n = 0
    for name in sorted(plan.givers, key=str.lower):
        for giver, path, sig in plan.givers[name]:
            if want and want not in name and want not in path and want != giver:
                continue
            users = plan.users.get((name, giver), [])
            where = "" if name == path else "  %s" % path
            print("%s%s  %s" % (name, where, giver))
            print("    %s" % sig)
            print("    used by: %s" % (", ".join(users) if users else "no card"))
            n += 1
    waiting = 0
    for name, entry in sorted(plan.names.items()):
        if name in plan.givers or (want and want not in name and want not in entry["path"]):
            continue
        where = "" if name == entry["path"] else "  %s" % entry["path"]
        print("%s%s  %s  (names.md; no card gives it yet)" % (name, where, entry["made"] or "?"))
        if entry["sig"]:
            print("    %s" % entry["sig"])
        waiting += 1
    print("%d names from cards, %d names of names.md that no card gives yet" % (n, waiting))


# ---------- check ----------

class Errors:
    def __init__(self):
        self.items = []      # (file, card, code, message, fix)
        self.cross = []      # (file, card, message)

    def add(self, path, card, code, message, fix):
        self.items.append((rel(path), card, code, message, fix))


def check_roadmap(plan, errors, full=True):
    index = spec_index()
    every = set()
    for _, ids in index.values():
        every |= ids

    def err(code, message, fix):
        errors.add(ROADMAP, "", code, message, fix)

    seen = {}
    for sprint, (title, text) in plan.road.items():
        if text is None:
            err("roadmap", "%s has no Requirements line" % sprint, "add the line `- Requirements: ...`")
            continue
        try:
            ids = parse_reqs(text)
        except ValueError as e:
            err("roadmap", "%s: %s" % (sprint, e), "use the short form `ISO 1-9, 40; DAT 20-29`")
            continue
        for i in sorted(ids):
            if i not in every:
                err("roadmap", "%s names %s, which is not in docs/specs" % (sprint, i), "remove it")
            if i in seen:
                err("roadmap", "%s is in %s and in %s" % (i, seen[i], sprint), "keep it in one sprint")
            seen[i] = sprint
    for i in sorted(plan.deferred):
        if i in seen:
            err("roadmap", "%s is deferred and also in %s" % (i, seen[i]), "keep one of the two")
    left = sorted(every - set(seen) - plan.deferred)
    if left:
        err("roadmap", "requirements without a sprint: " + ", ".join(left), "give each to one sprint")
    pr = load_progress()
    if [s for s, _ in pr["sprints"]] != list(plan.road):
        errors.add(PROGRESS, "", "progress", "the list of sprints is not the list of roadmap.md",
                   "make the section Sprints of progress.md the same list")
    if full and os.path.exists(MILESTONES) and read(MILESTONES) != milestones_text(plan):
        errors.add(MILESTONES, "", "counts", "the card counts are not those of the sprint files",
                   "run `python3 docs/build/tools/plan.py milestones`")
    return every


def tokens_of(text):
    """The texts in backticks."""
    return re.findall(r"`([^`]+)`", text)


def check_card(plan, sp, c, want, every, scope, local, err, cross):
    cid, f, text = c["id"], c["fields"], c["text"]
    sprint = c["sprint"]
    size = f.get("Size")
    lim = LIMITS.get(size, LIMITS["medium"])

    # --- form
    if len(c["lines"]) > MAX_CARD_LINES:
        err(cid, "lines", "%d lines, the maximum is %d" % (len(c["lines"]), MAX_CARD_LINES),
            "split the card (templates/task.md, 'How to split a card')")
    for field in REQUIRED_FIELDS:
        if field not in f:
            err(cid, "field", "the line `- %s:` is missing" % field,
                "add it after the line before it in templates/task.md; write `none` if it is empty")
    if size not in LIMITS:
        err(cid, "field", "Size must be small or medium", "write `small` or `medium`")
    p = -1
    for part in CARD_PARTS:
        q = text.find("\n" + part)
        if q < 0:
            err(cid, "part", "the part %s is missing" % part, "add it in the sequence of templates/task.md")
        elif q < p:
            err(cid, "part", "the part %s is out of sequence" % part, "use the sequence of templates/task.md")
        else:
            p = q
    for d in deps(c):
        if d not in plan.cards or plan.cards[d]["sprint"] != sprint or not plan.position(d, cid):
            err(cid, "depends", "depends on %s, which is not an earlier card of this sprint" % d,
                "name only earlier cards of the same sprint; earlier sprints are always done")

    # --- requirements
    impl, second = [], []
    try:
        impl = parse_ids(f.get("Implements", ""))
        second = parse_ids(f.get("Secondary", ""))
    except ValueError as e:
        err(cid, "ids", str(e), "write identifiers as `ISO-1, ISO-2` or `none`")
    if len(impl) > lim["reqs"]:
        err(cid, "size", "%d requirements in Implements, a %s card has at most %d" % (len(impl), size, lim["reqs"]),
            "split the card by requirement groups")
    for i in impl:
        if i not in every:
            err(cid, "ids", "%s is not in docs/specs" % i, "correct the identifier")
        elif i not in want:
            err(cid, "ids", "%s is in Implements but is not a requirement of this sprint" % i,
                "move it to the line `- Secondary:` if a test of this card shows a part of it")
    for i in second:
        if i not in every:
            err(cid, "ids", "%s in Secondary is not in docs/specs" % i, "correct the identifier")
        if i in impl:
            err(cid, "ids", "%s is in Implements and in Secondary" % i, "keep it in Implements only")

    # --- Files
    for entry in c["bad_files"]:
        err(cid, "files-path", "Files entry is not `create|change|delete` with one exact path: %s" % entry,
            "name the file: `change `src/.../x.ts``; `plan.py names <text>` and names.md show where a thing is")
    source = [p for _, p in c["files"] if not re.search(r"\.test\.tsx?$", p) and "/fixtures/" not in p]
    if len(source) > lim["files"]:
        err(cid, "size", "%d files without tests and fixtures, a %s card has at most %d" % (len(source), size, lim["files"]),
            "split the card, or set Size to medium if it is small and has at most %d" % LIMITS["medium"]["files"])
    comps = sorted(set(m.group(1) for m in (re.match(r"src/([a-z]+)/", p) for _, p in c["files"])
                       if m and m.group(1) in COMPONENTS))
    if len(comps) > lim["components"]:
        err(cid, "size", "files in %d components (%s), a %s card has at most %d" % (len(comps), ", ".join(comps), size, lim["components"]),
            "split at the component border, the lower layer first (templates/task.md, 'How to split a card')")
    mine = {}
    for verb, path in c["files"]:
        if path in mine:
            err(cid, "files-twice", "`%s` is two times in Files" % path, "keep one entry")
        mine[path] = verb
        state, who = plan.file_state(path, cid)
        if verb == "create" and state == "exists":
            err(cid, "files-twice", "creates `%s`, which %s already creates" % (path, who),
                "write `change`, or use the one path of names.md for a second thing")
        elif verb in ("change", "delete") and state != "exists":
            later = [o for o, v in plan.events.get(path, []) if v == "create" and o != cid]
            err(cid, "files-nocreate", "%ss `%s`, which no earlier card creates%s" % (verb, path, " (%s creates it later)" % later[0] if later else ""),
                "write `create`, or correct the path (`plan.py names <text>`, names.md column 'not')")
        elif verb in ("change", "delete") and plan.cards[who]["sprint"] == sprint and not plan.before(who, cid):
            err(cid, "files-order", "%ss `%s` of %s, which is not in Depends on" % (verb, path, who),
                "add %s to `Depends on`" % who)

    # --- Gives
    for field, item in c["bad_names"]:
        form = "`name` in `path`: `signature`" + (" (card)" if field == "Uses" else "")
        err(cid, "names-form", "%s entry does not have the form %s: %s" % (field, form, item),
            "one entry in one line, two spaces and a hyphen before it; omit ` in `path`` if the name is the path")
    for field in LIST_FIELDS:
        value = f.get(field)
        if value not in (None, "", "none"):
            err(cid, "names-form", "the line `- %s:` has text after the colon" % field,
                "write `- %s: none`, or `- %s:` and one entry in each line below it" % (field, field))
        if value == "" and not c["lists"].get(field):
            err(cid, "names-form", "the line `- %s:` has no entry" % field, "write `- %s: none`" % field)
    for field, items in (("Gives", c["gives"]), ("Uses", c["uses"])):
        for item in items:
            if len(item[2]) > MAX_SIG_CHARS:
                err(cid, "names-form", "the signature of `%s` in %s has %d characters, the maximum is %d" % (item[0], field, len(item[2]), MAX_SIG_CHARS),
                    "give the type a name of its own entry, or write only the members that later cards use")
            if item[0] in GROUND and not (field == "Gives" and sprint == "M0-S1"):
                err(cid, "names-form", "`%s` is a name of conventions.md section 5.7" % item[0],
                    "remove the entry: each card can use that name" if field == "Uses" else "only M0-S1 makes these names; take a different name")
        if len(items) > MAX_NAMES:
            err(cid, "size", "%d entries in %s, the maximum is %d" % (len(items), field, MAX_NAMES),
                "split the card; give only names that later cards use")
    for name, path, sig in c["gives"]:
        if mine.get(path) not in ("create", "change"):
            err(cid, "gives-file", "gives `%s` in `%s`, which Files does not create or change" % (name, path),
                "add the file to Files, or correct the path")
        earlier = [g for g in plan.givers.get(name, []) if plan.position(g[0], cid)]
        entry = plan.names.get(name)
        if entry and not earlier:
            made = entry["made"]
            if path != entry["path"] or (entry["sig"] and sig != entry["sig"]):
                err(cid, "names-md", "gives `%s` as `%s` in `%s`; names.md has `%s` in `%s`" % (name, sig, path, entry["sig"] or "(any)", entry["path"]),
                    "copy the path and the signature from names.md")
            if made and made != cid and made != sprint:
                maker = plan.cards.get(made)
                elsewhere = maker is None or maker["path"] not in scope
                if local and elsewhere and mine.get(path) == "change" and entry["extended"]:
                    cross(cid, "`%s` is changed here; %s must give it first" % (name, made))
                else:
                    err(cid, "names-md", "gives `%s`, which names.md gives to %s" % (name, made),
                        "use it from that card (line Uses), or make this card change it after that card")
        for other, opath, osig in earlier:
            if opath != path:
                err(cid, "gives-twice", "gives `%s` in `%s`; %s gives the same name in `%s`" % (name, path, other, opath),
                    "one name for one thing: use that one, or take a different name")
        if earlier and earlier[-1][1] == path:
            if earlier[-1][2] == sig:
                err(cid, "gives-twice", "gives `%s` with the signature that %s already gives" % (name, earlier[-1][0]),
                    "remove the entry: Gives has only a new name or a changed signature")
            elif mine.get(path) == "create":
                err(cid, "gives-twice", "creates `%s` again, %s made it" % (name, earlier[-1][0]),
                    "write `change` in Files")

    # --- Uses
    used_paths = set()
    for name, path, sig, giver in c["uses"]:
        used_paths.add(path)
        if giver not in plan.cards:
            err(cid, "uses-card", "uses `%s` of %s, which is not a card" % (name, giver),
                "`plan.py names %s` shows the card that gives it" % name)
            continue
        if not plan.before(giver, cid):
            same = plan.cards[giver]["sprint"] == sprint and plan.position(giver, cid)
            err(cid, "uses-order", "uses `%s` of %s, which %s" % (name, giver, "is not in Depends on" if same else "is not an earlier card"),
                "add %s to `Depends on`" % giver if same else "a card uses only what an earlier card gives: move the work or the name")
            continue
        outside = local and plan.cards[giver]["path"] not in scope
        given = [g for g in plan.cards[giver]["gives"] if g[0] == name]
        entry = plan.names.get(name)
        if outside:
            if entry and (entry["path"] != path or (entry["sig"] and not entry["extended"] and entry["sig"] != sig)):
                err(cid, "names-md", "uses `%s` as `%s` in `%s`; names.md has `%s` in `%s`" % (name, sig, path, entry["sig"] or "(any)", entry["path"]),
                    "copy the path and the signature from names.md")
            elif not given or given[0][1] != path or given[0][2] != sig:
                cross(cid, "`%s` of %s is not yet given there with this signature" % (name, giver))
            continue
        if not given:
            err(cid, "uses-nogive", "uses `%s` of %s, but that card has no such Gives entry" % (name, giver),
                "add the entry to Gives of %s, or name the card that `plan.py names %s` shows" % (giver, name))
            continue
        if given[0][1] != path:
            err(cid, "uses-sig", "uses `%s` in `%s`; %s gives it in `%s`" % (name, path, giver, given[0][1]),
                "copy the path from Gives of %s" % giver)
        elif given[0][2] != sig:
            err(cid, "uses-sig", "signature of `%s` differs from Gives of %s: here `%s`, there `%s`" % (name, giver, sig, given[0][2]),
                "copy the signature from %s; if this card needs a different one, the giving card changes" % giver)
        newer = [g[0] for g in plan.givers.get(name, []) if plan.position(giver, g[0]) and plan.before(g[0], cid)]
        if newer:
            err(cid, "uses-stale", "uses `%s` of %s, but %s changed it later" % (name, giver, newer[-1]),
                "copy the entry from Gives of %s and name that card" % newer[-1])

    # --- wrong names of names.md
    spans = tokens_of(text)
    reported = set()
    for bad, good in plan.wrong:
        if bad in reported or bad not in text:
            continue
        pattern = r"(?<![A-Za-z0-9_$./-])%s(?![A-Za-z0-9_$-])" % re.escape(bad)
        if bad.endswith("/"):
            pattern = r"(?<![A-Za-z0-9_$./-])%s" % re.escape(bad)
        if any(re.search(pattern, s) for s in spans):
            reported.add(bad)
            err(cid, "wrong-name", "`%s` is a wrong name" % bad,
                "names.md has the one name for this thing (row with `%s`): replace it and its exports" % good)

    # --- steps
    if not c["steps"]:
        err(cid, "steps", "no numbered step", "write the steps as `1. ...`")
    if len(c["steps"]) > lim["steps"]:
        err(cid, "size", "%d steps, a %s card has at most %d" % (len(c["steps"]), size, lim["steps"]),
            "split the card, or set Size to medium if it is small and has at most %d" % LIMITS["medium"]["steps"])
    for n, step in enumerate(c["steps"]):
        if len(step) > MAX_STEP_CHARS:
            err(cid, "steps", "step %d has %d characters, the maximum is %d" % (n + 1, len(step), MAX_STEP_CHARS),
                "one action in one step: make two steps, or move a signature to Gives")
    known = set(mine) | used_paths | GROUND_FILES
    bases = set(p.split("/")[-1] for p in known)
    missing = set()
    for token in tokens_of("\n".join(c["steps"])):
        for path in expand_braces(token) if re.match(r"^[^\s\"'`]+$", token) else []:
            full = re.match(r"^%s" % PATH_START, path) or path in ROOT_FILES
            bare = re.match(r"^[A-Za-z0-9][A-Za-z0-9_.-]*\.tsx?$", path)
            if full and exact_path(path) and path not in known:
                missing.add(path)
            elif bare and not full and path not in bases:
                missing.add(path)
    own_names = set(g[0] for g in c["gives"]) | set(u[0] for u in c["uses"])
    lacking = set()
    for token in tokens_of("\n".join(c["steps"])):
        for word in set(re.findall(r"[A-Za-z_][A-Za-z0-9_]*", token)):
            if word in own_names or word in GROUND or not DISTINCT_RE.match(word):
                continue
            entry = plan.names.get(word)
            earlier = [g[0] for g in plan.givers.get(word, []) if g[0] != cid and plan.position(g[0], cid)]
            if earlier or (entry and entry["made"] and entry["made"] not in (cid, sprint)):
                lacking.add((word, earlier[-1] if earlier else entry["made"]))
    for word, giver in sorted(lacking):
        err(cid, "uses-missing", "a step uses `%s`, which %s gives, but Uses has no entry for it" % (word, giver),
            "add the entry to Uses (`plan.py names %s` prints it)" % word)
    for path in sorted(missing):
        err(cid, "files-missing", "a step names `%s`, which is not in Files and not in Uses" % path,
            "add it to Files if a step changes it; add the name that the step needs to Uses if it only reads it; "
            "write a path that is only test data as a text in quotes")

    # --- tests
    for name in c["bad_rows"]:
        err(cid, "tests-file", "the test `%s` has no exact file" % name,
            "write the path in backticks in the column File, or `same` below a row with a path")
    rows = c["rows"]
    if len(rows) > lim["rows"]:
        err(cid, "size", "%d tests, a %s card has at most %d" % (len(rows), size, lim["rows"]),
            "split the card, or set Size to medium if it is small and has at most %d" % LIMITS["medium"]["rows"])
    if impl and not rows and not c["bad_rows"]:
        err(cid, "tests-ids", "no test row, but Implements has requirements", "name one test for each requirement")
    named = set()
    seen_names = set()
    for name, path, asserts in rows:
        if name in seen_names:
            err(cid, "tests-ids", "two tests have the name `%s`" % name, "give each test its own name")
        seen_names.add(name)
        if mine.get(path) not in ("create", "change"):
            err(cid, "files-missing", "the test file `%s` is not in Files" % path, "add `create` or `change` with this path to Files")
        head = re.match(r"^((?:%s)(?: %s)*): " % (ID_RE, ID_RE), name)
        ids = head.group(1).split(" ") if head else []
        if (impl or second) and not head:
            err(cid, "tests-ids", "test name does not start with requirement identifiers and a colon: %s" % name,
                "start it with the identifiers that it shows: `ISO-7 ISO-9: ...`")
        for i in ids:
            named.add(i)
            if i not in impl and i not in second:
                err(cid, "tests-ids", "the test name `%s` has %s, which is not in Implements or Secondary" % (name, i),
                    "remove it from the name, or add it to `- Secondary:` if the test shows a part of it")
        for pattern in VAGUE:
            m = re.search(pattern, asserts)
            if m:
                err(cid, "tests-vague", "Asserts of `%s` is not exact: '%s'" % (name, m.group(0).strip()),
                    "give the exact text, value, exit code or name in backticks that the test compares")
                break
    for i in impl:
        if i not in named:
            err(cid, "tests-ids", "no test name starts with %s" % i, "add it to the test that shows it, or add a test")
    for i in second:
        if i not in named:
            err(cid, "tests-ids", "%s is in Secondary but in no test name" % i, "add it to a test name, or remove it from Secondary")

    # --- acceptance
    cmds, exp = c["commands"], c["expected"]
    if not c["has_sh"] or exp is None or not cmds:
        err(cid, "acceptance", "Acceptance needs a sh block with commands and a line `Expected:`", "add them")
    else:
        if len(exp) != len(cmds):
            err(cid, "acceptance", "%d commands but %d results in Expected" % (len(cmds), len(exp)),
                "give one result for each command, in the same sequence, with `;` between them")
        if cid not in NO_CHECK_YET and cmds[-1] != "bun run check":
            err(cid, "acceptance", "the last command is not `bun run check`", "add it as the last line, with the result `exit code 0`")
        for n, cmd in enumerate(cmds):
            m = re.match(r"^(?:[A-Z_]+=\S+ )*bun test (.+)$", cmd)
            if not m or len(exp) != len(cmds):
                continue
            words = m.group(1).split()
            paths = [w for w in words if re.search(r"\.test\.tsx?$", w)]
            filt = re.search(r"-t (?:\"([^\"]+)\"|'([^']+)')", cmd)
            if not paths or (" -" in " " + m.group(1) and not filt and any(w.startswith("-") for w in words)):
                continue
            count, cards = plan.test_count(paths, cid, (filt.group(1) or filt.group(2)) if filt else None)
            own = sum(1 for r in rows if r[1] in paths)
            said = re.search(r"`?(\d+) pass`?", exp[n])
            fail = re.search(r"`?0 fail`?", exp[n])
            foreign = local and any(plan.cards[o]["path"] not in scope for o in cards)
            if not said or not fail:
                err(cid, "tests-count", "Expected of `%s` does not give the counts" % cmd,
                    "write `%d pass`, `0 fail` (the tests of these files up to this card)" % count)
            elif foreign:
                if int(said.group(1)) < own:
                    err(cid, "tests-count", "Expected of `%s` says %s pass, this card alone has %d tests there" % (cmd, said.group(1), own),
                        "write the number of all tests of these files up to this card")
                elif int(said.group(1)) != count:
                    cross(cid, "`%s`: Expected says %s pass, the plan has %d now" % (cmd, said.group(1), count))
            elif int(said.group(1)) != count:
                detail = "" if count == own else " (%d of this card and %d of earlier cards)" % (own, count - own)
                err(cid, "tests-count", "Expected of `%s` says %s pass, the Tests tables give %d%s" % (cmd, said.group(1), count, detail),
                    "write `%d pass`, or use `-t \"<identifier>\"` and its count" % count)
        for part in exp:
            for pattern in VAGUE[:6]:
                if re.search(pattern, part):
                    err(cid, "acceptance", "Expected is not exact: '%s'" % part, "give what the command prints, or its exit code")
                    break
    if not re.search(r"^- \[ \] ", section(text, "\n**Done when**", "\x00"), re.M):
        err(cid, "part", "Done when has no checklist item", "write two to five items as `- [ ] ...`")
    return set(impl)


def check_sprint(plan, path, every, scope, local, errors):
    path = os.path.abspath(path)
    sp = parse_sprint(path)
    head, lines = sp["head"], sp["lines"]

    def err(card, code, message, fix):
        errors.add(path, card, code, message, fix)

    def cross(card, message):
        errors.cross.append((rel(path), card, message))

    for field in HEAD_FIELDS:
        if field not in head:
            err("", "head", "header field missing: " + field, "add it in the sequence of templates/sprint.md")
    sprint = head.get("Sprint", "")
    if not SPRINT_RE.match(sprint) or sprint_path(sprint) != path:
        err("", "head", "the field Sprint does not agree with the file name", "M2-S1 is m2-workspace/sprint-01.md")
        return
    if sprint not in plan.sprints:
        err("", "head", "%s is not a sprint of roadmap.md" % sprint, "add the sprint to roadmap.md and progress.md")
        return
    sp = plan.sprints[sprint]
    if not lines[0].startswith("# %s " % sprint):
        err("", "head", "line 1 must be '# %s <title>'" % sprint, "use the title of roadmap.md")
    pos = -1
    for s in SECTIONS:
        idx = [n for n, l in enumerate(lines) if l.strip() == s]
        if len(idx) != 1:
            err("", "head", "section missing or repeated: " + s, "use the sections of templates/sprint.md")
        elif idx[0] < pos:
            err("", "head", "section out of sequence: " + s, "use the sequence of templates/sprint.md")
        else:
            pos = idx[0]
    try:
        want = parse_reqs(head.get("Requirements", ""))
    except ValueError as e:
        err("", "head", str(e), "use the short form of roadmap.md")
        want = set()
    road = plan.road
    if road[sprint][1] is not None and want != parse_reqs(road[sprint][1]):
        err("", "head", "the field Requirements is not the same set as in roadmap.md", "copy the line of roadmap.md")
    cards = sp["cards"]
    if head.get("Tasks") != str(len(cards)):
        err("", "head", "the field Tasks says %s, the file has %d cards" % (head.get("Tasks"), len(cards)),
            "write %d" % len(cards))
    numbered = [c for c in cards if TASK_RE.match(c["id"]) and not TASK_RE.match(c["id"]).group(5)]
    least = MIN_CARDS if want else MIN_CARDS_CARRY
    if not least <= len(numbered) <= MAX_CARDS or len(cards) > MAX_WITH_PARTS:
        err("", "head", "a sprint has %d to %d numbered cards and at most %d with the parts of split cards; this one has %d and %d"
            % (least, MAX_CARDS, MAX_WITH_PARTS, len(numbered), len(cards)),
            "tell the owner of roadmap.md: the sprint needs a second sprint")
    covered = set()
    number, letter = 0, ""
    for c in cards:
        cid = c["id"]
        m = TASK_RE.match(cid)
        expect_new = "%s-T%02d" % (sprint, number + 1)
        expect_part = "%s-T%02d%s" % (sprint, number, chr(ord(letter or "a") + 1))
        if m and cid == expect_new:
            number, letter = number + 1, ""
        elif m and number and cid == expect_part:
            letter = m.group(5)
        else:
            err(cid, "field", "the identifier %s is out of sequence; expected %s or the part %s" % (cid, expect_new, expect_part),
                "number the cards T01, T02, ...; a part of a split card keeps the number and gets b, c or d")
            if m and sprint_of(cid) == sprint:
                number, letter = int(m.group(4)), m.group(5)
        if plan.cards.get(cid) is not c:
            err(cid, "field", "the identifier %s is used two times" % cid, "give each card its own identifier")
            continue
        covered |= check_card(plan, sp, c, want, every, scope, local, err, cross)
    carried = set()
    section_name = ""
    for line in lines:
        if line.startswith("## "):
            section_name = line.strip()
        m = re.match(r"^\| (%s) \|(.*)\|\s*$" % ID_RE, line)
        if not m:
            continue
        if section_name == "## Carried":
            carried.add(m.group(1))
            target = m.group(2).split("|")[-1].strip()
            if target not in road:
                err("", "carried", "Carried: %s names the sprint %s, which is not in roadmap.md" % (m.group(1), target),
                    "name one sprint of roadmap.md; use one row for each target sprint")
            elif list(road).index(target) <= list(road).index(sprint):
                err("", "carried", "Carried: %s names %s, which is not a later sprint" % (m.group(1), target),
                    "name a later sprint")
        if section_name in ("## Carried", "## Not by test") and m.group(1) not in want:
            err("", "carried", "%s: %s is not a requirement of this sprint" % (section_name[3:], m.group(1)),
                "remove the row; the sprint that owns the requirement carries it")
    missing = sorted(want - covered - carried)
    if missing:
        err("", "coverage", "requirements in no card and not carried: " + ", ".join(missing),
            "add each to Implements of a card, or to the table Carried")
    for src, rid, left, target, card in carried_rows(plan):
        if target == sprint and not card:
            err("", "carried-open", "%s carries %s to this sprint, and no card names it: %s" % (src, rid, left),
                "add it to `Secondary` and to a test name of the card that shows it, or add a card (review/hardening.md section 6)")
    stripped = [l.strip() for l in lines]
    for s in ("## Sprint check", "## Demonstration"):
        if s not in stripped:
            continue
        start = stripped.index(s) + 1
        end = next((n for n in range(start, len(lines)) if lines[n].startswith("## ")), len(lines))
        seg = "\n".join(lines[start:end])
        if "```sh" not in seg or "Expected:" not in seg:
            err("", "head", "%s needs a sh block and a line 'Expected:'" % s[3:], "add them")
    if "bun run trace " + sprint not in "\n".join(lines):
        err("", "head", "the sprint check must run 'bun run trace %s'" % sprint, "add the command")


def all_sprint_files():
    paths = []
    for ms in DIRS.values():
        d = os.path.join(BUILD, ms)
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            if re.match(r"^sprint-\d\db?\.md$", name):
                paths.append(os.path.join(d, name))
    return paths


def cmd_check(args):
    local = "--local" in args
    paths = [os.path.abspath(a) for a in args if a != "--local"]
    detail = bool(paths)
    plan = Plan()
    errors = Errors()
    every = check_roadmap(plan, errors, full=not paths)   # the counts of milestones.md: only in the check of all files
    if not paths:
        paths = all_sprint_files()
    scope = set(paths)
    for p in paths:
        if not os.path.exists(p):
            die("no file " + p)
        check_sprint(plan, p, every, scope, local, errors)
    by_file = {}
    for item in errors.items:
        by_file.setdefault(item[0], []).append(item)
    if detail or len(errors.items) <= 60:
        for name in by_file:
            print(name)
            last = None
            for _, card, code, message, fix in by_file[name]:
                if card != last:
                    print("  %s" % (card or "(the file)"))
                    last = card
                print("    [%s] %s" % (code, message))
                print("        fix: %s" % fix)
        if errors.cross:
            print("To confirm after the merge (names and counts that depend on cards outside these files):")
            for name, card, message in errors.cross:
                print("  %s %s" % (card, message))
    else:
        per_ms, codes = {}, {}
        for name in by_file:
            print("%-48s %5d errors" % (name, len(by_file[name])))
        for name, _, code, _, _ in errors.items:
            m = re.search(r"/(m\d)-", name)
            key = m.group(1).upper() if m else "frame"
            per_ms[key] = per_ms.get(key, 0) + 1
            codes[code] = codes.get(code, 0) + 1
        print("By milestone: " + ", ".join("%s %d" % kv for kv in sorted(per_ms.items())))
        print("By kind: " + ", ".join("%s %d" % kv for kv in sorted(codes.items(), key=lambda kv: -kv[1])))
        print("Run `python3 docs/build/tools/plan.py check <sprint-file>` for the errors of one file with their fixes.")
    extra = ", %d to confirm after the merge" % len(errors.cross) if errors.cross else ""
    print("%d sprint files examined, %d errors%s" % (len(paths), len(errors.items), extra))
    sys.exit(1 if errors.items else 0)


# ---------- milestones.md ----------

def milestones_text(plan):
    """The lines of milestones.md with the tables of card counts made again."""
    out, skip = [], False
    for line in read(MILESTONES):
        m = re.match(r"^<!-- counts (M\d|all) -->$", line)
        if m:
            out.append(line)
            skip = True
            key = m.group(1)
            if key == "all":
                total = sum(len(sp["cards"]) for sp in plan.sprints.values())
                out.append("%d milestones, %d sprints, %d task cards." % (len(DIRS), len(plan.order), total))
            else:
                out += ["| Sprint | Title | Cards |", "| --- | --- | --- |"]
                n = 0
                for s in plan.order:
                    if not s.startswith(key + "-"):
                        continue
                    count = len(plan.sprints[s]["cards"]) if s in plan.sprints else 0
                    n += count
                    out.append("| %s | %s | %s |" % (s, plan.road[s][0], count if s in plan.sprints else "no file"))
                out.append("| | Total | %d |" % n)
            continue
        if line.strip() == "<!-- end -->":
            skip = False
        if not skip:
            out.append(line)
    return out


def cmd_milestones():
    plan = Plan()
    if not os.path.exists(MILESTONES):
        die("no file " + rel(MILESTONES))
    text = milestones_text(plan)
    with open(MILESTONES, "w", encoding="utf-8") as f:
        f.write("\n".join(text))
    print("OK %s has the card counts of %d sprint files" % (rel(MILESTONES), len(plan.sprints)))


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
    elif cmd == "names" and len(args) <= 1:
        cmd_names(args)
    elif cmd == "carried" and args in ([], ["--open"]):
        cmd_carried(bool(args))
    elif cmd == "milestones" and not args:
        cmd_milestones()
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv)
