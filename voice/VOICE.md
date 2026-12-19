# The voice

Every sentence the coach can say (219 of them, plus the 4 start/end lines below) is a short recorded clip in `clips.bin` (about 1.7 MB, Opus, 48 kHz mono, 40 kbit/s). `clips.js` lists where each one is in the file and how long it is. The app downloads the file once, keeps it for offline use, and decodes only the clips of the session that is starting.

## Why clips and not the phone's own speech

Version 4 used the phone's speech (Web Speech API). For a countdown that is not good enough:

- The phone decides when a sentence starts. On Android it often begins 0.1 to 1 s late, and the first one after a pause can be later still.
- It can stop when the screen goes off or another app takes the sound.
- Each phone has a different voice, and some have no English voice installed.

The clips are played by Web Audio on the same audio clock as the beeps and the music, so "Three, two, one, Go" falls on the second to the sample. They sound the same on every phone and need no network.

## Source and licence

- **Model:** Kokoro-82M v1.0 by hexgrad, run on this computer with `kokoro-onnx` (model files `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the kokoro-onnx GitHub release `model-files-v1.0`).
- **Voice (v6, 2026-12-19):** a deep male voice, a blend of `am_michael` 60 % + `am_onyx` 40 % (American English). Set `VOICE=af_heart` to make the v5 voice again.
- **Licence:** the model weights and voices are released under the Apache License 2.0 (https://huggingface.co/hexgrad/Kokoro-82M). The clips are generated output. No account, payment or online service was used.
- **Made:** 2026-12-19 with `tools/make-voice.py --check --extras`. A speech recogniser (faster-whisper `small.en`, MIT licence) listened to every clip. A clip it did not understand was made again at another speed. Three sentences needed a different spelling or speed, and these are listed in the script. "Next: Squat." was still written down as "Next squad" after every try; a person should listen to it.
- **Delivery by meaning (v6.1, 2026-12-19):** clips no longer share one loudness. `tools/vo_delivery.py` reads every sentence and gives it a class (calm position cue, info, rep count, countdown, command, encouragement, praise, push, hype, launch). The class sets the level, pitch lift, attack and brightness. Three, Two and One build up (+1.2 and +1.6 dB, measured), and Go! is its own energetic take: 5.7 dB over the numbers, a stronger attack, a higher pitch and a longer vowel (0.827 s). Position cues are 1.5 dB calmer. See `deliver/v6.1/delivery-map.md` in the sound workspace for every line.
- **Separate countdown clips (v6.2, 2026-12-19):** the countdown before Go has its own clips `cd3`, `cd2` and `cd1`. They say "Three.", "Two." and "One." and build up (-18.5 / -17.3 / -15.7 LUFS). The rep counts "One.", "Two." and "Three." are plain counts at the same level as Four to Twenty (-18.6 / -18.6 / -18.5 LUFS). `guide.js count()` plays the `cd` keys. 226 clips.
- **Lengths:** the male voice is slower than `af_heart`. Every number is under 0.85 s (longest 0.81 s). "Next: Upside-down V, bent knees." is said faster so it fits the shortest rest. In the shortest rests the app now leaves out the amount or position line a little more often (tests/guide-test.js: amount in 80 % of rests, was 85 %; position cue in 1277 of 3168 first appearances, was 1683).

## Changing a sentence

Change the text in `guide.js`, then run `tools/make-voice.py` again as described at the top of the script. Every sentence that `GUIDE.phrases()` can produce must have a clip, and `tests/guide-test.js` checks this.

## Start and end lines (v6)

In `clips.js` under their own text, so the app can play them by name. Not in `guide.js` yet.

| Text | When | Clip length |
|---|---|---|
| Let's crack the morning. | morning workout starts | 1.28 s |
| Let's rock the evening. | evening workout starts | 1.395 s |
| Let's start the day rocking! | morning workout ends | 1.6 s |
| We will grow stronger in the night. | evening workout ends | 1.764 s |

For the character clips they are also delivered as separate 48 kHz 24-bit mono WAV files (0.10 s silence, the line, 0.30 s silence), outside the app.
