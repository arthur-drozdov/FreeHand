"""Claude Code owns the login. Only the adapter imports Anthropic's optional Agent SDK.

Supports optional hot-reloaded multi-profile subscription accounts defined in
`~/.freehand/claude-profiles.json` (or `$FREEHAND_CLAUDE_PROFILES`), each pointing
to its own isolated `CLAUDE_CONFIG_DIR` with an optional external refresh hook.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading
import time
from typing import Any

try:
    from . import auth, copilot
except ImportError:
    import auth  # type: ignore[no-redef]
    import copilot  # type: ignore[no-redef]

INSTALL = 'Install Claude Code and "freehand-ai[claude-agent]", then run `claude auth login`.'
CONFIG_ERROR = "Claude Agent uses Claude Code sign-in, not an API key, gateway or request overrides."
DEFAULT_PROFILE_MODELS = ("opus", "sonnet", "haiku")
_PROFILE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,31}$")

_profiles_lock = threading.Lock()
_profiles_cache: tuple[str, str, dict[str, dict[str, Any]]] | None = None
_sync_locks_guard = threading.Lock()
_sync_locks: dict[str, threading.Lock] = {}
_last_sync_at: dict[str, float] = {}


def valid(cfg: dict) -> bool:
    cap = cfg.get("max_output_tokens")
    return (cfg.get("auth") in (None, "auto") and not cfg.get("api_key_env") and not cfg.get("gateway")
            and not cfg.get("request_extra") and (cap is None or (type(cap) is int and cap > 0))
            and (cfg.get("api_base") or "https://claude.ai").rstrip("/") == "https://claude.ai")


def profiles_path() -> Path:
    explicit = os.environ.get("FREEHAND_CLAUDE_PROFILES")
    if explicit:
        return Path(os.path.expanduser(explicit))
    return auth.home() / "claude-profiles.json"


def profiles_stamp() -> str:
    path = profiles_path()
    try:
        st = path.stat()
        return f"{st.st_mtime_ns}:{st.st_size}"
    except OSError:
        return ""


def _normalize_profile(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    if raw.get("enabled", True) is False:
        return None
    pid = str(raw.get("id") or "").strip().lower()
    raw_dir = str(raw.get("config_dir") or "").strip()
    if not pid or not _PROFILE_ID_RE.match(pid) or not raw_dir:
        return None
    cfg_dir = os.path.expanduser(raw_dir)
    label = str(raw.get("label") or "").strip() or (pid[:1].upper() + pid[1:])
    email = str(raw.get("email") or "").strip()
    models_raw = raw.get("models")
    models: list[str] | None = None
    if isinstance(models_raw, list) and models_raw:
        cleaned = [str(m).strip().removeprefix(f"{pid}/") for m in models_raw if str(m).strip()]
        if cleaned:
            models = list(dict.fromkeys(cleaned))
    rcmd_raw = raw.get("refresh_cmd")
    refresh_cmd = [os.path.expanduser(str(x)) if i == 0 else str(x)
                   for i, x in enumerate(rcmd_raw)] if isinstance(rcmd_raw, list) and rcmd_raw else None
    try:
        margin_s = max(0, int(raw.get("refresh_margin_s", 900)))
    except (TypeError, ValueError):
        margin_s = 900
    return {
        "id": pid,
        "label": label,
        "email": email,
        "config_dir": cfg_dir,
        "models": models,
        "refresh_cmd": refresh_cmd,
        "refresh_margin_s": margin_s,
        "disallow_local_refresh": bool(raw.get("disallow_local_refresh", False)),
    }


def profiles() -> dict[str, dict[str, Any]]:
    """Live mtime-cached map of enabled Claude Code profiles from `claude-profiles.json`."""
    global _profiles_cache
    path = profiles_path()
    stamp = profiles_stamp()
    key = str(path)
    with _profiles_lock:
        if _profiles_cache and _profiles_cache[0] == key and _profiles_cache[1] == stamp:
            return dict(_profiles_cache[2])
        loaded: dict[str, dict[str, Any]] = {}
        if stamp:
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                rows = data.get("profiles") if isinstance(data, dict) else data
                if isinstance(rows, list):
                    for row in rows:
                        norm = _normalize_profile(row)
                        if norm:
                            loaded[norm["id"]] = norm
                elif isinstance(rows, dict):
                    for pid, row in rows.items():
                        if isinstance(row, dict):
                            norm = _normalize_profile({"id": pid, **row})
                            if norm:
                                loaded[norm["id"]] = norm
            except (OSError, ValueError, TypeError):
                # Keep the last good snapshot if the file is mid-edit with invalid JSON.
                if _profiles_cache and _profiles_cache[0] == key:
                    return dict(_profiles_cache[2])
        _profiles_cache = (key, stamp, loaded)
        return dict(loaded)


def profile(profile_id: str | None) -> dict[str, Any] | None:
    if not profile_id:
        return None
    return profiles().get(str(profile_id).strip().lower())


def profile_models(base_models: list[str] | None = None) -> list[str]:
    fallback = list(base_models) if base_models else list(DEFAULT_PROFILE_MODELS)
    out: list[str] = []
    for pid, prof in profiles().items():
        for slug in (prof["models"] or fallback):
            out.append(f"{pid}/{slug}")
    return list(dict.fromkeys(out))


def split_profile_model(model: str | None) -> tuple[dict[str, Any] | None, str]:
    """If *model* is `<profile_id>/<model>` for a configured profile, return `(profile, bare_model)`."""
    s = str(model or "")
    if "/" not in s:
        return None, s
    prefix, rest = s.split("/", 1)
    if not rest:
        return None, s
    prof = profile(prefix)
    return (prof, rest) if prof is not None else (None, s)


def _cred_state(config_dir: str) -> tuple[float, str]:
    path = os.path.join(config_dir, ".credentials.json")
    try:
        with open(path, "r", encoding="utf-8") as f:
            oauth = (json.load(f) or {}).get("claudeAiOauth") or {}
        exp_s = float(oauth.get("expiresAt") or 0) / 1000.0
        tok = str(oauth.get("accessToken") or "")
        digest = hashlib.sha256(tok.encode("utf-8")).hexdigest()[:16] if tok else ""
        return exp_s, digest
    except (OSError, ValueError, TypeError):
        return 0.0, ""


def _profile_sync_lock(pid: str) -> threading.Lock:
    with _sync_locks_guard:
        lock = _sync_locks.get(pid)
        if lock is None:
            lock = threading.Lock()
            _sync_locks[pid] = lock
        return lock


def ensure_profile_fresh(prof: dict[str, Any]) -> bool:
    """Run an optional `refresh_cmd` before expiry; return True only when `.credentials.json` changed."""
    rcmd = prof.get("refresh_cmd")
    if not rcmd:
        return False
    pid = prof["id"]
    cfg_dir = prof["config_dir"]
    margin_s = int(prof.get("refresh_margin_s", 900))
    exp_before, dig_before = _cred_state(cfg_dir)
    now = time.time()
    if (exp_before - now) > margin_s and dig_before:
        return False
    with _profile_sync_lock(pid):
        exp_before, dig_before = _cred_state(cfg_dir)
        now = time.time()
        remaining = exp_before - now
        if remaining > margin_s and dig_before:
            return False
        if remaining > 60 and (now - _last_sync_at.get(pid, 0.0)) < 60.0:
            return False
        _last_sync_at[pid] = now
        err_msg = None
        helper = rcmd[0]
        if os.path.isfile(helper) or shutil.which(helper):
            try:
                proc = subprocess.run(rcmd, capture_output=True, text=True, timeout=30)
                if proc.returncode != 0:
                    err_msg = (proc.stderr or proc.stdout or f"rc={proc.returncode}").strip()[:200]
            except Exception as exc:  # noqa: BLE001
                err_msg = str(exc)[:200]
        else:
            err_msg = f"refresh command not found: {helper}"
        exp_after, dig_after = _cred_state(cfg_dir)
        if prof.get("disallow_local_refresh") and ((exp_after - time.time()) <= 0 or not dig_after):
            detail = f" ({err_msg})" if err_msg else ""
            raise copilot.CopilotError(
                f"{prof['label']} Claude Code access token is expired even after syncing{detail}.",
                status=401,
            )
        return (exp_after, dig_after) != (exp_before, dig_before)


def profile_problem(profile_id: str, cfg: dict) -> str | None:
    if not valid(cfg):
        return CONFIG_ERROR
    if not shutil.which("claude") or importlib.util.find_spec("claude_agent_sdk") is None:
        return INSTALL
    prof = profile(profile_id)
    if prof is None:
        return f"Claude Code profile {profile_id!r} is not configured in {profiles_path()}."
    if not os.path.isdir(prof["config_dir"]):
        who = prof["email"] or prof["label"]
        return f"Claude Code profile directory for {who} does not exist: {prof['config_dir']}."
    return None


def profiles_status() -> list[dict[str, Any]]:
    """Safe profile metadata for diagnostics and UI (never returns credentials or tokens)."""
    now = time.time()
    out = []
    for pid, prof in profiles().items():
        err = profile_problem(pid, {})
        exp_s, dig = _cred_state(prof["config_dir"])
        out.append({
            "id": pid,
            "label": prof["label"],
            "email": prof["email"],
            "config_dir": prof["config_dir"],
            "models": [f"{pid}/{m}" for m in (prof["models"] or DEFAULT_PROFILE_MODELS)],
            "has_refresh_cmd": bool(prof.get("refresh_cmd")),
            "ready": err is None,
            "problem": err,
            "access_token_seconds_remaining": round(exp_s - now, 1) if exp_s and dig else None,
        })
    return out


def problem(cfg: dict) -> str | None:
    if not valid(cfg):
        return CONFIG_ERROR
    if not shutil.which("claude") or importlib.util.find_spec("claude_agent_sdk") is None:
        return INSTALL
    prof, _ = split_profile_model(cfg.get("model"))
    if prof is not None:
        return profile_problem(prof["id"], cfg)
    return None


class Bridge(copilot.Bridge):
    module = "freehand.claude_bridge"
    label = "Claude Agent"
    install = INSTALL
    supports_interrupt = True
    default_error_status = 502
    idle_seconds = 600  # Long shell commands can keep an MCP result pending between model requests.

    def account_identity(self) -> None:
        return None  # No Freehand credential or login cache to watch.

    def launch(self) -> tuple[str, dict[str, str]]:
        if problem({}):
            raise copilot.CopilotError(INSTALL)
        env = {k: v for k, v in os.environ.items() if not k.startswith(("ANTHROPIC_", "CLAUDE_CODE_USE_",
                                                                      "CLAUDE_CODE_OAUTH_TOKEN"))}
        env.pop("CLAUDE_CONFIG_DIR", None)
        return sys.executable, env


class ProfileBridge(Bridge):
    def __init__(self, profile_id: str) -> None:
        super().__init__()
        self.profile_id = str(profile_id).strip().lower()
        self.label = f"Claude Agent ({self.profile_id})"

    def launch(self) -> tuple[str, dict[str, str]]:
        err = profile_problem(self.profile_id, {})
        if err:
            raise copilot.CopilotError(err)
        prof = profile(self.profile_id)
        assert prof is not None
        ensure_profile_fresh(prof)
        env = {k: v for k, v in os.environ.items() if not k.startswith(("ANTHROPIC_", "CLAUDE_CODE_USE_",
                                                                      "CLAUDE_CODE_OAUTH_TOKEN"))}
        env["CLAUDE_CONFIG_DIR"] = prof["config_dir"]
        return sys.executable, env


_efforts: dict[str, list[str]] = {}


def efforts(model: str) -> list[str]:
    _, bare = split_profile_model(model)
    return list(_efforts.get(bare, ["low", "medium", "high", "xhigh", "max"]))


def models() -> list[str]:
    bridge = Bridge()
    try:
        records = bridge.request("models", timeout=30)
        for row in records:
            levels = row.get("efforts")
            if isinstance(levels, list):
                supported = [k for k in ("low", "medium", "high", "xhigh", "max") if k in levels]
                _efforts[row["slug"]] = _efforts[row["alias"]] = supported
        base = list(dict.fromkeys(row["slug"] for row in records))
        return list(dict.fromkeys(base + profile_models(base)))
    finally:
        bridge.close()
