#!/usr/bin/env python3
"""Plan tool. Reads and updates the build plan in docs/build/.

Commands for a work session:
  next                 print the next action
  card <task-id>       print one task card with its sprint header, the names that it uses, and the types
                       inside their signatures
  verify <task-id>     compare each Uses entry of the card with the source of the build tree:
                       FOUND, DIFFERENT, ABSENT FILE, ABSENT NAME, FILE ONLY. The file is the reference
  verify <sprint-id>   the same for all cards of a sprint, in short form (for the preparation of a sprint)
  prepare-done <sprint-id>   record that the preparation of a sprint is complete (its file must pass the check)
  question <task-id or sprint-id> <one line>   add an entry to questions.md; prints its number Q-<n>
  req <ID> [<ID> ...]  print requirements and their verification text
  start <task-id>      record that a task is in work
  done <task-id>       record that a task is complete
  block <task-id> <Q-n>   record that a task waits for an answer (also a task that was done)
  unblock <task-id>    remove the block of a task: the task is open again
  sprint-done <sprint-id>      check off a sprint
  milestone-done <milestone>   check off a milestone
  status               print counts for each sprint

Commands for a writer of the plan:
  check                        examine all plan files; print counts for each file and milestone
  check <sprint-file> ...      print the errors of these files, grouped by card, each with its fix
  check <sprint-file> --warnings   print also the warnings of these files (counted, not errors)
  types                        print the type names inside signatures that no card gives, for each milestone
  check --local <sprint-file> ...   the same, but a name from a card outside these files is only
                               compared with names.md (for work on a part of the plan)
  names [<text>]               print the registry: name, file, signature, giving card, using cards
  carried [--open]             print each Carried row with its target card; --open prints the rows
                               without a target card as a table for each target sprint
  names-table                  write the tables of names.md from the Gives lines
  milestones                   write the card counts into milestones.md
"""
import contextlib
import datetime
import io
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
QUESTIONS = os.path.join(BUILD, "questions.md")
NO_PREPARATION = ("M0-S1",)          # the first sprint has no source to compare with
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
# Warnings of the check: counted, not errors (templates/task.md, section Tests)
LOOSE_VERBS = r"\b(names|shows|tells|mentions|describes|explains|indicates|reports|states)\b"
PLACEHOLDER_RE = re.compile(r"(?<![\w$.)\]>])<([a-z][A-Za-z0-9 _'/-]*)>")
HTML_TAGS = set("""a b i p div span button input main nav header footer section h1 h2 h3 h4 h5 h6 ul ol li table tr td th
form label select option textarea iframe img pre code body html head title dialog details summary canvas svg script style
link meta br hr em strong video audio aside article kbd mark del ins sub sup small output progress blockquote""".split())
WARNING_CODES = ("test-placeholder", "test-loose", "failure-text")
# A placeholder in a test is a fault where a text or a value that the card must decide stands in the brackets.
# It is no fault where it is a value that exists only when the test runs: the test makes it, or reads it from a result.
# The word that decides is the last one, or the last one before "of", "with" or "that". A word that is not here is a fault.
RUN_TIME_WORDS = set("""
id identifier identifiers name pid port path file directory folder root home cwd dir mirror url address link host device
workspace project container network volume image engine run runid moveid serial digest hash oid sha commit snapshot index
indextree worktree reference copy bundle fifo marker user variable key token task entry request operation element-id
checkout head
""".split())
ELIDED_FAILURE_RE = re.compile(r'failure\("([^"]+)"(?:,\s*(?:\.\.\.|\u2026))?\)')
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
USES_RE = re.compile(r"^`([^`]+)`(?: in `([^`]+)`)?: `([^`]+)` \((M\d-S\d+b?-T\d\d[b-d]?)(, source)?\)$")
FILE_RE = re.compile(r"^(create|change|delete) `([^`]+)`(?: \([^()]*\))?$")


def is_run_time(words):
    """True for the text of a placeholder that stands for a value of the run (see RUN_TIME_WORDS)."""
    if words.startswith("random ") or re.match(r"^[a-z]$|^([a-z])\1$|^[a-z]+-\d+$", words):
        return True                        # a value that the test draws; <a> and <bb>: a variable that the same test sets
    if "/" in words:
        return True                        # <owner/repo/demo>: the parts of a path
    head = re.split(r" (?:of|with|that|in) ", words)[0].split()[-1].lower()
    return head in RUN_TIME_WORDS or re.match(r"^number of the (?:process|child)$", words) is not None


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
    card["source_uses"] = set()      # names of Uses entries that a preparation took from the source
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
                if m.group(5):
                    card["source_uses"].add(name)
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
    prepared, was_done = set(), set()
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
                if p[2] == "done":
                    was_done.add(p[1])
                if p[2] == "blocked" and len(p) > 3:
                    blocks[p[1]] = p[3]
            elif len(p) >= 3 and SPRINT_RE.match(p[1]) and p[2] == "prepared":
                prepared.add(p[1])
    return {"lines": lines, "sprints": sprints, "milestones": milestones,
            "sprints_done": set(s for s, done in sprints if done), "state": state, "blocks": blocks, "prepared": prepared, "was_done": was_done}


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
    """names.md -> name -> {path, sig, made, extended}."""
    names = {}
    if not os.path.exists(NAMES):
        return names
    for line in read(NAMES):
        if not line.startswith("| ") or line.startswith("| ---") or line.startswith("| Thing"):
            continue
        cells = [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", line)[1:-1]]
        if len(cells) != 5:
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
    return names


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
        self.names = load_names()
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
        if sprint not in NO_PREPARATION and sprint not in pr["prepared"]:
            print("PREPARE %s  Compare the cards of %s with the source before its first task." % (sprint, rel(path)))
            print("Do docs/build/prompts/prepare-sprint.md for %s. Start: python3 docs/build/tools/plan.py verify %s"
                  % (sprint, sprint))
            return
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
            if c["id"] in pr["was_done"]:
                print("This task was done and is open again after a question. Read the answer in docs/build/questions.md first."
                      " Its tests exist: in step 5 of the loop, write only tests that the answer adds.")
            return
        if waiting:
            print("BLOCKED %s  No task of this sprint can start. Stop and tell the person." % sprint)
            for w in waiting:
                print("  " + w)
            return
        print("SPRINT-CHECK %s  All tasks are done. Do docs/build/prompts/sprint-check.md for %s."
              % (sprint, rel(path)))
        return
    for ms, done in pr["milestones"]:
        if not done:
            print("MILESTONE-DEMO %s  All sprints are done. Stop and tell the person: a person runs the exit"
                  " demonstration of %s in docs/build/roadmap.md, then `plan.py milestone-done %s`." % (ms, ms, ms))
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
    plan = Plan()
    c = plan.cards.get(task, c)
    if not c["uses"]:
        print("Names from earlier cards: none. This card needs no file that it does not make.")
    else:
        print("Names from earlier cards (the plan's text; the file is the reference: python3 docs/build/tools/plan.py verify %s):" % task)
    for name, upath, sig, giver in c["uses"]:
        title = plan.cards[giver]["title"] if giver in plan.cards else "?"
        where = "" if name == upath else "  in %s" % upath
        print("  %s%s  (made by %s %s)" % (name, where, giver, title))
        print("      %s" % sig)
        now = [g for g in plan.givers.get(name, []) if g[0] == giver]
        if name in c["source_uses"]:
            print("      (the preparation of the sprint took this entry from the source)")
        elif now and now[0][2] != sig:
            print("      WARNING the giving card says: %s" % now[0][2])
        for card, part in earlier_parts(plan, name, sig, ""):
            print("      and from %s: %s" % (card, part))
    for name, gpath, sig in c["gives"]:
        parts = earlier_parts(plan, name, sig, task)
        if parts:
            print("This card adds to %s. Its members before this card:" % name)
            for card, part in parts:
                print("      from %s: %s" % (card, part))
    given, unknown = type_closure(plan, c)
    if given or unknown:
        print()
        print("Types of these signatures (inside the entries of Uses and Gives; each one time):")
    inner = False
    for word, gcard, gpath, gsig, depth in given:
        if depth > 1 and not inner:
            inner = True
            print("  Inside those types:")
        print("  %s  in %s  (made by %s)" % (word, gpath, gcard))
        print("      %s" % gsig)
    if unknown:
        print("  No card gives these types: %s." % ", ".join(unknown))
        print("  Find them in the files above (`plan.py verify %s` searches them). Do not invent one." % task)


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


def cmd_prepare_done(sprint, with_errors):
    path = sprint_path(sprint)
    pr = load_progress()
    if sprint not in [s for s, _ in pr["sprints"]] or not os.path.exists(path):
        die("%s is not a sprint with a file" % sprint)
    if sprint in pr["prepared"]:
        die("%s is already prepared" % sprint)
    plan = Plan()
    errors = Errors()
    every = check_roadmap(plan, errors, full=False)
    errors.items = []                 # only the errors of the sprint file count here
    check_sprint(plan, path, every, {path}, False, errors)
    if errors.items and not with_errors:
        print("ERROR %s has %d errors after the preparation. A changed sprint file must pass the check." % (rel(path), len(errors.items)))
        print("Run `python3 docs/build/tools/plan.py check %s`, correct what you changed, and run this command again." % rel(path))
        print("If an error is not in a line that the preparation can change: write a question and stop."
              " A person runs `prepare-done %s --with-errors`." % sprint)
        sys.exit(2)
    append_log("%s prepared" % sprint)
    print("OK %s prepared%s" % (sprint, " (with %d errors of the check)" % len(errors.items) if errors.items else ""))


def cmd_question(ident, title):
    if not TASK_RE.match(ident) and not SPRINT_RE.match(ident):
        die("not a task identifier or a sprint identifier: " + ident)
    lines = read(QUESTIONS)
    numbers = [int(m.group(1)) for m in (re.match(r"^## Q-(\d+) ", l) for l in lines) if m]
    n = max(numbers) + 1 if numbers else 1
    while lines and lines[-1].strip() == "":
        lines.pop()
    if lines and lines[-1].strip() == "(none)":
        lines.pop()
        while lines and lines[-1].strip() == "":
            lines.pop()
    lines += ["", "## Q-%d %s" % (n, squeeze(title)), "",
              "- Task: %s" % ident,
              "- Date: %s" % datetime.date.today().isoformat(),
              "- Kind: <one kind of the entry form>",
              "- Where: <file and requirement identifier or card part>",
              "- Quote: \"<the exact text>\"",
              "- Problem: <two sentences at most>",
              "- Options: (a) <...> (b) <...>",
              "- Proposal: <a or b, with one line of reason>",
              "- Evidence: <the command and the first error line, or none>",
              "- Status: open", "",
              "Answer:"]
    with open(QUESTIONS, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("Q-%d" % n)
    print("The entry is at the end of %s. Replace each text in <...> there." % rel(QUESTIONS))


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
    print("and into the start of a test name (`docs/build/templates/sprint.md`, Coverage).")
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


SHARED_BY = 3        # names.md has a name that cards of this many sprints use, besides the sprint that gives it
NAME_PARTS = [("Results, records, settings and other shared code", ("src/shared/",)),
              ("Controller", ("src/controller/",)),
              ("Supervisor and agent command", ("src/supervisor/", "src/agentcmd/", "src/container/", "images/")),
              ("Server and command line", ("src/server/", "src/cli/", "src/main")),
              ("Window", ("src/window/",)),
              ("Stand-ins and test helpers", ("src/testing/", "tests/")),
              ("Project, scripts and release", ("",))]


def names_tables(plan):
    """The tables of names.md, from the Gives lines. The column "Thing" stays as it is; a new row gets the title of its card."""
    things = {}
    for line in read(NAMES):
        cells = [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", line)[1:-1]]
        if len(cells) == 5 and cells[1].startswith("`"):
            things[(cells[1].strip("`"), cells[3])] = cells[0]
    rows = {}
    for name, givers in plan.givers.items():
        home = sprint_of(givers[0][0])
        users = {sprint_of(u) for g in givers for u in plan.users.get((name, g[0]), [])} - {home}
        if len(users) >= SHARED_BY:
            rows.setdefault(givers[0][1], []).append(name)
    order = lambda card: plan.index[card]
    parts = [[] for _ in NAME_PARTS]
    for path, names in rows.items():
        # one row for each card that makes names of this file: the check reads one maker for each name
        for maker in sorted({plan.givers[n][0][0] for n in names}, key=order):
            mine = [n for n in names if plan.givers[n][0][0] == maker]
            later = sorted({g[0] for n in mine for g in plan.givers[n][1:]}, key=order)
            cells = []
            for n in mine:
                cells.append("`%s`: `%s`" % (n, plan.givers[n][0][2]) if "`" not in plan.givers[n][0][2] else "`%s`" % n)
            thing = things.get((path, maker)) or things.get((path, sprint_of(maker))) or plan.cards[maker]["title"]
            row = [thing, "`%s`" % path, ", ".join(cells), maker, ", ".join(later) or "-"]
            part = next(i for i, (_, heads) in enumerate(NAME_PARTS) if path.startswith(heads))
            parts[part].append((path, order(maker), "| %s |" % " | ".join(c.replace("|", "\\|") for c in row)))
    out = []
    for (title, _), part in zip(NAME_PARTS, parts):
        out += ["## " + title, "", "| Thing | Path | Names with signatures | Made in | Extended in |", "| --- | --- | --- | --- | --- |"]
        out += [row for _, _, row in sorted(part)] + [""]
    return out


def cmd_names_table():
    plan = Plan()
    head = read(NAMES)
    first = next((i for i, l in enumerate(head) if l.startswith("## ")), len(head))
    tables = names_tables(plan)
    with open(NAMES, "w", encoding="utf-8") as f:
        f.write("\n".join(head[:first] + tables))
    print("OK %s has %d rows" % (rel(NAMES), sum(l.startswith("| ") and "`" in l for l in tables)))


# ---------- check ----------

class Errors:
    def __init__(self):
        self.items = []      # (file, card, code, message, fix)
        self.cross = []      # (file, card, message)
        self.warnings = []   # (file, card, code, message, fix): counted, not errors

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


def check_card(plan, sp, c, want, every, scope, local, err, cross, warn):
    cid, f, text = c["id"], c["fields"], c["text"]
    sprint = c["sprint"]
    size = f.get("Size")
    lim = LIMITS.get(size, LIMITS["medium"])

    # --- form
    card_lines = len(c["lines"]) - len(c["source_uses"])     # entries of a preparation do not count
    if card_lines > MAX_CARD_LINES:
        err(cid, "lines", "%d lines, the maximum is %d" % (card_lines, MAX_CARD_LINES),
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
        if field == "Uses":
            items = [i for i in items if i[0] not in c["source_uses"]]
        if len(items) > MAX_NAMES:
            err(cid, "size", "%d entries in %s, the maximum is %d" % (len(items), field, MAX_NAMES),
                "split the card; give only names that later cards use")
    for name, path, sig in c["gives"]:
        if FREE_EXTENDS_RE.search(sig):
            err(cid, "gives-extends", "the signature of `%s` says 'and the ... of' a card in free text" % name,
                 "write the full type, or end the signature with ` // adds to <card>` (templates/task.md, 'A type that grows')")
        for card in adds_to(sig):
            if not any(g[0] == card and g[1] == path and plan.position(card, cid) for g in plan.givers.get(name, [])):
                err(cid, "gives-extends", "`%s` adds to %s, which does not give `%s` in `%s` before this card" % (name, card, name, path),
                     "name the earlier card that gives this name (`plan.py names %s`)" % name)
        if mine.get(path) not in ("create", "change"):
            err(cid, "gives-file", "gives `%s` in `%s`, which Files does not create or change" % (name, path),
                "add the file to Files, or correct the path")
        earlier = [g for g in plan.givers.get(name, []) if plan.position(g[0], cid)]
        entry = plan.names.get(name)
        if entry and not earlier:
            made = entry["made"]
            if path != entry["path"] or (entry["sig"] and sig != entry["sig"]):
                err(cid, "names-md", "gives `%s` as `%s` in `%s`; names.md has `%s` in `%s`" % (name, sig, path, entry["sig"] or "(any)", entry["path"]),
                    "copy the path and the signature from names.md, or run `plan.py names-table` if the new form is right")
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
        if name in c["source_uses"]:
            continue                       # a preparation took the entry from the source: the file is the reference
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
        elided = [m.group(1) for m in ELIDED_FAILURE_RE.finditer(step)]
        if elided and not re.search(r"\b[Mm]essages? (?:is|are|has|have|ends?|starts?)\b|`message`|with the message|with the text", step):
            warn(cid, "failure-text", "step %d gives a failure without the text of its message: %s" % (n + 1, ", ".join(sorted(set(elided)))),
                 "write the exact message: `failure(\"reason\", \"<text>\")`, or a sentence `message` is `...` in the same step")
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
    # a later card can give a function with the same word as a member of a type of this card, or as a member that this card adds
    # (or as a member of a type in a signature of Uses: `card` prints that type)
    members = set(re.findall(r"[A-Za-z_][A-Za-z0-9_]*", " ".join([g[2] for g in c["gives"]] + [u[2] for u in c["uses"]]
                                                                 + [n.replace(".", " ") for n in own_names])))
    for word in list(members):
        if word[0].isupper():
            for giver, _, sig in plan.givers.get(word, []):
                if plan.before(giver, cid) or plan.position(giver, cid):
                    members.update(re.findall(r"[A-Za-z_][A-Za-z0-9_]*", sig))
    lacking = set()
    for token in tokens_of("\n".join(c["steps"])):
        for word in set(re.findall(r"[A-Za-z_][A-Za-z0-9_]*", token)):
            if word in own_names or word in GROUND or not DISTINCT_RE.match(word):
                continue
            entry = plan.names.get(word)
            earlier = [g[0] for g in plan.givers.get(word, []) if g[0] != cid and plan.position(g[0], cid)]
            if earlier or (word not in members and entry and entry["made"] and entry["made"] not in (cid, sprint)):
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
        vague = False
        for pattern in VAGUE:
            m = re.search(pattern, asserts)
            if m:
                err(cid, "tests-vague", "Asserts of `%s` is not exact: '%s'" % (name, m.group(0).strip()),
                    "give the exact text, value, exit code or name in backticks that the test compares")
                vague = True
                break
        holes = [m.group(0) for m in PLACEHOLDER_RE.finditer(name + " | " + asserts)
                 if m.group(1) not in HTML_TAGS and not is_run_time(m.group(1))]
        if holes:
            warn(cid, "test-placeholder", "the test `%s` has a placeholder: %s" % (name, ", ".join(sorted(set(holes)))),
                 "write the exact text or value that the test compares, or the name of the field that holds it")
        for sentence in re.split(r"(?<=[.;])\s+", asserts):
            m = re.search(LOOSE_VERBS, re.sub(r"`[^`]*`", "``", sentence))
            if m and not vague and not re.search(r"[`\"]", sentence[sentence.find(m.group(0)):]):
                warn(cid, "test-loose", "Asserts of `%s` has '%s' without an exact text or field: '%s'" % (name, m.group(0), squeeze(sentence)[:90]),
                     "after the verb, give the exact text in backticks or the field with its value")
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

    def warn(card, code, message, fix):
        errors.warnings.append((rel(path), card, code, message, fix))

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
        covered |= check_card(plan, sp, c, want, every, scope, local, err, cross, warn)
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
                "add it to `Secondary` and to a test name of the card that shows it, or add a card (templates/sprint.md, Coverage)")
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
    show_warnings = "--warnings" in args
    paths = [os.path.abspath(a) for a in args if a not in ("--local", "--warnings")]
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
    if show_warnings and detail:
        last = None
        for name, card, code, message, fix in errors.warnings:
            if (name, card) != last:
                print("%s  %s" % (name, card))
                last = (name, card)
            print("    WARNING [%s] %s" % (code, message))
            print("        fix: %s" % fix)
    if errors.warnings:
        table = {}
        for name, _, code, _, _ in errors.warnings:
            m = re.search(r"/(m\d)-", name)
            table.setdefault(code, {}).setdefault(m.group(1).upper() if m else "frame", []).append(1)
        print("Warnings (counted, not errors; `check <sprint-file> --warnings` prints them):")
        for code in WARNING_CODES:
            if code in table:
                print("  %-16s %5d  (%s)" % (code, sum(len(v) for v in table[code].values()),
                                              ", ".join("%s %d" % (k, len(v)) for k, v in sorted(table[code].items()))))
    if not detail:
        print("Type names inside signatures that no card gives: %d (information; `plan.py types` lists them)" % count_unknown_types(plan))
    extra = ", %d to confirm after the merge" % len(errors.cross) if errors.cross else ""
    extra += ", %d warnings" % len(errors.warnings) if errors.warnings else ""
    print("%d sprint files examined, %d errors%s" % (len(paths), len(errors.items), extra))
    sys.exit(1 if errors.items else 0)


# ---------- types inside signatures ----------

# Types of the language, of the runtime and of the libraries of conventions.md section 2: no card gives them.
BUILTIN_TYPES = set("""
Promise PromiseLike Array ReadonlyArray Record Map Set ReadonlyMap ReadonlySet WeakMap WeakSet Partial Required Readonly
Pick Omit Exclude Extract NonNullable ReturnType Parameters Awaited InstanceType Uint8Array Uint16Array Uint32Array
ArrayBuffer ArrayBufferLike SharedArrayBuffer DataView Buffer Date Error TypeError RangeError RegExp URL URLSearchParams
Request Response Headers HeadersInit RequestInit BodyInit AbortSignal AbortController ReadableStream WritableStream
TransformStream WebSocket Blob File FormData Iterable Iterator AsyncIterable AsyncIterator AsyncIterableIterator
AsyncGenerator Generator IterableIterator Function Object String Number Boolean Symbol BigInt JSON Math Infinity NaN
Capitalize Lowercase Uppercase Disposable AsyncDisposable TextEncoder TextDecoder NodeJS Timer Timeout Worker
MessagePort MessageEvent MessageChannel Event EventTarget CloseEvent ErrorEvent KeyboardEvent MouseEvent PointerEvent
FocusEvent InputEvent ClipboardEvent DragEvent CustomEvent Document Window Location Storage History Navigator Node
Element HTMLElement HTMLInputElement HTMLTextAreaElement HTMLButtonElement HTMLDivElement HTMLIFrameElement
HTMLCanvasElement HTMLAnchorElement HTMLFormElement HTMLSelectElement SVGElement DOMRect Notification Selection Range
React ReactNode ReactElement JSX CSSProperties Dispatch SetStateAction RefObject MutableRefObject ComponentType
PropsWithChildren Bun Subprocess Database Statement Server ServerWebSocket Socket TCPSocket Zod ZodType ZodSchema
ZodTypeAny ZodObject Terminal Page Browser BrowserContext Locator Console Intl Atomics Proxy Reflect
fetch BroadcastChannel LockManager ImageBitmap ImageData Uint8ClampedArray FileHandle RenderResult Component
""".split())
ADDS_RE = re.compile(r"(?://\s*adds to|\(and the (?:optional )?(?:fields|members|values) of)\s+((?:M\d-S\d+b?-T\d\d[b-d]?(?:,? and |, )?)+)")
FREE_EXTENDS_RE = re.compile(r"\band the (?:optional )?(?:fields|members|values) of\b")
SOURCE_MARK = "source"


def sig_code(sig):
    """A signature without its string texts and without its comment."""
    text = re.sub(r"\"(?:[^\"\\]|\\.)*\"|'(?:[^'\\]|\\.)*'", '""', sig)
    return re.split(r"//|\(and the ", text, maxsplit=1)[0]


def sig_types(sig, own=""):
    """The type names in a signature, in the sequence of the text: PascalCase names, and names after `typeof`."""
    out = []
    code = sig_code(sig)
    for m in re.finditer(r"(?<![\w$.])(typeof\s+)?([A-Za-z_$][\w$]*)", code):
        word = m.group(2)
        if word == own or word == own.split(".")[0] or word in out:
            continue
        if m.group(1) or re.match(r"^[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*$", word):
            out.append(word)
    return out


def adds_to(sig):
    """The cards that a signature of the form `... // adds to M1-S5-T01` names (also the old text form)."""
    m = ADDS_RE.search(sig)
    return re.findall(r"M\d-S\d+b?-T\d\d[b-d]?", m.group(1)) if m else []


def giver_for(plan, name, cid):
    """The newest entry of `name` that is given when card cid is in work: (card, path, signature) or None."""
    best = None
    for g in plan.givers.get(name, []):
        if g[0] == cid or plan.position(g[0], cid):
            best = g
    return best


def type_closure(plan, c):
    """(given, unknown): the types in the signatures of a card, through the signatures of those types.
    given: [(name, card, path, signature, depth)], each one time, depth 1 for a type that an entry of the card names;
    unknown: [name] that no card gives up to this card."""
    cid = c["id"]
    shown = set(g[0] for g in c["gives"]) | set(u[0] for u in c["uses"])
    todo = [(item[0], item[2], 1) for item in c["uses"]] + [(item[0], item[2], 1) for item in c["gives"]]
    given, unknown, seen = [], [], set()
    while todo:
        own, sig, depth = todo.pop(0)
        for word in sig_types(sig, own):
            if word in seen or word in shown or word in GROUND or word in BUILTIN_TYPES or len(word) < 3:
                continue
            seen.add(word)
            g = giver_for(plan, word, cid)
            if g:
                given.append((word, g[0], g[1], g[2], depth))
                todo.append((word, g[2], depth + 1))
            elif not any(k.startswith(word + ".") for k in plan.givers):
                unknown.append(word)
    return given, unknown


def earlier_parts(plan, name, sig, cid):
    """The entries that a signature with `// adds to <card>` builds on: [(card, signature)], oldest last."""
    out, todo, seen = [], adds_to(sig), set()
    while todo:
        card = todo.pop(0)
        if card in seen or card == cid:
            continue
        seen.add(card)
        for g in plan.givers.get(name, []):
            if g[0] == card:
                out.append((card, g[2]))
                todo.extend(adds_to(g[2]))
    return out


def cmd_types():
    plan = Plan()
    per_ms, names = {}, {}
    for cid in sorted(plan.cards, key=lambda i: plan.index[i]):
        c = plan.cards[cid]
        ms = cid.split("-")[0]
        stat = per_ms.setdefault(ms, {"names": set(), "cards": 0, "entries": 0})
        hit = False
        for item in c["uses"] + c["gives"]:
            words = [w for w in sig_types(item[2], item[0])
                     if w not in GROUND and w not in BUILTIN_TYPES and len(w) >= 3 and w not in plan.givers
                     and not any(k.startswith(w + ".") for k in plan.givers)]
            if words:
                stat["entries"] += 1
                hit = True
            for w in words:
                stat["names"].add(w)
                names.setdefault(w, []).append(cid)
        stat["cards"] += 1 if hit else 0
    print("Type names inside the signatures of Gives and Uses that no card gives.")
    print("They are not built-in (the list BUILTIN_TYPES of plan.py) and not names of conventions.md section 5.7.")
    print("This is information, not an error: at build time `plan.py verify` finds such a type in the source.")
    print()
    for name in sorted(names, key=lambda n: (plan.index[names[n][0]], n)):
        cards = sorted(set(names[name]), key=lambda i: plan.index[i])
        print("%-34s %3d entries in %3d cards, first in %s" % (name, len(names[name]), len(cards), cards[0]))
    print()
    for ms in sorted(per_ms):
        s = per_ms[ms]
        print("%s: %d names, in %d entries of %d cards" % (ms, len(s["names"]), s["entries"], s["cards"]))
    print("All: %d names" % len(names))


def count_unknown_types(plan):
    names = set()
    for c in plan.cards.values():
        for item in c["uses"] + c["gives"]:
            for w in sig_types(item[2], item[0]):
                if (w not in GROUND and w not in BUILTIN_TYPES and len(w) >= 3 and w not in plan.givers
                        and not any(k.startswith(w + ".") for k in plan.givers)):
                    names.add(w)
    return len(names)


# ---------- verify: the source of the build tree is the reference ----------

IDENT = r"[A-Za-z_$][\w$]*"
DECL_WORDS = r"function\*?|const|let|var|class|interface|type|enum"
MODIFIERS = r"(?:(?:readonly|public|private|protected|static|async|abstract|override|declare|get|set)\s+)*"
MAX_DECL_LINES = 30


def plain(line):
    """A source line without its string texts and its line comment (for the count of brackets)."""
    line = re.sub(r"\"(?:[^\"\\]|\\.)*\"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`", '""', line)
    return line.split("//", 1)[0]


def split_top(text, seps=",;"):
    """Split at the separators that are in no bracket. `=>` does not close an angle bracket."""
    out, depth, cur = [], 0, ""
    for n, ch in enumerate(text):
        if ch in "([{" or (ch == "<" and n > 0 and re.match(r"[\w$>]", text[n - 1])):
            depth += 1
        elif ch in ")]}" or (ch == ">" and text[n - 1] != "=" and depth > 0):
            depth -= 1
        if depth == 0 and (ch in seps):
            out.append(cur)
            cur = ""
        else:
            cur += ch
    out.append(cur)
    return [p.strip() for p in out if p.strip()]


def balanced(text, start):
    """The text between the bracket at `start` and its partner; None if it does not close."""
    pairs = {"(": ")", "{": "}", "[": "]"}
    depth = 0
    for n in range(start, len(text)):
        if text[n] in pairs:
            depth += 1
        elif text[n] in pairs.values():
            depth -= 1
            if depth == 0:
                return text[start + 1:n]
    return None


def param_names(text):
    """'a: string, b?: number, { c }: X' -> ['a', 'b', '{}']."""
    out = []
    for part in split_top(text, ","):
        m = re.match(r"^(?:\.\.\.)?(?:(?:readonly|public|private|protected)\s+)?(%s)\s*[?:=,]?" % IDENT, part)
        out.append(m.group(1) if m and not part.startswith(("{", "[")) else "{}")
    return out


def member_names(body):
    """The names of the members at the first level of the text between two braces."""
    out = []
    for part in split_top(body.replace("\n", ";"), ";,"):
        part = re.sub(r"^(?:/\*.*?\*/\s*)+", "", part)
        m = re.match(r"^%s(%s|#%s)\s*[?!]?\s*[:(<=]" % (MODIFIERS, IDENT, IDENT), part)
        if m and m.group(1) not in out:
            out.append(m.group(1))
    return out


def literals(text):
    return re.findall(r"\"((?:[^\"\\]|\\.)*)\"", text)


def card_shape(name, sig):
    """What a card says about a thing, as far as a simple comparison can use it:
    ('function', [parameter names]) | ('members', [names]) | ('values', [texts]) | ('constant', text) | None."""
    short = name.split(".")[-1]
    code = re.split(r"\s//|\(and the ", sig, maxsplit=1)[0].strip()
    m = re.match(r"^(?:export\s+)?(?:async\s+)?(?:function\s+)?%s\s*(<[^(]*>)?\s*\(" % re.escape(short), code)
    if m:
        inside = balanced(code, m.end() - 1)
        return ("function", param_names(inside)) if inside is not None else None
    m = re.match(r"^(?:export\s+)?(?:abstract\s+)?(type|interface|class)\s+%s\b([^{=]*)(=?)\s*" % re.escape(short), code)
    if m:
        rest = code[m.end():]
        if rest.startswith("{") or (m.group(1) != "type" and "{" in code):
            inside = balanced(code, code.index("{", m.start()))
            return ("members", member_names(inside)) if inside else None
        if m.group(1) == "type" and re.match(r"^\|?\s*\"", rest) and "{" not in rest and "<" not in rest:
            return ("values", literals(rest))
        return None
    m = re.match(r"^(?:export\s+)?const\s+%s\b[^=]*=\s*(-?[\d_.]+|\"[^\"]*\")\s*$" % re.escape(short), code)
    if m:
        return ("constant", m.group(1).replace("_", ""))
    return None


def declaration(lines, n):
    """The lines of the declaration that starts in line n: up to the end of its head or of its block."""
    first = plain(lines[n])
    is_function = (re.search(r"\bfunction\b|=\s*(?:async\s*)?(?:<[^>]*>\s*)?\(|=>", first) is not None
                   or re.match(r"^\s*%s[\w$#]+\s*(?:<[^(]*>)?\s*\(" % MODIFIERS, first) is not None)
    depth, out, opened = 0, [], False
    for k in range(n, min(len(lines), n + 200)):
        text = plain(lines[k])
        cut = None
        for i, ch in enumerate(text):
            if ch in "([{":
                if ch == "{" and depth == 0 and is_function and opened:
                    cut = i            # the body of a function starts: the head is complete
                    break
                depth += 1
                opened = True
            elif ch in ")]}":
                depth -= 1
        out.append(lines[k] if cut is None else lines[k][:cut + 1].rstrip())
        if cut is not None:
            break
        tail = text.rstrip()
        nxt = plain(lines[k + 1]).strip() if k + 1 < len(lines) else ""
        if depth <= 0 and not tail.endswith(("=", "|", "&", ",", "=>", "extends", "implements")) \
                and not nxt.startswith(("|", "&", ".", "?", ":", "=>", "extends", "implements")):
            break
    return out


def find_declarations(lines, name):
    """[(line index, exported)] of the declarations of a name in a file, and the lines of export lists with it."""
    decl = re.compile(r"^\s*(export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:%s)\s+%s(?![\w$])"
                      % (DECL_WORDS, re.escape(name)))
    found, listed = [], []
    for n, line in enumerate(lines):
        m = decl.match(line)
        if m:
            found.append((n, bool(m.group(1))))
    text = "\n".join(lines)
    for m in re.finditer(r"export\s+(?:type\s+)?\{([^}]*)\}(?:\s*from\s*[\"']([^\"']+)[\"'])?", text):
        for part in m.group(1).split(","):
            words = part.split()
            if words and words[-1] == name:
                listed.append((text.count("\n", 0, m.start()), m.group(2)))
    return found, listed


def source_lines(path):
    full = os.path.join(ROOT, path)
    if not os.path.isfile(full):
        return None
    try:
        with open(full, encoding="utf-8", errors="replace") as f:
            return f.read().split("\n")
    except OSError:
        return None


def resolve_import(path, spec):
    """The file below the root that `import ... from "<spec>"` in the file `path` names, or None."""
    if not spec.startswith("."):
        return None
    base = os.path.normpath(os.path.join(os.path.dirname(path), spec))
    for cand in (base, base + ".ts", base + ".tsx", os.path.join(base, "index.ts")):
        if os.path.isfile(os.path.join(ROOT, cand)):
            return cand
    return None


def imports_of(lines, path):
    """imported name -> file below the root, for the relative imports of a file; also the files of `export *`."""
    text = "\n".join(lines)
    out, stars = {}, []
    for m in re.finditer(r"(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*[\"']([^\"']+)[\"']", text):
        target = resolve_import(path, m.group(2))
        if not target:
            continue
        for part in m.group(1).split(","):
            words = part.replace("type ", " ").split()
            if words:
                out[words[0]] = target
    for m in re.finditer(r"export\s+\*\s+from\s*[\"']([^\"']+)[\"']", text):
        target = resolve_import(path, m.group(1))
        if target:
            stars.append(target)
    return out, stars


def numbered(lines, n, block):
    shown = block[:MAX_DECL_LINES]
    out = ["%d: %s" % (n + 1 + k, text) for k, text in enumerate(shown)]
    if len(block) > len(shown):
        out.append("... %d more lines: open the file" % (len(block) - len(shown)))
    return out


def locate(path, name, hops=2):
    """Find the export of a name: (file, lines, line index, exported) or None. Follows `export ... from`."""
    lines = source_lines(path)
    if lines is None:
        return None
    found, listed = find_declarations(lines, name)
    exported = [f for f in found if f[1]]
    if exported:
        return path, lines, exported[0][0], True
    if found and any(not target for _, target in listed):
        return path, lines, found[0][0], True
    if hops > 0:
        _, stars = imports_of(lines, path)
        for target in [resolve_import(path, t) for _, t in listed if t] + stars:
            hit = locate(target, name, hops - 1) if target else None
            if hit:
                return hit
    if found:
        return path, lines, found[0][0], False
    return None


def compare(name, sig, lines, n, block):
    """The clear differences between the entry of a card and the declaration in the file: a list of texts."""
    shape = card_shape(name, sig)
    if not shape:
        return []
    kind, want = shape
    text = "\n".join(plain(l) for l in block)
    raw = "\n".join(block)
    short = name.split(".")[-1]
    if kind == "function":
        m = re.search(r"(?<![\w$])%s\s*(?:<[^(=]*>)?\s*[?]?\s*(?::[^=]*?)?(?:=\s*(?:async\s*)?(?:function\s*)?(?:<[^(]*>)?\s*)?\(" % re.escape(short), text)
        inside = balanced(text, m.end() - 1) if m else None
        if inside is None:
            return []
        have = param_names(inside)
        same = len(have) == len(want) and all(a == b or "{}" in (a, b) for a, b in zip(want, have))
        return [] if same else ["parameters in the card: (%s); in the file: (%s)" % (", ".join(want), ", ".join(have))]
    if kind == "members":
        if "{" not in text:
            return []
        start = text.index("{")
        head, inside = text[:start], balanced(text, start)
        if inside is None:
            return []
        after = text[start + len(inside) + 2:]
        if re.search(r"\bextends\b|&|\|", head) or re.search(r"&|\|", after) or re.search(r"^\s*\[", inside):
            return []                      # members come also from other types: not compared
        have = member_names(inside)
        missing = [w for w in want if w not in have]
        return ["members in the card that the file does not have: %s (the file has: %s)"
                % (", ".join(missing), ", ".join(have) or "none")] if missing else []
    if kind == "values":
        have = literals(raw)
        if not have or re.search(r"[{<(]|\btypeof\b", text.split("=", 1)[-1]):
            return []
        missing = [w for w in want if w not in have]
        return ["values in the card that the file does not have: %s (the file has: %s)"
                % (", ".join('"%s"' % w for w in missing), ", ".join('"%s"' % h for h in have))] if missing else []
    if kind == "constant":
        m = re.search(r"=\s*(-?[\d_.]+|\"[^\"]*\")\s*(?:as const\s*)?;?\s*(?://.*)?$", block[0])
        if m and m.group(1).replace("_", "") != want:
            return ["value in the card: %s; in the file: %s" % (want, m.group(1))]
    return []


def verify_entry(name, path, sig):
    """-> (status, lines to print). status: FOUND | DIFFERENT | ABSENT FILE | ABSENT NAME | FILE ONLY."""
    lines = source_lines(path)
    if lines is None:
        return "ABSENT FILE", []
    if name == path:
        return "FOUND", ["the file exists (%d lines)" % len(lines)]
    if re.match(r"^%s$" % IDENT, name):
        hit = locate(path, name)
        if not hit:
            source = imports_of(lines, path)[0].get(name)
            return "ABSENT NAME", ["the file exists and has no declaration of `%s`%s"
                                   % (name, "; it imports the name from %s" % source if source else "")]
        file, flines, n, exported = hit
        block = declaration(flines, n)
        out = ["%s%s" % ("" if file == path else file + ":", l) for l in numbered(flines, n, block)]
        if not exported:
            return "ABSENT NAME", ["the file declares `%s` without `export`:" % name] + out
        diff = compare(name, sig, flines, n, block)
        return ("DIFFERENT", out + ["card: " + sig] + diff) if diff else ("FOUND", out)
    m = re.match(r"^(%s)\.(%s)$" % (IDENT, IDENT), name)
    if m:
        owner = locate(path, m.group(1))
        member = re.compile(r"^\s*%s%s\s*[?!]?\s*[:(<=]" % (MODIFIERS, re.escape(m.group(2))))
        if owner:
            file, flines, n, _ = owner
            block = declaration(flines, n)
            for k in range(1, len(block)):
                if member.match(block[k]):
                    part = declaration(flines, n + k)
                    out = ["%s%s" % ("" if file == path else file + ":", l) for l in numbered(flines, n + k, part)]
                    diff = compare(name, sig, flines, n + k, part)
                    return ("DIFFERENT", out + ["card: " + sig] + diff) if diff else ("FOUND", out)
        quoted = [k for k, l in enumerate(lines) if '"%s"' % name in l or "'%s'" % name in l]
        if quoted:
            return "FOUND", ["%d: %s" % (quoted[0] + 1, lines[quoted[0]].rstrip())]
        loose = [k for k, l in enumerate(lines) if member.match(l)]
        if loose:
            return "FOUND", ["%d: %s" % (k + 1, lines[k].rstrip()) for k in loose[:3]]
        if owner:
            return "ABSENT NAME", ["`%s` is in %s; it has no member `%s`" % (m.group(1), owner[0], m.group(2))]
        return "ABSENT NAME", ["the file exists and has neither `%s` nor the text \"%s\"" % (m.group(1), name)]
    # a server method with more parts, a command, a message: not a name of the language
    words = re.sub(r"\s*\([^)]*\)\s*$", "", name)
    words = re.sub(r"^mindhead\s+", "", words).split()
    texts = [re.sub(r"\s*\([^)]*\)\s*$", "", name)] + [w for w in words if not w.startswith("-")][-1:]
    for text in texts:
        hits = [k for k, l in enumerate(lines) if '"%s"' % text in l or "'%s'" % text in l]
        if hits:
            return "FOUND", ["%d: %s" % (k + 1, lines[k].rstrip()) for k in hits[:2]]
    return "FILE ONLY", ["the file exists; `%s` is not an export name and a text search did not find it: open the file" % name]


def find_type(plan, c, word):
    """Search a type that no card gives: in the files of Uses and Files, and in the files that they import it from."""
    paths = []
    for p in [u[1] for u in c["uses"]] + [p for _, p in c["files"]]:
        if p not in paths and re.search(r"\.tsx?$", p):
            paths.append(p)
    for p in paths:
        lines = source_lines(p)
        if lines is None:
            continue
        hit = locate(p, word)
        if not hit:
            names, _ = imports_of(lines, p)
            hit = locate(names[word], word) if word in names else None
        if hit and hit[3]:
            return hit
    return None


def verify_card(plan, pr, c, brief):
    """Print the comparison of one card with the source. Returns the count of each status."""
    cid = c["id"]
    counts = {}
    for name, path, sig, giver in c["uses"]:
        status, detail = verify_entry(name, path, sig)
        counts[status] = counts.get(status, 0) + 1
        where = "" if name == path else "  %s" % path
        note = ""
        if status.startswith("ABSENT"):
            if pr["state"].get(giver) == "done" or sprint_of(giver) in pr["sprints_done"]:
                note = "  <- %s is done and must give it: stop and write a question" % giver
                counts["stop"] = counts.get("stop", 0) + 1
            else:
                note = "  <- no fault now: progress.md does not record %s as done" % giver
                counts["later"] = counts.get("later", 0) + 1
        if brief and status == "FOUND":
            continue
        print("%-11s %s%s  (%s)%s" % (status, name, where, giver, note))
        if status == "ABSENT FILE" or (brief and status.startswith("ABSENT")):
            continue
        if status.startswith("ABSENT"):
            print("    card: " + sig)
        for line in detail:
            print("    " + line)
        if status == "DIFFERENT":
            print("    The file wins: use what it exports. (The comparison is simple: names of parameters, members and values.)")
    given, unknown = type_closure(plan, c)
    rows = []
    deeper = {}
    for word, gcard, gpath, gsig, depth in given:
        status, detail = verify_entry(word, gpath, gsig)
        if depth > 1 and status != "DIFFERENT":      # a type inside a type: only the count, `plan.py card` has its text
            deeper[status] = deeper.get(status, 0) + 1
            continue
        if not (brief and status == "FOUND"):
            rows.append(("%-11s %s  %s  (%s)" % (status, word, gpath, gcard),
                         detail if status in ("FOUND", "DIFFERENT") else [] if brief else ["plan: " + gsig]))
    if deeper and not brief:
        rows.append(("Types inside those types: %s. Open the file of a type when you need one."
                     % ", ".join("%d %s" % (v, k) for k, v in sorted(deeper.items())), []))
    for word in unknown:
        hit = find_type(plan, c, word)
        if hit:
            file, flines, n, _ = hit
            if not brief:
                state, maker = plan.file_state(file, cid)
                rows.append(("%-11s %s  %s  (no card gives it; %s)" % ("FOUND", word, file, "%s made the file" % maker if maker else "no card makes the file"),
                             numbered(flines, n, declaration(flines, n))))
        else:
            counts["type?"] = counts.get("type?", 0) + 1
            rows.append(("%-11s %s  (no card gives it; not in the files of Uses and Files or their imports)" % ("NOT FOUND", word), []))
    if rows:
        print("Types of these signatures:")
        for head, detail in rows:
            print("  " + head)
            for line in detail:
                print("      " + line)
    return counts


def cmd_verify(ident):
    plan = Plan()
    pr = load_progress()
    if TASK_RE.match(ident):
        if ident not in plan.cards:
            die("no card " + ident)
        cards, brief = [plan.cards[ident]], False
    elif SPRINT_RE.match(ident):
        if ident not in plan.sprints:
            die("no sprint file for " + ident)
        cards, brief = plan.sprints[ident]["cards"], True
    else:
        die("not a task identifier or a sprint identifier: " + ident)
    print("Source tree: %s. For each entry of Uses the file is the reference, not the card." % (os.path.join(ROOT, "src") if os.path.isdir(os.path.join(ROOT, "src")) else "no directory src/ yet"))
    if brief:
        print("Entries with FOUND are counted and not printed. `plan.py verify <task>` prints the declarations of one card.")
    total = {}
    for c in cards:
        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            counts = verify_card(plan, pr, c, brief)
        body = buffer.getvalue()
        if body or not brief:                    # the short form omits a card with nothing to report
            print()
            print("== %s  %s" % (c["id"], c["title"]))
            print(body if c["uses"] or body else "Uses: none\n", end="")
        for k, v in counts.items():
            total[k] = total.get(k, 0) + v
    print()
    n = sum(len(c["uses"]) for c in cards)
    print("%s: %d Uses entries: %s" % (ident, n, ", ".join(
        "%d %s" % (total.get(k, 0), k) for k in ("FOUND", "DIFFERENT", "FILE ONLY", "ABSENT FILE", "ABSENT NAME"))))
    if total.get("later"):
        print("%d of the absent entries are no fault now: progress.md does not record the giving card as done." % total["later"])
    if total.get("stop"):
        print("%d absent entries are faults: an earlier card is done and its file or name is not there. Write a question for each." % total["stop"])
    if total.get("type?"):
        print("%d types of the signatures were not found: read the import lines of the file that uses them." % total["type?"])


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
    elif cmd == "verify" and len(args) == 1:
        cmd_verify(args[0])
    elif cmd == "types" and not args:
        cmd_types()
    elif cmd == "prepare-done" and len(args) in (1, 2) and args[1:] in ([], ["--with-errors"]):
        cmd_prepare_done(args[0], len(args) == 2)
    elif cmd == "question" and len(args) >= 2:
        cmd_question(args[0], " ".join(args[1:]))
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
    elif cmd == "names-table" and not args:
        cmd_names_table()
    elif cmd == "milestones" and not args:
        cmd_milestones()
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv)
