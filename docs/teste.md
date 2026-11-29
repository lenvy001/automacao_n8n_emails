# Plano de teste

## Preparação

1. Importe o workflow e selecione as credenciais do Gmail e do Ollama.
2. Confirme que o modelo local existe: `ollama list` → `qwen3.5:4b`.
3. Confirme o healthcheck do n8n: `GET http://localhost:5678/healthz`.
4. Deixe o workflow com execução manual (`active: false`).

## Teste A — pré-classificação sem token

- Execute com e-mails com assuntos conhecidos (`candidatura`, `entrevista`, `retorno_do_processo`).
- Resultado esperado: `Precisa IA?` sai por `false`; nenhum node Ollama aparece na execução.
- As tabelas recebem as linhas com `Empresa` vinda do remetente/domínio.

## Teste B — cache miss e IA local

- Execute com um assunto ambíguo nunca visto.
- Resultado esperado: `Cache - acertou?` sai por `false` → Ollama → `Cache - salvar` (upsert) → tabela.
- Confira que `classificacao_cache` ganhou uma linha com a chave `v49-...`.

## Teste C — cache hit

- Repita o mesmo e-mail do Teste B.
- Resultado esperado: `Cache - acertou?` sai por `true`, indo direto para `Switch classificação`.
- O node Ollama **não** deve ser executado.

## Teste D — casos de borda

- E-mail sem `From`: classificação pode cair em `outra`/IA; não deve quebrar.
- Remetente de provedor (`gmail.com`) ou `no-reply`: empresa fica vazia → `Nao informado` na tabela.
- Assunto com cargo (`Suporte Técnico Júnior`): nunca deve virar empresa.
- Duplicatas: hoje geram linhas novas nas tabelas — comportamento conhecido, sem idempotência.

## Se der erro

- Anote o número da execução no n8n e leia `runData` sem expor o conteúdo dos e-mails.
- Erros já corrigidos nas versões anteriores: `$input.first()` em `runOnceForEachItem`, `ECONNREFUSED ::1:11434`, `.item` com múltiplos matches.
