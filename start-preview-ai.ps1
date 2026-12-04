param([ValidateRange(1024,65535)][int]$Port = 8007, [switch]$KeyFromClipboard)
$ErrorActionPreference = 'Stop'
try {
    $existing=Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
} catch { $existing=$null }
if ($existing) { throw "$Port 번 포트에 서버가 실행 중입니다. 다른 포트를 지정하거나 본인이 시작한 서버를 먼저 종료해 주세요." }
$previousKey=$env:OPENAI_API_KEY
$previousModel=$env:OPENAI_MODEL
$previousEnabled=$env:BTS_TRIO_ENABLE_AI
try {
    if ((Test-Path -LiteralPath (Join-Path $PSScriptRoot '.env')) -and -not $KeyFromClipboard) {
        $env:BTS_TRIO_ENABLE_AI='1'
        & (Join-Path $PSScriptRoot 'start-preview.ps1') -Port $Port
        Write-Host "AI 확인 주소: http://127.0.0.1:$Port/#search?q=GOLDEN"
        Write-Host '.env를 서버에서 읽습니다. 키와 모델을 파일에 직접 입력한 뒤 서버를 다시 시작하세요. 실제 연결 성공은 요약 실행 후 확인합니다.'
        return
    }
    if (-not $env:OPENAI_API_KEY) {
        if ($KeyFromClipboard) {
            $null=Read-Host '전체 API 키를 복사한 뒤 여기서 Enter만 누르세요. 이 입력칸에는 붙여넣지 마세요'
            try {
                $clipboardKey=([string](Get-Clipboard -Raw)).Trim()
                if ($clipboardKey -notmatch '^sk-\S{20,}$' -or $clipboardKey.Contains('*')) {
                    throw '클립보드에 전체 API 키가 없습니다. 별표로 가려진 표시가 아닌 원래 키를 복사한 뒤 다시 실행해 주세요.'
                }
                $env:OPENAI_API_KEY=$clipboardKey
            } finally { Remove-Variable clipboardKey -ErrorAction SilentlyContinue }
        } else {
            $secureKey=Read-Host '본인 API 키를 이 터미널에 입력하세요. 화면에 표시하거나 파일로 저장하지 않습니다. 채팅에는 보내지 마세요' -AsSecureString
            $keyPointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
            try {
                $env:OPENAI_API_KEY=([Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)).Trim()
            } finally {
                [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer)
                $secureKey.Dispose()
                Remove-Variable secureKey,keyPointer
            }
        }
        if ($env:OPENAI_API_KEY -notmatch '^sk-\S{20,}$') { throw 'API 키 형식을 확인해 주세요. 키는 화면이나 파일에 남기지 않았습니다.' }
    }
    if (-not $env:OPENAI_MODEL) {
        $modelName=Read-Host '본인 계정에서 사용할 API 모델 이름을 입력하세요'
        if ([string]::IsNullOrWhiteSpace($modelName)) { throw '모델 이름이 필요합니다.' }
        $env:OPENAI_MODEL=$modelName.Trim()
    }
    $env:BTS_TRIO_ENABLE_AI='1'
    & (Join-Path $PSScriptRoot 'start-preview.ps1') -Port $Port
    Write-Host "AI 확인 주소: http://127.0.0.1:$Port/#search?q=GOLDEN"
    Write-Host '키를 서버에 전달했습니다. 실제 연결 성공 여부는 AI 요약을 실행한 뒤 확인합니다. API 이용료가 발생할 수 있습니다.'
} finally {
    $env:OPENAI_API_KEY=$previousKey
    $env:OPENAI_MODEL=$previousModel
    $env:BTS_TRIO_ENABLE_AI=$previousEnabled
    Remove-Variable previousKey -ErrorAction SilentlyContinue
}
