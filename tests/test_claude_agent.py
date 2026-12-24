"""Fake Claude events only. The CLI and SDK are not needed to run these tests."""
import asyncio
import json
import os
import subprocess
import sys
from types import SimpleNamespace as NS

import pytest

from freehand import claude_bridge as worker, cli, session, ui
from freehand.runtime import agent, claude, copilot, providers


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
    # Mid-turn steer user message is split out of the tool result so it is sent via client.query() as a real user turn.
    steered = {**start, "items": rows + [{"role": "user", "content": "use opus"},
                                         {"role": "user", "content": "[harness] turn 1"}]}
    assert worker.continuation(start, output, steered) is None
    tool_out, user_msgs = worker.continuation_parts(start, output, steered)
    assert tool_out == "fresh\n[harness] turn 1"
    assert user_msgs == [{"role": "user", "content": "use opus"}]
    # Mid-turn image appended via transcript.json (inserted before output by load_transcript_if_edited) stays warm.
    img_user = {"role": "user", "content": [
        {"type": "text", "text": "[added by the agent] shot.jpg"},
        {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,aGVsbG8="}},
    ]}
    with_img = {**start, "items": start["items"] + [img_user, output, result,
                                                    {"role": "user", "content": "[harness] loaded"}]}
    blocks = worker.continuation(start, output, with_img)
    assert isinstance(blocks, list)
    assert blocks[0] == {"type": "text", "text": "fresh"}
    assert {"type": "image", "data": "aGVsbG8=", "mimeType": "image/jpeg"} in blocks
    for change in ({"model": "sonnet"}, {"effort": "low"}, {"prompt": "new"}, {"tools": []},
                   {"items": [{"role": "user", "content": "edited"}, output, result]},
                   {"items": rows + [{"role": "assistant", "content": "spliced"}]},
                   {"items": rows[:-1] + [{**result, "tool_call_id": "B"}]}):
        assert worker.continuation(start, output, {**following, **change}) is None


async def sdk_tool(tools, callback, block):
    event = {"tool_name": block.name, "tool_input": block.input, "tool_use_id": block.id}
    await tools.before_tool(event, block.id, {})
    return await callback(block.input)


@pytest.fixture
def tool_schema(monkeypatch):
    # The optional SDK supplies jsonschema. Keep the default offline suite SDK-free.
    class ValidationError(Exception):
        pass

    def validate(instance, schema):
        if set(instance) - schema["properties"].keys() and not schema["additionalProperties"]:
            raise ValidationError(str(instance))

    monkeypatch.setitem(sys.modules, "jsonschema", NS(validate=validate, ValidationError=ValidationError))


def test_invalid_tool_input_fails_before_handoff(monkeypatch, tool_schema):
    class Tool:
        name = "mcp__freehand__bash"
        id = "bad"
        input = {"command": "echo private command", "description": "unsupported in headless mode"}

    class Client:
        async def query(self, message):
            pass

        async def receive_response(self):
            yield NS(error=None, model="opus", usage={}, content=[Tool()])

    sdk = NS(AssistantMessage=NS, ToolUseBlock=Tool, TextBlock=str, types=NS(StreamEvent=dict))
    request = {"items": [{"role": "user", "content": "demo"}], "tools": agent.tool_specs(interactive=False)}
    tools = worker.Handoff()
    monkeypatch.setattr(tools, "handoff", lambda *a, **kw: pytest.fail("MCP will not deliver this callback"))
    with pytest.raises(worker.Problem, match="invalid arguments for bash") as caught:
        asyncio.run(worker.query(sdk, Client(), request, tools))
    assert caught.value.status == 400 and "private command" not in str(caught.value)


def test_handoff(monkeypatch, tool_schema):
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
    request = {"items": [{"role": "user", "content": "question"}], "tools": agent.tool_specs(interactive=False)}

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
            pending = asyncio.create_task(sdk_tool(tools, callback, Tool))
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


def test_midturn_steer_delivered_via_client_query_before_tool_result(monkeypatch, tool_schema):
    class Assistant(NS):
        error = None
        model = "opus"
        usage = {"input_tokens": 10}

    class Tool(NS):
        name = "mcp__freehand__bash"
        id = "tool"
        input = {"command": "echo hi"}

    class Text(NS):
        text = "got your user message"

    class Done(NS):
        is_error = False

    events, order = [], []
    sdk = NS(AssistantMessage=Assistant, ToolUseBlock=Tool, TextBlock=Text, ResultMessage=Done,
             types=NS(StreamEvent=type("Stream", (), {})), SdkMcpTool=lambda *args: args[-1])
    request = {"items": [{"role": "user", "content": "start"}], "tools": agent.tool_specs(interactive=False)}

    async def read():
        result = events[-1]["result"]
        call = result["output"]["tool_calls"][0]
        reply = providers.ClaudeAgent().tool_result(call["id"], "hi")
        return {**request, "items": request["items"] + [
            result["output"], reply,
            {"role": "user", "content": "please also do X"},
            {"role": "user", "content": "[harness] turn 2"},
        ]}

    class Client:
        async def query(self, message):
            order.append(("query", message))

        async def receive_response(self):
            pending = asyncio.create_task(sdk_tool(tools, callback, Tool))
            yield Assistant(content=[Tool()])
            tool_resp = await pending
            order.append(("tool_result", tool_resp["content"][0]["text"]))
            yield Assistant(content=[Text()])
            yield Done()

    tools = worker.Handoff()
    callback = tools.tool(sdk, request["tools"][0])
    monkeypatch.setattr(worker, "emit", lambda **data: events.append(data))
    monkeypatch.setattr(worker, "read", read)
    asyncio.run(worker.query(sdk, Client(), request, tools))
    assert order == [
        ("query", "start"),
        ("query", "please also do X"),
        ("tool_result", "hi\n[harness] turn 2"),
    ]


def test_attachments_and_replay():
    provider = providers.ClaudeAgent()
    item = provider.user([{"type": "input_text", "text": "what color?"},
                          {"type": "input_image", "image_url": "data:image/png;base64,aGVsbG8="}])

    async def collect():
        return [row async for row in worker.prompt([provider.note("history"), provider.note("more"), item])]

    blocks = asyncio.run(collect())[0]["message"]["content"]
    assert len(blocks) == 3  # consecutive text history items coalesce into one text block before image content
    assert blocks[-1] == {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": "aGVsbG8="}}
    assert "history" in blocks[0]["text"] and "more" in blocks[0]["text"] and blocks[-2]["text"] == "what color?"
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


def test_stream_block_start_emits_phase_status(monkeypatch):
    class Stream(NS):
        pass

    class Done(NS):
        is_error = False

    class Assistant(NS):
        error = None
        model = "opus"
        usage = {"input_tokens": 1}

    class Text(NS):
        text = "ok"

    sdk = NS(types=NS(StreamEvent=Stream), AssistantMessage=Assistant,
             ToolUseBlock=type("Tool", (), {}), TextBlock=Text, ResultMessage=Done)
    events = []
    monkeypatch.setattr(worker, "emit", lambda **ev: events.append(ev))

    class Client:
        async def query(self, msg):
            pass

        async def receive_response(self):
            yield Stream(event={"type": "content_block_start", "content_block": {"type": "thinking"}})
            yield Stream(event={"type": "content_block_delta", "delta": {"type": "thinking_delta", "thinking": "abc"}})
            yield Stream(event={"type": "content_block_start", "content_block": {"type": "tool_use", "name": "mcp__freehand__bash"}})
            yield Stream(event={"type": "content_block_start", "content_block": {"type": "text"}})
            yield Assistant(content=[Text()])
            yield Done()

    asyncio.run(worker.query(sdk, Client(), {"items": [{"role": "user", "content": "hi"}], "tools": []}, worker.Handoff()))
    status_events = [e for e in events if e.get("event") == "response.status"]
    assert status_events == [
        {"event": "response.status", "data": {"phase": "thinking"}},
        {"event": "response.status", "data": {"phase": "tool_args", "tool": "bash"}},
        {"event": "response.status", "data": {"phase": "writing"}},
    ]
    assert {"event": "response.generation.progress", "data": {"chars": 3}} in events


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
    if os.name != "nt":
        assert (log_path.stat().st_mode & 0o777) == 0o600


@pytest.mark.parametrize("bridge_cls,status,seconds", [(copilot.Bridge, 400, 60), (claude.Bridge, 502, 600)])
def test_provider_bridge_defaults(monkeypatch, bridge_cls, status, seconds):
    script = (
        'import json,sys\nsys.stdin.readline()\nprint(json.dumps({"result":{}}),flush=True)\n'
        'sys.stdin.readline()\nprint(json.dumps({"error":"adapter crashed"}),flush=True)\n'
    )
    bridge = bridge_cls()
    monkeypatch.setattr(bridge, "launch", lambda: (sys.executable, os.environ.copy()))
    monkeypatch.setattr(bridge, "module", "nonexistent")
    real_popen = subprocess.Popen
    monkeypatch.setattr(subprocess, "Popen", lambda cmd, **kw: real_popen([sys.executable, "-u", "-c", script], **kw))
    try:
        bridge.request("call", {})
        assert bridge.idle.interval == seconds
        with pytest.raises(copilot.CopilotError) as err:
            bridge.request("call", {})
        assert err.value.status == status and "adapter crashed" in str(err.value)
    finally:
        bridge.close()


def claude_session(root):
    cfg = session.new_config(root, interactive=True, overrides={"provider": "claude-agent"})
    (root / "config.json").write_text(json.dumps(cfg), encoding="utf-8")
    a = agent.Agent(root)
    a.load_config()
    a.provider = providers.ClaudeAgent()
    a.items = [a.provider.note("hello")]
    return a


@pytest.mark.parametrize("error,status,attempts", [
    ("billing_error", 402, 1), ("invalid_request", 400, 1), ("authentication_failed", 401, 1),
    ("rate_limit", 429, 1), ("server_error", 502, 5), ("overloaded", 503, 5),
])
@pytest.mark.parametrize("result_only", [False, True])
def test_sdk_errors_use_one_retry_budget(isolated_home, error, status, attempts, result_only):
    class Assistant(NS):
        pass

    class Result(NS):
        is_error = True
        errors = ["private request details"]

    sdk = NS(AssistantMessage=Assistant, ResultMessage=Result, types=NS(StreamEvent=dict))
    calls, waits = [], []

    class Client:
        async def query(self, message):
            calls.append(message)

        async def receive_response(self):
            yield Result(api_error_status=status) if result_only else Assistant(error=error)

    def request(operation, body, **kwargs):
        try:
            asyncio.run(worker.query(sdk, Client(), body, worker.Handoff()))
        except worker.Problem as exc:
            raise copilot.CopilotError(str(exc), exc.status) from None

    a = claude_session(isolated_home)
    a.provider.bridge = NS(request=request)
    a._sleep = waits.append
    with pytest.raises(agent.ModelError) as caught:
        a.call_model()
    assert (caught.value.status, len(calls), len(waits)) == (status, attempts, attempts - 1)
    assert "private request details" not in a.failure_text(caught.value)
    if status == 401:
        message = a.failure_text(caught.value)
        assert "claude auth login" in message and "api-key-env" not in message


def test_client_uses_verbatim_prompts(monkeypatch):
    class Client:
        def __init__(self, options):
            assert options.verbatim_prompts
            assert options.hooks["PreToolUse"][0].on_failure == "block"

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def get_server_info(self):
            return {"account": {"subscriptionType": "Claude Max", "apiProvider": "firstParty"}, "models": []}

    sdk = NS(ClaudeSDKClient=Client, ClaudeAgentOptions=NS, HookMatcher=NS,
             SdkMcpTool=lambda name, *args: NS(name=name), create_sdk_mcp_server=lambda **kwargs: NS())
    monkeypatch.setitem(sys.modules, "claude_agent_sdk", sdk)
    monkeypatch.setattr(worker.shutil, "which", lambda name: "claude")
    monkeypatch.setattr(subprocess, "run", lambda *a, **kw: NS(stdout="2.1.354 (Claude Code)"))
    asyncio.run(worker.run({"operation": "models", "tools": agent.tool_specs()}))


@pytest.mark.parametrize("version", ["2.1.247 (Claude Code)", "unknown"])
def test_require_cli_with_verbatim_prompts(monkeypatch, version):
    monkeypatch.setattr(subprocess, "run", lambda *a, **kw: NS(stdout=version))
    with pytest.raises(worker.Problem, match="2.1.248"):
        worker.check_version("claude")


def test_mismatched_hook_does_not_dispatch(monkeypatch):
    tools = worker.Handoff()
    events = []
    monkeypatch.setattr(worker, "emit", lambda **data: events.append(data))

    async def exercise():
        event = {"tool_name": "mcp__freehand__bash", "tool_use_id": "A", "tool_input": {"command": "date"}}
        call = {"id": "A", "function": {"name": "bash", "arguments": json.dumps({"command": "pwd"})}}
        pending = asyncio.create_task(tools.before_tool(event, "A", {}))
        with pytest.raises(worker.Problem, match="mismatch"):
            await tools.handoff({}, {"tool_calls": [call]}, {})
        with pytest.raises(worker.Problem):
            await pending

    asyncio.run(asyncio.wait_for(exercise(), 2))
    assert not events


def test_identical_tools_in_reverse_order(monkeypatch):
    request = {"items": [{"role": "user", "content": "go"}]}
    args = {"command": "date"}
    sdk = NS(SdkMcpTool=lambda *args: args[-1])
    tools = worker.Handoff()
    callback = tools.tool(sdk, agent.tool_specs()[0])
    events = []
    monkeypatch.setattr(worker, "emit", lambda **data: events.append(data))

    async def invoke(call_id):
        block = NS(name="mcp__freehand__bash", input=args, id=call_id)
        return (await sdk_tool(tools, callback, block))["content"][0]["text"]

    async def exercise():
        tasks = [asyncio.create_task(invoke(k)) for k in ("B", "A")]
        await asyncio.sleep(0)
        req = request
        for call_id in ("A", "B"):
            function = {"name": "bash", "arguments": json.dumps(args)}
            output = {"role": "assistant", "tool_calls": [{"id": call_id, "function": function}]}

            async def read():
                reply = providers.ClaudeAgent().tool_result(call_id, "result " + call_id)
                return {"items": req["items"] + [output, reply]}

            monkeypatch.setattr(worker, "read", read)
            req, resumed = await tools.handoff(req, output, {"output": output})
            assert resumed
        assert await asyncio.gather(*tasks) == ["result B", "result A"]
        assert len(events) == 2

    asyncio.run(asyncio.wait_for(exercise(), 2))


def test_interrupted_suffix_and_warm_query_interrupt(monkeypatch):
    prev = {"operation": "call", "model": "opus", "items": [{"role": "user", "content": "q"}]}
    nxt = {**prev, "items": prev["items"] + [
        {"role": "assistant", "content": "partial"},
        {"role": "user", "content": "[harness] interrupted"},
        {"role": "user", "content": "continue"},
    ]}
    assert worker.interrupted_suffix(prev, nxt) == nxt["items"][2:]
    assert worker.interrupted_suffix(prev, {**nxt, "model": "sonnet"}) == []
    assert worker.interrupted_suffix(prev, {**prev, "items": [{"role": "user", "content": "edited"}]}) == []

    class Done:
        is_error = True

    sdk = NS(types=NS(StreamEvent=type("StreamEvent", (), {})),
             AssistantMessage=type("AssistantMessage", (), {}),
             ResultMessage=Done, TextBlock=type("TextBlock", (), {}), ToolUseBlock=type("ToolUseBlock", (), {}))
    control = worker._Control()
    events = []
    client_interrupted = []

    class Client:
        async def query(self, msg):
            pass

        async def interrupt(self):
            client_interrupted.append(True)

        async def receive_response(self):
            control.trigger()
            await asyncio.sleep(0)
            yield Done()

    monkeypatch.setattr(worker, "emit", lambda **data: events.append(data))
    req, out = asyncio.run(worker.query(sdk, Client(), prev, worker.Handoff(), control=control))
    assert out is worker.INTERRUPTED and req == prev
    assert client_interrupted == [True] and events == [{"interrupted": True}]


def test_bridge_warm_interrupt_keeps_subprocess_alive(monkeypatch, isolated_home):
    script = (
        'import json,os,sys\n'
        'while line := sys.stdin.readline():\n'
        '    msg = json.loads(line)\n'
        '    if msg["operation"] == "call" and msg.get("items"):\n'
        '        print(json.dumps({"event": "response.status"}), flush=True)\n'
        '        nxt = json.loads(sys.stdin.readline())\n'
        '        if nxt["operation"] == "interrupt":\n'
        '            print(json.dumps({"interrupted": True}), flush=True)\n'
        '    elif msg["operation"] == "call" and msg.get("fail_interrupt"):\n'
        '        nxt = json.loads(sys.stdin.readline())\n'
        '        if nxt["operation"] == "interrupt":\n'
        '            print(json.dumps({"error": "cannot interrupt", "status": 499}), flush=True)\n'
        '    elif msg["operation"] == "call":\n'
        '        print(json.dumps({"result": {"pid": os.getpid()}}), flush=True)\n'
    )
    bridge = claude.Bridge()
    monkeypatch.setattr(bridge, "launch", lambda: (sys.executable, os.environ.copy()))
    real_popen = subprocess.Popen
    monkeypatch.setattr(subprocess, "Popen", lambda cmd, **kw: real_popen([sys.executable, "-u", "-c", script], **kw))

    class FakeCancel(BaseException):
        pass

    try:
        first = bridge.request("call", {})
        pid1 = first["pid"]
        a = claude_session(isolated_home)
        a.provider.bridge = bridge
        a._on_stream = lambda *args: a.cancel()
        with pytest.raises(agent.Cancelled):
            a.call_model()
        assert bridge.process is not None and bridge.process.poll() is None
        second = bridge.request("call", {})
        assert second["pid"] == pid1

        # If the bridge reports an error instead of acking the interrupt, fall back to closing cleanly.
        ticks = 0

        def cancel_after_one():
            nonlocal ticks
            ticks += 1
            if ticks >= 2:
                raise FakeCancel()

        with pytest.raises(FakeCancel):
            bridge.request("call", {"fail_interrupt": True}, check=cancel_after_one)
        assert bridge.process is None
    finally:
        bridge.close()


def test_queued_call_interrupted_before_read_is_dropped(monkeypatch):
    events = []
    monkeypatch.setattr(worker, "emit", lambda **data: events.append(data))

    async def exercise():
        worker._inbox = asyncio.Queue()
        worker._control = worker._Control()
        try:
            worker._control.received += 1
            worker._inbox.put_nowait((1, {"operation": "call", "id": "stale"}))
            worker._control.trigger()
            worker._control.received += 1
            worker._inbox.put_nowait((2, {"operation": "call", "id": "fresh"}))
            msg = await worker.read()
            assert msg == {"operation": "call", "id": "fresh"}
            assert worker._control.active_id == 2
        finally:
            worker._inbox = None
            worker._control = None

    asyncio.run(exercise())
    assert events == [{"interrupted": True}]
