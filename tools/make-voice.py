"""Makes voice/clips.bin and voice/clips.js: every sentence of the coach as a small Opus clip.
Only needed when a sentence in guide.js changes. Runs on this computer, nothing is uploaded.
  python -m venv venv; venv/Scripts/pip install kokoro-onnx soundfile faster-whisper
  python tools/make-voice.py <folder with kokoro.onnx and voices.bin> [--check] [--extras <folder>]
Voice (v6): Kokoro-82M v1.0, a blend of the male speakers am_michael 60 % + am_onyx 40 % (Apache License 2.0). See voice/VOICE.md.
Set VOICE=af_heart to make the v5 voice again, or VOICE=name:weight+name:weight for another blend.
--extras also writes the start/end lines (EXTRA below) as separate 48 kHz WAV files for the character clips.
v6.1 (2026-12-19, owner: "analyse what the words mean and then compose the intensity accordingly"): every line is read and classed by
meaning in tools/vo_delivery.py (calm instruction, info, count, countdown, command, encourage, praise, push, hype, launch); the class sets
the level, pitch lift, attack, brightness and grit. Three -> Two -> One build up, GO! is its own energetic take and the clear peak.
No flat one-level loudness any more. --map <file> writes the delivery map (line, class, reason).
v6.2 (2026-12-19): the countdown has its own clips cd3/cd2/cd1 (say "Three."/"Two."/"One.", built up); the rep counts One./Two./Three. are
plain 'count' clips at the even level of Four-Twenty. guide.js count() plays the cd keys.
--only key|key|...  remakes just these clips and keeps every other clip byte for byte from the current voice/clips.bin."""
import json, os, subprocess, sys, tempfile, re
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import vo_delivery as VD
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DIR = sys.argv[1]; SR = 24000; VOICE = os.environ.get('VOICE', 'am_michael:0.6+am_onyx:0.4')
env = dict(os.environ)
phrases = json.loads(subprocess.check_output(['node', '-e', "globalThis.VOICE_CLIPS={list:{}};process.stdout.write(JSON.stringify(require('./guide.js').phrases()))"], cwd=ROOT, encoding='utf8'))
# v6: the start and end lines. Not in guide.js yet; they get a clip so the app can play them by name, and --extras writes them as separate files.
EXTRA = ["Let's crack the morning.", "Let's rock the evening.", "Let's start the day rocking!", "We will grow stronger in the night."]
phrases += [p for p in EXTRA if p not in phrases]
phrases += [p for p in VD.COUNTDOWN_KEYS if p not in phrases]  # countdown clips (in guide.js FIXED once the Developer adds them)
ONLY = sys.argv[sys.argv.index('--only') + 1].split('|') if '--only' in sys.argv else None
if ONLY:  # keep the other clips as they are
    _js = open(os.path.join(ROOT, 'voice', 'clips.js'), encoding='utf8').read(); _bin = open(os.path.join(ROOT, 'voice', 'clips.bin'), 'rb').read()
    OLD = {json.loads(a): json.loads(b) for a, b in re.findall(r'^\s+("(?:[^"\\]|\\.)*"): (\[[^\]]*\])', _js, re.M)}
    assert all(p in OLD for p in phrases if p not in ONLY), 'clips missing from the current clips.js; run without --only'
k = Kokoro(os.path.join(DIR, 'kokoro.onnx'), os.path.join(DIR, 'voices.bin'))
STYLE = VOICE if ':' not in VOICE else sum(float(w) * k.get_voice_style(n) for n, w in (p.split(':') for p in VOICE.split('+')))
db = lambda x: 20 * np.log10(max(1e-9, x))

SPOKEN = {'Six.': ('sˈɪks', True), 'Next: Hips-high push-up.': ('Next: hips high push-up.', False), 'Next: Split squat.': ('Next. Split squat.', False)} # the recogniser heard these wrong as written
def say(text, speed): t, ph = SPOKEN.get(text, (text, False)); return k.create(t, voice=STYLE, speed=speed, lang='en-us', is_phonemes=ph)[0].astype(np.float64)
def env_of(x): n = 120; return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
def trim(x, floor=-42): # to the first and last audible moment
    e = env_of(x); on = np.where(e > e.max() * 10 ** (floor / 20))[0]; a, b = max(0, on[0] - 60), min(len(x), on[-1] + 500); y = x[a:b].copy()
    y[:60] *= np.linspace(0, 1, 60); y[-400:] *= np.linspace(1, 0, 400); return y
def deliver(p, x): # intensity by meaning (tools/vo_delivery.py), not one flat level
    return VD.shape(x, SR, p)

clips = {}
numbers = [p for p in phrases if re.fullmatch(r'[A-Z][a-z]+\.', p) and p[:-1].lower() in 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()]
fast = {'Last one.': 1.05, 'Ten seconds.': 1.05, 'Next: Upside-down V, bent knees.': 1.3} # the last one must fit the shortest rest (2.04 s, tests/guide-test.js)
NUMBER_MAX = 0.85 # s. a number must fit a 1-second phase (tests/guide-test.js asks < 0.95); the male voice is slower, so long numbers are said faster
ok = lambda p, x: True
if '--check' in sys.argv: # a speech recogniser writes down what it hears; a clip it gets wrong is made again, slower
    from faster_whisper import WhisperModel
    m = WhisperModel('small.en', device='cpu', compute_type='int8'); norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower().replace('four', 'for'))
    W = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
    digits = lambda s: re.sub(r'\d+', lambda q: (W[int(q[0])] if int(q[0]) < 20 else ['twenty', 'thirty', 'forty', 'fifty', 'sixty'][int(q[0]) // 10 - 2] + (W[int(q[0]) % 10] if int(q[0]) % 10 else '')), s)
    def ok(p, y):
        x = np.concatenate([np.zeros(6000), y, np.zeros(9000)]); x16 = np.interp(np.arange(0, len(x), 1.5), np.arange(len(x)), x).astype(np.float32)
        h = ''.join(s.text for s in m.transcribe(x16, beam_size=5, language='en', condition_on_previous_text=False)[0]).strip(); good = norm(digits(h)) == norm(p)
        good = norm(digits(h)) == norm(VD.spoken(p))
        if not good: print('  heard', repr(h), 'for', repr(p))
        return good
bad = []
for p in phrases:
    if ONLY and p not in ONLY: continue
    cls = VD.plan(p)['cls']; first = fast.get(p, 1.12 if p.startswith('Next') else 1.0 if p in EXTRA else 1.08)
    num = p in numbers or p in VD.COUNTDOWN_KEYS
    takes = [(VD.spoken(p), s) for s in ((first, 1.0, 0.94, 0.88) if not num else (1.08, 1.16, 1.24, 1.3, 1.0, 0.94))]
    if cls in VD.TAKES: takes = VD.TAKES[cls] + takes  # its own energetic take first (e.g. GO! slower, with its own spelling)
    cap = VD.MAX_SEC.get(p, NUMBER_MAX if num else 99)
    for text, speed in takes:
        t, ph = SPOKEN.get(VD.spoken(p), (text, False)) if text == VD.spoken(p) else (text, False)
        clips[p] = deliver(p, trim(k.create(t, voice=STYLE, speed=speed, lang='en-us', is_phonemes=ph)[0].astype(np.float64)))
        if len(clips[p]) / SR > cap and speed < 1.3: continue
        if ok(p, clips[p]): break
    else: bad.append(p)
print(len(bad), 'not understood after all tries:', bad)
if '--map' in sys.argv: open(sys.argv[sys.argv.index('--map') + 1], 'w', encoding='utf8').write(VD.table(phrases) + '\n')
index, blob = {}, b''
with tempfile.TemporaryDirectory() as t:
    for p in phrases:
        if ONLY and p not in ONLY: a, n, s = OLD[p]; d = _bin[a:a + n]; index[p] = [len(blob), n, s]; blob += d; continue
        w, o = os.path.join(t, 'a.wav'), os.path.join(t, 'a.ogg'); sf.write(w, clips[p].astype(np.float32), SR, subtype='PCM_16')
        subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-b:a', '40k', '-application', 'audio', o]); d = open(o, 'rb').read()
        index[p] = [len(blob), len(d), round(len(clips[p]) / SR, 3)]; blob += d
os.makedirs(os.path.join(ROOT, 'voice'), exist_ok=True); open(os.path.join(ROOT, 'voice', 'clips.bin'), 'wb').write(blob)
js = '/* Made by tools/make-voice.py. sentence: [first byte in clips.bin, bytes, seconds] */\n(function (root) {\n  root.VOICE_CLIPS = { file: \'voice/clips.bin\', list: {\n' + ',\n'.join(f'    {json.dumps(p)}: {json.dumps(v)}' for p, v in index.items()) + "\n  } };\n  if (typeof module !== 'undefined') module.exports = root.VOICE_CLIPS;\n})(typeof self !== 'undefined' ? self : globalThis);\n"
open(os.path.join(ROOT, 'voice', 'clips.js'), 'w', newline='\n').write(js)
if '--extras' in sys.argv: # clean separate files: 0.10 s silence, the line, 0.30 s silence; 48 kHz 24-bit mono WAV
    ex = sys.argv[sys.argv.index('--extras') + 1]; os.makedirs(ex, exist_ok=True)
    for i, p in enumerate(EXTRA):
        y = np.concatenate([np.zeros(int(.1 * SR)), clips[p], np.zeros(int(.3 * SR))]); w = os.path.join(ex, '_tmp.wav'); sf.write(w, y.astype(np.float32), SR, subtype='FLOAT')
        name = ['start-morning', 'start-evening', 'end-morning', 'end-evening'][i]
        subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', w, '-af', 'aresample=48000:resampler=soxr', '-c:a', 'pcm_s24le', os.path.join(ex, f'line-{name}.wav')]); os.remove(w)
print(len(index), 'clips', len(blob) // 1024, 'KB', round(sum(v[2] for v in index.values())), 's; longest number', max(index[n][2] for n in numbers), {p: index[p][2] for p in ['Go!', 'Stop.', 'Stop. Rest.', 'Last one.', 'Change side.', 'Ten seconds.', 'Three.', 'Seventeen.'] + EXTRA})
