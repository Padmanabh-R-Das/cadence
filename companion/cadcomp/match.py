"""Is the window in front the work of one of today's planned rows? And how strongly."""
from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse

from .classify import PRODUCTIVE, domain_of, problem_key

# words that say how, not what: they match too much to tell one task from another
SMALL = set("""a an the and or of to in on for with my from at by is it this that part chapter unit lecture lectures
video videos watch read learn study solve practice practise revise revision write make finish start begin first
second half next new assignment lab task work notes note problem problems question questions exam quiz test class
course sheet day week page pages again do""".split())


VIDEO = ("youtube.com", "youtu.be")
JUDGES = ("leetcode.com", "codeforces.com", "cses.fi", "codechef.com", "atcoder.jp", "geeksforgeeks.org",
          "takeuforward.org", "neetcode.io")
COURSE_SITES = JUDGES + ("nptel.ac.in", "onlinecourses.nptel.ac.in", "study.iitm.ac.in", "seek.study.iitm.ac.in",
                         "classroom.google.com", "coursera.org", "ocw.mit.edu", "khanacademy.org")


def words(text: str) -> set[str]:
    t = (text or "").lower().replace("c++", "cpp")
    # a plain plural counts as its word ("trees" is "tree")
    one = (w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in re.split(r"[^a-z0-9]+", t))
    return {w for w in one if len(w) > 2 and w not in SMALL and not w.isdigit()}


def _same_page(want: str, have: str) -> bool:
    """The link of a task, and the page in front: the same video or list, or a page under the same path."""
    a, b = urlparse(want or ""), urlparse(have or "")
    if not a.hostname or domain_of(want) != domain_of(have):
        return False
    if domain_of(want) in ("youtube.com", "youtu.be"):
        qa, qb = parse_qs(a.query), parse_qs(b.query)
        return any(qa.get(k) and qa.get(k) == qb.get(k) for k in ("list", "v"))
    path = a.path.rstrip("/")
    # a bare site ("https://example.org") says too little to be the task
    return bool(path) and (b.path.rstrip("/") == path or b.path.startswith(path + "/"))


def score(row: dict, sample: dict, kind: dict) -> int:
    """0: not this row's work. 100: certainly (its own link, its own problem). In between: by its words."""
    url, title = sample.get("url") or "", sample.get("title") or ""
    if kind.get("private"):
        return 0
    source = str(row.get("source") or "")
    source_name, _, source_url = source.partition("|")
    for want in (row.get("url"), source_url.strip()):
        if want and url and _same_page(want, url):
            return 100
    key = str(row.get("key") or "")
    if key.startswith(("code:", "again:")):
        if problem_key(url, title) == key.split(":", 1)[1]:
            return 100
    video = domain_of(url) in VIDEO
    if kind["cat"] == "comms" or (kind["cat"] == "fun" and not (video and kind.get("tag") != "shorts")):
        return 0
    here = words(title) | words(urlparse(url).path if url else "")
    name = words(row.get("title", "").removeprefix("Solve again: "))
    both = name & here
    if len(both) >= 2:
        return 60 + min(30, 10 * len(both))
    if kind["cat"] == "fun":          # a video that is not plainly the task's stays what it was
        return 0
    if both and (kind["cat"] in PRODUCTIVE or kind["cat"] == "other" or kind.get("tag") == "ai") and any(len(w) >= 5 for w in both):
        return 50
    subject = (row.get("subject") or "").lower()
    if subject and kind["cat"] in PRODUCTIVE:
        if (kind.get("subject") or "").lower() == subject:
            return 40
        sw = words(subject)
        if sw and sw <= here:
            return 40
    sw = words(source_name)
    if len(sw) >= 2 and sw <= here:
        return 40
    # a course site or a judge, while what is planned comes from that very place
    d = domain_of(url)
    if d and d in COURSE_SITES and d in {domain_of(str(row.get("url") or "")), domain_of(source_url.strip())}:
        return 40
    if key.startswith(("code:", "again:")) and d in JUDGES:
        return 30
    return 0


def matches(rows: list[dict], sample: dict, kind: dict, minute: int) -> list[str]:
    """The keys of the open rows this window is work for: its own link or problem first, then the task planned for
    this very minute, then any task of today, the surest first and the one planned nearest to now."""
    found = []
    for r in rows:
        if r.get("done"):
            continue
        s = score(r, sample, kind)
        if s:
            now = r.get("a", 0) <= minute < r.get("a", 0) + r.get("minutes", 0)
            found.append((s < 100, not now, -s, abs(r.get("a", 0) - minute), r["key"]))
    return [f[-1] for f in sorted(found)]


def still_on(row: dict, sample: dict, kind: dict, matched: list[str]) -> bool:
    """While a session runs: its own work, the tools that go with any work, or study of the same subject or of none."""
    if row["key"] in matched:
        return True
    if kind["cat"] in ("tool", "ignore") or kind.get("private"):
        return True
    if kind["cat"] in PRODUCTIVE:
        s = (kind.get("subject") or "").lower()
        return not s or not row.get("subject") or s == row["subject"].lower()
    return False
