# Pré-classificador v4.4 — SEM TOKEN
# n8n Code node -> Language: Python | Mode: Run Once for Each Item
# Novo: regras para "Aguardamos sua resposta", "Proposta de estágio",
# "Retorno sobre a candidatura", "Confirmação de cadastro", cargos sozinhos etc.
# Sem imports.

dados = _item["json"]


def campo(*nomes):
    for nome in nomes:
        valor = dados.get(nome)
        if valor is not None and str(valor).strip() != "":
            return str(valor)
    return ""


def limpar(texto):
    s = str(texto or '').strip()
    for separador in (' - ', ' | ', ' – ', '\n'):
        if separador in s:
            s = s.split(separador)[0]
    return s.strip(' .:!?')


def depois_de(texto, marcadores):
    baixo = str(texto or '').lower()
    for m in marcadores:
        i = baixo.find(m)
        if i >= 0:
            return limpar(str(texto)[i + len(m):])
    return ''


assunto = campo("subject", "Subject")
texto = campo("text", "Text", "snippet", "Snippet")
html = campo("html", "Html")
remetente = campo("from", "From").lower()
remetente_original = campo("from", "From")

try:
    payload = dados.get("payload") or {}
    for h in payload.get("headers", []) or []:
        nome = str(h.get("name") or "").lower()
        valor = str(h.get("value") or "")
        if nome == "from" and (not remetente):
            remetente = valor.lower()
            remetente_original = valor
        if nome == "subject" and (not assunto):
            assunto = valor
except Exception:
    pass

corpo = (texto + " " + html).strip()[:6000]
tudo = (assunto + " " + corpo).lower()
pontos_cand = 0
pontos_entrevista = 0
pontos_retorno = 0
pontos_alerta = 0
pontos_outro = 0
origem = "regras"

eh_alerta = (
    "jobalerts-noreply@linkedin.com" in remetente
    or "donotreply@jobalert.indeed.com" in remetente
)
eh_processo = (
    "no-reply@gupy.com.br" in remetente
    or "jobs-noreply@linkedin.com" in remetente
    or "info@infojobs.com.br" in remetente
    or "indeedapply@indeed.com" in remetente
    or "no-reply@ada.tech" in remetente
)

if "info@infojobs.com.br" in remetente and (
    "utm_source=alerta" in tudo or "vagas recomendadas" in assunto.lower()
):
    eh_alerta = True
    eh_processo = False

if eh_alerta:
    pontos_alerta = 10
    origem = "remetente-alerta"
elif eh_processo:
    origem = "remetente-processo"

termos_retorno = [
    "obrigada pelo interesse", "agradecer pelo interesse", "agradecemos sua participação",
    "agradecemos sua participacao", "não seguiremos", "nao seguiremos",
    "não foi possível seguir", "nao foi possivel seguir", "não avançaremos",
    "nao avancaremos", "não avançar", "nao avancar", "não atende plenamente",
    "nao atende plenamente", "infelizmente", "vaga congelada",
    "candidatura_descartada", "retorno do seu processo seletivo",
    "processo seletivo finalizado", "não seguimos com sua candidatura",
    "email_jobs_application_rejected_01",
    # novos (teste do usuario)
    "aguardamos sua resposta", "próximos passos", "proximos passos",
    "documentação admissional", "documentacao admissional",
    "proposta de estágio", "proposta de estagio",
    "banco de talentos", "avançou no processo", "avancou no processo",
    "resultado do processo seletivo", "retorno sobre a candidatura",
    "acompanhamento da candidatura", "acompanhamento -",
    # novos (testes complexos C03/C06 e aprovacao)
    "seguir com a contratação", "seguir com a contratacao",
    "documentos para contratação", "documentos para contratacao",
    "para contratação, precisamos", "para contratacao, precisamos",
    "foi um prazer conversar", "admiramos muito sua dedicação",
    "admiramos muito sua dedicaçao", "foi aprovado", "dados bancários",
    "dados bancarios",
]

termos_entrevista = [
    "etapa desbloqueada", "nova etapa", "próxima etapa", "proxima etapa",
    "próxima fase", "proxima fase", "avançou para", "avancou para",
    "passou para", "candidatura foi vista", "foi vista pela",
    "assessment", "triagem automatizada", "liberada", "entrevista",
    "selecionado para uma entrevista", "selecionado para",
    "convidamos você", "convidamos voce", "gravação da live", "gravacao da live",
    "live do programa", "checkpoint", "utm_source=cv-visto",
    "utm_source=candidatura-proceso", "email_jobs_job_application_viewed_01",
    # novos (teste do usuario)
    "obrigado pela entrevista", "teste prático", "teste pratico",
    "lembrete: sua entrevista", "reagendamento", "agendamento de entrevista",
    "convite: entrevista", "entrevista técnica", "entrevista tecnica",
]

termos_candidatura = [
    "candidatura foi enviada", "inscrição recebida", "inscricao recebida",
    "inscrição via", "inscricao via", "inscrição foi enviada",
    "inscricao foi enviada", "confirmação da sua inscrição",
    "confirmacao da sua inscricao", "candidatou-se", "se inscreveu",
    "não finalizou a sua candidatura", "nao finalizou a sua candidatura",
    "finalizar candidatura", "foi confirmada", "realizada com sucesso",
    "utm_source=postcandidatura_nopremium", "email_application_confirmation_with_nba_01",
    # novos (teste do usuario)
    "vaga encerrada", " - seu currículo", " - seu curriculo",
    "documentação para sua candidatura", "documentacao para sua candidatura",
    "confirmação de cadastro", "confirmacao de cadastro",
    "sua candidatura está em análise", "sua candidatura esta em analise",
    "recebemos sua candidatura",
    # novos (teste complexo C04)
    "atualização sobre suas candidaturas", "atualizacao sobre suas candidaturas",
    "temos duas atualizações", "temos duas atualizacoes", "sua candidatura para",
]

termos_outro = [
    "vaga de estacionamento", "vagas no nosso curso", "turmas de dezembro",
    "black friday", "desconto", "fatura de energia", "código de login",
    "codigo de login", "assine nosso plano", "promoção", "promocao",
    "newsletter", "cobrança", "cobranca", "boleto",
    "pedido enviado", "seu pedido", "carrinho de compras", "fatura",
    "última chance", "ultima chance", "vitalício", "vitalicio",
    # novos (teste do usuario)
    "50% off", "top 10 vagas",
]

# Ruido que se disfaca de entrevista/retorno: peso alto para vencer a classe legitima.
termos_ruido_forte = [
    "bootcamp", "curso pago", "automatic reply", "ausência temporária",
    "ausencia temporaria", "estou em férias", "estou em ferias",
]

# Alertas de vaga que nao vem dos remetentes conhecidos.
termos_alerta_texto = [
    "vagas de ti para você", "vagas de ti para voce",
    "vagas para você esta semana", "vagas para voce esta semana",
]

if pontos_alerta == 0:
    for t in termos_alerta_texto:
        if t in tudo:
            pontos_alerta = 10
            origem = "assunto-alerta"

if pontos_alerta == 0:
    for t in termos_retorno:
        if t in tudo:
            pontos_retorno += 6
    for t in termos_entrevista:
        if t in tudo:
            pontos_entrevista += 4
    for t in termos_candidatura:
        if t in tudo:
            pontos_cand += 5
    for t in termos_outro:
        if t in tudo:
            pontos_outro += 2
    for t in termos_ruido_forte:
        if t in tudo:
            pontos_outro += 6

if pontos_alerta >= 10:
    classificacao = "alerta_vaga"
elif pontos_retorno >= 6 and pontos_retorno >= pontos_entrevista and pontos_retorno >= pontos_cand:
    classificacao = "retorno_do_processo"
elif pontos_cand >= 5 and pontos_cand >= pontos_entrevista:
    classificacao = "candidatura"
elif pontos_entrevista >= 4 and pontos_entrevista > pontos_outro:
    classificacao = "entrevista"
elif pontos_outro >= 2:
    classificacao = "outra"
else:
    classificacao = ""
    origem = "ambiguo"

# Assunto que é só o nome da vaga/cargo (sem outro termo) => retorno do processo.
if classificacao == "" and assunto and not eh_alerta:
    marcadores_cargo = (
        'estágio', 'estagio', 'analista', 'engenheiro', 'desenvolvedor',
        'suporte técnico', 'suporte tecnico', 'trainee', 'pleno',
        'júnior', 'junior', 'devops', 'back-end', 'backend', 'front-end',
        'jovem aprendiz', 'full stack',
    )
    if any(m in assunto.lower() for m in marcadores_cargo):
        classificacao = "retorno_do_processo"
        origem = "regras-vaga"

# ---------- Extracao de vaga e empresa (para as tabelas) ----------
prefixos_vaga = [
    're: ', 'retorno sobre a candidatura - ', 'acompanhamento da candidatura - ',
    'acompanhamento - ', 'confirmação de cadastro - vaga ',
    'confirmacao de cadastro - vaga ', 'proposta de estágio - ',
    'proposta de estagio - ', 'documentação para sua candidatura - ',
]
vaga = ''
baixo_assunto = assunto.lower()
for p in prefixos_vaga:
    if baixo_assunto.startswith(p):
        vaga = limpar(assunto[len(p):])
        break
if not vaga:
    vaga = depois_de(assunto, [
        'para a vaga de ', 'para a vaga ', 'da vaga de ', 'da vaga ',
        'vaga de ', 'vaga ', 'inscrição via indeed: ', 'inscricao via indeed: ',
    ])
if not vaga and any(m in baixo_assunto for m in (
        'estágio', 'estagio', 'analista', 'engenheiro', 'desenvolvedor',
        'suporte técnico', 'suporte tecnico', 'trainee', 'devops')):
    vaga = limpar(assunto)


# Empresa:priorizar o remetente; nunca transformar cargo/assunto em empresa.
provedores = ('gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com',
              'live.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com',
              'aol.com', 'terra.com.br', 'bol.com.br', 'uol.com.br', 'globo.com',
              'proton.me', 'protonmail.com', 'mail.com', 'gmx.com',
              'ada.tech', 'gupy.com.br', 'linkedin.com', 'infojobs.com.br')

genericos = ('candidate-se', 'candidatese', 'rh', 'rrhh', 'recursos humanos',
             'recrutamento', 'recruiting', 'suporte', 'equipe', 'time ',
             'alertas', 'alerta', 'no-reply', 'noreply', 'nao-responda',
             'notificacao', 'notificações', 'linkedin', 'gupy', 'infojobs',
             'indeed', 'ada.tech', 'vagas', 'jobs', 'careers', 'carreiras',
             'selection', 'teste', 'test ', 'test n8n', 'n8n', 'empresa',
             'exemplo', 'loja', 'empresa x', 'escritório', 'escritorio', 'shop')

palavras_cargo = ('estágio', 'estagio', 'estagiário', 'estagiaria', 'analista',
                  'engenheiro', 'engenheira', 'desenvolvedor', 'desenvolvedora',
                  'suporte técnico', 'suporte tecnico', 'trainee', 'devops',
                  'júnior', 'junior', 'pleno', 'sênior', 'senior', 'intern',
                  'internship', 'técnico', 'tecnico', 'coordenador', 'gerente',
                  'assistente', 'programador', 'consultor', 'vaga', 'inscrição',
                  'inscricao', 'oportunidade', 'currículo', 'curriculo',
                  'entrevista', 'processo seletivo', '.net', 'java', 'python',
                  'php', 'react', 'node.js', 'nodejs')

ruido_assunto = ('urgente', 'hoje', 'só hoje', 'so hoje', 'nova data',
                 'pendente', 'retorno', 'lembrete', 'atualização', 'atualizacao',
                 'importante', 'parabéns', 'parabens', 'confirmado', 'cancelado',
                 'aguardamos', 'resposta', 'status', 'atenção', 'atencao',
                 'próxima', 'proxima', 'seu currículo', 'seu curriculo')


def contem_termo(baixo, termo):
    t = str(termo).strip().lower()
    if not t:
        return False
    if len(t) <= 4:
        separado = ' ' + ''.join(c if c.isalnum() else ' ' for c in baixo) + ' '
        return (' ' + t + ' ') in separado
    return t in baixo


def empresa_valida(s):
    cand = limpar(s).strip(' -|·')
    baixo = cand.lower()
    if not cand or len(cand) > 60:
        return ''
    if baixo.startswith(('está', 'esta ', 'foi ', 'será', 'sera ', 'em ',
                         'com ', 'para ', 'pela ', 'na ', 'sua ', 'seu ',
                         'próxima ', 'proxima ', 'por ')):
        return ''
    if any(p in baixo for p in palavras_cargo):
        return ''
    if any(r in baixo for r in ruido_assunto):
        return ''
    if any(contem_termo(baixo, g) for g in genericos):
        return ''
    return cand


def empresa_do_dominio(endereco):
    bruto = str(endereco or '').split('<')[-1].split('>')[0]
    if '@' not in bruto:
        return ''
    dom = bruto.split('@')[-1].strip().lower().rstrip('.')
    if not dom or dom in provedores:
        return ''
    for p in provedores:
        if dom.endswith('.' + p):
            return ''
    for prefixo in ('www.', 'mail.', 'smtp.', 'recrutamento.', 'rh.',
                    'carreiras.', 'careers.', 'jobs.', 'noreply.', 'no-reply.'):
        if dom.startswith(prefixo):
            dom = dom[len(prefixo):]
            break
    partes = dom.split('.')
    if len(partes) < 2:
        return ''
    indice = -2
    if len(partes) >= 3 and partes[-2] in ('com', 'net', 'org', 'gov', 'edu'):
        indice = -3
    nome = partes[indice].strip()
    return empresa_valida(nome)


empresa = empresa_valida(depois_de(assunto, [
    'para a empresa ', 'à empresa ', 'a empresa ', 'na empresa ', 'da empresa ',
]))

# 2) Nome de exibicao do From (quando nao e generico nem cargo).
nome_remetente = limpar(remetente_original.split('<')[0]) if '<' in remetente_original else ''
if not empresa and nome_remetente and '@' not in nome_remetente:
    empresa = empresa_valida(nome_remetente)

# 3) Dominio do From (descartando provedores de e-mail).
if not empresa:
    empresa = empresa_do_dominio(remetente_original)

# 4) Ultimo recurso: suffix do assunto, somente se parecer empresa de verdade.
if not empresa and ' - ' in assunto:
    empresa = empresa_valida(assunto.split(' - ')[-1])

# Chave do cache: FNV-1a de assunto+remetente, sem guardar texto pessoal.
base_chave = (assunto + "|" + remetente).strip().lower()[:500]
h = 2166136261
for ch in base_chave:
    h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
# O prefixo invalida entradas antigas do cache (empresa extraida de forma incorreta).
dados["chaveCache"] = "v49-%08x-%x" % (h, len(base_chave))

precisa_ia = classificacao == ""

dados["classificacao"] = classificacao
dados["precisaIA"] = precisa_ia
dados["origem"] = origem
dados["assunto"] = assunto[:200]
dados["textoCurto"] = corpo[:300]
dados["remetente"] = remetente[:120]
dados["vaga"] = vaga[:200]
dados["empresa"] = empresa[:120]

return _item
