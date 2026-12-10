// Valida o YAML do docker-compose sem precisar de Docker instalado.
// O stack e SQLite: n8n + task-runners, sem servico de banco.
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

const raiz = path.join(__dirname, '..');
const doc = yaml.parse(fs.readFileSync(path.join(raiz, 'docker-compose.yml'), 'utf8'));

const falhas = [];
const obrigatorio = (valor, nome) =>
  new RegExp('\\$\\{' + nome + ':\\?').test(String(valor || ''));

if (!doc.services || typeof doc.services !== 'object') falhas.push('sem services');
for (const nome of ['n8n', 'task-runners']) {
  if (!doc.services[nome]) falhas.push('servico ausente: ' + nome);
}
// Este projeto roda em SQLite: banco separado so aumenta o numero de falhas.
for (const proibido of ['postgres', 'postgresql', 'mysql', 'mariadb', 'ollama']) {
  if (doc.services[proibido]) falhas.push(proibido + ' nao faz parte deste stack (SQLite + OpenAI)');
}

const n8n = doc.services.n8n || {};
const env = n8n.environment || {};
if (env.DB_TYPE !== 'sqlite') falhas.push('DB_TYPE deve ser sqlite');
if (env.DB_POSTGRESDB_HOST || env.DB_POSTGRESDB_PASSWORD) {
  falhas.push('compose tem variavel de Postgres (stack e SQLite)');
}
if (!obrigatorio(env.N8N_ENCRYPTION_KEY, 'N8N_ENCRYPTION_KEY')) {
  falhas.push('N8N_ENCRYPTION_KEY sem obrigatoriedade');
}
if (env.N8N_RUNNERS_MODE !== 'external') falhas.push('N8N_RUNNERS_MODE deve ser external');
if (!obrigatorio(env.N8N_RUNNERS_AUTH_TOKEN, 'N8N_RUNNERS_AUTH_TOKEN')) {
  falhas.push('N8N_RUNNERS_AUTH_TOKEN sem obrigatoriedade no n8n');
}
if (env.N8N_RUNNERS_BROKER_LISTEN_ADDRESS !== '0.0.0.0') {
  falhas.push('broker do runner precisa escutar em 0.0.0.0');
}
if (String(env.N8N_PORT) !== '5678') falhas.push('N8N_PORT interno deve ser 5678');

// O banco SQLite mora em /home/node/.n8n: sem esse volume, tudo se perde ao recriar o container.
const volumesN8n = (n8n.volumes || []).map(String);
if (!volumesN8n.some((v) => /n8n_data:\/home\/node\/\.n8n$/.test(v))) {
  falhas.push('volume n8n_data precisa montar /home/node/.n8n (banco SQLite mora ali)');
}
const temVolume = (nome) =>
  !!doc.volumes && Object.prototype.hasOwnProperty.call(doc.volumes, nome);
if (!temVolume('n8n_data')) falhas.push('volume n8n_data nao declarado');
if (n8n.depends_on) falhas.push('n8n nao deve depender de outro servico de banco');

// A porta publicada deve usar N8N_HOST_PORT: N8N_PORT e lida pelo n8n como
// porta interna e pode ser sobrescrita por variavel de ambiente do sistema.
const portas = n8n.ports || [];
if (!portas.some((p) => /\$\{N8N_HOST_PORT:-/.test(String(p)) && /:5678$/.test(String(p)))) {
  falhas.push('porta do host deve ser ${N8N_HOST_PORT:-...}:5678');
}
if (portas.some((p) => /\$\{N8N_PORT/.test(String(p)))) {
  falhas.push('nao use ${N8N_PORT} para publicar porta (colide com a porta interna)');
}

const runners = doc.services['task-runners'] || {};
const runnersEnv = runners.environment || {};
if (!obrigatorio(runnersEnv.N8N_RUNNERS_AUTH_TOKEN, 'N8N_RUNNERS_AUTH_TOKEN')) {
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
if (!/^n8nio\/n8n:/.test(versaoN8n)) falhas.push('imagem do n8n inesperada');

// ---------- .env.example ----------
const exemplo = path.join(raiz, '.env.example');
if (fs.existsSync(exemplo)) {
  const txtEx = fs.readFileSync(exemplo, 'utf8');
  if (!/^N8N_HOST_PORT=/m.test(txtEx)) falhas.push('.env.example sem N8N_HOST_PORT');
  if (/^N8N_PORT=/m.test(txtEx)) falhas.push('.env.example com N8N_PORT (use N8N_HOST_PORT)');
  for (const chave of ['N8N_ENCRYPTION_KEY', 'N8N_RUNNERS_AUTH_TOKEN']) {
    if (!new RegExp('^' + chave + '=', 'm').test(txtEx)) falhas.push('.env.example sem ' + chave);
  }
  if (/^POSTGRES_PASSWORD=/m.test(txtEx)) falhas.push('.env.example com POSTGRES_PASSWORD (stack e SQLite)');
}

if (/troque_|changeme|password123/i.test(JSON.stringify(doc))) {
  falhas.push('valor padrao inseguro no compose');
}

if (falhas.length) {
  console.error('FALHOU: ' + falhas.join(' | '));
  process.exit(1);
}
console.log('OK compose valido | servicos: ' + Object.keys(doc.services).join(', ') +
  ' | DB_TYPE=sqlite (volume n8n_data) | runners em modo external | sem senha/chave padrao');
