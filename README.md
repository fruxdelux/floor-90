# Floor 90

A 90-day bodyweight plan: 10 minutes in the morning, 10 in the evening. Plain HTML, CSS and JavaScript. No accounts, tracking or outside requests. Works offline once installed.

| File | What it is |
|---|---|
| `exercises.js` | Names, how-to texts, levels and easier options |
| `program.js` | The weekly layout and the tables that build all 180 sessions |
| `figures.js` | The drawings |
| `app.js`, `style.css`, `index.html` | Screens, timer and saved progress |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline use and the home-screen icon |

Change `VERSION` in `sw.js` every time a file changes, or phones keep the old version.

Try it on this computer: `node tests/serve.js`, then open http://127.0.0.1:8090 (only this computer can reach it).

Checks (the browser ones need Chrome and playwright-core; set `PLAYWRIGHT` to its folder if it is not found):

    node tests/check-program.js --days
    node tests/browser-test.js
    node tests/draw-sheets.js
