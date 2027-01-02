"""(app, window title, address) into a category, a subject and a tag, from rules.json. The old tracker's rule format."""
from __future__ import annotations

import json
import re
from urllib.parse import urlparse

PRODUCTIVE = {"study", "dsa", "gyan", "research", "build"}
_PK = [
    (re.compile(r"leetcode\.com/problems/([a-z0-9-]+)"), "lc-{}"),
    (re.compile(r"codeforces\.com/(?:contest|gym)/(\d+)/problem/([a-z0-9]+)"), "cf-{}{}"),
    (re.compile(r"codeforces\.com/problemset/problem/(\d+)/([a-z0-9]+)"), "cf-{}{}"),
    (re.compile(r"cses\.fi/problemset/task/(\d+)"), "cses-{}"),
    (re.compile(r"codechef\.com/(?:problems|[a-z0-9]+/problems)/([a-z0-9_]+)"), "cc-{}"),
    (re.compile(r"geeksforgeeks\.org/problems/([a-z0-9-]+)"), "gfg-{}"),
]
_FILE_KEY = re.compile(r"(?<![a-z0-9])((?:lc|cf|cses|gfg|tuf|cc|usaco)-[a-z0-9-]+?)(?:\.[a-z]{1,4})?(?=\s|$)", re.I)
_FILE = re.compile(r"([^\\/:*?\"<>|\s][^\\/:*?\"<>|]*\.(?:py|ipynb|cpp|cc|c|h|java|js|ts|tsx|jsx|html|css|md|txt|sql|"
                   r"rs|go|kt|pdf|docx|pptx|xlsx|csv|json|sh|tex))(?![a-z0-9])", re.I)


def domain_of(url: str) -> str:
    try:
        p = urlparse(url or "")
    except ValueError:
        return ""
    if p.scheme not in ("http", "https"):
        return ""
    host = (p.hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def problem_key(url: str, title: str | None = None) -> str | None:
    u = (url or "").lower()
    for rx, fmt in _PK:
        m = rx.search(u)
        if m:
            key = fmt.format(*m.groups())
            return key[:3] + key[3:].upper() if key.startswith("cf-") else key
    if title and not u:
        m = _FILE_KEY.search(title)
        if m:
            key = m.group(1).lower()
            return key[:3] + key[3:].upper() if key.startswith("cf-") else key
    return None


def file_of(title: str) -> str | None:
    """The name of the file a window's title shows, without its folder."""
    first = re.sub(r"^[●*\s]+", "", (title or "")).split(" - ")[0]
    m = _FILE.search(first)
    return m.group(1).strip() if m else None


BROWSERS = {"chrome.exe", "msedge.exe", "brave.exe", "firefox.exe"}
_TAIL = re.compile(r"\s+[-\u2013\u2014]\s+(?:google chrome|microsoft\u200b? edge|brave|mozilla firefox)\s*$", re.I)
# what a tab's title says about its site, for a browser whose address is not known (no extension, or not yet)
_SITES = [(re.compile(p, re.I), u) for p, u in (
    (r"^(?:problem - )?(\d+)([a-z]\d?)\b.* - codeforces$", "https://codeforces.com/problemset/problem/{0}/{1}"),
    (r"\bcodeforces$", "https://codeforces.com/"),
    (r"\bleetcode$", "https://leetcode.com/"),
    (r"\b(?:cses|geeksforgeeks|codechef|atcoder)\b", "https://cses.fi/"),
    (r"- youtube$", "https://www.youtube.com/watch"),
    (r"\bnptel\b|\bswayam\b", "https://nptel.ac.in/"),
    (r"\biitm\b|iit madras", "https://study.iitm.ac.in/"),
    (r"google classroom|^classroom$", "https://classroom.google.com/"),
    (r"^(?:\(\d+\) )?whatsapp", "https://web.whatsapp.com/"),
    (r"- gmail$|\binbox \(\d+\)", "https://mail.google.com/"),
    (r"\binstagram\b", "https://www.instagram.com/"),
    (r"\breddit\b|: r/\w+", "https://www.reddit.com/"),
    (r"/ x$", "https://x.com/"),
    (r"\bnetflix\b", "https://www.netflix.com/"),
    (r"\bgithub\b|^[\w.-]+/[\w.-]+: ", "https://github.com/"),
    (r"stack overflow", "https://stackoverflow.com/"),
    (r"google (?:docs|sheets|slides)$", "https://docs.google.com/"),
    (r"(?:^|- )(?:claude)$", "https://claude.ai/"),
    (r"\bchatgpt\b", "https://chatgpt.com/"),
    (r"^cadence\b|\u00b7 cadence$", "https://cadence-today.web.app/"),
    (r"- google search$", "https://www.google.com/search"),
)]


def url_from_title(app: str, title: str) -> str:
    """A stand-in address from a browser's window title, or '' when the title names no known site."""
    if (app or "").lower() not in BROWSERS:
        return ""
    t = re.sub(r"\s+and \d+ more pages?.*$", "", _TAIL.sub("", title or "")).strip()
    for rx, url in _SITES:
        m = rx.search(t)
        if m:
            return url.format(*[g.upper() for g in m.groups() if g]) if "{0}" in url else url
    return ""


def _pat(p: str):
    return re.compile(p[3:], re.I) if p.startswith("re:") else p.lower()


def _hit(pats, text: str) -> bool:
    return any(p in text if isinstance(p, str) else p.search(text) for p in pats)


def _domain_hit(pats, d: str) -> bool:
    return any((d == p or d.endswith("." + p)) if isinstance(p, str) else bool(p.search(d)) for p in pats)


class Classifier:
    FIELDS = ("app", "domain", "url", "title", "title2")

    def __init__(self, raw: dict | str):
        if not isinstance(raw, dict):
            with open(raw, encoding="utf-8-sig") as f:
                raw = json.load(f)
        self.private = [_pat(p) for p in raw.get("private", [])]
        self.subjects = []
        for name, words in (raw.get("subjects") or {}).items():
            if not isinstance(words, list) or not words:
                continue
            alts = "|".join(re.escape(w.lower()) for w in words)
            self.subjects.append((name, re.compile(r"(?<![a-z0-9])(?:" + alts + r")(?:s|es)?(?![a-z0-9])", re.I)))
        self.rules = [{k: ([_pat(p) for p in v] if k in self.FIELDS else v) for k, v in r.items()} for r in raw.get("rules", [])]

    def subject_of(self, text: str) -> str | None:
        best, hits = None, 0
        for name, rx in self.subjects:
            n = len(rx.findall(text or ""))
            if n > hits:
                best, hits = name, n
        return best

    def classify(self, app: str, title: str, url: str) -> dict:
        app, t, u = (app or "").lower(), (title or "").lower(), (url or "").lower()
        d = domain_of(u)
        if _hit(self.private, t) or _hit(self.private, u):
            return {"cat": "private", "subject": None, "tag": None, "private": True}
        subj = self.subject_of(t + " " + (urlparse(u).path if d else "").replace("-", " ").replace("_", " "))
        for r in self.rules:
            if "app" in r and not _hit(r["app"], app):
                continue
            if "domain" in r and not _domain_hit(r["domain"], d):
                continue
            if any(k in r and not _hit(r[k], v) for k, v in (("url", u), ("title", t), ("title2", t))):
                continue
            if r.get("needSubject") and not subj:
                continue
            s = r.get("subject") or (subj if r["cat"] in PRODUCTIVE else None)
            return {"cat": r["cat"], "subject": s, "tag": r.get("tag"), "private": False}
        return {"cat": "other", "subject": subj, "tag": None, "private": False}
