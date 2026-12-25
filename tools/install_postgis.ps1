<#
Installe PostGIS 3.7.0 dans un PostgreSQL 18 local (Windows, sans Docker).
A lancer dans un PowerShell administrateur :
    powershell -ExecutionPolicy Bypass -File tools\install_postgis.ps1

- Archive officielle OSGeo, somme MD5 controlee.
- Copie seulement l'extension postgis et ses bibliotheques.
- N'ecrase aucun fichier existant et ne redemarre pas PostgreSQL.
- La liste des fichiers ajoutes est ecrite dans <PgDir>\postgis-3.7.0-files.txt.
#>
param(
    [string]$PgDir = 'C:\Program Files\PostgreSQL\18',
    [string]$Archive = ''
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$name = 'postgis-bundle-pg18-3.7.0x64'
$md5 = '41338F51303A83AD26E903F8AAACCD83'

$principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Lancer ce script en administrateur.' }
if (-not (Test-Path "$PgDir\bin\postgres.exe")) { throw "PostgreSQL introuvable : $PgDir" }

$work = Join-Path $env:TEMP ('postgis-' + [guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null
try {
    if (-not $Archive) {
        $Archive = "$work\$name.zip"
        Invoke-WebRequest "https://download.osgeo.org/postgis/windows/pg18/$name.zip" -OutFile $Archive -UseBasicParsing
    }
    if ((Get-FileHash $Archive -Algorithm MD5).Hash -ne $md5) { throw 'Somme MD5 incorrecte : archive refusee.' }
    Write-Output 'Installation de PostGIS en cours, ne pas fermer cette fenetre...'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $wanted = '^(bin/[^/]+\.dll|lib/postgis-3\.dll|share/extension/postgis(\.control|--.+\.sql)|share/contrib/postgis-3\.7/proj/.+|gdal-data/.+)$'
    $added = @(); $present = 0
    $zip = [IO.Compression.ZipFile]::OpenRead($Archive)
    try {
        foreach ($entry in $zip.Entries) {
            $relative = $entry.FullName.Replace('\', '/') -replace "^$([regex]::Escape($name))/", ''
            if (-not $entry.Name -or $relative -notmatch $wanted -or $relative.Contains('..')) { continue }
            $target = Join-Path $PgDir $relative.Replace('/', '\')
            if (Test-Path -LiteralPath $target) { $present++; continue }
            New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target)
            $added += $target
        }
    }
    finally { $zip.Dispose() }
    $added | Out-File "$PgDir\postgis-3.7.0-files.txt" -Append -Encoding utf8
    Write-Output "PostGIS : $($added.Count) fichier(s) ajoute(s), $present deja present(s)."
}
finally { Remove-Item $work -Recurse -Force }
