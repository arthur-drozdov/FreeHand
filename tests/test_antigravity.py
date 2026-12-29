"""Tests for the experimental Google Antigravity (`agy acp`) provider."""
from __future__ import annotations

import asyncio
import base64
import json
import sys
import threading
import urllib.error
import urllib.request

import pytest

from freehand import agy_bridge, cli, connections, session, ui
from freehand.runtime import agy, copilot, providers

PNG_1X1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
)
PNG_DATA_URL = "data:image/png;base64," + base64.b64encode(PNG_1X1).decode()


def test_agy_config_validation_rejects_keys_gateways_and_overrides():
    assert agy.valid({})
    assert agy.valid({"auth": "auto", "api_base": "https://antigravity.google", "max_output_tokens": 4096})
    assert not agy.valid({"auth": "api_key"})
    assert not agy.valid({"api_key_env": "GEMINI_API_KEY"})
    assert not agy.valid({"gateway": {"api_base": "http://127.0.0.1:4000/v1"}})
    assert not agy.valid({"request_extra": {"temperature": 0.5}})
    assert not agy.valid({"api_base": "https://example.invalid/v1"})
    assert not agy.valid({"max_output_tokens": 0})
    assert not agy.valid({"max_output_tokens": True})


def test_agy_bridge_launch_strips_ambient_google_api_keys(monkeypatch, tmp_path):
    fake_agy = tmp_path / "agy"
    fake_agy.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
    fake_agy.chmod(0o755)
    monkeypatch.setenv("FREEHAND_AGY_BIN", str(fake_agy))
    monkeypatch.setenv("GEMINI_API_KEY", "secret-gemini")
    monkeypatch.setenv("GOOGLE_API_KEY", "secret-google")
    monkeypatch.setenv("GOOGLE_GENAI_USE_VERTEXAI", "true")
    monkeypatch.setenv("KEEP_ME", "ok")

    python, env = agy.Bridge().launch()
    assert python == sys.executable
    assert env["FREEHAND_AGY_BIN"] == str(fake_agy)
    assert env["KEEP_ME"] == "ok"
    assert "GEMINI_API_KEY" not in env
    assert "GOOGLE_API_KEY" not in env
    assert "GOOGLE_GENAI_USE_VERTEXAI" not in env


def test_agy_models_caches_efforts_and_deduplicates(monkeypatch):
    class FakeBridge:
        closed = False

        def request(self, op, timeout=45):
            assert op == "models"
            return [
                {"slug": "gemini-4-neon", "alias": "gemini-4-neon", "efforts": ["low", "medium", "high", "xhigh"]},
                {"slug": "gemini-4-neon", "alias": "neon", "efforts": ["low", "medium", "high", "xhigh"]},
                {"slug": "gemini-4-carbon", "alias": "gemini-4-carbon", "efforts": ["low", "high"]},
            ]

        def close(self):
            self.closed = True

    monkeypatch.setattr(agy, "Bridge", FakeBridge)
    monkeypatch.setattr(agy, "_efforts", {})
    assert agy.models() == ["gemini-4-neon", "gemini-4-carbon"]
    assert agy.efforts("gemini-4-neon") == ["low", "medium", "high", "xhigh"]
    assert agy.efforts("gemini-4-carbon") == ["low", "high"]
    assert agy.efforts("gemini-4-carbon-high") == ["low", "high"]


def test_prompt_blocks_coalesces_text_and_validates_images():
    blocks = agy_bridge.prompt_blocks([{"role": "user", "content": "Hello"}])
    assert blocks == [{"type": "text", "text": "Hello"}]

    with_img = agy_bridge.prompt_blocks([{
        "role": "user",
        "content": [
            {"type": "text", "text": "Inspect "},
            {"type": "text", "text": "this:"},
            {"type": "image_url", "image_url": {"url": PNG_DATA_URL}},
        ],
    }])
    assert with_img == [
        {"type": "text", "text": "Inspect this:"},
        {"type": "image", "data": base64.b64encode(PNG_1X1).decode(), "mimeType": "image/png"},
    ]

    with pytest.raises(agy_bridge.Problem, match="inline PNG"):
        agy_bridge.prompt_blocks([{
            "role": "user",
            "content": [{"type": "image_url", "image_url": {"url": "https://example.com/a.png"}}],
        }])

    with pytest.raises(agy_bridge.Problem, match="Invalid inline image"):
        agy_bridge.prompt_blocks([{
            "role": "user",
            "content": [{"type": "image_url", "image_url": {"url": "data:image/png;base64,!!!notb64!!!"}}],
        }])


def test_suffix_and_interrupted_suffix_reuse_warm_session():
    base_req = {
        "operation": "call",
        "model": "gemini-4-neon",
        "tools": [{"name": "bash"}],
        "prompt": "sys",
        "effort": "high",
        "items": [{"role": "user", "content": "hi"}],
    }
    output = {"role": "assistant", "content": "hello"}
    follow = {**base_req, "items": [base_req["items"][0], output, {"role": "user", "content": "next"}]}
    assert agy_bridge.suffix(base_req, output, follow) == [{"role": "user", "content": "next"}]
    assert agy_bridge.suffix(base_req, output, {**follow, "model": "gemini-4-carbon"}) == []

    after_int = {**base_req, "items": [base_req["items"][0], {"role": "assistant", "content": "partial"},
                                       {"role": "user", "content": "try again"}]}
    assert agy_bridge.interrupted_suffix(base_req, after_int) == [{"role": "user", "content": "try again"}]


def test_error_status_maps_auth_quota_overload_and_invalid_model():
    assert agy_bridge._error_status({"code": -32000, "message": "Authentication required"})[0] == 401
    assert agy_bridge._error_status({"code": -32603, "message": "RESOURCE_EXHAUSTED quota"})[0] == 429
    assert agy_bridge._error_status({"code": -32603, "message": "Service temporarily unavailable 503"})[0] == 503
    assert agy_bridge._error_status({"code": -32602, "message": "Unknown model foo"})[0] == 400
    assert agy_bridge._error_status({"code": -32603, "message": "internal boom"})[0] == 502


def test_extract_models_groups_effort_variants_and_excludes_claude():
    session_result = {
        "models": {
            "availableModels": [
                {"modelId": "claude-opus-5-5", "name": "Claude Opus 5.5"},
                {"modelId": "gemini-4-neon-high", "name": "Gemini 4 Neon (High)"},
                {"modelId": "gemini-4-neon-low", "name": "Gemini 4 Neon (Low)"},
                {"modelId": "gemini-4-carbon-medium", "name": "Gemini 4 Carbon (Medium)"},
                {"modelId": "gemini-pro-orchestrator", "name": "Orchestrator"},
            ]
        }
    }
    records = agy_bridge._extract_models(session_result)
    by_slug = {r["slug"]: r for r in records}
    assert "claude-opus-5-5" not in by_slug
    assert by_slug["gemini-4-neon"]["efforts"] == ["low", "high"]
    assert by_slug["gemini-4-carbon"]["efforts"] == ["medium"]
    assert by_slug["gemini-pro-orchestrator"]["efforts"] == []


def test_mcp_bridge_auth_validation_and_tool_handoff():
    loop = asyncio.new_event_loop()
    specs = [{
        "name": "bash",
        "description": "Run a shell command",
        "parameters": {
            "type": "object",
            "properties": {"command": {"type": "string"}},
            "required": ["command"],
        },
    }]
    mcp = agy_bridge.FreehandMCPServer(loop, specs)
    mcp.start()

    def post(payload, token=mcp.token):
        headers = {"Content-Type": "application/json"}
        if token is not None:
            headers["Authorization"] = f"Bearer {token}"
        req = urllib.request.Request(mcp.url, data=json.dumps(payload).encode(), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read() or b"{}")

    try:
        # Reject missing or wrong Bearer token.
        assert post({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, token=None)[0] == 401
        assert post({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, token="wrong")[0] == 401

        # List tools with valid token.
        code, listed = post({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        assert code == 200
        assert [t["name"] for t in listed["result"]["tools"]] == ["bash"]

        # Unknown tool and invalid args return MCP tool errors without entering the handoff queue.
        code, unknown = post({"jsonrpc": "2.0", "id": 3, "method": "tools/call",
                              "params": {"name": "run_command", "arguments": {}}})
        assert code == 200 and unknown["result"]["isError"] is True

        code, bad_args = post({"jsonrpc": "2.0", "id": 4, "method": "tools/call",
                               "params": {"name": "bash", "arguments": {}}})
        assert code == 200 and bad_args["result"]["isError"] is True

        # Valid tool call hands off through pending queue and returns Freehand's supplied result.
        holder = {}

        def invoke_tool():
            holder["resp"] = post({"jsonrpc": "2.0", "id": 5, "method": "tools/call",
                                   "params": {"name": "bash", "arguments": {"command": "echo hi"}}})

        worker = threading.Thread(target=invoke_tool, daemon=True)
        worker.start()

        async def resolve_one():
            name, args, cfut = await asyncio.wait_for(mcp.pending.get(), timeout=5)
            assert name == "bash" and args == {"command": "echo hi"}
            cfut.set_result("hi\n")

        loop.run_until_complete(resolve_one())
        worker.join(timeout=5)
        code, ok = holder["resp"]
        assert code == 200 and ok["result"]["isError"] is False
        assert ok["result"]["content"] == [{"type": "text", "text": "hi\n"}]
    finally:
        mcp.close()
        loop.close()


def test_provider_convert_usage_and_error_handling(monkeypatch):
    items = [
        {"role": "user", "content": "hi"},
        {"role": "assistant", "content": "ok", "tool_calls": [
            {"id": "c1", "type": "function", "function": {"name": "bash", "arguments": '{"command": "ls"}'}}
        ]},
        {"role": "tool", "tool_call_id": "c1", "content": "a.py"},
    ]
    for target in (providers.RESPONSES, providers.ANTHROPIC, providers.CHAT, providers.COPILOT):
        converted = providers.convert(items, providers.ANTIGRAVITY, target)
        assert converted is not None
        assert providers.convert(converted, target, providers.ANTIGRAVITY) == items

    events = []

    class FakeBridge:
        def request(self, op, body, *, timeout, notify, check):
            assert op == "call"
            notify({"event": "response.output_text.delta", "data": {"delta": "Hi"}})
            return {
                "content": "Hi",
                "usage": {
                    "input_tokens": 100,
                    "cache_read_input_tokens": 40,
                    "cache_creation_input_tokens": 10,
                    "output_tokens": 25,
                    "reasoning_tokens": 7,
                },
            }

        def close(self):
            pass

    class FakeAgent:
        cfg = {"provider": providers.ANTIGRAVITY, "model": "gemini-4-neon", "reasoning_effort": "high"}
        prompt = "sys"
        items = [{"role": "user", "content": "hi"}]
        tools = []
        _response_started = False
        _last_transport = None

        def sending(self, body, key):
            pass

        def _on_stream(self, event, data):
            events.append((event, data))

        def _check_cancel(self):
            pass

    prov = providers.Antigravity()
    prov.bridge = FakeBridge()
    res = prov.send(FakeAgent(), None, "antigravity")
    assert res["usage"] == {
        "input_tokens": 150,
        "input_tokens_details": {"cached_tokens": 40, "cache_write_tokens": 10},
        "output_tokens": 25,
        "output_tokens_details": {"reasoning_tokens": 7},
    }
    assert any(ev == "response.output_text.delta" for ev, _ in events)

    class FailingBridge:
        def request(self, *a, **kw):
            raise copilot.CopilotError("rate limited", 429)

        def close(self):
            pass

    prov.bridge = FailingBridge()
    with pytest.raises(providers.HTTPStatusError) as exc_info:
        prov.send(FakeAgent(), None, "antigravity")
    assert exc_info.value.status == 429
    assert exc_info.value.retry_after is None


def test_connections_ui_and_cli_integration(monkeypatch, tmp_path):
    monkeypatch.setenv("FREEHAND_HOME", str(tmp_path / "home"))
    monkeypatch.setattr(agy, "find_cli", lambda: "/usr/local/bin/agy")

    assert session.DEFAULT_MODELS[providers.ANTIGRAVITY] == "gemini-4-neon"
    assert session.credentials_problem({"provider": providers.ANTIGRAVITY}) is None
    assert "Google Antigravity" in ui.PLAN_SERVICES
    assert ui.service_text({"provider": providers.ANTIGRAVITY}) == "Google Antigravity"
    assert connections.label({"provider": providers.ANTIGRAVITY}) == "Google Antigravity"
    assert connections.credential({"provider": providers.ANTIGRAVITY})["ready"] is True

    # Reject API key saves on Antigravity connections.
    with pytest.raises(connections.WorkbenchError, match="agy login"):
        connections.mutate({
            "operation": "save",
            "name": "Antigravity",
            "config": {"provider": providers.ANTIGRAVITY},
            "key": "sk-not-allowed",
        })

    # CLI login rejects --key-env and verifies existing `agy login`.
    assert cli.main(["login", "antigravity", "--key-env", "GEMINI_API_KEY"]) == 2
    monkeypatch.setattr(agy, "models", lambda: ["gemini-4-neon", "gemini-4-carbon"])
    assert cli.main(["login", "antigravity", "--default"]) == 0
    assert session.load_settings()["provider"] == providers.ANTIGRAVITY


def test_bridge_warm_interrupt_preserves_subprocess(tmp_path):
    # A tiny fake bridge process that handles a call, waits for interrupt, acknowledges it, and stays alive.
    script = tmp_path / "fake_bridge.py"
    script.write_text(
        "import json, sys\n"
        "for line in sys.stdin:\n"
        "    msg = json.loads(line)\n"
        "    op = msg.get('operation')\n"
        "    if op == 'call':\n"
        "        print(json.dumps({'event': 'tick'}), flush=True)\n"
        "    elif op == 'interrupt':\n"
        "        print(json.dumps({'interrupted': True}), flush=True)\n"
        "    elif op == 'ping':\n"
        "        print(json.dumps({'result': 'pong'}), flush=True)\n",
        encoding="utf-8",
    )

    class WarmBridge(copilot.Bridge):
        module = "fake_bridge"
        label = "FakeWarm"
        supports_interrupt = True
        idle_seconds = 60

        def account_identity(self):
            return None

        def launch(self):
            import os
            env = dict(os.environ)
            env["PYTHONPATH"] = str(tmp_path) + (os.pathsep + env["PYTHONPATH"] if env.get("PYTHONPATH") else "")
            return sys.executable, env

    bridge = WarmBridge()
    try:
        cancel = False

        def on_notify(msg):
            nonlocal cancel
            if msg.get("event") == "tick":
                cancel = True

        def check():
            if cancel:
                raise RuntimeError("cancelled")

        with pytest.raises(RuntimeError, match="cancelled"):
            bridge.request("call", {"items": []}, timeout=5, notify=on_notify, check=check)
        pid_after_interrupt = bridge.process.pid
        assert bridge.process.poll() is None
        assert bridge.request("ping", timeout=5) == "pong"
        assert bridge.process.pid == pid_after_interrupt
    finally:
        bridge.close()
