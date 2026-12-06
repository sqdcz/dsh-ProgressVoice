"""Synthesize one local Piper utterance and play it on Windows."""
import io
import json
import sys
import wave
import winsound

from piper_tts import PiperVoice, SynthesisConfig


def main():
    request = json.loads(sys.stdin.buffer.read())
    voice = PiperVoice.load(sys.argv[1])
    config = SynthesisConfig(length_scale=1 / request['rate'], volume=request['volume'])
    audio = io.BytesIO()
    with wave.open(audio, 'wb') as output:
        voice.synthesize_wav(request['text'], output, syn_config=config)
    # PlaySound is synchronous by default, including on Python 3.10–3.13.
    winsound.PlaySound(audio.getvalue(), winsound.SND_MEMORY)


if __name__ == '__main__':
    main()
