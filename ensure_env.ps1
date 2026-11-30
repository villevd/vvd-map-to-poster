# Makes sure .venv exists and holds the packages in requirements.txt. The launchers call this
# before starting Python, so a fresh clone or a changed requirements.txt installs itself.
# When everything is already installed it only compares one file hash.
$ErrorActionPreference = 'Continue'   # native tools write progress to stderr; check exit codes instead
Set-Location $PSScriptRoot

$py = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
$stamp = Join-Path $PSScriptRoot '.venv\requirements.sha256'
$hash = (Get-FileHash requirements.txt -Algorithm SHA256).Hash

$works = $false
if ((Test-Path $py) -and (Test-Path '.venv\pyvenv.cfg')) {
    try { & $py -c "pass"; $works = ($LASTEXITCODE -eq 0) } catch {}
}
if ($works -and (Test-Path $stamp) -and ((Get-Content $stamp -TotalCount 1) -eq $hash)) { exit 0 }

function Stop-Setup([string]$why) {
    Write-Host "`nSetup failed: $why"
    exit 1
}

Write-Host "Installing what the maps need (first run or requirements changed)..."
$uv = [bool](Get-Command uv -ErrorAction SilentlyContinue)

if (-not $works) {
    if ($uv) {
        uv venv --clear --python ">=3.11" .venv
    } else {
        if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
            Stop-Setup "Python 3.11 or newer is not installed (https://www.python.org/downloads/)."
        }
        python -m venv --clear .venv
    }
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $py)) { Stop-Setup "could not create .venv." }
}

function Install-Packages {
    if ($uv) { uv pip install --python $py @args } else { & $py -m pip install @args }
}

Install-Packages -r requirements.txt
if ($LASTEXITCODE -ne 0) { Stop-Setup "could not install requirements.txt (see the messages above)." }

# Optional: Overture Maps data for 3D mode. OpenStreetMap-only works without it.
Install-Packages "pyarrow>=15"
if ($LASTEXITCODE -ne 0) { Write-Host "pyarrow did not install; continuing without Overture data." }

Set-Content -Path $stamp -Value $hash -Encoding ascii
Write-Host "Setup done."
exit 0
