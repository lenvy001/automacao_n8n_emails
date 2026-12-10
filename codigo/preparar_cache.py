# Preparar cache (Python, Run Once for Each Item)
# Recebe a linha devolvida pelo Data Table (PascalCase) ou o item original (minusculo).

d = _item["json"]

def pick(*nomes):
    for n in nomes:
        v = d.get(n)
        if v is not None and str(v).strip() != "":
            return str(v)
    return ""

_item["json"] = {
    "Chave": pick("Chave", "chave"),
    "Classificacao": pick("Classificacao", "classificacao"),
    "Vaga": pick("Vaga", "vaga"),
    "Empresa": pick("Empresa", "empresa"),
    "Assunto": pick("Assunto", "assunto"),
    "Remetente": pick("Remetente", "remetente"),
}
return _item
