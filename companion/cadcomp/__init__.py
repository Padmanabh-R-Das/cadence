"""The Cadence companion: a local program that keeps Cadence in step with what is really done on this computer."""
from pathlib import Path

try:      # companion/VERSION, copied beside the package by the installer: Cadence compares it with the repository's
    VERSION = (Path(__file__).resolve().parents[1] / "VERSION").read_text(encoding="utf-8").strip()
except OSError:
    VERSION = "0"
PORT = 47616
