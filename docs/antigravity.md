# Google Antigravity (experimental)

This experimental terminal provider uses the installed Google Antigravity CLI (`agy acp`, version **1.6.4 or newer**)
over the Agent Client Protocol (ACP) with Freehand-owned MCP tools. It is separate from the Gemini API key and Vertex
AI providers and requires no extra Python packages. Results are not directly comparable with Freehand’s API benchmarks.

Install Google Antigravity CLI (`agy` >= 1.6.4) and sign in through `agy`:

```sh
agy login
freehand login antigravity
freehand models --provider antigravity
freehand check --provider antigravity --model gemini-4-neon
freehand --provider antigravity --model gemini-4-neon
```

`freehand login antigravity` verifies the existing `agy` login; add `--default` to select it for new sessions.
The terminal `/login` menu can also verify and select Google Antigravity. Freehand never asks for, reads, or stores
Google Antigravity credentials. Log out with `agy logout`.

`check` sends a short task and executes a shell tool in a temporary directory. It consumes Antigravity quota.
`/model` lists the models `agy acp` advertises and their reasoning effort levels. Available models and efforts
depend on your Antigravity account and CLI version. Note that Orchestrator models (such as `gemini-pro-orchestrator`)
run Antigravity’s own planner/executor flow when selected.

## Isolation, permissions, and tool execution

Freehand runs the ACP adapter in a separate Python process. The adapter strips ambient `GEMINI_API_KEY`,
`GOOGLE_API_KEY`, and `GOOGLE_GENAI_USE_VERTEXAI` environment variables and rejects custom endpoints, API keys,
gateways, `request_extra`, and `max_output_tokens`.

`agy acp` runs in an empty temporary directory using a minimal custom agent profile (`excludeDefaultComponents: true`,
`tools: []`, `commandExecutionPolicy: "off"`) alongside strict built-in tool deny rules and no blanket MCP allow rule.
Freehand exposes its tools over an authenticated loopback-only Streamable HTTP MCP server with
`_meta: {"antigravity/alwaysLoad": true}` so `bash` is loaded directly (while accepting both direct `mcp_freehand_*`
and lazy `call_mcp_tool` permission shapes). Permission requests fail closed: each permitted Freehand tool call receives
a single-use `allow_once` grant bound to the active turn, tool name, and arguments, consumed once at MCP delivery.
The MCP server waits for results from Freehand and never runs shell commands itself. **Freehand still runs commands
with your permissions**, as with other providers.

## Known deviations and limits

- **System prompt:** ACP currently supports appending instructions (`systemPrompt.append`) rather than replacing
  Antigravity’s base harness instructions. The temporary custom agent sets `excludeDefaultComponents: true` to strip
  default prompt sections and built-in tools, though ACP does not expose the final assembled prompt for inspection.
- **Compaction:** The adapter sets `AGY_CLI_AUTO_COMPACT_OVERRIDE=99%` (unless already set in the environment) to keep
  Antigravity from compacting mid-session before Freehand decides to manage context. Raising the threshold reduces
  unexpected compaction in warm sessions, but does not completely rule it out near the context limit.
- **History replay:** Tool results, harness status notes, and follow-up messages reuse the warm ACP session while the
  transcript prefix, tools, model, prompt, and effort match (and the idle timer pauses while a tool result is pending).
  A transcript edit, model change, or closed worker starts a new ACP session and replays earlier messages serialized as
  JSON lines inside one user prompt (inline PNG, JPEG, WebP, and GIF images remain native ACP image blocks; remote image
  URLs are rejected). This loses native message boundaries on replay. Freehand still saves its own native session
  history and traces.
