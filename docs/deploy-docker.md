# Deploy com Docker

Este projeto é um **workflow do n8n** (não um site estático). Para outras pessoas usarem, você pode:

1. **Repositório (recomendado)** — pessoas clonam e sobem com Docker.
2. **Deploy do n8n em um servidor** (Render, Railway, Fly.io, VPS) — aí você importa o workflow lá.

> Ollama local **não funciona bem** em plataformas gratuitas: precisa de RAM/CPU (ou GPU) e disco persistente. Para deploy público, o caminho mais simples é usar o n8n com **Gemini/OpenAI** no lugar do Ollama, ou hospedar em uma VPS com recursos.

## Rodar localmente com Docker

Pré-requisito: [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado e rodando.

```bash
git clone https://github.com/lenvy001/automacao_n8n_emails.git
cd automacao_n8n_emails

# 1) criar o .env a partir do exemplo
cp .env.example .env
# (Windows PowerShell: Copy-Item .env.example .env)
# Edite o .env e PREENCHA os dois campos obrigatorios:
#   POSTGRES_PASSWORD   -> senha forte, sua escolha
#   N8N_ENCRYPTION_KEY  -> chave longa e aleatoria (gere uma vez e guarde)
# O docker-compose nao usa valores padrao: sem os dois, ele nao sobe.

# 2) subir os serviços
docker compose up -d

# 3) baixar o modelo do Ollama (primeira vez)
docker compose exec ollama ollama pull qwen3.5:4b
```

Abra http://localhost:5678, crie a conta do n8n e siga o `README.md` (credenciais Gmail/Ollama + Data Tables + importar workflow).

## Comandos úteis

```bash
docker compose ps                  # status
docker compose logs -f n8n         # logs do n8n
docker compose logs -f ollama      # logs do Ollama
docker compose restart n8n         # reiniciar n8n
docker compose down                # parar (mantém os dados)
docker compose down -v             # parar E APAGAR os dados (cuidado)
```

## Sobre os serviços

- **n8n**: porta 5678. Usa Postgres (não SQLite). Python nativo do Code node habilitado.
- **postgres**: banco do n8n. Dados no volume `postgres_data`.
- **ollama**: LLM local na porta 11434. Modelo salvo no volume `ollama_data`.
  - No workflow, a credencial Ollama deve apontar para `http://ollama:11434` quando o n8n roda no Docker (nome do serviço), e `http://127.0.0.1:11434` quando roda fora do Docker.

## Deploy em servidor (Render/Railway/Fly.io/VPS)

- Suba o `n8n` + `postgres` (esses dois rodam em qualquer lugar).
- Para a IA, escolha:
  - **VPS** (mais simples para Ollama): instale Docker e use o mesmo `docker-compose.yml`.
  - **PaaS sem GPU**: troque o node Ollama por um provedor de API (Gemini, Groq, OpenAI) e configure a credencial — aí você não precisa do serviço `ollama`.
- Defina `N8N_HOST`, `N8N_PROTOCOL=https` e `WEBHOOK_URL` com o domínio público.
- **Nunca** exponha `N8N_ENCRYPTION_KEY` nem o `.env`.

## Importar o workflow no n8n em Docker

Pelo terminal:

```bash
docker compose exec n8n n8n import:workflow --input=/workflows/gmail-classificar-hibrido-python-v4.9.json
```

Ou importe pela interface (Workflows → Import from File) usando o arquivo da pasta `workflows/`.
