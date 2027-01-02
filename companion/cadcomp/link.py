"""The plan decides what a window is: the student's own answers first, then the rules, then today's tasks, the
subjects and their topics, the repositories and folders, and the file that is open in the editor."""
from __future__ import annotations

import os
import re
import time
from pathlib import Path

from . import match
from .classify import BROWSERS, Classifier, domain_of, file_of, url_from_title
from .evidence import SKIP_DIRS

CODE_APPS = {"code.exe", "cursor.exe", "windsurf.exe", "pycharm64.exe", "idea64.exe", "clion64.exe", "devcpp.exe",
             "devenv.exe", "sublime_text.exe", "notepad++.exe", "studio64.exe"}
HARD_FUN = ("instagram.com", "facebook.com", "x.com", "twitter.com", "reddit.com", "netflix.com", "primevideo.com",
            "hotstar.com", "snapchat.com")
AS = {"study": "study", "fun": "fun", "tools": "tool", "private": "private", "ignore": "ignore", "task": "study",
      "building": "build", "messages": "comms",
      "problems": "dsa", "research": "research", "side": "side", "system": "system"}


class Files:
    """Where the files of the student's folders are, so that a name in an editor's title can be placed."""

    def __init__(self, roots=()):
        self.roots, self.at, self.found = list(roots), 0.0, {}

    def path_of(self, name: str) -> str:
        if not self.roots or not name:
            return ""
        if time.time() - self.at > 300:
            self.at, self.found, seen = time.time(), {}, 0
            for root in self.roots:
                base = Path(root).expanduser()
                for folder, dirs, files in os.walk(base):
                    dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
                    for f in files:
                        self.found[f.lower()] = str(Path(base.name) / Path(folder).relative_to(base) / f)
                    seen += len(files)
                    if seen > 20000:
                        break
        return self.found.get(name.lower(), "")


def rule_for(rules: list, app: str, domain: str) -> dict | None:
    """The student's own answer to "What is this?": by site, or by program."""
    for r in rules or []:
        v = str(r.get("v") or "").lower()
        if r.get("m") == "site" and domain and (domain == v or domain.endswith("." + v)):
            return r
        if r.get("m") == "app" and app == v and app not in BROWSERS:
            return r
    return None


def _named(text: str, name: str) -> bool:
    n = name.strip().lower()
    return len(n) >= 2 and re.search(r"(?<![a-z0-9])" + re.escape(n) + r"(?![a-z0-9])", text) is not None


def subject_in(plan: dict, text: str) -> str | None:
    """Which of the student's subjects these words are about: its name, its short name, or a topic of it."""
    low, here = text.lower(), match.words(text)
    for s in plan.get("subjects") or []:
        name, short = str(s.get("n") or ""), str(s.get("sh") or "")
        if _named(low, name) or (len(short) >= 3 and _named(low, short)):
            return name
    for s in plan.get("subjects") or []:
        for t in s.get("topics") or []:
            tw = match.words(t)
            if len(tw) >= 2 and tw <= here:
                return str(s.get("n"))
    return None


def _repo_in(repos: list, title: str, path: str) -> str | None:
    low = (title + " " + path.replace(os.sep, " ")).lower()
    for r in repos or []:
        name = Path(str(r)).name
        if name and _named(low, name):
            return name
    return None


def judge(cls: Classifier, plan: dict, sample: dict, minute: int, learned: list, repos: list,
          files: Files | None = None) -> tuple[dict, dict, list[str]]:
    """(the sample, what kind it is, the keys of the rows it is work for)."""
    app, title = (sample.get("app") or "").lower(), sample.get("title") or ""
    url = sample.get("url") or url_from_title(app, title)
    s = {**sample, "app": app, "url": url}
    kind = cls.classify(app, title, url)
    if kind.get("private"):
        return s, kind, []
    d = domain_of(url)
    taught = rule_for(learned, app, d)
    rows = plan.get("rows") or []
    path = files.path_of(file_of(title) or "") if files and app in CODE_APPS else ""
    if path:
        s["title"] = f"{title} {path.replace(os.sep, ' ')}"
    if taught:
        cat = AS.get(taught.get("as"), "other")
        kind = {"cat": cat, "subject": taught.get("subject") or kind.get("subject"), "tag": "taught",
                "private": cat == "private"}
        if taught.get("as") == "task":
            row = next((r for r in rows if r.get("title") == taught.get("task")), None)
            kind["subject"] = row.get("subject") if row else kind["subject"]
            return s, kind, [row["key"]] if row and not row.get("done") else []
        if cat in ("private", "ignore", "fun", "comms"):
            return s, kind, []
    matched = match.matches(rows, s, kind, minute)
    top = next((r for r in rows if matched and r["key"] == matched[0]), None)
    hard = any(d == h or d.endswith("." + h) for h in HARD_FUN) or kind.get("tag") == "shorts" or kind["cat"] == "comms"
    subject = None if hard else subject_in(plan, s["title"] + " " + url.replace("-", " ").replace("/", " ") if d else s["title"])
    if top and kind["cat"] in ("other", "fun", "study", "dsa"):
        if str(top["key"]).startswith(("code:", "again:")):
            cat = "dsa"
        elif not top.get("subject") and (kind.get("tag") == "code" or _repo_in(repos, title, path)):
            cat = "build"
        else:
            cat = kind["cat"] if kind["cat"] in ("study", "dsa") else "study"
        kind = {**kind, "cat": cat, "subject": top.get("subject") or subject or kind.get("subject")}
    elif subject and kind["cat"] in ("other", "fun", "study"):
        kind = {**kind, "cat": "study", "subject": subject}
    elif not taught and kind["cat"] in ("other", "study") and (app in CODE_APPS or d == "github.com") \
            and _repo_in(repos, title + " " + url.replace("/", " "), path):
        kind = {**kind, "cat": "build"}
    elif subject and not kind.get("subject"):
        kind = {**kind, "subject": subject}
    return s, kind, matched
