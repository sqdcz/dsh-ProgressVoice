param(
    [Parameter(Mandatory = $true)][string]$Python,
    [switch]$UseMirror
)

$ErrorActionPreference = 'Stop'
$pythonPath = (Get-Command $Python -CommandType Application -ErrorAction Stop).Source
$homeDir = Join-Path $env:LOCALAPPDATA 'DSHProgressVoice'
$packages = Join-Path $homeDir 'python-packages'
$modelDir = Join-Path $homeDir 'huayan'
$modelName = 'zh_CN-huayan-medium.onnx'
$model = Join-Path $modelDir $modelName
$source = if ($UseMirror) { 'https://hf-mirror.com' } else { 'https://huggingface.co' }
$modelUrl = "$source/rhasspy/piper-voices/resolve/main/zh/zh_CN/huayan/medium"
$hashes = [ordered]@{
    'zh_CN-huayan-medium.onnx.json' = 'D521DC45504A8CCC99E325822B35946DD701840BFB07E3DBB31A40929ED6A82B'
    'zh_CN-huayan-medium.onnx' = '9929917BF8CABB26FD528EA44D3A6699C11E87317A14765312420BE230BE0F3D'
}

& $pythonPath -c 'import sys; assert (3, 10) <= sys.version_info[:2] <= (3, 13) and sys.maxsize > 2**32'
if ($LASTEXITCODE -ne 0) { throw 'Use 64-bit Python 3.10 through 3.13.' }
New-Item -ItemType Directory -Path $modelDir -Force | Out-Null
foreach ($name in $hashes.Keys) {
    $destination = Join-Path $modelDir $name
    if ((Test-Path -LiteralPath $destination) -and (Get-FileHash -LiteralPath $destination).Hash -eq $hashes[$name]) { continue }
    curl.exe --fail --location --silent --show-error --retry 2 --max-time 900 --output "$destination.part" "$modelUrl/$name"
    if ($LASTEXITCODE -ne 0) { throw "Could not download $name. Try -UseMirror or place the official model files in $modelDir." }
    if ((Get-FileHash -LiteralPath "$destination.part").Hash -ne $hashes[$name]) { throw "Checksum mismatch for $name." }
    Move-Item -LiteralPath "$destination.part" -Destination $destination -Force
}

& $pythonPath -m pip install --disable-pip-version-check --target $packages piper-tts==1.9.0
if ($LASTEXITCODE -ne 0) { throw 'Could not install Piper.' }
& $pythonPath -c 'import sys; sys.path.insert(0, sys.argv[1]); from piper_tts import PiperVoice; PiperVoice.load(sys.argv[2])' $packages $model
if ($LASTEXITCODE -ne 0) { throw 'Piper could not load the Mandarin model.' }

$manifest = @{ python = $pythonPath; model = $model; packages = $packages } | ConvertTo-Json -Compress
[System.IO.File]::WriteAllText((Join-Path $homeDir 'runtime.json'), $manifest, [Text.UTF8Encoding]::new($false))
Write-Output 'Huayan is ready. Select Huayan under Settings > Progress voice.'
