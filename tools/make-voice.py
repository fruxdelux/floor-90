"""Makes voice/clips.bin and voice/clips.js: every sentence of the coach as a small Opus clip.
Only needed when a sentence in guide.js changes. Runs on this computer, nothing is uploaded.
  python -m venv venv; venv/Scripts/pip install kokoro-onnx soundfile faster-whisper
  python tools/make-voice.py <folder with kokoro.onnx and voices.bin> [--check]
Voice: Kokoro-82M v1.0, speaker af_heart (Apache License 2.0). See voice/VOICE.md."""
import json, os, subprocess, sys, tempfile, re
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DIR = sys.argv[1]; SR = 24000; VOICE = os.environ.get('VOICE', 'af_heart')
env = dict(os.environ)
phrases = json.loads(subprocess.check_output(['node', '-e', "globalThis.VOICE_CLIPS={list:{}};process.stdout.write(JSON.stringify(require('./guide.js').phrases()))"], cwd=ROOT, encoding='utf8'))
k = Kokoro(os.path.join(DIR, 'kokoro.onnx'), os.path.join(DIR, 'voices.bin'))
db = lambda x: 20 * np.log10(max(1e-9, x))

SPOKEN = {'Six.': ('sˈɪks', True), 'Next: Hips-high push-up.': ('Next: hips high push-up.', False)} # the recogniser heard these wrong as written
def say(text, speed): t, ph = SPOKEN.get(text, (text, False)); return k.create(t, voice=VOICE, speed=speed, lang='en-us', is_phonemes=ph)[0].astype(np.float64)
def env_of(x): n = 120; return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
def trim(x, floor=-42): # to the first and last audible moment
    e = env_of(x); on = np.where(e > e.max() * 10 ** (floor / 20))[0]; a, b = max(0, on[0] - 60), min(len(x), on[-1] + 500); y = x[a:b].copy()
    y[:60] *= np.linspace(0, 1, 60); y[-400:] *= np.linspace(1, 0, 400); return y
def loud(x): # same loudness for every clip, with a soft limit on the peaks
    e = env_of(x); r = np.sqrt(np.mean(x[e > e.max() * 0.1] ** 2)); y = x * (10 ** (-15 / 20) / r); return np.tanh(y / 0.89) * 0.89 if np.abs(y).max() > 0.75 else y

clips = {}
numbers = [p for p in phrases if re.fullmatch(r'[A-Z][a-z]+\.', p) and p[:-1].lower() in 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()]
fast = {'Last one.': 1.05, 'Ten seconds.': 1.05}
ok = lambda p, x: True
if '--check' in sys.argv: # a speech recogniser writes down what it hears; a clip it gets wrong is made again, slower
    from faster_whisper import WhisperModel
    m = WhisperModel('small.en', device='cpu', compute_type='int8'); norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower().replace('four', 'for'))
    W = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
    digits = lambda s: re.sub(r'\d+', lambda q: (W[int(q[0])] if int(q[0]) < 20 else ['twenty', 'thirty', 'forty', 'fifty', 'sixty'][int(q[0]) // 10 - 2] + (W[int(q[0]) % 10] if int(q[0]) % 10 else '')), s)
    def ok(p, y):
        x = np.concatenate([np.zeros(6000), y, np.zeros(9000)]); x16 = np.interp(np.arange(0, len(x), 1.5), np.arange(len(x)), x).astype(np.float32)
        h = ''.join(s.text for s in m.transcribe(x16, beam_size=5, language='en', condition_on_previous_text=False)[0]).strip(); good = norm(digits(h)) == norm(p)
        if not good: print('  heard', repr(h), 'for', repr(p))
        return good
bad = []
for p in phrases:
    first = fast.get(p, 1.12 if p.startswith('Next') else 1.08)
    for speed in (first, 1.0, 0.94, 0.88):
        clips[p] = loud(trim(say(p, speed)))
        if ok(p, clips[p]): break
    else: bad.append(p)
print(len(bad), 'not understood after all tries:', bad)
index, blob = {}, b''
with tempfile.TemporaryDirectory() as t:
    for p in phrases:
        w, o = os.path.join(t, 'a.wav'), os.path.join(t, 'a.ogg'); sf.write(w, clips[p].astype(np.float32), SR, subtype='PCM_16')
        subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-b:a', '40k', '-application', 'audio', o]); d = open(o, 'rb').read()
        index[p] = [len(blob), len(d), round(len(clips[p]) / SR, 3)]; blob += d
os.makedirs(os.path.join(ROOT, 'voice'), exist_ok=True); open(os.path.join(ROOT, 'voice', 'clips.bin'), 'wb').write(blob)
js = '/* Made by tools/make-voice.py. sentence: [first byte in clips.bin, bytes, seconds] */\n(function (root) {\n  root.VOICE_CLIPS = { file: \'voice/clips.bin\', list: {\n' + ',\n'.join(f'    {json.dumps(p)}: {json.dumps(v)}' for p, v in index.items()) + "\n  } };\n  if (typeof module !== 'undefined') module.exports = root.VOICE_CLIPS;\n})(typeof self !== 'undefined' ? self : globalThis);\n"
open(os.path.join(ROOT, 'voice', 'clips.js'), 'w', newline='\n').write(js)
print(len(index), 'clips', len(blob) // 1024, 'KB', round(sum(v[2] for v in index.values())), 's; longest number', max(index[n][2] for n in numbers), {p: index[p][2] for p in ['Go!', 'Stop.', 'Stop. Rest.', 'Last one.', 'Change side.', 'Ten seconds.', 'Three.', 'Seventeen.']})
