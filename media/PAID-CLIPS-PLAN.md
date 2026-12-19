# Plan: the four bathroom clips (paid AI video). Nothing here has been generated or paid for.

Prices are from `openart_model_cost` (price quotes only) on 2026-12-19. Balance at that time: 3,619 credits. Prices change with settings and are finalised at generation time.

## The one risk: the face
The 3D man is a stylised figure. A video model will draw its own face. Photoreal clips will look like "a man like him" (40s, short full beard, a little grey hair, yellow shorts), not the same face as the 3D one. Two ways to keep it consistent:
- **A. Make the 3D man the reference.** Render stills of him from the app (front, three-quarter, profile, close-up of the face, from `tools/look.js`) and use them as the character reference. Result: stylised, matches the app, but may look "uncanny/toy".
- **B. Make a photoreal man once and use him everywhere (recommended for the clips).** Generate one reference sheet of a photoreal man that matches the 3D one (age, beard, grey, yellow shorts). Use these stills as the reference for all four clips, and, if the owner likes, restyle the 3D man's colours/face to match the sheet. One face, four clips.

## Approach (B)
1. **Reference sheet** (stills, image model `kling-image-4`, 2K, 32 credits each text-to-image, 34 with a reference): front, three-quarter, profile, close face with beard/grey, plus two room stills (bright bathroom, dim bathroom) with him standing in it. About 8 stills.
2. **Clips** with image-to-video / element-to-video from those stills (the still is the first frame, so the face and the room are fixed; the character reference keeps the face across the zoom):
   - Kling 3 Omni `element2video`, up to 7 reference images (character sheet + room), native sound and speech. Best fit for "same person".
   - Alternative: Veo 3.1 `image2video` (first frame = the bathroom still): cheaper in lite mode, good speech, less strict face memory.
3. **Voice and lip-sync.** The models speak the line themselves (prompt: He looks into the camera and says: "Let's crack the morning."). Check that the voice matches the app's voice guide. If the Sound Designer wants one voice everywhere, take the picture with the model's speech muted and lay the Sound Designer's file as `audio/clip-<slot>.m4a`; the mouth may then not match the words, so do this only with a lip-sync pass (an OpenArt audio/video tool; not priced here, ask before using).
4. **Edit** (free): cut to length, check 9:16, 720x1280, H.264, under 4 MB (ffmpeg), and drop into `clips/` + `media/slots.json`.

## Clips, lengths and prices
All quotes are for one 6 s, 9:16 job with sound.

| Clip | Shot | Length | Kling 3 Omni (std) | Veo 3.1 lite 1080p | Seedance 2.0 Mini 720p |
|---|---|---|---|---|---|
| am-start | bright bathroom, slow push-in to his face, "Let's crack the morning." | 6 s | 210 | 180 | 240 |
| pm-start | dim bathroom, same move, "Let's rock the evening." | 6 s | 210 | 180 | 240 |
| am-end | claps, "Let's start the day rocking!", zoom to face, bright | 6 s | 210 | 180 | 240 |
| pm-end | claps, "We will grow stronger in the night.", dim | 6 s | 210 | 180 | 240 |
| **One pass of all four** | | | **840** | **720** | **960** |

Other quotes: Veo 3.1 normal quality 6 s 1080p = 810 each (not needed); Veo 3.1 fast 8 s 1080p = 320; Kling 4.0 Flash image-to-video 6 s = 300.

**Whole project, Kling 3 Omni:**
- Reference stills: about 8 x 34 = 270 credits (plus some retries: budget 400).
- Clips: 4 x 210 = 840 for one clean pass. Faces and claps often need retries: plan 2.5 tries per clip = 2,100.
- **Estimate: about 1,100 credits if everything works first time, about 2,500 credits with normal retries.** The 3,619 balance covers it.
- Cheaper route with Veo 3.1 lite: about 4 x 180 x 2.5 = 1,800 + 400 for stills = 2,200.

Recommended: start with ONE clip (am-start, 210) and the stills (about 400), look at it, and only then do the rest. Claps are the likely weak spot (hands meeting is hard for video models): keep the clap short and off-centre, or cut the clap from a 3D-rendered fallback.

## The opening scene (intro): is photoreal worth it?
No. The 3D version already does the one thing that matters (the belly turns into muscle, with the camera circling), is on-model, free, works offline and plays in real time. A video model cannot do a controlled morph of one body into another within a circling shot; it would need two clips cut together (one more or less 210 + 210 credits) and would break the face match. Not recommended.

## Free alternative: 3D bathroom scenes with our own man
Use the same engine as the app. Build two small stages in `man.js` (a tiled wall and floor, a mirror quad, a lamp glow): bright (white light, warm tint) and dim (blue-dark, a single warm lamp). Add poses: `stand-talk` (small head nod) and `clap` (arms in `pump`-style rig, hands meeting at the chest). The camera does a slow push-in to the face, as the intro does with the orbit camera. Speech: the Sound Designer's voice, text caption on screen (no lip movement: the 3D man has no mouth rig). Render in real time in the app (no files, works offline), or record to MP4 through the existing recording tool (`tools/record-session.js` approach) and use the same clip slots. Cost: 0 credits, about 1 to 2 days of work. Limit: it is clearly a 3D figure, not a film.
