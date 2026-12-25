<#
Sauvegarde la base et les pièces jointes, puis supprime les jetons expirés.
  powershell -ExecutionPolicy Bypass -File tools\sauvegarde.ps1
  powershell -ExecutionPolicy Bypass -File tools\sauvegarde.ps1 -Planifier   # chaque jour à 2 h
Restauration : pg_restore --clean --if-exists -U postgres -d gestion_catastrophes base.dump
#>
param(
    [string]$Dossier = (Join-Path $env:USERPROFILE 'Sauvegardes\ForcesAuxiliaires'),
    [int]$Conserver = 14,
    [switch]$Planifier
)
$ErrorActionPreference = 'Stop'

if ($Planifier) {
    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Dossier `"$Dossier`" -Conserver $Conserver"
    Register-ScheduledTask -TaskName 'Forces Auxiliaires - Sauvegarde' `
        -Action (New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments) `
        -Trigger (New-ScheduledTaskTrigger -Daily -At '02:00') `
        -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) | Out-Null
    'Sauvegarde planifiée chaque jour à 2 h.'
    return
}

$backend = Join-Path (Split-Path $PSScriptRoot) 'backend'
$config = @{ DB_NAME = 'gestion_catastrophes'; DB_USER = 'postgres'; DB_HOST = 'localhost'; DB_PORT = '5432'; PG_BIN = 'C:\Program Files\PostgreSQL\18\bin' }
foreach ($ligne in Get-Content (Join-Path $backend '.env') -Encoding UTF8) {
    if ($ligne -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$' -and $Matches[2]) { $config[$Matches[1]] = $Matches[2] }
}

$cible = Join-Path $Dossier (Get-Date -Format 'yyyy-MM-dd_HHmmss')
New-Item -ItemType Directory -Force $cible | Out-Null
$env:PGPASSWORD = $config.DB_PASSWORD
try {
    & (Join-Path $config.PG_BIN 'pg_dump.exe') -Fc -w -h $config.DB_HOST -p $config.DB_PORT -U $config.DB_USER -f (Join-Path $cible 'base.dump') $config.DB_NAME
    if ($LASTEXITCODE) { throw "pg_dump a échoué (code $LASTEXITCODE)." }
} finally {
    Remove-Item Env:PGPASSWORD
}
$documents = if ($config.DOCUMENTS_ROOT) { $config.DOCUMENTS_ROOT } else { Join-Path $backend 'var\documents' }
if (Test-Path $documents) { Copy-Item $documents (Join-Path $cible 'documents') -Recurse }

# Seuls les dossiers créés par ce script (nom daté) sont supprimés, et seulement après une sauvegarde réussie.
Get-ChildItem $Dossier -Directory | Where-Object Name -Match '^\d{4}-\d{2}-\d{2}_\d{6}$' |
    Sort-Object Name -Descending | Select-Object -Skip $Conserver | Remove-Item -Recurse -Force

Push-Location $backend
try { & .\.venv312\Scripts\python.exe manage.py flushexpiredtokens } finally { Pop-Location }
if ($LASTEXITCODE) { throw 'Les jetons expirés n''ont pas été supprimés.' }
"Sauvegarde terminée : $cible"
