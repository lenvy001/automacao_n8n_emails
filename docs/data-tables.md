# Data Tables

## Criar automaticamente

Importe `workflows/0-preparar-data-tables.json` e clique em **Execute workflow**. Ele cria as 4 tabelas com `If Not Exists` (`Reuse Existing Tables`): se a tabela já existe, é reaproveitada.

> Precisa ser executado pela interface do n8n. Via `n8n execute` no CLI os nodes de Data Table falham com `module is disabled`, porque o módulo só é carregado na instância em execução.

## Tabelas de destino

`candidaturas`, `entrevistas` e `retorno_processo` têm as mesmas colunas (todas `string`):

| Coluna | Origem |
| --- | --- |
| `Chave` | `id` da mensagem no Gmail (chave do upsert) |
| `ChaveNegocio` | `empresa\|vaga\|classe` (relatório, não é usada no upsert) |
| `Vaga` | extraída do assunto; vazio vira `Nao informado` |
| `Empresa` | extraída do assunto/remetente; vazio vira `Nao informado` |
| `Assunto` | assunto do e-mail (até 200 caracteres) |
| `Remetente` | `From` normalizado (até 120 caracteres) |
| `ClassificadoEm` | `$now.toISO()` na gravação |

Os nodes `Salvar candidatura1`, `Salvar entrevista1` e `Salvar retorno1` usam **upsert** com filtro em `Chave`: rodar o mesmo e-mail duas vezes atualiza a linha em vez de duplicar. Se você renomear uma tabela, ajuste o campo `dataTableId.value` no node correspondente (o workflow referencia por **nome**, não por ID).

## Cache

Tabela: `classificacao_cache`

| Coluna | Origem |
| --- | --- |
| `Chave` | `id` da mensagem no Gmail |
| `Classificacao` | rótulo final (`candidatura`, `entrevista`, `retorno_do_processo`, `alerta_vaga`, `outra`) |
| `Vaga` | extraída do assunto |
| `Empresa` | extraída do assunto/remetente |
| `Assunto` | assunto do e-mail |
| `Remetente` | `From` normalizado |
| `CriadoEm` | `$now.toISO()` |

Configuração dos nodes:

- `Cache - ainda nao classificado?` — operação **If Row Does Not Exist**, condição `Chave = {{ $json.chave }}`.
  - Chave nova → item segue;
  - Chave já cacheada → o node emite **0 itens** e o e-mail para ali (não é reprocessado).
- `Preparar cache` — Code node em Python que monta a linha final (`Chave`, `Classificacao`, `Vaga`, `Empresa`, `Assunto`, `Remetente`) aceitando tanto os nomes do Data Table (`PascalCase`) quanto os do fluxo (`camelCase`).
- `Cache - salvar1` — **upsert** por `Chave`, preenchendo `CriadoEm` com `$now`.

## Por que a chave é o `id` do Gmail

O `id` da mensagem é imutável e único: dois e-mails com o mesmo assunto e remetente (muito comum em "Recebemos sua candidatura") continuam sendo registros diferentes. Nas versões anteriores a chave era um hash de `assunto|remetente`, o que colapsava mensagens distintas e fazia a segunda herdar a classificação da primeira.

## Onde as tabelas ficam

As Data Tables são armazenadas **no banco do próprio n8n** — aqui, o arquivo SQLite dentro do volume `n8n_data` (`/home/node/.n8n/database.sqlite`). Não existe banco separado para configurar.

## Limpar ou recriar

- `docker compose down -v` apaga o volume (banco do n8n **e** as tabelas) — destrutivo.
- Para limpar só as linhas, abra cada Data Table na interface e remova os registros (`Data tables` → três pontos → delete/limpar). É o caminho seguro.
- Quer **reprocessar** um e-mail? Apague a linha dele em `classificacao_cache`. Enquanto a `Chave` existir, o workflow ignora o e-mail.
- Se precisar mexer no arquivo direto (só com o n8n parado e com backup): `docker compose stop n8n`, copie o volume e use `sqlite3 database.sqlite`. As tabelas de usuário aparecem como `data_table_user_<id>`; confira com `SELECT name FROM sqlite_master WHERE type='table';` antes de qualquer `DELETE`.

> O módulo Data Tables não cria índice único pela interface. A garantia de uma linha por e-mail vem do `upsert` por `Chave` — evite rodar duas execuções simultâneas sobre o mesmo e-mail.
