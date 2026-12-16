// Run: node tests/check-program.js   Checks all 180 sessions, the drawings and the easier options.
const assert = require('assert');
const EX = require('../exercises.js'), P = require('../program.js'), FIG = require('../figures.js');
const all = [];
for (let d = 1; d <= P.DAYS; d++) for (const slot of ['am', 'pm']) all.push(P.buildSession(d, slot));
const results = [], test = (n, f) => { try { results.push(['PASS', n, f() || '']); } catch (e) { results.push(['FAIL', n, e.message]); process.exitCode = 1; } };
const hours = s => (s.day - 1) * 24 + (s.slot === 'am' ? 7 : 19);

test('180 sessions exist', () => { assert.equal(all.length, 180); });
test('every session is 10 minutes or less, recounted second by second', () => {
  let max = 0, min = 999;
  for (const s of all) {
    let t = 0;
    for (const x of s.steps) {
      const e = EX[x.id]; t += x.prep;
      for (let side = 0; side < e.sides; side++) t += e.type === 'reps' ? x.reps * x.tempo.reduce((a, b) => a + b) : x.sec;
      if (e.sides === 2) t += 5;
    }
    assert.equal(t, s.total, `day ${s.day} ${s.slot} total mismatch`);
    assert(t <= 600, `day ${s.day} ${s.slot} = ${t}s`); max = Math.max(max, t); min = Math.min(min, t);
  }
  return `shortest ${min}s, longest ${max}s`;
});
test('hard sessions have warm-up, main part, cool-down and 20 s or more before each main set', () => {
  for (const s of all.filter(s => s.hard)) {
    const sec = s.steps.map(x => x.section);
    assert(sec[0] === 'warm-up' && sec.at(-1) === 'cool-down' && sec.filter(x => x === 'main').length >= 4, `day ${s.day} ${s.slot}`);
    assert(s.steps.filter(x => x.section === 'main').every(x => x.prep >= 20), `rest, day ${s.day} ${s.slot}`);
  }
});
test('every exercise has a name, how-to, valid amounts, a drawing and an easier option', () => {
  const used = new Set();
  for (const s of all) for (const x of s.steps) {
    const e = EX[x.id]; assert(e, x.id); used.add(x.id);
    assert(e.name && e.how && FIG.FIG[x.id] && P.chain(x.id).length > 1, x.id);
    if (e.type === 'reps') { assert(x.reps >= 4 && x.reps <= 20 && x.tempo.length === 3 && e.cue.length === 3, x.id); if (e.alt) assert(x.reps % 2 === 0, x.id + ' odd reps'); }
    else assert(x.sec >= 10 && x.sec <= 60 && (e.type === 'hold' || e.pace), x.id);
  }
  for (const id in EX) assert(FIG.FIG[id], 'no drawing ' + id);
  return `${used.size} planned, ${Object.keys(EX).length} in library`;
});
test('every easier choice is easier and never makes a session longer', () => {
  let n = 0;
  for (const s of all) for (const x of s.steps) for (const alt of P.chain(x.id).slice(1)) {
    const t = P.buildSession(s.day, s.slot, { [x.id]: alt }); n++;
    assert(t.total <= s.total, `day ${s.day} ${x.id}->${alt}`);
    assert(P.look(alt).level < EX[x.id].level, `${x.id}->${alt} not easier`);
    assert(t.steps.every(y => y.work > 0 && (y.reps || y.sec)), alt);
  }
  return n + ' swaps';
});
test('no jumping, equipment or pulling on fixtures in the texts', () => {
  for (const id in EX) assert(!/\b(jump|hop|the sink|the bath|towel rail|door|band|dumbbell)\b/i.test(EX[id].how), id);
});
test('same main muscles are hard again only after 48 hours or more', () => {
  const last = {}; let min = 999;
  for (const s of all) for (const m of P.hardMuscles(s)) {
    if (last[m] != null) { const gap = hours(s) - last[m]; min = Math.min(min, gap); assert(gap >= 48, `${m} day ${s.day} ${s.slot}: ${gap}h`); }
    last[m] = hours(s);
  }
  return `smallest gap ${min}h`;
});
test('every full week trains all areas and has an easy day', () => {
  for (let w = 1; w <= 12; w++) {
    const ses = all.filter(s => P.info(s.day).week === w), m = new Set(ses.flatMap(P.hardMuscles));
    for (const g of ['chest', 'triceps', 'shoulders', 'quads', 'glutes', 'hamstrings', 'calves', 'abs', 'side abs', 'back']) assert(m.has(g), `week ${w} no ${g}`);
    assert.equal(ses.filter(s => !s.hard).length, 5); assert(ses.filter(s => s.day % 7 === 0).every(s => !s.hard));
  }
});
const week = w => all.filter(s => P.info(s.day).week === w), wl = w => Math.round(week(w).reduce((a, s) => a + P.load(s), 0));
const loads = Array.from({ length: 13 }, (_, i) => wl(i + 1));
test('load rises inside each block, drops 20% or more in weeks 4, 8, 12, and rises block to block', () => {
  for (const b of [1, 5, 9]) {
    assert(loads[b] > loads[b - 1], `week ${b + 1} not above ${b}: ${loads}`); assert(loads[b + 1] > loads[b - 1], `week ${b + 2}: ${loads}`);
    assert(loads[b + 2] < 0.8 * loads[b + 1], `week ${b + 3} not lighter: ${loads}`);
  }
  assert(loads[4] > loads[0] && loads[8] > loads[4], String(loads));
  return 'weekly load: ' + loads.join(', ');
});
test('difficulty comes from harder moves: average level rises, reps per set do not climb', () => {
  const avg = w => { const x = week(w).flatMap(s => s.steps.filter(y => y.section === 'main')); return [x.reduce((a, y) => a + EX[y.id].level, 0) / x.length, Math.max(...x.filter(y => y.reps).map(y => y.reps))]; };
  const a = [1, 5, 9, 13].map(avg); assert(a[1][0] > a[0][0] && a[2][0] > a[1][0] && a[3][0] > a[2][0]); assert(a.every(y => y[1] <= 15));
  return 'average level ' + a.map(y => y[0].toFixed(2)).join(' > ') + '; most reps in a set ' + a.map(y => y[1]).join(', ');
});
test('drawings: no arm, leg or back has to stretch beyond its length', () => {
  const bad = Object.keys(FIG.FIG).flatMap(id => FIG.check(id).flatMap(o => o.map(t => id + ' ' + t))); assert.equal(bad.length, 0, bad.join('; '));
});
results.forEach(r => console.log(r.join('  ')));
if (process.argv.includes('--days')) for (const d of [1, 45, 90]) for (const slot of ['am', 'pm']) {
  const s = P.buildSession(d, slot); console.log(`\nDay ${d} ${slot} ${s.title} ${Math.floor(s.total / 60)}:${String(s.total % 60).padStart(2, 0)}${s.light ? ' (lighter week)' : ''}`);
  s.steps.forEach(x => console.log(`  ${x.section} | ${EX[x.id].name} ${x.set}/${x.of} | ${x.reps ? x.reps + ' reps ' + x.tempo.join('-') : x.sec + 's'}${EX[x.id].sides === 2 ? ' each side' : ''} | before ${x.prep}s`));
}
