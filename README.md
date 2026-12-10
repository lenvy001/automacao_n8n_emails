# Classificador de vagas — n8n + Python + Data Tables + OpenAI

Workflow do n8n que lê os e-mails da caixa de entrada a cada hora, classifica cada um em 5 categorias e salva apenas as três úteis em Data Tables.

Regras locais em Python resolvem a maioria dos e-mails sem custo de token. Só quando as regras não decidem, o e-mail vai para a OpenAI (`gpt-4o-mini`). Um cache pelo `id` do Gmail garante que o mesmo e-mail nunca é processado duas vezes.

| Classe | Ação |
| --- | --- |
| `candidatura` | salva em `candidaturas` |
| `entrevista` | salva em `entrevistas` |
| `retorno_do_processo` | salva em `retorno_processo` |
| `alerta_vaga` | ignorado |
| `outra` | ignorado |

## Fluxo

```
A cada hora
  → Gmail (últimas 2h, até 20 e-mails)
  → Pré-classificar (Python, sem token)
  → Cache: id do Gmail já processado? → para
  → Precisa IA? → não: Switch | sim: OpenAI → Normalizar resposta
  → Switch: salva na tabela da classe (upsert por Chave)
  → Cache - salvar → Fim
```

## Como rodar

### 1. Subir o n8n

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1
```

```bash
# Linux / macOS
sh scripts/iniciar.sh
```

> No Windows não existe `sh` por padrão (`sh scripts/iniciar.sh` só funciona com WSL ou Git Bash). Use o comando PowerShell acima.

Sobe **dois containers**: `n8n` e `task-runners` (o Python dos Code nodes roda lá). O banco é **SQLite**, um arquivo dentro do volume `n8n_data` — não existe container de banco para falhar. O script abre o Docker Desktop se ele estiver fechado, gera o `.env` com as chaves e espera o healthcheck. Depois abra `http://localhost:5678` e crie a conta de dono.

> Docker Desktop precisa estar aberto. Não rode `docker compose up` antes: sem `.env` o compose para com `defina N8N_ENCRYPTION_KEY no .env`.

| Deu erro? | Causa | Correção |
| --- | --- | --- |
| `defina N8N_ENCRYPTION_KEY no .env` | você rodou `docker compose up` sem `.env` | rode o script (ele gera o `.env`), não o compose direto |
| `failed to connect to the docker API at npipe://...` | Docker Desktop fechado | abra o Docker Desktop (ou rode o script, que tenta abrir) |
| `HCS_E_HYPERV_NOT_INSTALLED` / WSL2 não inicia | hipervisor do Windows desligado no boot | como admin: `bcdedit /set hypervisorlaunchtype auto` e reinicie |
| `required variable N8N_RUNNERS_AUTH_TOKEN is missing a value` | `.env` copiado do exemplo sem preencher | `Remove-Item .env` e rode o script de novo |
| `Bind for 0.0.0.0:5678 failed` / porta em uso | algo já usa 5678 (ex.: seu n8n local) | troque `N8N_HOST_PORT` no `.env` |
| n8n reiniciando sem parar | -- | `docker compose logs -f n8n` |

Detalhes: [`docs/deploy-docker.md`](docs/deploy-docker.md).

### 2. Testar sem credencial nenhuma (opcional)

Importe `workflows/demo-sem-credenciais.json` e clique em **Execute workflow**. O demo cria 8 e-mails fictícios e mostra a classificação no node **Resumo**.

### 3. Rodar de verdade

1. Importe `workflows/0-preparar-data-tables.json` → **Execute workflow** (cria as 4 Data Tables).
2. Importe `workflows/gmail-classificar-e-salvar-vagas-v4.10.json`.
   ```bash
   n8n import:workflow --input=workflows/gmail-classificar-e-salvar-vagas-v4.10.json
   ```
3. Selecione as credenciais nos nodes:
   - **Gmail - ler e-mails (2h)** → Gmail OAuth2;
   - **OpenAI Chat Model1** → OpenAI API.
4. **Execute workflow** para testar.
5. Ative o workflow (toggle superior direito) para rodar a cada hora.

## Requisitos

- n8n self-hosted com Code node em **Python nativo** (task runners).
- Credencial **Gmail OAuth2**.
- Credencial **OpenAI API**.

## Documentação

- Credenciais passo a passo: [`docs/usar-completo.md`](docs/usar-completo.md)
- Data Tables e colunas: [`docs/data-tables.md`](docs/data-tables.md)
- Plano de teste: [`docs/teste.md`](docs/teste.md)
- Docker e deploy: [`docs/deploy-docker.md`](docs/deploy-docker.md)
- Dados e privacidade: [`docs/dados-e-privacidade.md`](docs/dados-e-privacidade.md)
