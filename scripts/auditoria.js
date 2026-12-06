// Auditoria final do pacote: arquivos presentes e padroes de segredo.
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');

function listar(diretorio, prefixo = '') {
  const out = [];
  for (const e of fs.readdirSync(diretorio, { withFileTypes: true })) {
    if (e.name === '.git') continue;
    const rel = prefixo ? prefixo + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...listar(path.join(diretorio, e.name), rel));
    else out.push(rel);
  }
  return out;
}

const arquivos = listar(raiz);
console.log('ARQUIVOS:');
for (const f of arquivos) console.log('  ' + f);

const padroes = [
  [/AIza[0-9A-Za-z_-]{20,}/, 'chave de API'],
  [/sk-[A-Za-z0-9]{20,}/, 'token'],
  [/Bearer\s+\S+/i, 'bearer'],
  [/PGPASSWORD[ \t]*=[ \t]*\S+/i, 'senha Postgres preenchida'],
  [/"credentials"\s*:\s*\{/, 'credencial no workflow']
];
let problemas = 0;
for (const f of arquivos) {
  const txt = fs.readFileSync(path.join(raiz, f), 'utf8');
  for (const [re, nome] of padroes) {
    if (re.test(txt)) {
      console.log('PROBLEMA: ' + nome + ' em ' + f);
      problemas++;
    }
  }
  // Arquivos de exemplo devem manter os campos sensiveis vazios.
  if (f === '.env.example') {
    for (const linha of txt.split(/\r?\n/)) {
      const m = linha.match(/^(POSTGRES_PASSWORD|N8N_ENCRYPTION_KEY|N8N_RUNNERS_AUTH_TOKEN|PGPASSWORD)=(.*)$/i);
      if (m && m[2].trim() !== '') {
        console.log('PROBLEMA: ' + m[1] + ' preenchido em .env.example');
        problemas++;
      }
    }
  }
}
const w = JSON.parse(fs.readFileSync(path.join(raiz, 'workflows/gmail-classificar-hibrido-python-v4.9.json'), 'utf8'));
if (!Array.isArray(w.nodes) || !w.connections) {
  console.log('PROBLEMA: JSON de workflow invalido');
  problemas++;
}
if (w.active !== false) {
  console.log('PROBLEMA: workflow nao esta inactive');
  problemas++;
}
console.log(problemas ? 'FALHOU: ' + problemas + ' problema(s)' : 'OK: pacote limpo (' + arquivos.length + ' arquivos)');
process.exit(problemas ? 1 : 0);
