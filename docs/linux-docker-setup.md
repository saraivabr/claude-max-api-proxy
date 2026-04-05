# Setup: Linux / Docker

Guia para configurar o `claude-max-api-proxy` em ambientes Linux e Docker.

## Pré-requisitos

- Node.js ≥ 20
- Claude MAX subscription
- Claude Code CLI instalado e autenticado

```bash
npm install -g @anthropic-ai/claude-code
claude auth login
```

## Problema: spawn -13 (EACCES) no Linux/Docker

No Linux, o `npm install -g` instala o `claude` como **symlink** apontando para `cli.js`.
O Node.js não consegue executar um symlink com shebang (`#!/usr/bin/env node`) diretamente via `spawn()`, resultando em código de saída `-13` (EACCES).

**Solução — criar um wrapper shell real:**

```bash
CLAUDE_CLI=$(node -e "console.log(require.resolve('@anthropic-ai/claude-code/cli'))" 2>/dev/null \
  || echo "/home/node/.npm-global/lib/node_modules/@anthropic-ai/claude-code/cli.js")

cat > /usr/local/bin/claude << EOF
#!/bin/sh
exec node $CLAUDE_CLI "\$@"
EOF
chmod +x /usr/local/bin/claude
```

Verifique:
```bash
claude --version
```

## Iniciar a proxy

```bash
cd /home/node
nohup node /path/to/claude-max-api-proxy/dist/server/standalone.js > /tmp/claude-max-api.log 2>&1 &
echo "PID: $!"
```

Testar:
```bash
curl http://localhost:3456/health
```

## Docker — persistência entre reinicializações

Em containers Docker, os arquivos instalados fora de volumes montados são perdidos ao reiniciar.
Adicione ao seu `post-restart.sh`:

```bash
#!/bin/bash
# 1. Recriar wrapper claude
CLAUDE_CLI=$(node -e "console.log(require.resolve('@anthropic-ai/claude-code/cli'))" 2>/dev/null \
  || echo "/home/node/.npm-global/lib/node_modules/@anthropic-ai/claude-code/cli.js")
echo "#!/bin/sh\nexec node $CLAUDE_CLI \"\$@\"" > /usr/local/bin/claude
chmod +x /usr/local/bin/claude

# 2. Iniciar proxy
cd /home/node
nohup node /home/node/.npm-global/lib/node_modules/claude-max-api-proxy/dist/server/standalone.js \
  > /tmp/claude-max-api.log 2>&1 &
echo "Proxy started (PID: $!)"
```

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `PORT` | `3456` | Porta do servidor |
| `DEBUG` | não definido | Ativar logging de requests |

```bash
PORT=4000 DEBUG=1 node dist/server/standalone.js
```

## Verificar logs

```bash
tail -f /tmp/claude-max-api.log
```

## Testar a API

```bash
# Health check
curl http://localhost:3456/health

# Listar modelos
curl http://localhost:3456/v1/models

# Chat
curl -sX POST http://localhost:3456/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-sonnet-4",
    "messages": [{"role": "user", "content": "Olá!"}]
  }' | jq .

# Chat com streaming
curl -sX POST http://localhost:3456/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-haiku-4",
    "messages": [{"role": "user", "content": "Olá!"}],
    "stream": true
  }'
```
