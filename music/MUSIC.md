# Music

Version 3 (app v6, 2026-12-19) is alternative rock. Same files, same names, same grid, loop points and cue timing as version 2, so the app code does not change: two layers per track, WORK and REST, that run together at exactly 120 BPM. The version 1 files are at the bottom; delete them once the app has switched.

## Layers

| File | What it is | Loudness | True peak | Size |
|---|---|---|---|---|
| `track-1-work.m4a` | "Crack": driving alt-rock, E minor (Em C G D), drums, 8th-note bass, double-tracked overdriven rhythm guitars, overdriven lead tune | -16.0 LUFS | -4.9 dBTP | 0.80 MB |
| `track-1-rest.m4a` | Same chords and tune on clean guitars, soft bass, a faint shaker | -20.0 LUFS | -8.8 dBTP | 0.70 MB |
| `track-2-work.m4a` | "Night": wider, calmer alt-rock, D major (D A Bm G), kick on the pulse, softer snare, ringing overdriven chords, slow singing lead | -16.0 LUFS | -5.2 dBTP | 0.80 MB |
| `track-2-rest.m4a` | Clean delayed arpeggio, the tune on clean guitar, no drums | -20.0 LUFS | -9.1 dBTP | 0.70 MB |

The same for all four: AAC, 48 kHz stereo, 49.0 s long.

- **Loop:** `loopStart = 0.5`, `loopEnd = 48.5` (48 s). The half second on each side is the loop's own music, so AAC padding never reaches the join.
- **Memory:** 18.8 MB per decoded layer at 48 kHz, 37.6 MB for the two layers of a track. Both tracks together would take 75 MB, so keep only the chosen track.

## Beat grid

- 120 BPM: 1 beat = 0.5 s, 1 second = 2 beats.
- **Beat 1 of bar 1 is at 0.5 s in the file.** Beat n (from 0) is at `0.5 + n * 0.5`.
- 24 bars of 4/4, 2 s each. Bar b (from 0) starts at `0.5 + b * 2`.
- **The strong pulse is on every whole second of the loop:** 0.5, 1.5, 2.5 ... 47.5 s in the file. The points between (1.0, 2.0 ...) are the light half-beats.
- Drums and bass repeat every second, so repetitions of 2, 3, 4, 5 or 6 s all fit. A repetition may start on any whole second of the loop.

## Playing the layers

Start both layers with the same start time and the same offset, and change only their volumes:

```js
const t0 = ac.currentTime + 0.1;
for (const [buf, gain] of [[work, workGain], [rest, restGain]]) {
  const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.5; s.loopEnd = 48.5;
  s.connect(gain).connect(musicOut); s.start(t0, 0.5);
}
// seconds into the loop at audio time t: (t - t0) % 48. A pulse falls at t0 + any whole number of seconds.
```

- **Lock to the beat:** start Go and every repetition at `t0 + whole seconds` on the audio clock (`ac.currentTime`), not on a page timer. After a pause, restart both layers so that a whole second of the loop falls on the next start.
- **Crossfade:** use equal power (`cos` / `sin` curves, for example with `setValueCurveAtTime`). Over 1 s, a straight-line fade dips by up to 4.6 dB in the middle. Let the fade to WORK end on Go, and start the fade to REST when the exercise stops.
- **Voice:** the coach is now a deep male voice; the guitars are cut in the voice band (measured: voice 11.8 dB or more above the music at volume 2, 6.7 dB at volume 3, worst case on "Go!" over the Go hit). Both layers are cut around 2 kHz to leave room for speech. Keep lowering the music while the voice speaks.

## One-shots

| File | Use | Sound | True peak |
|---|---|---|---|
| `cue-down.m4a` | Down | Palm-muted low A octave on overdriven guitar, 110 + 220 Hz | -9.0 dBTP |
| `cue-up.m4a` | Up | Palm-muted higher A octave, 220 + 440 Hz | -11.1 dBTP |
| `cue-go.m4a` | Go | Overdriven A power-chord hit, double-tracked, with kick and crash, 1.5 s | -3.6 dBTP |

- **The sound starts 0.050 s into each file.** To hit time `t`, use `src.start(t, 0.05)`.
- They are the note A, which belongs to both keys. The nearest beep is 494 Hz or 392 Hz, 2 semitones from the Up cue.
- They are balanced for the same volume as the WORK layer. Send them through the same volume setting as the music, but not through the part that lowers the music under beeps and voice.

## Source and licence

Everything here was composed and synthesised in code for this app (version 2 on 2026-12-17, version 3 rock on 2026-12-19, guitars and drums modelled in numpy: `rock.py` in the sound workspace) by the project's AI sound agent. It uses no samples, no soundfonts, no generated-music service and no third-party recordings. No third-party licence or credit applies. This repository has no licence file, so nothing here grants other people reuse rights.

## Version 1 (until the app has switched)

| File | Tempo | Loop start | Loop end | Loudness | True peak |
|---|---|---|---|---|---|
| `track-1.m4a` | 120 BPM, D major | 0.5 s | 96.5 s | -16.0 LUFS | -5.1 dBTP |
| `track-2.m4a` | 96 BPM, F major | 0.5 s | 100.5 s | -16.0 LUFS | -4.6 dBTP |

A decoded track takes about 37-39 MB.
