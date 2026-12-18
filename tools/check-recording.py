"""Checks a recording from tools/record-session.js by measurement:
 1. a speech recogniser listens to the finished video's sound and writes down each word and when it starts;
 2. each counted word is compared with the planned moment and with what the picture shows at that moment;
 3. the voice and the music are measured separately: how far the voice is above the music while it speaks.
   python tools/check-recording.py screenshots/session-3d.mp4      (needs faster-whisper, numpy, soundfile, ffmpeg)"""
import json, re, subprocess, sys, tempfile, os
import numpy as np, soundfile as sf
from faster_whisper import WhisperModel
mp4 = sys.argv[1]; base = mp4[:-4]; plan = json.load(open(base + '-plan.json'))
NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10}
with tempfile.TemporaryDirectory() as t:
    w = os.path.join(t, 'a.wav'); subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', mp4, '-ac', '1', '-ar', '16000', w])
    audio, sr = sf.read(w, dtype='float32')
m = WhisperModel('small.en', device='cpu', compute_type='int8')
segs, _ = m.transcribe(audio, beam_size=5, language='en', word_timestamps=True, vad_filter=False, condition_on_previous_text=False, initial_prompt='Three, two, one, go! One. Two. Three. Last one. Stop. Rest.')
heard = [(round(x.start, 2), re.sub(r'[^a-z0-9 ]', '', x.word.lower()).strip()) for s in segs for x in s.words]
print('heard:', ' | '.join(f'{t:.2f} {w}' for t, w in heard))
planned = [(t, re.sub(r'[^a-z0-9 ]', '', w.lower()).strip()) for t, w in plan['words']]
# 1. understood: the recogniser's words in order against the planned words (its own times are only rough, so timing is measured below)
import difflib
norm = lambda w: str(NUM.get(w, w))
want = [norm(x) for _, w in planned for x in w.split()]; got = [norm(w) for _, w in heard]
sm = difflib.SequenceMatcher(a=want, b=got, autojunk=False); same = sum(b.size for b in sm.get_matching_blocks())
print(f'\nunderstood: {same} of {len(want)} planned words, in the right order')
# 2. timing in the finished video: each spoken clip found in the video's sound by correlation, to the millisecond
vs, _ = sf.read(base + '-voice.wav'); vs = vs.mean(1)[::3]  # 48 kHz -> 16 kHz
rows = []
for t, w in planned:
    a0 = int(t * 16000); seg = vs[a0: a0 + 6400]
    if len(seg) < 6400 or not np.abs(seg).max(): rows.append((t, w, None)); continue
    lo, hi = max(0, a0 - 4800), min(len(audio) - 6400, a0 + 4800); best, at = -1, None
    for s0 in range(lo, hi, 16):
        x = audio[s0: s0 + 6400]; c = float(np.dot(x, seg) / (np.linalg.norm(x) * np.linalg.norm(seg) + 1e-9))
        if c > best: best, at = c, s0
    rows.append((t, w, at / 16000))
frames, fps = plan['frames'], 30
print('\nplanned   in video   word                       picture at that moment (label, counter, how far down 0..1)')
for t, w, h in rows:
    f = frames[min(len(frames) - 1, int(round(t * fps)) + 1)]
    print(f'{t:6.2f}  {"   -  " if h is None else f"{h:6.2f}"}  {w:<26} {f}')
counted = [r for r in rows if r[1] in NUM]
found = [r for r in rows if r[2] is not None]
offs = [r[2] - r[0] for r in found]
print(f'\nwords in the video sound at the planned moment: {len(found)} of {len(rows)}, off by median {1000 * np.median(offs):+.0f} ms, worst {1000 * max(offs, key=abs):+.0f} ms')
# the movement at each counted rep: "one, two ..." is said as the push-up starts its "Up" (the body is at its lowest)
ok = [r for r in rows if r[1] in NUM and r[0] > 7 and frames[int(round(r[0] * fps)) + 1][0] == 'Up' and (frames[int(round(r[0] * fps)) + 1][2] or 0) > 0.95]
print(f'counted reps said exactly as the body is at its lowest and "Up" begins: {len(ok)} of {len([r for r in rows if r[1] in NUM and r[0] > 7])}')
# voice above music
v, _ = sf.read(base + '-voice.wav'); mu, _ = sf.read(base + '-music.wav'); v = v.mean(1); mu = mu.mean(1); R = 48000
def db(x): return 20 * np.log10(np.sqrt(np.mean(x * x)) + 1e-9)
gaps = []
for t, w in plan['words']:
    a, b = int(t * R), int((t + 0.4) * R)
    if b < len(v): gaps.append((db(v[a:b]) - db(mu[a:b]), w))
gaps.sort()
print(f'voice above music while it speaks: smallest {gaps[0][0]:.1f} dB ("{gaps[0][1]}"), median {np.median([g for g, _ in gaps]):.1f} dB')
print(f'music alone, loudness without words: {db(mu[: int(2.5 * R)]):.1f} dBFS; voice peaks {20 * np.log10(np.abs(v).max()):.1f} dBFS')
