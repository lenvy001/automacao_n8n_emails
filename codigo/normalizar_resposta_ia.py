# Normalizar resposta IA (Python, Run Once for Each Item)
# Entrada: item do Merge = campos originais do e-mail + respostaIA (sem conflito de "text").

dados = _item["json"]
bruta = str(dados.get("respostaIA") or "").strip().lower()

limpa = ""
for ch in bruta:
    limpa = limpa + (ch if (ch.isalnum() or ch == "_") else " ")
palavras = limpa.split()

def tem(*ps):
    for p in ps:
        if p not in palavras:
            return False
    return True

classificacao = "outra"
if "alerta_vaga" in palavras or tem("alerta", "vaga") or tem("alerta", "de", "vaga"):
    classificacao = "alerta_vaga"
elif "retorno_do_processo" in palavras or tem("retorno", "processo") or tem("retorno", "seletivo"):
    classificacao = "retorno_do_processo"
elif "entrevista" in palavras:
    classificacao = "entrevista"
elif "candidatura" in palavras:
    classificacao = "candidatura"

# Rede de seguranca para o prompt enxuto: se o modelo responder com a
# descricao em vez do rotulo (ex.: "reprovacao"), ainda cai no balde certo.
if classificacao == "outra":
    for p in palavras:
        if p.startswith("reprov") or p.startswith("encerr") or p.startswith("desclassific"):
            classificacao = "retorno_do_processo"
            break
        if p.startswith("entrevist") or p.startswith("agendad") or p.startswith("teste"):
            classificacao = "entrevista"
            break
        if p.startswith("inscri") or p.startswith("candidatur"):
            classificacao = "candidatura"
            break
        if p.startswith("vaga") and ("recomend" in bruta or "alerta" in bruta):
            classificacao = "alerta_vaga"
            break

empresa = str(dados.get("empresa") or "")
vaga = str(dados.get("vaga") or "")

dados["classificacao"] = classificacao
dados["chave"] = str(dados.get("chave") or "")
dados["chaveNegocio"] = (empresa + "|" + vaga + "|" + classificacao).strip().lower()[:300]
dados["assunto"] = str(dados.get("assunto") or "")
dados["remetente"] = str(dados.get("remetente") or "")
dados["vaga"] = vaga
dados["empresa"] = empresa
dados["classificadoEm"] = ""
dados["origem"] = "ia"
dados["precisaIA"] = False
dados["respostaBruta"] = bruta[:80]

_item["json"] = dados
return _item
