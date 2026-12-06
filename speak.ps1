$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$synth = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]::new()
$streamType = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

try {
    $voices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
    $voice = $voices | Where-Object { $_.DisplayName -eq $request.voice } | Select-Object -First 1
    if ($null -eq $voice) { throw 'The selected Windows voice is unavailable.' }
    $synth.Voice = $voice
    $synth.Options.SpeakingRate = [double]$request.rate
    $synth.Options.AudioVolume = [double]$request.volume
    $operation = $synth.SynthesizeTextToStreamAsync([string]$request.text)
    $task = $asTask.MakeGenericMethod($streamType).Invoke($null, @($operation))
    $result = $task.GetAwaiter().GetResult()
    try {
        $audio = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($result)
        try {
            $player = [System.Media.SoundPlayer]::new($audio)
            try { $player.PlaySync() } finally { $player.Dispose() }
        } finally { $audio.Dispose() }
    } finally { $result.Dispose() }
} finally { $synth.Dispose() }
