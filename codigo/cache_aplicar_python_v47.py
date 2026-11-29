# Cache - aplicar (Python, Run Once for Each Item)
# Entrada: linha do cache ou item vazio (when alwaysOutputData).
# Saida: item completo quando ha cache hit; senao apenas podeUsarCache=False.

linha = _item["json"]
cls = str(linha.get("Classificacao") or "")
validas = [
    "candidatura", "entrevista", "retorno_do_processo",
    "alerta_vaga", "outra",
]

if cls in validas:
    _item["json"] = {
        "classificacao": cls,
        "assunto": str(linha.get("Assunto") or ""),
        "remetente": str(linha.get("Remetente") or ""),
        "vaga": str(linha.get("Vaga") or ""),
        "empresa": str(linha.get("Empresa") or ""),
        "chaveCache": str(linha.get("Chave") or ""),
        "origem": "cache",
        "precisaIA": False,
        "podeUsarCache": True,
    }
else:
    _item["json"] = {"podeUsarCache": False}

return _item
