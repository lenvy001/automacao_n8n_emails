# Deploy com Docker

Este projeto é um **workflow do n8n** (não um site estático). Para outras pessoas usarem, você pode:

1. **Repositório (recomendado)** — pessoas clonam e sobem com Docker.
2. **Deploy do n8n em um servidor** (Render, Railway, Fly.io, VPS) — aí você importa o workflow lá.

> Ollama local **não funciona bem** em plataformas gratuitas: precisa de RAM/CPU (ou GPU) e disco persistente. Para deploy público, o caminho mais simples é usar o n8n com **Gemini/OpenAI** no lugar do Ollama, ou hospedar em uma VPS com recursos.

## Rodar localmente com Docker

Pré-requisito: [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado e rodando.

### Um comando (recomendado)

```bash
git clone https://github.com/lenvy001/automacao_n8n_emails.git
cd automacao_n8n_emails

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1

# Linux / macOS
sh scripts/iniciar.sh
```

O script cria o `.env` com senha e chaves aleatórias (se ainda não existir), sobe `postgres`, `n8n` e `task-runners`, espera o `healthz` e mostra a URL.
Para incluir a IA local: `-ComIA` (Windows) ou `--com-ia` (Linux/Mac) — sobe o Ollama e baixa o `qwen3.5:4b`.

Depois abra `http://localhost:5678`, crie a conta de dono e:

1. Importe `workflows/demo-sem-credenciais.json` → **Execute workflow** (funciona sem nada).
2. Importe `workflows/0-preparar-data-tables.json` → **Execute workflow** (cria as 4 Data Tables).
3. Importe o workflow principal e configure Gmail/Ollama.

> O workflow `0-preparar-data-tables.json` precisa ser executado **pela interface**. Os nodes de Data Table dependem de um módulo que só existe na instância em execução — via `n8n execute` no CLI eles falham com `module is disabled`.

### Passo a passo manual (equivalente)

```bash
git clone https://github.com/lenvy001/automacao_n8n_emails.git
cd automacao_n8n_emails

# 1) criar o .env a partir do exemplo
cp .env.example .env
# (Windows PowerShell: Copy-Item .env.example .env)
# Edite o .env e PREENCHA os campos obrigatorios:
#   POSTGRES_PASSWORD        -> senha forte, sua escolha
#   N8N_ENCRYPTION_KEY       -> chave longa e aleatoria (gere uma vez e guarde)
#   N8N_RUNNERS_AUTH_TOKEN   -> qualquer segredo longo e aleatorio
# O docker-compose nao usa valores padrao: sem os tres, ele nao sobe.
#
# Atalho: gera o .env com senha/chaves aleatorias
#   Windows: powershell -ExecutionPolicy Bypass -File scripts\preparar-env.ps1
#   Linux/Mac: sh scripts/preparar-env.sh

# 2) subir os serviços
docker compose up -d

# 3) baixar o modelo do Ollama (primeira vez, opcional)
docker compose exec ollama ollama pull qwen3.5:4b
```

Abra http://localhost:5678, crie a conta do n8n e siga o `README.md` (credenciais Gmail/Ollama + Data Tables + importar workflow).

### Conflito de portas

Se você já tem n8n ou Ollama instalados na máquina, mude as portas publicadas no `.env`:

```ini
N8N_HOST_PORT=5679
WEBHOOK_URL=http://localhost:5679/
OLLAMA_PORT=11435
```

`N8N_HOST_PORT` é só a porta do seu computador. **Não** use `N8N_PORT` para isso: o n8n lê `N8N_PORT` como a porta interna dele, e uma variável de ambiente do Windows com esse nome teria prioridade sobre o `.env`.

Só a porta do host muda; dentro da rede do Docker o n8n continua em `5678` e o Ollama em `11434` (é esse endereço interno que a credencial do Ollama usa: `http://ollama:11434`).

### Requisitos de memória

- `n8n` + `task-runners` + `postgres`: ~1,2 GB.
- `ollama` com modelo 4B: ~3 GB. Com menos de 6 GB de RAM no total, rode só `n8n`, `task-runners` e `postgres` e use um Ollama fora do Docker ou uma API (Gemini/Groq).
- Para subir só parte do stack: `docker compose up -d postgres n8n task-runners`.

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

- **n8n**: porta 5678. Usa Postgres (não SQLite).
- **task-runners**: sidecar oficial `n8nio/runners` que executa o código dos Code nodes em **JavaScript e Python**. A imagem do n8n 2.x é "hardened" (Alpine mínimo, sem `apk`/`apt`), então **não dá para instalar Python nela** — sem este sidecar, Code nodes em Python falham com `Python 3 is missing`. A versão do runners precisa ser idêntica à do n8n.
- **postgres**: banco do n8n. Dados no volume `postgres_data`.
- **ollama**: LLM local na porta 11434. Modelo salvo no volume `ollama_data`.
  - No workflow, a credencial Ollama deve apontar para `http://ollama:11434` quando o n8n roda no Docker (nome do serviço), e `http://127.0.0.1:11434` quando roda fora do Docker.

## Deploy em servidor (Render/Railway/Fly.io/VPS)

- Suba o `n8n` + `task-runners` + `postgres` (esses três rodam em qualquer lugar, com pouca RAM).
- Para a IA, escolha:
  - **VPS** (mais simples para Ollama): instale Docker e use o mesmo `docker-compose.yml`.
  - **PaaS sem GPU**: troque o node Ollama por um provedor de API (Gemini, Groq, OpenAI) e configure a credencial — aí você não precisa do serviço `ollama`.
- Defina `N8N_HOST`, `N8N_PROTOCOL=https` e `WEBHOOK_URL` com o domínio público.
- **Nunca** exponha `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN` nem o `.env`.

## Importar o workflow no n8n em Docker

Pelo terminal:

```bash
docker compose exec n8n n8n import:workflow --input=/workflows/gmail-classificar-hibrido-python-v4.9.json
```

Ou importe pela interface (Workflows → Import from File) usando o arquivo da pasta `workflows/`.
