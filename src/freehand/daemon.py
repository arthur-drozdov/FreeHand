"""The browser interface's server kept running in the background, for the desktop app.

Quitting the app (or closing its window) leaves the server, and every turn running in it, going; opening the app
again finds the server through ~/.freehand/web.json and shows the same page. The server ends by itself once nothing
has run in it and no page has been open for IDLE_S. A server of an older build is replaced when it is idle, and
kept (and used) while it is working, so an update never cuts a running turn.
"""
from __future__ import annotations

import ast
import hashlib
import http.client
import json
import os
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from freehand.runtime import auth, osutil, pylaunch

# a server with nothing running and no page open this long ends (FREEHAND_WEB_IDLE_S: for tests)
IDLE_S = float(os.environ.get("FREEHAND_WEB_IDLE_S") or 600)
START_TIMEOUT_S = 45.0
_RELOAD_PORT_ENV = "FREEHAND_WEB_RELOAD_PORT"
_RELOAD_TOKEN_ENV = "FREEHAND_WEB_RELOAD_TOKEN"


def py_stamp(root: Path | None = None) -> tuple[str, list[Path]]:
    """Cheap mtime+size fingerprint of the package's Python files for opt-in idle backend reload."""
    pkg = root or Path(__file__).resolve().parent
    h = hashlib.sha256()
    paths: list[Path] = []
    for p in sorted(pkg.rglob("*.py")):
        if "__pycache__" in p.parts or not p.is_file():
            continue
        try:
            st = p.stat()
        except OSError:
            continue
        paths.append(p)
        h.update(f"{p.relative_to(pkg).as_posix()}:{st.st_mtime_ns}:{st.st_size}\n".encode("utf-8"))
    return h.hexdigest()[:16], paths


def all_py_valid(paths: list[Path]) -> bool:
    """Refuse to reload into a mid-edit SyntaxError."""
    for p in paths:
        try:
            ast.parse(p.read_text(encoding="utf-8"), filename=str(p))
        except (OSError, SyntaxError, ValueError):
            return False
    return True


def _spawn_daemon(cwd: Path, extra_env: dict[str, str] | None = None) -> Path:
    auth.home().mkdir(parents=True, exist_ok=True, mode=0o700)
    log_path = auth.home() / "web.log"
    try:
        if log_path.exists() and log_path.stat().st_size > 5_000_000:
            osutil.replace(log_path, auth.home() / "web.log.1")
    except OSError:
        pass
    env = pylaunch.child_env()
    if extra_env:
        env.update(extra_env)
    log_fd = os.open(log_path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(log_fd, "ab") as log:
        command = ([sys.executable, "web", "--daemon"] if getattr(sys, "frozen", False)
                   else pylaunch.module_command("freehand", "web", "--daemon"))
        osutil.popen_detached(command, cwd=str(cwd), stdin=subprocess.DEVNULL, env=env,
                              stdout=log, stderr=log)
    return log_path


def state_path() -> Path:
    return auth.home() / "web.json"


def build_id() -> str:
    """What this installation's code is: changes with any file of the package, unlike the version number."""
    if os.environ.get("FREEHAND_WEB_BUILD"):          # for tests: two builds without two installations
        return os.environ["FREEHAND_WEB_BUILD"]
    root = Path(__file__).resolve().parent
    h = hashlib.sha256()
    if getattr(sys, "frozen", False):
        with open(sys.executable, "rb") as binary:
            for block in iter(lambda: binary.read(1_000_000), b""):
                h.update(block)
    for p in sorted(root.rglob("*")):
        if p.is_file() and "__pycache__" not in p.parts and p.suffix not in (".pyc",):
            h.update(str(p.relative_to(root)).encode())
            h.update(p.read_bytes())
    return h.hexdigest()[:16]


def read_state() -> dict[str, Any] | None:
    try:
        state = json.loads(osutil.read_text(state_path()))
        return state if isinstance(state, dict) and state.get("url") and state.get("token") else None
    except (FileNotFoundError, ValueError):
        return None


def _call(state: dict[str, Any], path: str, body: dict[str, Any] | None = None, timeout: float = 3.0) -> Any:
    base = state["url"].split("/?", 1)[0]
    req = urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(),
                                 method="GET" if body is None else "POST",
                                 headers={"Authorization": f"Bearer {state['token']}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read() or b"{}")


def ping(state: dict[str, Any]) -> dict[str, Any] | None:
    """The running server's answer (its build, whether it works), or None when nothing answers there."""
    try:
        return _call(state, "/api/ping")
    except (OSError, ValueError, urllib.error.URLError, http.client.HTTPException):
        return None


def ensure(cwd: Path) -> dict[str, Any]:
    """The address of a background server of this build, started when there is none. {"url", "version", "reused",
    "stale"}: stale when an older build is kept because something is running in it."""
    from freehand import __version__
    build = build_id()
    state = read_state()
    answer = ping(state) if state else None
    if answer is not None:
        if answer.get("build") == build:
            return {"url": state["url"], "version": __version__, "reused": True, "stale": False}
        if answer.get("busy"):
            return {"url": state["url"], "version": answer.get("version"), "reused": True, "stale": True}
        # Older servers can exit before the shutdown response finishes arriving.
        try:                                              # idle and out of date: replaced
            _call(state, "/api/shutdown", {"only_if_idle": True})
        except urllib.error.HTTPError as exc:
            if exc.code != 409:
                raise
            # A task started after the ping: keep tracking this server rather than starting a second one.
            return {"url": state["url"], "version": answer.get("version"), "reused": True, "stale": True}
        except (OSError, ValueError, urllib.error.URLError, http.client.HTTPException):
            pass
        end = time.time() + 10
        while time.time() < end and ping(state) is not None:
            time.sleep(0.1)
    log_path = _spawn_daemon(cwd)
    end = time.monotonic() + START_TIMEOUT_S
    while time.monotonic() < end:
        try:
            state = read_state()
        except PermissionError:
            # On Windows a retiring server can still hold the state file. Only wait after launch:
            # an inaccessible file before launch must never be taken as permission to start another server.
            if not osutil.WINDOWS or time.monotonic() + 0.1 >= end:
                raise
            time.sleep(0.1)
            continue
        if state and state.get("build") == build and ping(state) is not None:
            return {"url": state["url"], "version": __version__, "reused": False, "stale": False}
        time.sleep(0.1)
    detail = ""
    try:
        tail = log_path.read_text(encoding="utf-8", errors="replace").strip().splitlines()[-5:]
        if tail:
            detail = ": " + " | ".join(tail)
    except OSError:
        pass
    raise RuntimeError(f"the background server did not start; see {log_path}{detail}")


def _remove_own_state(path: Path, tmp: Path) -> None:
    for attempt in range(40):
        current = read_state()
        if not current or current.get("pid") != os.getpid():
            return
        if not osutil.WINDOWS:
            path.unlink(missing_ok=True)
            return
        # An open handle can leave a deleted name inaccessible on Windows. Retire the published name
        # before unlinking. If a reader blocked the rename, recheck ownership before trying again.
        try:
            path.replace(tmp)
        except FileNotFoundError:
            return
        except PermissionError:
            if attempt == 39:
                raise
            time.sleep(0.025)
        else:
            tmp.unlink(missing_ok=True)
            return


def serve(cwd: Path) -> int:
    """Run as the background server: say where in web.json (readable by this account only), end when idle."""
    from freehand import __version__, server
    raw_port = os.environ.pop(_RELOAD_PORT_ENV, "")
    reload_token = os.environ.pop(_RELOAD_TOKEN_ENV, "") or None
    try:
        wanted_port = int(raw_port) if raw_port else 0
    except ValueError:
        wanted_port = 0
    try:
        httpd, hub = server.make_server(cwd, wanted_port, token=reload_token)
    except OSError:
        httpd, hub = server.make_server(cwd, 0, token=reload_token)
    bound_port = int(httpd.server_address[1])
    build = build_id()
    hub.build = build
    state = {"url": server.address(httpd, hub), "token": hub.token, "pid": os.getpid(), "build": build,
             "version": __version__, "started": time.time()}
    path = state_path()
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(json.dumps(state))
        f.flush()
        os.fsync(f.fileno())
    osutil.replace(tmp, path)
    os.chmod(path, 0o600)

    stop_watch = threading.Event()
    reload_requested = threading.Event()

    def watch() -> None:
        while not stop_watch.wait(min(30.0, IDLE_S / 4)):
            if hub.idle_for() >= IDLE_S:
                httpd.shutdown()
                return
    threading.Thread(target=watch, name="freehand-idle", daemon=True).start()

    if server.live_reload_enabled() and not getattr(sys, "frozen", False):
        poll_s = max(0.05, float(os.environ.get("FREEHAND_WEB_RELOAD_POLL_S") or 2.0))
        debounce_s = max(0.0, float(os.environ.get("FREEHAND_WEB_RELOAD_DEBOUNCE_S") or 2.0))
        watch_root = Path(os.environ["FREEHAND_WEB_RELOAD_WATCH_DIR"]) if os.environ.get("FREEHAND_WEB_RELOAD_WATCH_DIR") else None

        def watch_backend() -> None:
            baseline, _ = py_stamp(watch_root)
            pending_stamp: str | None = None
            pending_since = 0.0
            while not stop_watch.wait(poll_s):
                cur, paths = py_stamp(watch_root)
                if not cur or cur == baseline:
                    pending_stamp = None
                    hub.reload_pending = False
                    continue
                if cur != pending_stamp:
                    pending_stamp = cur
                    pending_since = time.monotonic()
                    continue
                if (time.monotonic() - pending_since) < debounce_s:
                    continue
                if not all_py_valid(paths):
                    continue
                hub.reload_pending = True
                if hub.busy() or hub.workbench.terminals_running():
                    continue
                reload_requested.set()
                httpd.shutdown()
                return

        threading.Thread(target=watch_backend, name="freehand-backend-reload", daemon=True).start()

    hub.on_shutdown = lambda: threading.Thread(target=httpd.shutdown, daemon=True).start()
    import signal
    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGTERM, lambda *_: threading.Thread(target=httpd.shutdown, daemon=True).start())
    try:
        httpd.serve_forever()
    finally:
        stop_watch.set()
        for c in list(hub.controllers.values()):         # stop what is running so every transcript is left closed
            c.interrupt()
        for c in list(hub.controllers.values()):
            if c.worker:
                c.worker.join(15)
        httpd.server_close()
        _remove_own_state(path, tmp)
        if reload_requested.is_set():
            _spawn_daemon(cwd, extra_env={_RELOAD_PORT_ENV: str(bound_port), _RELOAD_TOKEN_ENV: hub.token})
    return 0
