/* Says "Go" and "Stop. Rest." with the phone's own speech. No files. When speech is missing or fails, nothing happens and the beeps carry on. */
(function () {
  const GAP = 60, LATE = 1500; // ms. GAP: Android can lose a phrase that follows cancel() at once. LATE: a "Go" this late would only confuse
  let timer = 0, limit = 0, now = null; // now = the phrase being spoken; kept here so the browser does not throw it away halfway
  const engine = () => window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  const list = () => { try { return engine().getVoices() || []; } catch (e) { return []; } };
  function pick() { // English; installed on the phone first, then US or British, then the phone's default
    const score = v => (v.localService ? 4 : 0) + (/^en[-_](US|GB)/i.test(v.lang) ? 2 : 0) + (v.default ? 1 : 0);
    return list().filter(v => /^en([-_]|$)/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0] || null;
  }
  function hush() { // silence now, and nothing left waiting
    clearTimeout(timer); clearTimeout(limit); timer = 0; now = null; MUSIC.duck(0, 'voice');
    try { const s = engine(); if (s) s.cancel(); } catch (e) { /* no speech */ }
  }
  function speak(text, o = {}) {
    const s = engine(), done = ok => { if (now !== u) return; now = null; MUSIC.duck(0, 'voice'); if (o.done) o.done(ok); }; let u = null;
    if (!s) { if (o.done) o.done(false); return; }
    try {
      u = now = new window.SpeechSynthesisUtterance(text); const v = pick(), long = 0.7 + text.length * 0.11, asked = performance.now(); // long = a guess, the end event is exact
      if (v) u.voice = v; u.lang = v ? v.lang.replace('_', '-') : 'en-US'; u.volume = o.silent ? 0 : 1;
      u.onstart = () => { if (now !== u || o.silent) return; if (!o.patient && performance.now() - asked > LATE) return hush(); MUSIC.duck(long, 'voice'); if (o.started) o.started(); };
      u.onend = () => done(true); u.onerror = () => done(false);
      if (!o.silent) MUSIC.duck(long, 'voice'); s.speak(u);
    } catch (e) { done(false); }
  }
  // only the newest phrase counts: it waits for the beep, then asks once more whether it is still wanted
  function say(text, wait, wanted) { hush(); timer = setTimeout(() => { timer = 0; if (wanted()) speak(text); }, Math.max(GAP, wait)); }
  function warm() { hush(); speak('Ready', { silent: true }); } // on the Start tap: loads the engine without a sound
  function test(result) { // result(true) when the phone really started to speak
    hush(); let told = false; const tell = ok => { if (!told) { told = true; clearTimeout(limit); result(ok); } }; limit = setTimeout(() => tell(false), 5000);
    timer = setTimeout(() => speak('Go. Stop. Rest.', { patient: true, started: () => tell(true), done: tell }), GAP);
  }
  if (engine()) list(); // Android starts loading its voices at the first question; pick() asks again before each phrase
  window.VOICE = { say, hush, warm, test, pick };
})();
