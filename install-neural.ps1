param([Parameter(Mandatory = $true)][string]$Python)

$ErrorActionPreference = 'Stop'
$pythonPath = (Get-Command $Python -CommandType Application -ErrorAction Stop).Source
$homeDir = Join-Path $env:LOCALAPPDATA 'DSHProgressVoice'
$packages = Join-Path $homeDir 'python-packages'
$asset = 'vits-piper-zh_CN-huayan-medium.tar.bz2'
$archive = Join-Path $homeDir $asset
$model = Join-Path $homeDir 'vits-piper-zh_CN-huayan-medium\zh_CN-huayan-medium.onnx'
$modelUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$asset"

& $pythonPath -c 'import sys, struct; assert (3, 10) <= sys.version_info[:2] <= (3, 13) and struct.calcsize("P") == 8'
if ($LASTEXITCODE -ne 0) { throw 'Use 64-bit Python 3.10 through 3.13.' }
New-Item -ItemType Directory -Path $homeDir -Force | Out-Null
if (!(Test-Path -LiteralPath $archive)) {
    curl.exe --fail --location --silent --show-error --retry 2 --max-time 300 --output "$archive.download" $modelUrl
    if ($LASTEXITCODE -ne 0) { throw 'Model download failed.' }
    Move-Item -LiteralPath "$archive.download" -Destination $archive
}
if ((Get-Item -LiteralPath $archive).Length -ne 67255926) { throw 'The model archive is incomplete or has changed.' }
$prefix = 'vits-piper-zh_CN-huayan-medium/zh_CN-huayan-medium.onnx'
if (!(Test-Path -LiteralPath $model) -or !(Test-Path -LiteralPath "$model.json")) {
    tar.exe -xf $archive -C $homeDir $prefix "$prefix.json"
    if ($LASTEXITCODE -ne 0) { throw 'Could not extract the model and its configuration.' }
}
& $pythonPath -m pip install --disable-pip-version-check --target $packages piper-tts==1.9.0
if ($LASTEXITCODE -ne 0) { throw 'Could not install Piper.' }

$manifest = @{ python = $pythonPath; model = $model; packages = $packages } | ConvertTo-Json -Compress
[System.IO.File]::WriteAllText((Join-Path $homeDir 'runtime.json'), $manifest, [Text.UTF8Encoding]::new($false))
Write-Output 'Huayan is ready. Select Huayan under Settings > Progress voice.'
