"""Fake Claude events only. The CLI and SDK are not needed to run these tests."""
import asyncio
import json
from types import SimpleNamespace as NS

import pytest

from freehand import claude_bridge as worker, cli, session, ui
from freehand.runtime import agent, claude, providers


def test_subscription_only(monkeypatch):
    worker.subscription({"account": {"subscriptionType": "Claude Max", "apiProvider": "firstParty"}})
    for info in (None, {}, {"apiProvider": "firstParty"}, {"subscriptionType": "Claude Max"},
                 {"subscriptionType": "Claude Max", "apiProvider": "firstParty", "apiKeySource": "user"}):
        with pytest.raises(worker.Problem):
            worker.subscription({"account": info})
    monkeypatch.setattr(claude, "problem", lambda cfg: None)
    for key in ("ANTHROPIC_BASE_URL", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_VERTEX"):
        monkeypatch.setenv(key, "unused")
        assert key not in claude.Bridge().launch()[1]


@pytest.mark.parametrize("field", ["api_base", "api_key_env", "gateway", "auth", "request_extra", "max_output_tokens"])
def test_no_overrides(field):
    with pytest.raises(providers.HTTPStatusError):
        providers.ClaudeAgent().send(NS(cfg={field: "custom"}), None, "claude-agent")


def test_models_and_switch(monkeypatch, capsys, isolated_home):
    monkeypatch.setattr(claude, "models", lambda: ["opus"])
    assert cli.main(["models", "--provider", "claude-agent"]) == 0
    assert capsys.readouterr().out.strip() == "opus"
    cfg = session.new_config(isolated_home, interactive=True, overrides={"provider": "claude-agent"})
    assert ui._fetch_models(cfg) == ["opus"]
    assert claude.valid(cfg) and cfg["model"] == "opus"
    p = providers.get("claude-agent")
    assert agent.Agent.credentials(NS(provider=p)) == (None, "claude-agent")
    items = [p.note("remember me"), {"role": "assistant", "content": "answer"}]
    for other in (providers.RESPONSES, providers.ANTHROPIC, providers.CHAT):
        assert "remember me" in str(providers.convert(providers.convert(items, p.name, other), other, p.name))
    with pytest.raises(worker.Problem):
        worker.prompt([{"role": "user", "content": [{"type": "image_url"}]}])


def test_matching_prefix_only():
    start = {"items": [{"role": "user", "content": "q"}], "model": "opus"}
    output = {"role": "assistant", "tool_calls": [{"id": "A"}]}
    result = {"role": "tool", "tool_call_id": "A", "content": "fresh"}
    rows = start["items"] + [output, result]
    following = {**start, "items": rows + [{"role": "user", "content": "[harness] turn 1"}]}
    assert worker.continuation(start, output, following) == "fresh\n[harness] turn 1"
    for change in ({"model": "sonnet"}, {"effort": "low"}, {"prompt": "new"}, {"tools": []},
                   {"items": [{"role": "user", "content": "edited"}, output, result]},
                   {"items": rows + [{"role": "user", "content": "interrupt"}]},
                   {"items": rows[:-1] + [{**result, "tool_call_id": "B"}]}):
        assert worker.continuation(start, output, {**following, **change}) is None


def test_handoff(monkeypatch):
    class Assistant(NS):
        error = None
        model = "opus"
        usage = {"input_tokens": 2, "cache_read_input_tokens": 30, "cache_creation_input_tokens": 3}

    class Tool(NS):
        name = "mcp__freehand__bash"
        id = "tool"
        input = {"command": "printf ok"}

    class Text(NS):
        text = "answer"

    class Done(NS):
        is_error = False

    events = []
    sdk = NS(AssistantMessage=Assistant, ToolUseBlock=Tool, TextBlock=Text, ResultMessage=Done,
             types=NS(StreamEvent=type("Stream", (), {})), SdkMcpTool=lambda *args: args[-1])
    request = {"items": [{"role": "user", "content": "question"}], "tools": agent.tool_specs()}

    async def read():
        result = events[-1]["result"]
        assert providers.Anthropic.usage(result)["input_tokens"] == 35
        call = result["output"]["tool_calls"][0]
        assert json.loads(call["function"]["arguments"]) == Tool.input
        reply = providers.ClaudeAgent().tool_result(call["id"], "fresh result")
        return {**request, "items": request["items"] + [result["output"], reply]}

    class Client:
        async def query(self, message):
            assert message == "question"

        async def receive_response(self):
            pending = asyncio.create_task(callback(Tool.input))
            yield Assistant(content=[Tool()])
            assert (await pending)["content"][0]["text"] == "fresh result"
            yield Assistant(content=[Text()])
            yield Done()

    tools = worker.Handoff()
    callback = tools.tool(sdk, request["tools"][0])
    monkeypatch.setattr(worker, "emit", lambda **data: events.append(data))
    monkeypatch.setattr(worker, "read", read)
    asyncio.run(worker.query(sdk, Client(), request, tools))
    assert len(events) == 2 and events[-1]["result"]["output"]["content"] == "answer"


def test_attachments_and_replay():
    provider = providers.ClaudeAgent()
    item = provider.user([{"type": "input_text", "text": "what color?"},
                          {"type": "input_image", "image_url": "data:image/png;base64,aGVsbG8="}])

    async def collect():
        return [row async for row in worker.prompt([provider.note("history"), item])]

    blocks = asyncio.run(collect())[0]["message"]["content"]
    assert blocks[-1] == {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": "aGVsbG8="}}
    assert "history" in blocks[0]["text"] and blocks[-2]["text"] == "what color?"
    for url in ("https://example.invalid/image", "file:///tmp/private", "data:image/png;base64,!not-base64"):
        with pytest.raises(worker.Problem):
            worker.prompt([provider.user([{"type": "input_image", "image_url": url}])])


def test_followup_reuses_only_exact_history():
    first = {"items": [{"role": "user", "content": "question"}], "max_output_tokens": 4096}
    answer = {"role": "assistant", "content": "answer"}
    new = {"role": "user", "content": "follow up"}
    following = {**first, "items": first["items"] + [answer, new]}
    assert worker.suffix(first, answer, following) == [new]
    assert not worker.suffix(first, answer, {**following, "max_output_tokens": 8192})
    assert not worker.suffix(first, answer, {**following, "items": [new, answer, new]})


def test_parallel_blocks_count_one_prompt_without_losing_context():
    tracker = worker.Usage()
    usage = {"input_tokens": 12, "cache_read_input_tokens": 123, "output_tokens": 7}
    first = tracker.response({}, "opus", usage, "m1")
    second = tracker.response({}, "opus", {**usage, "output_tokens": 13}, "m1")
    third = tracker.response({}, "opus", usage, "m2")
    assert providers.Anthropic.usage(first)["input_tokens"] == providers.Anthropic.usage(third)["input_tokens"] == 135
    assert providers.Anthropic.usage(second)["input_tokens"] == 0
    assert second["_provider_context_tokens"] == 135 and second["usage"]["output_tokens"] == 6


def test_login_and_discovery(monkeypatch, isolated_home):
    class Bridge:
        def request(self, operation, timeout):
            assert operation == "models"
            return [{"slug": "test-model", "alias": "test", "efforts": ["high", "low"]}]

        def close(self):
            pass

    monkeypatch.setattr(claude, "Bridge", Bridge)
    monkeypatch.setattr(claude, "_efforts", {})
    assert cli.main(["login", "claude-agent", "--key-env", "CUSTOM"]) == 2
    assert cli.main(["login", "claude-agent", "--default"]) == 0
    assert session.read_settings()["provider"] == "claude-agent"
    assert not (isolated_home / "auth.json").exists()
    assert claude.efforts("test-model") == claude.efforts("test") == ["low", "high"]


def test_compaction_request_preserves_cap_and_disables_tools(monkeypatch):
    from freehand.runtime import compaction
    provider = providers.ClaudeAgent()
    fake = NS(cfg={"model": "opus", "max_output_tokens": 4096}, sending=lambda *args: None,
              _on_stream=lambda *args: None, _check_cancel=lambda: None)
    request = compaction.SummaryRequest(fake)
    request.items = [provider.note("summarize")]

    def check(operation, body, **kwargs):
        assert not body["tools"] and body["max_output_tokens"] == 4096
        return {"usage": {"input_tokens": 5}}

    provider.bridge = NS(request=check)
    assert provider.send(request, None, "claude-agent")["usage"]["input_tokens"] == 5


def test_activity_forwards_counts_only(monkeypatch):
    events = []
    monkeypatch.setattr(worker, "emit", lambda **event: events.append(event))
    worker.stream({"type": "thinking_delta", "thinking": "private"})
    worker.stream({"type": "input_json_delta", "partial_json": "partial"})
    assert events == [{"event": "response.generation.progress", "data": {"chars": 7}}] * 2


def test_log_exception_omits_message_and_uses_private_mode(monkeypatch, isolated_home):
    monkeypatch.setenv("FREEHAND_HOME", str(isolated_home))

    class FakeProcessError(Exception):
        exit_code = 137

    try:
        raise FakeProcessError("SECRET_PROMPT_CONTENT")
    except FakeProcessError as exc:
        worker.log_exception(exc)

    log_path = isolated_home / "claude-bridge.log"
    text = log_path.read_text(encoding="utf-8")
    assert "FakeProcessError" in text and "exit_code=137" in text
    assert "SECRET_PROMPT_CONTENT" not in text
    assert (log_path.stat().st_mode & 0o777) == 0o600


def test_bridge_error_without_status_defaults_to_502(monkeypatch):
    import subprocess
    import sys
    from freehand.runtime import copilot

    script = 'import json,sys\nsys.stdin.readline()\nprint(json.dumps({"error":"adapter crashed"}),flush=True)\n'
    bridge = copilot.Bridge()
    monkeypatch.setattr(bridge, "launch", lambda: (sys.executable, {}))
    monkeypatch.setattr(bridge, "module", "nonexistent")
    real_popen = subprocess.Popen
    monkeypatch.setattr(subprocess, "Popen", lambda cmd, **kw: real_popen([sys.executable, "-u", "-c", script], **kw))
    with pytest.raises(copilot.CopilotError) as err:
        bridge.request("call", {})
    assert err.value.status == 502 and "adapter crashed" in str(err.value)


def test_transient_bridge_errors_request_retry(monkeypatch):
    from freehand.runtime import copilot

    provider = providers.ClaudeAgent()
    fake = NS(cfg={"model": "opus"}, prompt="p", items=[], tools=[], sending=lambda *a: None,
              _on_stream=lambda *a: None, _check_cancel=lambda: None)
    for status, expect_retry in [(502, True), (503, True), (504, True), (400, False), (401, False)]:
        def fail(*args, _status=status, **kwargs):
            raise copilot.CopilotError("boom", _status)
        provider.bridge = NS(request=fail)
        with pytest.raises(providers.HTTPStatusError) as err:
            provider.send(fake, None, "claude-agent")
        assert err.value.status == status
        assert (err.value.retry_after is not None) is expect_retry
