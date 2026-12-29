"""Opt-in Web UI live asset reload (FREEHAND_WEB_LIVE_RELOAD=1) without restarting active turns."""
from __future__ import annotations

import json
import os
import threading
import time
import urllib.error
import urllib.request

from freehand import daemon, server


def test_live_reload_disabled_by_default(monkeypatch):
    monkeypatch.delenv("FREEHAND_WEB_LIVE_RELOAD", raising=False)
    assert server.live_reload_enabled() is False
    assert server.ui_stamp() == {"live_reload": False}
    asset = server.static_asset("/app.css")
    assert asset is not None and asset[1] == server.TYPES[".css"]


def test_live_reload_serves_disk_updates_and_rejects_traversal(tmp_path, monkeypatch):
    web = tmp_path / "web"
    web.mkdir()
    (web / "index.html").write_text('<html lang="en"><body>v1</body></html>', encoding="utf-8")
    (web / "app.css").write_text("body { color: red; }", encoding="utf-8")
    (web / "app.js").write_text("console.log('v1');", encoding="utf-8")
    (tmp_path / "secret.js").write_text("secret", encoding="utf-8")

    monkeypatch.setenv("FREEHAND_WEB_LIVE_RELOAD", "1")
    monkeypatch.setattr(server, "WEB", web)
    monkeypatch.setattr(server, "_LIVE_CACHE", {})

    assert server.live_reload_enabled() is True
    assert server.static_asset("/../secret.js") is None
    assert server.static_asset("/sub/app.js") is None
    assert server.static_asset("/missing.js") is None

    s1 = server.ui_stamp()
    assert s1["live_reload"] is True
    assert server.static_asset("/app.css") == (b"body { color: red; }", server.TYPES[".css"])

    # Update CSS only: css stamp changes, app stamp stays identical, fresh bytes served.
    (web / "app.css").write_text("body { color: blue; /* updated */ }", encoding="utf-8")
    s2 = server.ui_stamp()
    assert s2["css"] != s1["css"]
    assert s2["app"] == s1["app"]
    assert server.static_asset("/app.css") == (b"body { color: blue; /* updated */ }", server.TYPES[".css"])

    # Update JS only: app stamp changes, css stamp stays identical.
    (web / "app.js").write_text("console.log('v2-updated');", encoding="utf-8")
    s3 = server.ui_stamp()
    assert s3["css"] == s2["css"]
    assert s3["app"] != s2["app"]
    assert server.static_asset("/app.js") == (b"console.log('v2-updated');", server.TYPES[".js"])


def test_http_ui_stamp_and_no_cache_header(tmp_path, monkeypatch):
    monkeypatch.setenv("FREEHAND_HOME", str(tmp_path / "home"))
    monkeypatch.setenv("FREEHAND_WEB_LIVE_RELOAD", "1")
    work = tmp_path / "work"
    work.mkdir()
    httpd, hub = server.make_server(work)
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        req = urllib.request.Request(
            base + "/api/ui-stamp",
            headers={"Authorization": f"Bearer {hub.token}"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            assert resp.status == 200
            data = json.loads(resp.read())
            assert data["live_reload"] is True
            assert len(data["css"]) == 16 and len(data["app"]) == 16

        with urllib.request.urlopen(base + "/app.css", timeout=10) as resp:
            assert resp.status == 200
            assert resp.headers.get("Cache-Control") == "no-store"
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_py_stamp_and_syntax_validation(tmp_path):
    pkg = tmp_path / "pkg"
    sub = pkg / "runtime"
    sub.mkdir(parents=True)
    a = pkg / "a.py"
    b = sub / "b.py"
    a.write_text("x = 1\n", encoding="utf-8")
    b.write_text("y = 2\n", encoding="utf-8")
    (pkg / "__pycache__").mkdir()
    (pkg / "__pycache__" / "ignored.py").write_text("def broken(:\n", encoding="utf-8")

    s1, paths1 = daemon.py_stamp(pkg)
    assert len(s1) == 16
    assert {p.name for p in paths1} == {"a.py", "b.py"}
    assert daemon.all_py_valid(paths1) is True

    # Mid-edit syntax error changes stamp and fails validation.
    time.sleep(0.01)
    a.write_text("def broken(:\n", encoding="utf-8")
    s2, paths2 = daemon.py_stamp(pkg)
    assert s2 != s1
    assert daemon.all_py_valid(paths2) is False

    # Fixing the syntax error makes it valid again.
    time.sleep(0.01)
    a.write_text("x = 2\n", encoding="utf-8")
    s3, paths3 = daemon.py_stamp(pkg)
    assert s3 != s2
    assert daemon.all_py_valid(paths3) is True


def test_daemon_live_reload_waits_for_idle_and_preserves_port_and_token(tmp_path, monkeypatch):
    home = tmp_path / "home"
    work = tmp_path / "work"
    watch = tmp_path / "watch"
    work.mkdir()
    watch.mkdir()
    mod = watch / "mod.py"
    mod.write_text("VALUE = 1\n", encoding="utf-8")

    monkeypatch.setenv("FREEHAND_HOME", str(home))
    monkeypatch.setenv("FREEHAND_WEB_LIVE_RELOAD", "1")
    monkeypatch.setenv("FREEHAND_WEB_RELOAD_POLL_S", "0.05")
    monkeypatch.setenv("FREEHAND_WEB_RELOAD_DEBOUNCE_S", "0.05")
    monkeypatch.setenv("FREEHAND_WEB_RELOAD_WATCH_DIR", str(watch))
    monkeypatch.setenv("FREEHAND_WEB_BUILD", "build-v1")
    monkeypatch.setenv(daemon._RELOAD_TOKEN_ENV, "preserved-token-123")

    busy_flag = {"busy": True}
    spawned: list[dict[str, str]] = []
    real_make_server = server.make_server

    def fake_make_server(cwd, port=0, *, token=None):
        httpd, hub = real_make_server(cwd, port, token=token)
        hub.busy = lambda: busy_flag["busy"]
        return httpd, hub

    def fake_spawn(cwd, extra_env=None):
        spawned.append(dict(extra_env or {}))
        return home / "web.log"

    monkeypatch.setattr(server, "make_server", fake_make_server)
    monkeypatch.setattr(daemon, "_spawn_daemon", fake_spawn)

    t = threading.Thread(target=daemon.serve, args=(work,), daemon=True)
    t.start()

    # Wait for daemon state file to appear
    deadline = time.monotonic() + 10.0
    state = None
    while time.monotonic() < deadline:
        state = daemon.read_state()
        if state:
            break
        time.sleep(0.05)
    assert state is not None
    assert state["token"] == "preserved-token-123"
    # Reload token must be stripped from os.environ immediately so child shells cannot read it.
    assert daemon._RELOAD_TOKEN_ENV not in os.environ
    assert daemon._RELOAD_PORT_ENV not in os.environ

    # Touch watched Python file while busy: server must stay up and report backend_reload_pending=True.
    time.sleep(0.02)
    mod.write_text("VALUE = 2\n", encoding="utf-8")
    base = state["url"].split("/?", 1)[0]
    pending_seen = False
    deadline = time.monotonic() + 5.0
    while time.monotonic() < deadline:
        req = urllib.request.Request(base + "/api/ui-stamp", headers={"Authorization": f"Bearer {state['token']}"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            stamp = json.loads(resp.read())
        if stamp.get("backend_reload_pending"):
            pending_seen = True
            assert stamp["build"] == "build-v1"
            break
        time.sleep(0.05)
    assert pending_seen is True
    assert spawned == [] and t.is_alive()

    # Mark idle: server exits cleanly and spawns replacement preserving bound port & token.
    busy_flag["busy"] = False
    t.join(timeout=10.0)
    assert not t.is_alive()
    assert len(spawned) == 1
    expected_port = base.rsplit(":", 1)[1]
    assert spawned[0][daemon._RELOAD_PORT_ENV] == expected_port
    assert spawned[0][daemon._RELOAD_TOKEN_ENV] == "preserved-token-123"
