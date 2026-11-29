# Normalizar resposta IA (Python, Run Once for Each Item)
# Entrada: item montado pelo node "Juntar resposta IA" com respostaIA + campos originais.

dados = _item["json"]
bruta = str(dados.get("respostaIA") or dados.get("text") or "").lower()

classificacao = "outra"
if "alerta_vaga" in bruta:
    classificacao = "alerta_vaga"
elif "retorno_do_processo" in bruta or ("retorno" in bruta and "processo" in bruta):
    classificacao = "retorno_do_processo"
elif "entrevista" in bruta:
    classificacao = "entrevista"
elif "candidatura" in bruta:
    classificacao = "candidatura"

dados["classificacao"] = classificacao
dados["origem"] = "ollama-local"
dados["motivo"] = "classificado por IA local"
dados["respostaBruta"] = bruta[:200]
dados["precisaIA"] = False
dados["podeUsarCache"] = False

_item["json"] = dados
return _item
