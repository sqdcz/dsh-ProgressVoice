param([Parameter(Mandatory = $true)][string]$Python)

$ErrorActionPreference = 'Stop'
$pythonPath = (Get-Command $Python -CommandType Application -ErrorAction Stop).Source
$homeDir = Join-Path $env:LOCALAPPDATA 'DSHProgressVoice'
$packages = Join-Path $homeDir 'python-packages'
$asset = 'vits-piper-zh_CN-huayan-medium.tar.bz2'
$archive = Join-Path $homeDir $asset
$modelUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$asset"

& $pythonPath -c 'import sys; assert (3, 10) <= sys.version_info[:2] <= (3, 13) and sys.maxsize > 2**32'
if ($LASTEXITCODE -ne 0) { throw 'Use 64-bit Python 3.10 through 3.13.' }
New-Item -ItemType Directory -Path $homeDir -Force | Out-Null
$assetSize = 67255926
if (!(Test-Path -LiteralPath $archive) -or (Get-Item -LiteralPath $archive).Length -ne $assetSize) {
    curl.exe --fail --location --silent --show-error --retry 2 --max-time 300 --output "$archive.download" $modelUrl
    if ($LASTEXITCODE -ne 0) { throw "Model download failed. You can also download $modelUrl and place it at $archive." }
    if ((Get-Item -LiteralPath "$archive.download").Length -ne $assetSize) { throw 'The model archive is incomplete or has changed.' }
    Move-Item -LiteralPath "$archive.download" -Destination $archive -Force
}
$entries = @(tar.exe -tf $archive)
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the model archive.' }
$models = @($entries | Where-Object { $_ -match '^(?:[a-zA-Z0-9_-]+/)?[a-zA-Z0-9_.-]+\.onnx$' -and "$_.json" -cin $entries })
if ($models.Count -ne 1) { throw 'Expected one Piper model and its JSON configuration.' }
$model = Join-Path $homeDir $models[0]
tar.exe -xf $archive -C $homeDir $models[0] "$($models[0]).json"
if ($LASTEXITCODE -ne 0) { throw 'Could not extract the model and its configuration.' }
& $pythonPath -m pip install --disable-pip-version-check --target $packages piper-tts==1.9.0
if ($LASTEXITCODE -ne 0) { throw 'Could not install Piper.' }

& $pythonPath -c 'import sys; sys.path.insert(0, sys.argv[1]); from piper_tts import PiperVoice; PiperVoice.load(sys.argv[2])' $packages $model
if ($LASTEXITCODE -ne 0) { throw 'Piper could not load the Mandarin model.' }

$manifest = @{ python = $pythonPath; model = $model; packages = $packages } | ConvertTo-Json -Compress
[System.IO.File]::WriteAllText((Join-Path $homeDir 'runtime.json'), $manifest, [Text.UTF8Encoding]::new($false))
Write-Output 'Huayan is ready. Select Huayan under Settings > Progress voice.'
