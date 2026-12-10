# Sobe o n8n + task runners em um comando (Windows). Banco: SQLite no volume n8n_data.
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1
[CmdletBinding()]
param()

$ErrorActionPreference = 'Continue'
$raiz = Split-Path $PSScriptRoot -Parent
Set-Location $raiz

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "ERRO: Docker nao encontrado no PATH. Instale o Docker Desktop e abra-o." -ForegroundColor Red
  exit 1
}

# O daemon precisa estar de pe. Se o Docker Desktop estiver instalado mas fechado,
# tenta abrir e esperar, em vez de falhar com um erro de pipe que nao diz nada.
function Testar-Docker {
  docker info *> $null
  return ($LASTEXITCODE -eq 0)
}

if (-not (Testar-Docker)) {
  $exe = @(
    "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
    "$env:LOCALAPPDATA\Docker\Docker Desktop.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) {
    Write-Host "ERRO: o Docker nao esta rodando e o Docker Desktop nao foi encontrado." -ForegroundColor Red
    Write-Host "Instale/abra o Docker Desktop e rode de novo."
    exit 1
  }
  Write-Host "==> Docker Desktop esta fechado, abrindo (pode levar 1-2 minutos)..."
  Start-Process -FilePath $exe | Out-Null
  $subiu = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 3
    if (Testar-Docker) { $subiu = $true; break }
  }
  if (-not $subiu) {
    Write-Host "ERRO: o Docker Desktop nao respondeu. Abra-o manualmente e veja se aparece erro." -ForegroundColor Red
    $hipervisor = (Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue).HypervisorPresent
    if (-not $hipervisor) {
      Write-Host ""
      Write-Host "CAUSA PROVAVEL: o hipervisor do Windows esta DESLIGADO no boot." -ForegroundColor Yellow
      Write-Host "Sem ele o WSL2 nao inicia (erro HCS_E_HYPERV_NOT_INSTALLED) e o Docker Desktop nao sobe."
      Write-Host "Abra o PowerShell como ADMINISTRADOR, rode e reinicie a maquina:"
      Write-Host "  bcdedit /set hypervisorlaunchtype auto"
      Write-Host "Depois confirme com: wsl -d docker-desktop -- echo ok"
    }
    exit 1
  }
  Write-Host "==> Docker pronto."
}

if (-not (Test-Path (Join-Path $raiz '.env'))) {
  Write-Host "==> .env nao existe, gerando com segredos aleatorios"
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'preparar-env.ps1')
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# .env copiado do .env.example sem preencher derruba o compose com uma mensagem
# pouco obvia: avise antes de tentar subir.
$envTxt = Get-Content (Join-Path $raiz '.env') -Raw
$faltando = @()
foreach ($chave in 'N8N_ENCRYPTION_KEY', 'N8N_RUNNERS_AUTH_TOKEN') {
  if ($envTxt -notmatch "(?m)^$chave=\S+") { $faltando += $chave }
}
if ($faltando.Count -gt 0) {
  Write-Host ("ERRO: o .env existe mas esta sem: " + ($faltando -join ', ')) -ForegroundColor Red
  Write-Host "Preencha esses campos ou apague o arquivo e rode de novo (gera aleatorio):"
  Write-Host "  Remove-Item .env; powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1"
  exit 1
}

$porta = 5678
$linha = Select-String -Path (Join-Path $raiz '.env') -Pattern '^N8N_HOST_PORT=(.+)$' -ErrorAction SilentlyContinue
if ($linha) { $porta = $linha.Matches[0].Groups[1].Value.Trim() }

# Porta ocupada por outra coisa (o n8n local da maquina, por exemplo) e o erro
# mais comum depois do proprio Docker: avise antes de tentar subir.
$ocupada = Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue
$nosso = (docker compose ps n8n 2>$null | Select-String 'Up')
if ($ocupada -and -not $nosso) {
  $dono = (Get-Process -Id $ocupada[0].OwningProcess -ErrorAction SilentlyContinue).ProcessName
  Write-Host "ERRO: a porta $porta ja esta em uso" -ForegroundColor Red -NoNewline
  if ($dono) { Write-Host " (processo: $dono)" } else { Write-Host "" }
  Write-Host "Troque no .env (a porta interna do n8n continua 5678):"
  Write-Host "  N8N_HOST_PORT=5679"
  Write-Host "  WEBHOOK_URL=http://localhost:5679/"
  exit 1
}

Write-Host "==> subindo n8n e task-runners (banco SQLite no volume n8n_data)"
$saidaDocker = docker compose up -d 2>&1
$saidaDocker | ForEach-Object { Write-Host $_ }
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERRO: o docker compose falhou. Logs: docker compose logs" -ForegroundColor Red
  exit $LASTEXITCODE
}

Write-Host "==> esperando o n8n responder em http://localhost:$porta"
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  try {
    $r = Invoke-WebRequest "http://localhost:$porta/healthz" -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $ok = $true; break }
  } catch { }
  Start-Sleep -Seconds 3
}

if (-not $ok) {
  Write-Host "O n8n nao respondeu em 3 minutos." -ForegroundColor Yellow
  Write-Host "Veja o que aconteceu com: docker compose ps   e   docker compose logs -f n8n"
  exit 1
}

Write-Host ""
Write-Host "Pronto. Abra http://localhost:$porta e crie a conta de dono." -ForegroundColor Green
Write-Host "Depois: importe workflows/demo-sem-credenciais.json (nao precisa de nada)"
Write-Host "        e rode o workflow para ver a classificacao funcionando."
Write-Host "Para o fluxo real: workflows/0-preparar-data-tables.json,"
Write-Host "        depois workflows/gmail-classificar-e-salvar-vagas-v4.10.json."
