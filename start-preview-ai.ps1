param([ValidateRange(1024,65535)][int]$Port = 8007)
$ErrorActionPreference = 'Stop'
try {
    $existing=Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
} catch { $existing=$null }
if ($existing) { throw "Port $Port already has a running server. Choose another port or close that server first." }
$previousKey=$env:OPENAI_API_KEY
$previousModel=$env:OPENAI_MODEL
$previousEnabled=$env:BTS_TRIO_ENABLE_AI
try {
    if (-not $env:OPENAI_API_KEY) {
        $null=Read-Host 'Copy your API key in the browser, return here, then press Enter. Do not paste the key into chat'
        $copiedKey=([string](Get-Clipboard -Raw)).Trim()
        if ($copiedKey -notmatch '^sk-\S{20,}$') { throw 'The clipboard does not contain an API key. Nothing was printed or saved.' }
        $env:OPENAI_API_KEY=$copiedKey
        Remove-Variable copiedKey
    }
    if (-not $env:OPENAI_MODEL) {
        $modelName=Read-Host 'Enter the API model name you used successfully in the earlier exercise'
        if ([string]::IsNullOrWhiteSpace($modelName)) { throw 'A model name is required.' }
        $env:OPENAI_MODEL=$modelName.Trim()
    }
    $env:BTS_TRIO_ENABLE_AI='1'
    & (Join-Path $PSScriptRoot 'start-preview.ps1') -Port $Port
    Write-Host "AI preview: http://127.0.0.1:$Port/#search?q=GOLDEN"
    Write-Host 'The key was passed to the server process; no credential file was created.'
} finally {
    $env:OPENAI_API_KEY=$previousKey
    $env:OPENAI_MODEL=$previousModel
    $env:BTS_TRIO_ENABLE_AI=$previousEnabled
    Remove-Variable previousKey -ErrorAction SilentlyContinue
}
