# claude-max-api-proxy

> Use your **Claude MAX subscription** with any OpenAI-compatible client — zero API costs.

Fork of [`atalovesyou/claude-max-api-proxy`](https://github.com/atalovesyou/claude-max-api-proxy) with patches for Linux/Docker and [OpenClaw](https://openclaw.ai).

---

## How it works

```
Your client (OpenClaw, curl, etc.)
        ↓  POST /v1/chat/completions
claude-max-api-proxy  (localhost:3456)
        ↓  spawn claude --print --model ...
Claude MAX subscription (your account)
```

The proxy exposes an OpenAI-compatible HTTP API. It converts messages to a text prompt, spawns the `claude` CLI subprocess, and streams the response back in OpenAI SSE format.

---

## Quick start

**Prerequisites:** Claude MAX subscription + Claude Code CLI installed and authenticated.

```bash
npm install -g @anthropic-ai/claude-code
claude auth login
```

**Install and run:**

```bash
npm install -g claude-max-api-proxy
claude-max-api          # starts on port 3456
```

**Test:**

```bash
curl http://localhost:3456/health

curl -sX POST http://localhost:3456/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"claude-sonnet-4","messages":[{"role":"user","content":"Hello!"}]}'
```

---

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/v1/models` | List available models |
| `POST` | `/v1/chat/completions` | Chat — streaming (`stream:true`) and non-streaming |

---

## Models

| Model string | Claude CLI |
|---|---|
| `claude-sonnet-4`, `claude-sonnet-4-6`, `sonnet` | `claude-sonnet-4-6` |
| `claude-haiku-4`, `claude-haiku-4-5`, `haiku` | `claude-haiku-4-5` |
| `claude-opus-4`, `claude-opus-4-5`, `opus` | `claude-opus-4-5` |
| `claude-max/claude-sonnet-4-6` *(OpenClaw)* | `claude-sonnet-4-6` |
| `claude-max/claude-haiku-4-5` *(OpenClaw)* | `claude-haiku-4-5` |

---

## Setup guides

- 📄 [Linux / Docker setup](docs/linux-docker-setup.md) — wrapper shell, post-restart hook, env vars
- 📄 [OpenClaw setup](docs/openclaw-setup.md) — `openclaw.json` config, model routing, troubleshooting
- 📄 [macOS auto-start](docs/macos-setup.md) — LaunchAgent for automatic startup

---

## Patches vs. original

### Fix: `[object Object]` in messages

OpenClaw sends `content` as `[{type:"text", text:"..."}]` (OpenAI spec), not a string. The original didn't handle this.

```ts
// src/adapter/openai-to-cli.ts
function extractTextContent(c: string | OpenAIContentPart[]): string {
  if (Array.isArray(c))
    return c.filter(p => p?.type === "text").map(p => p.text ?? "").join("\n");
  return c ?? "";
}
```

### Fix: Spawn crash (code -13) on Linux/Docker

`spawn("claude", ...)` can't execute symlinks with a shebang on Linux — causes EACCES (code -13).

**Solution:** create `/usr/local/bin/claude` as a real shell wrapper:
```bash
echo "#!/bin/sh\nexec node /path/to/cli.js \"\$@\"" > /usr/local/bin/claude
chmod +x /usr/local/bin/claude
```
And always set `cwd: "/home/node"` when spawning.

### Fix: Claude CLI approval prompts

Claude CLI asks for confirmation before each tool call by default. Fixed with:

```ts
// src/subprocess/manager.ts — buildArgs()
"--dangerously-skip-permissions",
```

### Specific model versions

Updated `MODEL_MAP` to route to exact model versions (`claude-sonnet-4-6`, `claude-haiku-4-5`) instead of generic names, plus `claude-max/` prefix support for OpenClaw.

---

## Project structure

```
src/                    ← TypeScript source
├── adapter/
│   ├── openai-to-cli.ts   ← OpenAI request → Claude CLI prompt  [patched]
│   └── cli-to-openai.ts   ← Claude CLI output → OpenAI response
├── server/
│   ├── index.ts           ← Express server
│   ├── routes.ts          ← Route handlers
│   └── standalone.ts      ← CLI entry point
├── session/
│   └── manager.ts         ← Conversation session mapping
├── subprocess/
│   └── manager.ts         ← Claude CLI subprocess lifecycle      [patched]
├── types/
│   └── claude-cli.ts      ← TypeScript types for CLI JSON output
└── index.ts               ← Public exports
dist/                   ← Compiled output (not committed)
docs/                   ← Setup guides
```

---

## Development

```bash
git clone https://github.com/saraivabr/claude-max-api-proxy
cd claude-max-api-proxy
npm install
npm run build       # compile TypeScript → dist/
npm run dev         # watch mode
npm start           # run compiled server
```

---

## Credits

- Original: [`atalovesyou/claude-max-api-proxy`](https://github.com/atalovesyou/claude-max-api-proxy)
- Fork and patches: [saraivabr](https://github.com/saraivabr)

## License

[MIT](LICENSE)
