// Gera uma copia segura de um workflow exportado do n8n para publicar no GitHub.
// Uso: node scripts/sanitizar-workflow.js <origem.json> <destino.json>
const fs = require('fs');
const path = require('path');

const NOME_PADRAO = 'gmail-classificar-e-salvar-vagas-v4.10.json';

const origem = process.argv[2];
const destino = process.argv[3] || path.join(__dirname, '..', 'workflows', NOME_PADRAO);

if (!origem) {
  console.error('uso: node scripts/sanitizar-workflow.js <origem.json> [destino.json]');
  process.exit(1);
}

const w = JSON.parse(fs.readFileSync(origem, 'utf8'));

// Metadados da instancia e dados fixados de teste nao entram no repositorio.
delete w.id;
delete w.versionId;
delete w.createdAt;
delete w.updatedAt;
delete w.meta;
delete w.nodeGroups;
w.active = false;
w.pinData = {};
w.settings = { executionOrder: 'v1', binaryMode: 'separate' };

// Credenciais devem ser escolhidas por quem importar.
for (const no of w.nodes) {
  delete no.credentials;
  delete no.credentialsName;
}

fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, JSON.stringify(w, null, 2) + '\n', 'utf8');

// Validacao de integridade e seguranca.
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
        if (typeof c.index !== 'number') falhas.push('index invalido: ' + de);
        if (c.type !== tipo) falhas.push('tipo de conexao invalido: ' + de);
      }
    }
  }
}
const texto = fs.readFileSync(destino, 'utf8');
if (/AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|Bearer\s+\S+|N8N_ENCRYPTION_KEY\s*=/i.test(texto)) {
  falhas.push('possivel segredo literal');
}
if (/"credentials"\s*:/.test(texto)) falhas.push('referencia de credencial residual');
if (/postgres-credentials|n8n\.env/.test(texto)) falhas.push('caminho local sensivel');
for (const no of w.nodes) {
  if (no.type === 'n8n-nodes-base.code' && no.parameters.language !== 'pythonNative') {
    falhas.push('node de codigo nao Python: ' + no.name);
  }
}
if (falhas.length) {
  console.error('FALHOU: ' + falhas.join(' | '));
  process.exit(1);
}
console.log('OK ' + destino + ' | ' + w.nodes.length + ' nodes | 0 credenciais | sem segredos');
