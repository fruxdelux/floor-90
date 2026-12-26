# Floor 90

A 90-day bodyweight plan: 10 minutes in the morning, 10 in the evening. Plain HTML, CSS and JavaScript. No accounts, tracking or outside requests. Works offline once installed.

| File | What it is |
|---|---|
| `exercises.js` | Names, how-to texts, levels and easier options |
| `program.js` | The weekly layout and the tables that build all 180 sessions |
| `body.js`, `poses.js`, `body-skel.js` | The 3D man's movement: a few body-language numbers per exercise, turned into a skeleton with planted hands and feet |
| `man.js`, `man/` | Draws the 3D man with plain WebGL (`tools/build-man.py` makes `man/`) |
| `flat.js` | The same man drawn in 2D, for phones without WebGL or too slow for it |
| `intro.js` | The opening scene (about 5.5 s, real-time 3D: belly to muscle, one full turn of the camera round him), at every opening of the app, tap to skip |
| `media.js`, `media/` | Slots for the four bathroom clips and the intro sounds. A slot with no file does nothing. `media/README.md` says how to fill one; `media/PAID-CLIPS-PLAN.md` is the plan and price for making the clips |
| `figures.js` | Labels for each step of the movement (and the old 2D poses) |
| `LICENCES.md` | Where every part comes from |
| `motion.js` | Timing: one clock for the rep counter and the figure |
| `music.js`, `music/` | Background music in time with the exercise: WORK and REST layers (tracks 1, 2) or one song with a lower REST gain (track 3, Roll), beat grid in `music/MUSIC.md` |
| `guide.js` | What the coach says and on which second (a plan for every part of a session) |
| `coach.js` | The audio clock: plays the voice, the beeps and the cues exactly on time |
| `voice/` | The recorded voice: every sentence as a small clip (`tools/make-voice.py`, see `voice/VOICE.md`) |
| `app.js`, `style.css`, `index.html` | Screens, timer and saved progress |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and the home-screen icon |

Version 6 look: `tools/restyle-man.py` paints the one character (beard, grey hair, yellow shorts) onto the mesh; `man.js` blends two bodies (`body(0)` normal guy, `body(1)` trained); `POSES.orbit` walks the camera round him in the exercise screens (More: switch off); the Today screen and the other browsing screens are pastel, the workout stays dark.

**Offline and Roll:** the 3.8 MB song is deliberately not in `FILES` (that list is all-or-nothing: one failed file would stop the whole install or update). The install copies it from the previous version's cache if it is there, otherwise asks for it in the background without waiting. If that did not finish, the first time the owner picks Roll (More) or plays it online the service worker keeps it. Offline and never fetched: the session runs with voice and no music.

Change `VERSION` in `sw.js` every time a file changes, or phones keep the old version.

Try it on this computer: `node tests/serve.js`, then open http://127.0.0.1:8090 (only this computer can reach it).

Checks (the browser ones need Chrome and playwright-core; set `PLAYWRIGHT` to its folder if it is not found):

    node tests/check-program.js --days
    node tests/browser-test.js
    node tests/features-test.js
    node tests/guide-test.js
    node tests/coach-test.js
    node tests/figure-test.js
    node tests/orbit-test.js   (the walk round him: whole body always in the picture; the intro's timeline)
    node tools/shots-v6.js     (pictures: dashboard, intro frames + intro.mp4, orbit, flat fallback, clip slot)
    node tools/sheet.js screenshots/figures-3d-1.png pushup,squat 6   (pictures of exercises, 3D)
