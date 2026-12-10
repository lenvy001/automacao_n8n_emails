# Usar o workflow completo (Gmail + OpenAI + Data Tables)

Este é o caminho para sair do demo e rodar de verdade. Os bloqueios reais são: credencial do Gmail, credencial da OpenAI, Data Tables, ativação do agendamento e o limite de 20 e-mails por execução.

## 1. Credencial do Gmail (OAuth2)

O n8n não guarda sua senha do Gmail: usa OAuth2 e, para isso, você precisa de um "app" no Google Cloud (gratuito, ~10 min, uma vez só).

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

## 2. Credencial da OpenAI

1. Gere uma chave em <https://platform.openai.com/api-keys>.
2. No n8n: **Credentials → New → OpenAI API**, cole a chave e salve.
3. No node **OpenAI Chat Model1** (ligado ao **Classificar (IA só se ambíguo)1**), selecione a credencial.
   - Modelo padrão: `gpt-4o-mini`.
   - `maxTokens: 20` e `temperature: 0` — o prompt pede **um rótulo só**, então não precisa de mais.

**Custo:** a IA só é chamada quando as regras não conseguem decidir (`precisaIA: true`). Cada chamada gasta pouquíssimos tokens de saída — mas cada e-mail ambíguo é uma requisição. Acompanhe em *Usage* no painel da OpenAI.

> A chave **nunca** vai no `.env` nem no repositório: fica criptografada no banco do n8n com a `N8N_ENCRYPTION_KEY`. Se você trocar essa chave, todas as credenciais param de abrir.

## 3. Data Tables

1. Importe `workflows/0-preparar-data-tables.json` e clique em **Execute workflow** (cria as 4 tabelas; idempotente).
2. Confira os nomes nos nodes `Cache - ainda nao classificado?`, `Salvar candidatura1`, `Salvar entrevista1`, `Salvar retorno1` e `Cache - salvar1` (o workflow referencia por **nome**).
3. Colunas esperadas: veja [`data-tables.md`](data-tables.md).

## 4. Importar o workflow principal

1. **Workflows → Import from File** → `workflows/gmail-classificar-e-salvar-vagas-v4.10.json`.
2. Abra os nodes **Gmail - ler e-mails (2h)** e **OpenAI Chat Model1** e selecione as credenciais.
3. Salve. O workflow vem com `active: false`.

Via CLI:

```bash
n8n import:workflow --input=workflows/gmail-classificar-e-salvar-vagas-v4.10.json
```

## 5. Testar

1. **Execute workflow** uma vez. Confira no `Precisa IA?` quantos foram para cada ramo.
2. Rode de novo: `Cache - ainda nao classificado?` deve emitir 0 itens e o workflow para. Nenhuma chamada de IA nova.
3. Abra as Data Tables e confira as linhas (uma por `Chave`).

## 6. Para rodar sozinho (produção)

O gatilho já é **Schedule Trigger a cada hora**. Falta apenas **ativar o workflow** (toggle no canto superior direito) — workflow inativo com schedule não executa.

Ajustes úteis no node `A cada hora1`:

| Necessidade | Ajuste |
| --- | --- |
| Rodar a cada 30 min | `rule.interval` com `field: minutes`, `minutesInterval: 30` |
| Rodar só em horário comercial | adicionar `triggerAtHour`/`triggerAtMinute` |
| Fim de semana fora | usar `cronExpression` |

Se você aumentar a frequência, considere manter o `after:` do Gmail em 2h (a janela é idempotente: o cache evita reprocessar).

## 7. Cuidados que ainda não estão no workflow

| Risco | O que acontece hoje | Correção sugerida |
| --- | --- | --- |
| **Erro silencioso** | não há Error Workflow; uma falha só deixa a execução vermelha | escolher um workflow de erro em **Settings → Error workflow** |
| **Volume acima de 20/hora** | `limit: 20` e janela de 2h; excedentes podem ficar de fora | aumentar `limit` no node do Gmail ou reduzir o intervalo |
| **Histórico crescendo** | execuções ficam no banco do n8n (SQLite) | `EXECUTIONS_DATA_PRUNE=true` e `EXECUTIONS_DATA_MAX_AGE=168` |
| **Backup** | nada automático | `n8n export:workflow --backup --output=...` + `n8n export:entities` |
| **Regras mudaram** | e-mails já cacheados mantêm o rótulo antigo | apagar as linhas correspondentes em `classificacao_cache` |

Detalhes de teste: [`teste.md`](teste.md). Portas e Docker: [`deploy-docker.md`](deploy-docker.md).
