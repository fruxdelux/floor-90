# Music

| File | What it is | Loop start | Loop end | Length of one loop |
|---|---|---|---|---|
| `track-1.m4a` | Energetic, 120 BPM, D major, 48 bars | 0.5 s | 96.5 s | 96 s |
| `track-2.m4a` | Calm and warm, 96 BPM, F major, 40 bars | 0.5 s | 100.5 s | 100 s |

AAC, 48 kHz stereo, -16 LUFS. True peak: -5.1 dBTP (track 1), -4.6 dBTP (track 2).

## Playing without a gap

Each file has half a second of the loop's own music before the start point and after the end point, so AAC padding never reaches the join. Use Web Audio with these loop points:

```js
const buf = await ac.decodeAudioData(await (await fetch('music/track-1.m4a')).arrayBuffer());
const src = ac.createBufferSource(), gain = ac.createGain();
src.buffer = buf; src.loop = true; src.loopStart = 0.5; src.loopEnd = 96.5;   // track-2: 100.5
src.connect(gain).connect(ac.destination);
src.start(0, 0.5);
```

`<audio loop>` ignores these points: it repeats a second of music at the join and can leave a gap.

A decoded track takes about 37-39 MB of memory, so decode only the one that is playing.

Beeps: some melody notes share a pitch with a beep. Lower the music gain by about 8 dB (to 40%) just before each beep and bring it back over 0.3 s.

## Source and licence

Both tracks were composed and synthesised in code for this app on 2026-12-17 by the project's AI sound agent. They use no samples, no soundfonts, no generated-music service and no third-party recordings. No third-party licence or credit applies. This repository has no licence file, so nothing here grants other people reuse rights.
