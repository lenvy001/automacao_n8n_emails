// Sincroniza o repositorio com um workflow exportado do n8n.
//
// O que faz:
//  1. sanitiza o JSON (remove id/versionId/meta/credenciais/pinData, active=false)
//     e grava em workflows/;
//  2. extrai o codigo Python de cada Code node para codigo/*.py;
//  3. atualiza o workflow que cria as Data Tables e o demo sem credenciais.
//
// Uso:
//   node scripts/sincronizar-workflow.js produtos.json
//   node scripts/sincronizar-workflow.js produtos.json --saida=gmail-classificar-e-salvar-vagas-v4.10.json
//
// O nome do arquivo de saida e obrigatorio quando nao for o padrao abaixo.
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const SAIDA_PADRAO = 'gmail-classificar-e-salvar-vagas-v4.10.json';

// Code node -> arquivo em codigo/. Comparacao por trecho do nome, sem acento e
// em minusculas, para sobreviver a renomeacoes e ao sufixo numerico do n8n.
const CODIGO = [
  { chave: 'classificar (sem token)', arquivo: 'pre_classificador.py', papel: 'pre-classificacao por regras (0 token)' },
  { chave: 'preparar cache', arquivo: 'preparar_cache.py', papel: 'normaliza a linha antes do upsert no cache' },
  { chave: 'normalizar', arquivo: 'normalizar_resposta_ia.py', papel: 'converte a resposta do modelo em rotulo + chave' }
];

function semAcento(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const args = process.argv.slice(2);
const entrada = args.find((a) => !a.startsWith('--'));
if (!entrada) {
  console.error('uso: node scripts/sincronizar-workflow.js <workflow-exportado.json> [--saida=nome.json]');
  process.exit(1);
}
const paramSaida = args.find((a) => a.startsWith('--saida='));
const nomeSaida = paramSaida ? paramSaida.split('=')[1] : SAIDA_PADRAO;

const bruto = JSON.parse(fs.readFileSync(entrada, 'utf8'));

// ---------- 1. workflow principal sanitizado ----------
const w = JSON.parse(JSON.stringify(bruto));
delete w.id;
delete w.versionId;
delete w.createdAt;
delete w.updatedAt;
delete w.meta;
delete w.nodeGroups;
w.active = false;
w.pinData = {};
w.tags = [];
w.settings = { executionOrder: 'v1', binaryMode: 'separate' };
for (const no of w.nodes) {
  delete no.credentials;
  // Nome de credencial nao ajuda quem importa e pode expor apelidos internos.
  delete no.credentialsName;
}

const destinoWorkflow = path.join(raiz, 'workflows', nomeSaida);
fs.writeFileSync(destinoWorkflow, JSON.stringify(w, null, 2) + '\n', 'utf8');
console.log('workflow: ' + path.relative(raiz, destinoWorkflow) + ' | nodes: ' + w.nodes.length);

// ---------- 2. codigo Python dos Code nodes ----------
const pastaCodigo = path.join(raiz, 'codigo');
fs.mkdirSync(pastaCodigo, { recursive: true });
const naoMapeados = [];
for (const no of w.nodes) {
  if (no.type !== 'n8n-nodes-base.code') continue;
  const alvo = CODIGO.find((c) => semAcento(no.name).includes(c.chave));
  if (!alvo) {
    naoMapeados.push(no.name);
    continue;
  }
  const codigo = no.parameters.pythonCode || no.parameters.jsCode || '';
  fs.writeFileSync(path.join(pastaCodigo, alvo.arquivo), codigo, 'utf8');
  console.log('codigo: codigo/' + alvo.arquivo + ' (' + codigo.length + ' bytes) <- ' + no.name);
}
if (naoMapeados.length) {
  console.log('AVISO: Code node sem arquivo de destino: ' + naoMapeados.join(', '));
}

// ---------- 3. workflow que cria as Data Tables ----------
const prepPath = path.join(raiz, 'workflows', '0-preparar-data-tables.json');
if (fs.existsSync(prepPath)) {
  const prep = JSON.parse(fs.readFileSync(prepPath, 'utf8'));
  const colunasResultado = ['Chave', 'ChaveNegocio', 'Vaga', 'Empresa', 'Assunto', 'Remetente', 'ClassificadoEm'];
  for (const no of prep.nodes) {
    if (no.type !== 'n8n-nodes-base.dataTable') continue;
    if (no.parameters.tableName === 'classificacao_cache') continue;
    no.parameters.columns.column = colunasResultado.map((nome) => ({ name: nome, type: 'string' }));
  }
  for (const no of prep.nodes) {
    if (no.type !== 'n8n-nodes-base.stickyNote') continue;
    no.parameters.content = [
      '## Preparar instancia',
      '',
      'Cria as 4 Data Tables usadas pelo workflow principal.',
      '',
      '- Pode rodar quantas vezes quiser: se a tabela ja existe, ela e reaproveitada (`Reuse Existing Tables`).',
      '- Rode **antes** de importar/executar `' + nomeSaida + '`.',
      '- Tabelas de resultado usam `Chave` (id do Gmail) e `ChaveNegocio` (empresa|vaga|classe).',
      '- Nao cria linhas nem credenciais.'
    ].join('\n');
  }
  fs.writeFileSync(prepPath, JSON.stringify(prep, null, 2) + '\n', 'utf8');
  console.log('workflow: workflows/0-preparar-data-tables.json (colunas atualizadas)');
}

// ---------- 4. demo sem credenciais ----------
const demoPath = path.join(raiz, 'workflows', 'demo-sem-credenciais.json');
const preClassificador = w.nodes.find((no) => {
  const alvo = CODIGO[0];
  return no.type === 'n8n-nodes-base.code' && semAcento(no.name).includes(alvo.chave);
});
if (fs.existsSync(demoPath) && preClassificador) {
  const demo = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
  for (const no of demo.nodes) {
    if (semAcento(no.name).includes('pre-classificar')) {
      no.parameters.pythonCode = preClassificador.parameters.pythonCode;
    }
  }
  fs.writeFileSync(demoPath, JSON.stringify(demo, null, 2) + '\n', 'utf8');
  console.log('workflow: workflows/demo-sem-credenciais.json (pre-classificador sincronizado)');
}

// ---------- 5. validacao de integridade ----------
const falhas = [];
const nomes = w.nodes.map((n) => n.name);
const ids = w.nodes.map((n) => n.id);
if (new Set(nomes).size !== nomes.length) falhas.push('nomes duplicados');
if (new Set(ids).size !== ids.length) falhas.push('ids duplicados');
for (const de of Object.keys(w.connections || {})) {
  if (!nomes.includes(de)) falhas.push('origem inexistente: ' + de);
  for (const tipo of Object.keys(w.connections[de])) {
    for (const slot of w.connections[de][tipo] || []) {
      for (const c of slot) {
        if (!nomes.includes(c.node)) falhas.push('destino inexistente: ' + c.node);
        if (typeof c.index !== 'number') falhas.push('index invalido em ' + de);
        if (c.type !== tipo) falhas.push('tipo de conexao invalido em ' + de);
      }
    }
  }
}
const texto = fs.readFileSync(destinoWorkflow, 'utf8');
if (/AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|Bearer\s+\S+|N8N_ENCRYPTION_KEY\s*=/i.test(texto)) falhas.push('possivel segredo literal');
if (/"credentials"\s*:/.test(texto)) falhas.push('referencia de credencial residual');
if (/postgres-credentials|n8n\.env/i.test(texto)) falhas.push('caminho local sensivel');
for (const no of w.nodes) {
  if (no.type === 'n8n-nodes-base.code' && no.parameters.language !== 'pythonNative') {
    falhas.push('node de codigo nao Python: ' + no.name);
  }
}
if (falhas.length) {
  console.error('FALHOU: ' + falhas.join(' | '));
  process.exit(1);
}
console.log('OK: ' + w.nodes.length + ' nodes | 0 credenciais | sem segredos | conexoes integras');
