"""The Windows side: the window in front, idle time, the lock screen, notifications, the pairing question, Ctrl+Alt+F.
Imported only on Windows; everything that decides anything is elsewhere and tested."""
from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import os
import subprocess
import threading

from . import panel
from .window import Desktop, toast_xml

NO_WINDOW = 0x08000000
MB_YESNO, MB_ICONQUESTION, MB_TOPMOST, MB_SETFOREGROUND, IDYES = 0x4, 0x20, 0x40000, 0x10000, 6
TOAST = r"""
$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType=WindowsRuntime] | Out-Null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml($env:CC_XML)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))
"""


class LASTINPUTINFO(ctypes.Structure):
    _fields_ = [("cbSize", wt.UINT), ("dwTime", wt.DWORD)]


class Windows(Desktop):
    def __init__(self):
        self.u = ctypes.WinDLL("user32", use_last_error=True)
        self.k = ctypes.WinDLL("kernel32", use_last_error=True)
        u, k = self.u, self.k
        u.GetForegroundWindow.restype = wt.HWND
        u.GetWindowTextLengthW.argtypes = [wt.HWND]
        u.GetWindowTextW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
        u.GetWindowThreadProcessId.argtypes = [wt.HWND, ctypes.POINTER(wt.DWORD)]
        u.GetLastInputInfo.argtypes = [ctypes.POINTER(LASTINPUTINFO)]
        u.RegisterHotKey.argtypes = [wt.HWND, ctypes.c_int, wt.UINT, wt.UINT]
        u.GetMessageW.argtypes = [ctypes.POINTER(wt.MSG), wt.HWND, wt.UINT, wt.UINT]
        u.MessageBoxW.argtypes = [wt.HWND, wt.LPCWSTR, wt.LPCWSTR, wt.UINT]
        k.GetTickCount.restype = wt.DWORD
        k.OpenProcess.restype = wt.HANDLE
        k.OpenProcess.argtypes = [wt.DWORD, wt.BOOL, wt.DWORD]
        k.QueryFullProcessImageNameW.argtypes = [wt.HANDLE, wt.DWORD, wt.LPWSTR, ctypes.POINTER(wt.DWORD)]
        k.CloseHandle.argtypes = [wt.HANDLE]
        self.enum = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
        u.EnumChildWindows.argtypes = [wt.HWND, self.enum, wt.LPARAM]

    def _exe(self, pid: int) -> str:
        h = self.k.OpenProcess(0x1000, False, pid)
        if not h:
            return ""
        try:
            size, buf = wt.DWORD(1024), ctypes.create_unicode_buffer(1024)
            ok = self.k.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size))
            return os.path.basename(buf.value).lower() if ok else ""
        finally:
            self.k.CloseHandle(h)

    def _idle(self) -> float:
        lii = LASTINPUTINFO()
        lii.cbSize = ctypes.sizeof(LASTINPUTINFO)
        if not self.u.GetLastInputInfo(ctypes.byref(lii)):
            return 0.0
        return ((self.k.GetTickCount() - lii.dwTime) & 0xFFFFFFFF) / 1000.0

    def sample(self) -> dict:
        hwnd = self.u.GetForegroundWindow()
        if not hwnd:
            return {"app": "", "title": "", "idle": self._idle(), "locked": True}
        n = self.u.GetWindowTextLengthW(hwnd)
        buf = ctypes.create_unicode_buffer(n + 1)
        self.u.GetWindowTextW(hwnd, buf, n + 1)
        pid = wt.DWORD()
        self.u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        exe = self._exe(pid.value)
        if exe == "applicationframehost.exe":        # Store apps sit inside another process's frame
            inner = []

            def child(ch, _):
                p2 = wt.DWORD()
                self.u.GetWindowThreadProcessId(ch, ctypes.byref(p2))
                if p2.value and p2.value != pid.value:
                    inner.append(p2.value)
                    return False
                return True

            self.u.EnumChildWindows(hwnd, self.enum(child), 0)
            if inner:
                exe = self._exe(inner[0]) or exe
        return {"app": exe, "title": buf.value, "idle": self._idle(), "locked": exe == "lockapp.exe", "hwnd": hwnd,
                "audible": False}

    def notify(self, title: str, body: str, link: str = "", buttons: tuple = ()) -> None:
        # the words go in as an environment variable, never into the script's text
        env = dict(os.environ, CC_XML=toast_xml(title, body, link, buttons))
        try:
            subprocess.Popen(["powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", TOAST],
                             env=env, creationflags=NO_WINDOW)
        except OSError:
            pass

    def confirm(self, code: str) -> bool:
        text = f"Cadence in your browser wants to connect to this computer.\n\nDoes Cadence show the code  {code[:3]} {code[3:]} ?"
        return self.u.MessageBoxW(None, text, "Cadence companion",
                                  MB_YESNO | MB_ICONQUESTION | MB_TOPMOST | MB_SETFOREGROUND) == IDYES

    def hotkey(self, on_switch, on_open=None) -> None:
        def loop():
            mods = 0x0001 | 0x0002 | 0x4000                          # Alt, Ctrl, no repeat
            got = [self.u.RegisterHotKey(None, 1, mods, ord("F")),
                   bool(on_open) and self.u.RegisterHotKey(None, 2, mods, 0x20)]      # Space
            if not any(got):
                return
            msg = wt.MSG()
            while self.u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                if msg.message == 0x0312:
                    if msg.wParam == 2:
                        on_open()
                    else:
                        ask(on_switch)

        def ask(done):
            import tkinter
            from tkinter import simpledialog
            root = tkinter.Tk()
            root.withdraw()
            root.attributes("-topmost", True)
            try:
                text = simpledialog.askstring("Switching", "What are you switching to?\n(a task, 'on paper', or anything else)", parent=root)
                if text and text.strip():
                    minutes = simpledialog.askinteger("Switching", "For how many minutes?", initialvalue=30,
                                                      minvalue=5, maxvalue=600, parent=root)
                    done(text.strip()[:200], minutes or 30)
            finally:
                root.destroy()

        threading.Thread(target=loop, daemon=True, name="hotkey").start()

    def _registered(self, exe: str) -> str:
        import winreg
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                return winreg.QueryValue(hive, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths" + "\\" + exe)
            except OSError:
                pass
        return ""

    def open_panel(self, url: str, agent: str = "") -> None:
        self.u.FindWindowW.restype = wt.HWND
        self.u.FindWindowW.argtypes = [wt.LPCWSTR, wt.LPCWSTR]
        self.u.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
        self.u.SetForegroundWindow.argtypes = [wt.HWND]
        self.u.IsIconic.argtypes = [wt.HWND]
        found = self.u.FindWindowW(None, panel.TITLE)
        if found:
            if self.u.IsIconic(found):
                self.u.ShowWindow(found, 9)          # restore
            self.u.SetForegroundWindow(found)
            return
        area = wt.RECT()
        ok = self.u.SystemParametersInfoW(0x30, 0, ctypes.byref(area), 0)     # the work area
        work = (area.left, area.top, area.right, area.bottom) if ok else (0, 0, 1280, 720)
        browser = panel.find_browser(os.environ, os.path.isfile, self._registered, agent)
        try:
            if browser:
                subprocess.Popen(panel.command(browser, url, work))
            else:
                os.startfile(url)
        except OSError:
            pass

    def terminal(self, program: str, text: str, folder: str) -> None:
        """Windows Terminal when it is there, else a console. `text` has no character a shell reads as its own."""
        import shutil
        # a batch file (an npm install) is run by cmd, and the window stays open after it ends. "call" first, so that
        # cmd leaves the quotes of a path with spaces alone
        line = ["cmd.exe", "/k", "call", program, text]
        wt_exe = shutil.which("wt")
        try:
            if wt_exe:
                subprocess.Popen([wt_exe, "-d", folder.rstrip(chr(92)) or folder, *line])
            else:
                subprocess.Popen(line, cwd=folder, creationflags=0x00000010)        # a new console
        except OSError:
            pass
