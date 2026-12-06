# Classificador de vagas — n8n + Python + cache + Ollama

Classifica e-mails de vagas em 5 categorias e salva apenas as três úteis em Data Tables.

**Ideia central:** regras locais em Python resolvem a maioria sem consumir token. Só os casos ambíguos consultam um cache indexado e, se não houver resposta, um modelo Ollama local.

## Classes

| Classe | Ação |
| --- | --- |
| `candidatura` | salva em `candidaturas` |
| `entrevista` | salva em `entrevistas` |
| `retorno_do_processo` | salva em `retorno_processo` |
| `alerta_vaga` | ignorado (ruído) |
| `outra` | ignorado (ruído) |

## Fluxo

```
Manual Trigger
  → Gmail (ler 5 e-mails, simple)
  → Pré-classificar (Python, 0 token)
  → Precisa IA?
      ├─ não → Switch classificação → tabelas / no-op
      └─ sim → Cache - buscar (1 linha indexada)
            → Cache - aplicar (Python)
            → Cache - acertou?
                ├─ sim → Switch classificação (0 token)
                └─ não → Classificar (Ollama local)
                      → Juntar IA com original (Merge)
                      → Normalizar resposta IA (Python)
                      → Cache - salvar (upsert)
                      → Repassar classificação (Python)
                      → Switch classificação
```

## Teste em 1 minuto (sem credenciais)

Se você só quer ver a lógica funcionando — **sem Gmail, sem Ollama, sem Data Tables**:

```bash
docker compose up -d
sh scripts/iniciar.sh        # Linux/Mac  (Windows: scripts\iniciar.ps1)
```

1. Abra `http://localhost:5678`, crie a conta de dono.
2. **Workflows → Import from File** e escolha `workflows/demo-sem-credenciais.json`.
3. Clique em **Execute workflow**.

O demo cria 8 e-mails fictícios, roda o mesmo pré-classificador em Python e mostra a classificação no node **Resumo**. Um dos e-mails é ambíguo de propósito (`precisaIA: true`): no fluxo completo ele iria para o Ollama.

## Requisitos

- n8n self-hosted com **Code node em Python nativo** (task runner Python) habilitado.
- Gmail com credencial OAuth2 própria.
- Ollama local com o modelo: `ollama pull qwen3.5:4b`.
- Data Tables nativas (SQLite serve para desenvolvimento; use Postgres em produção).

> Quer rodar com Docker (sem instalar n8n/Postgres/Ollama na máquina)? Veja [`docs/deploy-docker.md`](docs/deploy-docker.md).
> O compose sobe 4 containers: `n8n`, `task-runners` (executa o Python dos Code nodes), `postgres` e `ollama`.

## Data Tables necessárias

Crie pelo menu **Data Tables** do n8n:

| Tabela | Colunas (string) |
| --- | --- |
| `candidaturas` | `Vaga`, `Empresa`, `Assunto`, `Remetente`, `ClassificadoEm` |
| `entrevistas` | mesmas colunas |
| `retorno_processo` | mesmas colunas |
| `classificacao_cache` | `Chave`, `Classificacao`, `Vaga`, `Empresa`, `Assunto`, `Remetente`, `CriadoEm` |

Em `classificacao_cache`, crie um **índice único** na coluna `Chave`. A chave é um hash FNV-1a de `assunto|remetente` com prefixo de versão — nenhum e-mail completo é gravado no cache.

Detalhes: [`docs/data-tables.md`](docs/data-tables.md).

## Instalação (fluxo completo)

Guia detalhado, com a credencial do Gmail passo a passo: [`docs/usar-completo.md`](docs/usar-completo.md).

1. Importe `workflows/0-preparar-data-tables.json` e clique em **Execute workflow**.
   - Cria as 4 Data Tables abaixo. É idempotente: se a tabela já existe, é reaproveitada.
2. Importe `workflows/gmail-classificar-hibrido-python-v4.9.json`.
   - Ou via CLI: `n8n import:workflow --input=workflows/gmail-classificar-hibrido-python-v4.9.json`
3. Selecione as credenciais: **Gmail OAuth2** e **Ollama API**.
   - Ollama: base URL `http://127.0.0.1:11434`, sem API key. Use `127.0.0.1`, não `localhost`, para evitar IPv6 `::1`. No Docker, use `http://ollama:11434`.
4. Em `classificacao_cache`, crie um **índice único** na coluna `Chave` (evita duplicata no upsert).
5. Confira os nomes das tabelas nos nodes `Salvar candidatura`, `Salvar entrevista`, `Salvar retorno`, `Cache - buscar` e `Cache - salvar`.
6. Execute manualmente. O workflow importado vem com `active: false`.

## Teste

1. Primeira execução: os ambíguos chamam o Ollama e gravam no cache.
2. Segunda execução com os mesmos e-mails: `Cache - acertou?` sai pelo output `true`; a IA não é chamada.
3. Confira `classificacao_cache`: uma linha por decisão ambígua.
4. Confira a coluna `Empresa`: vem do remetente/domínio; se o remetente for genérico ou de provedor, fica vazia (`Nao informado`).

Plano completo: [`docs/teste.md`](docs/teste.md).

## Segurança

- Nenhuma credencial, token, senha, `n8n.env` ou dado de execução está neste repositório.
- O `.gitignore` bloqueia segredos, logs, banco SQLite, execuções e amostas de e-mail.
- Se algum segredo já tiver sido commitado em algum momento, **rotacione-o** — remover do histórico não basta.
- Para gerar uma versão publicável de outro workflow: `node scripts/sanitizar-workflow.js origem.json destino.json`.
- O que é (e o que não é) compartilhado, e como começar com as tabelas vazias: [`docs/dados-e-privacidade.md`](docs/dados-e-privacidade.md).

## Limitações conhecidas

- As tabelas de destino não são idempotentes: reexecutar duplica linhas.
- O cache não expira automaticamente. Limpe com cuidado se trocar de modelo.
- Empresa extraída de remetente genérico (`gmail.com`, `hotmail.com`, `no-reply`) fica vazia — sem IA, isso é esperado.
