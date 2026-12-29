# Google Antigravity (experimental)

This experimental terminal provider uses the installed Google Antigravity CLI (`agy acp`) over the Agent Client
Protocol (ACP) with Freehand-owned MCP tools. It is separate from the Gemini API key and Vertex AI providers and
requires no extra Python packages. Results are not directly comparable with Freehand’s API benchmarks.

Install Google Antigravity CLI (`agy`) and sign in through `agy`:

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
depend on your Antigravity account and CLI version.

Freehand runs the ACP adapter in a separate Python process. The adapter strips ambient `GEMINI_API_KEY`,
`GOOGLE_API_KEY`, and `GOOGLE_GENAI_USE_VERTEXAI` environment variables and rejects custom endpoints, API keys,
gateways, and `request_extra`.

`agy acp` runs in an empty temporary directory with Antigravity’s built-in tools denied. Freehand’s tools are exposed
over an authenticated loopback-only Streamable HTTP MCP server whose callbacks wait for results from Freehand; the
MCP server does not run shell commands. **Freehand still runs commands with your permissions**, as with other
providers.

Tool results, harness status notes, and follow-up messages reuse the warm ACP session while the transcript prefix,
tools, model, prompt, and effort match. A transcript edit, model change, or expired worker triggers a clean replay.
Inline PNG, JPEG, WebP, and GIF images are passed as ACP image blocks; remote image URLs are rejected. Freehand
still saves its own session history and traces.
