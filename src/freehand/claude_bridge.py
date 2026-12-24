"""One Claude Code query can span several Freehand calls. No HTTP server or stored SDK session."""
from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from pathlib import Path


INTERRUPTED = object()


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


class _Control:
    """Coordinate live client interrupts sent over stdin without killing the warm CLI subprocess."""

    def __init__(self):
        self.client = None
        self.in_connect = False
        self.in_query = False
        self.in_handoff = False
        self.waiting_read = False
        self.received = 0
        self.active_id = 0
        self.cancel_up_to = 0
        self.interrupted = asyncio.Event()

    async def _send_interrupt(self, client):
        try:
            await client.interrupt()
        except Exception:
            pass

    def trigger(self):
        self.cancel_up_to = self.received
        if self.active_id < self.received:
            return  # Call has not left read() yet; read() will drop it and emit(interrupted=True).
        if self.in_query and not self.in_handoff and self.client is not None:
            self.interrupted.set()
            asyncio.create_task(self._send_interrupt(self.client))
        elif self.in_handoff:
            emit(error="Interrupted during tool handoff.", status=499)
        elif self.waiting_read:
            emit(interrupted=True)
        else:
            self.interrupted.set()


_inbox: asyncio.Queue | None = None
_control: _Control | None = None


def emit(**message):
    print(json.dumps(message), flush=True)


async def read():
    if _inbox is None:
        line = await asyncio.to_thread(sys.stdin.buffer.readline)
        return json.loads(line) if line else None
    while True:
        _control.waiting_read = True
        try:
            item = await _inbox.get()
        finally:
            _control.waiting_read = False
        if item is None:
            return None
        msg_id, msg = item
        if msg_id <= _control.cancel_up_to:
            emit(interrupted=True)
            continue
        _control.active_id = msg_id
        return msg


def check_version(cli):
    # Older CLIs silently interpret Freehand's composed history even with verbatim_prompts enabled.
    try:
        version = subprocess.run([cli, "--version"], capture_output=True, text=True, stdin=subprocess.DEVNULL,
                                 timeout=5, check=True).stdout
    except (OSError, subprocess.SubprocessError, UnicodeError):
        raise Problem("Could not check Claude Code. Verify that `claude --version` works.") from None
    match = re.search(r"\b(\d+)\.(\d+)\.(\d+)\b", version)
    if not match or tuple(map(int, match.groups())) < (2, 1, 248):
        raise Problem("Update Claude Code to 2.1.248 or later to preserve Freehand prompts verbatim.")


def subscription(info):
    account = (info or {}).get("account") or {}
    if (account.get("apiProvider") != "firstParty" or not account.get("subscriptionType")
            or account.get("apiKeySource")):
        raise Problem("Sign in to a Claude subscription with `claude auth login` before using Claude Agent.")


def _image_part(part):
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
    return header[5:], encoded


def prompt(items):
    # Claude Code accepts a single user message. Keep history labels on replay, never stringify pixels.
    parts = []
    for item in items:
        content = item.get("content")
        if not isinstance(content, list):
            if len(items) == 1 and item["role"] == "user" and isinstance(content, str):
                return content
            line = json.dumps(item, ensure_ascii=False) + "\n"
            if parts and parts[-1]["type"] == "text":
                parts[-1]["text"] += line
            else:
                parts.append({"type": "text", "text": line})
            continue
        if item.get("role") != "user":
            raise Problem("Only user messages can contain images.")
        if len(items) > 1:
            if parts and parts[-1]["type"] == "text":
                parts[-1]["text"] += "user:\n"
            else:
                parts.append({"type": "text", "text": "user:\n"})
        for part in content:
            if part.get("type") == "text":
                parts.append({"type": "text", "text": part["text"]})
                continue
            media_type, encoded = _image_part(part)
            parts.append({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": encoded}})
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


def interrupted_suffix(previous, following):
    """Items to send on the same live ClaudeSDKClient after an interrupted model call."""
    keys = ("operation", "model", "tools", "prompt", "effort", "max_output_tokens")
    if not following or any(previous.get(k) != following.get(k) for k in keys):
        return []
    base = previous["items"]
    items = following["items"]
    if items[:len(base)] != base:
        return []
    extra = items[len(base):]
    if extra and extra[0].get("role") == "assistant" and not extra[0].get("tool_calls"):
        extra = extra[1:]
    if not extra or any(row.get("role") != "user" for row in extra):
        return []
    return extra


def _is_harness_note(row):
    content = row.get("content")
    return row.get("role") == "user" and isinstance(content, str) and content.startswith("[harness]")


def _tool_blocks(rows):
    """Convert tool output plus agent-viewed images and harness notes into MCP content blocks (or plain str)."""
    blocks = []
    has_image = False
    for row in rows:
        content = row.get("content")
        if isinstance(content, str):
            blocks.append({"type": "text", "text": content})
        elif isinstance(content, list):
            for part in content:
                if part.get("type") == "text":
                    blocks.append({"type": "text", "text": part["text"]})
                else:
                    media_type, encoded = _image_part(part)
                    has_image = True
                    blocks.append({"type": "image", "data": encoded, "mimeType": media_type})
        else:
            return None
    if not has_image:
        return "\n".join(b["text"] for b in blocks)
    return blocks


def continuation_parts(request, output, following):
    """Split a matching mid-turn follow-up into (mcp_tool_result, human_user_messages).

    Human mid-turn messages must never be embedded inside the tool result, or the model will rightly treat
    them as untrusted command output (prompt injection). Instead they are delivered via client.query() as
    real role="user" messages right before the MCP tool result resolves.
    """
    keys = ("operation", "model", "tools", "prompt", "effort", "max_output_tokens")
    if not following or any(request.get(k) != following.get(k) for k in keys):
        return None
    base = request["items"]
    items = following["items"]
    if items[:len(base)] != base:
        return None
    after = items[len(base):]
    out_idx = next((i for i, row in enumerate(after) if row == output), None)
    if out_idx is None:
        return None
    added_before = after[:out_idx]
    if any(row.get("role") != "user" for row in added_before):
        return None
    tail = after[out_idx + 1:]
    if not tail or tail[0].get("tool_call_id") != output["tool_calls"][0]["id"] or tail[0].get("role") != "tool":
        return None
    if any(row.get("role") != "user" for row in tail[1:]):
        return None
    harness_notes = [row for row in tail[1:] if _is_harness_note(row)]
    user_msgs = [row for row in tail[1:] if not _is_harness_note(row)]
    tool_result = _tool_blocks([tail[0], *added_before, *harness_notes])
    if tool_result is None:
        return None
    return tool_result, user_msgs


def continuation(request, output, following):
    """Reuse the live ClaudeSDKClient when only the tool result, viewed images, or harness notes were added."""
    parts = continuation_parts(request, output, following)
    if parts is None:
        return None
    tool_result, user_msgs = parts
    return tool_result if not user_msgs else None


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
        self.turns = {}
        self.admitted = None

    def turn(self, call_id):
        if not call_id:
            raise Problem("Claude Code omitted a tool call ID.")
        if call_id not in self.turns:
            self.turns[call_id] = asyncio.get_running_loop().create_future()
        return self.turns[call_id]

    async def before_tool(self, event, tool_use_id, context):
        # Only PreToolUse carries an ID. Release one matching callback at a time, even for identical inputs.
        call_id = event.get("tool_use_id") or tool_use_id
        turn = await self.turn(call_id)
        if turn is None or turn[2].done() or self.admitted is not None:
            raise Problem("Claude Code tool request is no longer active.")
        if turn[:2] != (event["tool_name"], event["tool_input"]):
            turn[2].set_exception(Problem("Claude Code tool input mismatch."))
            raise Problem("Claude Code tool input mismatch.")
        self.admitted = turn
        return {}

    def tool(self, sdk, spec, control=None):
        async def wait(args):
            if control and control.interrupted.is_set():
                return {"content": [{"type": "text", "text": "[interrupted by the user]"}], "is_error": True}
            if not self.admitted or self.admitted[:2] != ("mcp__freehand__" + spec["name"], args):
                raise Problem("Claude Code sent an unexpected tool callback.")
            _, _, ready = self.admitted
            self.admitted = None
            future = asyncio.get_running_loop().create_future()
            ready.set_result(future)
            value = await future
            blocks = value if isinstance(value, list) else [{"type": "text", "text": str(value)}]
            return {"content": blocks}
        return sdk.SdkMcpTool(spec["name"], spec["description"], spec["parameters"], wait)

    def abort(self):
        self.admitted = None
        for turn in self.turns.values():
            if not turn.done():
                turn.set_result(None)
        self.turns.clear()

    async def handoff(self, request, output, response, client=None, control=None):
        call = output["tool_calls"][0]
        ready = asyncio.get_running_loop().create_future()
        fn = call["function"]
        self.turn(call["id"]).set_result(("mcp__freehand__" + fn["name"], json.loads(fn["arguments"]), ready))
        interrupt = asyncio.create_task(control.interrupted.wait()) if control else None
        try:
            done, _ = await asyncio.wait({ready, interrupt} if interrupt else {ready}, timeout=60,
                                         return_when=asyncio.FIRST_COMPLETED)
            if control and control.interrupted.is_set():
                if ready.done() and not ready.exception():
                    ready.result().cancel()
                self.abort()
                return request, False
            if not done:
                raise Problem("Claude Code did not deliver the expected tool callback.")
            future = ready.result()
        finally:
            if interrupt:
                interrupt.cancel()
            self.turns.pop(call["id"], None)
            self.admitted = None
            ready.cancel()
        emit(result=response)
        if control is not None:
            control.in_handoff = True
        try:
            following = await read()
        finally:
            if control is not None:
                control.in_handoff = False
        parts = continuation_parts(request, output, following)
        if parts is None:
            future.cancel()
            return following, False
        result, user_msgs = parts
        if user_msgs:
            if client is None:
                future.cancel()
                return following, False
            # Deliver mid-turn human messages as authentic role="user" messages on stdin before the MCP
            # tool result resolves so Claude Code queues them with user trust rather than tool output trust.
            prepared = [prompt([msg]) for msg in user_msgs]
            for payload in prepared:
                await client.query(payload)
        future.set_result(result)
        return following, True


def stream(delta):
    kind = delta.get("type")
    if kind == "text_delta":
        emit(event="response.output_text.delta", data={"delta": delta["text"]})
    elif kind in ("thinking_delta", "input_json_delta"):
        # Report activity without passing hidden reasoning or partial tool arguments to the UI or logs.
        key = "thinking" if kind == "thinking_delta" else "partial_json"
        emit(event="response.generation.progress", data={"chars": len(delta.get(key, ""))})


def checked_tool_name(block, specs):
    # The SDK validates inputs before dispatch. A rejected call will never reach our MCP callback.
    import jsonschema

    name = block.name.removeprefix("mcp__freehand__")
    spec = next((s for s in specs if s["name"] == name), None)
    if block.name == name or spec is None:
        raise Problem("Claude requested an unavailable tool.")
    try:
        jsonschema.validate(instance=block.input, schema=spec["parameters"])
    except jsonschema.ValidationError:
        raise Problem(f"Claude supplied invalid arguments for {name}. Nothing was run for this call.") from None
    return name


async def query(sdk, client, request, tools, items=None, control=None):
    if control is not None:
        control.client = client
        control.in_connect = False
        control.in_query = True
        if control.interrupted.is_set():
            control.interrupted.clear()
            emit(interrupted=True)
            base_items = request["items"][:-len(items)] if items else []
            return {**request, "items": base_items}, INTERRUPTED
    try:
        await client.query(prompt(items or request["items"]))
        text, usage, model = "", {}, None
        tracker, message_id = Usage(), None
        async for event in client.receive_response():
            if control and control.interrupted.is_set():
                if isinstance(event, sdk.ResultMessage):
                    break
                continue
            if isinstance(event, sdk.types.StreamEvent):
                ev = event.event or {}
                if ev.get("type") == "content_block_start":
                    cb = ev.get("content_block") or {}
                    btype = cb.get("type")
                    if btype == "thinking":
                        emit(event="response.status", data={"phase": "thinking"})
                    elif btype == "tool_use":
                        tname = str(cb.get("name") or "").removeprefix("mcp__freehand__")
                        emit(event="response.status", data={"phase": "tool_args", "tool": tname})
                    elif btype == "text":
                        emit(event="response.status", data={"phase": "writing"})
                stream(ev.get("delta") or {})
            elif isinstance(event, sdk.AssistantMessage):
                if event.error:
                    err_name = str(event.error)
                    status = {"authentication_failed": 401, "billing_error": 402, "invalid_request": 400,
                              "rate_limit": 429, "overloaded": 503, "overloaded_error": 503}.get(err_name, 502)
                    raise Problem(f"Claude Code returned {err_name}.", status=status)
                model = event.model
                message_id = getattr(event, "message_id", None)
                usage = event.usage or usage
                for block in event.content:
                    if isinstance(block, sdk.TextBlock):
                        text += block.text
                    elif isinstance(block, sdk.ToolUseBlock):
                        name = checked_tool_name(block, request["tools"])
                        call = {"id": block.id, "type": "function", "function": {
                            "name": name, "arguments": json.dumps(block.input)}}
                        output = {"role": "assistant", "content": text, "tool_calls": [call]}
                        response = tracker.response(output, model, usage, message_id)
                        request, resumed = await tools.handoff(request, output, response, client=client, control=control)
                        if control and control.interrupted.is_set():
                            break
                        if not resumed:
                            return request, None
                        text = ""
            elif isinstance(event, sdk.ResultMessage):
                # Some requests fail without an AssistantMessage. Do not forward raw CLI errors or prompts.
                status = getattr(event, "api_error_status", None)
                if event.is_error and isinstance(status, int) and 400 <= status < 600:
                    raise Problem(f"Claude Code request failed (HTTP {status}).", status=status)
                if event.is_error or not text:
                    raise Problem("Claude Code ended without an answer. Check the model and subscription in Claude Code.")
                output = {"role": "assistant", "content": text}
                emit(result=tracker.response(output, model, usage or event.usage or {}, message_id))
                return request, output
        if control and control.interrupted.is_set():
            control.interrupted.clear()
            emit(interrupted=True)
            return request, INTERRUPTED
        raise Problem("Claude Code stopped before completing the turn.")
    finally:
        tools.abort()
        if control is not None:
            control.in_query = False
            control.in_handoff = False


async def run(request, control=None):
    import claude_agent_sdk as sdk

    cli = shutil.which("claude")
    if not cli:
        raise Problem("Install Claude Code first.")
    check_version(cli)
    while request:
        if control and control.interrupted.is_set():
            control.interrupted.clear()
            emit(interrupted=True)
            return
        handoff = Handoff()
        tools = [handoff.tool(sdk, t, control=control) for t in request.get("tools", [])]
        servers = {"freehand": sdk.create_sdk_mcp_server(name="freehand", tools=tools)} if tools else {}
        # A second hook may wait while Freehand is executing the previous command (up to the idle timeout).
        hooks = {"PreToolUse": [sdk.HookMatcher(matcher="^mcp__freehand__", hooks=[handoff.before_tool],
                                                timeout=660, on_failure="block")]} if tools else None
        with tempfile.TemporaryDirectory() as cwd:
            options = sdk.ClaudeAgentOptions(
                cli_path=cli, cwd=cwd, tools=[], setting_sources=[], strict_mcp_config=True, mcp_servers=servers,
                allowed_tools=[f"mcp__freehand__{tool.name}" for tool in tools], system_prompt=request.get("prompt"),
                model=request.get("model"), effort=request.get("effort"), include_partial_messages=True,
                verbatim_prompts=True, hooks=hooks, max_buffer_size=16 * 1024 * 1024,
                env=({"CLAUDE_CODE_MAX_OUTPUT_TOKENS": str(request["max_output_tokens"])}
                     if request.get("max_output_tokens") else {}), extra_args={"no-session-persistence": None})
            if control is not None:
                control.in_connect = True
            try:
                async with sdk.ClaudeSDKClient(options=options) as client:
                    info = await client.get_server_info()
                    subscription(info)
                    if request["operation"] == "models":
                        if control is not None:
                            control.in_connect = False
                        emit(result=[{"slug": m.get("resolvedModel") or m["value"], "alias": m["value"],
                                      "efforts": m.get("supportedEffortLevels")} for m in info["models"]])
                        return
                    items = None
                    while request:
                        previous, output = await query(sdk, client, request, handoff, items, control=control)
                        if output is None:
                            request = previous  # Edited transcript or mismatch: rebuild from scratch.
                            break
                        request = await read()
                        if output is INTERRUPTED:
                            items = interrupted_suffix(previous, request)
                            if not items:
                                break
                            continue
                        items = suffix(previous, output, request)
                        if not items or any(row.get("role") != "user" for row in items):
                            break
            except sdk.CLIConnectionError:
                raise Problem("Cannot connect to Claude Code. Check your installation and update the CLI.") from None
            finally:
                if control is not None:
                    control.in_connect = False
                    control.client = None


async def main():
    global _inbox, _control
    loop = asyncio.get_running_loop()
    _inbox = asyncio.Queue()
    _control = _Control()

    def on_message(msg):
        if isinstance(msg, dict) and msg.get("operation") == "interrupt":
            _control.trigger()
        else:
            _control.received += 1
            _inbox.put_nowait((_control.received, msg))

    def reader():
        try:
            while line := sys.stdin.buffer.readline():
                loop.call_soon_threadsafe(on_message, json.loads(line))
        finally:
            loop.call_soon_threadsafe(_inbox.put_nowait, None)

    threading.Thread(target=reader, name="claude-bridge-stdin", daemon=True).start()
    while (request := await read()) is not None:
        try:
            await run(request, control=_control)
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


if __name__ == "__main__":
    asyncio.run(main())
