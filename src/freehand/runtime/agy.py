"""Google Antigravity CLI (`agy acp`) owns the login. Pure stdlib ACP transport."""
from __future__ import annotations

import os
from pathlib import Path
import shutil
import sys

try:
    from . import copilot
except ImportError:
    import copilot

INSTALL = "Install Google Antigravity CLI (`agy`) and sign in with `agy login`."
CONFIG_ERROR = "Antigravity uses `agy login`, not an API key, gateway or request overrides."
API_BASE = "https://antigravity.google"
DEFAULT_MODELS = ["gemini-4-neon", "gemini-helium", "gemini-4-carbon", "gemini-4-hydrogen"]
DEFAULT_EFFORTS: dict[str, list[str]] = {
    "gemini-4-neon": ["low", "medium", "high", "xhigh"],
    "gemini-helium": ["low", "medium", "high", "xhigh"],
    "gemini-4-carbon": ["low", "medium", "high"],
    "gemini-4-hydrogen": ["low", "medium", "high", "xhigh"],
    "gemini-pro-orchestrator-neon": [],
    "gemini-pro-orchestrator": [],
}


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


def valid(cfg: dict) -> bool:
    cap = cfg.get("max_output_tokens")
    return (
        cfg.get("auth") in (None, "auto")
        and not cfg.get("api_key_env")
        and not cfg.get("gateway")
        and not cfg.get("request_extra")
        and (cap is None or (type(cap) is int and cap > 0))
        and (cfg.get("api_base") or API_BASE).rstrip("/") == API_BASE
    )


def problem(cfg: dict) -> str | None:
    if not valid(cfg):
        return CONFIG_ERROR
    if not find_cli():
        return INSTALL
    return None


class Bridge(copilot.Bridge):
    module = "freehand.agy_bridge"
    label = "Antigravity"
    install = INSTALL
    supports_interrupt = True
    default_error_status = 502
    idle_seconds = 600  # Long shell commands can keep an MCP result pending between model requests.

    def account_identity(self) -> None:
        return None  # `agy` manages its own OAuth credential store.

    def launch(self) -> tuple[str, dict[str, str]]:
        cli = find_cli()
        if not cli:
            raise copilot.CopilotError(INSTALL)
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
