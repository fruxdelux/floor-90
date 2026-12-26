/* Screens, guided session and saved progress. All data stays in this browser on this phone. */
(function () {
  const P = PROGRAM, KEY = 'floor90-v1', $ = s => document.querySelector(s), view = $('#view'), sheet = $('#sheet');
  const flag = k => { try { return localStorage.getItem(k) === 'off'; } catch (e) { return false; } }; // support switches for the test computer: a key set to 'off'
  const introWhy = () => { let w = ''; try { w = localStorage.getItem('floor90-intro-why') || ''; } catch (e) { /* */ } return w && w !== 'playing' ? w : ''; }; // why the opening scene did not play last time (v6.3)
  const fresh = () => ({ v: 1, current: 1, done: {}, log: [], swaps: {}, off: [], sound: true, vibrate: true, music: true, orbit: !flag('floor90-orbit'), intro: true, clips: true, vol: 2, track: 1, voice: 'full', safetyOk: false, active: null, gapOk: '' });
  let S = load(), play = null, month = '';

  /* ---------- saved data ---------- */
  function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function clean(x) { // accepts only well-formed progress; returns null when it is not ours
    if (!x || typeof x !== 'object' || x.v !== 1 || !Number.isInteger(x.current) || x.current < 1 || x.current > P.DAYS) return null;
    const day = d => Number.isInteger(d) && d >= 1 && d <= P.DAYS, date = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
    const s = fresh(); s.current = x.current;
    for (const [k, v] of Object.entries(x.done || {})) { const m = /^(\d{1,2})-(am|pm)$/.exec(k); if (m && day(+m[1]) && date(v)) s.done[+m[1] + '-' + m[2]] = v; }
    if (Array.isArray(x.log)) s.log = x.log.filter(e => e && day(e.day) && (e.slot === 'am' || e.slot === 'pm') && date(e.date)).map(e => Object.assign({ day: e.day, slot: e.slot, date: e.date }, day(e.was) ? { was: e.was } : {}));
    for (const [k, v] of Object.entries(x.swaps || {})) if (Object.hasOwn(EXERCISES, k) && P.chain(k).includes(v)) s.swaps[k] = v;
    ['sound', 'vibrate', 'music', 'orbit', 'intro', 'clips', 'safetyOk'].forEach(k => { if (typeof x[k] === 'boolean') s[k] = x[k]; });
    if (x.voice === false || ['off', 'short', 'full'].includes(x.voice)) s.voice = x.voice || 'off'; // version 4 saved true or false; true becomes the full guide
    if ([1, 2, 3].includes(x.vol)) s.vol = x.vol; if ([1, 2, 3].includes(x.track)) s.track = x.track;
    const a = x.active; if (a && day(a.day) && (a.slot === 'am' || a.slot === 'pm') && Number.isInteger(a.step) && a.step >= 0 && a.step < 20 && Array.isArray(a.did)) s.active = { day: a.day, slot: a.slot, step: a.step, did: a.did.filter(n => Number.isInteger(n) && n >= 0 && n < 20) };
    if (Array.isArray(x.off)) s.off = [...new Set(x.off.filter(date))];
    if (date(x.gapOk)) s.gapOk = x.gapOk;
    return s;
  }
  function load() { try { return clean(JSON.parse(localStorage.getItem(KEY))) || fresh(); } catch (e) { return fresh(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { alertSheet('Progress could not be saved', 'Your phone did not let the app save. Check that storage is not full and that you are not in a private window.'); return false; } }
  const isDone = (d, slot) => !!S.done[d + '-' + slot], bothDone = d => isDone(d, 'am') && isDone(d, 'pm');
  const finished = () => { for (let d = 1; d <= P.DAYS; d++) if (!bothDone(d)) return false; return true; };
  function complete(day, slot) {
    S.done[day + '-' + slot] = today(); if (!S.log.some(e => e.day === day && e.slot === slot && e.date === today())) S.log.push({ day, slot, date: today(), was: S.current }); // was = current day before this session
    S.active = null; S.off = S.off.filter(x => x !== today());
    while (bothDone(S.current) && S.current < P.DAYS) S.current++;
    save();
  }

  function undoSession(day, slot) { // as if this session was never checked off
    const key = day + '-' + slot, date = S.done[key]; if (!date) return; delete S.done[key];
    const mine = S.log.filter(e => e.day === day && e.slot === slot && e.date === date), was = mine.length ? mine[mine.length - 1].was : 0; S.log = S.log.filter(e => !mine.includes(e));
    if (day < S.current && (!was || was === day) && (day === S.current - 1 || date === today())) S.current = day; // only when this session moved the plan on
    save();
  }
  function askUndo(day, slot) { ask('Not done?', `This removes the check mark for day ${day}, ${slotName(slot).toLowerCase()}, and its mark in the calendar. You can do the session again.`, 'Yes, undo it', () => { undoSession(day, slot); draw(); }, 'Keep it'); }
  const undoButton = (day, slot) => `<button class="wide" data-x="undone" data-v="${day}-${slot}">Not done? Undo</button>`;

  /* ---------- words ---------- */
  const mmss = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const mins = t => Math.ceil(t / 60) + ' min', slotName = s => s === 'am' ? 'Morning' : 'Evening';
  function amount(st) {
    const e = P.look(st.id), each = e.sides === 2 ? ' each side' : '';
    return st.reps ? `${st.reps} reps${each || (e.alt ? ' in total, change side each time' : '')}` : `${st.sec} seconds${each}`;
  }
  function tempo(st) {
    const e = P.look(st.id);
    if (!st.tempo) return e.type === 'hold' ? 'Hold still and keep breathing' : e.pace;
    return st.tempo.map((t, i) => t ? `${e.cue[i]} ${t} s` : '').filter(Boolean).join(', ');
  }
  const mainEx = ses => [...new Set(ses.steps.filter(s => s.section === 'main').map(s => P.look(s.id).name))];

  /* ---------- dialogs ---------- */
  function open(html, actions) {
    sheet.innerHTML = html; sheet.onclick = e => { const b = e.target.closest('[data-a]'); if (b) { const f = actions[b.dataset.a]; if (b.dataset.a !== 'stay') sheet.close(); if (f) f(b.dataset.v); } };
    if (play && play.run) { hold(); play.held = true; } // a sheet over the workout holds it: silence at once
    if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
  }
  const alertSheet = (t, p) => open(`<h2>${t}</h2><p>${p}</p><button class="main" data-a="ok">OK</button>`, {});
  const ask = (t, p, yes, fn, no = 'Cancel') => open(`<h2>${t}</h2><p>${p}</p><button data-a="no">${no}</button><button data-a="yes">${yes}</button>`, { yes: fn });
  const SAFETY = `<p><b>Stop at once</b> if you feel sharp pain, dizziness or chest pain. Chest pain that does not pass quickly needs emergency help (112).</p>
    <p>Use a <b>dry, non-slip floor</b>. Dry your hands and feet, and move wet mats away. Check that you can stretch out without hitting anything.</p>
    <p>Slower and tidy is better than more. Pick an easier option any time.</p>`;
  function needSafety(then) {
    if (S.safetyOk) return then();
    open(`<h2>Before you start</h2>${SAFETY}<button class="main" data-a="yes">I understand</button>`, { yes: () => { S.safetyOk = true; save(); then(); } });
  }
  function exSheet(st, after) { // drawing, how-to, tempo and the choice of an easier option
    const e = P.look(st.id), opts = P.chain(st.planned);
    open(`<h2>${e.name}</h2><div class="draw"></div><p class="amount">${amount(st)}</p><p class="soft">${tempo(st)}</p>
      ${opts.map((o, i) => `<button data-a="pick" data-v="${o}" aria-pressed="${o === st.id}">${i ? 'Easier: ' : 'Planned: '}${P.look(o).name}${o === st.id ? ' ✓' : ''}</button>`).join('')}
      <p class="soft">Your choice is kept until you change it.</p><h2>How to do it</h2><p>${e.how}</p><button class="main" data-a="close">Close</button>`, {
      pick: v => { if (v === st.planned) delete S.swaps[st.planned]; else S.swaps[st.planned] = v; save(); after(true); }, close: () => after(false)
    });
    MOTION.mount(sheet.querySelector('.draw'), st.id);
  }

  /* ---------- Today ---------- */
  const ICON = { am: '<svg class="ico" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="9"/><path d="M24 8v6M24 38v6M6 26h6M36 26h6M11.5 13.5l4.2 4.2M32.3 34.3l4.2 4.2M11.5 38.5l4.2-4.2M32.3 17.7l4.2-4.2"/></svg>', pm: '<svg class="ico" viewBox="0 0 48 48" aria-hidden="true"><path d="M34 30A14 14 0 0 1 18 8a15 15 0 1 0 16 22z"/><path d="M36 8v6M33 11h6M42 20v4M40 22h4"/></svg>' };
  function sessionCard(day, slot, primary) {
    const s = P.buildSession(day, slot, S.swaps), done = isDone(day, slot);
    return `<section class="card ${slot} ${done ? 'done' : ''}"><div class="top"><span class="slot">${ICON[slot]}${slotName(slot)}</span><span>${done ? '<span class="tick">✓ Done</span>' : mins(s.total)}</span></div>
      <h2>${s.title}</h2>${done ? '' : `<p class="soft">${s.hard ? mainEx(s).join(', ') : 'Gentle movement and stretching'}</p>`}
      <button class="${primary ? 'main' : 'wide'}" data-go="#day-${day}-${slot}">${done ? 'Look again' : 'Open ' + slotName(slot).toLowerCase()}</button>${done ? undoButton(day, slot) : ''}</section>`;
  }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5); }
  function streak() { const days = new Set(S.log.map(e => e.date)), d = new Date(); const f = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; if (!days.has(f(d))) d.setDate(d.getDate() - 1); let n = 0; while (days.has(f(d))) { n++; d.setDate(d.getDate() - 1); } return n; }
  function drawToday() {
    const le = S.log[S.log.length - 1], lastUndo = le && S.done[le.day + '-' + le.slot] === le.date ? undoButton(le.day, le.slot) : ''; // the session finished last
    if (finished()) { view.innerHTML = `<h1>90 days done</h1><p>You finished the whole plan. That is ${S.log.length} sessions.</p><p>Keep going by repeating the last weeks, or start again with harder choices.</p><button class="main" data-x="repeat">Repeat from day 64</button>${lastUndo}`; return; }
    const d = S.current, i = P.info(d), last = S.log.length ? S.log[S.log.length - 1].date : '', gap = last ? daysBetween(last, today()) : 0;
    const restNow = d > 1 && !isDone(d, 'am') && !isDone(d, 'pm') && bothDone(d - 1) && (S.done[d - 1 + '-am'] === today() || S.done[d - 1 + '-pm'] === today());
    const half = isDone(d, 'am') !== isDone(d, 'pm'), halfSlot = isDone(d, 'am') ? 'pm' : 'am', oldHalf = half && S.done[d + '-' + (halfSlot === 'pm' ? 'am' : 'pm')] !== today();
    const count = Object.keys(S.done).length; let note = '';
    if (S.active) note = `<div class="note"><p>You stopped in the middle of day ${S.active.day}, ${slotName(S.active.slot).toLowerCase()}.</p><button data-x="resume">Continue where I stopped</button><button data-x="forget">Forget it</button></div>`;
    else if (restNow) note = `<div class="note"><p><b>Day ${d - 1} is done. Rest now.</b> Your muscles get stronger while you rest. Day ${d} is for tomorrow.</p>${le && le.day === d - 1 ? lastUndo : ''}</div>`;
    else if (gap >= 7 && S.gapOk !== last) note = `<div class="note"><p><b>Welcome back.</b> Your last session was ${gap} days ago. ${d > 7 ? 'Going back one week makes the restart easier.' : 'Just carry on, and pick easier options if you need them.'}</p>${d > 7 ? `<button data-x="back7">Go back to day ${d - 7}</button>` : ''}<button data-x="gapok">Carry on with day ${d}</button></div>`;
    else if (oldHalf && d < P.DAYS) note = `<div class="note"><p>The ${slotName(halfSlot).toLowerCase()} session of day ${d} is still open. Do it now, or move on. Both are fine.</p><button data-x="next">Move on to day ${d + 1}</button></div>`;
    const first = !isDone(d, 'am') ? 'am' : 'pm', isOff = S.off.includes(today()), trained = S.log.some(e => e.date === today());
    if (isOff) note = `<div class="note"><p><b>Marked: you can't train today.</b> That's fine. Day ${d} waits for you.</p><button data-x="offundo">Undo, I can train</button></div>` + note;
    const hour = new Date().getHours(), hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening', run = streak(), pct = Math.round(count / 1.8);
    const week = Array.from({ length: 7 }, (_, k) => (i.week - 1) * 7 + 1 + k).filter(n => n <= P.DAYS).map(n => { const full = bothDone(n), part = !full && (isDone(n, 'am') || isDone(n, 'pm')); return `<i class="${full ? 'full' : part ? 'part' : ''} ${n === d ? 'now' : ''}" title="Day ${n}"><span class="sr">Day ${n}${full ? ', done' : part ? ', half done' : ''}</span></i>`; }).join('');
    view.innerHTML = `<section class="hero"><div class="ring" role="progressbar" aria-label="Plan finished" aria-valuemin="0" aria-valuemax="180" aria-valuenow="${count}"><b>${pct}%</b></div>
      <div class="words"><p class="hello">${hello}</p><h1>Day ${d} of 90</h1><p class="soft">Week ${i.week}${i.light ? ', a lighter week on purpose' : d % 7 === 0 ? ', easy day' : ''}</p></div></section>
      <div class="chips"><span class="chip"><b>${count}</b> of 180 sessions</span>${run >= 2 ? `<span class="chip hot"><b>${run}</b> days in a row</span>` : ''}</div>
      <div class="week" aria-label="This week">${week}</div>${note}
      ${['am', 'pm'].map(s => sessionCard(d, s, s === first && !restNow && !S.active)).join('')}
      ${isOff || trained ? '' : '<button class="wide" data-x="off">I can\'t today</button>'}
      <p class="soft">Stop if you feel sharp pain, dizziness or chest pain. Keep the floor dry.</p>`;
    $('.ring').style.setProperty('--p', pct); // (the page's security rules do not allow style attributes in the markup)
  }

  /* ---------- calendar ---------- */
  // Real dates. A date counts as missed only after it has passed, and only from the first date the app knows about.
  function dayState(date, start) {
    const n = new Set(S.log.filter(e => e.date === date).map(e => e.day + e.slot)).size;
    if (n) return n > 1 ? 'two' : 'one';
    if (S.off.includes(date)) return 'off';
    return start && date >= start && date < today() ? 'missed' : '';
  }
  function drawCalendar() {
    const now = today().slice(0, 7), start = [...S.log.map(e => e.date), ...S.off].sort()[0] || '', firstMonth = start && start < today() ? start.slice(0, 7) : now;
    if (!month || month > now || month < firstMonth) month = now;
    const [y, m] = month.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, len = new Date(y, m, 0).getDate();
    const mark = { two: '✓✓', one: '✓', off: '–', missed: '✕', '': '' }, word = { two: 'trained, 2 workouts or more', one: 'trained, 1 workout', off: 'could not train', missed: 'missed', '': 'nothing marked' }, n = { two: 0, one: 0, off: 0, missed: 0, '': 0 };
    let cells = '<span></span>'.repeat(lead);
    for (let d = 1; d <= len; d++) {
      const date = `${month}-${String(d).padStart(2, '0')}`, s = dayState(date, start); n[s]++;
      cells += `<div class="cell ${s} ${date === today() ? 'today' : ''}" role="img" aria-label="${d}${date === today() ? ', today' : ''}, ${word[s]}">${d}<b>${mark[s]}</b></div>`;
    }
    const key = (s, t) => `<li><span class="cell ${s}"><b>${mark[s]}</b></span>${t}</li>`;
    view.innerHTML = `<h1>Calendar</h1><div class="month"><button data-x="month" data-v="-1" aria-label="Previous month" ${month <= firstMonth ? 'disabled' : ''}>‹</button><h2>${new Date(y, m - 1, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' })}</h2><button data-x="month" data-v="1" aria-label="Next month" ${month >= now ? 'disabled' : ''}>›</button></div>
      <div class="cal">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(t => `<span class="wd">${t}</span>`).join('')}${cells}</div>
      <p class="amount" id="sum">Trained ${n.two + n.one}, missed ${n.missed}, couldn't ${n.off}</p>
      <ul class="key">${key('two', '2 workouts')}${key('one', '1 workout')}${key('missed', 'Missed')}${key('off', "Couldn't train")}</ul>
      <p class="soft">Missed days don't change your plan. It waits for you.</p>`;
  }

  /* ---------- 90 days ---------- */
  function drawPlan() {
    const names = ['Weeks 1 to 4: slow and clean', 'Weeks 5 to 8: harder moves', 'Weeks 9 to 12: one side at a time', 'Days 85 to 90: strong finish'];
    let h = `<h1>90 days</h1><p class="soft">Tap a day to see it. Two dots: morning and evening.</p>`;
    for (let w = 1; w <= 13; w++) {
      const i = P.info((w - 1) * 7 + 1); if ((w - 1) % 4 === 0) h += `<h2>${names[i.block]}</h2>`;
      h += `<div class="wk">Week ${w}<span>${i.light ? 'lighter week' : ''}</span></div><div class="weekrow">`;
      for (let d = (w - 1) * 7 + 1; d <= Math.min(P.DAYS, w * 7); d++)
        h += `<button data-go="#day-${d}" class="${d === S.current ? 'now' : ''} ${bothDone(d) ? 'full' : ''}" aria-label="Day ${d}${d === S.current ? ', current day' : ''}, morning ${isDone(d, 'am') ? 'done' : 'not done'}, evening ${isDone(d, 'pm') ? 'done' : 'not done'}">${d}<span class="dots"><i class="${isDone(d, 'am') ? 'on' : ''}"></i><i class="${isDone(d, 'pm') ? 'on' : ''}"></i></span></button>`;
      h += '</div>';
    }
    view.innerHTML = h; const n = $('.now'); if (n && S.current > 21) n.scrollIntoView({ block: 'center' });
  }
  function drawDay(d) {
    const i = P.info(d);
    view.innerHTML = `<h1>Day ${d}</h1><p class="soft">Week ${i.week}${i.light ? ', lighter week' : ''}${d === S.current ? ', your current day' : ''}</p>${sessionCard(d, 'am')}${sessionCard(d, 'pm')}
      ${d === S.current ? '' : `<button class="wide" data-x="setday" data-v="${d}">Make day ${d} my current day</button>`}<button class="wide" data-go="#plan">Back to 90 days</button>`;
  }
  function setDay(d) {
    const go = () => { for (let x = d; x <= P.DAYS; x++) ['am', 'pm'].forEach(s => delete S.done[x + '-' + s]); S.current = d; S.active = null; S.gapOk = S.log.length ? S.log[S.log.length - 1].date : ''; save(); nav('#today'); };
    const later = Object.keys(S.done).some(k => parseInt(k, 10) >= d);
    if (later) ask(`Go back to day ${d}?`, `The check marks from day ${d} onwards will be cleared so you can do those days again.`, `Go back to day ${d}`, go); else go();
  }

  /* ---------- session preview ---------- */
  function drawPreview(d, slot) {
    const s = P.buildSession(d, slot, S.swaps), seen = {}, items = [];
    s.steps.forEach(st => { if (!seen[st.planned]) items.push(seen[st.planned] = { st, n: 0 }); seen[st.planned].n++; });
    view.innerHTML = `<h1>${s.title}</h1><p class="soft">Day ${d}, ${slotName(slot).toLowerCase()}. ${mmss(s.total)} with warm-up and rests.</p>
      <ul class="list">${items.map((x, i) => `<li><button data-x="ex" data-v="${i}"><span class="thumb"><img alt="" data-thumb="${x.st.id}"></span><span><b>${P.look(x.st.id).name}</b>${x.n > 1 ? x.n + ' rounds of ' : ''}${x.st.reps ? x.st.reps + ' reps' : x.st.sec + ' s'}${P.look(x.st.id).sides === 2 ? ' each side' : ''}</span></button></li>`).join('')}</ul>
      <p class="soft">Tap an exercise to see how it works or to pick an easier one.</p>
      <div class="sticky"><button class="main" data-x="start">Start</button></div>`;
    view.querySelectorAll('[data-thumb]').forEach(img => MOTION.thumb(img.dataset.thumb).then(u => { if (u) img.src = u; }));
    view.onstart = () => needSafety(() => startPlay(d, slot));
    view.onex = i => exSheet(items[i].st, changed => { if (changed) { const y = view.scrollTop; drawPreview(d, slot); view.scrollTop = y; } });
  }

  /* ---------- More ---------- */
  function drawMore() {
    view.innerHTML = `<h1>More</h1><h2>Sound and vibration</h2>
      <button class="wide" data-x="sound" aria-pressed="${S.sound}">Sound: ${S.sound ? 'on' : 'off'}</button><button class="wide" data-x="vibrate" aria-pressed="${S.vibrate}">Vibration: ${S.vibrate ? 'on' : 'off'}</button>
      <h2>Music in a workout</h2><button class="wide" data-x="music" aria-pressed="${S.music}">Music: ${S.music ? 'on' : 'off'}</button>
      <div class="seg" role="group" aria-label="Music volume">${['Quiet', 'Medium', 'Loud'].map((t, i) => `<button data-x="vol" data-v="${i + 1}" aria-pressed="${S.vol === i + 1}">${t}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="Music track">${[1, 2, 3].map(n => `<button data-x="track" data-v="${n}" aria-pressed="${S.track === n}">${n === 3 ? 'Roll' : 'Track ' + n}</button>`).join('')}</div>
      <h2>Look</h2><button class="wide" data-x="orbit" aria-pressed="${S.orbit}">Camera round him: ${S.orbit ? 'slowly circles' : 'fixed'}</button>
      <button class="wide" data-x="intro" aria-pressed="${S.intro}">Opening scene: ${S.intro ? 'every time the app opens' : 'off'}</button><button class="wide" data-x="introplay">Watch the opening scene</button>${S.intro && introWhy() ? `<p class="soft">Last opening: ${introWhy()}</p>` : ''}
      <button class="wide" data-x="clips" aria-pressed="${S.clips}">Short clips at start and end: ${S.clips ? 'on' : 'off'}</button>
      <h2>Voice in a workout</h2><div class="seg" role="group" aria-label="Voice">${[['off', 'Off'], ['short', 'Short'], ['full', 'Full guide']].map(([v, t]) => `<button data-x="voice" data-v="${v}" aria-pressed="${S.voice === v}">${t}</button>`).join('')}</div><button class="wide" data-x="testvoice">Test voice</button>
      <p class="soft">${S.voice === 'full' ? 'Says what comes next, counts down, counts your reps and tells you when to change side. You can train without looking.' : S.voice === 'short' ? 'Says only "Go" and "Stop. Rest."' : 'Beeps only.'}</p>
      <h2>Your progress</h2><p class="soft">Progress is saved only on this phone. Save a copy now and then, for example before you change phones.</p>
      <button class="wide" data-x="export">Save a copy to a file</button><label class="file">Load a copy from a file<input type="file" id="file" accept="application/json,.json" hidden></label>
      <h2>Easier choices</h2><p class="soft">${Object.keys(S.swaps).length ? Object.entries(S.swaps).map(([a, b]) => `${P.look(b).name} instead of ${P.look(a).name}`).join('<br>') : 'You are doing every exercise as planned.'}</p>${Object.keys(S.swaps).length ? '<button class="wide" data-x="noswap">Go back to all planned exercises</button>' : ''}
      <h2>Safety</h2>${SAFETY}
      <h2>How the plan works</h2><p>Each step gets harder by using slower movement, pauses and harder positions, not by piling on repetitions. Weeks 4, 8 and 12 are lighter so your body can catch up. Every seventh day is easy.</p>
      <p>If you miss a day, nothing is lost. The plan waits and goes on from where you stopped.</p><p>This plan has no pulling exercise like a pull-up, because that needs something safe to hang from. The back exercises here help, but do not replace it.</p>
      <h2>Start again</h2><button class="wide" data-x="reset">Delete all progress</button>`;
    $('#file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      let n = null; try { if (f.size < 1e6) n = clean(JSON.parse(await f.text())); } catch (err) { /* handled below */ }
      if (!n) return alertSheet('This file does not work', 'It is not a Floor 90 progress file. Your progress has not been changed.');
      ask('Load this copy?', `It has ${Object.keys(n.done).length} sessions done and continues at day ${n.current}. It replaces the progress on this phone.`, 'Load the copy', () => { S = n; if (save()) nav('#today'); });
    };
  }
  function exportFile() {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
    a.href = u; a.download = `floor90-progress-${today()}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  }

  /* ---------- sound, vibration, screen ---------- */
  let lock = null;
  const buzz = p => { if (S.vibrate && navigator.vibrate) navigator.vibrate(p); };
  async function keepAwake(on) {
    try { if (on && navigator.wakeLock && document.visibilityState === 'visible' && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); if (!play) keepAwake(false); } else if (!on && lock) { await lock.release(); lock = null; } } catch (e) { lock = null; }
  }
  const voiceMode = () => S.voice !== 'off' && play && play.clips && COACH.ready(play.clips) ? S.voice : 'off'; // until the clips are ready: beeps only

  /* ---------- guided session ---------- */
  // A session is a row of parts: rest, work, rest, work ... One clock (COACH.now) drives the timer, the figure, the words, the beeps and the music.
  // play.anchor = clock time when the current part began; play.t = seconds into the part while the clock is held (pause, a sheet, waiting for sound).
  function startPlay(day, slot, from) {
    const ac = COACH.context(), ses = P.buildSession(day, slot, S.swaps), step = from ? Math.min(from.step, ses.steps.length - 1) : 0;
    play = { day, slot, ses, i: step, work: false, t: 0, run: false, wait: true, paused: false, undo: null, did: new Set(from ? from.did : []), anchor: 0, events: [], buzzed: 0, clips: null, ticked: performance.now() }; MEDIA.check(slot + '-end'); // if the end clip's file cannot be fetched, the voice line is kept
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    nav('#play'); remember(); keepAwake(true); clearInterval(startPlay.id); startPlay.id = setInterval(tick, 50);
    const me = play, begin = () => { if (play === me && me.wait) { me.wait = false; if (!me.paused) carry(0); } }; // starts when the sound is ready, or after 1.5 s without it
    setTimeout(begin, 1500);
    if (ac && S.voice !== 'off') { me.clips = GUIDE.needs(ses); COACH.load(me.clips).then(() => { const ok = () => COACH.ready(me.clips); const wait = n => ok() || n > 60 ? (me.wait ? begin() : play === me && me.run && again()) : setTimeout(() => wait(n + 1), 25); wait(0); }); } else setTimeout(begin, ac ? 250 : 0);
  }
  function remember() { S.active = { day: play.day, slot: play.slot, step: play.i, did: [...play.did] }; save(); }
  function stopPlay() { play = null; COACH.hush(); MUSIC.stop(); clearInterval(startPlay.id); keepAwake(false); document.body.classList.remove('playing'); }
  const part = () => play.ses.steps[play.i], length = () => play.work ? part().work : part().prep;
  const elapsed = () => play.run ? Math.max(0, COACH.now() - play.anchor) : play.t;
  const firstTime = i => !play.ses.steps.slice(0, i).some(s => s.id === play.ses.steps[i].id);
  function enough(i) { const d = new Set(play.did); d.add(i); return d.size >= play.ses.steps.length / 2; }
  function plan(from, lead, led) {
    const st = part(), i = play.i, steps = play.ses.steps, main = steps.slice(0, i).reverse().find(s => s.section === st.section);
    const open = !play.work && i === 0 && !play.opened && !MEDIA.has(play.slot + '-start') ? GUIDE.LINES[play.slot].open : null; // the opening line, once, unless the bathroom clip says it
    return GUIDE.plan({ mode: voiceMode(), sound: S.sound, work: play.work, st, from, lead, led, prev: main, next: play.work ? steps[i + 1] : null, first: !play.work && firstTime(i), open, enough: enough(i), close: play.work && !steps[i + 1] && enough(i) && !MEDIA.has(play.slot + '-end') ? GUIDE.LINES[play.slot].close : null });
  }
  function accent(e, at) { // the music's own soft sounds instead of the beeps, on the beat
    if (!S.music || !e.beep) return false; const cue = P.look(part().id).cue || [];
    if (e.beep === 'go') return MUSIC.accent('go', at);
    if (e.beep === 'part1') return !!MUSIC.state().playing; // the hold: the music carries it
    if (e.beep !== 'part0' && e.beep !== 'part2') return false;
    if (e.beep === 'part0' && play.events.some(x => (x.say === 'Go!' || x.beep === 'go') && Math.abs(x.at - e.at) < 0.01)) return !!MUSIC.state().playing; // the Go sound replaces the first Down
    const word = cue[e.beep === 'part0' ? 0 : 2] || '', name = /up|lift|reach|tap|arms back/i.test(word) ? 'up' : /down|return|arms front/i.test(word) ? 'down' : e.beep === 'part0' ? 'down' : 'up';
    return MUSIC.accent(name, at, play.events.some(x => x.say && Math.abs(x.at - e.at) < 0.3));
  }
  function sound(from, lead, led, quiet) { // plans this part from second "from" and hands it to the audio clock
    if (!quiet) COACH.hush(); play.events = plan(from, lead, led); play.buzzed = 0;
    COACH.run(play.events, play.anchor, { beeps: S.sound, accent }); tune(true);
  }
  function carry(t, lead, led, quiet) { play.anchor = COACH.now() - t + 0.04; /* a moment ahead, so the first word and the beat start exactly on it */ play.t = t; play.run = true; play.held = false; sound(t, lead, led, quiet); }
  function hold() { if (!play || !play.run) return; play.t = elapsed(); play.run = false; COACH.hush(); MUSIC.pause(); }
  const again = () => { if (play && play.run) { const t = elapsed(); play.anchor = COACH.now() - t; sound(t); } }; // after the sound came back: the right words from here on
  COACH.onchange = s => { if (s === 'running') setTimeout(again, 0); };
  function tune(on) {
    if (on && S.music && play && play.run && !play.over && COACH.onAudio()) MUSIC.follow(COACH.ac, { track: S.track, vol: S.vol, work: play.work, beat: COACH.audio(play.anchor), end: COACH.audio(play.anchor + length()) });
    else if (!on || !S.music) MUSIC.pause();
  }
  function pause(on) {
    if (!play) return; if (on && !play.paused) { hold(); play.paused = true; } else if (!on && play.paused) { play.paused = false; if (!play.wait) carry(play.t); }
    keepAwake(!on); const b = $('#pause'); if (b) b.textContent = on ? 'Resume' : 'Pause'; paint();
  }
  function tick() {
    if (!play || play.over) return; const p = performance.now(), gap = p - play.ticked; play.ticked = p;
    if (sheet.open && play.run) { hold(); play.held = true; }
    if (!play.run) return;
    if (gap > 2000) return pause(true); // the phone slept or the app was in the background
    const t = play.t = elapsed(), dur = length();
    while (play.buzzed < play.events.length && play.events[play.buzzed].at <= t) { const e = play.events[play.buzzed++]; if (e.buzz) buzz(e.buzz); }
    if (t >= dur) { const base = play.anchor + dur; if (play.work) { play.did.add(play.i); go(play.i + 1, false, null, base); } else go(play.i, true, null, base); return; }
    paint();
  }
  // start a part. base = clock time it starts when the timer ended the last part (its first words were already planned); without base: a tap, now
  function go(i, work, undo = null, base = null, at = 0) {
    const ended = play.work && !play.over; play.undo = undo;
    if (i >= play.ses.steps.length) return finish(ended, base);
    if (i !== 0 || work) play.opened = true; // the opening line belongs to the first rest only
    play.i = Math.max(0, i); play.work = work; play.sec = null; play.wait = false; play.held = false; remember();
    if (play.paused) { play.t = at; COACH.hush(); MUSIC.pause(); }
    else if (base != null) { play.anchor = base; play.t = COACH.now() - base; play.run = true; sound(0, null, true, true); }
    else carry(at, work ? 'go' : ended ? 'stop' : null);
    drawPlay();
  }
  function undoDone() { // back into the exercise, at the repetition where "Done" was tapped
    const u = play && play.undo; if (!u) return;
    if (play.over) { Object.assign(S, JSON.parse(u.before)); play.over = false; keepAwake(true); }
    if (!u.had) play.did.delete(u.i); play.paused = false;
    const st = play.ses.steps[u.i], q = MOTION.phase(st, Math.min(u.t, st.work - 1)), t = q.change ? q.one + P.SWITCH : st.reps ? (q.side ? q.one + P.SWITCH : 0) + q.rep * q.len : Math.min(u.t, st.work - 1);
    play.work = false; go(u.i, true, null, null, t + 0.05); paint(); // just inside the repetition, so the counter shows it at once
  }
  function clock() { // for the figure: smooth time within the part; stands still when the clock is held
    if (!play) return { t: 0 }; const st = part(), t = Math.min(elapsed(), length());
    return play.work ? { t: Math.min(t, st.work - 0.001), st } : { t };
  }
  const musicLabel = b => { b.textContent = S.music ? '♪ On' : '♪ Off'; b.setAttribute('aria-pressed', S.music); b.setAttribute('aria-label', 'Music ' + (S.music ? 'on' : 'off')); };
  function drawPlay() {
    const st = play.ses.steps[play.i], e = P.look(st.id), n = play.ses.steps.length; document.body.classList.add('playing');
    const round = st.of > 1 ? `, round ${st.set} of ${st.of}` : '';
    view.innerHTML = `<div class="play ${play.work ? '' : 'resting'}"><header><span>${play.i + 1} of ${n}</span><span id="left"></span><button data-x="tune" id="tune"></button><button data-x="quit">Stop</button></header><div class="bar"><i></i></div>
      <div><div class="state">${play.work ? (st.section[0].toUpperCase() + st.section.slice(1)) + round : (st.section === 'main' ? 'Rest. Next' + round : 'Get ready. Next')}</div><h1>${e.name}</h1></div>
      <div class="draw"></div>
      <div class="nums"><div id="count" role="timer"></div><div id="cue"></div></div>
      <div class="tempo ${play.work ? '' : 'how'}">${play.work ? tempo(st) : e.how}</div>
      <button class="main" data-x="main">${play.work ? 'Done' : 'Start now'}</button>
      <div class="row"><button data-x="prev">Back</button><button id="pause" data-x="pause">${play.paused ? 'Resume' : 'Pause'}</button><button data-x="skip">Next</button></div>
      ${play.undo && !play.work ? '<div class="row last"><button data-x="undo" class="undo">Undo</button><button data-x="easier">How to, or easier</button></div>' : '<button data-x="easier">How to, or easier</button>'}</div>`;
    musicLabel($('#tune')); paint(); MOTION.mount($('.play .draw'), st.id, clock);
  }
  function paint() {
    if (!play || play.over || !$('#count')) return;
    const st = part(), e = P.look(st.id), ses = play.ses, t = Math.min(elapsed(), length()); let big, cue, small = '';
    if (!play.work) { big = Math.ceil(st.prep - t); cue = amount(st).replace(' in total, change side each time', ''); small = tempo(st); }
    else {
      const ph = MOTION.phase(st, Math.min(t, st.work - 0.001)), side = e.sides === 2 ? (ph.side ? 'Second side' : 'First side') : '';
      if (ph.change) { big = Math.ceil(ph.left); cue = 'Change side'; }
      else if (st.reps) { const { rep, k, x } = ph; big = rep + 1; cue = e.cue[k] + ' ' + Math.max(1, Math.ceil(st.tempo[k] - x)); small = `of ${st.reps} reps${side ? ', ' + side.toLowerCase() : ''}`; }
      else { big = Math.ceil(ph.one - ph.t); cue = side || (e.type === 'move' ? 'Keep moving' : 'Hold'); small = 'seconds left'; }
    }
    if (play.paused) cue = 'Paused';
    $('#count').textContent = big; const c = $('#cue'); if (c.dataset.k !== cue + '|' + small) { c.dataset.k = cue + '|' + small; c.textContent = cue; if (small) { const s = document.createElement('small'); s.textContent = small; c.append(s); } }
    const left = P.duration(ses.steps.slice(play.i)) - t - (play.work ? st.prep : 0);
    $('#left').textContent = mmss(left) + ' left'; $('.bar i').style.width = 100 * (1 - left / ses.total) + '%';
  }
  function finish(ended, base) {
    const n = play.ses.steps.length, got = play.did.size, { day, slot } = play, ok = got >= n / 2, i = play.i; play.over = true; play.run = false; keepAwake(false);
    if (base == null) { COACH.hush(); if (ended) { const T = play.ses.steps[i].work, ev = GUIDE.plan({ mode: voiceMode(), sound: S.sound, work: true, st: play.ses.steps[i], from: T, next: null, enough: ok, close: ok && !MEDIA.has(slot + '-end') ? GUIDE.LINES[slot].close : null }); COACH.run(ev, COACH.now() - T, { beeps: S.sound }); ev.filter(e => e.buzz).forEach(e => buzz(e.buzz)); } }
    MUSIC.stop(); if (ok) complete(day, slot); else { S.active = null; save(); }
    const next = slot === 'am' ? 'See you this evening.' : 'Sleep well. The next day is ready for you tomorrow.';
    view.innerHTML = `<h1>${ok ? 'Well done' : 'Session ended'}</h1>${ok ? `<p class="say">${MEDIA.say(slot + '-end')}</p>` : ''}<p class="amount">${got} of ${n} parts done</p><p>${ok ? `Day ${day}, ${slotName(slot).toLowerCase()}, is saved. ${next}` : 'You skipped more than half, so it is not checked off yet.'}</p>${ok ? '' : '<button class="wide" data-x="anyway">Check it off anyway</button>'}<button class="main" data-x="home">Back to Today</button>${play.undo ? `<p class="soft gap">Tapped Done by accident?</p><button class="wide undo" data-x="undo">Undo</button>` : ''}`;
    document.body.classList.remove('playing'); if (ok && base == null) MEDIA.clip(slot + '-end'); view.onanyway = () => { complete(day, slot); ACT.home(); };
  }

  /* ---------- taps and pages ---------- */
  const ACT = {
    start: () => view.onstart(), ex: v => view.onex(+v), anyway: () => view.onanyway(), home: () => { stopPlay(); nav('#today'); },
    resume: () => { const a = S.active; needSafety(() => startPlay(a.day, a.slot, a)); }, forget: () => { S.active = null; save(); draw(); },
    next: () => { S.current++; while (bothDone(S.current) && S.current < P.DAYS) S.current++; save(); draw(); },
    back7: () => setDay(S.current - 7), repeat: () => setDay(64), setday: v => setDay(+v), gapok: () => { S.gapOk = S.log[S.log.length - 1].date; save(); draw(); },
    sound: () => { S.sound = !S.sound; save(); drawMore(); }, music: () => { S.music = !S.music; save(); drawMore(); }, vol: v => { S.vol = +v; save(); drawMore(); }, track: v => { S.track = +v; save(); drawMore(); if (S.track === 3) fetch('music/track-3-roll.m4a').then(r => r.arrayBuffer()).catch(() => {}); }, /* Roll: fetch the song now, so the service worker keeps it for offline use */ vibrate: () => { S.vibrate = !S.vibrate; save(); drawMore(); if (S.vibrate) buzz(80); },
    voice: v => { S.voice = v; save(); drawMore(); },
    orbit: () => { S.orbit = !S.orbit; save(); MOTION.setOrbit(S.orbit); drawMore(); }, intro: () => { S.intro = !S.intro; save(); drawMore(); }, clips: () => { S.clips = !S.clips; save(); drawMore(); }, introplay: () => INTRO.start({ force: true }),
    testvoice: () => COACH.test(ok => { if (!ok && location.hash === '#more' && !sheet.open) alertSheet('No sound', 'The app could not play its voice. Check that the phone is not on silent and that the media volume is up. The workout still works with vibration.'); }),
    off: () => { if (!S.off.includes(today())) S.off.push(today()); save(); draw(); }, offundo: () => { S.off = S.off.filter(x => x !== today()); save(); draw(); },
    month: v => { const [y, m] = month.split('-').map(Number), d = new Date(y, m - 1 + +v, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; drawCalendar(); },
    export: exportFile, noswap: () => { S.swaps = {}; save(); drawMore(); },
    reset: () => ask('Delete all progress?', 'All check marks and choices on this phone will be deleted. This cannot be undone. Save a copy first if you are not sure.', 'Yes, delete everything', () => { const ok = S.safetyOk; S = fresh(); S.safetyOk = ok; save(); nav('#today'); }, 'Keep my progress'),
    tune: () => { S.music = !S.music; save(); musicLabel($('#tune')); tune(S.music); if (play && play.run) again(); }, undo: undoDone, undone: v => { const [d, s] = v.split('-'); askUndo(+d, s); },
    main: () => { if (play.paused) { play.paused = false; keepAwake(true); } if (play.work) { const u = { i: play.i, t: elapsed(), had: play.did.has(play.i), before: JSON.stringify({ done: S.done, log: S.log, current: S.current, off: S.off }) }; play.did.add(play.i); go(play.i + 1, false, u); } else go(play.i, true); },
    prev: () => { if (play.work) go(play.i, false); else go(play.i - 1, false); }, skip: () => go(play.i + 1, false), pause: () => pause(!play.paused),
    quit: () => ask('Stop this session?', 'You can continue from the same place later, from the Today page.', 'Stop for now', () => { stopPlay(); nav('#today'); }, 'Keep going'),
    easier: () => exSheet(play.ses.steps[play.i], changed => { if (!changed) return; play.ses = P.buildSession(play.day, play.slot, S.swaps); if (play.work) go(play.i, false); else drawPlay(); })
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-x],[data-go]'); if (!b || sheet.contains(b)) return;
    if (b.dataset.go) { nav(b.dataset.go); const m = /^#day-(\d{1,2})-(am|pm)$/.exec(b.dataset.go); if (m && !isDone(+m[1], m[2])) MEDIA.clip(m[2] + '-start'); } else ACT[b.dataset.x](b.dataset.v);
  });
  function nav(h) { if (location.hash === h) draw(); else location.hash = h; }
  function draw() {
    const h = location.hash || '#today', m = /^#day-(\d{1,2})(?:-(am|pm))?$/.exec(h);
    if (sheet.open) sheet.close();
    if (h === '#play') { if (play) return drawPlay(); return location.replace('#today'); }
    if (play) stopPlay(); // the phone's back button leaves a session; its place is already saved
    if (m && +m[1] >= 1 && +m[1] <= P.DAYS) m[2] ? drawPreview(+m[1], m[2]) : drawDay(+m[1]); else if (h === '#plan') drawPlan(); else if (h === '#calendar') { month = ''; drawCalendar(); } else if (h === '#more') drawMore(); else drawToday();
    if (h !== '#plan') view.scrollTop = 0;
    document.querySelectorAll('#nav a').forEach(a => { const on = a.hash === h || (!!m && a.hash === (m[2] && +m[1] === S.current ? '#today' : '#plan')); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  }
  window.addEventListener('hashchange', draw);
  sheet.addEventListener('close', () => { if (play && play.held && !play.run && !play.paused && !play.over && !play.wait) carry(play.t); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { COACH.hush(); if (play && !play.over) pause(true); } else if (play && !play.over && !play.paused) keepAwake(true); else if (!play && ['#today', '#calendar'].includes(location.hash || '#today')) draw();
  });
  window.addEventListener('pagehide', () => { COACH.hush(); MUSIC.pause(); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  MOTION.setOrbit(S.orbit); MEDIA.configure({ enabled: () => S.clips, sound: () => S.sound });
  draw();
  if (S.intro && !S.active && ['', '#today'].includes(location.hash)) INTRO.start();
})();
