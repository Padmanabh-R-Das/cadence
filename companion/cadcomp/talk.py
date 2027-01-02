"""What the student types to the companion, read without any AI: a few short English sentences, and today's names
matched loosely. Nothing here does anything: it only says what was meant (buddy.py does it)."""
from __future__ import annotations

import re
import time

from .match import words

HELP = ("Try: “start segment tree”, “break 10”, “what's next” or “how much today”.")
MORE = ("You can say: start or switch to a task, done with a step, break 10, pause 30, resume, stop, what's next, "
        "how much today, quiet till 7, or “I'm on youtube for DSA”.")

# how a kind may be said, to what Cadence calls it
KINDS = {"study": "study", "studying": "study", "problems": "problems", "practice": "problems", "coding practice": "problems",
         "building": "building", "project": "building", "my project": "building", "research": "research", "reading": "research",
         "side work": "side", "side": "side", "system": "system", "messages": "messages", "chat": "messages",
         "tools": "tools", "tool": "tools", "fun": "fun", "break": "fun", "private": "private", "ignore": "ignore"}
_FILLER = {"the", "a", "an", "my", "with", "to", "on", "of", "for", "and", "step", "task", "now"}


def _mins(number: str, unit: str | None) -> int:
    n = float(number)
    return max(1, min(600, round(n * 60 if unit and unit.startswith("h") else n)))


def clock_at(now: float, hour: int, minute: int, half: str | None) -> float | None:
    """The next time the clock shows this. "till 7" at 6 pm is 7 pm; at 9 pm it is 7 tomorrow morning."""
    if hour > 23 or minute > 59:
        return None
    if half:
        hour = hour % 12 + (12 if half == "pm" else 0)
        hours = [hour]
    else:
        hours = [hour, (hour + 12) % 24] if 1 <= hour <= 12 else [hour]
    lt = time.localtime(now)
    after = []
    for h in hours:
        t = time.mktime((lt.tm_year, lt.tm_mon, lt.tm_mday, h, minute, 0, 0, 0, -1))
        after.append(t if t > now else t + 86400)
    return min(after)


def parse(text: str, now: float) -> dict:
    """{"do": ..., and what it needs}. "unknown" for anything else."""
    t = re.sub(r"\s+", " ", (text or "").strip().lower().replace("’", "'"))
    t = re.sub(r"[.!?]+$", "", t).strip()
    t = re.sub(r"^(?:please |ok |okay |hey )+|(?: please)$", "", t)
    if not t or t in ("help", "what can you do", "what can i say"):
        return {"do": "help"}
    if re.fullmatch(r"(?:what'?s|what is|what) (?:up )?next|next", t):
        return {"do": "next"}
    if re.fullmatch(r"(?:how much|how long)(?: (?:time|did i (?:do|study|work)))?(?: today)?|where did my (?:time|day) go(?: today)?|time today|today", t):
        return {"do": "today"}
    if t in ("resume", "unpause", "continue", "i'm back", "im back", "back"):
        return {"do": "resume"}
    if t in ("stop", "stop it", "stop the clock", "stop the timer", "i'm done for now"):
        return {"do": "stop"}
    m = re.fullmatch(r"(?:take (?:a )?)?(break|pause)(?: (?:for )?(\d+(?:\.\d+)?) ?(h|hr|hrs|hours?|m|min|mins|minutes)?)?", t)
    if m:
        return {"do": m[1], "minutes": _mins(m[2], m[3]) if m[2] else (10 if m[1] == "break" else 30)}
    m = re.fullmatch(r"(?:be )?quiet (?:till|until) (\d{1,2})(?:[:.](\d\d))? ?(am|pm)?", t)
    if m:
        at = clock_at(now, int(m[1]), int(m[2] or 0), m[3])
        return {"do": "quiet", "until": at} if at else {"do": "unknown"}
    m = re.fullmatch(r"(?:be )?quiet(?: for)? ?(?:(\d+(?:\.\d+)?|an?) ?(h|hr|hrs|hours?|m|min|mins|minutes)?)?", t)
    if m:
        mins = _mins("1" if m[1] in ("a", "an") else m[1], m[2]) if m[1] else 60
        return {"do": "quiet", "until": now + mins * 60}
    m = re.fullmatch(r"(?:done|finished|i did|i finished)(?: with)?(?: (.+))?", t)
    if m:
        what = m[1] or ""
        return {"do": "done", "what": "" if what in ("this", "this step", "it", "that") else what}
    m = re.fullmatch(r"switch(?:ing)?(?: (?:to|over to))? (.+?)(?: for (\d+(?:\.\d+)?) ?(h|hr|hrs|hours?|m|min|mins|minutes)?)?", t)
    if m:
        return {"do": "switch", "what": m[1], "minutes": _mins(m[2], m[3]) if m[2] else None}
    m = re.fullmatch(r"(?:start|begin)(?: (.+))?", t)
    if m:
        what = m[1] or ""
        return {"do": "start", "what": "" if what in ("next", "the next", "the next one", "it", "now") else what}
    m = re.fullmatch(r"(?:i'?m|i am) on (\S+) for (.+)", t)
    if m:
        return {"do": "teach", "site": m[1], "as": m[2].strip()}
    return {"do": "unknown"}


def _tokens(text: str) -> set[str]:
    got = words(text)
    return got or {w for w in re.split(r"[^a-z0-9+]+", (text or "").lower()) if len(w) > 1 and w not in _FILLER}


def best(said: str, names: list[str]) -> int | None:
    """Which of these names the words mean: at least half of the words said, a shortened word counting as its long one.
    The first of equals, so a list in the order of the day gives the one that comes first."""
    low = " ".join((said or "").lower().split())
    if not low:
        return None
    for i, n in enumerate(names):
        if n.strip().lower() == low:
            return i
    want = _tokens(low)
    top, found = 0.0, None
    for i, n in enumerate(names):
        have = _tokens(n) | {w for w in re.split(r"[^a-z0-9+]+", n.lower()) if w}
        hit = sum(1 for w in want if w in have or (len(w) >= 3 and any(h.startswith(w) for h in have)))
        share = hit / len(want) if want else 0
        if share >= 0.5 and (score := share + hit / 100) > top:
            top, found = score, i
    return found


def site_of(said: str) -> str:
    """"youtube" or "https://www.youtube.com/x" as the site a rule is kept by."""
    s = re.sub(r"^https?://", "", said.strip().lower()).split("/")[0].removeprefix("www.")
    s = re.sub(r"[^a-z0-9.-]", "", s)
    return s if not s or "." in s else s + ".com"
