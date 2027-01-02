"""What the companion needs from the computer. win32.py does it on Windows; tests use a stand-in."""
from __future__ import annotations

from xml.sax.saxutils import escape, quoteattr


def toast_xml(title: str, body: str, link: str = "", buttons: tuple = ()) -> str:
    """A Windows notification. Its clicks only ever open an http(s) address."""
    web = lambda u: str(u).startswith(("http://", "https://"))  # noqa: E731
    head = f' activationType="protocol" launch={quoteattr(link)}' if web(link) else ""
    acts = "".join(f'<action content={quoteattr(n[:40])} activationType="protocol" arguments={quoteattr(u)}/>'
                   for n, u in buttons[:3] if web(u))
    return (f'<toast{head}><visual><binding template="ToastGeneric"><text>{escape(title[:120])}</text>'
            f'<text>{escape(body[:300])}</text></binding></visual>'
            + (f"<actions>{acts}</actions>" if acts else "") + "</toast>")


class Desktop:
    def sample(self) -> dict:
        """{"app", "title", "idle" (seconds), "locked", "hwnd"} of the window in front."""
        raise NotImplementedError

    def notify(self, title: str, body: str, link: str = "", buttons: tuple = ()) -> None:
        """`link` opens on a click; `buttons` are (words, address) pairs."""
        raise NotImplementedError

    def confirm(self, code: str) -> bool:
        """Ask on this computer whether Cadence shows the same pairing code."""
        raise NotImplementedError

    def hotkey(self, on_switch, on_open=None) -> None:
        """Ctrl+Alt+F: ask what is being switched to, then call on_switch(text, minutes). Ctrl+Alt+Space: on_open().
        Returns at once."""

    def open_panel(self, url: str, agent: str = "") -> None:
        """The companion panel in a small window of its own, or the one already open brought to the front.
        `agent` is the browser Cadence is paired from."""

    def terminal(self, program: str, text: str, folder: str) -> None:
        """A terminal window running `program "text"` in `folder`."""

    def start_at_login(self) -> None:
        """Nothing: the installer does it."""
