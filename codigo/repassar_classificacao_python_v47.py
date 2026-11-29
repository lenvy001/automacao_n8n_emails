# Repassar classificacao (Python, Run Once for Each Item)
# O upsert do cache devolve as colunas em PascalCase; converte para minúsculas.

dados = _item["json"]

cls = str(dados.get("classificacao") or dados.get("Classificacao") or "outra")
dados["classificacao"] = cls
dados["assunto"] = str(dados.get("assunto") or dados.get("Assunto") or "")
dados["remetente"] = str(dados.get("remetente") or dados.get("Remetente") or "")
dados["vaga"] = str(dados.get("vaga") or dados.get("Vaga") or "")
dados["empresa"] = str(dados.get("empresa") or dados.get("Empresa") or "")
dados["chaveCache"] = str(dados.get("chaveCache") or dados.get("Chave") or "")
dados["precisaIA"] = False

_item["json"] = dados
return _item
