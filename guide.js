/* What the coach says, and at which second. Plain planning without sound, so every session can be checked by a test.
   plan() looks at one part of a session (a rest, or an exercise) and returns events in seconds from the start of that part:
   { at, say, pri } a spoken clip, { at, beep }, { at, buzz }. voice.js plays them on the audio clock. */
(function (root) {
  const P = root.PROGRAM || require('./program.js');
  const CLIPS = () => root.VOICE_CLIPS || (root.VOICE_CLIPS = require('./voice/clips.js'));
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty'];
  const words = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''), Cap = s => s[0].toUpperCase() + s.slice(1);
  const number = n => Cap(words(n)) + '.';
  // one short "how do I get into position", said the first time an exercise comes up
  const POSITION = {
    'pushup': 'Hands under your shoulders, body in one straight line.', 'knee-push': 'Knees on the floor, hands under your shoulders.', 'close-push': 'Hands close together under your chest.',
    'stagger-push': 'One hand a little forward, the other a little back.', 'archer-push': 'Hands very wide. Change side each time.', 'pike-push': 'Hands and feet on the floor, hips high.',
    'shoulder-tap': 'Top of a push-up, feet apart. Change side each time.', 'tap-knee': 'On your knees, hands under your shoulders.',
    'squat': 'Stand with your feet shoulder-width apart.', 'squat-half': 'Stand with your feet shoulder-width apart.', 'side-squat': 'Stand with your feet very wide. Change side each time.', 'side-small': 'Stand with your feet wide. Change side each time.',
    'split-squat': 'One foot in front, one far behind on its toes.', 'split-small': 'One foot in front, one behind on its toes.', 'rev-lunge': 'Stand tall. Change leg each time.', 'kick-squat': 'Weight on your front foot, back toes only for balance.',
    'calf': 'Stand tall, feet hip-width apart.', 'calf-wall': 'Stand at the wall, fingertips on it.', 'calf-one': 'Stand at the wall, on one foot.',
    'bridge': 'On your back, knees bent, feet flat.', 'bridge-small': 'On your back, knees bent, feet flat.', 'bridge-march': 'On your back, hips up. Change leg each time.', 'bridge-one': 'On your back, one foot flat, the other leg straight.',
    'hinge': 'Stand tall, hands on your hips.', 'hinge-one': 'Stand on one leg with a soft knee.', 'side-leg': 'Lie on your side in a straight line.', 'side-leg-small': 'Lie on your side in a straight line.',
    'deadbug': 'On your back, arms and knees up. Change side each time.', 'heel-tap': 'On your back, knees up. Change leg each time.', 'leg-lower': 'On your back, legs straight up.', 'hollow': 'On your back, arms behind your head.', 'hollow-tuck': 'On your back, knees bent in the air.',
    'plank': 'On your elbows and toes, body straight.', 'knee-plank': 'On your elbows and knees, body straight.', 'plank-long': 'Like a plank, elbows further forward.',
    'side-plank': 'On your side, elbow under your shoulder.', 'side-plank-knee': 'On your side, knees bent, elbow under your shoulder.', 'side-plank-leg': 'On your side, elbow under your shoulder.',
    'birddog': 'On hands and knees. Change side each time.', 'birddog-leg': 'On hands and knees. Change leg each time.', 'back-lift': 'On your front, arms by your sides.', 'chest-lift': 'On your front, arms by your sides.', 'angel': 'On your front, arms in front of you.',
    'table-hold': 'Sit, hands behind you, feet flat.', 'bridge-hold': 'On your back, knees bent.', 'rev-plank': 'Sit with straight legs, hands behind you.',
    'march': 'Stand tall.', 'arm-circles': 'Stand tall, arms straight.', 'cat-cow': 'On hands and knees.', 'child': 'Kneel and sit back on your heels.', 'downdog': 'Hands and feet on the floor, hips high.', 'hip-stretch': 'One knee down, the other foot in front.',
    'open-side': 'On hands and knees.', 'ham-stretch': 'Sit with your legs straight.', 'cobra': 'On your front, resting on your forearms.', 'knees-chest': 'Lie on your back.', 'deep-squat': 'Feet a bit wider than your shoulders.', 'chest-open': 'Stand tall, hands together behind you.', 'calf-stretch': 'Hands on the wall, one leg back.'
  };
  const position = id => POSITION[id] || POSITION[id.replace('#easy', '')];
  const nextName = id => 'Next: ' + P.look(id).name + '.';
  function amount(st) { const each = P.look(st.id).sides === 2 ? ' each side' : ''; return Cap(words(st.reps || st.sec)) + (st.reps ? (st.reps === 1 ? ' rep' : ' reps') : ' seconds') + each + '.'; }
  const round = st => `Round ${words(st.set)} of ${words(st.of)}.`;
  const FIXED = ['Go!', 'Stop.', 'Stop. Rest.', 'Stop. Well done.', 'Workout finished. Well done.', 'Halfway.', 'Ten seconds.', 'Last one.', 'Change side.', 'cd3', 'cd2', 'cd1'];
  const FINAL = 'Workout finished. Well done.';
  // v6: the line at the start of a workout (during the first rest, before the first exercise is announced) and the line after "Workout finished. Well done.". The app leaves them out when a bathroom clip says the same thing.
  const LINES = { am: { open: "Let's crack the morning.", close: "Let's start the day rocking!" }, pm: { open: "Let's rock the evening.", close: 'We will grow stronger in the night.' } };

  const GAP = 0.12, ROOM = 0.06; // seconds between two sentences, and the least silence between any two words
  const len = t => { const c = CLIPS().list[t]; return c ? c[2] : 0; };

  function tail(o) { // what is said the moment an exercise ends. Before a short rest only "Stop.", so the next exercise can still be announced
    if (!o.next) return o.enough === false ? ['Stop.'] : o.close ? ['Stop.', FINAL, o.close] : ['Stop.', FINAL];
    return o.next.prep < 10 ? ['Stop.'] : ['Stop. Rest.'];
  }
  /* o: mode 'full' | 'short' | 'off'; sound (beeps); work; st = the step (during a rest: the one that comes);
        from = where in the part we start (after a pause); lead = words for this very moment: 'go', 'stop' or nothing;
        led = the previous part has already said them; prev, next = steps around it; first = first time in this session; enough = the session counts as done */
  function plan(o) {
    const { st, work } = o, from = o.from || 0, full = o.mode === 'full', out = [], T = work ? st.work : st.prep, e = P.look(st.id);
    const say = (at, text, pri) => { if (at >= from - 0.001) out.push({ at, say: text, pri, dur: len(text) }); };
    const beep = (at, name) => { if (at >= from - 0.001) out.push({ at, beep: name }); }, buzz = (at, p) => { if (at >= from - 0.001) out.push({ at, buzz: p }); };
    const count = end => [3, 2, 1].forEach(n => { if (full) say(end - n, 'cd' + n, 2); else beep(end - n, 'tick'); buzz(end - n, 40); });
    const go = at => { if (full) { say(at, 'Go!', 3); if (at >= from - 0.001) out.push({ at, beep: 'go', only: 1 }); } else { beep(at, 'go'); if (o.mode === 'short') say(at + (o.sound ? 0.3 : 0), 'Go!', 3); } buzz(at, 250); };
    const stop = (at, list) => { // returns when the words are over
      if (full) { let t = at; list.forEach((w, i) => { say(t, w, 3); t += len(w) + (i < list.length - 1 ? 0.35 : 0); }); buzz(at, list.includes(FINAL) ? [200, 100, 200, 100, 400] : [120, 80, 120]); return t; }
      const end = !o.work ? false : !o.next; beep(at, end ? 'end' : 'rest'); buzz(at, end ? [200, 100, 200, 100, 400] : [120, 80, 120]);
      if (o.mode === 'short') { const w = at + (o.sound ? (end ? 0.65 : 0.45) : 0); say(w, end ? (list.includes(FINAL) ? 'Stop. Well done.' : 'Stop.') : 'Stop. Rest.', 3); if (end && o.close && list.includes(FINAL)) say(w + len('Stop. Well done.') + 0.35, o.close, 3); } return at;
    };
    if (!work) {
      const lead = tail({ next: st }); let t = from;
      if (o.lead === 'stop') t = stop(from, lead); else if (o.led) t = Math.max(from, full ? len(lead[0]) : 0);
      if (o.open && o.mode !== 'off' && from < 0.3) { say(0.3, o.open, 3); if (full) t = Math.max(t, 0.3 + len(o.open) + GAP + 0.1); } // the opening line of the workout
      if (full) {
        const end = T - 3 - GAP, ids = [[nextName(st.id), 1.5], [amount(st), 1]]; t += o.led || o.lead ? GAP + 0.08 : 0.15;
        if (st.of > 1 && (!o.prev || o.prev.set !== st.set || o.prev.section !== st.section)) ids.push([round(st), 1]);
        if (o.first) ids.push([position(st.id), 1]);
        for (const [text, pri] of ids) if (t + len(text) <= end) { say(t, text, pri); t += len(text) + GAP; } // what does not fit is left out, the rest of the list may still fit
      }
      count(T); go(T);
    } else {
      if (o.lead === 'go') go(from);
      const one = (T - (e.sides === 2 ? P.SWITCH : 0)) / e.sides;
      for (let side = 0; side < e.sides; side++) {
        const s = side * (one + P.SWITCH), end = s + one;
        if (st.reps) {
          const [a, b, c] = st.tempo, L = a + b + c;
          for (let i = 0; i < st.reps; i++) {
            [0, b ? a : -1, a + b].forEach((x, k) => { if (x >= 0) out.push(...(s + i * L + x >= from - 0.001 ? [{ at: s + i * L + x, beep: 'part' + k, soft: full }] : [])); });
            if (full) { if (i === st.reps - 1 && i > 1) say(s + i * L, 'Last one.', 1); say(s + i * L + a + b, number(i + 1), 1.5); } // the number comes with the last phase: "down ... one"
          }
          if (!full) count(end);
        } else {
          if (e.half) { if (full) say(s + one / 2, 'Change side.', 3); else beep(s + one / 2, 'side'); buzz(s + one / 2, [100, 60, 100]); } // the same time, the other knee from halfway
          else if (full && one >= 30) say(s + one / 2, 'Halfway.', 1);
          if (full && one >= 16) say(end - 10, 'Ten seconds.', 1);
          if (one >= 6 || !full) count(end);
        }
        if (side < e.sides - 1) { // five seconds to change side
          const into = from > end && from < end + 1 ? from : end;
          if (full) say(into, 'Change side.', 3); else beep(end, 'side'); buzz(end, [100, 60, 100]);
          if (full) { count(end + P.SWITCH); go(end + P.SWITCH); } else if (!st.reps) { beep(end + P.SWITCH, 'go'); buzz(end + P.SWITCH, 250); }
        }
      }
      stop(T, tail(o));
    }
    const beeps = out.filter(x => !x.say), said = [];
    out.filter(x => x.say).map((x, i) => [x, i]).sort((a, b) => b[0].pri - a[0].pri || a[1] - b[1]).forEach(([x]) => { if (said.every(y => x.at >= y.at + y.dur + ROOM - 1e-6 || x.at + x.dur + ROOM <= y.at + 1e-6)) said.push(x); }); // when two words would collide, the important one stays
    return said.concat(beeps).sort((a, b) => a.at - b.at);
  }
  function phrases() { // every sentence the plan can ever need, for tools/make-voice.py
    const all = new Set(FIXED); for (const s of Object.values(LINES)) { all.add(s.open); all.add(s.close); } for (let i = 1; i <= 20; i++) all.add(number(i));
    for (let d = 1; d <= P.DAYS; d++) for (const slot of ['am', 'pm']) {
      const base = P.buildSession(d, slot);
      for (const st of base.steps) for (const id of P.chain(st.planned)) { const s = P.buildSession(d, slot, { [st.planned]: id }).steps.find(x => x.planned === st.planned && x.set === st.set); all.add(nextName(id)); all.add(amount(s)); all.add(position(id)); if (s.of > 1) all.add(round(s)); }
    }
    return [...all];
  }
  const needs = ses => [...new Set(FIXED.concat(Object.values(LINES).flatMap(s => [s.open, s.close]), ses.steps.flatMap(s => [nextName(s.id), amount(s), position(s.id), round(s), ...Array.from({ length: s.reps || 0 }, (_, i) => number(i + 1))]), [1, 2, 3].map(number)))].filter(t => CLIPS().list[t]);
  const api = { plan, phrases, needs, len, nextName, amount, number, position, round, FINAL, LINES };
  if (typeof module !== 'undefined') module.exports = api;
  root.GUIDE = api;
})(typeof self !== 'undefined' ? self : globalThis);
