// Run: node tests/guide-test.js   Every word of the coach in every session: on time, never on top of another word, nothing missing.
const assert = require('assert'), P = require('../program.js'), CL = require('../voice/clips.js'), G = require('../guide.js'), EX = require('../exercises.js');
const ok = (n, extra = '') => console.log('PASS ', n, extra), ROOM = 0.06, near = (a, b) => Math.abs(a - b) < 1e-6;
// the words of a whole session as the app plans them when the timer runs by itself
function timeline(ses, mode = 'full', sound = true) {
  const out = []; let t = 0;
  ses.steps.forEach((st, i) => {
    const prev = ses.steps.slice(0, i).reverse().find(s => s.section === st.section), first = !ses.steps.slice(0, i).some(s => s.id === st.id);
    const rest = G.plan({ mode, sound, work: false, st, from: 0, led: i > 0, prev, first }); rest.forEach(e => out.push({ ...e, t: t + e.at, part: 'rest', i })); t += st.prep;
    const work = G.plan({ mode, sound, work: true, st, from: 0, led: true, next: ses.steps[i + 1] || null, enough: true }); work.forEach(e => out.push({ ...e, t: t + e.at, part: 'work', i, start: t })); t += st.work;
  });
  return { out, total: t };
}
const sessions = []; for (let d = 1; d <= P.DAYS; d++) for (const slot of ['am', 'pm']) {
  const base = P.buildSession(d, slot); sessions.push(base);
  for (const pick of [1, 2]) { const sw = {}; base.steps.forEach(s => { const c = P.chain(s.planned); if (c[pick]) sw[s.planned] = c[pick]; }); if (Object.keys(sw).length) sessions.push(P.buildSession(d, slot, sw)); } // every easier choice too
}
let words = 0, rests = 0, amounts = 0, cues = 0, firsts = 0, rounds = 0, roundWanted = 0;
for (const ses of sessions) {
  const { out } = timeline(ses), said = out.filter(e => e.say), name = `day ${ses.day} ${ses.slot}`; words += said.length;
  said.forEach(e => assert(CL.list[e.say] && near(e.dur, CL.list[e.say][2]), 'no clip for ' + e.say));
  said.sort((a, b) => a.t - b.t).forEach((e, k) => { const n = said[k + 1]; if (n) assert(e.t + e.dur + ROOM <= n.t + 1e-6, `${name}: "${e.say}" at ${e.t.toFixed(2)} runs into "${n.say}" at ${n.t.toFixed(2)}`); });
  let t = 0;
  ses.steps.forEach((st, i) => {
    const e = P.look(st.id), at = (w, when) => said.some(x => x.say === w && near(x.t, when)), rest = said.filter(x => x.i === i && x.part === 'rest');
    // rest: what comes next, then three, two, one, go on the second
    rests++; assert(rest.some(x => x.say === G.nextName(st.id)), `${name} step ${i + 1}: no "${G.nextName(st.id)}"`);
    if (rest.some(x => x.say === G.amount(st))) amounts++; if (rest.some(x => x.say === G.position(st.id))) cues++;
    if (!ses.steps.slice(0, i).some(s => s.id === st.id)) firsts++;
    const prev = ses.steps.slice(0, i).reverse().find(s => s.section === st.section); if (st.of > 1 && (!prev || prev.set !== st.set)) { roundWanted++; if (rest.some(x => x.say === G.round(st))) rounds++; }
    t += st.prep; [3, 2, 1].forEach(n => assert(at(G.number(n), t - n), `${name} step ${i + 1}: "${n}" not at ${t - n}`)); assert(at('Go!', t), name + ' Go');
    const one = (st.work - (e.sides === 2 ? P.SWITCH : 0)) / e.sides;
    for (let side = 0; side < e.sides; side++) {
      const s = t + side * (one + P.SWITCH), end = s + one;
      if (st.reps) { const [a, b, c] = st.tempo, L = a + b + c; for (let r = 0; r < st.reps; r++) assert(at(G.number(r + 1), s + r * L + a + b), `${name} ${st.id}: rep ${r + 1} not counted on the last phase`); if (st.reps > 2) assert(at('Last one.', s + (st.reps - 1) * L), `${name} ${st.id}: no "Last one"`); }
      else { if (e.half) assert(at('Change side.', s + one / 2), name + ' change knee halfway'); else if (one >= 30) assert(at('Halfway.', s + one / 2), name + ' halfway'); if (one >= 16) assert(at('Ten seconds.', end - 10), name + ' ten seconds'); if (one >= 6) [3, 2, 1].forEach(n => assert(at(G.number(n), end - n), `${name} ${st.id}: countdown ${n}`)); }
      if (side === 0 && e.sides === 2) { assert(at('Change side.', end), name + ' change side'); [3, 2, 1].forEach(n => assert(at(G.number(n), end + P.SWITCH - n))); assert(at('Go!', end + P.SWITCH)); }
    }
    t += st.work;
    if (i === ses.steps.length - 1) assert(at('Workout finished. Well done.', t + CL.list['Stop.'][2] + 0.35), name + ' end'); else assert(at(st === st && ses.steps[i + 1].prep < 10 ? 'Stop.' : 'Stop. Rest.', t), name + ' stop');
  });
}
ok(`${sessions.length} sessions (with every easier choice): ${words} words, none on top of another, every count on its second`);
ok('every rest says the next exercise', `amount in ${Math.round(100 * amounts / rests)}% of rests, round in ${rounds} of ${roundWanted} new rounds, position cue in ${cues} of ${firsts} first appearances`);

// the important words win when there is not enough room: a pretend clash
{ const st = P.buildSession(1, 'am').steps[4], ev = G.plan({ mode: 'full', work: false, st: { ...st, prep: 6 }, from: 0, lead: 'stop', first: true }).filter(e => e.say); assert.deepEqual(ev.slice(-4).map(e => e.say), ['Three.', 'Two.', 'One.', 'Go!']); assert(ev[0].say === 'Stop.'); ok('a 6-second rest: "Stop.", the name if it fits, then the countdown', ev.map(e => e.say).join(' ')); }
// after a pause in the middle: only words from that second on, and the next exercise said again when there is room
for (const ses of sessions.slice(0, 40)) ses.steps.forEach((st, i) => {
  for (const from of [0.5, 2.5, st.prep - 4.5, st.prep - 2.5].filter(x => x > 0)) { const ev = G.plan({ mode: 'full', work: false, st, from }).filter(e => e.say); assert(ev.every(e => e.at >= from - 1e-6)); if (st.prep - 3 - from > 2.2) assert(ev.some(e => e.say === G.nextName(st.id)), 'again after resume ' + st.id); }
  for (const f of [0.3, 0.5, 0.75].map(x => x * st.work)) { const ev = G.plan({ mode: 'full', work: true, st, from: f, next: ses.steps[i + 1] }).filter(e => e.say); assert(ev.every(e => e.at >= f - 1e-6)); ev.forEach((e, k) => { if (ev[k + 1]) assert(e.at + e.dur + ROOM <= ev[k + 1].at + 1e-6); }); }
});
ok('after Resume: the right words from that second on, the next exercise again when there is room');
// short and off
{ const ses = P.buildSession(6, 'am'), s = timeline(ses, 'short').out, w = s.filter(e => e.say).map(e => e.say), n = ses.steps.length;
  assert.equal(w.filter(x => x === 'Go!').length, n); assert.equal(w.filter(x => x === 'Stop. Rest.').length, n - 1); assert.equal(w[w.length - 1], 'Stop. Well done.');
  s.filter(e => e.say === 'Go!').forEach(e => assert(s.some(b => b.beep === 'go' && near(b.t + 0.3, e.t)))); assert(timeline(ses, 'off').out.every(e => !e.say)); assert(timeline(ses, 'off').out.filter(e => e.beep === 'tick').length >= 3 * n);
  ok('short: "Go" 0.3 s after its beep, "Stop. Rest." and "Stop. Well done." as in version 4; off: beeps only'); }
{ const M = require('../motion.js'), st = P.buildSession(4, 'pm', { 'knees-chest': 'knees-chest#easy' }).steps.find(s => s.id === 'knees-chest#easy'), h = st.work / 2, f = t => M.work(st, t);
  assert(st && f(h - 2).side === 0 && f(h + 2).side === 1 && f(h - 0.1).fade < 0.3 && f(h + 0.1).fade < 0.3 && f(h - 1).fade === 1 && f(h).label === 'Change side');
  const ev = G.plan({ mode: 'full', work: true, st, from: 0, next: null, enough: true }).filter(e => e.say); assert(ev.some(e => e.say === 'Change side.' && near(e.at, h)) && !ev.some(e => e.say === 'Halfway.'));
  ok('one knee to chest: the other knee from halfway, with the fade and "Change side"', `${st.work} s, change at ${h} s`); }
const longest = Object.entries(CL.list).sort((a, b) => b[1][2] - a[1][2])[0], num = Math.max(...Array.from({ length: 20 }, (_, i) => CL.list[G.number(i + 1)][2]));
assert(num < 0.95, 'a number is too long for a 1-second phase'); ok('every number is shorter than the fastest phase (1 s)', `longest number ${num} s, longest clip "${longest[0]}" ${longest[1][2]} s`);
assert(G.phrases().every(p => CL.list[p])); ok(`all ${G.phrases().length} sentences have a clip`);
// v6: the opening line (first rest of a workout) and the closing line (after "Workout finished. Well done."), on time and never on top of another word
{ const clear = ev => { const s = ev.filter(e => e.say).sort((a, b) => a.at - b.at); for (let i = 1; i < s.length; i++) assert(s[i].at >= s[i - 1].at + s[i - 1].dur + ROOM - 1e-6, `"${s[i].say}" on top of "${s[i - 1].say}"`); return s; };
  let n = 0;
  for (const slot of ['am', 'pm']) for (const d of [1, 2, 30, 63, 90]) {
    const ses = P.buildSession(d, slot), L = G.LINES[slot], st = ses.steps[0];
    for (const mode of ['full', 'short']) {
      const open = clear(G.plan({ mode, sound: true, work: false, st, from: 0, led: false, first: true, open: L.open })); assert.equal(open[0].say, L.open); assert(open[0].at >= 0.29 && open[0].at <= 0.35);
      if (mode === 'full' && st.prep >= 8) assert(open.some(e => e.say.startsWith('Next: ')), 'with 8 s to spare the first exercise is still announced after the opening line (with 6 s the opening line wins)');
      const last = ses.steps[ses.steps.length - 1], end = clear(G.plan({ mode, sound: true, work: true, st: last, from: last.work, next: null, enough: true, close: L.close })).filter(e => e.at >= last.work - 1e-6).map(e => e.say);
      assert.deepEqual(end, mode === 'full' ? ['Stop.', G.FINAL, L.close] : ['Stop. Well done.', L.close]); n++;
    }
    const none = G.plan({ mode: 'off', sound: true, work: false, st, from: 0, led: false, first: true, open: L.open }); assert(!none.some(e => e.say), 'voice off: no words');
    const less = G.plan({ mode: 'full', sound: true, work: true, st: ses.steps[ses.steps.length - 1], from: ses.steps[ses.steps.length - 1].work, next: null, enough: false, close: L.close }).filter(e => e.say).map(e => e.say); assert(!less.includes(L.close), 'no closing line when the session does not count as done');
    const noline = G.plan({ mode: 'full', sound: true, work: false, st, from: 0, led: false, first: true }).filter(e => e.say); assert(!noline.some(e => e.say === L.open), 'no opening line unless asked (a clip may say it)');
  }
  ok('opening and closing lines: first rest and after "Workout finished", full and short voice, nothing overlaps, silent when voice is off or the session does not count', `${n} checks`); }
