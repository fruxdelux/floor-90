"""VO DELIVERY BY MEANING (standing rule, owner 2026-12-19: "He must analyse what the words mean and then compose the intensity accordingly.")
Every VO line is first READ and given an intensity class from what it means; the class decides how the take is generated and shaped.
Used by: workout-app tools/make-voice.py (Floor 90 voice clips). Any new VO build imports this instead of one flat loudness.

  classify(text) -> (class, reason)          what the line means -> intensity class
  plan(text)     -> dict of delivery params   gain (dB over the reference), pitch lift, stretch, presence EQ, drive, attack, take hints
  shape(x, sr, text) -> y                     applies the class to a mono float take (after trim)

Reference level = the old flat level: active RMS -15 dBFS (v5/v6). Class gains are relative to it.
Peak ceiling -2.0 dBFS sample peak before Opus, so the decoded clip stays under -1 dBTP and over the music without clipping.
Only free local tools: numpy + ffmpeg (rubberband filter, formant preserved, so the voice stays the same man)."""
import os, re, subprocess, tempfile
import numpy as np

REF_DB = -18.3          # LUFS (per clip, BS.1770) of the old flat delivery: median of the 138 v6 info clips, measured 2026-12-19
CEIL_DB = -2.5          # sample-peak ceiling of every shaped take (decoded Opus then stays at or under -1 dBTP)
NUMBERS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()

# class: gain dB over REF, pitch lift (semitones, formant kept), stretch (>1 = longer; only where timing allows),
#        presence (dB at 2.8 kHz), drive (soft saturation, shout grit; 0 = none), attack (dB boost of the first 50 ms), low cut (Hz)
CLASSES = {
    'calm':      dict(gain=-1.5, pitch=0.0, stretch=1.00, presence=0.0, drive=0.0, attack=0.0, lowcut=0),
    'info':      dict(gain=0.0,  pitch=0.0, stretch=1.00, presence=0.5, drive=0.0, attack=1.0, lowcut=0),
    'count':     dict(gain=0.0,  pitch=0.0, stretch=1.00, presence=1.0, drive=0.0, attack=2.0, lowcut=0),
    'countdown': dict(gain=0.0,  pitch=0.0, stretch=1.00, presence=1.0, drive=0.0, attack=2.5, lowcut=0),  # stepped up per number below
    'command':   dict(gain=1.5,  pitch=0.5, stretch=1.00, presence=1.5, drive=0.8, attack=3.0, lowcut=80),
    'encourage': dict(gain=1.5,  pitch=1.0, stretch=1.00, presence=1.5, drive=0.6, attack=1.5, lowcut=0),
    'praise':    dict(gain=2.5,  pitch=1.0, stretch=1.00, presence=2.0, drive=0.8, attack=1.5, lowcut=0),
    'push':      dict(gain=3.5,  pitch=1.5, stretch=1.00, presence=3.0, drive=1.4, attack=3.5, lowcut=90),
    'hype':      dict(gain=3.0,  pitch=1.5, stretch=1.00, presence=3.0, drive=1.2, attack=2.5, lowcut=90),
    'launch':    dict(gain=7.5,  pitch=2.5, stretch=1.22, presence=5.0, drive=2.2, attack=5.0, lowcut=110),  # GO!: the peak
}
# the countdown builds step by step: Three -> Two -> One, then GO is the clear peak (+4..6 dB over the numbers)
# 2026-12-19 (coordinator debrief, v6.2): the countdown has its OWN clips (keys cd3/cd2/cd1), so the rep counts One./Two./Three. stay
# at the even 'count' level. A word used in two meanings gets two clips; never let one meaning's shaping leak into the other.
COUNTDOWN_KEYS = {'cd3': 'Three.', 'cd2': 'Two.', 'cd1': 'One.'}   # clip key -> spoken text
COUNTDOWN_STEP = {'cd3': (0.0, 0.0), 'cd2': (1.5, 0.5), 'cd1': (3.0, 1.0)}   # (extra dB, extra semitones)

WHY = {
    'calm': 'how to get into position: the listener is setting up, often looking away from the screen; clear and steady, no pressure',
    'info': 'what comes next / how much: information to take in during the rest; neutral, clear, a firm start',
    'count': 'rep count on the beat: firm and rhythmic, same level every rep so it does not fight the music',
    'countdown': 'Three, Two, One before the start: tension builds, each number a step louder and a little higher',
    'command': 'a short order that changes what the body does (Stop, Change side): firm, crisp attack, not a shout',
    'encourage': 'progress / motivation (Halfway, growing stronger): warm lift, a bit brighter',
    'praise': 'end of the effort (Well done): proud and warm, a clear lift',
    'push': 'the final effort (Last one, Ten seconds): urgent, energetic, close to the peak',
    'hype': 'launch of a whole workout or day ("Let\'s ..."): energetic, bright, a smile in the voice',
    'launch': 'GO!: the start signal and the peak of the countdown; a shout, strongest attack, pitch lift, longer vowel',
}

def classify(text):
    t = text.strip(); w = re.sub(r'[^a-z\- ]', '', t.lower()).split()
    if t in ('Go!', "Let's go!", 'Go go go!'): return 'launch', WHY['launch']
    if t in COUNTDOWN_STEP: return 'countdown', WHY['countdown'] + ' (own clip ' + t + ', not the rep count)'
    if len(w) == 1 and w[0] in NUMBERS: return 'count', WHY['count']
    if t in ('Last one.', 'Ten seconds.') or re.search(r'\b(push(?![\w-])|last one|come on|keep going|faster|harder)\b', t.lower()): return 'push', WHY['push']  # 'push-up' is an exercise name, not a push
    if t.startswith("Let's") or t.endswith('rocking!'): return 'hype', WHY['hype']
    if 'well done' in t.lower() or 'finished' in t.lower(): return 'praise', WHY['praise']
    if t in ('Halfway.',) or re.search(r'\b(stronger|great|good job|nice|you can)\b', t.lower()): return 'encourage', WHY['encourage']
    if t.startswith('Stop') or t == 'Change side.': return 'command', WHY['command']
    if t.startswith('Next:') or re.fullmatch(r"(Round .+ of .+|[A-Z][a-z\-]+ (reps?|seconds)( each side)?)\.", t): return 'info', WHY['info']
    return 'calm', WHY['calm']

def plan(text):
    c, why = classify(text); p = dict(CLASSES[c], cls=c, why=why)
    if text in COUNTDOWN_STEP: g, s = COUNTDOWN_STEP[text]; p['gain'] += g; p['pitch'] += s
    return p

# take hints for the generator: the launch word gets its OWN energetic take, not the flat take turned up
# measured 2026-12-19 (intensity\proto): 'Go!' at 0.86 had the highest pitch (F0 median 140 Hz after shaping vs 108 Hz numbers) and was heard as "Go"
TAKES = {'launch': [('Go!', 0.86), ('Go!', 0.92), ('Go!!', 0.9), ('Go!', 1.0)]}
MAX_SEC = {'Go!': 0.88, 'Last one.': 0.93}  # per LINE (not class). App timing: Go / Last one are followed by a word 1.0 s later (ROOM 0.06)

def _ff(x, sr, af):
    with tempfile.TemporaryDirectory() as t:
        a, b = os.path.join(t, 'a.f32'), os.path.join(t, 'b.f32'); x.astype('<f4').tofile(a)
        subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', a, '-af', af, '-f', 'f32le', '-ar', str(sr), '-ac', '1', b])
        return np.fromfile(b, '<f4').astype(np.float64)

def _env(x, n=120): return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
def active_rms(x): e = _env(x); return float(np.sqrt(np.mean(x[e > e.max() * 0.1] ** 2)))

def kweight(x, sr):
    """ITU-R BS.1770 K-weighting (pre-filter shelf + RLB high-pass), coefficients designed for any sr"""
    from scipy.signal import lfilter
    def shelf(f0=1681.974450955533, G=3.999843853973347, Q=0.7071752369554196):
        K = np.tan(np.pi * f0 / sr); Vh = 10 ** (G / 20); Vb = Vh ** 0.4996667741545416; a0 = 1 + K / Q + K * K
        return [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    def hp(f0=38.13547087602444, Q=0.5003270373238773):
        K = np.tan(np.pi * f0 / sr); a0 = 1 + K / Q + K * K
        return [1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    b, a = shelf(); y = lfilter(b, a, x); b, a = hp(); return lfilter(b, a, y)

def level(x, sr):
    """integrated loudness (LUFS, ITU-R BS.1770-4 gating: 400 ms blocks, 75 % overlap, -70 / -10 LU gates) of the clip followed by 1 s of
    silence: the same number `ffmpeg -af apad=pad_dur=1,ebur128` gives, so the shaping and the report measure alike (checked 2026-12-19)"""
    k = kweight(np.concatenate([x, np.zeros(sr)]), sr); n, h = int(.4 * sr), int(.1 * sr); c = np.concatenate([[0], np.cumsum(k * k)])
    z = np.array([(c[i + n] - c[i]) / n for i in range(0, len(k) - n + 1, h)]); L = -0.691 + 10 * np.log10(z + 1e-15)
    z = z[L > -70]; rel = -0.691 + 10 * np.log10(z.mean()) - 10; z = z[-0.691 + 10 * np.log10(z) > rel]
    return float(-0.691 + 10 * np.log10(z.mean()))

def _limit(x, sr, ceil):
    """look-ahead peak limiter: 1.5 ms look-ahead, 60 ms release"""
    c = 10 ** (ceil / 20); need = np.minimum(1.0, c / np.maximum(np.abs(x), 1e-9)); la = int(.0015 * sr)
    from numpy.lib.stride_tricks import sliding_window_view as sw
    g = sw(np.concatenate([need, np.ones(la)]), la + 1).min(1)[:len(x)]
    r = np.exp(-1 / (.06 * sr)); out = np.empty_like(g); v = 1.0
    for i, gi in enumerate(g): v = gi if gi < v else gi + (v - gi) * r; out[i] = v
    return x * out

def shape(x, sr, text, p=None):
    p = p or plan(text); y = x.astype(np.float64)
    af = []
    if p['pitch'] or p['stretch'] != 1: af.append(f"rubberband=pitch={2 ** (p['pitch'] / 12):.5f}:tempo={1 / p['stretch']:.5f}:formant=preserved:pitchq=quality:transients=crisp")
    if p['lowcut']: af.append(f"highpass=f={p['lowcut']}:p=2")
    if p['presence']: af.append(f"equalizer=f=2800:t=q:w=0.9:g={p['presence']}")
    if af: y = _ff(y, sr, ','.join(af))
    if p['drive']:  # soft saturation: grit and density of a raised voice, lowers the crest factor
        pk = np.abs(y).max() or 1; d = p['drive']; y = np.tanh(d * y / pk) / np.tanh(d) * pk
    if p['attack']:  # stronger onset: boost the first 50 ms after the voice starts, fading back
        e = _env(y); on = int(np.argmax(e > e.max() * 0.15)); t = np.arange(len(y)) - on
        y = y * np.where(t < 0, 10 ** (p['attack'] / 20), 1 + (10 ** (p['attack'] / 20) - 1) * np.exp(-np.maximum(t, 0) / (.05 * sr)))
    want = REF_DB + p['gain']; y = y * 10 ** ((want - level(y, sr)) / 20)
    for _ in range(4):  # limit, then put the level back (the limiter lowers it a little); converges in 2-4 passes
        y = _limit(y, sr, CEIL_DB); r = level(y, sr)
        if abs(r - want) < 0.15: break
        y = y * 10 ** ((want - r) / 20)
    return _limit(y, sr, CEIL_DB)

# the same rule for VO the owner clicks by hand (Eleven v3 in OpenArt): every click-card line carries its class and an audio tag
ELEVEN_V3_TAG = {'calm': '[calm]', 'info': '', 'count': '[firm]', 'countdown': '[building intensity]', 'command': '[firm]', 'encourage': '[warmly]',
                 'praise': '[proud]', 'push': '[urgent]', 'hype': '[excited]', 'launch': '[shouting]'}
def spoken(key): return COUNTDOWN_KEYS.get(key, key)   # the words a clip key says
def click_card_line(text):
    c, why = classify(text); return f"{ELEVEN_V3_TAG[c]} {spoken(text)}".strip(), c, why

def table(phrases):
    rows = ['| # | Line | Class | dB vs old flat | Pitch lift (st) | Longer |', '|---|---|---|---|---|---|']
    for i, t in enumerate(phrases, 1):
        p = plan(t); rows.append(f"| {i} | {t if t == spoken(t) else spoken(t) + ' (' + t + ')'} | {p['cls']} | {p['gain']:+.1f} | {p['pitch']:+.1f} | {'x%.2f' % p['stretch'] if p['stretch'] != 1 else '-'} |")
    return '\n'.join(rows)
