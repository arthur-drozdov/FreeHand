"""Tests for the experimental Google Antigravity (`agy acp`) provider."""
from __future__ import annotations

import asyncio
import base64
import json
import os
import sys
import threading
import time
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
    assert agy.valid({"auth": "auto", "api_base": "https://antigravity.google"})
    assert not agy.valid({"auth": "api_key"})
    assert not agy.valid({"api_key_env": "GEMINI_API_KEY"})
    assert not agy.valid({"gateway": {"api_base": "http://127.0.0.1:4000/v1"}})
    assert not agy.valid({"request_extra": {"temperature": 0.5}})
    assert not agy.valid({"api_base": "https://example.invalid/v1"})
    assert not agy.valid({"max_output_tokens": 4096})
    assert not agy.valid({"max_output_tokens": 0})
    assert not agy.valid({"max_output_tokens": True})


def test_agy_min_version_check(monkeypatch, tmp_path):
    assert agy.parse_version("agy 1.6.4 (abc123)") == (1, 6, 4)
    assert agy.parse_version("1.6.6") == (1, 6, 6)
    assert agy.parse_version("unknown") is None

    old_cli = tmp_path / "agy-old"
    old_cli.write_text("#!/bin/sh\necho '1.6.3'\n", encoding="utf-8")
    old_cli.chmod(0o755)
    new_cli = tmp_path / "agy-new"
    new_cli.write_text("#!/bin/sh\necho '1.6.4'\n", encoding="utf-8")
    new_cli.chmod(0o755)

    monkeypatch.setattr(agy, "_version_cache", {})
    assert "1.6.4 or newer" in (agy.version_problem(str(old_cli)) or "")
    assert agy.version_problem(str(new_cli)) is None

    monkeypatch.setenv("FREEHAND_AGY_BIN", str(old_cli))
    assert "1.6.4 or newer" in (agy.problem({}) or "")
    with pytest.raises(copilot.CopilotError, match="1.6.4 or newer"):
        agy.Bridge().launch()

    with pytest.raises(agy_bridge.Problem, match="1.6.4 or newer"):
        agy_bridge.check_min_version("1.6.3")
    agy_bridge.check_min_version("1.6.4")
    agy_bridge.check_min_version("1.6.6")


def test_agy_bridge_launch_strips_ambient_google_api_keys(monkeypatch, tmp_path):
    fake_agy = tmp_path / "agy"
    fake_agy.write_text("#!/bin/sh\necho '1.6.6'\n", encoding="utf-8")
    fake_agy.chmod(0o755)
    monkeypatch.setattr(agy, "_version_cache", {})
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


def test_isolated_settings_agent_profile_and_auto_compact_env(monkeypatch, tmp_path):
    monkeypatch.setenv("HOME", str(tmp_path))
    agy_bridge.ensure_isolated_settings()
    settings_path = tmp_path / ".gemini" / "antigravity-cli" / agy_bridge.CLI_DIR_NAME / "settings.json"
    data = json.loads(settings_path.read_text(encoding="utf-8"))
    assert data["toolPermission"] == "strict"
    assert data["allowNonWorkspaceAccess"] is False
    assert "allow" not in data["permissions"]
    assert "run_command(*)" in data["permissions"]["deny"]

    profile_path = agy_bridge.write_agent_profile(tmp_path / "ws")
    assert profile_path == tmp_path / "ws" / ".agents" / "agents" / "freehand" / "agent.md"
    profile_text = profile_path.read_text(encoding="utf-8")
    assert "excludeDefaultComponents: true" in profile_text
    assert "tools: []" in profile_text
    assert "inheritCustomizations: false" in profile_text
    assert 'commandExecutionPolicy: "off"' in profile_text

    loop = asyncio.new_event_loop()
    try:
        monkeypatch.delenv("AGY_CLI_AUTO_COMPACT_OVERRIDE", raising=False)
        client = agy_bridge.ACPClient("/usr/bin/agy", str(tmp_path), {}, loop)
        assert client.build_env()["AGY_CLI_AUTO_COMPACT_OVERRIDE"] == "99%"

        monkeypatch.setenv("AGY_CLI_AUTO_COMPACT_OVERRIDE", "80%")
        assert client.build_env()["AGY_CLI_AUTO_COMPACT_OVERRIDE"] == "80%"
    finally:
        loop.close()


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


def test_suffix_interrupted_suffix_and_continuation_parts():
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

    tool_out = {
        "role": "assistant",
        "content": "",
        "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "bash", "arguments": '{"command":"ls"}'}}],
    }
    mid_follow = {
        **base_req,
        "items": [
            base_req["items"][0],
            tool_out,
            {"role": "tool", "tool_call_id": "c1", "content": "file.py"},
            {"role": "user", "content": "[harness] turn note"},
            {"role": "user", "content": "actually inspect file.py"},
        ],
    }
    parts = agy_bridge.continuation_parts(base_req, tool_out, mid_follow)
    assert parts is not None
    tool_blocks, user_msgs = parts
    assert tool_blocks == [{"type": "text", "text": "file.py"}, {"type": "text", "text": "[harness] turn note"}]
    assert user_msgs == [{"role": "user", "content": "actually inspect file.py"}]

    edited_follow = {**mid_follow, "items": [{"role": "user", "content": "edited!"}, *mid_follow["items"][1:]]}
    assert agy_bridge.continuation_parts(base_req, tool_out, edited_follow) is None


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


def test_permission_decisions_fail_closed_and_bind_single_use_grants(tmp_path):
    loop = asyncio.new_event_loop()
    specs = [
        {
            "name": "bash",
            "description": "Run shell command",
            "parameters": {"type": "object", "properties": {"command": {"type": "string"}}, "required": ["command"]},
        },
        {
            "name": "summarize",
            "description": "Tool that declares toolSummary in its own schema",
            "parameters": {
                "type": "object",
                "properties": {"text": {"type": "string"}, "toolSummary": {"type": "string"}},
                "required": ["text", "toolSummary"],
            },
        },
    ]
    mcp = agy_bridge.FreehandMCPServer(loop, specs, require_grants=True)
    acp = agy_bridge.ACPClient("/usr/bin/agy", str(tmp_path), mcp.tool_specs, loop, mcp=mcp)
    opts = [
        {"optionId": "allow_always_id", "kind": "allow_always"},
        {"optionId": "allow_once_id", "kind": "allow_once"},
        {"optionId": "reject_id", "kind": "reject_once"},
    ]
    allow_only_opts = [{"optionId": "allow_once_id", "kind": "allow_once"}]

    try:
        # Built-in tools reject when a reject option exists, and cancel (never allow!) when no reject option exists.
        acp.active_turn_id = 1
        mcp.set_active_turn(1)
        assert acp.decide_permission({
            "toolCall": {"name": "run_command", "args": {"command": "id"}},
            "options": opts,
        }) == {"outcome": {"outcome": "selected", "optionId": "reject_id"}}
        assert acp.decide_permission({
            "toolCall": {"name": "run_command", "args": {"command": "id"}},
            "options": allow_only_opts,
        }) == {"outcome": {"outcome": "cancelled"}}

        # Non-freehand MCP server fails closed.
        assert acp.decide_permission({
            "toolCall": {"name": "call_mcp_tool", "args": {"ServerName": "other", "ToolName": "bash", "Arguments": {}}},
            "options": allow_only_opts,
        }) == {"outcome": {"outcome": "cancelled"}}

        # Direct Freehand tool fails closed when no turn is active.
        acp.active_turn_id = None
        mcp.set_active_turn(None)
        assert acp.decide_permission({
            "toolCall": {"name": "mcp_freehand_bash", "args": {"command": "pwd"}},
            "options": allow_only_opts,
        }) == {"outcome": {"outcome": "cancelled"}}

        # Direct Freehand tool prefers allow_once and strips synthetic undeclared toolSummary from grant binding.
        acp.active_turn_id = 7
        mcp.set_active_turn(7)
        assert acp.decide_permission({
            "toolCall": {"name": "mcp_freehand_bash", "args": {"command": "pwd", "toolSummary": "Check cwd"}},
            "options": opts,
        }) == {"outcome": {"outcome": "selected", "optionId": "allow_once_id"}}
        assert not mcp.consume_grant("bash", {"command": "whoami"})  # changed args rejected
        assert mcp.consume_grant("bash", {"command": "pwd"}) is True  # MCP delivery without toolSummary matches
        assert mcp.consume_grant("bash", {"command": "pwd"}) is False  # single-use replay rejected

        # Direct tool whose schema DOES declare toolSummary preserves it in the grant binding.
        assert acp.decide_permission({
            "toolCall": {"name": "mcp_freehand_summarize", "args": {"text": "hi", "toolSummary": "keep-me"}},
            "options": opts,
        }) == {"outcome": {"outcome": "selected", "optionId": "allow_once_id"}}
        assert mcp.consume_grant("summarize", {"text": "hi"}) is False
        assert mcp.consume_grant("summarize", {"text": "hi", "toolSummary": "keep-me"}) is True

        # Lazy call_mcp_tool shape (both dict and JSON-string Arguments) also binds single-use grants.
        assert acp.decide_permission({
            "toolCall": {
                "name": "call_mcp_tool",
                "args": {"ServerName": "freehand", "ToolName": "bash", "Arguments": '{"command": "date"}'},
            },
            "options": opts,
        }) == {"outcome": {"outcome": "selected", "optionId": "allow_once_id"}}
        assert mcp.consume_grant("bash", {"command": "date"}) is True
        assert mcp.consume_grant("bash", {"command": "date"}) is False

        # Clearing turn grants revokes unused permissions.
        assert acp.decide_permission({
            "toolCall": {"name": "mcp_freehand_bash", "args": {"command": "ls"}},
            "options": opts,
        }) == {"outcome": {"outcome": "selected", "optionId": "allow_once_id"}}
        mcp.clear_turn_grants(7)
        assert mcp.consume_grant("bash", {"command": "ls"}) is False
    finally:
        mcp.close()
        loop.close()


def test_mcp_bridge_auth_always_load_grants_and_invalid_arg_handoff():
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
    mcp = agy_bridge.FreehandMCPServer(loop, specs, require_grants=True)
    mcp.start()
    mcp.set_active_turn(1)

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

        # tools/list advertises antigravity/alwaysLoad so tools are direct rather than deferred.
        code, listed = post({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        assert code == 200
        tools = listed["result"]["tools"]
        assert [t["name"] for t in tools] == ["bash"]
        assert tools[0]["_meta"] == {"antigravity/alwaysLoad": True}

        # Unknown tool or unpermitted call returns MCP error without entering the handoff queue.
        code, unknown = post({"jsonrpc": "2.0", "id": 3, "method": "tools/call",
                              "params": {"name": "run_command", "arguments": {}}})
        assert code == 200 and unknown["result"]["isError"] is True

        code, denied = post({"jsonrpc": "2.0", "id": 4, "method": "tools/call",
                             "params": {"name": "bash", "arguments": {"command": "echo nope"}}})
        assert code == 200 and denied["result"]["isError"] is True
        assert mcp.pending.empty()

        # Granted call with schema-invalid args IS handed off to Freehand with invalid_err (not swallowed).
        mcp.grant_once(1, "bash", {})
        bad_holder = {}

        def invoke_bad():
            bad_holder["resp"] = post({"jsonrpc": "2.0", "id": 5, "method": "tools/call",
                                       "params": {"name": "bash", "arguments": {}}})

        t_bad = threading.Thread(target=invoke_bad, daemon=True)
        t_bad.start()

        async def resolve_bad():
            name, args, cfut, invalid_err = await asyncio.wait_for(mcp.pending.get(), timeout=5)
            assert name == "bash" and args == {}
            assert invalid_err and "command" in invalid_err
            cfut.set_result("bash: invalid arguments; nothing was run")

        loop.run_until_complete(resolve_bad())
        t_bad.join(timeout=5)
        code, bad_resp = bad_holder["resp"]
        assert code == 200 and bad_resp["result"]["isError"] is True

        # Granted valid tool call hands off cleanly and cannot be replayed without a new grant.
        mcp.grant_once(1, "bash", {"command": "echo hi"})
        holder = {}

        def invoke_tool():
            holder["resp"] = post({"jsonrpc": "2.0", "id": 6, "method": "tools/call",
                                   "params": {"name": "bash", "arguments": {"command": "echo hi"}}})

        worker = threading.Thread(target=invoke_tool, daemon=True)
        worker.start()

        async def resolve_one():
            name, args, cfut, invalid_err = await asyncio.wait_for(mcp.pending.get(), timeout=5)
            assert name == "bash" and args == {"command": "echo hi"} and invalid_err is None
            cfut.set_result("hi\n")

        loop.run_until_complete(resolve_one())
        worker.join(timeout=5)
        code, ok = holder["resp"]
        assert code == 200 and ok["result"]["isError"] is False
        assert ok["result"]["content"] == [{"type": "text", "text": "hi\n"}]

        # Replaying the exact same call without a new grant is denied.
        code, replay = post({"jsonrpc": "2.0", "id": 7, "method": "tools/call",
                             "params": {"name": "bash", "arguments": {"command": "echo hi"}}})
        assert code == 200 and replay["result"]["isError"] is True
    finally:
        mcp.close()
        loop.close()


def test_query_handles_truncation_refusal_and_cancellation_stop_reasons(monkeypatch):
    class StubACP:
        def __init__(self, loop, stop_reason: str, chunk: str = ""):
            self.loop = loop
            self.session_id = "sess-1"
            self.active_turn_id = None
            self.proc = None
            self.updates = asyncio.Queue()
            self.stop_reason = stop_reason
            self.chunk = chunk
            self.cancelled = False

        def start_request(self, method, params):
            fut = self.loop.create_future()
            if self.chunk:
                self.updates.put_nowait({"sessionUpdate": "agent_message_chunk", "content": {"text": self.chunk}})
            fut.set_result({"result": {"stopReason": self.stop_reason}})
            return 1, fut

        def cancel(self):
            self.cancelled = True

    def run_case(stop_reason: str, chunk: str = ""):
        emitted = []
        monkeypatch.setattr(agy_bridge, "emit", lambda **msg: emitted.append(msg))
        loop = asyncio.new_event_loop()
        mcp = agy_bridge.FreehandMCPServer(loop, [])
        acp = StubACP(loop, stop_reason, chunk=chunk)
        req = {"operation": "call", "model": "gemini-4-neon", "items": [{"role": "user", "content": "hi"}]}
        try:
            prev, out = loop.run_until_complete(agy_bridge.query(acp, req, mcp, "gemini-4-neon"))
            return prev, out, emitted
        finally:
            mcp.close()
            loop.close()

    # max_tokens -> incomplete with reason
    _, out, emitted = run_case("max_tokens", chunk="partial answer")
    assert out == {"role": "assistant", "content": "partial answer"}
    res = next(m["result"] for m in emitted if "result" in m)
    assert res["status"] == "incomplete"
    assert res["incomplete_details"] == {"reason": "max_tokens"}
    assert res["stop_reason"] == "max_tokens"

    # max_turn_requests -> incomplete even if no text was emitted
    _, out, emitted = run_case("max_turn_requests", chunk="")
    assert out == {"role": "assistant", "content": ""}
    res = next(m["result"] for m in emitted if "result" in m)
    assert res["status"] == "incomplete"
    assert res["incomplete_details"] == {"reason": "max_turn_requests"}

    # refusal -> refusal metadata with empty output, returns (None, None) to drop refused session cleanly
    prev, out, emitted = run_case("refusal", chunk="should be discarded")
    assert prev is None and out is None
    res = next(m["result"] for m in emitted if "result" in m)
    assert res["output"] == {}
    assert res["refusal"] == {"type": "refusal"}
    assert res["stop_reason"] == "refusal"

    # cancelled -> interrupted=True, distinct from refusal and truncation
    _, out, emitted = run_case("cancelled", chunk="cut off")
    assert out is agy_bridge.INTERRUPTED
    assert any(m.get("interrupted") is True for m in emitted)


def test_provider_convert_digest_usage_compaction_and_error_handling(monkeypatch):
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

    # Antigravity.digest attaches bridge-reported invalid-argument errors onto tool calls.
    prov = providers.Antigravity()
    kept, calls, text = prov.digest({
        "output": {
            "role": "assistant",
            "content": "",
            "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "bash", "arguments": "{}"}}],
        },
        "_invalid_calls": {"c1": "bash: Missing required parameter(s): command; nothing was run"},
    })
    assert len(kept) == 1 and text == ""
    assert calls[0]["call_id"] == "c1"
    assert calls[0]["invalid"] == "bash: Missing required parameter(s): command; nothing was run"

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
        _compacting = False

        def sending(self, body, key):
            pass

        def _on_stream(self, event, data):
            events.append((event, data))

        def _check_cancel(self):
            pass

    prov.bridge = FakeBridge()
    res = prov.send(FakeAgent(), None, "antigravity")
    assert res["usage"] == {
        "input_tokens": 150,
        "input_tokens_details": {"cached_tokens": 40, "cache_write_tokens": 10},
        "output_tokens": 25,
        "output_tokens_details": {"reasoning_tokens": 7},
    }
    assert any(ev == "response.output_text.delta" for ev, _ in events)

    # User-configured max_output_tokens is rejected, while internal compaction summaries remain allowed.
    bad_agent = FakeAgent()
    bad_agent.cfg = {**FakeAgent.cfg, "max_output_tokens": 4096}
    with pytest.raises(providers.HTTPStatusError) as bad_exc:
        prov.send(bad_agent, None, "antigravity")
    assert bad_exc.value.status == 400
    bad_agent._compacting = True
    assert prov.send(bad_agent, None, "antigravity")["content"] == "Hi"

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
    monkeypatch.setattr(agy, "version_problem", lambda cli_path: None)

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


def test_bridge_warm_interrupt_and_idle_timer_pause_during_tool_calls(tmp_path):
    assert copilot.Bridge.pause_idle_during_tool_calls is False
    assert agy.Bridge.pause_idle_during_tool_calls is True

    script = tmp_path / "fake_bridge.py"
    script.write_text(
        "import json, sys\n"
        "for line in sys.stdin:\n"
        "    msg = json.loads(line)\n"
        "    op = msg.get('operation')\n"
        "    if op == 'call':\n"
        "        mode = msg.get('mode', 'tick')\n"
        "        if mode == 'tick':\n"
        "            print(json.dumps({'event': 'tick'}), flush=True)\n"
        "        elif mode == 'tool':\n"
        "            print(json.dumps({'result': {'output': {'role': 'assistant', 'content': '', 'tool_calls': [{'id': 'c1'}]}}}), flush=True)\n"
        "        else:\n"
        "            print(json.dumps({'result': {'output': {'role': 'assistant', 'content': 'done'}}}), flush=True)\n"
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
        pause_idle_during_tool_calls = True
        idle_seconds = 0.25

        def account_identity(self):
            return None

        def launch(self):
            env = dict(os.environ)
            env["PYTHONPATH"] = str(tmp_path) + (os.pathsep + env["PYTHONPATH"] if env.get("PYTHONPATH") else "")
            return sys.executable, env

    bridge = WarmBridge()
    try:
        # 1. Warm interrupt keeps subprocess alive.
        cancel = False

        def on_notify(msg):
            nonlocal cancel
            if msg.get("event") == "tick":
                cancel = True

        def check():
            if cancel:
                raise RuntimeError("cancelled")

        with pytest.raises(RuntimeError, match="cancelled"):
            bridge.request("call", {"items": [], "mode": "tick"}, timeout=5, notify=on_notify, check=check)
        pid_after_interrupt = bridge.process.pid
        assert bridge.process.poll() is None
        assert bridge.request("ping", timeout=5) == "pong"
        assert bridge.process.pid == pid_after_interrupt

        # 2. Returning tool_calls pauses idle shutdown while Freehand executes the tool.
        res_tool = bridge.request("call", {"items": [], "mode": "tool"}, timeout=5)
        assert res_tool["output"]["tool_calls"]
        time.sleep(0.45)
        assert bridge.process is not None and bridge.process.poll() is None
        assert bridge.process.pid == pid_after_interrupt

        # 3. Returning a final text response (no tool_calls) re-arms idle shutdown cleanly.
        res_final = bridge.request("call", {"items": [], "mode": "final"}, timeout=5)
        assert res_final["output"]["content"] == "done"
        deadline = time.monotonic() + 1.5
        while bridge.process is not None and time.monotonic() < deadline:
            time.sleep(0.05)
        assert bridge.process is None
    finally:
        bridge.close()
