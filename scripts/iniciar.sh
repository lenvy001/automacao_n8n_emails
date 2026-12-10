#!/usr/bin/env sh
# Sobe o n8n + task runners em um comando. Banco: SQLite dentro do volume n8n_data.
# Uso: sh scripts/iniciar.sh
# No Windows sem WSL/Git Bash use: powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1
set -e

raiz=$(cd "$(dirname "$0")/.." && pwd)
cd "$raiz"

if ! command -v docker >/dev/null 2>&1; then
  echo "ERRO: Docker nao encontrado. Instale o Docker e tente de novo."
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "ERRO: o daemon do Docker nao esta respondendo. Abra o Docker Desktop (ou inicie o servico) e rode de novo."
  exit 1
fi

if [ ! -f .env ]; then
  echo "==> .env nao existe, gerando com segredos aleatorios"
  sh scripts/preparar-env.sh
fi

# .env copiado do .env.example sem preencher derruba o compose com uma mensagem
# pouco obvia: avise antes de tentar subir.
faltando=""
for chave in N8N_ENCRYPTION_KEY N8N_RUNNERS_AUTH_TOKEN; do
  grep -qE "^${chave}=..*" .env || faltando="$faltando $chave"
done
if [ -n "$faltando" ]; then
  echo "ERRO: o .env existe mas esta sem:$faltando"
  echo "Preencha esses campos ou apague o arquivo e rode de novo (gera aleatorio):"
  echo "  rm .env && sh scripts/iniciar.sh"
  exit 1
fi

porta=$(grep -E '^N8N_HOST_PORT=' .env | cut -d= -f2)
porta=${porta:-5678}

echo "==> subindo n8n e task-runners (banco SQLite no volume n8n_data)"
docker compose up -d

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

echo ""
echo "Pronto. Abra http://localhost:$porta e crie a conta de dono."
echo "Depois: importe workflows/demo-sem-credenciais.json (nao precisa de nada)"
echo "        e rode o workflow para ver a classificacao funcionando."
echo "Para o fluxo real: workflows/0-preparar-data-tables.json,"
echo "        depois workflows/gmail-classificar-e-salvar-vagas-v4.10.json."
