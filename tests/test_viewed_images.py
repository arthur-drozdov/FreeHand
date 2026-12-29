"""Persisting, retroactively backfilling, and serving images viewed by the model."""
from __future__ import annotations

import base64
import json
import threading
import urllib.error
import urllib.request

from freehand import control, server, session
from freehand.runtime import agent as rt_agent

PNG_1X1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
)
PNG_DATA_URL = "data:image/png;base64," + base64.b64encode(PNG_1X1).decode()


def test_midturn_viewed_images_persist_outside_user_image_slots(tmp_path, monkeypatch):
    monkeypatch.setenv("FREEHAND_HOME", str(tmp_path / "home"))
    work = tmp_path / "work"
    work.mkdir()
    d = session.create(work, interactive=True)
    agent = rt_agent.Agent(d)
    agent.items = [{"role": "user", "content": "check the screenshot"}]
    agent.save_transcript()
    seen: list[tuple[str, dict]] = []
    agent.observer = lambda kind, data: seen.append((kind, data))

    with_img = agent.items + [{
        "type": "message",
        "role": "user",
        "content": [{"type": "input_image", "image_url": PNG_DATA_URL}],
    }]
    (d / "transcript.json").write_text(json.dumps({"items": with_img}), encoding="utf-8")
    agent.load_transcript_if_edited(when="mid-turn")

    edits = [data for kind, data in seen if kind == "transcript_edit"]
    assert len(edits) == 1
    pics = edits[0]["viewed_pictures"]
    assert pics == ["0001.png"]
    assert (d / ".state" / "viewed" / "images" / "0001.png").read_bytes() == PNG_1X1
    assert not (d / "images").exists()

    hist = control.history(d)
    viewed_events = [e for e in hist if e["type"] == "context_edit" and e.get("viewed")]
    assert len(viewed_events) == 1
    assert viewed_events[0]["viewed_pictures"] == ["0001.png"]


def test_legacy_viewed_images_backfill_once_from_transcript_json(tmp_path, monkeypatch):
    monkeypatch.setenv("FREEHAND_HOME", str(tmp_path / "home"))
    work = tmp_path / "work"
    work.mkdir()
    d = session.create(work, interactive=True)
    items = [
        {"role": "user", "content": "inspect the screenshot"},
        {"type": "message", "role": "user", "content": [{"type": "input_image", "image_url": PNG_DATA_URL}]},
    ]
    (d / "transcript.json").write_text(json.dumps({"items": items}), encoding="utf-8")
    (d / "log").mkdir(exist_ok=True)
    journal_entries = [
        {"kind": "user", "text": "inspect the screenshot", "ts": 1.0},
        {
            "kind": "transcript_edit",
            "when": "mid-turn",
            "items_before": 1,
            "items_after": 2,
            "viewed": [{"kb": 0, "w": 1, "h": 1}],
            "ts": 2.0,
        },
    ]
    (d / "log" / "journal.jsonl").write_text(
        "".join(json.dumps(e) + "\n" for e in journal_entries), encoding="utf-8"
    )

    first = [e for e in control.history(d) if e["type"] == "context_edit" and e.get("viewed")]
    second = [e for e in control.history(d) if e["type"] == "context_edit" and e.get("viewed")]
    assert first[0]["viewed_pictures"] == ["0001.png"]
    assert second[0]["viewed_pictures"] == ["0001.png"]
    stored = sorted((d / ".state" / "viewed" / "images").iterdir())
    assert [p.name for p in stored] == ["0001.png"]
    assert stored[0].read_bytes() == PNG_1X1


def test_server_serves_viewed_images_with_ticket_and_rejects_bad_names(tmp_path, monkeypatch):
    monkeypatch.setenv("FREEHAND_HOME", str(tmp_path / "home"))
    work = tmp_path / "work"
    work.mkdir()
    httpd, hub = server.make_server(work)
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        session.set_trust(work, True)
        req = urllib.request.Request(
            base + "/api/sessions",
            data=b"{}",
            headers={"Authorization": f"Bearer {hub.token}", "Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            sid = json.loads(resp.read())["id"]
        c = hub.controller(sid)
        names = rt_agent.store_viewed_images(c.dir, [PNG_DATA_URL])
        assert names == ["0001.png"]

        ticket = hub.issue_ticket(f"/api/sessions/{sid}/")
        with urllib.request.urlopen(
            f"{base}/api/sessions/{sid}/viewed-images/0001.png?ticket={ticket}", timeout=10
        ) as resp:
            assert resp.status == 200
            assert resp.headers["Content-Type"] == "image/png"
            assert resp.read() == PNG_1X1

        for bad in ("../0001.png", "9999.png", "not-a-picture.txt"):
            try:
                urllib.request.urlopen(
                    f"{base}/api/sessions/{sid}/viewed-images/{bad}?ticket={ticket}", timeout=10
                )
            except urllib.error.HTTPError as err:
                assert err.code == 404
            else:
                raise AssertionError(f"Expected 404 for {bad}")
    finally:
        httpd.shutdown()
        httpd.server_close()
