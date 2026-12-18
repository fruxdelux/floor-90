// Loaded into the page before the app by tests that fake the clock: the audio clock follows the page's (fake) clock,
// so a test can run ten minutes in a second and still check every word to the millisecond. Nothing is heard (--mute-audio).
window.COACH_LOG = [];
(() => { const d = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime'), s = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state');
  Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { configurable: true, get() { return this instanceof OfflineAudioContext ? d.get.call(this) : performance.now() / 1000; } });
  Object.defineProperty(BaseAudioContext.prototype, 'state', { configurable: true, get() { const r = s.get.call(this); return this instanceof OfflineAudioContext || r === 'closed' ? r : window.AUDIO_DOWN ? 'suspended' : 'running'; } });
})();
window.FIGURE_FIXED = true; // the test clock jumps, so the app must not judge this computer too slow for 3D (tests/features-test.js checks that switch on its own)
