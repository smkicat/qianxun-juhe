#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Destination,
    [string]$ArchivePath
)
$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Get-ReleaseFileSHA256([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
    finally { $algorithm.Dispose(); $stream.Dispose() }
}
if ($env:OS -ne "Windows_NT") { throw "Native Windows packaging is required" }
$repoRoot = Split-Path -Parent $PSScriptRoot
$components = Get-Content -LiteralPath (Join-Path $repoRoot 'release\media-runtime.json') -Raw | ConvertFrom-Json
$component = $components.artifacts.'windows-amd64'
$version = $components.version
$url = $component.urls[0]
$sha = $component.sha256
if (Test-Path -LiteralPath $Destination) { throw "Refusing to overwrite media runtime: $Destination" }
$scratch = Join-Path ([IO.Path]::GetTempPath()) ("beeftv-media-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $scratch | Out-Null
try {
    if (-not $ArchivePath) {
        & python (Join-Path $PSScriptRoot 'prepare-release-media.py') --kind windows-amd64
        if ($LASTEXITCODE -ne 0) { throw 'Verified Windows media component download failed' }
        $ArchivePath = Join-Path (Join-Path $repoRoot '.local\downloads') $component.filename
    }
    if ((Get-ReleaseFileSHA256 $ArchivePath) -ne $sha) { throw "FFmpeg archive checksum mismatch" }
    [IO.Compression.ZipFile]::ExtractToDirectory($ArchivePath, (Join-Path $scratch 'unpacked'))
    $stage = Join-Path $scratch "media-runtime"
    Copy-Item -LiteralPath (Join-Path $scratch 'unpacked') -Destination $stage -Recurse
    $binary = Join-Path $stage "ffmpeg.exe"
    $info = & $binary -version
    if ($LASTEXITCODE -ne 0 -or $info[0] -notmatch '^ffmpeg version 8\.0\.1-qianxun-source-build') { throw "Unexpected FFmpeg runtime" }
    $probe = Join-Path $stage "ffprobe.exe"
    $probeInfo = & $probe -version
    if ($LASTEXITCODE -ne 0 -or $probeInfo[0] -notmatch '^ffprobe version 8\.0\.1-qianxun-source-build') { throw "Unexpected FFprobe runtime" }
    # Relocated native conversion works with no globally installed media tools.
    & $binary -nostdin -hide_banner -loglevel error -f lavfi -i "color=c=red:s=64x48:r=5:d=0.4" -threads 2 -c:v libx264 -pix_fmt yuv420p -y (Join-Path $scratch "probe.mp4")
    if ($LASTEXITCODE -ne 0) { throw "Bundled FFmpeg H.264 smoke failed" }
    $facts = & $probe -v error -protocol_whitelist file,pipe -show_entries stream=width,height:format=duration -of json (Join-Path $scratch "probe.mp4")
    if ($LASTEXITCODE -ne 0) { throw "Bundled FFprobe smoke failed" }
    $facts = ($facts -join "`n") | ConvertFrom-Json
    if ($facts.streams[0].width -ne 64 -or $facts.streams[0].height -ne 48 -or [double]$facts.format.duration -le 0) { throw "Bundled FFprobe returned invalid metadata" }
    $manifest = [ordered]@{version=$version; archiveURL=$url; archiveSHA256=$sha; binarySHA256=(Get-ReleaseFileSHA256 $binary); probeSHA256=(Get-ReleaseFileSHA256 $probe); license="GPL-3.0-or-later"; source=$components.source}
    $manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $stage "manifest.json") -Encoding UTF8
    New-Item -ItemType Directory -Path (Split-Path -Parent ([IO.Path]::GetFullPath($Destination))) -Force | Out-Null
    Copy-Item -LiteralPath $stage -Destination $Destination -Recurse
    Write-Host "Packaged FFmpeg $version ($((Get-Item -LiteralPath $binary).Length) bytes)"
} finally {
	$resolvedScratch = [IO.Path]::GetFullPath($scratch)
	$expectedTempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
	if (-not $resolvedScratch.StartsWith($expectedTempRoot, [StringComparison]::OrdinalIgnoreCase) -or (Split-Path -Leaf $resolvedScratch) -notlike 'beeftv-media-*') { throw "Unsafe media scratch path: $resolvedScratch" }
    Remove-Item -LiteralPath $scratch -Recurse -Force
}
