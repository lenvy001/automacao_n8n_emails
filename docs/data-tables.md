# Data Tables

## Criar automaticamente

Importe `workflows/0-preparar-data-tables.json` e clique em **Execute workflow**. Ele cria as 4 tabelas abaixo usando `Reuse Existing Tables` (idempotente: se já existe, reaproveita).

> Precisa ser executado pela interface do n8n. Via `n8n execute` no CLI os nodes de Data Table falham com `module is disabled`, porque o módulo só é carregado na instância em execução.

## Tabelas de destino

Crie três tabelas com as mesmas colunas (tipo `string`):

- `Vaga`
- `Empresa`
- `Assunto`
- `Remetente`
- `ClassificadoEm`

Os nodes `Salvar candidatura`, `Salvar entrevista` e `Salvar retorno` usam operação **insert** e mapeiam por nome. Se você renomear uma tabela, ajuste o campo `dataTableId.value` no node correspondente.

## Cache

Tabela: `classificacao_cache`

Colunas (tipo `string`):

- `Chave` — hash FNV-1a com prefixo de versão (ex.: `v49-xxxxxxxx-yy`). Não contém texto do e-mail.
- `Classificacao`
- `Vaga`
- `Empresa`
- `Assunto`
- `Remetente`
- `CriadoEm`

Configuração importante:

- **Índice único em `Chave`** — evita duplicatas e deixa a busca indexada.
- `Cache - buscar`: `get`, filtro `Chave eq {{ $json.chaveCache }}`, `limit: 1`, `alwaysOutputData: true`.
  - `alwaysOutputData` é necessário porque um `get` sem resultado não emite item.
- `Cache - salvar`: `upsert` usando o mesmo filtro por `Chave`.

## Por que o prefixo `v49-`

Se a lógica de extração mudar, versões diferentes do classificador poderiam reaproveitar decisões antigas com dados incorretos (por exemplo, empresa errada). O prefixo na chave faz com que essas linhas antigas deixem de dar match — sem precisar apagar nada do banco. Ao trocar de modelo ou de regras, suba o prefixo.
