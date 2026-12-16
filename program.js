/* Builds all 180 sessions from a small set of tables. No randomness: the same day is always the same. */
(function (root) {
  const EX = root.EXERCISES || require('./exercises.js');
  const DAYS = 90, LIMIT = 600, TARGET = 588, SWITCH = 5, REST_MIN = 20, REST_MAX = 35;

  // One week. Hard work for the same muscles is always at least 48 hours apart.
  const WEEK = [
    { am: 'push1', pm: 'core1' }, { am: 'legs1', pm: 'easyA' }, { am: 'shoulders', pm: 'core2' },
    { am: 'glutes', pm: 'easyB' }, { am: 'push2', pm: 'core3' }, { am: 'legs2', pm: 'easyC' }, { am: 'easyD', pm: 'easyE' }
  ];
  const INFO = {
    push1: ['Chest and arms', 'push'], push2: ['Chest, arms and shoulders', 'push'], shoulders: ['Shoulders and arms', 'push'],
    legs1: ['Legs and calves', 'legs'], legs2: ['Legs and balance', 'legs'], glutes: ['Hips and back of legs', 'glutes'],
    core1: ['Belly and back', 'core'], core2: ['Belly and back', 'core'], core3: ['Belly and back', 'core'],
    finale: ['Full-body finish', 'full'],
    easyA: ['Easy stretch: upper body', 'easy'], easyB: ['Easy stretch: whole body', 'easy'], easyC: ['Easy stretch: legs', 'easy'],
    easyD: ['Easy morning', 'easy'], easyE: ['Easy evening', 'easy']
  };
  const WARM = {
    push: [['arm-circles', 25], ['cat-cow', 24], ['downdog', 20]],
    legs: [['march', 30], ['deep-squat', 20], ['hip-stretch', 12]],
    glutes: [['march', 30], ['cat-cow', 24], ['hip-stretch', 12]],
    core: [['march', 25], ['cat-cow', 30], ['open-side', 24]],
    full: [['march', 25], ['arm-circles', 20], ['cat-cow', 24]]
  };
  const COOL = { push: ['chest-open', 25], legs: ['ham-stretch', 25], glutes: ['knees-chest', 25], core: ['child', 25], full: ['child', 25] };
  const EASY = {
    easyA: [['march', 40], ['arm-circles', 40], ['cat-cow', 48], ['open-side', 48], ['child', 40], ['cobra', 35], ['chest-open', 35], ['knees-chest', 40]],
    easyB: [['march', 40], ['cat-cow', 48], ['downdog', 25], ['hip-stretch', 25], ['open-side', 36], ['cobra', 35], ['ham-stretch', 40], ['knees-chest', 40]],
    easyC: [['march', 40], ['deep-squat', 30], ['calf-stretch', 25], ['hip-stretch', 30], ['cat-cow', 42], ['ham-stretch', 45], ['knees-chest', 45]],
    easyD: [['march', 45], ['arm-circles', 40], ['cat-cow', 48], ['hip-stretch', 25], ['deep-squat', 25], ['chest-open', 35], ['child', 40]],
    easyE: [['cat-cow', 48], ['open-side', 42], ['child', 45], ['cobra', 35], ['calf-stretch', 20], ['ham-stretch', 45], ['knees-chest', 50]]
  };
  // [exercise, sets, reps (per side when the exercise has sides) or seconds, tempo [first, hold, last]]
  const BLOCKS = [
    { // weeks 1-4: what he knows, done slowly, plus a few new moves
      push1: [['pushup', 4, 10, [2, 0, 1]], ['shoulder-tap', 3, 12, [1, 0, 1]]],
      shoulders: [['pike-push', 3, 5, [2, 0, 1]], ['pushup', 2, 8, [2, 0, 1]], ['shoulder-tap', 2, 14, [1, 0, 1]]],
      push2: [['pushup', 3, 10, [2, 0, 1]], ['close-push', 2, 6, [2, 0, 1]], ['shoulder-tap', 2, 12, [1, 0, 1]]],
      legs1: [['squat', 3, 11, [2, 0, 1]], ['side-squat', 2, 10, [2, 0, 1]], ['calf', 2, 14, [1, 0, 1]]],
      glutes: [['bridge', 3, 12, [1, 1, 1]], ['hinge', 2, 10, [2, 0, 1]], ['side-leg', 2, 8, [1, 0, 1]]],
      legs2: [['split-squat', 2, 6, [2, 0, 1]], ['squat', 2, 11, [2, 0, 1]], ['side-squat', 2, 10, [2, 0, 1]], ['calf', 1, 15, [1, 0, 1]]],
      core1: [['deadbug', 3, 10, [1, 0, 1]], ['side-plank', 2, 12], ['back-lift', 2, 8, [1, 1, 1]]],
      core2: [['plank', 3, 25], ['birddog', 2, 8, [1, 1, 1]], ['angel', 2, 5, [2, 0, 2]]],
      core3: [['hollow', 2, 12], ['back-lift', 3, 8, [1, 1, 1]], ['side-plank', 2, 12]]
    },
    { // weeks 5-8: harder versions
      push1: [['close-push', 4, 8, [2, 0, 1]], ['shoulder-tap', 3, 14, [1, 1, 1]]],
      shoulders: [['pike-push', 3, 8, [2, 0, 1]], ['close-push', 2, 7, [2, 0, 1]], ['shoulder-tap', 2, 14, [1, 1, 1]]],
      push2: [['stagger-push', 3, 5, [2, 0, 1]], ['pike-push', 2, 7, [2, 0, 1]], ['pushup', 2, 9, [3, 1, 1]]],
      legs1: [['split-squat', 3, 7, [2, 0, 1]], ['side-squat', 2, 10, [3, 0, 1]], ['calf-one', 2, 8, [1, 0, 1]]],
      glutes: [['bridge-march', 3, 12, [1, 1, 1]], ['hinge-one', 2, 6, [2, 0, 1]], ['side-leg', 2, 10, [1, 0, 1]]],
      legs2: [['rev-lunge', 3, 10, [2, 0, 2]], ['squat', 2, 9, [3, 1, 1]], ['calf-one', 2, 9, [1, 0, 1]]],
      core1: [['deadbug', 3, 10, [2, 1, 1]], ['side-plank', 2, 18], ['angel', 2, 7, [2, 0, 2]]],
      core2: [['plank-long', 3, 20], ['birddog', 2, 10, [1, 2, 1]], ['table-hold', 2, 22]],
      core3: [['hollow', 3, 20], ['angel', 2, 8, [2, 0, 2]], ['side-plank', 2, 20]]
    },
    { // weeks 9-12: one side does most of the work
      push1: [['stagger-push', 3, 6, [2, 0, 1]], ['close-push', 2, 9, [2, 1, 1]], ['shoulder-tap', 2, 14, [1, 2, 1]]],
      shoulders: [['pike-push', 4, 8, [3, 0, 1]], ['close-push', 2, 8, [3, 0, 1]], ['shoulder-tap', 1, 14, [1, 2, 1]]],
      push2: [['archer-push', 3, 8, [2, 0, 1]], ['pike-push', 2, 8, [3, 0, 1]], ['close-push', 2, 8, [2, 1, 1]]],
      legs1: [['kick-squat', 3, 7, [2, 0, 1]], ['side-squat', 2, 10, [3, 1, 1]], ['calf-one', 2, 10, [1, 0, 1]]],
      glutes: [['bridge-one', 3, 7, [1, 1, 1]], ['hinge-one', 2, 7, [2, 0, 1]], ['side-leg', 2, 8, [1, 1, 1]]],
      legs2: [['rev-lunge', 3, 10, [2, 1, 2]], ['kick-squat', 2, 7, [2, 0, 1]], ['calf-one', 2, 8, [1, 1, 1]]],
      core1: [['leg-lower', 3, 8, [3, 0, 1]], ['side-plank-leg', 2, 16], ['angel', 2, 8, [2, 1, 2]]],
      core2: [['plank-long', 3, 28], ['birddog', 2, 10, [1, 3, 1]], ['rev-plank', 2, 22]],
      core3: [['hollow', 3, 28], ['angel', 2, 8, [2, 1, 2]], ['side-plank-leg', 2, 18]]
    },
    { // days 85-90: the strongest versions
      push1: [['archer-push', 3, 8, [3, 1, 1]], ['close-push', 2, 8, [3, 1, 1]], ['shoulder-tap', 2, 12, [1, 2, 1]]],
      shoulders: [['pike-push', 4, 8, [3, 1, 1]], ['stagger-push', 2, 6, [2, 0, 1]], ['shoulder-tap', 1, 14, [1, 2, 1]]],
      legs1: [['kick-squat', 3, 7, [3, 0, 1]], ['rev-lunge', 2, 8, [2, 1, 2]], ['calf-one', 1, 8, [1, 1, 1]]],
      glutes: [['bridge-one', 3, 7, [1, 2, 1]], ['hinge-one', 2, 7, [2, 0, 1]], ['side-leg', 1, 10, [1, 1, 1]]],
      core1: [['leg-lower', 3, 9, [4, 0, 1]], ['side-plank-leg', 2, 20], ['angel', 2, 8, [2, 1, 2]]],
      core2: [['plank-long', 3, 34], ['birddog', 2, 10, [1, 3, 1]], ['rev-plank', 2, 28]],
      finale: [['archer-push', 2, 8, [3, 1, 1]], ['kick-squat', 2, 6, [3, 0, 1]], ['hollow', 2, 30], ['rev-plank', 1, 25]]
    }
  ];

  function info(day) {
    const week = Math.ceil(day / 7), pos = (day - 1) % 7;
    const block = week <= 4 ? 0 : week <= 8 ? 1 : week <= 12 ? 2 : 3;
    const stage = block === 3 ? 0 : (week - 1) % 4; // 0 base, 1 slower, 2 slower with pause, 3 lighter week
    return { day, week, pos, block, stage, light: stage === 3 && block < 3 };
  }
  function templateKey(day, slot) {
    if (day === 89) return slot === 'am' ? 'easyD' : 'easyE'; // rest before the last day
    if (day === 90) return slot === 'am' ? 'finale' : 'easyC';
    return WEEK[(day - 1) % 7][slot];
  }
  function workTime(ex, s) {
    const one = ex.type === 'reps' ? s.reps * (s.tempo[0] + s.tempo[1] + s.tempo[2]) : s.sec;
    return one * ex.sides + (ex.sides === 2 ? SWITCH : 0);
  }
  function chain(id) { // the exercise plus every easier level below it
    const out = [id]; let e = EX[id].easier;
    while (typeof e === 'string' && !out.includes(e)) { out.push(e); e = EX[e].easier; }
    if (e && typeof e === 'object' && out.length === 1) out.push(id + '#easy');
    return out;
  }
  function look(id) { // resolves 'march#easy' to the gentler wording with the same drawing
    const base = EX[id.replace('#easy', '')];
    return id.endsWith('#easy') ? Object.assign({}, base, base.easier, { level: base.level * 0.7 }) : base;
  }
  function swapStep(step, toId) { // an easier choice never takes longer than the planned exercise
    const ex = look(toId), room = step.work - (ex.sides === 2 ? SWITCH : 0), s = Object.assign({}, step, { id: toId });
    delete s.reps; delete s.sec; delete s.tempo;
    if (ex.type === 'reps') {
      s.tempo = step.tempo || [2, 0, 1];
      const t = s.tempo[0] + s.tempo[1] + s.tempo[2];
      const plannedTotal = step.reps ? step.reps * EX[step.planned].sides : 99;
      s.reps = Math.max(1, Math.min(Math.floor(room / (t * ex.sides)), Math.ceil(plannedTotal / ex.sides)));
      if (ex.alt && s.reps > 1) s.reps -= s.reps % 2;
    } else s.sec = Math.min(Math.floor(room / ex.sides), ex.type === 'stretch' ? 30 : 999);
    s.work = workTime(ex, s);
    return s;
  }
  function buildSession(day, slot, swaps) {
    const d = info(day), key = templateKey(day, slot), kind = INFO[key][1], steps = [];
    const add = (section, id, val, tempo, prep, set, of) => {
      const ex = EX[id], s = { id, planned: id, section, prep, set, of };
      if (ex.type === 'reps') { s.reps = val; s.tempo = tempo; } else s.sec = val;
      s.work = workTime(ex, s); steps.push(s);
    };
    if (kind === 'easy') EASY[key].forEach(m => add('easy', m[0], m[1], null, 8, 1, 1));
    else {
      WARM[kind].forEach(m => add('warm-up', m[0], m[1], null, 6, 1, 1));
      const plan = BLOCKS[d.block][key].map(([id, sets, val, tempo]) => {
        let t = tempo && tempo.slice();
        if (t && (d.stage === 1 || d.stage === 2)) t[t[0] >= t[2] ? 0 : 2] += 1;      // slower lowering
        if (t && d.stage === 2) { t[1] += 1; val = Math.max(4, val - (EX[id].alt ? 2 : 1)); } // pause, slightly fewer reps
        if (!t) val += d.stage === 1 ? 4 : d.stage === 2 ? 8 : 0;
        if (d.light) sets = Math.max(1, sets - 1);
        return { id, sets, val, tempo: t, done: 0 };
      });
      const cost = p => workTime(EX[p.id], { reps: p.val, sec: p.val, tempo: p.tempo });
      const cool = COOL[kind], fixed = steps.reduce((a, s) => a + s.prep + s.work, 0) + 8 + cool[1];
      const work = () => plan.reduce((a, p) => a + p.sets * cost(p), 0), count = () => plan.reduce((a, p) => a + p.sets, 0);
      while (fixed + work() + count() * REST_MIN > TARGET) { // slower weeks use fewer sets when time is full
        const p = plan.slice().reverse().find(q => q.sets > 1 && q.sets >= Math.max.apply(null, plan.map(r => r.sets)));
        if (!p) throw new Error('Day ' + day + ' ' + slot + ' cannot fit');
        p.sets--;
      }
      const rest = Math.min(REST_MAX, Math.floor((TARGET - fixed - work()) / count()));
      for (let round = 0; plan.some(p => p.done < p.sets); round++)
        plan.forEach(p => { if (p.done < p.sets) { p.done++; add('main', p.id, p.val, p.tempo, rest, p.done, p.sets); } });
      add('cool-down', cool[0], cool[1], null, 8, 1, 1);
    }
    const out = steps.map(s => {
      const w = swaps && swaps[s.planned];
      return w && w !== s.planned && chain(s.planned).includes(w) ? swapStep(s, w) : s;
    });
    return { day, slot, key, kind, hard: kind !== 'easy', title: INFO[key][0], steps: out, total: duration(out), light: d.light };
  }
  const duration = steps => steps.reduce((a, s) => a + s.prep + s.work, 0);
  const load = ses => ses.steps.filter(s => s.section === 'main').reduce((a, s) => a + look(s.id).level * s.work, 0);
  const hardMuscles = ses => [...new Set(ses.steps.filter(s => s.section === 'main').flatMap(s => look(s.id).muscles))];

  const api = { DAYS, LIMIT, SWITCH, info, buildSession, duration, load, hardMuscles, chain, look, workTime };
  if (typeof module !== 'undefined') module.exports = api;
  root.PROGRAM = api;
})(typeof self !== 'undefined' ? self : globalThis);
