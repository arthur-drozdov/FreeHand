"""One Claude Code query can span several Freehand calls. No HTTP server or stored SDK session."""
from __future__ import annotations

import asyncio
import base64
import json
import os
import shutil
import sys
import tempfile
import time
import traceback
from pathlib import Path


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def log_exception(exc):
    """Record exception class, exit code and frame locations without request/prompt content."""
    try:
        home = Path(os.environ.get("FREEHAND_HOME") or (Path.home() / ".freehand"))
        home.mkdir(parents=True, exist_ok=True)
        frames = [f"{Path(f.filename).name}:{f.lineno} in {f.name}" for f in traceback.extract_tb(exc.__traceback__)[-8:]]
        exit_code = getattr(exc, "exit_code", None)
        entry = (f"{time.strftime('%Y-%m-%d %H:%M:%S')} {type(exc).__name__}"
                 + (f" exit_code={exit_code}" if exit_code is not None else "")
                 + f" | {' -> '.join(frames)}\n")
        log_path = home / "claude-bridge.log"
        fd = os.open(str(log_path), os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        with os.fdopen(fd, "a", encoding="utf-8") as f:
            f.write(entry)
    except OSError:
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
    # Claude Code accepts a single user message. Keep history labels on replay, never stringify pixels.
    parts = []
    for item in items:
        content = item.get("content")
        if not isinstance(content, list):
            if len(items) == 1 and item["role"] == "user" and isinstance(content, str):
                return content
            parts.append({"type": "text", "text": json.dumps(item, ensure_ascii=False) + "\n"})
            continue
        if item.get("role") != "user":
            raise Problem("Only user messages can contain images.")
        if len(items) > 1:
            parts.append({"type": "text", "text": "user:\n"})
        for part in content:
            if part.get("type") == "text":
                parts.append({"type": "text", "text": part["text"]})
                continue
            url = part.get("image_url") or {}
            data = url.get("url", "") if isinstance(url, dict) else url
            header, _, encoded = data.partition(";base64,")
            if (part.get("type") != "image_url" or not encoded or header not in
                    ("data:image/png", "data:image/jpeg", "data:image/webp", "data:image/gif")):
                raise Problem("Claude Agent needs inline PNG, JPEG, WebP or GIF images, not links.")
            try:
                base64.b64decode(encoded, validate=True)
            except ValueError:
                raise Problem("Invalid inline image encoding.") from None
            parts.append({"type": "image", "source": {"type": "base64", "media_type": header[5:], "data": encoded}})
    if all(p["type"] == "text" for p in parts):
        return "".join(p["text"] for p in parts)

    async def message():
        yield {"type": "user", "message": {"role": "user", "content": parts}, "parent_tool_use_id": None}
    return message()


def suffix(request, output, following):
    keys = ("operation", "model", "tools", "prompt", "effort", "max_output_tokens")
    if not following or any(request.get(k) != following.get(k) for k in keys):
        return []
    history = request["items"] + [output]
    return following["items"][len(history):] if following["items"][:len(history)] == history else []


def continuation(request, output, following):
    """Never resume past an edit, an intervening user message, a model change or an unmatched tool result."""
    tail = suffix(request, output, following)
    if not tail or tail[0].get("tool_call_id") != output["tool_calls"][0]["id"] or tail[0].get("role") != "tool":
        return None
    if any(row.get("role") != "user" or not isinstance(row.get("content"), str)
           or not row["content"].startswith("[harness]") for row in tail[1:]):
        return None
    return "\n".join(row["content"] for row in tail)


class Usage:
    """A single model message can deliver several tool blocks with the same cumulative counts."""

    def __init__(self):
        self.message_id = None
        self.previous = {}

    def response(self, output, model, usage, message_id):
        previous = self.previous if message_id and message_id == self.message_id else {}
        counts = {key: int(usage.get(key) or 0) for key in ("input_tokens", "cache_read_input_tokens",
                                                          "cache_creation_input_tokens", "output_tokens")}
        self.message_id = message_id
        self.previous = {k: max(v, previous.get(k, 0)) for k, v in counts.items()}
        delta = {k: v - previous.get(k, 0) for k, v in self.previous.items()}
        context = sum(v for k, v in self.previous.items() if k != "output_tokens")
        return {"output": output, "usage": delta, "model": model, "status": "completed",
                "_provider_context_tokens": context}


class Handoff:
    """The MCP callback cannot execute anything. Only Freehand can supply the result."""

    def __init__(self):
        self.pending = asyncio.Queue()
        self.waiting = []

    def tool(self, sdk, spec):
        async def wait(args):
            future = asyncio.get_running_loop().create_future()
            await self.pending.put((spec["name"], args, future))
            value = await future
            return {"content": [{"type": "text", "text": value}]}
        return sdk.SdkMcpTool(spec["name"], spec["description"], spec["parameters"], wait)

    async def handoff(self, request, output, response):
        call = output["tool_calls"][0]["function"]
        expected = (call["name"], json.loads(call["arguments"]))
        while True:
            for index, pending in enumerate(self.waiting):
                if pending[:2] == expected:
                    _, _, future = self.waiting.pop(index)
                    break
            else:
                self.waiting.append(await asyncio.wait_for(self.pending.get(), 60))
                continue
            break
        emit(result=response)
        following = await read()
        result = continuation(request, output, following)
        if result is not None:
            future.set_result(result)
        else:
            future.cancel()
        return following, result is not None


def stream(delta):
    kind = delta.get("type")
    if kind == "text_delta":
        emit(event="response.output_text.delta", data={"delta": delta["text"]})
    elif kind in ("thinking_delta", "input_json_delta"):
        # Report activity without passing hidden reasoning or partial tool arguments to the UI or logs.
        key = "thinking" if kind == "thinking_delta" else "partial_json"
        emit(event="response.generation.progress", data={"chars": len(delta.get(key, ""))})


async def query(sdk, client, request, tools, items=None):
    await client.query(prompt(items or request["items"]))
    text, usage, model = "", {}, None
    tracker, message_id = Usage(), None
    async for event in client.receive_response():
        if isinstance(event, sdk.types.StreamEvent):
            stream(event.event.get("delta") or {})
        elif isinstance(event, sdk.AssistantMessage):
            if event.error:
                err_name = str(event.error)
                status = (429 if "rate_limit" in err_name else 503 if "overload" in err_name
                          else 401 if "auth" in err_name else 502)
                raise Problem(f"Claude Code returned {err_name}.", status=status)
            model = event.model
            message_id = getattr(event, "message_id", None)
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
                    response = tracker.response(output, model, usage, message_id)
                    request, resumed = await tools.handoff(request, output, response)
                    if not resumed:
                        return request, None
                    text = ""
        elif isinstance(event, sdk.ResultMessage):
            if event.is_error or not text:
                raise Problem("Claude Code ended without an answer. Check the model and subscription in Claude Code.")
            output = {"role": "assistant", "content": text}
            emit(result=tracker.response(output, model, usage or event.usage or {}, message_id))
            return request, output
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
                max_buffer_size=16 * 1024 * 1024,
                env=({"CLAUDE_CODE_MAX_OUTPUT_TOKENS": str(request["max_output_tokens"])}
                     if request.get("max_output_tokens") else {}), extra_args={"no-session-persistence": None})
            async with sdk.ClaudeSDKClient(options=options) as client:
                info = await client.get_server_info()
                subscription(info)
                if request["operation"] == "models":
                    emit(result=[{"slug": m.get("resolvedModel") or m["value"], "alias": m["value"],
                                  "efforts": m.get("supportedEffortLevels")} for m in info["models"]])
                    return
                items = None
                while request:
                    previous, output = await query(sdk, client, request, handoff, items)
                    if output is None:
                        request = previous  # Interrupted tool: rebuild from the edited transcript.
                        break
                    request = await read()
                    items = suffix(previous, output, request)
                    if not items or any(row.get("role") != "user" for row in items):
                        break


if __name__ == "__main__":
    while line := sys.stdin.buffer.readline():
        try:
            asyncio.run(run(json.loads(line)))
        except Problem as exc:
            emit(error=str(exc), status=exc.status)
        except asyncio.TimeoutError as exc:
            log_exception(exc)
            emit(error="Claude Agent SDK timed out waiting for tool handoff; see ~/.freehand/claude-bridge.log.", status=504)
        except Exception as exc:
            # SDK exceptions can include request content or process output; log type & frames only.
            log_exception(exc)
            exit_code = getattr(exc, "exit_code", None)
            detail = f"{type(exc).__name__}, exit {exit_code}" if exit_code is not None else type(exc).__name__
            emit(error=f"Claude Agent SDK failed ({detail}); see ~/.freehand/claude-bridge.log.", status=502)
