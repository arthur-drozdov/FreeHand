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
