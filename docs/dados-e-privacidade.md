# Dados e privacidade

## O que vai no repositório

- Definição do workflow: nodes, conexões, parâmetros e código Python.
- `docker-compose.yml`, `.env.example`, scripts e documentação.

## O que NÃO vai no repositório

- Linhas das Data Tables (`candidaturas`, `entrevistas`, `retorno_processo`, `classificacao_cache`).
- Execuções do n8n, credenciais, `pinData` e logs.
- Banco SQLite/Postgres, volumes Docker, `.env` e chave de criptografia.

O workflow exportado tem `pinData: {}`, **zero credenciais** e nenhuma linha de tabela. Os arquivos de dados e execução estão bloqueados pelo `.gitignore`.

## Quem clonar o projeto vê dados seus?

**Não.** Cada pessoa sobe a própria instância:

- O `docker compose up` cria um Postgres **vazio** (volume novo).
- As Data Tables são criadas na instância de cada um, também vazias.
- O workflow importado não carrega registros.

Os seus dados ficam apenas no **seu** Postgres local (`127.0.0.1:5432`), que não é enviado a lugar nenhum.

## Se for publicar uma instância na internet

- Use uma instância **nova**, nunca a sua local com dados reais.
- Ative autenticação do n8n e HTTPS.
- Não compartilhe `N8N_ENCRYPTION_KEY` nem o `.env`.
- Se for fazer demonstração em cima de uma instância usada, limpe as tabelas antes.

## Limpar uma instância antes de demonstrar

Pela interface, abra cada Data Table e remova as linhas. Via SQL (Postgres), com cuidado — isso é **destrutivo e permanente**:

```sql
-- confira os nomes fisicos antes
SELECT id, name FROM data_table;

-- exemplo: limpar apenas a tabela de cache
TRUNCATE TABLE "data_table_user_94c80d900afb470c";

-- exemplo: limpar as tres tabelas de resultados
TRUNCATE TABLE "data_table_user_90c9b3470a0b4126";  -- candidaturas
TRUNCATE TABLE "data_table_user_3ef0d467f3424f78";  -- entrevistas
TRUNCATE TABLE "data_table_user_98ed365b0e7f4ee9";  -- retorno_processo
```

Os IDs acima são da instância local deste projeto. Em outra instância, consulte `data_table` e use os IDs correspondentes. **Nunca** rode `TRUNCATE` sem conferir.

## Docker: começar 100% do zero

```bash
docker compose down -v   # apaga volumes (banco, n8n e Ollama)
docker compose up -d     # sobe tudo vazio
```

## Capturas de tela e vídeos

A UI do n8n mostra `Assunto`, `Remetente` e `Empresa` nas Data Tables. Antes de publicar prints ou gravações, cubra esses campos ou use uma instância de demonstração com dados fictícios.
