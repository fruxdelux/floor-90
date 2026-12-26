# Licences

Floor 90 uses no outside libraries, makes no outside requests and has no trackers. Everything below ships inside the app and works offline.

| Part | Files | Source | Licence |
|---|---|---|---|
| App code | `*.js` (v6: `intro.js`, `media.js`), `*.css`, `index.html`, `media/`, `tests/`, `tools/` | written for this app | no licence file, so nothing grants reuse rights |
| The 3D man | `man/man.bin`, `man/man.json`, `body-skel.js` | MakeHuman 1.x system assets: the base mesh (`base.obj`), the targets `caucasian-male-young`, `universal-male-young-averagemuscle-averageweight` and `universal-male-young-maxmuscle-averageweight`, the default skeleton (`default.mhskel`) and its weights (`default_weights.mhw`), from github.com/makehumancommunity/makehuman. Changed for this app with `tools/build-man.py`: 163 bones merged into 22, clothes, hair and eyes painted on as colours. Version 6 repaints the colours with `tools/restyle-man.py` (starting from `tools/man-base.bin`, the version 5 file): beard, a little grey hair, yellow shorts, bare chest and feet. The mesh is the same; the belly and the trained body are two sets of small offsets made in `man.js`. | CC0 1.0, public domain dedication. The full text is in `man/MAKEHUMAN-LICENSE.ASSETS.md`. No credit is required. |
| The voice | `voice/clips.bin`, `voice/clips.js` | generated on this computer with the Kokoro-82M v1.0 model (hexgrad), male voices `am_michael` and `am_onyx` blended (v6; v5 used `af_heart`), through `kokoro-onnx`. See `voice/VOICE.md`. | The model and voices are Apache License 2.0. The clips are generated output. |
| Music and cue sounds | `music/` | Tracks 1 and 2 and the cue sounds: composed and synthesised in code for this app by the project's sound agent (v6: alternative rock, guitars and drums modelled in code, no samples). Track 3 (`track-3-roll.m4a`): Roll FRUXDELUX, the owner's own Suno song, created 2025-11-26, made during a paid Suno Pro month (20 Nov - 20 Dec 2025, receipt checked 2026-12-26). See `music/MUSIC.md`. | no third-party licence applies to tracks 1 and 2; track 3 is the owner's own song |
| Icons | `icons/` | made for this app (`tests/make-icons.js`) | as the app code |

These tools are used only on the computer that builds the app. None of them is shipped in it:

- kokoro-onnx (MIT) and onnxruntime (MIT) make the voice clips.
- faster-whisper (MIT) checks that every clip can be understood.
- numpy and soundfile (BSD) are used by the build scripts.
- Chrome and Playwright (Apache 2.0) run the tests.
- FFmpeg (LGPL/GPL) encodes the clips and the recordings.

The figure spike that compared a 2D drawing with a 3D man (`figure-spike` branch) also tried three.js (MIT). The app does not use it. It draws the 3D man with its own small WebGL code in `man.js`.
