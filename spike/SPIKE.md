# Figure spike: improved 2D or a 3D man

This is a throwaway test on the branch `figure-spike`. It is not part of the app and has not been published. Three exercises use the plan's tempo: push-up and squat at 2-0-1, bird-dog at 1-2-1 changing side.

Open it with `node tests/serve.js` and go to `http://127.0.0.1:8090/spike/index.html?route=2d` or `?route=3d`. Add `&ex=squat` to show one exercise.

## Shared movement (`motion3d.js`)

Both routes use the same movement and the same body size. This is the "not stiff" part, and it can be kept whichever route you choose.

- **Real proportions:** bone lengths come from the 3D body, which is 1.75 m tall.
- **Key poses:** each repetition has 5 to 8 key poses, not 2. Body parts move on their own curves:
  - In the push-up the chest leads and the hips follow a little later. The shoulder blades move back on the way down and forward at the top.
  - In the squat the hips start before the knees and the arms come forward a moment later.
  - In the bird-dog the weight moves onto the other hand and knee first, then the hand lifts in a soft arc.
- **Locked contacts:** planted hands, feet and knees are fixed points, and arms and legs reach them with two-bone IK.
- **Balance:** in the squat the shins lean exactly as far as needed to keep the centre of mass over the foot.
- **Breathing:** the chest moves slightly.

Measured by `tools/check-form.js` over 400 steps per repetition:

| Check | Push-up | Squat | Bird-dog |
|---|---|---|---|
| Planted hands/feet/knees slide | 0.0 cm | 0.1 cm | 0.0 cm |
| Bones change length | 0.0 cm | 0.0 cm | 0.0 cm |
| Form | hip within 2.0 cm of the ankle-shoulder line; shoulders 13 cm above the floor at the bottom | centre of mass always inside the foot; knees over the toes; trunk lean up to 42°; hip 5 cm above the knee at the bottom | reaching arm within 2° of level, leg within 0°, hips level |

## The two routes

| | Route 1: improved 2D (`route2d.js`) | Route 2: 3D man (`route3d.js`) |
|---|---|---|
| Looks | A clean flat illustration with muscle shapes and soft shading. Still clearly a drawing, and the face is simple. | A real person: skin, face, hair, T-shirt and shorts, soft light and a shadow on the floor. Looks like a fitness video. |
| Correct form | Exactly side-on, so the back line and joint angles are easy to see. | The same numbers. Seen slightly from the front, which shows depth: knees over toes, hands under shoulders, the arm in the bird-dog. |
| Smoothness, CPU 4× slower | 4.2 ms a picture (95%: 7.7 ms) | 6.7 ms a picture (95%: 10.5 ms). The first picture takes about 0.7 s while the shaders are prepared (during "Get ready"). |
| Phone graphics | none, canvas only | 27,000 triangles, drawn twice (once for the shadow). A mid-range Android GPU manages 30 pictures a second, but I could not measure it on a phone. |
| Battery | low | noticeably higher: the GPU works every frame. Mitigation: 30 pictures a second, lower resolution, no shadow on weak phones. |
| Extra download | about 25 KB of code | about 1.1 MB (three.js 705 KB, 175 KB compressed; body 382 KB). Cached for offline use like the music. |
| Licences | own code | three.js: MIT, licence file kept. Body: MakeHuman base mesh, targets, skeleton and weights, all CC0 1.0. No account, no payment. |
| Risk | low | needs WebGL. Keep 2D as the fallback. Fingers are one block, the shoes are paint only, and there are small artefacts at the toes on the floor in the push-up. |

## Recommendation

**Route 2 (3D)**, with route 1 kept as the fallback when WebGL is missing. It is the only one that really looks human, and the movement code (the part that makes it "not stiff") is the same for both. Each new exercise needs its key poses written once and checked with `check-form.js`. That is the bulk of the work for all 73.

## Files

- `out/route-1-2d.mp4` and `out/route-2-3d.mp4`: 39 s each, 540×540, about 0.8 MB each
- `out/strip-2d.png` and `out/strip-3d.png`: frame strips, 6 moments per exercise
- `tools/build-man.py`: rebuilds `model/` from the MakeHuman files
- `tools/check-form.js`, `tools/perf.js`, `tools/record.js`, `tools/shoot.js`
