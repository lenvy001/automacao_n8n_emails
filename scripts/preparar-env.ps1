# Gera o .env a partir do .env.example com senha e chave aleatorias.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\preparar-env.ps1
# Nao sobrescreve um .env existente.

param([string]$Destino)

$raiz = Split-Path $PSScriptRoot -Parent
if (-not $Destino) { $Destino = Join-Path $raiz '.env' }
$exemplo = Join-Path $raiz '.env.example'

if (-not (Test-Path $exemplo)) { Write-Host "ERRO: $exemplo nao encontrado"; exit 1 }
if (Test-Path $Destino) { Write-Host "Ja existe $Destino - nada alterado."; exit 0 }

function Novo-Segredo([int]$n) {
  -join ((48..57) + (65..90) + (97..122) | Get-Random -Count $n | ForEach-Object { [char]$_ })
}

$senha = Novo-Segredo 32
$chave = Novo-Segredo 48
$token = Novo-Segredo 40

$linhas = Get-Content $exemplo | ForEach-Object {
  if ($_ -match '^POSTGRES_PASSWORD=\s*$') { "POSTGRES_PASSWORD=$senha" }
  elseif ($_ -match '^N8N_ENCRYPTION_KEY=\s*$') { "N8N_ENCRYPTION_KEY=$chave" }
  elseif ($_ -match '^N8N_RUNNERS_AUTH_TOKEN=\s*$') { "N8N_RUNNERS_AUTH_TOKEN=$token" }
  else { $_ }
}

Set-Content -Path $Destino -Value $linhas -Encoding ASCII
Write-Host "Criado $Destino"
Write-Host "POSTGRES_PASSWORD e N8N_ENCRYPTION_KEY foram gerados aleatoriamente (nao exibidos)."
Write-Host "Guarde essa chave: sem ela as credenciais salvas no n8n nao abrem."
