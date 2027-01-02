"""python -m cadcomp [run | status | switch "words" [minutes] | panel | import focus.db | find]"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request

from .config import home, load_config


def call(path: str, body: dict | None = None) -> dict:
    port = load_config()["port"]
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=None if body is None else json.dumps(body).encode(),
                                 headers={"X-Focus": "1", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def main(argv=None) -> int:
    a = sys.argv[1:] if argv is None else argv
    cmd = a[0] if a else "run"
    if cmd == "run":
        from .app import Companion
        from .win32 import Windows
        Companion(Windows(), home()).run()
        return 0
    if cmd == "panel":          # the Start menu's shortcut: works whether or not the companion is running
        from .app import CADENCE
        from .win32 import Windows
        origins = load_config()["origins"]
        Windows().open_panel((origins[0].rstrip("/") + "/" if origins else CADENCE) + "#companion")
        return 0
    if cmd == "find":
        from .find import find
        print(json.dumps(find()))      # plain ASCII, so that PowerShell reads any folder name right
        return 0
    try:
        if cmd == "status":
            print(json.dumps(call("/state"), ensure_ascii=False))
        elif cmd == "switch" and len(a) > 1:
            print(json.dumps(call("/switch", {"text": a[1], "minutes": int(a[2]) if len(a) > 2 else 30})))
        elif cmd == "import" and len(a) > 1:
            print(json.dumps(call("/import", {"db": a[1]})))
        else:
            print(__doc__)
            return 2
    except (urllib.error.URLError, OSError, ValueError):
        print("The companion is not running.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
