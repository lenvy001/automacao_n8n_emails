#!/usr/bin/env sh
# Gera o .env a partir do .env.example com senha e chaves aleatorias.
# Uso: sh scripts/preparar-env.sh
# Nao sobrescreve um .env existente.
set -e

raiz=$(cd "$(dirname "$0")/.." && pwd)
destino="$raiz/.env"
exemplo="$raiz/.env.example"

[ -f "$exemplo" ] || { echo "ERRO: $exemplo nao encontrado"; exit 1; }
if [ -f "$destino" ]; then echo "Ja existe $destino - nada alterado."; exit 0; fi

segredo() {
  # 48 caracteres alfanumericos
  LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | dd bs=1 count="$1" 2>/dev/null
}

senha=$(segredo 32)
chave=$(segredo 48)
token=$(segredo 40)

while IFS= read -r linha || [ -n "$linha" ]; do
  case "$linha" in
    POSTGRES_PASSWORD=) echo "POSTGRES_PASSWORD=$senha" ;;
    N8N_ENCRYPTION_KEY=) echo "N8N_ENCRYPTION_KEY=$chave" ;;
    N8N_RUNNERS_AUTH_TOKEN=) echo "N8N_RUNNERS_AUTH_TOKEN=$token" ;;
    *) echo "$linha" ;;
  esac
done < "$exemplo" > "$destino"

echo "Criado $destino"
echo "Senha e chaves geradas aleatoriamente (nao exibidas)."
echo "Guarde essa chave: sem ela as credenciais salvas no n8n nao abrem."
