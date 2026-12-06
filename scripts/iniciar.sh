#!/usr/bin/env sh
# Sobe o n8n + Postgres + task runners em um comando.
# Uso:
#   sh scripts/iniciar.sh            # sem Ollama (usa pouca RAM)
#   sh scripts/iniciar.sh --com-ia   # sobe o Ollama e baixa o modelo
set -e

raiz=$(cd "$(dirname "$0")/.." && pwd)
cd "$raiz"

com_ia=0
[ "$1" = "--com-ia" ] && com_ia=1

if [ ! -f .env ]; then
  echo "==> .env nao existe, gerando com segredos aleatorios"
  sh scripts/preparar-env.sh
fi

porta=$(grep -E '^N8N_HOST_PORT=' .env | cut -d= -f2)
porta=${porta:-5678}

echo "==> subindo postgres, n8n e task-runners"
if [ "$com_ia" = "1" ]; then
  docker compose up -d postgres n8n task-runners ollama
else
  docker compose up -d postgres n8n task-runners
fi

echo "==> esperando o n8n responder em http://localhost:$porta"
i=0
while [ "$i" -lt 60 ]; do
  if docker compose ps n8n 2>/dev/null | grep -q 'Up'; then
    if command -v curl >/dev/null 2>&1; then
      if curl -fsS "http://localhost:$porta/healthz" >/dev/null 2>&1; then break; fi
    else
      sleep 25; break
    fi
  fi
  i=$((i + 1))
  sleep 3
done

if [ "$com_ia" = "1" ]; then
  echo "==> baixando o modelo de IA (pode demorar alguns minutos)"
  docker compose exec -T ollama ollama pull qwen3.5:4b || true
fi

echo ""
echo "Pronto. Abra http://localhost:$porta e crie a conta de dono."
echo "Depois: importe workflows/demo-sem-credenciais.json (nao precisa de nada)"
echo "        e rode o workflow para ver a classificacao funcionando."
