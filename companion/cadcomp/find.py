"""Where the student's code probably is, so that nobody has to type a path. It only looks at folder names; what it finds
goes to config.json on this computer and to the Cadence page opened on this computer, nowhere else."""
from __future__ import annotations

import os
import time
from collections import deque
from pathlib import Path

USUAL = ("Documents/Code", "OneDrive/Documents/Code", "source/repos", "PycharmProjects", "Projects", "Code", "code",
         "dev", "GitHub")
ROOTS = ("", "Documents", "OneDrive/Documents")
SKIP = {"appdata", "node_modules", ".venv", "venv", "__pycache__"}


def _dirs(p: Path) -> list[Path]:
    try:
        with os.scandir(p) as it:
            return sorted((Path(e.path) for e in it if e.is_dir(follow_symlinks=False)), key=lambda d: d.name.lower())
    except OSError:
        return []


def _key(p: Path):
    """One folder once, however it is spelled ("Code" and "code" on Windows)."""
    try:
        s = p.stat()
        if s.st_ino:
            return s.st_dev, s.st_ino
    except OSError:
        pass
    return os.path.normcase(str(p))


def _bare(p: Path) -> bool:
    return p.name.lower().endswith(".git") and len(p.name) > 4 and (p / "HEAD").is_file() and (p / "objects").is_dir()


def find(home: Path | str | None = None, seconds: float = 3.0, most: int = 20) -> dict:
    """{"folders": [...], "repos": [...]}, at most `most` of each, in about `seconds` at the longest."""
    home = Path(home or Path.home())
    end = time.monotonic() + seconds
    folders, repos, seen = {}, {}, set()

    def add(into: dict, p: Path):
        if len(into) < most:
            into.setdefault(_key(p), str(p))

    roots = [home / r if r else home for r in ROOTS]
    for rel in USUAL:
        if (home / rel).is_dir():
            add(folders, home / rel)
    for root in roots:
        for d in _dirs(root):
            if time.monotonic() > end:
                break
            if not d.name.startswith(".") and d.name.lower() not in SKIP and (d / ".git").exists():
                add(folders, d)

    # nearest first, so that a short time still finds what is most likely
    todo = deque((r, 0) for r in roots)
    top = {_key(r) for r in roots}
    while todo and time.monotonic() <= end and len(repos) < most:
        here, depth = todo.popleft()
        k = _key(here)
        if k in seen:
            continue
        seen.add(k)
        for d in _dirs(here):
            name = d.name.lower()
            if name in SKIP or name == ".git":
                continue
            if name.startswith("."):
                # a hidden folder is left alone, but for a bare "*.git" kept straight inside it (a sync folder)
                if _bare(d):
                    add(repos, d)
                elif k in top:
                    for inner in _dirs(d):
                        if _bare(inner):
                            add(repos, inner)
                continue
            if (d / ".git").exists() or _bare(d):
                add(repos, d)
                if name.endswith(".git"):
                    continue
            if depth + 1 < 3:
                todo.append((d, depth + 1))
    return {"folders": list(folders.values()), "repos": list(repos.values())}
