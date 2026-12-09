#Requires -Version 5.1
<#
.SYNOPSIS
Build a complete distributable Windows installer and updater ZIP.
.DESCRIPTION
Uses the same native build and packaging scripts as GitHub Actions. Local
tool downloads under .local/tools are optional conveniences, never included
in the payload. Requires Go, Bun, Node 24.15.0, Python, UCRT GCC and NSIS.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$toolRoot = Join-Path $repoRoot '.local\tools'
$oldPath = $env:PATH
$oldLocation = Get-Location
try {
    $localBins = @(
        (Join-Path $toolRoot 'bun-1.4.5\bun-windows-x64'),
        (Join-Path $toolRoot 'node-v24.15.0-win-x64'),
        (Join-Path $toolRoot 'msys64\ucrt64\bin'),
        (Join-Path $toolRoot 'nsis-3.13')
    ) | Where-Object { Test-Path -LiteralPath $_ -PathType Container }
    $env:PATH = (($localBins + @($oldPath)) -join ';')
    foreach ($command in @('go', 'bun', 'python', 'gcc')) {
        if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
            throw "Missing release prerequisite: $command. Install it or add its directory to PATH."
        }
    }
    if (-not (Get-Command makensis -ErrorAction SilentlyContinue) -and
        -not (Test-Path -LiteralPath 'C:\Program Files (x86)\NSIS\makensis.exe')) {
        throw 'NSIS is required to produce a distributable EXE installer.'
    }
    if (-not $env:BEEFTV_NODE_RUNTIME) {
        $node = Get-Command node -ErrorAction Stop
        $env:BEEFTV_NODE_RUNTIME = Split-Path -Parent $node.Source
    }
    $env:CC = (Get-Command gcc).Source
    $env:CGO_ENABLED = '1'
    $version = (Get-Content -LiteralPath (Join-Path $repoRoot 'VERSION') -Raw).Trim()
    if ($version -notmatch '^v\d+\.\d+\.\d+$') {
        throw 'Formal installers require a stable vX.Y.Z in VERSION.'
    }
    $publicKeyFile = Join-Path $repoRoot 'release\updater-public-key.txt'
    if (-not $env:QIANXUNTV_UPDATER_PUBLIC_KEY) {
        if (-not (Test-Path -LiteralPath $publicKeyFile)) { throw 'Missing project updater public key.' }
        $env:QIANXUNTV_UPDATER_PUBLIC_KEY = (Get-Content -LiteralPath $publicKeyFile -Raw).Trim()
    }
    if (-not $env:QIANXUNTV_UPDATER_FEED_URL) {
        $env:QIANXUNTV_UPDATER_FEED_URL = 'https://video.qianxunjuhe.com/software/qianxun-juhe/channels/stable/windows-amd64.json'
    }
    if (-not $env:QIANXUNTV_UPDATER_FALLBACK_FEED_URL) {
        $env:QIANXUNTV_UPDATER_FALLBACK_FEED_URL = 'https://github.com/smkicat/qianxun-juhe/releases/latest/download/desktop-update-windows-amd64-stable.json'
    }
    Set-Location $repoRoot
    & (Join-Path $PSScriptRoot 'build-beeftv-windows-release.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'Native Windows build failed.' }
    python (Join-Path $PSScriptRoot 'package-desktop-installer.py') --platform windows-amd64
    if ($LASTEXITCODE -ne 0) { throw 'NSIS packaging failed.' }
    $archive = Join-Path $repoRoot "dist\QianxunJuhe-$version-windows-amd64.zip"
    Set-Location (Join-Path $repoRoot 'backend')
    go run ./cmd/update-release package --platform windows-amd64 --input ../backend/cmd/desktop/build/bin --output $archive
    if ($LASTEXITCODE -ne 0) { throw 'Updater archive validation failed.' }
    Get-ChildItem -LiteralPath (Join-Path $repoRoot 'dist') -Filter "QianxunJuhe-$version-windows-amd64*" |
        ForEach-Object {
            $stream = [IO.File]::OpenRead($_.FullName)
            $algorithm = [Security.Cryptography.SHA256]::Create()
            try { $hash = ([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
            finally { $algorithm.Dispose(); $stream.Dispose() }
            Write-Output "$hash  $($_.Name) ($($_.Length) bytes)"
        }
} finally {
    Set-Location $oldLocation
    $env:PATH = $oldPath
}
