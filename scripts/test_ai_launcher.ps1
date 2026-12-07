param()
$ErrorActionPreference='Stop'
$repository=Split-Path $PSScriptRoot -Parent
$temporary=Join-Path (Join-Path $repository 'var') ('bts-launcher-test-'+[guid]::NewGuid().ToString('N'))
$saved=@{Key=$env:OPENAI_API_KEY;Model=$env:OPENAI_MODEL;Enabled=$env:BTS_TRIO_ENABLE_AI}
$fakeKey='sk-'+('Z'*40)
New-Item -ItemType Directory -Path $temporary | Out-Null
try {
    Copy-Item -LiteralPath (Join-Path $repository 'start-preview-ai.ps1') -Destination $temporary
    @'
param([int]$Port)
if ($global:BtsLauncherTest.DotenvMode) {
    if ($env:OPENAI_API_KEY) { throw 'Parent should not read dotenv credentials' }
    if ($env:BTS_TRIO_ENABLE_AI -ne '1') { throw 'Explicit AI launcher should enable AI' }
    $global:BtsLauncherTest.Started=$true
    return
}
if ($env:OPENAI_API_KEY -ne $global:BtsLauncherTest.Expected) { throw 'Wrong synthetic credential forwarded' }
if ($env:OPENAI_MODEL -ne 'synthetic-model') { throw 'Wrong synthetic model forwarded' }
if ($env:BTS_TRIO_ENABLE_AI -ne '1') { throw 'AI was not enabled for child' }
$global:BtsLauncherTest.Started=$true
'@ | Set-Content -LiteralPath (Join-Path $temporary 'start-preview.ps1') -Encoding UTF8
    function Invoke-RestMethod { throw 'Offline test; no network requests' }
    function Get-Clipboard {
        param([switch]$Raw)
        $global:BtsLauncherTest.ClipboardReads++
        return $global:BtsLauncherTest.Clipboard
    }
    function Read-Host {
        param([string]$Prompt,[switch]$AsSecureString)
        if ($global:BtsLauncherTest.DotenvMode) { throw 'Dotenv mode should not prompt for credentials' }
        if ($AsSecureString) { return ConvertTo-SecureString $global:BtsLauncherTest.Expected -AsPlainText -Force }
        if ($Prompt -match 'API.*모델') { return 'synthetic-model' }
        return ''
    }
    $count=0
    foreach ($case in @('clipboard-valid','clipboard-masked','clipboard-empty','secure-input','existing-environment','dotenv-file')) {
        $global:BtsLauncherTest=@{Expected=$fakeKey;Clipboard=$fakeKey;ClipboardReads=0;Started=$false}
        if ($case -eq 'dotenv-file') {
            $global:BtsLauncherTest.DotenvMode=$true
            'OPENAI_API_KEY=synthetic-file-value' | Set-Content -LiteralPath (Join-Path $temporary '.env') -Encoding UTF8
        }
        if ($case -eq 'clipboard-masked') { $global:BtsLauncherTest.Clipboard='sk-'+('*'*40) }
        if ($case -eq 'clipboard-empty') { $global:BtsLauncherTest.Clipboard='' }
        $env:OPENAI_API_KEY=$null; $env:OPENAI_MODEL=$null; $env:BTS_TRIO_ENABLE_AI=$null
        if ($case -eq 'existing-environment') { $env:OPENAI_API_KEY=$fakeKey; $env:OPENAI_MODEL='synthetic-model' }
        $beforeKey=$env:OPENAI_API_KEY; $beforeModel=$env:OPENAI_MODEL; $beforeEnabled=$env:BTS_TRIO_ENABLE_AI
        $failed=$false; $output=''
        try {
            if ($case -in @('secure-input','dotenv-file')) { $output=(& (Join-Path $temporary 'start-preview-ai.ps1') 6>&1 | Out-String) }
            else { $output=(& (Join-Path $temporary 'start-preview-ai.ps1') -KeyFromClipboard 6>&1 | Out-String) }
        } catch { $failed=$true; $output+=$_.Exception.Message }
        $shouldStart=$case -notin @('clipboard-masked','clipboard-empty')
        if ($global:BtsLauncherTest.Started -ne $shouldStart -or $failed -eq $shouldStart) { throw ("Unexpected outcome: $case; " + $output.Replace($fakeKey,'[synthetic redacted]')) }
        if ($output.Contains($fakeKey)) { throw 'Synthetic credential leaked to output' }
        if ([string]$env:OPENAI_API_KEY -ne [string]$beforeKey -or [string]$env:OPENAI_MODEL -ne [string]$beforeModel -or [string]$env:BTS_TRIO_ENABLE_AI -ne [string]$beforeEnabled) { throw 'Environment was not restored' }
        $expectedReads=if ($case -in @('secure-input','existing-environment','dotenv-file')) {0} else {1}
        if ($global:BtsLauncherTest.ClipboardReads -ne $expectedReads) { throw 'Clipboard was read without the selected path' }
        $count++
        Write-Output "$case : passed"
    }
    Write-Output "AI launcher: $count isolated checks passed; no real clipboard, key, server or API used."
} finally {
    $env:OPENAI_API_KEY=$saved.Key; $env:OPENAI_MODEL=$saved.Model; $env:BTS_TRIO_ENABLE_AI=$saved.Enabled
    Remove-Variable BtsLauncherTest -Scope Global -ErrorAction SilentlyContinue
    # This test owns only its fresh GUID directory under the repository's ignored var folder.
    $resolved=[IO.Path]::GetFullPath($temporary)
    $tempRoot=[IO.Path]::GetFullPath((Join-Path $repository 'var'))+[IO.Path]::DirectorySeparatorChar
    if ($resolved.StartsWith($tempRoot,[StringComparison]::OrdinalIgnoreCase) -and (Split-Path $resolved -Leaf).StartsWith('bts-launcher-test-')) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
