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
for (const nome of ['postgres', 'n8n', 'task-runners']) {
  if (!doc.services[nome]) falhas.push('servico ausente: ' + nome);
}
// O workflow v4.10 usa OpenAI (credencial dentro do n8n): nao sobe modelo local.
if (doc.services.ollama) falhas.push('ollama nao faz parte deste stack (v4.10 usa OpenAI)');
const n8n = doc.services.n8n || {};
const env = n8n.environment || {};
if (env.DB_TYPE !== 'postgresdb') falhas.push('DB_TYPE incorreto');
if (!env.N8N_ENCRYPTION_KEY || !/\$\{N8N_ENCRYPTION_KEY:\?/.test(String(env.N8N_ENCRYPTION_KEY))) {
  falhas.push('N8N_ENCRYPTION_KEY sem obrigatoriedade');
}
if (!env.DB_POSTGRESDB_PASSWORD || !/\$\{POSTGRES_PASSWORD:\?/.test(String(env.DB_POSTGRESDB_PASSWORD))) {
  falhas.push('senha do banco sem obrigatoriedade');
}
if (env.N8N_RUNNERS_MODE !== 'external') falhas.push('N8N_RUNNERS_MODE deve ser external');
if (!/\$\{N8N_RUNNERS_AUTH_TOKEN:\?/.test(String(env.N8N_RUNNERS_AUTH_TOKEN))) {
  falhas.push('N8N_RUNNERS_AUTH_TOKEN sem obrigatoriedade');
}
if (env.N8N_RUNNERS_BROKER_LISTEN_ADDRESS !== '0.0.0.0') {
  falhas.push('broker do runner precisa escutar em 0.0.0.0');
}
const runners = doc.services['task-runners'] || {};
const runnersEnv = runners.environment || {};
if (!/\$\{N8N_RUNNERS_AUTH_TOKEN:\?/.test(String(runnersEnv.N8N_RUNNERS_AUTH_TOKEN))) {
  falhas.push('runner sem token obrigatorio');
}
if (String(runnersEnv.N8N_RUNNERS_TASK_BROKER_URI || '') !== 'http://n8n:5679') {
  falhas.push('runner apontando para broker errado');
}
const versaoN8n = String(n8n.image || '');
const versaoRunners = String(runners.image || '');
if (versaoN8n.split(':')[1] !== versaoRunners.split(':')[1]) {
  falhas.push('versao do runners diferente da do n8n');
}
const pg = doc.services.postgres || {};
const pgEnv = pg.environment || {};
if (!/\$\{POSTGRES_PASSWORD:\?/.test(String(pgEnv.POSTGRES_PASSWORD))) {
  falhas.push('POSTGRES_PASSWORD sem obrigatoriedade');
}
// A porta publicada deve usar N8N_HOST_PORT: N8N_PORT e lida pelo n8n como
// porta interna e pode ser sobrescrita por variavel de ambiente do sistema.
const portas = n8n.ports || [];
if (!portas.some((p) => /\$\{N8N_HOST_PORT:-/.test(String(p)) && /:5678$/.test(String(p)))) {
  falhas.push('porta do host deve ser ${N8N_HOST_PORT:-...}:5678');
}
if (portas.some((p) => /\$\{N8N_PORT/.test(String(p)))) {
  falhas.push('nao use ${N8N_PORT} para publicar porta (colide com a porta interna)');
}
if (String(env.N8N_PORT) !== '5678') falhas.push('N8N_PORT interno deve ser 5678');
const exemplo = path.join(__dirname, '..', '.env.example');
if (fs.existsSync(exemplo)) {
  const txtEx = fs.readFileSync(exemplo, 'utf8');
  if (!/^N8N_HOST_PORT=/m.test(txtEx)) falhas.push('.env.example sem N8N_HOST_PORT');
  if (/^N8N_PORT=/m.test(txtEx)) falhas.push('.env.example com N8N_PORT (use N8N_HOST_PORT)');
}
const txt = fs.readFileSync(arquivo, 'utf8');
if (/troque_|changeme|password123/i.test(txt)) falhas.push('valor padrao inseguro no compose');

if (falhas.length) {
  console.error('FALHOU: ' + falhas.join(' | '));
  process.exit(1);
}
console.log('OK compose valido | servicos: ' + Object.keys(doc.services).join(', ') +
  ' | runners em modo external | sem senha/chave padrao');
