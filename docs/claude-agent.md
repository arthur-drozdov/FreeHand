# Claude Agent (experimental)

This experimental terminal provider uses the installed `claude` binary through the Claude Agent SDK. It is not the
`anthropic` Messages API provider. Results are not directly comparable with Freehand’s API benchmarks.

Use an up-to-date Claude Code CLI and install the `claude-agent` extra. Claude Code 2.1.248 or newer is required
for verbatim prompts. The CLI must also support blocking failed tool hooks. Sign in through Claude Code:

```sh
uv tool install 'freehand-ai[claude-agent]'
claude auth login
freehand login claude-agent
freehand models --provider claude-agent
freehand check --provider claude-agent --model opus
freehand --provider claude-agent --model opus
```

`freehand login claude-agent` verifies the existing subscription; add `--default` to select it for new sessions.
The terminal `/login` menu can also verify and select Claude Code. Freehand never asks for a Claude token.
`check` sends a short task and executes a shell tool in a temporary directory. It consumes subscription usage.
`/model` lists the models Claude Code reports. You can also specify an exact model ID. The available models and
reasoning levels depend on Claude Code and your plan. Log out with `claude auth logout`.

Freehand runs the SDK in a separate Python process. The adapter checks Claude Code's account metadata before
sending a prompt. It does not read or store a Claude credential. The adapter strips Anthropic API environment
variables and rejects custom endpoints, API keys, gateways, and `request_extra`. `max_output_tokens` is forwarded as
`CLAUDE_CODE_MAX_OUTPUT_TOKENS`, including during compaction. Claude Code controls the effective limit.

Claude Code runs in a temporary directory with built-in tools, project settings and session persistence disabled.
Freehand's tool is registered with the SDK as an in-process MCP tool. Its callback waits for the result from
Freehand; it does not run a shell. **Freehand still runs commands with your permissions**, as with other providers.

A tool result and accompanying status notes can continue the pending SDK query when the transcript prefix, tools,
model, prompt and effort still match. Follow-up messages also reuse the SDK client while it is warm.
A transcript edit, model change or expired worker requires replay. Claude Code
accepts a user prompt rather than a Messages array, so previous text messages are serialized with role labels on
replay. This is not equivalent to native message history. Inline PNG, JPEG, WebP and GIF images are sent as
SDK image blocks. Remote image URLs are rejected. Freehand still saves its own
session history and traces. The SDK may add its own instructions or manage context separately.

## Multiple subscription profiles (hot-reloaded)

To use more than one Claude Code subscription account without overwriting `~/.claude`, create
`~/.freehand/claude-profiles.json` (or point `FREEHAND_CLAUDE_PROFILES` at a JSON file). Freehand
reloads this file automatically by `(mtime, size)` whenever models are listed or a turn starts — no
daemon restart is required:

```json
{
  "profiles": [
    {
      "id": "work",
      "label": "Work",
      "email": "you@company.com",
      "config_dir": "~/.claude-work"
    },
    {
      "id": "team",
      "label": "Team",
      "email": "team@company.com",
      "config_dir": "~/.claude-team",
      "refresh_cmd": ["/path/to/sync-oauth-helper", "--ensure-fresh"],
      "refresh_margin_s": 900,
      "disallow_local_refresh": true
    }
  ]
}
```

- Sign in once per profile with `CLAUDE_CONFIG_DIR=~/.claude-work claude auth login`.
- Each enabled profile exposes `<id>/<model>` entries (for example `work/opus` or `work/claude-sonnet-4-6`)
  alongside the default Claude Code models. Omit `models` to inherit the discovered model list, or set
  `"enabled": false` to hide a profile immediately.
- Switching between profiles mid-session swaps the underlying `ProfileBridge` cleanly on the next turn.
- If a profile's credentials are mirrored from another host (where Anthropic's single-use refresh tokens
  must remain owned by that host), set `refresh_cmd` and `"disallow_local_refresh": true` so Freehand
  syncs fresh tokens before expiry and fails closed with HTTP 401 rather than rotating the remote
  refresh token locally.
- `GET /api/claude-profiles` returns safe status metadata (`ready`, `problem`, `access_token_seconds_remaining`)
  without exposing tokens or secrets.
