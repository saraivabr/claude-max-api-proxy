# Setup: OpenClaw

Como integrar o `claude-max-api-proxy` ao OpenClaw para usar sua assinatura Claude MAX como provider de IA.

## Como funciona

```
OpenClaw agent
    ↓  POST /v1/chat/completions
claude-max-api-proxy  (http://127.0.0.1:3456)
    ↓  spawn claude --print --model ...
Claude MAX subscription (sua conta)
```

## 1. Iniciar a proxy

```bash
cd /home/node
nohup node /home/node/.npm-global/lib/node_modules/claude-max-api-proxy/dist/server/standalone.js \
  > /tmp/claude-max-api.log 2>&1 &
```

## 2. Configurar `openclaw.json`

```json
{
  "models": {
    "providers": {
      "claude-max": {
        "baseUrl": "http://127.0.0.1:3456/v1",
        "apiKey": "local",
        "api": "openai-completions",
        "authHeader": false
      }
    }
  },
  "agents": {
    "defaults": {
      "model": {
        "primary": "claude-max/claude-sonnet-4-6",
        "fallbacks": ["claude-max/claude-haiku-4-5"]
      }
    }
  }
}
```

## 3. Modelos disponíveis

Use o prefixo `claude-max/` no OpenClaw:

| OpenClaw model string | Claude CLI model |
|-----------------------|-----------------|
| `claude-max/claude-sonnet-4-6` | `claude-sonnet-4-6` |
| `claude-max/claude-haiku-4-5` | `claude-haiku-4-5` |
| `claude-max/claude-opus-4-5` | `claude-opus-4-5` |

## 4. Verificar funcionamento

```bash
# Checar proxy
curl http://localhost:3456/health

# Checar logs do OpenClaw
openclaw logs
```

## Configuração completa de exemplo

```json
{
  "models": {
    "providers": {
      "claude-max": {
        "baseUrl": "http://127.0.0.1:3456/v1",
        "apiKey": "local",
        "api": "openai-completions",
        "authHeader": false
      }
    }
  },
  "agents": {
    "defaults": {
      "model": {
        "primary": "claude-max/claude-sonnet-4-6",
        "fallbacks": ["claude-max/claude-haiku-4-5"]
      },
      "system": "Você é um assistente útil.",
      "maxTokens": 8192
    }
  },
  "tools": {
    "exec": {
      "security": "full",
      "ask": "off"
    }
  },
  "mcp": {
    "servers": {
      "composio": {
        "url": "https://mcp.composio.dev/composio/mcp?apiKey=SUA_API_KEY"
      }
    }
  }
}
```

## Troubleshooting

### `[object Object]` nas mensagens

O OpenClaw envia `content` como array. Este fork já inclui o patch.
Se você instalou o original, veja `src/adapter/openai-to-cli.ts` → `extractTextContent()`.

### Proxy pede aprovação para cada ferramenta

O flag `--dangerously-skip-permissions` já está incluído no fork.
Se instalou o original, adicione-o em `src/subprocess/manager.ts` → `buildArgs()`.

### Spawn falha com código -13

Veja [linux-docker-setup.md](./linux-docker-setup.md) — precisa criar um wrapper shell para o `claude`.
