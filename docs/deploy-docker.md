# Deploy com Docker

Este projeto é um **workflow do n8n** (não um site estático). Para outras pessoas usarem, o caminho é:

1. **Repositório (recomendado)** — clonam e sobem com Docker.
2. **n8n em um servidor** (Render, Railway, Fly.io, VPS) — importam o workflow lá.

> O v4.10 usa **OpenAI** (`gpt-4o-mini`) como único modelo. Não há LLM local: a chave fica na credencial **OpenAI API** dentro do n8n (criptografada pela `N8N_ENCRYPTION_KEY`), nunca no `.env` ou no git.
>
> O banco é **SQLite**, o padrão do n8n self-hosted: um arquivo dentro do volume `n8n_data`. Não existe container de banco, senha de banco nem `healthcheck` de Postgres para dar errado.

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

O script cria o `.env` com as chaves aleatórias (se ainda não existir), sobe `n8n` + `task-runners`, espera o `healthz` e mostra a URL.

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
#   N8N_ENCRYPTION_KEY       -> chave longa e aleatoria (gere uma vez e guarde)
#   N8N_RUNNERS_AUTH_TOKEN   -> qualquer segredo longo e aleatorio
# O docker-compose nao usa valores padrao: sem os dois, ele nao sobe.
#
# Atalho: gera o .env com chaves aleatorias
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

- `n8n` + `task-runners`: ~700 MB. Sem container de banco e sem modelo local.
- A IA roda na OpenAI (API), então não há download de modelo nem uso de disco para pesos.

### Se o n8n não subir

| Sintoma | Causa | Correção |
| --- | --- | --- |
| `error while interpolating services.n8n.environment ... defina N8N_ENCRYPTION_KEY no .env` | não existe `.env` (ou falta uma das chaves) | rode `scripts/iniciar` — ele gera o `.env`; se você copiou do `.env.example`, preencha as 2 chaves |
| `Bind for 0.0.0.0:5678 failed: port is already allocated` | porta ocupada (outro n8n, ou uma variável `N8N_PORT` no sistema) | troque `N8N_HOST_PORT` no `.env` e ajuste `WEBHOOK_URL` |
| `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine` | Docker Desktop fechado | abra o Docker Desktop e espere o ícone ficar verde |
| `HCS_E_HYPERV_NOT_INSTALLED` / `WSL2 não pode ser iniciado porque a virtualização não está habilitada` | o hipervisor do Windows está desligado no boot (`bcdedit` mostra `hypervisorlaunchtype Off`) | como admin: `bcdedit /set hypervisorlaunchtype auto`, reinicie e confirme com `wsl -d docker-desktop -- echo ok` |
| Docker Desktop não sai de "starting" | Virtual Machine Platform/WSL desatualizado ou VirtualBox/VMware antigo disputando o hipervisor | `wsl --update`; desative o hipervisor de outro programa ou use o backend Hyper-V |
| n8n em `Restarting` sem parar | chave/volume corrompido ou versão incompatível | `docker compose logs -f n8n` |
| `Python 3 is missing` ao rodar um Code node | `task-runners` não subiu | `docker compose ps` → precisa mostrar `task-runners` Up; versão igual à do n8n |
| `SQLITE_READONLY` / `unable to open database file` | volume `n8n_data` com dono/permissão errada | `docker compose down` e recriar o volume; em Linux, evite montar host path no lugar do volume |

```bash
docker compose ps                       # quem está de pé
docker compose logs -f n8n              # log do n8n
docker compose down && docker compose up -d   # reiniciar (mantém os dados)
docker compose down -v                  # APAGA o volume (banco, credenciais, tabelas)
```

> **n8n instalado fora do Docker** (npm/serviço no Windows, por exemplo): aqui também o mais simples é SQLite. Se o `n8n.env` tiver `DB_TYPE=postgresdb`, o n8n **não inicia** com o Postgres parado — ele não cai para SQLite sozinho. Troque para `DB_TYPE=sqlite` ou suba o banco antes.

## Onde ficam os dados

Tudo num único volume Docker, `n8n_data` → `/home/node/.n8n`:

| Arquivo | Conteúdo |
| --- | --- |
| `database.sqlite` | workflows, credenciais criptografadas, execuções **e Data Tables** |
| `config` | configuração da instância |

Backup = copiar o volume com o n8n parado (o SQLite tem arquivos `-wal`/`-shm`, copiar com ele rodando pode gerar arquivo inconsistente):

```bash
docker compose stop n8n
docker run --rm -v automacao_n8n_emails_n8n_data:/dados -v "$PWD":/backup alpine \
  tar czf /backup/n8n-backup.tar.gz -C /dados .
docker compose start n8n
```

Alternativa oficial (workflows + credenciais + entidades):

```bash
docker compose exec n8n n8n export:workflow --backup --output=/home/node/.n8n/backup/
docker compose exec n8n n8n export:entities --outputDir=/home/node/.n8n/backup/
```

> O nome do volume começa com o nome da pasta (aqui `automacao_n8n_emails_n8n_data`). Confirme com `docker volume ls`.

## Comandos úteis

```bash
docker compose ps                  # status
docker compose logs -f n8n         # logs do n8n
docker compose restart n8n         # reiniciar n8n
docker compose down                # parar (mantém os dados)
docker compose down -v             # parar E APAGAR os dados (cuidado)
```

## Sobre os serviços

- **n8n**: porta 5678. Banco SQLite no volume `n8n_data`.
- **task-runners**: sidecar oficial `n8nio/runners` que executa o código dos Code nodes em **JavaScript e Python**. A imagem do n8n 2.x é "hardened" (Alpine mínimo, sem `apk`/`apt`), então **não dá para instalar Python nela** — sem este sidecar, Code nodes em Python falham com `Python 3 is missing`. A versão do runners precisa ser idêntica à do n8n.

## Deploy em servidor (Render/Railway/Fly.io/VPS)

- Suba `n8n` + `task-runners` e mantenha o volume persistente (sem volume, perde workflows e credenciais a cada deploy).
- Configure a credencial **OpenAI API** dentro do n8n depois do deploy.
- Defina `N8N_HOST`, `N8N_PROTOCOL=https` e `WEBHOOK_URL` com o domínio público.
- **Nunca** exponha `N8N_ENCRYPTION_KEY`, `N8N_RUNNERS_AUTH_TOKEN` nem o `.env`.
- Recomendado em produção:
  - `EXECUTIONS_DATA_PRUNE=true` e `EXECUTIONS_DATA_MAX_AGE=168` (7 dias de histórico);
  - autenticação do n8n ativada;
  - backup periódico do volume (acima).
- SQLite atende um único processo do n8n. Se um dia precisar de várias instâncias/queue mode, aí sim o n8n recomenda Postgres — mas isso está fora do escopo deste repositório.

## Importar o workflow no n8n em Docker

Pelo terminal:

```bash
docker compose exec n8n n8n import:workflow --input=/workflows/gmail-classificar-e-salvar-vagas-v4.10.json
```

> A pasta `./workflows` é montada como somente leitura em `/workflows`.

Ou importe pela interface (Workflows → Import from File) usando o arquivo da pasta `workflows/`.
