"""Where the panel's window comes from: Chrome or Edge as a small app window. Decisions only, so that they are tested
anywhere; win32.py starts the program."""
from __future__ import annotations

import ntpath

TITLE = "Cadence companion"      # the page's own title: how an open panel is found again
SIZE = (420, 660)
_BROWSERS = (("chrome.exe", r"Google\Chrome\Application"), ("msedge.exe", r"Microsoft\Edge\Application"))


def find_browser(env: dict, exists, registry=lambda exe: "", agent: str = "") -> str:
    """The path of Chrome or Edge, '' when neither is there. Edge first when Cadence is paired from Edge."""
    order = _BROWSERS[::-1] if "Edg/" in agent else _BROWSERS
    for exe, folder in order:
        tries = [registry(exe)] + [ntpath.join(env[k], folder, exe) for k in
                                   ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA") if env.get(k)]
        for p in tries:
            p = (p or "").strip().strip('"')
            if p and exists(p):
                return p
    return ""


def place(work: tuple) -> tuple[int, int, int, int]:
    """(x, y, width, height): the bottom right of the work area (left, top, right, bottom)."""
    left, top, right, bottom = work
    w, h = min(SIZE[0], right - left), min(SIZE[1], bottom - top)
    return max(left, right - w - 12), max(top, bottom - h - 12), w, h


def command(browser: str, url: str, work: tuple) -> list[str]:
    x, y, w, h = place(work)
    return [browser, f"--app={url}", f"--window-size={w},{h}", f"--window-position={x},{y}"]
