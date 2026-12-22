// Starting sound (client/js/audio/Audio.js): each tap resumes a context that's suspended or "interrupted"
// (what Safari leaves after the app was in the background), starts a silent sound inside the tap, and asks
// iPhones and iPads to play like a media app so Silent Mode doesn't mute the game.
import test from 'node:test';
import assert from 'node:assert/strict';

class FakeCtx {
  constructor() { this.state = 'suspended'; this.resumes = 0; this.started = 0; this.sampleRate = 48000; this.destination = {}; FakeCtx.last = this; }
  resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  createGain() { return { connect() {}, gain: { value: 1, setTargetAtTime() {} } }; }
  createDynamicsCompressor() { return { connect() {} }; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { const self = this; return { connect() {}, start() { self.started++; }, playbackRate: { value: 1 }, loop: false }; }
  createBiquadFilter() { return { connect() {}, frequency: { value: 0 }, Q: { value: 0 } }; }
  createOscillator() { return { connect() {}, start() {}, type: 'sine', frequency: { value: 0, setTargetAtTime() {} } }; }
}
globalThis.window = { AudioContext: FakeCtx };
Object.defineProperty(globalThis, 'navigator', { value: { audioSession: { type: 'auto' } }, configurable: true, writable: true });
const { AudioEngine } = await import('../client/js/audio/Audio.js');
const settings = { get: () => 0.8 };

test('the first tap makes the sound, resumes it and starts a silent sound inside the tap', () => {
  const a = new AudioEngine(settings, null);
  a.unlock();
  const c = FakeCtx.last;
  assert.equal(c.state, 'running'); assert.ok(c.resumes >= 1); assert.ok(c.started >= 1);
  assert.equal(navigator.audioSession.type, 'playback');
  clearInterval(a.timer);
});

test('a later tap resumes sound that Safari left interrupted or suspended', () => {
  const a = new AudioEngine(settings, null);
  a.unlock(); const c = FakeCtx.last; clearInterval(a.timer);
  for (const st of ['interrupted', 'suspended']) {
    c.state = st; const r0 = c.resumes;
    a.unlock();
    assert.equal(c.state, 'running', st); assert.equal(c.resumes, r0 + 1, st);
  }
  const r1 = c.resumes; a.unlock(); assert.equal(c.resumes, r1, 'nothing to do when it is already playing');
});

test('every sound has its own name (a second case of the same name would never play: v0.26)', async () => {
  const { readFileSync } = await import('node:fs');
  const names = [...readFileSync(new URL('../client/js/audio/Audio.js', import.meta.url), 'utf8').matchAll(/^ {6}case '(\w+)'/gm)].map((m) => m[1]);
  assert.ok(names.length > 60); assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});
