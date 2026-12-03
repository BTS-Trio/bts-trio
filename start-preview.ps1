param([ValidateRange(1024,65535)][int]$Port = 8004)
$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$pythonPath = Join-Path $projectRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) { throw 'Project Python environment is missing.' }
$previewUrl = "http://127.0.0.1:$Port"
function Test-Preview {
    try { return (Invoke-RestMethod "$previewUrl/api/health" -TimeoutSec 2).status -eq 'ok' }
    catch { return $false }
}
if (-not (Test-Preview)) {
    $logDirectory = Join-Path $projectRoot 'var'
    New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
    $serverProcess = Start-Process -FilePath $pythonPath -ArgumentList @('-m','uvicorn','server.main:app','--host','127.0.0.1','--port',"$Port") -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory "preview-$Port.log") -RedirectStandardError (Join-Path $logDirectory "preview-$Port-error.log") -PassThru
    $ready = $false
    for ($attempt=0; $attempt -lt 15; $attempt++) {
        if (Test-Preview) { $ready=$true; break }
        if ($serverProcess.HasExited) { break }
        Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw "Server did not start. Check var/preview-$Port-error.log." }
    $serverProcess.Id | Set-Content -LiteralPath (Join-Path $logDirectory "preview-$Port.pid")
}
Write-Host "Preview ready: $previewUrl/#press"
Write-Host 'The website server runs separately from this terminal. Restart after reboot.'
try { Start-Process "$previewUrl/#press" }
catch { Write-Host "Open this address in your browser: $previewUrl/#press" }
