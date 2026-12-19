# Slots for clips and sounds (Floor 90 v6)

The app has places ready for files that are made outside it. A slot with no file does nothing: no error, no wait, no empty box.

## How to add a file
1. Put the file in the folder shown below.
2. Add its short name to `media/slots.json` (one word in the list). Only listed files are ever requested.
3. Change `VERSION` in `sw.js` so phones fetch the update. Listed files are then kept for offline use too.

```json
{ "clips": ["am-start", "pm-start", "am-end", "pm-end"], "audio": ["intro", "intro-pump"] }
```

## The four bathroom clips (video)
| Name | File | Shown when | The line |
|---|---|---|---|
| `am-start` | `clips/am-start.mp4` | a morning workout that is not done yet is opened | "Let's crack the morning." (bright bathroom, slow zoom to his face) |
| `pm-start` | `clips/pm-start.mp4` | an evening workout is opened | "Let's rock the evening." (dim bathroom) |
| `am-end` | `clips/am-end.mp4` | the morning workout is finished and saved | "Let's start the day rocking!" (he claps, zoom to face, bright) |
| `pm-end` | `clips/pm-end.mp4` | the evening workout is finished and saved | "We will grow stronger in the night." (he claps, dim) |

- Format: MP4, H.264 video + AAC sound, portrait 9:16 (720x1280 is enough), 4 to 8 seconds, under about 4 MB each (they are kept on the phone).
- The clip plays full screen over the screen that has already opened: the app never waits for it. Tap anywhere, the Skip button or Escape skips it. It is also skipped when "reduce motion" is on or "Short clips" is off in More.
- The line is shown as a caption under the picture, and (for the end clips) as text on the "Well done" screen even when there is no clip.
- Voice and sound come with the clip. If the Sound Designer delivers them separately, give the picture a silent track and add `audio/clip-am-start.m4a` (and so on, name `clip-<slot>` in the `audio` list): it plays together with the picture, and the clip is muted.

## Sounds for the opening scene (audio)
| Name | File | Plays |
|---|---|---|
| `intro` | `audio/intro.m4a` | when the opening scene starts (it lasts 5 s) |
| `intro-pump` | `audio/intro-pump.m4a` | at 2.0 s, when he pumps up |

Phones usually refuse sound that starts without a tap. When the app opens by itself, the opening scene may therefore be silent; the clips (started by a tap) always can play sound. Plan the intro sound as a bonus.

## Where the timing comes from
`intro.js` (`PUMP_AT = 2`, `DUR = 5`), `media.js` (the lines and file names).
