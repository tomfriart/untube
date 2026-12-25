"""voice.py <model.onnx> <lines.json> <folder> [slowness]: speaks every line into <folder>/<number>.mp3. See voice.mjs."""
import json
import pathlib
import subprocess
import sys
import wave

from piper_tts import PiperVoice, SynthesisConfig

model, lines, folder = sys.argv[1:4]
voice, out, how = PiperVoice.load(model), pathlib.Path(folder), SynthesisConfig(length_scale=float(sys.argv[4]) if len(sys.argv) > 4 else None)
out.mkdir(parents=True, exist_ok=True)
# Without the silence around it, but with a breath of 40 ms.
QUIET = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04'
for i, line in enumerate(json.loads(pathlib.Path(lines).read_text())):
    with wave.open(str(out / f'{i}.wav'), 'wb') as f:
        voice.synthesize_wav(line['text'], f, syn_config=how)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out / f'{i}.wav', '-af', f'{QUIET},areverse,{QUIET},areverse', '-ac', '1', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', out / f'{i}.mp3'], check=True)
    (out / f'{i}.wav').unlink()
print(i + 1, 'clips')
