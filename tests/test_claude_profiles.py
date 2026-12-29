"""Tests for hot-reloadable multi-profile Claude Code subscriptions (claude-profiles.json)."""
from __future__ import annotations

import json
import sys
import threading
import time
import urllib.request
from pathlib import Path

import pytest

from freehand import connections, server, ui
from freehand.runtime import claude, copilot, providers


def _write_creds(cfg_dir: Path, token: str, expires_in_s: float) -> None:
    cfg_dir.mkdir(parents=True, exist_ok=True)
    payload = {
        "claudeAiOauth": {
            "accessToken": token,
            "refreshToken": "refresh-secret-value",
            "expiresAt": int((time.time() + expires_in_s) * 1000),
        }
    }
    (cfg_dir / ".credentials.json").write_text(json.dumps(payload), encoding="utf-8")


@pytest.fixture(autouse=True)
def _reset_claude_caches(monkeypatch):
    monkeypatch.setattr(claude, "_profiles_cache", None)
    monkeypatch.setattr(claude, "_last_sync_at", {})
    monkeypatch.setattr(ui, "_models_seen", {})
    monkeypatch.setattr(ui, "WARM", False)


def test_profiles_loading_validation_and_invalid_json_fallback(tmp_path, monkeypatch):
    pfile = tmp_path / "claude-profiles.json"
    monkeypatch.setenv("FREEHAND_CLAUDE_PROFILES", str(pfile))
    work_dir = tmp_path / "claude-work"
    work_dir.mkdir()

    assert claude.profiles() == {}

    pfile.write_text(json.dumps({
        "profiles": [
            {"id": "Work", "email": "work@example.com", "config_dir": str(work_dir), "models": ["claude-opus-4-6", "work/claude-sonnet-4-6"]},
            {"id": "disabled", "config_dir": str(work_dir), "enabled": False},
            {"id": "../bad", "config_dir": str(work_dir)},
            {"id": "missingdir", "config_dir": ""},
        ]
    }), encoding="utf-8")

    loaded = claude.profiles()
    assert list(loaded.keys()) == ["work"]
    assert loaded["work"]["label"] == "Work"
    assert loaded["work"]["models"] == ["claude-opus-4-6", "claude-sonnet-4-6"]
    assert claude.split_profile_model("work/claude-opus-4-6") == (loaded["work"], "claude-opus-4-6")
    assert claude.split_profile_model("unknown/claude-opus-4-6") == (None, "unknown/claude-opus-4-6")
    assert claude.split_profile_model("claude-opus-4-6") == (None, "claude-opus-4-6")

    # Mid-edit broken JSON preserves last good cache instead of dropping active profiles.
    time.sleep(0.01)
    pfile.write_text("{broken json", encoding="utf-8")
    assert list(claude.profiles().keys()) == ["work"]


def test_hot_reload_profiles_in_models_reply(tmp_path, monkeypatch):
    pfile = tmp_path / "claude-profiles.json"
    work_dir = tmp_path / "work"
    team_dir = tmp_path / "team"
    work_dir.mkdir()
    team_dir.mkdir()
    monkeypatch.setenv("FREEHAND_CLAUDE_PROFILES", str(pfile))
    monkeypatch.setattr(claude, "models", lambda: ["claude-opus-4-6"] + claude.profile_models(["claude-opus-4-6"]))

    pfile.write_text(json.dumps({
        "profiles": [{"id": "work", "config_dir": str(work_dir), "models": ["claude-opus-4-6"]}]
    }), encoding="utf-8")

    cfg = {"provider": providers.CLAUDE_AGENT, "model": "claude-opus-4-6"}
    m1 = ui.models_reply(cfg)["models"]
    assert "work/claude-opus-4-6" in m1
    assert "team/claude-opus-4-6" not in m1

    # Add a second profile live on disk: next models_reply reflects it immediately (no restart).
    time.sleep(0.01)
    pfile.write_text(json.dumps({
        "profiles": [
            {"id": "work", "config_dir": str(work_dir), "models": ["claude-opus-4-6"]},
            {"id": "team", "config_dir": str(team_dir), "models": ["claude-sonnet-4-6"]},
        ]
    }), encoding="utf-8")
    m2 = ui.models_reply(cfg)["models"]
    assert "work/claude-opus-4-6" in m2
    assert "team/claude-sonnet-4-6" in m2

    # Disable team live on disk: disappears immediately.
    time.sleep(0.01)
    pfile.write_text(json.dumps({
        "profiles": [
            {"id": "work", "config_dir": str(work_dir), "models": ["claude-opus-4-6"]},
            {"id": "team", "config_dir": str(team_dir), "models": ["claude-sonnet-4-6"], "enabled": False},
        ]
    }), encoding="utf-8")
    m3 = ui.models_reply(cfg)["models"]
    assert "team/claude-sonnet-4-6" not in m3


def test_profile_bridge_env_and_claude_agent_mid_session_swap(tmp_path, monkeypatch):
    pfile = tmp_path / "claude-profiles.json"
    work_dir = tmp_path / "claude-work"
    work_dir.mkdir()
    pfile.write_text(json.dumps({
        "profiles": [{"id": "work", "label": "Work", "email": "work@example.com", "config_dir": str(work_dir)}]
    }), encoding="utf-8")
    monkeypatch.setenv("FREEHAND_CLAUDE_PROFILES", str(pfile))
    monkeypatch.setenv("CLAUDE_CONFIG_DIR", "/should/be/stripped")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-should-be-stripped")
    monkeypatch.setattr(claude.shutil, "which", lambda name: "/usr/bin/claude" if name == "claude" else None)
    monkeypatch.setattr(claude.importlib.util, "find_spec", lambda name: object() if name == "claude_agent_sdk" else None)

    _, default_env = claude.Bridge().launch()
    assert "CLAUDE_CONFIG_DIR" not in default_env
    assert "ANTHROPIC_API_KEY" not in default_env

    _, work_env = claude.ProfileBridge("work").launch()
    assert work_env["CLAUDE_CONFIG_DIR"] == str(work_dir)
    assert "ANTHROPIC_API_KEY" not in work_env

    # Verify labels & credentials helper reflect active profile.
    cfg_work = {"provider": providers.CLAUDE_AGENT, "model": "work/claude-opus-4-6"}
    assert connections.label(cfg_work) == "Claude Code (work)"
    cred = connections.credential(cfg_work)
    assert cred == {"source": "Claude Code (work@example.com)", "variable": "", "ready": True, "saved": False}

    # Verify ClaudeAgent switches bridge cleanly between default and profile mid-session.
    created: list[tuple[str | None, list[dict]]] = []
    closed: list[str | None] = []

    class FakeBridge:
        def __init__(self, pid: str | None = None):
            self.pid = pid
            self.calls: list[dict] = []
            created.append((pid, self.calls))

        def request(self, method, body=None, **_kw):
            self.calls.append(body)
            return {"output": [{"role": "assistant", "content": "ok"}], "usage": {}}

        def close(self):
            closed.append(self.pid)

    monkeypatch.setattr(claude, "Bridge", lambda: FakeBridge(None))
    monkeypatch.setattr(claude, "ProfileBridge", lambda pid: FakeBridge(pid))

    class FakeAgent:
        prompt = "sys"
        tools: list = []
        items: list = []

        def __init__(self, model: str):
            self.cfg = {"provider": providers.CLAUDE_AGENT, "model": model}
            self._last_transport = None

        def sending(self, *_a):
            pass

        def _on_stream(self, *_a):
            pass

        def _check_cancel(self):
            pass

    prov = providers.ClaudeAgent()
    a1 = FakeAgent("claude-opus-4-6")
    prov.send(a1, None, "claude-agent")
    assert a1._last_transport == "claude-agent-sdk"
    assert created[-1][0] is None
    assert created[-1][1][0]["model"] == "claude-opus-4-6"

    a2 = FakeAgent("work/claude-opus-4-6")
    prov.send(a2, None, "claude-work")
    assert a2._last_transport == "claude-agent-sdk-work"
    assert closed == [None]
    assert created[-1][0] == "work"
    assert created[-1][1][0]["model"] == "claude-opus-4-6"


def test_ensure_profile_fresh_sync_and_disallow_local_refresh(tmp_path, monkeypatch):
    cfg_dir = tmp_path / "mirrored"
    helper = tmp_path / "sync.py"
    helper.write_text(
        "import json, sys, time\n"
        "from pathlib import Path\n"
        "p = Path(sys.argv[1]) / '.credentials.json'\n"
        "mode = sys.argv[2]\n"
        "if mode == 'refresh':\n"
        "    p.write_text(json.dumps({'claudeAiOauth': {'accessToken': 'tok-new', 'expiresAt': int((time.time() + 7200) * 1000)}}))\n",
        encoding="utf-8",
    )

    # 1. Still fresh (> margin): fast path, no refresh needed.
    _write_creds(cfg_dir, "tok-old", expires_in_s=3600)
    prof = {
        "id": "mirrored",
        "label": "Mirrored",
        "config_dir": str(cfg_dir),
        "refresh_cmd": [sys.executable, str(helper), str(cfg_dir), "refresh"],
        "refresh_margin_s": 900,
        "disallow_local_refresh": True,
    }
    assert claude.ensure_profile_fresh(prof) is False

    # 2. Expiring soon (< margin): runs helper and reports True because token changed.
    _write_creds(cfg_dir, "tok-old", expires_in_s=120)
    assert claude.ensure_profile_fresh(prof) is True
    # Subsequent call is now fresh again.
    assert claude.ensure_profile_fresh(prof) is False

    # 3. Expired + helper does not update + disallow_local_refresh=True -> fail closed with 401.
    _write_creds(cfg_dir, "tok-expired", expires_in_s=-60)
    prof_noop = {**prof, "refresh_cmd": [sys.executable, str(helper), str(cfg_dir), "noop"]}
    with pytest.raises(copilot.CopilotError) as exc:
        claude.ensure_profile_fresh(prof_noop)
    assert exc.value.status == 401


def test_http_claude_profiles_endpoint_redacts_secrets(tmp_path, monkeypatch):
    home = tmp_path / "home"
    work = tmp_path / "work"
    prof_dir = tmp_path / "claude-team"
    work.mkdir()
    _write_creds(prof_dir, "super-secret-access-token", expires_in_s=3600)
    pfile = home / "claude-profiles.json"
    home.mkdir(parents=True)
    pfile.write_text(json.dumps({
        "profiles": [{"id": "team", "label": "Team", "email": "team@example.com", "config_dir": str(prof_dir)}]
    }), encoding="utf-8")

    monkeypatch.setenv("FREEHAND_HOME", str(home))
    monkeypatch.delenv("FREEHAND_CLAUDE_PROFILES", raising=False)
    monkeypatch.setattr(claude.shutil, "which", lambda name: "/usr/bin/claude" if name == "claude" else None)
    monkeypatch.setattr(claude.importlib.util, "find_spec", lambda name: object() if name == "claude_agent_sdk" else None)

    httpd, hub = server.make_server(work)
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        req = urllib.request.Request(
            base + "/api/claude-profiles",
            headers={"Authorization": f"Bearer {hub.token}"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            assert resp.status == 200
            raw = resp.read().decode("utf-8")
            assert "super-secret-access-token" not in raw
            assert "refresh-secret-value" not in raw
            data = json.loads(raw)
            assert len(data["profiles"]) == 1
            row = data["profiles"][0]
            assert row["id"] == "team"
            assert row["ready"] is True
            assert row["access_token_seconds_remaining"] > 3000
    finally:
        httpd.shutdown()
        httpd.server_close()
