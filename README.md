# claude-max-api-proxy

**Use your Claude Max subscription with any OpenAI-compatible client — zero API costs.**

Fork de [`atalovesyou/claude-max-api-proxy`](https://github.com/atalovesyou/claude-max-api-proxy) com patches para uso com OpenClaw + Claude MAX.

---

## Como funciona

```
OpenClaw / qualquer cliente OpenAI
         ↓
    POST /v1/chat/completions
         ↓
   claude-max-api-proxy  (este projeto)
         ↓
   claude --print --model claude-sonnet-4-6 (subprocess)
         ↓
   Sua assinatura Claude MAX
```

A proxy sobe um servidor HTTP que imita a API da OpenAI. Converte as mensagens no formato OpenAI para um prompt de texto, spawna o `claude` CLI, e devolve a resposta no formato OpenAI streaming (SSE).

---

## Patches aplicados (vs. original)

### 1. Fix: `[object Object]` nas respostas

O OpenClaw envia `content` como array `[{type:"text", text:"..."}]` (spec OpenAI), não string. O original não tratava isso.

```js
// adapter/openai-to-cli.js
function extractTextContent(c) {
    if (Array.isArray(c)) return c.filter(p => p && p.type === 'text').map(p => p.text || '').join('\n');
    return c || '';
}
```

### 2. Fix: Crash código -13 no Linux/Docker

`spawn("claude", ...)` em Node.js não consegue executar symlinks com shebang (`#!/usr/bin/env node`). No Docker/Linux isso causa EACCES (código -13).

**Solução:** criar `/usr/local/bin/claude` como shell wrapper real:

```bash
#!/bin/sh
exec node /home/node/.npm-global/lib/node_modules/@anthropic-ai/claude-code/cli.js "$@"
```

E iniciar o proxy sempre com `cwd: "/home/node"` (não `/root`).

### 3. Models: versões específicas

O original usava nomes genéricos. Atualizado para versões específicas:

| Entrada | Modelo CLI |
|---------|-----------|
| `claude-sonnet-4-6`, `sonnet`, `claude-sonnet-4` | `claude-sonnet-4-6` |
| `claude-haiku-4-5`, `haiku`, `claude-haiku-4` | `claude-haiku-4-5` |
| `claude-opus-4-5`, `opus`, `claude-opus-4` | `claude-opus-4-5` |
| `claude-max/claude-sonnet-4-6` (OpenClaw) | `claude-sonnet-4-6` |

### 4. Fix: Aprovação a cada ferramenta bash

O Claude CLI pede confirmação interativa para cada tool call por padrão.

```js
// subprocess/manager.js — buildArgs()
"--dangerously-skip-permissions", // No approval prompts
```

---

## Setup

### Pré-requisitos

- Claude MAX subscription
- Claude Code CLI instalado e autenticado:
  ```bash
  npm install -g @anthropic-ai/claude-code
  claude auth login
  ```

### Instalar

```bash
npm install -g claude-max-api-proxy
# ou
git clone https://github.com/saraivabr/claude-max-api-proxy
cd claude-max-api-proxy && npm install
```

### Criar wrapper `/usr/local/bin/claude` (Linux/Docker)

```bash
CLAUDE_CLI=$(node -e "require.resolve('@anthropic-ai/claude-code/cli')" 2>/dev/null || echo "/home/node/.npm-global/lib/node_modules/@anthropic-ai/claude-code/cli.js")
echo "#!/bin/sh\nexec node $CLAUDE_CLI \"\$@\"" > /usr/local/bin/claude
chmod +x /usr/local/bin/claude
```

### Iniciar

```bash
cd /home/node && node /path/to/claude-max-api-proxy/dist/server/standalone.js
# ou
claude-max-api
```

Servidor sobe em `http://localhost:3456`.

---

## Endpoints

| Endpoint | Método | Descrição |
|----------|--------|-----------|
| `/health` | GET | Health check |
| `/v1/models` | GET | Modelos disponíveis |
| `/v1/chat/completions` | POST | Chat (streaming e não-streaming) |

---

## Configuração OpenClaw

Em `openclaw.json`:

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

---

## Arquitetura

```
dist/
├── adapter/
│   ├── openai-to-cli.js    ← Converte mensagens OpenAI → prompt CLI  [PATCHED]
│   └── cli-to-openai.js    ← Converte resposta CLI → formato OpenAI
├── subprocess/
│   └── manager.js          ← Spawn do claude CLI                     [PATCHED]
├── server/
│   ├── index.js            ← Express server
│   ├── routes.js           ← Handlers das rotas
│   └── standalone.js       ← Entry point
├── session/
│   └── manager.js          ← Mapeamento de sessões
├── types/
│   └── claude-cli.js       ← Type guards para output do CLI
└── index.js                ← Exports do plugin OpenClaw
```

---

## Créditos

- Original: [`atalovesyou/claude-max-api-proxy`](https://github.com/atalovesyou/claude-max-api-proxy)
- Patches: [saraivabr](https://github.com/saraivabr)

## Licença

MIT
