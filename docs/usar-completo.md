# Usar o workflow completo (Gmail + Ollama + Data Tables)

Este é o caminho para sair do demo e rodar de verdade. Tem 5 bloqueios reais: credencial do Gmail, modelo do Ollama, Data Tables, agendamento e duplicação.

## 1. Credencial do Gmail (OAuth2)

O n8n não guarda sua senha do Gmail: ele usa OAuth2, e para isso você precisa de um "app" no Google Cloud (gratuito, ~10 min, uma vez só).

1. Abra <https://console.cloud.google.com> e crie um projeto (ex.: `n8n-emails`).
2. **APIs e serviços → Biblioteca** → procure **Gmail API** → **Ativar**.
3. **APIs e serviços → Tela de consentimento OAuth**:
   - Tipo de usuário: **Externo** (se tiver Google Workspace, use **Interno**: não expira).
   - Nome do app, e-mail de suporte e e-mail do desenvolvedor.
   - Em **Usuários de teste**, adicione o seu próprio e-mail.
4. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - **URI de redirecionamento autorizado**:
     ```
     http://localhost:5678/rest/oauth2-credential/callback
     ```
     Se você mudou a porta (`N8N_HOST_PORT`) ou usa servidor, troque a URL/domínio de acordo — precisa bater **exatamente** com a URL que você abre no navegador.
5. Copie **Client ID** e **Client Secret**.
6. No n8n: **Credentials → New → Gmail OAuth2 API**, cole os dois e clique em **Sign in with Google**.

Escopos que o node pede (não precisa mexer): `gmail.modify`, `gmail.compose`, `gmail.labels`, `mail.google.com`.

> **Pegadinha:** com o app em modo **Testing**, o Google expira o refresh token em ~**7 dias** e você tem que autorizar de novo. Com **Internal** (Workspace) isso não acontece.

## 2. Ollama

Com Docker (recomendado):

```bash
docker compose up -d ollama
docker compose exec ollama ollama pull qwen3.5:4b
```

No node **Ollama local (qwen3.5:4b)**, a credencial **Ollama API** deve apontar para:

| Onde o n8n roda | Base URL |
| --- | --- |
| Dentro do Docker | `http://ollama:11434` |
| Fora do Docker (nativo) | `http://127.0.0.1:11434` |

Sem API key. Use `127.0.0.1`, não `localhost`, para não cair em IPv6 `::1`.

**Memória:** o modelo 4B ocupa ~3 GB de RAM. Com o stack completo o consumo passa de 4 GB — em máquina de 8 GB feche navegador/IDE antes. Se ficar apertado, troque o node Ollama por um provedor de API (Gemini/Groq) e o resto do fluxo continua igual.

## 3. Data Tables

1. Importe `workflows/0-preparar-data-tables.json` e clique em **Execute workflow** (cria as 4 tabelas, é idempotente).
2. Confira os nomes nos nodes `Salvar candidatura`, `Salvar entrevista`, `Salvar retorno`, `Cache - buscar` e `Cache - salvar` (o workflow referencia por **nome**, não por ID).
3. Em `classificacao_cache`, se a interface oferecer **índice único** na coluna `Chave`, crie. Sem ele o `upsert` ainda funciona, mas duas execuções simultâneas poderiam duplicar.

## 4. Importar o workflow principal

1. **Workflows → Import from File** → `workflows/gmail-classificar-hibrido-python-v4.9.json`.
2. Abra os nodes **Gmail - ler 5 e-mails** e **Ollama local (qwen3.5:4b)** e selecione as credenciais.
3. Salve. O workflow vem com `active: false`.

## 5. Testar

1. **Execute workflow** uma vez. Confira no `Precisa IA?` quantos foram para cada ramo.
2. Rode de novo com os mesmos e-mails: `Cache - acertou?` deve sair por `true` e o Ollama não deve aparecer na execução.
3. Abra as Data Tables e confira as linhas.

## 6. Para rodar sozinho (produção)

O workflow publicado **só tem Manual Trigger** — sem isso ele nunca roda sozinho. Duas opções:

- **Schedule Trigger** (ex.: a cada 30 min) conectado ao node do Gmail;
- **Gmail Trigger** no lugar do "Gmail - ler 5 e-mails" (`event: messageReceived`, polling de 5 min) — ele já controla o que foi processado.

Depois **ative o workflow** (toggle no canto superior direito). Workflow inativo com schedule não executa.

## 7. Cuidados que ainda não estão no workflow

| Risco | O que acontece hoje | Correção sugerida |
| --- | --- | --- |
| **Duplicatas** | o Gmail lê `in:inbox` com `readStatus: both` e `limit: 5`; cada execução reprocessa os mesmos 5 e-mails e o `insert` cria linha nova | filtrar `is:unread` ou por label, ou trocar `insert` por `upsert` com uma coluna `Chave` |
| **Erro silencioso** | não há Error Workflow | escolher um workflow de erro em **Settings → Error workflow** |
| **Histórico crescendo** | execuções ficam no Postgres | `EXECUTIONS_DATA_PRUNE=true` e `EXECUTIONS_DATA_MAX_AGE=168` |
| **Backup** | nada automático | `n8n export:workflow --backup --output=...` + `n8n export:entities` |

Detalhes de teste: [`teste.md`](teste.md). Portas e Docker: [`deploy-docker.md`](deploy-docker.md).
