# Dados e privacidade

## O que vai no repositório

- Definição dos workflows: nodes, conexões, parâmetros e código Python.
- `docker-compose.yml`, `.env.example`, scripts e documentação.

## O que NÃO vai no repositório

- Linhas das Data Tables (`candidaturas`, `entrevistas`, `retorno_processo`, `classificacao_cache`).
- Execuções do n8n, credenciais, `pinData`, logs e o `.env`.
- Chaves de API (Gmail, OpenAI) e a `N8N_ENCRYPTION_KEY`.

Os workflows exportados têm `pinData: {}`, **zero credenciais** e nenhuma linha de tabela. Os arquivos de dados e execução estão bloqueados pelo `.gitignore`.

> Atenção: as Data Tables guardam **assunto** e **remetente** dos e-mails e o **id da mensagem no Gmail**. Isso é dado pessoal. Ele fica só na sua instância — se for compartilhar prints, vídeos ou um dump do banco, trate como informação sensível.

## Quem clonar o projeto vê dados meus?

**Não.**

- O `docker compose up` cria um banco SQLite **vazio** (volume `n8n_data` novo).
- As Data Tables são criadas na instância de cada um, também vazias.
- O workflow importado não carrega registros.

Os seus dados ficam apenas no **seu** arquivo `database.sqlite`, dentro do volume Docker local — que não é enviado a lugar nenhum.

## Se for publicar uma instância na internet

- Use uma instância **nova**, nunca a sua local com dados reais.
- Ative a autenticação do n8n e HTTPS.
- Não compartilhe `N8N_ENCRYPTION_KEY` nem o `.env`.
- Se for demonstrar em cima de uma instância usada, limpe as tabelas antes.
- Lembre que a credencial da OpenAI é cobrada por uso: não deixe uma instância pública com o workflow ativo e credencial válida.

## Limpar uma instância antes de demonstrar

Pela interface, abra cada Data Table e remova as linhas — é o caminho recomendado e não exige parar nada.

Se precisar de SQL, o banco é SQLite dentro do volume `n8n_data`. Pare o n8n e trabalhe numa cópia:

```bash
docker compose stop n8n
docker run --rm -v automacao_n8n_emails_n8n_data:/dados -v "$PWD":/backup alpine \
  cp /dados/database.sqlite /backup/database.sqlite
```

```sql
-- confira os nomes fisicos antes (as tabelas de usuario tem sufixo)
SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'data_table_user_%';

-- exemplo: limpar apenas o cache (permite reprocessar e-mails)
DELETE FROM data_table_user_<id-do-cache>;

-- exemplo: limpar as tres tabelas de resultados
DELETE FROM data_table_user_<id-candidaturas>;
DELETE FROM data_table_user_<id-entrevistas>;
DELETE FROM data_table_user_<id-retorno_processo>;
```

Os nomes acima variam por instância: consulte `sqlite_master` e use os correspondentes. **Nunca** rode `DELETE` sem backup e sem conferir.

## Docker: começar 100% do zero

```bash
docker compose down -v   # apaga volumes (banco do n8n)
docker compose up -d     # sobe tudo vazio
```

## Capturas de tela e vídeos

A UI do n8n mostra `Assunto`, `Remetente`, `Empresa` e `Chave` (id do Gmail) nas Data Tables. Antes de publicar prints ou gravações, cubra esses campos ou use uma instância de demonstração com dados fictícios.
