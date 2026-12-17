# Starts the 3D maps GUI and opens it in the browser, unless one is already running.
#   - scans ports 8777..8787 for a GUI that already answers and just opens that one
#   - otherwise starts a new server on the first free port (hidden, logging to logs\gui-<port>.log)
#   - waits until it answers before opening the browser
# Options:  -Port 8777  -NoBrowser  -Foreground (run in this window, Ctrl+C stops it)
param([int]$Port = 8777, [switch]$NoBrowser, [switch]$Foreground)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\apconsole.ps1"
Set-Location $PSScriptRoot
$last = $Port + 10

function Test-Gui([int]$p) {         # is a map3d GUI answering on this port?
    try {
        $r = Invoke-WebRequest "http://127.0.0.1:$p/api/themes" -UseBasicParsing -TimeoutSec 2
        return $r.StatusCode -eq 200
    } catch { return $false }
}
function Test-Busy([int]$p) {        # is anything listening on this port?
    return [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue)
}
function Open-Url([string]$url) {
    if ($NoBrowser) { return }
    Start-Process $url
}

# 1. A GUI is already running: reuse it
for ($p = $Port; $p -le $last; $p++) {
    if (Test-Gui $p) {
        Step ok "GUI already running on port $p, opening it"
        Open-Url "http://127.0.0.1:$p/"
        Write-Host "[ ok ] http://127.0.0.1:$p/"
        exit 0
    }
}

# 2. First port nobody is listening on
$free = $null
for ($p = $Port; $p -le $last; $p++) { if (-not (Test-Busy $p)) { $free = $p; break } }
if ($null -eq $free) {
    Step fail "No free port between $Port and $last" -Next "close a program on those ports, or run start_server.bat -Port <number>"
    exit 1
}
if ($free -ne $Port) {
    Step warn "Port $Port is used by something else, using $free" -Next "close the other program if you did not mean to run two"
}

& "$PSScriptRoot\ensure_env.ps1"
if ($LASTEXITCODE -ne 0) { exit 1 }
$py = (Resolve-Path '.venv\Scripts\python.exe').Path
$env:PYTHONUTF8 = '1'
$args = @('-m', 'map3d.gui', '--no-browser', '--port', "$free")

if ($Foreground) {
    Open-Url "http://127.0.0.1:$free/"
    & $py @args
    exit $LASTEXITCODE
}

New-Item -ItemType Directory -Force logs | Out-Null
$log = "logs\gui-$free.log"
Start-Process -FilePath $py -ArgumentList $args -WindowStyle Hidden `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err" | Out-Null

Step run "Starting the GUI on port $free"
for ($i = 0; $i -lt 60; $i++) {
    if (Test-Gui $free) {
        Step ok "GUI ready, running in the background"
        Open-Url "http://127.0.0.1:$free/"
        Write-Host "       log: $log   stop it with stop_server.bat"
        Write-Host "[ ok ] http://127.0.0.1:$free/"
        exit 0
    }
    Start-Sleep -Milliseconds 500
}
Step fail "The GUI did not answer in 30 s" -Next "read $log and $log.err"
exit 1
