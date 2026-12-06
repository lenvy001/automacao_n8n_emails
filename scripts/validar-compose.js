// Valida o YAML do docker-compose sem precisar de Docker instalado.
const fs = require('fs');
const path = require('path');

const candidatos = [
  'B:/n8n/npm-global/node_modules/n8n/node_modules/yaml',
  'B:/n8n/npm-global/node_modules/yaml',
  'yaml'
];
let yaml = null;
for (const c of candidatos) {
  try { yaml = require(c); break; } catch (e) {}
}
if (!yaml) {
  console.error('modulo yaml nao encontrado');
  process.exit(1);
}

const arquivo = path.join(__dirname, '..', 'docker-compose.yml');
const doc = yaml.parse(fs.readFileSync(arquivo, 'utf8'));

const falhas = [];
if (!doc.services || typeof doc.services !== 'object') falhas.push('sem services');
for (const nome of ['postgres', 'n8n', 'ollama']) {
  if (!doc.services[nome]) falhas.push('servico ausente: ' + nome);
}
const n8n = doc.services.n8n || {};
const env = n8n.environment || {};
if (env.DB_TYPE !== 'postgresdb') falhas.push('DB_TYPE incorreto');
if (!env.N8N_ENCRYPTION_KEY || !/\$\{N8N_ENCRYPTION_KEY:\?/.test(String(env.N8N_ENCRYPTION_KEY))) {
  falhas.push('N8N_ENCRYPTION_KEY sem obrigatoriedade');
}
if (!env.DB_POSTGRESDB_PASSWORD || !/\$\{POSTGRES_PASSWORD:\?/.test(String(env.DB_POSTGRESDB_PASSWORD))) {
  falhas.push('senha do banco sem obrigatoriedade');
}
const pg = doc.services.postgres || {};
const pgEnv = pg.environment || {};
if (!/\$\{POSTGRES_PASSWORD:\?/.test(String(pgEnv.POSTGRES_PASSWORD))) {
  falhas.push('POSTGRES_PASSWORD sem obrigatoriedade');
}
const txt = fs.readFileSync(arquivo, 'utf8');
if (/troque_|changeme|password123/i.test(txt)) falhas.push('valor padrao inseguro no compose');

if (falhas.length) {
  console.error('FALHOU: ' + falhas.join(' | '));
  process.exit(1);
}
console.log('OK compose valido | servicos: ' + Object.keys(doc.services).join(', ') +
  ' | sem senha/chave padrao');
