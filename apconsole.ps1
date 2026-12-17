# apconsole v1 - Assembly Point console standard (see STANDARD.md). ASCII only, PowerShell 5.1 safe.
#   . "$PSScriptRoot\apconsole.ps1"
#   Start-Console 'Autobots' -Version '1.2.0'
#   Step ok 'Node v22'; Step run 'Installing dependencies'; Step fail 'Python not found' -Next 'Install Python 3.11+'
#   Stop-Launch 'Could not start' -LogPath $log   # fatal box, log tail, window stays open, exit 1
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

function Start-Console {
    param([Parameter(Mandatory)][string]$Name, [string]$Version = '', [hashtable]$Rows = @{}, [string]$Hint = 'Ctrl+C to stop')
    try { $Host.UI.RawUI.WindowTitle = "$Name - server" } catch { }
    $rule = '-' * 66
    $right = if ($Version) { "v$Version" } else { '' }
    Write-Host ''
    Write-Host ("  $Name" + $right.PadLeft(66 - $Name.Length)) -ForegroundColor White
    Write-Host "  $rule" -ForegroundColor DarkGray
    foreach ($k in $Rows.Keys) { Write-Host ('  ' + $k.PadRight(10) + ' ') -NoNewline -ForegroundColor Cyan; Write-Host $Rows[$k] }
    Write-Host ('  ' + 'Started'.PadRight(10) + ' ') -NoNewline -ForegroundColor Cyan
    Write-Host (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
    if ($Hint) { Write-Host "  $rule" -ForegroundColor DarkGray; Write-Host "  $Hint" }
    Write-Host ''
}

function Step {
    param([ValidateSet('ok', 'run', 'warn', 'fail', 'skip')][string]$Kind, [Parameter(Mandatory)][string]$Text, [string]$Next = '')
    $map = @{ ok = @(' ok ', 'Green'); run = @(' .. ', 'Cyan'); warn = @('warn', 'Yellow'); fail = @('FAIL', 'Red'); skip = @('skip', 'DarkGray') }
    Write-Host '[' -NoNewline
    Write-Host $map[$Kind][0] -NoNewline -ForegroundColor $map[$Kind][1]
    Write-Host "] $Text"
    if ($Next -and ($Kind -eq 'warn' -or $Kind -eq 'fail')) { Write-Host "       next: $Next" -ForegroundColor Yellow }
}

function Write-Log {
    param([ValidateSet('DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL')][string]$Level = 'INFO', [string]$Tag = 'launch', [Parameter(Mandatory)][string]$Message)
    $c = @{ DEBUG = 'Blue'; INFO = 'Green'; WARN = 'Yellow'; ERROR = 'Red'; FATAL = 'Red' }[$Level]
    if ($Tag.Length -gt 10) { $Tag = $Tag.Substring(0, 9) + '~' }
    Write-Host ((Get-Date -Format 'HH:mm:ss') + ' ') -NoNewline -ForegroundColor DarkGray
    Write-Host ($Level.PadRight(5) + ' ') -NoNewline -ForegroundColor $c
    Write-Host ($Tag.PadRight(10) + ' ') -NoNewline -ForegroundColor Cyan
    Write-Host $Message
}

function Show-Notice {
    param([ValidateSet('fatal', 'action', 'info')][string]$Kind = 'info', [Parameter(Mandatory)][string]$Title, [string]$Body = '')
    $c = @{ fatal = 'Red'; action = 'Yellow'; info = 'Cyan' }[$Kind]
    $lines = @("  $($Kind.ToUpper())  $Title")
    if ($Body) { $lines += ''; $lines += @($Body -split "`r?`n" | ForEach-Object { "  $_" }) }
    $w = [Math]::Max(64, ($lines | ForEach-Object { $_.Length + 2 } | Measure-Object -Maximum).Maximum)
    Write-Host ('+' + ('-' * $w) + '+') -ForegroundColor $c
    foreach ($l in $lines) {
        Write-Host '|' -NoNewline -ForegroundColor $c
        Write-Host $l.PadRight($w) -NoNewline
        Write-Host '|' -ForegroundColor $c
    }
    Write-Host ('+' + ('-' * $w) + '+') -ForegroundColor $c
}

function Stop-Launch {
    param([Parameter(Mandatory)][string]$Message, [string]$LogPath = '', [int]$Tail = 15)
    $body = ''
    if ($LogPath) { $body = "Logs: $LogPath" }
    Show-Notice -Kind fatal -Title $Message -Body $body
    if ($LogPath -and (Test-Path $LogPath)) { Get-Content $LogPath -Tail $Tail | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray } }
    Write-Host ''
    Write-Host 'Press any key to close this window.'
    try { $null = $Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown') } catch { }
    exit 1
}
