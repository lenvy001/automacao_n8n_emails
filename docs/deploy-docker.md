# Deploy com Docker

Este projeto é um **workflow do n8n** (não um site estático). Para outras pessoas usarem, o caminho é:

1. **Repositório (recomendado)** — clonam e sobem com Docker.
2. **n8n em um servidor** (Render, Railway, Fly.io, VPS) — importam o workflow lá.

> O v4.10 usa **OpenAI** (`gpt-4o-mini`) como único modelo. Não há serviço de LLM local no compose: a chave fica na credencial **OpenAI API** dentro do n8n (criptografada pela `N8N_ENCRYPTION_KEY`), nunca no `.env` ou no git.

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

Depois abra `http://localhost:5678`, crie a conta de dono e:

1. Importe `workflows/demo-sem-credenciais.json` → **Execute workflow** (funciona sem nada).
2. Importe `workflows/0-preparar-data-tables.json` → **Execute workflow** (cria as 4 Data Tables).
3. Importe `workflows/gmail-classificar-e-salvar-vagas-v4.10.json` e configure Gmail + OpenAI.

> O workflow `0-preparar-data-tables.json` precisa ser executado **pela interface**. Os nodes de Data Table dependem de módulo que só existe na instância em execução — via `n8n execute` no CLI eles falham com `module is disabled`.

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
```

Abra http://localhost:5678, crie a conta do n8n e siga o `README.md` (credenciais Gmail/OpenAI + Data Tables + importar workflow).

### Conflito de portas

Se você já tem algo usando 5678, mude a porta **do host** no `.env`:

```ini
N8N_HOST_PORT=5679
WEBHOOK_URL=http://localhost:5679/
```

`N8N_HOST_PORT` é só a porta do seu computador. **Não** use `N8N_PORT` para isso: o n8n lê `N8N_PORT` como a porta interna dele, e uma variável de ambiente do sistema com esse nome teria prioridade sobre o `.env`.

Dentro da rede do Docker o n8n continua em `5678`.

### Requisitos de memória

- `n8n` + `task-runners` + `postgres`: ~1,2 GB. Sem modelo local, não há consumo extra de RAM.
- A IA roda na OpenAI (API), então não há download de modelo nem uso de disco para pesos.

### Se o banco (ou o n8n) não subir

| Sintoma | Causa | Correção |
| --- | --- | --- |
| `error while interpolating services.n8n.environment ... defina POSTGRES_PASSWORD no .env` | não existe `.env` (ou falta um dos obrigatórios) | rode `scripts/iniciar` — ele gera o `.env`; se você copiou do `.env.example`, preencha os 3 segredos |
| `password authentication failed for user "n8n"` no log do n8n | o volume `postgres_data` foi criado com outra senha (você regerou o `.env` depois) | `docker compose down -v` e suba de novo — **isso apaga o banco** |
| `Bind for 0.0.0.0:5678 failed: port is already allocated` | porta ocupada (outro n8n, ou uma variável `N8N_PORT` no sistema) | troque `N8N_HOST_PORT` no `.env` e ajuste `WEBHOOK_URL` |
| n8n em `Restarting` sem parar | Postgres não ficou `healthy` | `docker compose logs postgres` e `docker compose ps` |
| `password authentication failed` mas o `.env` está certo | `.env` com CRLF/espaço no fim, ou aspas no valor | deixe `CHAVE=valor` sem espaços e sem aspas |
| `ECONNREFUSED` para `postgres:5432` na primeira subida | Postgres ainda inicializando | espere o `healthcheck` (o `iniciar` já aguarda até 3 min) |

```bash
docker compose ps                      # quem está de pé
docker compose logs postgres           # erros de senha/volume
docker compose down -v && docker compose up -d   # recomeçar do zero (APAGA dados)
```

> **n8n instalado fora do Docker** (npm/serviço no Windows, por exemplo): se o `n8n.env` tem `DB_TYPE=postgresdb`, o n8n **não inicia** com o Postgres parado — ele não cai para SQLite. Suba o banco antes (`start-postgres.cmd` no caso da instalação local deste projeto) ou volte para `DB_TYPE=sqlite` com um `.n8n` novo.

## Comandos úteis

```bash
docker compose ps                  # status
docker compose logs -f n8n         # logs do n8n
docker compose restart n8n         # reiniciar n8n
docker compose down                # parar (mantém os dados)
docker compose down -v             # parar E APAGAR os dados (cuidado)
```

## Sobre os serviços

- **n8n**: porta 5678. Usa Postgres (não SQLite).
- **task-runners**: sidecar oficial `n8nio/runners` que executa o código dos Code nodes em **JavaScript e Python**. A imagem do n8n 2.x é "hardened" (Alpine mínimo, sem `apk`/`apt`), então **não dá para instalar Python nela** — sem este sidecar, Code nodes em Python falham com `Python 3 is missing`. A versão do runners precisa ser idêntica à do n8n.
- **postgres**: banco do n8n (workflows, credenciais criptografadas e Data Tables). Dados no volume `postgres_data`.

## Deploy em servidor (Render/Railway/Fly.io/VPS)

- Suba `n8n` + `task-runners` + `postgres` (rodam em qualquer lugar, com pouca memória).
- Configure a credencial **OpenAI API** dentro do n8n depois do deploy.
- Defina `N8N_HOST`, `N8N_PROTOCOL=https` e `WEBHOOK_URL` com o domínio público.
- **Nunca** exponha `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN` nem o `.env`.
- Recomendado em produção:
  - `EXECUTIONS_DATA_PRUNE=true` e `EXECUTIONS_DATA_MAX_AGE=168` (7 dias de histórico);
  - autenticação do n8n ativada;
  - backup periódico: `n8n export:workflow --backup --output=...` e `n8n export:entities`.

## Importar o workflow no n8n em Docker

Pelo terminal:

```bash
docker compose exec n8n n8n import:workflow --input=/workflows/gmail-classificar-e-salvar-vagas-v4.10.json
```

> A pasta `./workflows` é montada como somente leitura em `/workflows`.

Ou importe pela interface (Workflows → Import from File) usando o arquivo da pasta `workflows/`.
