/* The demo: the same three exercises at the tempo of the plan. t in seconds -> what to show. */
(function (root) {
  const LIST = [
    { id: 'pushup', name: 'Push-up', tempo: [2, 0, 1], reps: 3, cue: ['Down', 'Hold', 'Up'], map: [0, 0.5, 0.5, 1] },
    { id: 'squat', name: 'Squat', tempo: [2, 0, 1], reps: 3, cue: ['Down', 'Hold', 'Up'], map: [0, 0.5, 0.5, 1] },
    { id: 'birddog', name: 'Opposite arm and leg', tempo: [1, 2, 1], reps: 4, alt: 1, cue: ['Reach', 'Hold', 'Return'], map: [0, 0.47, 0.72, 1] }];
  const LEAD = 0.8, len = e => e.reps * (e.tempo[0] + e.tempo[1] + e.tempo[2]) + 2 * LEAD;
  function at(t, only) {
    const list = only ? LIST.filter(e => e.id === only) : LIST; let s = 0;
    for (const e of list) { const L = len(e); if (t < s + L || e === list[list.length - 1]) { const x = Math.min(t - s, L) - LEAD, T = e.tempo[0] + e.tempo[1] + e.tempo[2]; if (x < 0 || x >= e.reps * T) return { e, u: 0, rep: x < 0 ? 0 : e.reps - 1, side: 0, label: 'Ready', breath: Math.sin((t) * 1.4) }; const rep = Math.floor(x / T); let y = x - rep * T, k = 0; while (k < 2 && y >= e.tempo[k]) { y -= e.tempo[k]; k++; } const u = e.map[k] + (e.map[k + 1] - e.map[k]) * (e.tempo[k] ? y / e.tempo[k] : 1); return { e, u, rep, side: e.alt ? rep % 2 : 0, label: `${e.cue[k]}  ${rep + 1} of ${e.reps}`, breath: Math.sin(t * 1.4) }; } s += L; }
  }
  root.TIMING = { LIST, at, total: only => (only ? LIST.filter(e => e.id === only) : LIST).reduce((a, e) => a + len(e), 0) };
})(self);
