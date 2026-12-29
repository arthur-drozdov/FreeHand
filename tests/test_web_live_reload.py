"""Opt-in Web UI live asset reload (FREEHAND_WEB_LIVE_RELOAD=1) without restarting active turns."""
from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request

from freehand import server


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
