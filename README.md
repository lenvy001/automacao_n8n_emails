# Classificador de vagas — n8n + Python + Data Tables + OpenAI

Lê os e-mails da caixa de entrada, classifica cada um em 5 categorias e salva apenas as três úteis em Data Tables.

**Ideia central:** regras locais em Python resolvem a maioria dos e-mails sem custo de token. Só quando as regras não decidem (ambíguo) o workflow chama um modelo da OpenAI — e mesmo assim com `maxTokens: 20` e `temperature: 0`.

O cache por `id` do Gmail serve como **prova de processamento**: um e-mail já visto nunca é classificado de novo.

## Classes

| Classe | Ação |
| --- | --- |
| `candidatura` | salva em `candidaturas` |
| `entrevista` | salva em `entrevistas` |
| `retorno_do_processo` | salva em `retorno_processo` |
| `alerta_vaga` | ignorado (ruído) |
| `outra` | ignorado (ruído) |

## Fluxo (v4.10)

```
A cada hora (Schedule Trigger)
  → Gmail - ler e-mails (2h)        in:inbox, últimos 2h, até 20 por execução
  → Pré-classificar (sem token)     Python: regras + extração de vaga/empresa
  → Cache - ainda nao classificado? Chave = id do Gmail
      └─ id já existe → para aqui (e-mail já processado)
  → Precisa IA?
      ├─ não → Switch classificação
      └─ sim → Classificar (IA só se ambíguo) → OpenAI Chat Model (gpt-4o-mini)
                 → Renomear resposta IA → Juntar IA com original (Merge)
                 → Normalizar resposta IA (Python) → Switch classificação
  → Switch classificação
      ├─ candidatura        → Salvar candidatura (upsert por Chave)
      ├─ entrevista         → Salvar entrevista (upsert por Chave)
      ├─ retorno_do_processo→ Salvar retorno (upsert por Chave)
      └─ alerta_vaga / outra / desconhecido → no-op
  → Preparar cache → Cache - salvar (upsert) → Fim
```

Todos os caminhos terminam no `Preparar cache` → `Cache - salvar`, então **todo e-mail que passa pelas regras entra no cache**, com a classificação final.

## Teste em 1 minuto (sem credenciais)

Se você só quer ver a lógica funcionando — **sem Gmail, sem OpenAI, sem Data Tables**:

```bash
docker compose up -d
sh scripts/iniciar.sh        # Linux/Mac   (Windows: scripts\iniciar.ps1)
```

1. Abra `http://localhost:5678`, crie a conta de dono.
2. **Workflows → Import from File** e escolha `workflows/demo-sem-credenciais.json`.
3. Clique em **Execute workflow**.

O demo cria 8 e-mails fictícios (com `id`, como no Gmail), roda o mesmo pré-classificador em Python e mostra a classificação no node **Resumo**. Um dos e-mails é ambíguo de propósito (`precisaIA: true`): no fluxo completo só esse tipo iria para a IA.

## Requisitos

- n8n self-hosted (testado em **2.48.7**) com **Code node em Python nativo** (`N8N_NATIVE_PYTHON_RUNNER=true` + task runners).
- Credencial **Gmail OAuth2** própria.
- Credencial **OpenAI API** (o node usa `gpt-4o-mini`).
- Data Tables nativas (SQLite serve para desenvolvimento; use Postgres em produção).

> Docker, sem instalar nada na máquina: [`docs/deploy-docker.md`](docs/deploy-docker.md).
> O compose sobe 3 containers: `n8n`, `task-runners` (executa o Python dos Code nodes) e `postgres`.

## Data Tables necessárias

| Tabela | Colunas (`string`) |
| --- | --- |
| `candidaturas` | `Chave`, `ChaveNegocio`, `Vaga`, `Empresa`, `Assunto`, `Remetente`, `ClassificadoEm` |
| `entrevistas` | mesmas colunas |
| `retorno_processo` | mesmas colunas |
| `classificacao_cache` | `Chave`, `Classificacao`, `Vaga`, `Empresa`, `Assunto`, `Remetente`, `CriadoEm` |

- `Chave` é o **id da mensagem no Gmail** — imutável e único, sem hash de conteúdo.
- `ChaveNegocio` é `empresa|vaga|classe` (maiúsculas/minúsculas normalizadas) só para relatório; **não** é usada no upsert.

Detalhes e como recriar do zero: [`docs/data-tables.md`](docs/data-tables.md).

## Instalação (fluxo completo)

Guia detalhado, com a credencial do Gmail passo a passo: [`docs/usar-completo.md`](docs/usar-completo.md).

1. Importe `workflows/0-preparar-data-tables.json` e clique em **Execute workflow**.
   - Cria as 4 tabelas. É idempotente: se a tabela já existe, é reaproveitada.
2. Importe `workflows/gmail-classificar-e-salvar-vagas-v4.10.json`.
   - Ou via CLI:
     ```bash
     n8n import:workflow --input=workflows/gmail-classificar-e-salvar-vagas-v4.10.json
     ```
3. Selecione as credenciais nos nodes:
   - **Gmail - ler e-mails (2h)** → Gmail OAuth2;
   - **OpenAI Chat Model1** → OpenAI API (`gpt-4o-mini` por padrão).
4. Confira os nomes das tabelas nos nodes `Cache - ainda nao classificado?`, `Salvar candidatura1`, `Salvar entrevista1`, `Salvar retorno1` e `Cache - salvar1`.
5. Rode manualmente (o workflow importado vem com `active: false`).
6. Se gostar do resultado, **ative o workflow** (toggle superior direito) — o gatilho é **a cada hora**.

## Como o cache se comporta

- `Cache - ainda nao classificado?` usa `If Row Does Not Exist` na coluna `Chave`.
  - Chave nova → o item segue no fluxo.
  - Chave existente → o node emite **0 itens** e o e-mail para ali. Nada é reprocessado.
- `Cache - salvar` faz **upsert** por `Chave`, então rodar o mesmo e-mail de novo não duplica linha.
- As três tabelas de resultado também usam **upsert por `Chave`**: reexecutar não duplica registro.

**Quer reprocessar um e-mail?** Apague a linha dele em `classificacao_cache` (e, se quiser refazer o registro, nas tabelas de destino). Depois rode o workflow com a janela de 2h ainda cobrindo o e-mail.

## Custo e limites

| Item | v4.10 |
| --- | --- |
| Janela lida por execução | últimas **2 horas** (`in:inbox after:<epoch>`) |
| Máximo por execução | **20 e-mails** |
| Frequência | **1x por hora** |
| IA | só e-mails ambíguos, `gpt-4o-mini`, `maxTokens: 20`, `temperature: 0` |

Consequência prática: se chegarem mais de 20 e-mails em uma janela de 2h, os excedentes ficam para a próxima execução **só enquanto ainda estiverem dentro das 2h** — ajuste `limit` ou o intervalo do `after:` se o volume for maior.

## Teste

1. Primeira execução: os ambíguos chamam a IA; todos entram no cache.
2. Segunda execução com os mesmos e-mails: `Cache - ainda nao classificado?` emite 0 itens, o workflow para, nenhuma chamada de IA.
3. Confira `classificacao_cache`: uma linha por e-mail processado.
4. Confira a coluna `Empresa`: vem do assunto (`... - Empresa`) ou do nome/domínio do remetente; quando o node não consegue nada, a tabela grava `Nao informado`.

Plano completo: [`docs/teste.md`](docs/teste.md).

## Segurança

- Nenhuma credencial, token, senha, `.env` ou dado de execução está neste repositório.
- O `.gitignore` bloqueia segredos, logs, banco SQLite, execuções e amostras de e-mail.
- Para gerar uma versão publicável de outro workflow exportado:
  ```bash
  node scripts/sanitizar-workflow.js origem.json workflows/novo-workflow.json
  ```
- Para sincronizar código Python + Data Tables + demo a partir de um export:
  ```bash
  node scripts/sincronizar-workflow.js origem.json
  ```
- Antes de commitar: `node scripts/auditoria.js` (procura segredos e valida os JSON).
- Se algum segredo já tiver sido commitado em algum momento, **rotacione-o** — remover do histórico não basta.
- O que é (e o que não é) compartilhado: [`docs/dados-e-privacidade.md`](docs/dados-e-privacidade.md).

## Limitações conhecidas

- **Empresa é heurística.** Sai do assunto (`... - Empresa`) ou do nome/domínio do remetente. Remetente genérico pode virar empresa com domínio de provedor (`gmail.com`) ou cargo do assunto — é o preço de não gastar token nisso.
- **Sem Error Workflow configurado.** Se um node falhar, a execução fica vermelha no n8n e ninguém é avisado. Configure em *Workflow Settings → Error workflow*.
- **Classificação congelada no cache.** Se você mudar as regras, os e-mails já cacheados continuam com o rótulo antigo (a menos que você apague as linhas).
- **Janela fixa de 2h + limite de 20.** Não há paginação; volume alto exige ajuste.
- **`Chave` vazia se o Gmail não devolver `id`.** Nesse caso todos os itens sem id colidem no cache; o node espera o campo `id` do Gmail.

## Estrutura do repositório

```
workflows/
  0-preparar-data-tables.json                  cria as 4 Data Tables (idempotente)
  gmail-classificar-e-salvar-vagas-v4.10.json  workflow principal (use este)
  demo-sem-credenciais.json                    demo com 8 e-mails ficticios
codigo/
  pre_classificador.py          copia do Code node "Pré-classificar (sem token)1"
  preparar_cache.py             copia do Code node "Preparar cache"
  normalizar_resposta_ia.py     copia do Code node "Normalizar resposta IA1"
scripts/
  sincronizar-workflow.js   export do n8n -> workflows/ + codigo/ + tabelas + demo
  sanitizar-workflow.js     remove metadados/credenciais de um export
  auditoria.js              valida pacote e procura segredos
  validar-compose.js        valida o docker-compose.yml
  iniciar.sh / .ps1         sobe o stack
  preparar-env.sh / .ps1    gera .env com segredos aleatorios
docs/                       guias passo a passo
```

Os arquivos em `codigo/` são **cópias** exatas do `pythonCode` dos Code nodes, geradas pelo `sincronizar-workflow.js` — servem para revisar/diff, mas quem executa é o JSON do workflow.

## Histórico de versões

| Versão | Mudanças |
| --- | --- |
| v4.10 | Schedule horário, Gmail últimas 2h, cache por `id` do Gmail, `upsert` nas tabelas, OpenAI `gpt-4o-mini` no lugar do Ollama |
| v4.9 | Extração de empresa por domínio do remetente, cache por hash FNV-1a de assunto+remetente, Ollama local (`qwen3.5:4b`) |

A v4.9 continua acessível no histórico do Git (`git show <commit>:workflows/gmail-classificar-hibrido-python-v4.9.json`), mas não é mais publicada.
