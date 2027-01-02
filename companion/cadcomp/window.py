"""What the companion needs from the computer. win32.py does it on Windows; tests use a stand-in."""
from __future__ import annotations


class Desktop:
    def sample(self) -> dict:
        """{"app", "title", "idle" (seconds), "locked", "hwnd"} of the window in front."""
        raise NotImplementedError

    def notify(self, title: str, body: str) -> None:
        raise NotImplementedError

    def confirm(self, code: str) -> bool:
        """Ask on this computer whether Cadence shows the same pairing code."""
        raise NotImplementedError

    def hotkey(self, on_switch) -> None:
        """Ctrl+Alt+F: ask what is being switched to, then call on_switch(text, minutes). Returns at once."""

    def start_at_login(self) -> None:
        """Nothing: the installer does it."""
