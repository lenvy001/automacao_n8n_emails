# Plano de teste

## Preparação

1. Importe o workflow e selecione as credenciais do Gmail e da OpenAI.
2. Confirme o healthcheck do n8n: `GET http://localhost:5678/healthz`.
3. Confirme que as 4 Data Tables existem (`0-preparar-data-tables.json`).
4. Deixe o workflow inativo (`active: false`) até o fim dos testes.

## Teste A — pré-classificação sem token

- Execute com e-mails de assunto conhecido (`candidatura`, `entrevista`, `retorno_do_processo`).
- Esperado: `Precisa IA?` sai por **false**; o node de IA não aparece na execução.
- Esperado: linha criada em `candidaturas` / `entrevistas` / `retorno_processo` com `Chave` = id do Gmail.

## Teste B — ambíguo chama a IA

- Use um assunto que não case com nenhuma regra (ex.: "Atualização importante sobre o material").
- Esperado: `Precisa IA?` sai por **true** → `Classificar` → `Renomear resposta IA` → `Juntar IA com original` → `Normalizar resposta IA1`.
- Esperado: `Switch classificação1` recebe o rótulo normalizado e a linha vai para a tabela certa.

## Teste C — cache bloqueia reprocessamento

- Rode o workflow de novo, com os mesmos e-mails ainda na janela de 2h.
- Esperado: `Cache - ainda nao classificado?` emite **0 itens**; nada é salvo e a IA não é chamada.
- Verifique que as tabelas **não** ganharam linhas novas.

## Teste D — idempotência do upsert

- Apague **apenas** a linha de um e-mail em `classificacao_cache` (deixe a linha dele em `candidaturas`).
- Rode o workflow outra vez.
- Esperado: o node `Salvar candidatura1` faz **upsert** na mesma `Chave` — a linha é atualizada, não duplicada.

## Teste E — casos de borda

- E-mail sem `From`: `Remetente` fica vazio, `Empresa` cai no fallback; não deve quebrar.
- Assunto que é só o cargo (`Suporte Técnico Júnior`): cai em `retorno_do_processo` pelas regras.
- Assunto terminando em ` - Empresa`: `Empresa` recebe o sufixo.
- Remetente de provedor (`gmail.com`): `Empresa` pode receber o domínio — limitação conhecida (veja o README).
- E-mail que chega depois de 2h de janela: não é lido por esta execução (a próxima hora cobre até 2h atrás).
- Mais de 20 e-mails na janela: `limit: 20` corta o excedente.

## Se der erro

- Anote o número da execução no n8n e leia o `runData` **sem expor o conteúdo dos e-mails**.
- `Python 3 is missing` → task runners não estão rodando ou `N8N_NATIVE_PYTHON_RUNNER` está desligado.
- `Data table "x" not found` → rode `0-preparar-data-tables.json` pela interface (não pelo CLI).
- `401` no node OpenAI → credencial inválida/expirada ou modelo sem acesso na conta.
- Erros já corrigidos em versões anteriores: `$input.first()` em `runOnceForEachItem`, `ECONNREFUSED ::1:11434` (Ollama, v4.9), `.item` com múltiplos matches.
