# Sobe o n8n + Postgres + task runners em um comando (Windows).
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1 -ComIA
[CmdletBinding()]
param(
  [switch]$ComIA
)

$ErrorActionPreference = 'Continue'
$raiz = Split-Path $PSScriptRoot -Parent
Set-Location $raiz

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "ERRO: Docker nao encontrado no PATH. Instale o Docker Desktop e abra-o." -ForegroundColor Red
  exit 1
}

# Docker Desktop as vezes demora a responder depois do login no Windows.
try { docker info *> $null } catch {
  Write-Host "ERRO: o Docker nao esta rodando. Abra o Docker Desktop e tente de novo." -ForegroundColor Red
  exit 1
}

if (-not (Test-Path (Join-Path $raiz '.env'))) {
  Write-Host "==> .env nao existe, gerando com segredos aleatorios"
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'preparar-env.ps1')
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$porta = 5678
$linha = Select-String -Path (Join-Path $raiz '.env') -Pattern '^N8N_HOST_PORT=(.+)$' -ErrorAction SilentlyContinue
if ($linha) { $porta = $linha.Matches[0].Groups[1].Value.Trim() }

Write-Host "==> subindo postgres, n8n e task-runners"
if ($ComIA) {
  $saidaDocker = docker compose up -d postgres n8n task-runners ollama 2>&1
} else {
  $saidaDocker = docker compose up -d postgres n8n task-runners 2>&1
}
$saidaDocker | ForEach-Object { Write-Host $_ }
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> esperando o n8n responder em http://localhost:$porta"
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  try {
    $r = Invoke-WebRequest "http://localhost:$porta/healthz" -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $ok = $true; break }
  } catch { }
  Start-Sleep -Seconds 3
}

if ($ComIA) {
  Write-Host "==> baixando o modelo de IA (pode demorar alguns minutos)"
  $pull = docker compose exec -T ollama ollama pull qwen3.5:4b 2>&1
  $pull | ForEach-Object { Write-Host $_ }
}

if (-not $ok) {
  Write-Host "O n8n ainda nao respondeu. Veja os logs com: docker compose logs -f n8n" -ForegroundColor Yellow
  exit 1
}

Write-Host ""
Write-Host "Pronto. Abra http://localhost:$porta e crie a conta de dono." -ForegroundColor Green
Write-Host "Depois: importe workflows/demo-sem-credenciais.json (nao precisa de nada)"
Write-Host "        e rode o workflow para ver a classificacao funcionando."
