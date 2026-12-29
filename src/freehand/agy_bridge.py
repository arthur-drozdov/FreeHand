"""One Google Antigravity ACP session can span several Freehand calls. No API key or external SDK required."""
from __future__ import annotations

import asyncio
import base64
from collections import deque
import concurrent.futures
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import hmac
import json
import os
from pathlib import Path
import secrets
import shutil
import sys
import tempfile
import threading
import time
import traceback
import uuid


INTERRUPTED = object()
CLI_DIR_NAME = "freehand-acp"
EFFORT_ORDER = ("low", "medium", "high", "xhigh")
PREFERRED_MODELS = ("gemini-4-neon", "gemini-helium", "gemini-4-carbon", "gemini-4-hydrogen")
BUILTIN_DENY = [
    "read_file(*)", "write_file(*)", "edit_file(*)", "run_command(*)", "command(*)",
    "read_url(*)", "execute_url(*)", "search_web(*)", "browser(*)",
    "subagent(*)", "invoke_subagent(*)", "define_subagent(*)", "manage_subagents(*)",
    "schedule(*)", "manage_task(*)", "ask_question(*)", "update_steps(*)", "run_workflow(*)",
    "swarm(*)", "send_message(*)", "view_file(*)", "create_file(*)",
]
FREEHAND_ROUTING_HEADER = (
    "You are running inside Freehand. Freehand owns the real workspace and executes all tools.\n"
    "CRITICAL RULES:\n"
    "- Never call Antigravity built-in tools (run_command, read_file, write_file, edit_file, "
    "search_web, browser, invoke_subagent, etc.) — they are disabled and will be denied.\n"
    "- Use ONLY the MCP tools exposed by the `freehand` MCP server (such as `bash`, "
    "`request_user_input`, or any other declared Freehand tool) for every action.\n"
    "- Your own working directory is an empty sandbox; all user files live in the workspace "
    "accessed through Freehand's tools."
)


class Problem(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def find_cli() -> str | None:
    explicit = os.environ.get("FREEHAND_AGY_BIN")
    if explicit and Path(explicit).is_file() and os.access(explicit, os.X_OK):
        return explicit
    found = shutil.which("agy")
    if found:
        return found
    for candidate in (
        Path.home() / ".local/bin/agy",
        Path("/opt/homebrew/bin/agy"),
        Path("/usr/local/bin/agy"),
    ):
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return str(candidate)
    return None


def log_exception(exc: BaseException) -> None:
    """Record exception class and frame locations without request/prompt content."""
    try:
        home = Path(os.environ.get("FREEHAND_HOME") or (Path.home() / ".freehand"))
        home.mkdir(parents=True, exist_ok=True)
        frames = [f"{Path(f.filename).name}:{f.lineno} in {f.name}"
                  for f in traceback.extract_tb(exc.__traceback__)[-8:]]
        entry = f"{time.strftime('%Y-%m-%d %H:%M:%S')} {type(exc).__name__} | {' -> '.join(frames)}\n"
        log_path = home / "agy-bridge.log"
        fd = os.open(str(log_path), os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
        with os.fdopen(fd, "a", encoding="utf-8") as f:
            f.write(entry)
    except OSError:
        pass


def ensure_isolated_settings() -> None:
    """Write a strict per-client settings.json under ~/.gemini/antigravity-cli/freehand-acp/
    so built-in AGY tools are hard-denied while reusing the user's `agy login` credentials."""
    settings_dir = Path.home() / ".gemini" / "antigravity-cli" / CLI_DIR_NAME
    settings_dir.mkdir(parents=True, exist_ok=True)
    path = settings_dir / "settings.json"
    desired = {
        "toolPermission": "strict",
        "allowNonWorkspaceAccess": False,
        "permissions": {
            "deny": BUILTIN_DENY,
            "allow": ["mcp(freehand)"],
        },
    }
    encoded = json.dumps(desired, indent=2) + "\n"
    try:
        if path.exists() and path.read_text(encoding="utf-8") == encoded:
            return
    except OSError:
        pass
    tmp = path.with_name(f".settings.{os.getpid()}.tmp")
    fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, encoded.encode("utf-8"))
    finally:
        os.close(fd)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)


class _Control:
    """Coordinate live interrupts sent over stdin without killing the warm agy acp subprocess."""

    def __init__(self) -> None:
        self.acp: ACPClient | None = None
        self.in_query = False
        self.in_handoff = False
        self.waiting_read = False
        self.received = 0
        self.active_id = 0
        self.cancel_up_to = 0
        self.interrupted = asyncio.Event()

    def trigger(self) -> None:
        self.cancel_up_to = self.received
        if self.active_id < self.received:
            return
        if self.in_query and not self.in_handoff and self.acp is not None:
            self.interrupted.set()
            self.acp.cancel()
        elif self.in_handoff:
            self.interrupted.set()
            emit(error="Interrupted during tool handoff.", status=499)
        elif self.waiting_read:
            emit(interrupted=True)
        else:
            self.interrupted.set()


_inbox: asyncio.Queue | None = None
_control: _Control | None = None


def emit(**message) -> None:
    print(json.dumps(message, ensure_ascii=False), flush=True)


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


def _image_part(part: dict) -> tuple[str, str]:
    url = part.get("image_url") or {}
    data = url.get("url", "") if isinstance(url, dict) else url
    header, _, encoded = data.partition(";base64,")
    if (part.get("type") != "image_url" or not encoded or header not in
            ("data:image/png", "data:image/jpeg", "data:image/webp", "data:image/gif")):
        raise Problem("Antigravity needs inline PNG, JPEG, WebP or GIF images, not links.")
    try:
        base64.b64decode(encoded, validate=True)
    except ValueError:
        raise Problem("Invalid inline image encoding.") from None
    return header[5:], encoded


def prompt_blocks(items: list[dict]) -> list[dict]:
    """Convert Freehand Chat items to ACP prompt content blocks. Coalesce adjacent text; never stringify pixels."""
    parts: list[dict] = []

    def add_text(chunk: str) -> None:
        if not chunk:
            return
        if parts and parts[-1]["type"] == "text":
            parts[-1]["text"] += chunk
        else:
            parts.append({"type": "text", "text": chunk})

    for item in items:
        content = item.get("content")
        if not isinstance(content, list):
            if len(items) == 1 and item.get("role") == "user" and isinstance(content, str):
                add_text(content)
            else:
                add_text(json.dumps(item, ensure_ascii=False) + "\n")
            continue
        if item.get("role") != "user":
            raise Problem("Only user messages can contain images.")
        if len(items) > 1:
            add_text("user:\n")
        for part in content:
            if part.get("type") == "text":
                add_text(part["text"])
            else:
                media_type, encoded = _image_part(part)
                parts.append({"type": "image", "data": encoded, "mimeType": media_type})
    return parts or [{"type": "text", "text": ""}]


def suffix(request: dict, output: dict, following: dict | None) -> list[dict]:
    keys = ("operation", "model", "tools", "prompt", "effort", "max_output_tokens")
    if not following or any(request.get(k) != following.get(k) for k in keys):
        return []
    history = request["items"] + [output]
    return following["items"][len(history):] if following["items"][:len(history)] == history else []


def interrupted_suffix(previous: dict, following: dict | None) -> list[dict]:
    """Items to send on the same live ACP session after an interrupted model call."""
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


def _is_harness_note(row: dict) -> bool:
    content = row.get("content")
    return row.get("role") == "user" and isinstance(content, str) and content.startswith("[harness]")


def _tool_blocks(rows: list[dict]) -> list[dict] | None:
    blocks: list[dict] = []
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
                    blocks.append({"type": "image", "data": encoded, "mimeType": media_type})
        else:
            return None
    return blocks or [{"type": "text", "text": ""}]


def continuation_parts(request: dict, output: dict, following: dict | None):
    """Split a matching mid-turn follow-up into (mcp_content_blocks, human_user_messages)."""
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
    tool_blocks = _tool_blocks([tail[0], *added_before, *harness_notes])
    if tool_blocks is None:
        return None
    return tool_blocks, user_msgs


def _validate_tool_args(spec: dict, args) -> str | None:
    if not isinstance(args, dict):
        return "Tool arguments must be a JSON object."
    schema = spec.get("parameters") or {}
    if not isinstance(schema, dict):
        return None
    try:
        import jsonschema  # type: ignore[import-not-found]
    except ImportError:
        jsonschema = None
    if jsonschema is not None:
        try:
            jsonschema.validate(instance=args, schema=schema)
            return None
        except jsonschema.ValidationError as exc:
            return exc.message
    required = schema.get("required") or []
    missing = [k for k in required if k not in args]
    if missing:
        return f"Missing required parameter(s): {', '.join(missing)}"
    if schema.get("additionalProperties") is False:
        allowed = set((schema.get("properties") or {}).keys())
        extra = [k for k in args if k not in allowed]
        if extra:
            return f"Unexpected parameter(s): {', '.join(extra)}"
    return None


class Usage:
    """Track per-step usage deltas across tool handoffs inside one or more ACP prompts."""

    def __init__(self) -> None:
        self.turn_key: int | None = None
        self.previous: dict[str, int] = {}
        self.latest: dict[str, int] = {}
        self.context_used: int = 0

    def observe(self, turn_usage: dict | None, *, used: int | None = None, turn_key: int | None = None) -> None:
        if isinstance(used, int) and used > 0:
            self.context_used = used
        if not isinstance(turn_usage, dict):
            return
        counts = {
            "input_tokens": int(turn_usage.get("inputTokens") or 0),
            "cache_read_input_tokens": int(turn_usage.get("cachedReadTokens") or 0),
            "cache_creation_input_tokens": int(turn_usage.get("cachedWriteTokens") or 0),
            "output_tokens": int(turn_usage.get("outputTokens") or 0),
            "reasoning_tokens": int(turn_usage.get("thoughtTokens") or 0),
        }
        prev_total = sum(self.previous.values())
        new_total = sum(counts.values())
        if (turn_key is not None and turn_key != self.turn_key) or new_total < prev_total:
            self.turn_key = turn_key
            self.previous = {}
        self.latest = {k: max(v, self.previous.get(k, 0)) for k, v in counts.items()}

    def response(self, output: dict, model: str) -> dict:
        delta = {k: max(0, self.latest.get(k, 0) - self.previous.get(k, 0))
                 for k in ("input_tokens", "cache_read_input_tokens",
                           "cache_creation_input_tokens", "output_tokens", "reasoning_tokens")}
        self.previous = dict(self.latest)
        context = self.context_used or (
            delta["input_tokens"] + delta["cache_read_input_tokens"] + delta["cache_creation_input_tokens"]
        )
        return {
            "output": output,
            "usage": delta,
            "model": model,
            "status": "completed",
            "_provider_context_tokens": context,
        }


class FreehandMCPServer:
    """Loopback-only Streamable HTTP MCP server bridging `agy acp` tool calls to Freehand."""

    def __init__(self, loop: asyncio.AbstractEventLoop, tool_specs: list[dict], control: _Control | None = None):
        self.loop = loop
        self.tool_specs = {spec["name"]: spec for spec in tool_specs}
        self.control = control
        self.token = secrets.token_hex(24)
        self.pending: asyncio.Queue = asyncio.Queue()
        self._active_futures: set[concurrent.futures.Future] = set()
        self._lock = threading.Lock()
        self._server: ThreadingHTTPServer | None = None
        self.url = ""

    def start(self) -> None:
        parent = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args) -> None:
                return

            def _send(self, code: int, payload: dict | None = None) -> None:
                data = b"" if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(code)
                if payload is not None:
                    self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                if data:
                    self.wfile.write(data)

            def do_POST(self) -> None:
                if not hmac.compare_digest(self.headers.get("Authorization") or "", f"Bearer {parent.token}"):
                    self._send(401, {"error": "unauthorized"})
                    return
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    self._send(400, {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Invalid Content-Length"}})
                    return
                if length < 0 or length > 16 * 1024 * 1024:
                    self._send(413, {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Payload too large"}})
                    return
                try:
                    body = json.loads(self.rfile.read(length) or b"{}")
                except ValueError:
                    self._send(400, {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Invalid JSON"}})
                    return
                method = body.get("method")
                mid = body.get("id")
                if method == "initialize":
                    self._send(200, {
                        "jsonrpc": "2.0",
                        "id": mid,
                        "result": {
                            "protocolVersion": "2025-03-26",
                            "capabilities": {"tools": {}},
                            "serverInfo": {"name": "freehand", "version": "1.0"},
                        },
                    })
                elif method in ("notifications/initialized", "notifications/roots/list_changed"):
                    self._send(202)
                elif method == "tools/list":
                    tools = [
                        {
                            "name": spec["name"],
                            "description": spec.get("description") or "",
                            "inputSchema": spec.get("parameters") or {"type": "object", "properties": {}},
                        }
                        for spec in parent.tool_specs.values()
                    ]
                    self._send(200, {"jsonrpc": "2.0", "id": mid, "result": {"tools": tools}})
                elif method == "tools/call":
                    params = body.get("params") or {}
                    name = str(params.get("name") or "")
                    args = params.get("arguments")
                    if args is None:
                        args = {}
                    spec = parent.tool_specs.get(name)
                    if spec is None:
                        self._send(200, {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {
                                "content": [{"type": "text", "text": f"Unknown tool: {name}"}],
                                "isError": True,
                            },
                        })
                        return
                    err = _validate_tool_args(spec, args)
                    if err:
                        self._send(200, {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {
                                "content": [{"type": "text", "text": f"Invalid arguments for {name}: {err}"}],
                                "isError": True,
                            },
                        })
                        return
                    if parent.control and parent.control.interrupted.is_set():
                        self._send(200, {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {
                                "content": [{"type": "text", "text": "[interrupted by the user]"}],
                                "isError": True,
                            },
                        })
                        return
                    cfut: concurrent.futures.Future = concurrent.futures.Future()
                    with parent._lock:
                        parent._active_futures.add(cfut)
                    parent.loop.call_soon_threadsafe(parent.pending.put_nowait, (name, args, cfut))
                    try:
                        value = cfut.result()
                        blocks = value if isinstance(value, list) else [{"type": "text", "text": str(value)}]
                        self._send(200, {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {"content": blocks, "isError": False},
                        })
                    except Exception:
                        self._send(200, {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {
                                "content": [{"type": "text", "text": "[interrupted by the user]"}],
                                "isError": True,
                            },
                        })
                    finally:
                        with parent._lock:
                            parent._active_futures.discard(cfut)
                else:
                    if mid is None:
                        self._send(202)
                    else:
                        self._send(200, {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "error": {"code": -32601, "message": f"Method not found: {method}"},
                        })

            def do_GET(self) -> None:
                self._send(405)

            def do_DELETE(self) -> None:
                self._send(200)

        srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        srv.daemon_threads = True
        self._server = srv
        port = srv.server_address[1]
        self.url = f"http://127.0.0.1:{port}/mcp"
        threading.Thread(target=srv.serve_forever, name="freehand-agy-mcp", daemon=True).start()

    def abort(self) -> None:
        while not self.pending.empty():
            try:
                _, _, cfut = self.pending.get_nowait()
                if not cfut.done():
                    cfut.set_result("[interrupted by the user]")
            except asyncio.QueueEmpty:
                break
        with self._lock:
            for cfut in list(self._active_futures):
                if not cfut.done():
                    cfut.set_result("[interrupted by the user]")

    def close(self) -> None:
        self.abort()
        srv, self._server = self._server, None
        if srv is not None:
            try:
                srv.shutdown()
                srv.server_close()
            except OSError:
                pass


def _error_status(err: dict) -> tuple[int, str]:
    code = err.get("code")
    msg = str(err.get("message") or "Antigravity request failed.")
    low = msg.lower()
    if code == -32000 or "authentication required" in low or "unauthorized" in low or "login" in low:
        return 401, "Sign in to Google Antigravity with `agy login` before using Antigravity."
    if "rate" in low or "quota" in low or "429" in low or "resource_exhausted" in low:
        return 429, f"Antigravity rate limit or quota reached: {msg}"
    if "overload" in low or "503" in low or "unavailable" in low:
        return 503, f"Antigravity is temporarily unavailable: {msg}"
    if "not recognized" in low or "unknown model" in low or "invalid model" in low:
        return 400, msg
    return 502, msg


def _extract_models(session_result: dict) -> list[dict]:
    """Build model records with supported efforts from `session/new`."""
    avail = (session_result.get("models") or {}).get("availableModels") or []
    families: dict[str, list[str]] = {}
    names: dict[str, str] = {}
    for row in avail:
        mid = str(row.get("modelId") or "")
        if not mid or mid.startswith("claude-"):
            continue
        matched = False
        for lvl in EFFORT_ORDER:
            suffix_str = f"-{lvl}"
            if mid.endswith(suffix_str):
                base = mid[:-len(suffix_str)]
                families.setdefault(base, [])
                if lvl not in families[base]:
                    families[base].append(lvl)
                names.setdefault(base, str(row.get("name") or base).split(" (")[0])
                matched = True
                break
        if not matched:
            families.setdefault(mid, [])
            names.setdefault(mid, str(row.get("name") or mid))

    ordered_keys = [m for m in PREFERRED_MODELS if m in families] + [
        m for m in families if m not in PREFERRED_MODELS
    ]
    records = []
    for base in ordered_keys:
        effs = [lvl for lvl in EFFORT_ORDER if lvl in families[base]]
        records.append({
            "slug": base,
            "alias": base,
            "name": names.get(base, base),
            "efforts": effs,
        })
    return records


class ACPClient:
    """Async JSON-RPC 2.0 client over stdio to `agy acp`."""

    def __init__(self, cli: str, cwd: str, allowed_tools: set[str], loop: asyncio.AbstractEventLoop):
        self.cli = cli
        self.cwd = cwd
        self.allowed_tools = allowed_tools
        self.loop = loop
        self.proc: asyncio.subprocess.Process | None = None
        self._next_id = 1
        self._waiters: dict[int, asyncio.Future] = {}
        self.updates: asyncio.Queue = asyncio.Queue()
        self._reader_task: asyncio.Task | None = None
        self.session_id: str | None = None
        self._closed = False

    async def start(self) -> None:
        ensure_isolated_settings()
        env = dict(os.environ)
        self.proc = await asyncio.create_subprocess_exec(
            self.cli, "acp", "--disable-telemetry", "--include-default-customizations=false",
            "--cli_dir_name", CLI_DIR_NAME,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            cwd=self.cwd,
            env=env,
            limit=16 * 1024 * 1024,
        )
        self._reader_task = asyncio.create_task(self._read_loop())

    def _write(self, obj: dict) -> None:
        if self.proc is None or self.proc.stdin is None or self._closed:
            return
        self.proc.stdin.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))

    async def send_notification(self, method: str, params: dict) -> None:
        self._write({"jsonrpc": "2.0", "method": method, "params": params})
        if self.proc and self.proc.stdin:
            await self.proc.stdin.drain()

    def start_request(self, method: str, params: dict) -> tuple[int, asyncio.Future]:
        mid = self._next_id
        self._next_id += 1
        fut = self.loop.create_future()
        self._waiters[mid] = fut
        self._write({"jsonrpc": "2.0", "id": mid, "method": method, "params": params})
        return mid, fut

    async def request(self, method: str, params: dict, timeout: float = 60.0) -> dict:
        mid, fut = self.start_request(method, params)
        if self.proc and self.proc.stdin:
            await self.proc.stdin.drain()
        try:
            msg = await asyncio.wait_for(fut, timeout=timeout)
        except asyncio.TimeoutError:
            self._waiters.pop(mid, None)
            raise Problem(f"Antigravity timed out during {method}.", status=504) from None
        if "error" in msg:
            status, detail = _error_status(msg["error"])
            raise Problem(detail, status=status)
        return msg.get("result") or {}

    async def _drain(self) -> None:
        if self.proc and self.proc.stdin and not self._closed:
            try:
                await self.proc.stdin.drain()
            except OSError:
                pass

    def cancel(self) -> None:
        if self.session_id and not self._closed:
            self._write({"jsonrpc": "2.0", "method": "session/cancel", "params": {"sessionId": self.session_id}})
            self.loop.create_task(self._drain())

    async def _handle_server_request(self, msg: dict) -> None:
        mid = msg["id"]
        method = msg.get("method")
        if method == "session/request_permission":
            params = msg.get("params") or {}
            opts = params.get("options") or []
            tc = params.get("toolCall") or {}
            allow = next((o["optionId"] for o in opts if o.get("kind") in ("allow_once", "allow_always")), None)
            reject = next((o["optionId"] for o in opts if o.get("kind") in ("reject_once", "reject_always")), None)
            args = tc.get("args") or {}
            is_freehand_mcp = (
                tc.get("name") == "call_mcp_tool"
                and args.get("ServerName") == "freehand"
                and str(args.get("ToolName") or "") in self.allowed_tools
            )
            chosen = allow if is_freehand_mcp else (reject or allow)
            self._write({"jsonrpc": "2.0", "id": mid, "result": {"outcome": {"outcome": "selected", "optionId": chosen}}})
        else:
            self._write({"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"Unsupported: {method}"}})
        if self.proc and self.proc.stdin:
            try:
                await self.proc.stdin.drain()
            except OSError:
                pass

    async def _read_loop(self) -> None:
        assert self.proc is not None and self.proc.stdout is not None
        try:
            while line := await self.proc.stdout.readline():
                if not line.strip():
                    continue
                try:
                    msg = json.loads(line)
                except ValueError:
                    continue
                if "method" in msg and "id" in msg:
                    await self._handle_server_request(msg)
                elif "id" in msg:
                    fut = self._waiters.pop(msg["id"], None)
                    if fut is not None and not fut.done():
                        fut.set_result(msg)
                elif msg.get("method") == "session/update":
                    update = (msg.get("params") or {}).get("update")
                    if isinstance(update, dict):
                        self.updates.put_nowait(update)
        finally:
            err = Problem("Antigravity ACP server exited unexpectedly.", status=502)
            for fut in list(self._waiters.values()):
                if not fut.done():
                    fut.set_exception(err)
            self._waiters.clear()

    async def close(self) -> None:
        self._closed = True
        proc, self.proc = self.proc, None
        if proc is not None:
            try:
                if proc.stdin and not proc.stdin.is_closing():
                    proc.stdin.close()
            except OSError:
                pass
            if proc.returncode is None:
                try:
                    proc.terminate()
                    await asyncio.wait_for(proc.wait(), timeout=3.0)
                except (ProcessLookupError, asyncio.TimeoutError):
                    try:
                        proc.kill()
                        await proc.wait()
                    except ProcessLookupError:
                        pass
        if self._reader_task is not None:
            self._reader_task.cancel()
            try:
                await self._reader_task
            except (asyncio.CancelledError, Exception):
                pass
            self._reader_task = None


async def configure_model(acp: ACPClient, session_result: dict, requested_model: str, requested_effort: str | None) -> str:
    """Apply model and thinking level cleanly to the ACP session, returning the resolved model slug."""
    records = _extract_models(session_result)
    known = {r["slug"]: r for r in records}
    base_model = requested_model
    effort = requested_effort
    for lvl in EFFORT_ORDER:
        if requested_model.endswith(f"-{lvl}") and requested_model[:-len(lvl) - 1] in known:
            base_model = requested_model[:-len(lvl) - 1]
            if not effort:
                effort = lvl
            break

    res = await acp.request("session/set_config_option", {
        "sessionId": acp.session_id,
        "configId": "model",
        "value": base_model,
    }, timeout=30.0)
    opts = res.get("configOptions") or session_result.get("configOptions") or []
    thought_opt = next((o for o in opts if o.get("id") == "thought_level"), None)
    if thought_opt and effort:
        avail_levels = [str(o.get("value")) for o in (thought_opt.get("options") or []) if o.get("value")]
        if avail_levels:
            target = effort
            if target == "max":
                target = avail_levels[-1]
            elif target == "none" and "none" not in avail_levels:
                target = avail_levels[0]
            if target in avail_levels:
                await acp.request("session/set_config_option", {
                    "sessionId": acp.session_id,
                    "configId": "thought_level",
                    "value": target,
                }, timeout=30.0)
    return base_model


async def query(acp: ACPClient, request: dict, mcp: FreehandMCPServer, resolved_model: str,
                items: list[dict] | None = None, control: _Control | None = None):
    if control is not None:
        control.acp = acp
        control.in_query = True
        if control.interrupted.is_set():
            control.interrupted.clear()
            emit(interrupted=True)
            base_items = request["items"][:-len(items)] if items else []
            return {**request, "items": base_items}, INTERRUPTED

    try:
        # Clear any stale notifications from previous setup calls
        while not acp.updates.empty():
            acp.updates.get_nowait()

        blocks = prompt_blocks(items or request["items"])
        pid, pfut = acp.start_request("session/prompt", {"sessionId": acp.session_id, "prompt": blocks})
        if acp.proc and acp.proc.stdin:
            await acp.proc.stdin.drain()
        active_prompts: dict[asyncio.Future, int] = {pfut: pid}
        current_turn_key = pid

        text = ""
        in_thinking = False
        in_writing = False
        pending_call_ids: deque[tuple[str, str]] = deque()
        tracker = Usage()
        last_stop_reason = None

        def close_thinking() -> None:
            nonlocal in_thinking
            if in_thinking:
                emit(event="response.reasoning_summary_part.done", data={})
                in_thinking = False

        def handle_update(u: dict) -> None:
            nonlocal text, in_thinking, in_writing
            su = u.get("sessionUpdate")
            if su == "agent_thought_chunk":
                chunk = str((u.get("content") or {}).get("text") or "")
                if chunk:
                    if not in_thinking:
                        emit(event="response.status", data={"phase": "thinking"})
                        emit(event="response.reasoning_summary_part.added", data={})
                        in_thinking = True
                    emit(event="response.reasoning_summary_text.delta", data={"delta": chunk})
                    emit(event="response.generation.progress", data={"chars": len(chunk)})
            elif su == "agent_message_chunk":
                chunk = str((u.get("content") or {}).get("text") or "")
                if chunk:
                    close_thinking()
                    if not in_writing:
                        emit(event="response.status", data={"phase": "writing"})
                        in_writing = True
                    text += chunk
                    emit(event="response.output_text.delta", data={"delta": chunk})
            elif su == "tool_call":
                close_thinking()
                in_writing = False
                if u.get("name") == "call_mcp_tool":
                    args = u.get("args") or {}
                    if args.get("ServerName") == "freehand":
                        tname = str(args.get("ToolName") or "")
                        cid = str(u.get("toolCallId") or "")
                        emit(event="response.status", data={"phase": "tool_args", "tool": tname})
                        if tname and cid:
                            pending_call_ids.append((tname, cid))
            elif su == "usage_update":
                tu = ((u.get("_meta") or {}).get("antigravity") or {}).get("turnUsage")
                tracker.observe(tu, used=u.get("used"), turn_key=current_turn_key)

        def drain_updates() -> None:
            while not acp.updates.empty():
                handle_update(acp.updates.get_nowait())

        def pop_call_id(tname: str) -> str:
            for idx, (name, cid) in enumerate(pending_call_ids):
                if name == tname:
                    del pending_call_ids[idx]
                    return cid
            return "call_" + uuid.uuid4().hex[:24]

        while active_prompts:
            if control and control.interrupted.is_set():
                break
            upd_task = asyncio.create_task(acp.updates.get())
            tool_task = asyncio.create_task(mcp.pending.get())
            wait_set: set[asyncio.Future] = {upd_task, tool_task, *active_prompts.keys()}
            int_task = asyncio.create_task(control.interrupted.wait()) if control is not None else None
            if int_task is not None:
                wait_set.add(int_task)

            done, pending = await asyncio.wait(wait_set, return_when=asyncio.FIRST_COMPLETED)
            for t in (upd_task, tool_task, int_task):
                if t is not None and t in pending:
                    t.cancel()

            if int_task is not None and int_task in done and control.interrupted.is_set():
                break

            if upd_task in done and not upd_task.cancelled():
                handle_update(upd_task.result())
                drain_updates()

            if tool_task in done and not tool_task.cancelled():
                tname, targs, cfut = tool_task.result()
                drain_updates()
                close_thinking()
                call_id = pop_call_id(tname)
                call = {"id": call_id, "type": "function",
                        "function": {"name": tname, "arguments": json.dumps(targs, ensure_ascii=False)}}
                output = {"role": "assistant", "content": text, "tool_calls": [call]}
                response = tracker.response(output, resolved_model)
                emit(result=response)
                if control is not None:
                    control.in_handoff = True
                try:
                    following = await read()
                finally:
                    if control is not None:
                        control.in_handoff = False
                if control and control.interrupted.is_set():
                    if not cfut.done():
                        cfut.set_result("[interrupted by the user]")
                    break
                parts = continuation_parts(request, output, following)
                if parts is None:
                    if not cfut.done():
                        cfut.set_result("[cancelled]")
                    acp.cancel()
                    try:
                        await asyncio.wait_for(asyncio.gather(*active_prompts.keys(), return_exceptions=True), timeout=4.0)
                    except asyncio.TimeoutError:
                        pass
                    return following, None
                tool_blocks, user_msgs = parts
                if user_msgs:
                    steer_blocks = prompt_blocks(user_msgs)
                    spid, spfut = acp.start_request("session/prompt", {"sessionId": acp.session_id, "prompt": steer_blocks})
                    if acp.proc and acp.proc.stdin:
                        await acp.proc.stdin.drain()
                    active_prompts[spfut] = spid
                if not cfut.done():
                    cfut.set_result(tool_blocks)
                request = following
                text = ""
                in_writing = False
                continue

            for fut in list(active_prompts.keys()):
                if fut in done:
                    finished_pid = active_prompts.pop(fut)
                    msg = fut.result()
                    if "error" in msg:
                        status, detail = _error_status(msg["error"])
                        raise Problem(detail, status=status)
                    res = msg.get("result") or {}
                    last_stop_reason = res.get("stopReason")
                    tracker.observe(res.get("usage"), turn_key=finished_pid)
                    if active_prompts:
                        current_turn_key = next(iter(active_prompts.values()))

        drain_updates()
        close_thinking()

        if (control and control.interrupted.is_set()) or last_stop_reason == "cancelled":
            mcp.abort()
            acp.cancel()
            if active_prompts:
                try:
                    await asyncio.wait_for(asyncio.gather(*active_prompts.keys(), return_exceptions=True), timeout=4.0)
                except asyncio.TimeoutError:
                    pass
            if control is not None:
                control.interrupted.clear()
            emit(interrupted=True)
            return request, INTERRUPTED

        if not text:
            raise Problem("Antigravity ended without an answer. Check `agy login` and `agy usage`.", status=502)
        output = {"role": "assistant", "content": text}
        emit(result=tracker.response(output, resolved_model))
        return request, output
    finally:
        if control is not None:
            control.in_query = False
            control.in_handoff = False


async def run(request: dict, control: _Control | None = None) -> None:
    cli = find_cli()
    if not cli:
        raise Problem("Install Google Antigravity CLI (`agy`) and run `agy login` first.")

    loop = asyncio.get_running_loop()
    while request:
        if control and control.interrupted.is_set():
            control.interrupted.clear()
            emit(interrupted=True)
            return
        tool_specs = request.get("tools") or []
        mcp = FreehandMCPServer(loop, tool_specs, control=control)
        if tool_specs:
            mcp.start()
        with tempfile.TemporaryDirectory(prefix="freehand-agy-") as cwd:
            acp = ACPClient(cli, cwd, {spec["name"] for spec in tool_specs}, loop)
            try:
                await acp.start()
                await acp.request("initialize", {
                    "protocolVersion": 1,
                    "clientCapabilities": {},
                    "clientInfo": {"name": "freehand", "version": "0.1.6"},
                }, timeout=30.0)
                mcp_servers = (
                    [{
                        "type": "http",
                        "name": "freehand",
                        "url": mcp.url,
                        "headers": [{"name": "Authorization", "value": f"Bearer {mcp.token}"}],
                    }]
                    if tool_specs else []
                )
                sys_append = FREEHAND_ROUTING_HEADER
                if request.get("prompt"):
                    sys_append += "\n\n" + str(request["prompt"])
                session_params: dict = {"cwd": cwd, "mcpServers": mcp_servers}
                if request.get("operation") != "models":
                    session_params["_meta"] = {"antigravity": {"systemPrompt": {"append": sys_append}}}
                sess = await acp.request("session/new", session_params, timeout=45.0)
                acp.session_id = sess.get("sessionId")
                if not acp.session_id:
                    raise Problem("Antigravity ACP server did not return a sessionId.", status=502)

                if request.get("operation") == "models":
                    emit(result=_extract_models(sess))
                    return

                resolved_model = await configure_model(
                    acp, sess, str(request.get("model") or "gemini-4-neon"), request.get("effort")
                )
                items = None
                while request:
                    previous, output = await query(acp, request, mcp, resolved_model, items, control=control)
                    if output is None:
                        request = previous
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
            finally:
                if control is not None:
                    control.acp = None
                mcp.close()
                await acp.close()


async def main() -> None:
    global _inbox, _control
    loop = asyncio.get_running_loop()
    _inbox = asyncio.Queue()
    _control = _Control()

    def on_message(msg) -> None:
        if isinstance(msg, dict) and msg.get("operation") == "interrupt":
            _control.trigger()
        else:
            _control.received += 1
            _inbox.put_nowait((_control.received, msg))

    def reader() -> None:
        try:
            while line := sys.stdin.buffer.readline():
                loop.call_soon_threadsafe(on_message, json.loads(line))
        finally:
            loop.call_soon_threadsafe(_inbox.put_nowait, None)

    threading.Thread(target=reader, name="agy-bridge-stdin", daemon=True).start()
    while (request := await read()) is not None:
        try:
            await run(request, control=_control)
        except Problem as exc:
            emit(error=str(exc), status=exc.status)
        except asyncio.TimeoutError as exc:
            log_exception(exc)
            emit(error="Antigravity ACP timed out; see ~/.freehand/agy-bridge.log.", status=504)
        except Exception as exc:
            log_exception(exc)
            emit(error=f"Antigravity ACP failed ({type(exc).__name__}); see ~/.freehand/agy-bridge.log.", status=502)


if __name__ == "__main__":
    asyncio.run(main())
