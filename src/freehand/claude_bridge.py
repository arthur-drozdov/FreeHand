"""One Claude Code query can span several Freehand calls. No HTTP server or stored SDK session."""
from __future__ import annotations

import asyncio
import json
import shutil
import sys
import tempfile


class Problem(Exception):
    pass


def emit(**message):
    print(json.dumps(message), flush=True)


async def read():
    line = await asyncio.to_thread(sys.stdin.buffer.readline)
    return json.loads(line) if line else None


def subscription(info):
    account = (info or {}).get("account") or {}
    if (account.get("apiProvider") != "firstParty" or not account.get("subscriptionType")
            or account.get("apiKeySource")):
        raise Problem("Sign in to a Claude subscription with `claude auth login` before using Claude Agent.")


def prompt(items):
    # The CLI accepts a user prompt, not a Messages API history. Replay edits with explicit role boundaries.
    for item in items:
        if not isinstance(item.get("content") or "", str):
            raise Problem("Claude Agent currently supports text only. Remove attachments before switching.")
    if len(items) == 1 and items[0]["role"] == "user":
        return items[0]["content"]
    return "\n".join(json.dumps(item, ensure_ascii=False) for item in items)


def continuation(request, output, following):
    """Never resume past an edit, an intervening user message, a model change or an unmatched tool result."""
    if not following or any(request.get(k) != following.get(k) for k in ("operation", "model", "tools", "prompt",
                                                                       "effort")):
        return None
    history = request["items"] + [output]
    if following["items"][:len(history)] != history:
        return None
    tail = following["items"][len(history):]
    if not tail or tail[0].get("tool_call_id") != output["tool_calls"][0]["id"] or tail[0].get("role") != "tool":
        return None
    if any(row.get("role") != "user" or not isinstance(row.get("content"), str)
           or not row["content"].startswith("[harness]") for row in tail[1:]):
        return None
    return "\n".join(row["content"] for row in tail)


class Handoff:
    """The MCP callback cannot execute anything. Only Freehand can supply the result."""

    def __init__(self):
        self.pending = asyncio.Queue()

    def tool(self, sdk, spec):
        async def wait(args):
            future = asyncio.get_running_loop().create_future()
            await self.pending.put((spec["name"], args, future))
            value = await future
            return {"content": [{"type": "text", "text": value}]}
        return sdk.SdkMcpTool(spec["name"], spec["description"], spec["parameters"], wait)

    async def handoff(self, request, output):
        call = output["tool_calls"][0]["function"]
        name, args, future = await asyncio.wait_for(self.pending.get(), 20)
        if name != call["name"] or json.loads(call["arguments"]) != args:
            raise Problem("Unexpected Claude tool order; no command executed.")
        following = await read()
        result = continuation(request, output, following)
        if result is not None:
            future.set_result(result)
        return following, result is not None


async def query(sdk, client, request, tools):
    await client.query(prompt(request["items"]))
    text, usage, model = "", {}, None
    async for event in client.receive_response():
        if isinstance(event, sdk.types.StreamEvent):
            delta = event.event.get("delta") or {}
            if delta.get("type") == "text_delta":
                emit(event="response.output_text.delta", data={"delta": delta["text"]})
        elif isinstance(event, sdk.AssistantMessage):
            if event.error:
                raise Problem(f"Claude Code returned {event.error}.")
            model = event.model
            usage = event.usage or usage
            for block in event.content:
                if isinstance(block, sdk.TextBlock):
                    text += block.text
                elif isinstance(block, sdk.ToolUseBlock):
                    name = block.name.removeprefix("mcp__freehand__")
                    if block.name == name or name not in [spec["name"] for spec in request["tools"]]:
                        raise Problem("Claude requested an unavailable tool.")
                    call = {"id": block.id, "type": "function", "function": {
                        "name": name, "arguments": json.dumps(block.input)}}
                    output = {"role": "assistant", "content": text, "tool_calls": [call]}
                    emit(result={"output": output, "usage": usage, "model": model, "status": "completed"})
                    request, resumed = await tools.handoff(request, output)
                    if not resumed:
                        return request
                    text, usage = "", {}
        elif isinstance(event, sdk.ResultMessage):
            if event.is_error or not text:
                raise Problem("Claude Code ended without an answer. Check the model and subscription in Claude Code.")
            emit(result={"output": {"role": "assistant", "content": text}, "model": model,
                         "usage": usage or event.usage, "status": "completed"})
            return None
    raise Problem("Claude Code stopped before completing the turn.")


async def run(request):
    import claude_agent_sdk as sdk

    cli = shutil.which("claude")
    if not cli:
        raise Problem("Install Claude Code first.")
    while request:
        handoff = Handoff()
        tools = [handoff.tool(sdk, t) for t in request.get("tools", [])]
        servers = {"freehand": sdk.create_sdk_mcp_server(name="freehand", tools=tools)} if tools else {}
        with tempfile.TemporaryDirectory() as cwd:
            options = sdk.ClaudeAgentOptions(
                cli_path=cli, cwd=cwd, tools=[], setting_sources=[], strict_mcp_config=True, mcp_servers=servers,
                allowed_tools=[f"mcp__freehand__{tool.name}" for tool in tools], system_prompt=request.get("prompt"),
                model=request.get("model"), effort=request.get("effort"), include_partial_messages=True,
                extra_args={"no-session-persistence": None})
            async with sdk.ClaudeSDKClient(options=options) as client:
                info = await client.get_server_info()
                subscription(info)
                if request["operation"] == "models":
                    emit(result=list(dict.fromkeys(m.get("resolvedModel") or m["value"] for m in info["models"])))
                    return
                request = await query(sdk, client, request, handoff)


if __name__ == "__main__":
    while line := sys.stdin.buffer.readline():
        try:
            asyncio.run(run(json.loads(line)))
        except Problem as exc:
            emit(error=str(exc))
        except Exception:
            # SDK exceptions can include request content or process output.
            emit(error="Claude Agent SDK failed. Check the CLI version, sign-in and model.")
