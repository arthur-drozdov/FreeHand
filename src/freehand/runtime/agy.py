"""Google Antigravity CLI (`agy acp`) owns the login. Pure stdlib ACP transport."""
from __future__ import annotations

import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

try:
    from . import copilot
except ImportError:
    import copilot

INSTALL = "Install Google Antigravity CLI (`agy`) 1.6.4 or newer and sign in with `agy login`."
CONFIG_ERROR = "Antigravity uses `agy login`; custom endpoints, API keys, gateways, request_extra and max_output_tokens are not supported."
API_BASE = "https://antigravity.google"
MIN_VERSION = (1, 6, 4)
_VERSION_RE = re.compile(r"\b(\d+)\.(\d+)\.(\d+)\b")
DEFAULT_MODELS = ["gemini-4-neon", "gemini-helium", "gemini-4-carbon", "gemini-4-hydrogen"]
DEFAULT_EFFORTS: dict[str, list[str]] = {
    "gemini-4-neon": ["low", "medium", "high", "xhigh"],
    "gemini-helium": ["low", "medium", "high", "xhigh"],
    "gemini-4-carbon": ["low", "medium", "high"],
    "gemini-4-hydrogen": ["low", "medium", "high", "xhigh"],
    "gemini-pro-orchestrator-neon": [],
    "gemini-pro-orchestrator": [],
}
_version_cache: dict[tuple[str, int, int], tuple[int, int, int] | None] = {}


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


def parse_version(text: str | None) -> tuple[int, int, int] | None:
    if not text:
        return None
    m = _VERSION_RE.search(str(text))
    return (int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else None


def cli_version(cli: str) -> tuple[int, int, int] | None:
    try:
        st = os.stat(cli)
        key = (cli, st.st_mtime_ns, st.st_size)
    except OSError:
        return None
    if key in _version_cache:
        return _version_cache[key]
    try:
        proc = subprocess.run([cli, "--version"], capture_output=True, text=True, timeout=5)
        parsed = parse_version((proc.stdout or "") + "\n" + (proc.stderr or ""))
    except (OSError, subprocess.SubprocessError):
        parsed = None
    _version_cache[key] = parsed
    return parsed


def version_problem(cli: str) -> str | None:
    ver = cli_version(cli)
    if ver is not None and ver < MIN_VERSION:
        found = ".".join(str(x) for x in ver)
        need = ".".join(str(x) for x in MIN_VERSION)
        return f"Google Antigravity CLI {need} or newer is required (found {found}). Update `agy` and try again."
    return None


def valid(cfg: dict) -> bool:
    return (
        cfg.get("auth") in (None, "auto")
        and not cfg.get("api_key_env")
        and not cfg.get("gateway")
        and not cfg.get("request_extra")
        and cfg.get("max_output_tokens") is None
        and (cfg.get("api_base") or API_BASE).rstrip("/") == API_BASE
    )


def problem(cfg: dict) -> str | None:
    if not valid(cfg):
        return CONFIG_ERROR
    cli = find_cli()
    if not cli:
        return INSTALL
    return version_problem(cli)


class Bridge(copilot.Bridge):
    module = "freehand.agy_bridge"
    label = "Antigravity"
    install = INSTALL
    supports_interrupt = True
    pause_idle_during_tool_calls = True
    default_error_status = 502
    idle_seconds = 600

    def account_identity(self) -> None:
        return None  # `agy` manages its own OAuth credential store.

    def launch(self) -> tuple[str, dict[str, str]]:
        cli = find_cli()
        if not cli:
            raise copilot.CopilotError(INSTALL)
        if err := version_problem(cli):
            raise copilot.CopilotError(err)
        # Never allow ambient Gemini/Vertex API keys to override the `agy login` session.
        env = {k: v for k, v in os.environ.items()
               if k not in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENAI_USE_VERTEXAI")}
        env["FREEHAND_AGY_BIN"] = cli
        return sys.executable, env


_efforts: dict[str, list[str]] = {}


def efforts(model: str) -> list[str]:
    if model in _efforts:
        return list(_efforts[model])
    for suffix in ("-low", "-medium", "-high", "-xhigh"):
        if model.endswith(suffix):
            base = model[:-len(suffix)]
            if base in _efforts:
                return list(_efforts[base])
            if base in DEFAULT_EFFORTS:
                return list(DEFAULT_EFFORTS[base])
    if model in DEFAULT_EFFORTS:
        return list(DEFAULT_EFFORTS[model])
    return ["low", "medium", "high", "xhigh"]


def models() -> list[str]:
    bridge = Bridge()
    try:
        records = bridge.request("models", timeout=45)
        for row in records:
            levels = row.get("efforts")
            if isinstance(levels, list):
                supported = [k for k in ("low", "medium", "high", "xhigh") if k in levels]
                _efforts[row["slug"]] = _efforts[row["alias"]] = supported
        return list(dict.fromkeys(row["slug"] for row in records))
    finally:
        bridge.close()
